import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { stay22HotelUrl } from '@/lib/monetization/stay22';
import catalog from '@/data/resorts/catalog.generated.json';
import {
  buildDeal,
  dedupe,
  disallowedPrefixes,
  isCurrentSale,
  parseCards,
  parseOfferLinks,
  parseSale,
  planWrite,
  qualify,
  sampleWeekNote,
  weekLabel,
} from '../../scripts/pull-bahia-principe-deals.mjs';

// Trimmed copies of real responses from 2026-12-28.
const fixture = (n: string) => fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8');
const TODAY = '2026-12-28';
const FLASH = 'https://www.bahia-principe.com/en/offers/flash-sale-usa/';
const cards = parseCards(fixture('bahia-cards.html'));
const card = (name: string) => cards.find((c: { name: string }) => c.name.includes(name))!;
const sale = parseSale(fixture('bahia-flash.html'), FLASH)!;
const tulum = () => ({ ...qualify(card('Tulum'), catalog, TODAY).offer!, sale });
const deal = () => buildDeal(tulum(), { stay22HotelUrl, today: TODAY });

describe('sale discovery', () => {
  it('finds offer pages on the site only', () => {
    const html = `<a href="${FLASH}">a</a><a href="/en/offers/early-booking/">b</a><a href="${FLASH}">a</a>
      <a href="https://www.bahia-principe.com/en/offers/">index</a><a href="https://evil.test/en/offers/x/">c</a>`;
    expect(parseOfferLinks(html)).toEqual([FLASH, 'https://www.bahia-principe.com/en/offers/early-booking/']);
  });

  it('reads the card endpoint and the last booking day', () => {
    expect(sale.bookBy).toBe('2027-01-04');
    expect(sale.cardsUrl).toContain('ofertaId=80&limit=6');
    expect(isCurrentSale(sale, TODAY)).toBe(true);
    expect(isCurrentSale(sale, '2027-01-05')).toBe(false);
  });

  it('ignores evergreen pages and pages without cards', () => {
    expect(isCurrentSale(parseSale(fixture('bahia-families.html'), 'x')!, TODAY)).toBe(false);
    expect(parseSale('<html></html>', 'x')).toBeNull();
  });
});

describe('qualify', () => {
  it('parses a card', () => {
    expect(card('Tulum')).toMatchObject({
      country: 'Mexico', original: '$497', price: '$274', adults: 2, nights: 7,
      checkin: '2027-08-21', checkout: '2027-08-28',
      url: 'https://www.bahia-principe.com/en/mexico/riviera-maya/resort-tulum/',
    });
  });

  it('keeps qualifying resorts and explains the rest', () => {
    expect(qualify(card('Tulum'), catalog, TODAY).offer?.resort.id).toBe('bahia-principe-explore-tulum');
    expect(qualify(card('Sian Ka'), catalog, TODAY).offer?.resort.id).toBe('bahia-principe-escape-sian-ka-an');
    expect(qualify(card('Coba'), catalog, TODAY).skip).toMatch(/17\.4% is below/);
    expect(qualify(card('Explore Jamaica'), catalog, TODAY).skip).toMatch(/Temporarily closed/);
    expect(qualify(card('Tenerife'), catalog, TODAY).skip).toMatch(/outside/);
  });

  it('rejects prices it cannot read safely', () => {
    const c = card('Tulum');
    expect(qualify({ ...c, price: '274 €' }, catalog, TODAY).skip).toMatch(/USD/);
    expect(qualify({ ...c, original: '' }, catalog, TODAY).skip).toMatch(/USD/);
    expect(qualify({ ...c, unit: 'Per person' }, catalog, TODAY).skip).toMatch(/unit/);
    expect(qualify({ ...c, chips: ['All inclusive available'] }, catalog, TODAY).skip).toMatch(/optional/);
    expect(qualify({ ...c, checkin: undefined, nights: NaN }, catalog, TODAY).skip).toMatch(/sample stay/);
    expect(qualify(c, catalog, '2027-08-21').skip).toMatch(/sample stay/);
  });

  it('keeps the lowest price, then the earliest deadline', () => {
    const a = tulum();
    const later = { ...a, sale: { ...sale, bookBy: '2027-01-06' } };
    expect(dedupe([later, a])).toEqual([a]);
    const cheaper = { ...later, price: 200 };
    expect(dedupe([a, cheaper])).toEqual([cheaper]);
  });
});

