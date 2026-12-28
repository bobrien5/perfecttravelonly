#!/usr/bin/env node
// Pull Bahia Principe's current sale prices for Caribbean / Mexico resorts and
// upsert them as Sanity deal DRAFTS. Never publishes: every id it writes starts
// with `drafts.`, and resorts that already have a published deal are skipped.
//
// Source: bahia-principe.com/en/offers/. Sale pages and their ids are looked up
// on every run. Each sale's hotel cards carry a struck-through price and a sale
// price, in USD per room per night, for ONE sample week. The copy has to say so.
// The booking engine (en.book.bahia-principe.com) is off limits: its robots.txt
// disallows /bookcore/.
//
// Usage:
//   node scripts/pull-bahia-principe-deals.mjs --smoke     # read only, no Sanity
//   node scripts/pull-bahia-principe-deals.mjs --dry-run   # show planned writes
//   node scripts/pull-bahia-principe-deals.mjs             # write drafts
//
// Exits 1 with an ERROR line on failure or when no deal qualifies.
// Reads .env.local, or the file named by VACATIONPRO_ENV_FILE.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://www.bahia-principe.com';
const OFFERS_URL = `${SITE}/en/offers/`;
const USER_AGENT = 'vacationpro-deal-bot/1.0';
const REQUEST_GAP_MS = 1100;
const COUNTRIES = new Set(['Mexico', 'Dominican Republic', 'Jamaica']);
export const MIN_SAVINGS = 0.2;
// The evergreen "families" and "adults" pages repeat the sale cards but run for
// over a year, so their end date is not a booking deadline.
const MAX_SALE_DAYS = 120;
const DAY_MS = 86400000;

// Generic stock, as in the earlier seeders. Replace before publishing.
const HERO = {
  Mexico: 'https://images.unsplash.com/photo-1519046904884-53103b34b206?w=1600&h=900&fit=crop',
  Jamaica: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1600&h=900&fit=crop',
  'Dominican Republic': 'https://images.unsplash.com/photo-1504805572947-34fad45aed93?w=1600&h=900&fit=crop',
};
const DESTINATIONS = {
  'riviera-maya': 'Riviera Maya',
  'punta-cana': 'Punta Cana',
  'la-romana': 'La Romana',
  samana: 'Samaná',
  'jamaica-ocho-rios': 'Ocho Rios',
};

// ---------- parsing ----------
const ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&(\w+);/g, (m, n) => ENTITIES[n] ?? m);
const text = (s) => decode((s ?? '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const first = (s, re) => s.match(re)?.[1];
const normName = (s) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const slugify = (s) => normName(s).replace(/ /g, '-');

/** Offer page URLs linked from the offers index. */
export function parseOfferLinks(html) {
  const links = [...html.matchAll(/href="([^"]*\/en\/offers\/[^"/?#]+\/)"/g)].map((m) => new URL(m[1], SITE));
  return [...new Set(links.filter((u) => u.origin === SITE).map((u) => u.href))];
}

/** A sale's name, hotel-card endpoint and last booking day, or null if the page has none. */
export function parseSale(html, url) {
  const cards = first(html, /data-load-hoteles-url="([^"]+)"/);
  let offer;
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const d = JSON.parse(json);
      if (d['@type'] === 'Offer') offer = d;
    } catch {
      // Other JSON-LD blocks on the page are not needed.
    }
  }
  const from = offer?.validFrom?.slice(0, 10);
  let bookBy = offer?.validThrough?.slice(0, 10);
  if (!cards || !from || !bookBy) return null;
  // Midnight means the sale ends as that day starts, so the day before is the last one.
  if (offer.validThrough.includes('T00:00:00')) {
    bookBy = new Date(Date.parse(bookBy) - DAY_MS).toISOString().slice(0, 10);
  }
  return { name: text(offer.name), url, cardsUrl: new URL(decode(cards), SITE).href, from, bookBy };
}

export function isCurrentSale(sale, today) {
  const days = (Date.parse(sale.bookBy) - Date.parse(sale.from)) / DAY_MS;
  return sale.from <= today && sale.bookBy >= today && days <= MAX_SALE_DAYS;
}

const isoDate = (dmy) => dmy?.split('/').reverse().join('-');

