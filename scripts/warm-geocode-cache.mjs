// One-off: pre-fill the permanent geocode cache (GEOCODE_CACHE_TABLE) with
// every customer's street address, so the first map load after the
// address-first geocoding change does not have to walk ~2000 Google lookups
// from a rep's browser. Writes exactly what /api/geocode would have written
// for the same address string, so the app finds the entries as cache hits.
//
//   node --env-file=.env scripts/warm-geocode-cache.mjs --token <ERP JWT> [--base https://www3.bildeler.no] [--dry-run] [--limit 50]
//   node --env-file=.env scripts/warm-geocode-cache.mjs --customers kunder.json [--dry-run]
//
// --token     a logged-in ERP token (localStorage "authToken" in the ERP app)
//             with ERP_Besoksplan access; customers are fetched per seller.
// --base      ERP host the customers are fetched from; defaults to
//             NEXT_PUBLIC_BASE_URL from .env. Use the production host for the
//             real warm-up — addresses in staging may be stale.
// --customers skip the ERP and read a JSON array of customer records instead.
// --dry-run   look everything up but never write to DynamoDB.
// --limit N   only handle the first N customers (for a trial run).
//
// Safe to re-run: addresses already in the cache are skipped, so a second run
// costs nothing at Google. Needs GetItem+PutItem on the table (the
// erp-app-runtime user has them) and NEXT_PUBLIC_GOOGLE_MAPS_API_KEY.
import { readFile } from 'node:fs/promises';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { buildAddressQuery, buildNameQuery } from '../src/utils/crm/geocodeQuery.js';
import { getCustomerCoordinates } from '../src/utils/crm/customer.js';

