#!/usr/bin/env node
// Pull Caribbean / Mexico all-inclusive deals from the Travelpayouts Hotellook
// Partner API and emit a JSON array that `scripts/add-jan-apr-2027-ai-deals.py`
// can consume. This script never writes to Sanity -- seeding happens in a
// separate step.
//
// Docs: https://support.travelpayouts.com/hc/en-us/articles/203956163
//
// Usage:
//   node scripts/pull-hotellook-deals.mjs --limit 20 \
//     --checkin 2027-02-13 --checkout 2027-02-20 --min-savings 0.20

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

// ---------- env ----------
function loadEnvLocal() {
  const p = path.join(ROOT, '.env.local');
  const out = {};
  if (!fs.existsSync(p)) return out;
  for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#') || !t.includes('=')) continue;
    const idx = t.indexOf('=');
    const k = t.slice(0, idx).trim();
    const v = t.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    out[k] = v;
  }
  return out;
}
const ENV = { ...loadEnvLocal(), ...process.env };
const TOKEN = ENV.TRAVELPAYOUTS_TOKEN;
if (!TOKEN) {
  console.error('ERROR: TRAVELPAYOUTS_TOKEN not set in .env.local');
  process.exit(1);
}
const MARKER = ENV.TRAVELPAYOUTS_MARKER || '';

// ---------- flags ----------
const ARGS = process.argv.slice(2);
function flag(name, def) {
  const i = ARGS.indexOf(`--${name}`);
  return i >= 0 && i + 1 < ARGS.length ? ARGS[i + 1] : def;
}
const LIMIT = Math.max(1, parseInt(flag('limit', '20'), 10));
const CHECKIN = flag('checkin', '2027-02-13');
const CHECKOUT = flag('checkout', '2027-02-20');
const MIN_SAVINGS = parseFloat(flag('min-savings', '0.20'));
const CURRENCY = flag('currency', 'usd');
const ADULTS = parseInt(flag('adults', '2'), 10);

function nightsBetween(a, b) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}
const NIGHTS = Math.max(1, nightsBetween(CHECKIN, CHECKOUT));

// ---------- catalog ----------
const CATALOG = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'src', 'data', 'resorts', 'catalog.generated.json'), 'utf8'),
);
const bySlug = new Map();
const byNormName = new Map();
const normName = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
for (const r of CATALOG) {
  bySlug.set(r.id, r);
  byNormName.set(normName(r.name), r);
}
function resolveResort(hotelName) {
  const n = normName(hotelName);
  if (byNormName.has(n)) return byNormName.get(n);
  for (const [k, v] of byNormName) {
    if (k === n) continue;
    if (k.includes(n) || n.includes(k)) {
      // require at least 6 chars of overlap to avoid 'hotel' matching everything
      if (n.length >= 6 || k.length >= 6) return v;
    }
  }
  return null;
}