/** Hotel cards from one load-hoteles.php response. Missing fields come back undefined. */
export function parseCards(html) {
  return html
    .split('<div class="m-grid-item')
    .slice(1)
    .map((c) => {
      const link = first(c, /<header>\s*<a href="([^"]+)"/);
      const checkin = isoDate(first(c, /name="entrada" value="([^"]+)"/));
      const checkout = isoDate(first(c, /name="salida" value="([^"]+)"/));
      return {
        name: text(first(c, /<h2>([\s\S]*?)<\/h2>/)),
        country: text(first(c, /data-tabs="([^"]*)"/)),
        url: link && new URL(link, SITE).href,
        original: text(first(c, /class="m-tachado">([^<]*)</)),
        price: text(first(c, /<strong>([^<]*)<\/strong>/)),
        unit: text(first(c, /<small>([^<]*)<\/small>/)),
        chips: [...c.matchAll(/<div class="m-chip">([\s\S]*?)<\/div>/g)].map((m) => text(m[1])),
        adults: Number(first(decode(c), /"adults":"(\d+)"/)),
        checkin,
        checkout,
        nights: (Date.parse(checkout) - Date.parse(checkin)) / DAY_MS,
      };
    });
}

const usd = (s) => (/^\$[\d,]+(\.\d+)?$/.test(s) ? Number(s.replace(/[$,]/g, '')) : NaN);

/** Turn a card into an offer, or say why it cannot be used. */
export function qualify(card, catalog, today) {
  if (!COUNTRIES.has(card.country)) return { skip: 'outside Caribbean / Mexico' };
  const price = usd(card.price);
  const original = usd(card.original);
  if (!(price > 0) || !(original > 0)) return { skip: 'no USD before and after price' };
  if (!/per room \/ nights?/i.test(card.unit)) return { skip: `unknown price unit "${card.unit}"` };
  if (card.adults !== 2) return { skip: 'sample stay is not for 2 adults' };
  if (!(card.nights > 0) || card.checkin <= today) return { skip: 'no upcoming sample stay' };
  // "All-inclusive available" means the price shown may be for another meal plan.
  if (!card.chips.some((c) => /all.inclusive(?! available)/i.test(c))) {
    return { skip: 'all-inclusive is optional or not mentioned' };
  }
  const savings = (original - price) / original;
  if (savings < MIN_SAVINGS) return { skip: `${(savings * 100).toFixed(1)}% is below the threshold` };
  const resort = catalog.find((r) => normName(r.name) === normName(card.name));
  if (!resort) return { skip: 'not in the resort catalog' };
  if (resort.status !== 'active') {
    return { skip: `hidden in the resort catalog: ${resort.hiddenReason ?? 'no reason given'}` };
  }
  if (!resort.allInclusive) return { skip: 'catalog says not all-inclusive' };
  return { offer: { ...card, price, original, resort } };
}

/** One offer per resort: lowest price, then the earliest deadline. */
export function dedupe(offers) {
  const best = new Map();
  for (const o of offers) {
    const b = best.get(o.resort.id);
    if (!b || o.price < b.price || (o.price === b.price && o.sale.bookBy < b.sale.bookBy)) best.set(o.resort.id, o);
  }
  return [...best.values()];
}

// ---------- draft copy ----------
const fmt = (iso, opts) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });
const longDate = (iso) => fmt(iso, { month: 'long', day: 'numeric', year: 'numeric' });

export function weekLabel(checkin, checkout) {
  const [a, b] = [checkin, checkout].map((d) => fmt(d, { month: 'short', day: 'numeric' }));
  const [ya, yb] = [checkin.slice(0, 4), checkout.slice(0, 4)];
  if (ya !== yb) return `${a}, ${ya}-${b}, ${yb}`;
  return checkin.slice(0, 7) === checkout.slice(0, 7) ? `${a}-${b.split(' ')[1]}, ${ya}` : `${a}-${b}, ${ya}`;
}

/** Required wording: every draft body must carry this. */
export function sampleWeekNote(checkin, checkout) {
  const overlapsSeason = checkin.slice(5) <= '11-30' && checkout.slice(5) >= '06-01';
  return `sample week ${weekLabel(checkin, checkout)} (${overlapsSeason ? 'hurricane season — ' : ''}representative pricing only)`;
}