describe('draft copy', () => {
  it('names the sample week in the body and never claims a resort-wide discount', () => {
    const d = deal();
    const required = 'sample week Aug 21-28, 2027 (hurricane season — representative pricing only)';
    expect(d.fullDescription).toContain(required);
    expect(d.disclaimer).toContain(required);
    expect(d.editorialNotes).toContain(required);
    expect(d.title).toBe('Bahia Principe Explore Tulum: 45% off for this sample week, Aug 21-28, 2027');
    expect(JSON.stringify(d)).not.toMatch(/% off (?!for this sample week)/);
  });

  it('stores the stay total, a draft id and a Stay22 link', () => {
    const d = deal();
    expect(d).toMatchObject({ price: 1918, originalPrice: 3479, savingsPercent: 45, expiresAt: '2027-01-04' });
    expect(d.resortSlug).toBe('bahia-principe-explore-tulum');
    expect(d._id).toMatch(/^drafts\./);
    const url = new URL(d.affiliateLink);
    expect(url.origin + url.pathname).toBe('https://www.stay22.com/allez/expedia');
    expect(url.searchParams.get('checkin')).toBe('2027-08-21');
  });

  it('labels weeks that cross months or fall outside hurricane season', () => {
    expect(weekLabel('2027-08-28', '2027-09-04')).toBe('Aug 28-Sep 4, 2027');
    expect(weekLabel('2027-12-28', '2028-01-04')).toBe('Dec 28, 2027-Jan 4, 2028');
    expect(sampleWeekNote('2027-02-13', '2027-02-20')).toBe('sample week Feb 13-20, 2027 (representative pricing only)');
  });
});

describe('planWrite', () => {
  const OLD = {
    _id: 'drafts.deal-bahia-principe-explore-tulum-7-nights-jan-apr-2027', _rev: 'r1',
    slug: 'bahia-principe-explore-tulum-7-nights-jan-apr-2027', resortSlug: 'bahia-principe-explore-tulum',
    price: 2432, originalPrice: 3465, expiresAt: '2027-01-04', travelDates: 'January - April 2027',
  };

  it('creates a draft for a new resort', () => {
    expect(planWrite(deal(), []).mutation).toHaveProperty('create._id', deal()._id);
  });

  it('updates an existing draft in place, keeping its slug and image', () => {
    const p = planWrite(deal(), [OLD]);
    expect(p).toMatchObject({ action: 'update', id: OLD._id });
    expect(p.mutation!.patch!.set).toMatchObject({ price: 1918 });
    for (const k of ['_id', 'slug', 'heroImage', 'featured']) expect(p.mutation!.patch!.set).not.toHaveProperty(k);
  });

  it('leaves an unchanged draft alone', () => {
    const { price, originalPrice, expiresAt, travelDates } = deal();
    expect(planWrite(deal(), [{ ...OLD, price, originalPrice, expiresAt, travelDates }])).toEqual({
      action: 'unchanged', id: OLD._id,
    });
  });

  it('never touches published deals or guesses between drafts', () => {
    expect(planWrite(deal(), [OLD, { ...OLD, _id: 'deal-x' }])).toMatchObject({ action: 'skip', id: 'deal-x' });
    expect(planWrite(deal(), [OLD, { ...OLD, _id: 'drafts.deal-y' }]).action).toBe('skip');
  });
});

it('reads robots.txt rules for every user agent', () => {
  const robots = 'User-agent: *\nDisallow: /a/\nDisallow: /b*x\n\nUser-agent: Foo\nDisallow: /c/\n';
  expect(disallowedPrefixes(robots)).toEqual(['/a/', '/b']);
});