// ---------- destinations ----------
// Caribbean + Mexico query seeds; `destination` is the catalog slug we try to
// match against. The Hotellook `location` parameter accepts a city name.
const DESTS = [
  { query: 'Cancun', destination: 'cancun', country: 'Mexico', region: 'Caribbean (Mexico)' },
  { query: 'Playa del Carmen', destination: 'riviera-maya', country: 'Mexico', region: 'Riviera Maya' },
  { query: 'Tulum', destination: 'riviera-maya', country: 'Mexico', region: 'Riviera Maya' },
  { query: 'Cozumel', destination: 'cozumel', country: 'Mexico', region: 'Caribbean (Mexico)' },
  { query: 'Cabo San Lucas', destination: 'cabo-san-lucas', country: 'Mexico', region: 'Pacific Mexico' },
  { query: 'Puerto Vallarta', destination: 'puerto-vallarta', country: 'Mexico', region: 'Pacific Mexico' },
  { query: 'Punta Cana', destination: 'punta-cana', country: 'Dominican Republic', region: 'Caribbean' },
  { query: 'La Romana', destination: 'la-romana', country: 'Dominican Republic', region: 'Caribbean' },
  { query: 'Montego Bay', destination: 'jamaica-montego-bay', country: 'Jamaica', region: 'Caribbean' },
  { query: 'Negril', destination: 'jamaica-negril', country: 'Jamaica', region: 'Caribbean' },
  { query: 'Ocho Rios', destination: 'jamaica-ocho-rios', country: 'Jamaica', region: 'Caribbean' },
  { query: 'Palm Beach Aruba', destination: 'aruba', country: 'Aruba', region: 'Caribbean' },
  { query: 'Nassau', destination: 'bahamas', country: 'Bahamas', region: 'Caribbean' },
  { query: 'Providenciales', destination: 'turks-and-caicos', country: 'Turks and Caicos', region: 'Caribbean' },
  { query: 'Castries', destination: 'saint-lucia', country: 'St. Lucia', region: 'Caribbean' },
  { query: 'St Johns Antigua', destination: 'antigua', country: 'Antigua and Barbuda', region: 'Caribbean' },
  { query: 'Bridgetown', destination: 'barbados', country: 'Barbados', region: 'Caribbean' },
];

// ---------- all-inclusive heuristic ----------
// Hotellook's cache endpoint does not expose a boolean all-inclusive flag.
// We filter on well-known AI brand prefixes; the seeder double-checks against
// the catalog's `allInclusive` field, so this is intentionally generous.
const AI_BRANDS = new RegExp(
  [
    'iberostar', 'riu', 'barcel[oó]', 'moon palace', 'grand velas', 'secrets ',
    'dreams ', 'sandals', 'beaches ', 'club med', 'excellence ', 'hard rock',
    'hyatt ziva', 'hyatt zilara', 'melia', 'melía', 'paradisus', 'bahia principe',
    'azul ', 'karisma', 'palladium', 'now ', 'breathless', 'zoetry', 'finest ',
    'unico ', 'royalton', 'catalonia', 'occidental', 'sunscape', 'temptation ',
    'desire ', 'el dorado', 'generations ', 'gran palladium', 'oasis ', 'pueblo bonito',
    'secrets maroma', 'iberotel', 'majestic ', 'blue diamond', 'ocean coral',
    'ocean riviera', 'playa hotels', 'jewel ', 'sanctuary cap cana', 'bavaro',
    'all inclusive', 'all-inclusive',
  ].join('|'),
  'i',
);