export function buildDeal(offer, { stay22HotelUrl, today }) {
  const { resort, sale, nights, checkin, checkout, country } = offer;
  const { name } = resort;
  // Cards are nightly, but the site shows "From $X · 7 nights", so store the stay total.
  const price = Math.round(offer.price * nights);
  const originalPrice = Math.round(offer.original * nights);
  const pct = Math.floor(((offer.original - offer.price) / offer.original) * 100 + 0.5);
  const week = weekLabel(checkin, checkout);
  const note = sampleWeekNote(checkin, checkout);
  const headline = `${pct}% off for this sample week`;
  const destination = DESTINATIONS[resort.destination] ?? resort.area ?? country;
  const adultsOnly = Boolean(resort.adultsOnly);
  const [category, categorySlug] = adultsOnly
    ? ['Adults-Only Resorts', 'adults-only']
    : ['Family Vacation Deals', 'family'];
  const address = [...new Set([resort.area, destination, country].filter(Boolean))].join(', ');
  const slug = `${slugify(name)}-all-inclusive-sale`;
  const total = `$${price.toLocaleString('en-US')}`;
  const originalTotal = `$${originalPrice.toLocaleString('en-US')}`;
  const basis =
    `${total} is ${nights} nights at Bahia Principe's advertised $${offer.price} per room per night, ` +
    `against its own pre-sale $${offer.original}`;
  const short = `${headline}, ${week}: ${nights} all-inclusive nights for two from ${total}. Other dates will vary.`;

  return {
    _type: 'deal',
    _id: `drafts.deal-${slug}`,
    title: `${name}: ${headline}, ${week}`,
    slug: { _type: 'slug', current: slug },
    resortSlug: resort.id,
    shortDescription: short,
    fullDescription:
      `${name} is ${adultsOnly ? 'an adults-only' : 'a family-friendly'} all-inclusive resort in ${address}. ` +
      `This price is for a ${note}. ${basis}, for two adults sharing a room. ` +
      `That is ${headline}, not a year-round rate. Book by ${longDate(sale.bookBy)}.`,
    heroImage: HERO[country],
    galleryImages: [],
    provider: 'Stay22 (Expedia)',
    affiliateLink: stay22HotelUrl(
      { name, address, expediaId: resort.expediaId },
      `deal_${categorySlug}_${resort.destination}`,
      { checkin, checkout, adults: 2 },
    ),
    ctaText: 'Check Availability',
    duration: `${nights} nights`,
    travelDates: `Sample week ${week}`,
    bookingWindow: `Book by ${longDate(sale.bookBy)}`,
    whatsIncluded: [
      `${nights} nights for two adults sharing a room`,
      offer.chips.some((c) => /24-hour/i.test(c)) ? '24-hour all-inclusive' : 'All-inclusive',
      ...(adultsOnly ? ['Adults only'] : []),
    ],
    disclaimer:
      `Total for two adults in one room, ${note}. Calculated from the rounded nightly prices shown on ` +
      `bahia-principe.com on ${longDate(today)}, so the booking total can differ slightly; the page does not ` +
      `say whether taxes are included. The comparison price is Bahia Principe's own. Prices and cancellation ` +
      `terms on our booking partner's site may differ. Flights are not included. Confirm the final price ` +
      `before booking.`,
    editorialNotes:
      `Price basis: ${note}. Bahia Principe's cards price no other dates. ` +
      `SOURCE (read ${today}): ${sale.url}, "${sale.name}", hotel page ${offer.url}. ${basis}. ` +
      `BEFORE PUBLISHING: remove these notes (members can see this field), check the price on Expedia via the ` +
      `CTA, and replace the stock hero image. Written by scripts/pull-bahia-principe-deals.mjs.`,
    faq: [
      {
        _key: 'faq_price',
        question: `Is ${total} per person or total?`,
        answer: `Total for two adults sharing one room for ${nights} nights, compared with ${originalTotal} before the sale.`,
      },
      { _key: 'faq_flights', question: 'Are flights included?', answer: 'No. This is a resort-only stay.' },
      {
        _key: 'faq_dates',
        question: 'Is the price the same on other dates?',
        answer: `Not necessarily. It is for a ${note}.`,
      },
    ],
    price,
    originalPrice,
    savingsAmount: originalPrice - price,
    savingsPercent: pct,
    expiresAt: sale.bookBy,
    destination,
    destinationSlug: resort.destination,
    region: destination,
    country,
    category,
    categorySlug,
    featured: false,
    isTimeshare: false,
    isAdvisorPackage: false,
    isFamilyFriendly: !adultsOnly,
    isAdultsOnly: adultsOnly,
    isLuxury: false,
    isBudget: false,
    tags: [
      `resort:${resort.id}`,
      'sample-week',
      country === 'Mexico' ? 'mexico' : 'caribbean',
      'all-inclusive',
      adultsOnly ? 'adults-only' : 'family',
    ],
    seoTitle: `${name}: ${headline} | VacationPro`,
    metaDescription: short.slice(0, 155),
  };
}

