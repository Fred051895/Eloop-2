// One-off: add the statistics fields (filledAt, finishedAt, incustodyAt, …,
// ms<STEP>, errorCount) and the ERR# error index to pakkeboks cycles logged
// before locktecLog started writing them. Reads each cycle's timeline and
// only fills in what is missing (if_not_exists), so it is safe to re-run and
// safe to run while the ERP is live.
//
//   node --env-file=.env scripts/backfill-locktec-stats.mjs --from 2026-09-01 [--dry-run]
//
// Needs Query/UpdateItem/PutItem on LOCKTEC_LOG_TABLE (the ERP runtime user has them).
// Keep the field rules in step with statsFields() in src/utils/server/locktecLog.js.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand, UpdateCommand, PutCommand } from '@aws-sdk/lib-dynamodb';

const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const DRY = process.argv.includes('--dry-run');
const FROM = arg('--from') || '2026-09-01';
const TABLE = process.env.LOCKTEC_LOG_TABLE;
const REGION = process.env.LOCKTEC_LOG_REGION || process.env.ERP_AWS_REGION || 'eu-west-1';
const endpoint = process.env.DYNAMODB_ENDPOINT || undefined;
if (!TABLE) { console.error('LOCKTEC_LOG_TABLE is not set.'); process.exit(1); }

const credentials = endpoint
  ? { accessKeyId: 'local', secretAccessKey: 'local' }
  : process.env.ERP_AWS_ACCESS_KEY_ID ? { accessKeyId: process.env.ERP_AWS_ACCESS_KEY_ID, secretAccessKey: process.env.ERP_AWS_SECRET_ACCESS_KEY } : undefined;
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION, endpoint, credentials }), { marshallOptions: { removeUndefinedValues: true } });

const osloDay = (d) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Oslo' });
const LOCKER_STATUSES = ['RESERVED', 'RENTED', 'FINISHED', 'OVERDUE', 'INCUSTODY', 'EXPIRED', 'CANCELLED', 'CANCELED'];

async function queryAll(params) {
  const items = [];
  let ExclusiveStartKey;
  do {
    const res = await ddb.send(new QueryCommand({ TableName: TABLE, ...params, ExclusiveStartKey }));
    items.push(...(res.Items || []));
    ExclusiveStartKey = res.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items;
}

const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };

async function backfillCycle(id) {
  const items = await queryAll({ KeyConditionExpression: 'pk = :pk', ExpressionAttributeValues: { ':pk': `CYCLE#${id}` } });
  const meta = items.find((i) => i.sk === 'META');
  if (!meta || meta.mergedInto) return { skipped: true };
  const events = items.filter((i) => i.sk.startsWith('EV#')).sort((a, b) => (a.sk < b.sk ? -1 : 1));

  const set = {}; const once = {}; let errorCount = 0; const errs = [];
  for (const e of events) {
    if (e.source !== 'webhook') {
      if (e.step && Number.isFinite(e.durationMs) && e.durationMs > 0) set[`ms${e.step}`] = e.durationMs;
      if (e.ok && e.step === 'BEKREFT' && !once.filledAt) once.filledAt = e.at;
    } else {
      const s = String(parse(e.request)?.to || '').toUpperCase();
      const key = `${s === 'CANCELED' ? 'cancelled' : s.toLowerCase()}At`;
      if (LOCKER_STATUSES.includes(s) && !once[key]) once[key] = e.at;
    }
    if (!e.ok) { errorCount += 1; errs.push(e); }
  }
  if (errorCount) once.errorCount = errorCount;

  const fields = Object.fromEntries(Object.entries({ ...set, ...once }).filter(([k]) => meta[k] === undefined));
  if (DRY) return { fields, errors: errs.length };

  if (Object.keys(fields).length) {
    const names = {}; const values = {};
    const parts = Object.entries(fields).map(([k, v], i) => { names[`#f${i}`] = k; values[`:f${i}`] = v; return `#f${i} = if_not_exists(#f${i}, :f${i})`; });
    await ddb.send(new UpdateCommand({ TableName: TABLE, Key: { pk: `CYCLE#${id}`, sk: 'META' }, UpdateExpression: `SET ${parts.join(', ')}`, ExpressionAttributeNames: names, ExpressionAttributeValues: values }));
  }
  for (const e of errs) {
    try {
      await ddb.send(new PutCommand({
        TableName: TABLE,
        Item: {
          pk: `ERR#${osloDay(new Date(e.at))}`, sk: `${e.at}#${id}`, id, at: e.at, step: e.step, httpStatus: e.httpStatus, durationMs: e.durationMs,
          error: e.error ? String(e.error).slice(0, 500) : undefined, systemUser: meta.systemUser, user: e.user, expiresAt: meta.expiresAt,
        },
        ConditionExpression: 'attribute_not_exists(pk)',
      }));
    } catch (err) {
      if (err?.name !== 'ConditionalCheckFailedException') throw err;
    }
  }
  return { fields, errors: errs.length };
}

const days = [];
for (let t = Date.parse(`${FROM}T12:00:00Z`); osloDay(new Date(t)) <= osloDay(new Date()); t += 864e5) days.push(osloDay(new Date(t)));

let cycles = 0; let updated = 0; let errorRows = 0;
for (const day of days) {
  const ids = (await queryAll({ KeyConditionExpression: 'pk = :pk', ExpressionAttributeValues: { ':pk': `DAY#${day}` } })).map((r) => r.id);
  for (let i = 0; i < ids.length; i += 10) {
    const res = await Promise.all(ids.slice(i, i + 10).map(backfillCycle));
    for (const r of res) {
      if (r.skipped) continue;
      cycles += 1;
      if (Object.keys(r.fields).length) updated += 1;
      errorRows += r.errors;
    }
  }
  if (ids.length) console.log(`${day}: ${ids.length} cycles`);
}
console.log(`${DRY ? '[dry run] ' : ''}${cycles} cycles read, ${updated} ${DRY ? 'would be updated' : 'updated'}, ${errorRows} error index rows.`);
