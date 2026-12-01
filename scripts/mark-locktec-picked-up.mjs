// One-off: mark pakkeboks parcels as picked up when Locktec never sent their
// final status (they show as "I boks" in Grafana forever). Sets manualPickupAt
// on each fill's META; locktecStats then counts them as "Hentet (antatt)" and
// drops them from "Pakker i boks nå".
//
//   node --env-file=.env scripts/mark-locktec-picked-up.mjs 2631172 2631967 [--dry-run]
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';

const DRY = process.argv.includes('--dry-run');
const ORDERS = process.argv.slice(2).filter((a) => /^\d+$/.test(a));
const TABLE = process.env.LOCKTEC_LOG_TABLE;
const REGION = process.env.LOCKTEC_LOG_REGION || process.env.ERP_AWS_REGION || 'eu-west-1';
const endpoint = process.env.DYNAMODB_ENDPOINT || undefined;
if (!TABLE) { console.error('LOCKTEC_LOG_TABLE is not set.'); process.exit(1); }
if (!ORDERS.length) { console.error('Give one or more order numbers.'); process.exit(1); }

const credentials = endpoint
  ? { accessKeyId: 'local', secretAccessKey: 'local' }
  : process.env.ERP_AWS_ACCESS_KEY_ID ? { accessKeyId: process.env.ERP_AWS_ACCESS_KEY_ID, secretAccessKey: process.env.ERP_AWS_SECRET_ACCESS_KEY } : undefined;
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION, endpoint, credentials }));
const FINAL = ['FINISHED', 'INCUSTODY', 'EXPIRED', 'CANCELLED', 'CANCELED'];
const now = new Date().toISOString();

for (const ordre of ORDERS) {
  const { Items = [] } = await ddb.send(new QueryCommand({ TableName: TABLE, KeyConditionExpression: 'pk = :pk', ExpressionAttributeValues: { ':pk': `ORDRE#${ordre}` } }));
  if (!Items.length) { console.log(`${ordre}: no cycles found`); continue; }
  for (const { id } of Items) {
    const { Item: m } = await ddb.send(new GetCommand({ TableName: TABLE, Key: { pk: `CYCLE#${id}`, sk: 'META' } }));
    const label = `${ordre} ${id.slice(0, 8).toUpperCase()} ${m?.systemUser || ''} ${m?.lockerStatus || '-'}`;
    if (!m || m.mergedInto || !['innmelding', 'webhook'].includes(m.kind)) { console.log(`${label}: skipped (${m?.mergedInto ? 'merged' : m?.kind || 'missing'})`); continue; }
    if (m.finishedAt || m.incustodyAt || FINAL.includes(m.lockerStatus)) { console.log(`${label}: already final, skipped`); continue; }
    if (m.manualPickupAt) { console.log(`${label}: already marked ${m.manualPickupAt}`); continue; }
    if (!DRY) {
      await ddb.send(new UpdateCommand({ TableName: TABLE, Key: { pk: `CYCLE#${id}`, sk: 'META' }, UpdateExpression: 'SET manualPickupAt = :t', ExpressionAttributeValues: { ':t': now } }));
    }
    console.log(`${label}: ${DRY ? 'would mark' : 'marked'} picked up`);
  }
}