// ---------- upsert ----------
// Never overwritten on an existing draft: identity, plus what editors choose.
const KEEP = ['_id', '_type', 'slug', 'heroImage', 'galleryImages', 'featured', 'isLuxury', 'isBudget'];
// If none of these moved, the draft is left alone so copy edits survive the daily run.
const FACTS = ['price', 'originalPrice', 'expiresAt', 'travelDates'];

/** Decide what to do with one deal, given every existing deal document. */
export function planWrite(deal, existing) {
  const slug = deal.slug.current;
  const matches = existing.filter(
    (e) => e.slug === slug || e.resortSlug === deal.resortSlug || e.tags?.includes(`resort:${deal.resortSlug}`),
  );
  const live = matches.find((e) => !e._id.startsWith('drafts.'));
  if (live) return { action: 'skip', id: live._id, reason: 'already has a published deal' };
  if (matches.length > 1) {
    const ids = matches.map((e) => e._id).join(', ');
    return { action: 'skip', id: deal._id, reason: `several drafts for this resort: ${ids}` };
  }
  const [draft] = matches;
  if (!draft) return { action: 'create', id: deal._id, mutation: { create: deal } };
  if (FACTS.every((f) => draft[f] === deal[f])) return { action: 'unchanged', id: draft._id };
  const set = Object.fromEntries(Object.entries(deal).filter(([k]) => !KEEP.includes(k)));
  return { action: 'update', id: draft._id, mutation: { patch: { id: draft._id, ifRevisionID: draft._rev, set } } };
}

// ---------- I/O ----------
let lastRequest = 0;
async function get(url) {
  for (let attempt = 1; ; attempt++) {
    const wait = lastRequest + REQUEST_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastRequest = Date.now();
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(20000) });
      if (res.ok) return await res.text();
      throw Object.assign(new Error(`HTTP ${res.status} from ${url}`), { final: res.status < 500 });
    } catch (e) {
      if (e.final || attempt === 2) throw e;
    }
  }
}