// ---------- fetch ----------
async function hotellookCache(query) {
  const url = new URL('https://engine.hotellook.com/api/v2/cache.json');
  url.search = new URLSearchParams({
    location: query,
    currency: CURRENCY,
    checkIn: CHECKIN,
    checkOut: CHECKOUT,
    limit: '50',
    token: TOKEN,
  }).toString();
  const res = await fetch(url, {
    headers: { 'User-Agent': 'vacationpro/pull-hotellook-deals', Accept: 'application/json' },
  });
  const text = await res.text();
  if (!res.ok) {
    const snippet = text.slice(0, 160).replace(/\s+/g, ' ');
    throw new Error(`HTTP ${res.status}: ${snippet}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`non-JSON response (first 120 chars): ${text.slice(0, 120)}`);
  }
}

// Build the Hotellook deeplink. hotelId lets us land on the exact property.
function hotellookDeeplink({ hotelId, locationId, hotelName }) {
  const params = new URLSearchParams({
    checkIn: CHECKIN,
    checkOut: CHECKOUT,
    adults: String(ADULTS),
    currency: CURRENCY,
  });
  if (MARKER) params.set('marker', MARKER);
  if (hotelId) params.set('hotelId', String(hotelId));
  else if (locationId) params.set('locationId', String(locationId));
  if (hotelName) params.set('utm_source', 'vacationpro');
  return `https://search.hotellook.com/hotels?${params.toString()}`;
}

// ---------- highlights ----------
function highlightsFor(resort, dest) {
  const h = [];
  if (resort.adultsOnly) h.push('Adults-only property');
  if (resort.allInclusive) h.push('All-inclusive dining, drinks and activities');
  if (resort.hasKidsClub) h.push('Kids club and family-friendly amenities');
  if (resort.hasWaterPark) h.push('On-site water park');
  if (resort.beach?.swimmable) h.push('Swimmable beach out front');
  if (typeof resort.restaurantsCount === 'number' && resort.restaurantsCount >= 4) {
    h.push(`${resort.restaurantsCount} on-site restaurants`);
  }
  if (Array.isArray(resort.inclusions) && resort.inclusions[0]) {
    h.push(resort.inclusions[0]);
  }
  if (!h.length) h.push(`All-inclusive stay in ${dest.region}`);
  return h.slice(0, 5);
}

// ---------- run ----------
const kept = [];
const seenSlugs = new Set();
let skippedUnmatched = 0;
let skippedLowSavings = 0;
let skippedNotAI = 0;
const destErrors = [];

for (const dest of DESTS) {
  if (kept.length >= LIMIT) break;
  let payload;
  try {
    payload = await hotellookCache(dest.query);
  } catch (e) {
    destErrors.push(`${dest.query}: ${e.message}`);
    continue;
  }
  const items = Array.isArray(payload) ? payload : [];
  for (const it of items) {
    if (kept.length >= LIMIT) break;
    const name = it.hotelName || it.hotel_name || '';
    if (!name) continue;
    if (!AI_BRANDS.test(name)) {
      skippedNotAI++;
      continue;
    }
    const priceAvg = Number(it.priceAvg ?? 0);
    const priceFrom = Number(it.priceFrom ?? 0);
    if (!priceFrom || priceFrom <= 0 || !priceAvg || priceAvg <= 0 || priceFrom > priceAvg) continue;
    const savingsPct = (priceAvg - priceFrom) / priceAvg;
    if (savingsPct < MIN_SAVINGS) {
      skippedLowSavings++;
      continue;
    }
    const match = resolveResort(name);
    if (!match) {
      skippedUnmatched++;
      continue;
    }
    if (seenSlugs.has(match.id)) continue;
    seenSlugs.add(match.id);

    const hotelId = it.hotelId ?? it.hotel_id;
    const locationId = it.locationId ?? it.location_id;
    kept.push({
      resortName: match.name,
      resortSlug: match.id,
      destination: match.destination,
      destinationLabel: dest.region,
      country: match.country,
      travelWindow: { checkIn: CHECKIN, checkOut: CHECKOUT, nights: NIGHTS, adults: ADULTS },
      totalPrice: Math.round(priceFrom),
      rackPrice: Math.round(priceAvg),
      pricePerPerson: Math.round(priceFrom / Math.max(1, ADULTS)),
      priceBasis: `total price in USD for ${ADULTS} adults, ${NIGHTS} night${NIGHTS === 1 ? '' : 's'}`,
      savingsPct: Math.round(savingsPct * 100),
      currency: 'USD',
      includesFlight: false,
      highlights: highlightsFor(match, dest),
      sourceUrl: hotellookDeeplink({ hotelId, locationId, hotelName: name }),
      hotellookHotelId: hotelId || null,
      source: 'hotellook',
      fetchedAt: new Date().toISOString(),
    });
  }
}

// ---------- output ----------
process.stdout.write(JSON.stringify(kept, null, 2) + '\n');

console.error(
  `\nhotellook: kept=${kept.length} limit=${LIMIT} ` +
    `skipped_unmatched=${skippedUnmatched} skipped_low_savings=${skippedLowSavings} ` +
    `skipped_not_ai=${skippedNotAI} dest_errors=${destErrors.length}`,
);
if (destErrors.length) {
  for (const e of destErrors) console.error(`  - ${e}`);
}
if (kept.length === 0) process.exitCode = 2;