const isPrecise = (t) => t === 'ROOFTOP' || t === 'RANGE_INTERPOLATED';
const ERP_COORDS_MAX_DRIFT_M = 300; // keep equal to ERP_COORDS_MAX_DRIFT_M in src/utils/crm/geocode.js
const distanceM = (a, b) => {
  const toRad = (v) => (v * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
};

const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const DRY = process.argv.includes('--dry-run');
const LIMIT = Number(arg('--limit')) || Infinity;
const TOKEN = arg('--token') || process.env.ERP_TOKEN || '';
const BASE = (arg('--base') || process.env.NEXT_PUBLIC_BASE_URL || '').replace(/\/$/, '');
const CUSTOMERS_FILE = arg('--customers');
const TABLE = process.env.GEOCODE_CACHE_TABLE;
const REGION = process.env.GEOCODE_REGION || process.env.ERP_AWS_REGION || 'eu-west-1';
const API_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '';
const GOOGLE_DELAY_MS = 120; // ~8/s, well under the 50 QPS Geocoding limit

if (!TABLE) { console.error('GEOCODE_CACHE_TABLE is not set.'); process.exit(1); }
if (!API_KEY) { console.error('NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is not set.'); process.exit(1); }
if (!CUSTOMERS_FILE && !TOKEN) { console.error('Pass --token <ERP JWT> (or ERP_TOKEN) or --customers <file.json>.'); process.exit(1); }

const credentials = process.env.ERP_AWS_ACCESS_KEY_ID
  ? { accessKeyId: process.env.ERP_AWS_ACCESS_KEY_ID, secretAccessKey: process.env.ERP_AWS_SECRET_ACCESS_KEY }
  : undefined;
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION, credentials }), { marshallOptions: { removeUndefinedValues: true } });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function loadCustomers() {
  if (CUSTOMERS_FILE) {
    const parsed = JSON.parse(await readFile(CUSTOMERS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : parsed?.data?.customers || [];
  }
  // The ERP scopes filtrerKunder to one seller per request (without
  // `selger` it is the token's own customers only, even for an admin), so
  // fetch per seller and merge — the same list /kart offers in its seller
  // picker.
  const headers = { Accept: 'application/json', Authorization: `Bearer ${TOKEN}` };
  const get = async (path) => {
    const res = await fetch(`${BASE}${path}`, { headers });
    if (res.status === 401 || res.status === 403) throw new Error(`ERP rejected the token (${res.status}). Log in again and copy a fresh authToken.`);
    if (!res.ok) throw new Error(`ERP request failed (${res.status}) for ${path}`);
    return res.json();
  };
  const access = await get('/api/erp/tilganger/ERP_Besoksplan');
  const sellers = [...new Set((access?.data?.Brukere || []).map((u) => u.Initialer).filter(Boolean))];
  if (sellers.length === 0) throw new Error('No sellers returned by the ERP.');
  const all = new Map();
  for (const seller of sellers) {
    const data = await get(`/api/erp/besoksplan/filtrerKunder?antall=1000000&vis_alle=1&selger=${encodeURIComponent(seller)}`);
    const list = data?.data?.customers || [];
    for (const c of list) all.set(c.Nr, c);
    console.log(`  ${seller}: ${list.length} customers`);
  }
  return [...all.values()];
}

async function readCache(address) {
  const { Item } = await ddb.send(new GetCommand({ TableName: TABLE, Key: { address } }));
  return Item || null;
}

async function writeCache(address, item) {
  if (DRY) return;
  await ddb.send(new PutCommand({ TableName: TABLE, Item: { address, ...item, cachedAt: new Date().toISOString() } }));
}

// Mirrors the Google call in src/app/api/geocode/route.js — same URL, same
// "first result wins" rule — so a pre-warmed entry is indistinguishable
// from one the app wrote itself.
async function geocodeViaGoogle(address) {
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${API_KEY}`;
  const res = await fetch(url);
  const data = await res.json();
  if (['OVER_QUERY_LIMIT', 'REQUEST_DENIED', 'UNKNOWN_ERROR'].includes(data.status)) {
    throw new Error(`Google: ${data.status} ${data.error_message || ''}`.trim());
  }
  if (data.status !== 'OK' || !data.results?.[0]) return { notFound: true, status: data.status };
  const r = data.results[0];
  return { lat: r.geometry.location.lat, lng: r.geometry.location.lng, locationType: r.geometry.location_type, formatted: r.formatted_address };
}

const customers = (await loadCustomers()).filter((c) => c && c.Nr && c.Navn).slice(0, LIMIT);
console.log(`${customers.length} customers${DRY ? ' (dry run — nothing is written)' : ''}`);

const stats = { backendCoords: 0, noStreet: 0, alreadyCached: 0, refreshed: 0, geocoded: 0, notFound: 0, approximate: 0, nameFallbackNeeded: 0, erpDrift: 0, errors: 0 };
const notFoundList = [];
const approxList = [];
const driftList = [];

// Which address strings need a Google lookup. Deduplicate: several customers
// may share one street address (that is exactly the business-park case).
// Customers with ERP coordinates are included too: the map checks their
// street address against those coordinates, so that lookup should also be
// a cache hit.
const addressToCustomers = new Map();
for (const c of customers) {
  if (getCustomerCoordinates(c)) stats.backendCoords += 1;
  const q = buildAddressQuery(c);
  if (!q) { stats.noStreet += 1; continue; }
  const list = addressToCustomers.get(q);
  if (list) list.push(c); else addressToCustomers.set(q, [c]);
}
const addresses = [...addressToCustomers.keys()];
console.log(`${addresses.length} distinct street addresses to check (${stats.backendCoords} customers also have coordinates from the ERP, ${stats.noStreet} have no usable street address)`);

// Which customers would the map move away from their ERP coordinates?
const noteDrift = (address, point) => {
  if (!point.precise) return;
  for (const c of addressToCustomers.get(address)) {
    const erp = getCustomerCoordinates(c);
    if (!erp) continue;
    const d = distanceM(erp, point);
    if (d > ERP_COORDS_MAX_DRIFT_M) { stats.erpDrift += 1; driftList.push(`${c.Nr} ${c.Navn}  ${address}  ERP-punkt ligger ${Math.round(d)} m unna`); }
  }
};

// Phase 1: what is already cached? Parallel GetItem, 25 at a time.
const toGeocode = [];
for (let i = 0; i < addresses.length; i += 25) {
  await Promise.all(addresses.slice(i, i + 25).map(async (address) => {
    try {
      const hit = await readCache(address);
      if (hit?.notFound) {
        stats.alreadyCached += 1;
        notFoundList.push(`${address}  (cached miss)`);
      } else if (hit && typeof hit.precise === 'boolean') {
        stats.alreadyCached += 1;
        noteDrift(address, hit);
      } else {
        // Missing, or written before the precision flag existed — re-geocode
        // so the map can tell a building match from a town centre.
        if (hit) stats.refreshed += 1;
        toGeocode.push(address);
      }
    } catch (err) {
      stats.errors += 1;
      console.error('Cache read failed:', address, err.message);
    }
  }));
}
console.log(`${stats.alreadyCached} already cached, ${toGeocode.length} to geocode via Google (≈ $${(toGeocode.length * 0.005).toFixed(2)} at list price)`);

// Phase 2: Google, one at a time with a small delay, written straight away so
// an interrupted run keeps what it did.
let n = 0;
for (const address of toGeocode) {
  n += 1;
  try {
    const result = await geocodeViaGoogle(address);
    if (result.notFound) {
      stats.notFound += 1;
      notFoundList.push(`${address}  (${result.status})`);
      await writeCache(address, { notFound: true });
      // The map will fall back to the name query for these customers. Make
      // sure that one is cached too, so the fallback is also free.
      for (const c of addressToCustomers.get(address)) {
        const nameQuery = buildNameQuery(c);
        if (await readCache(nameQuery)) continue;
        stats.nameFallbackNeeded += 1;
        await sleep(GOOGLE_DELAY_MS);
        const byName = await geocodeViaGoogle(nameQuery);
        await writeCache(nameQuery, byName.notFound ? { notFound: true } : { lat: byName.lat, lng: byName.lng, precise: isPrecise(byName.locationType) });
      }
    } else {
      stats.geocoded += 1;
      const precise = isPrecise(result.locationType);
      if (!precise) {
        stats.approximate += 1;
        approxList.push(`${address}  →  ${result.formatted} (${result.locationType})`);
      }
      noteDrift(address, { ...result, precise });
      await writeCache(address, { lat: result.lat, lng: result.lng, precise });
    }
  } catch (err) {
    stats.errors += 1;
    console.error(`Failed: ${address}: ${err.message}`);
    if (/OVER_QUERY_LIMIT|REQUEST_DENIED/.test(err.message)) { console.error('Stopping — fix the key/quota and re-run; what is done so far is kept.'); break; }
  }
  if (n % 100 === 0 || n === toGeocode.length) console.log(`  ${n}/${toGeocode.length} …`);
  await sleep(GOOGLE_DELAY_MS);
}

console.log('\nDone.', stats);
if (driftList.length) {
  console.log(`\n${driftList.length} customers whose ERP coordinates are more than ${ERP_COORDS_MAX_DRIFT_M} m from their street address — the map will show the address instead:`);
  driftList.forEach((l) => console.log('  ' + l));
}
if (approxList.length) {
  console.log(`\n${approxList.length} addresses Google could only place approximately (check these on the map):`);
  approxList.forEach((l) => console.log('  ' + l));
}
if (notFoundList.length) {
  console.log(`\n${notFoundList.length} street addresses Google did not find (the map falls back to company name for these):`);
  notFoundList.forEach((l) => console.log('  ' + l));
}