/** Path prefixes robots.txt disallows for every user agent. */
export function disallowedPrefixes(robots) {
  const out = [];
  let applies = false;
  let inRules = false;
  for (const line of robots.split('\n')) {
    const [key, ...rest] = line.replace(/#.*/, '').split(':');
    const value = rest.join(':').trim();
    if (/^\s*user-agent\s*$/i.test(key)) {
      applies = (inRules ? false : applies) || value === '*';
      inRules = false;
    } else if (value) {
      inRules = true;
      if (applies && /^\s*disallow\s*$/i.test(key)) out.push(value.replace(/\*.*$/, ''));
    }
  }
  return out;
}

async function scrape(catalog, today) {
  const blocked = disallowedPrefixes(await get(`${SITE}/robots.txt`));
  const getAllowed = (url) => {
    const { pathname } = new URL(url);
    if (blocked.some((p) => pathname.startsWith(p))) throw new Error(`robots.txt disallows ${pathname}`);
    return get(url);
  };

  const offers = [];
  for (const url of parseOfferLinks(await getAllowed(OFFERS_URL))) {
    const sale = parseSale(await getAllowed(url), url);
    if (!sale || !isCurrentSale(sale, today)) {
      console.error(`Not a current sale: ${url}`);
      continue;
    }
    const cards = [];
    for (let offset = 0, more = true; more; ) {
      const page = JSON.parse(await getAllowed(`${sale.cardsUrl}&offset=${offset}&zona=0`));
      cards.push(...parseCards(page.html));
      more = page.hasMore && page.nextOffset > offset;
      offset = page.nextOffset;
      if (!more && cards.length !== page.total) {
        throw new Error(`"${sale.name}": parsed ${cards.length} of ${page.total} hotels, the markup may have changed`);
      }
    }
    console.error(`Sale "${sale.name}": ${cards.length} hotels, book by ${sale.bookBy}`);
    for (const card of cards) {
      const { offer, skip } = qualify(card, catalog, today);
      if (offer) offers.push({ ...offer, sale });
      else if (COUNTRIES.has(card.country)) console.error(`  skipped ${card.name}: ${skip}`);
    }
  }
  return dedupe(offers);
}

function sanityClient() {
  const file = process.env.VACATIONPRO_ENV_FILE || path.join(ROOT, '.env.local');
  const env = { ...process.env };
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m) env[m[1]] ??= m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  }
  for (const k of ['NEXT_PUBLIC_SANITY_PROJECT_ID', 'SANITY_API_WRITE_TOKEN']) {
    if (!env[k]) throw new Error(`${k} is not set (looked in ${file})`);
  }
  const dataset = env.NEXT_PUBLIC_SANITY_DATASET || 'production';
  const version = env.NEXT_PUBLIC_SANITY_API_VERSION || '2026-03-09';
  const base = `https://${env.NEXT_PUBLIC_SANITY_PROJECT_ID}.api.sanity.io/v${version}/data`;
  const call = async (url, body) => {
    const res = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${env.SANITY_API_WRITE_TOKEN}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) throw new Error(`Sanity HTTP ${res.status}: ${(await res.text()).slice(0, 500)}`);
    return res.json();
  };
  return {
    query: async (groq) =>
      (await call(`${base}/query/${dataset}?perspective=raw&query=${encodeURIComponent(groq)}`)).result,
    mutate: (mutations) => call(`${base}/mutate/${dataset}`, { mutations }),
  };
}

async function main() {
  const args = process.argv.slice(2);
  const unknown = args.filter((a) => !['--smoke', '--dry-run'].includes(a));
  if (unknown.length) throw new Error(`Unknown option: ${unknown.join(' ')}`);
  const today = new Date().toISOString().slice(0, 10);
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/resorts/catalog.generated.json'), 'utf8'));
  const { require: tsRequire } = await import('tsx/cjs/api');
  const { stay22HotelUrl } = tsRequire('../src/lib/monetization/stay22.ts', import.meta.url);

  const deals = (await scrape(catalog, today)).map((o) => buildDeal(o, { stay22HotelUrl, today }));
  if (!deals.length) {
    throw new Error('0 deals returned. Either no Bahia Principe sale is running or the page markup changed.');
  }
  for (const d of deals) console.log(`${d.savingsPercent}%  $${d.price} (was $${d.originalPrice})  ${d.resortSlug}`);
  if (args.includes('--smoke')) {
    console.log(`Smoke test passed: ${deals.length} deals.`);
    return;
  }

  const sanity = sanityClient();
  const existing = await sanity.query(
    `*[_type == "deal"]{_id, _rev, "slug": slug.current, resortSlug, tags, ${FACTS.join(', ')}}`,
  );
  const plan = deals.map((d) => planWrite(d, existing));
  for (const p of plan) console.log(`${p.action}  ${p.id}${p.reason ? `  (${p.reason})` : ''}`);
  const writes = plan.filter((p) => p.mutation);
  if (writes.some((p) => !p.id.startsWith('drafts.'))) throw new Error('Refusing to write a non-draft document');
  if (args.includes('--dry-run')) {
    console.log(`Dry run: ${writes.length} drafts would be written.`);
    return;
  }
  // One transaction: every draft is written, or none are.
  if (writes.length) await sanity.mutate(writes.map((p) => p.mutation));
  console.log(`Wrote ${writes.length} drafts.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  main().catch((e) => {
    console.error(`ERROR: Bahia Principe deals: ${e.message}`);
    process.exitCode = 1;
  });
}
