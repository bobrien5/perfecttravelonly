import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { stay22HotelUrl } from '@/lib/monetization/stay22';
import catalog from '@/data/resorts/catalog.generated.json';
import {
  buildDeal,
  dedupe,
  disallowedPrefixes,
  dealWindow,
  parseCards,
  parseOfferLinks,
  parseSale,
  planExpired,
  planWrite,
  qualify,
  saleSkipReason,
  sampleWeekNote,
  stayWindow,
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
const inWindow = (checkin: string, checkout: string) => ({ ...tulum(), checkin, checkout });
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
    expect(saleSkipReason(sale, TODAY)).toBeUndefined();
    expect(saleSkipReason(sale, '2027-01-05')).toBe('ended 2027-01-04');
    expect(saleSkipReason(sale, '2026-12-01')).toMatch(/^starts/);
  });

  it('ignores evergreen pages and pages without cards', () => {
    expect(saleSkipReason(parseSale(fixture('bahia-families.html'), 'x')!, TODAY)).toMatch(/evergreen/);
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

  it('keeps one offer per stay window when a hotel is in several sales', () => {
    const mar = inWindow('2027-03-13', '2027-03-20');
    const apr = inWindow('2027-04-10', '2027-04-17');
    expect(dedupe([tulum(), mar, apr, mar])).toEqual([tulum(), mar, apr]);
    expect([mar, apr].map((o) => buildDeal(o, { stay22HotelUrl, today: TODAY }).slug.current)).toEqual([
      'bahia-principe-explore-tulum-mar-2027', 'bahia-principe-explore-tulum-apr-2027',
    ]);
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

  // Written by v1, whose slugs did not name the window.
  const V1 = {
    _id: 'drafts.deal-bahia-principe-explore-tulum-all-inclusive-sale', _rev: 'r2',
    slug: 'bahia-principe-explore-tulum-all-inclusive-sale', resortSlug: 'bahia-principe-explore-tulum',
    tags: ['resort:bahia-principe-explore-tulum', 'sample-week'],
    price: 2000, originalPrice: 3479, expiresAt: '2027-01-04', travelDates: 'Sample week Aug 21-28, 2027',
  };
  const facts = () => {
    const { price, originalPrice, expiresAt, travelDates } = deal();
    return { price, originalPrice, expiresAt, travelDates };
  };
  const april = () => buildDeal(inWindow('2027-04-10', '2027-04-17'), { stay22HotelUrl, today: TODAY });

  it('updates the draft for the same window in place, keeping its slug and image', () => {
    const p = planWrite(deal(), [OLD, V1]);
    expect(p).toMatchObject({ action: 'update', id: V1._id });
    expect(p.mutation!.patch!.set).toMatchObject({ price: 1918 });
    for (const k of ['_id', 'slug', 'heroImage', 'featured']) expect(p.mutation!.patch!.set).not.toHaveProperty(k);
  });

  it('creates a new draft for a new window instead of moving an old one', () => {
    expect(planWrite(deal(), [OLD])).toMatchObject({ action: 'create', id: deal()._id });
    expect(planWrite(april(), [V1])).toMatchObject({
      action: 'create', id: 'drafts.deal-bahia-principe-explore-tulum-apr-2027',
    });
  });

  it('leaves an unchanged draft alone', () => {
    expect(planWrite(deal(), [{ ...V1, ...facts() }])).toEqual({ action: 'unchanged', id: V1._id });
  });

  it('never touches published deals or guesses between drafts', () => {
    const live = { ...V1, _id: 'deal-x' };
    expect(planWrite(deal(), [V1, live])).toMatchObject({ action: 'skip', id: 'deal-x' });
    expect(planWrite(april(), [live]).action).toBe('create');
    expect(planWrite(april(), [{ ...OLD, _id: 'deal-y' }])).toMatchObject({ action: 'skip', id: 'deal-y' });
    expect(planWrite(deal(), [V1, { ...V1, _id: 'drafts.deal-y' }]).action).toBe('skip');
  });

  describe('when a sale is gone', () => {
    const gone = { listed: new Set<string>(), allRead: true, today: '2027-01-05' };
    const line = 'saleStatus: sale no longer listed on offers page as of 2027-01-05.';

    it('adds one dated note, keeps other notes and never deletes', () => {
      const [p, ...rest] = planExpired([{ ...V1, editorialNotes: 'Mine.' }], gone);
      expect(rest).toEqual([]);
      expect(p.mutation).toEqual({
        patch: { id: V1._id, ifRevisionID: 'r2', set: { editorialNotes: `${line} Mine.` } },
      });
      const next = { ...V1, ...p.mutation.patch.set };
      expect(planExpired([next], { ...gone, today: '2027-01-06' })).toEqual([]);
    });

    it('leaves listed windows, published deals and other drafts alone', () => {
      const listed = new Set([`${V1.resortSlug} aug-2027`]);
      expect(planExpired([V1], { ...gone, listed })).toEqual([]);
      const others = [{ ...V1, _id: 'deal-x' }, OLD, { ...V1, resortSlug: 'riu-cancun' }];
      expect(planExpired(others, gone)).toEqual([]);
    });

    it('trusts only the deadline when an offer page could not be read', () => {
      expect(planExpired([V1], { ...gone, allRead: false, today: '2027-01-04' })).toEqual([]);
      expect(planExpired([V1], { ...gone, allRead: false })).toHaveLength(1);
    });

    it('drops the note if the sale comes back', () => {
      const p = planWrite(deal(), [{ ...V1, ...facts(), editorialNotes: line }]);
      expect(p.action).toBe('update');
      expect(p.mutation!.patch!.set.editorialNotes).not.toContain('saleStatus');
    });
  });

  it('reads the same window from a draft as the slug uses', () => {
    for (const [a, b] of [['2027-08-28', '2027-09-04'], ['2027-12-28', '2028-01-04'], ['2027-05-01', '2027-05-08']]) {
      expect(dealWindow({ travelDates: `Sample week ${weekLabel(a, b)}` })).toBe(stayWindow(a));
    }
    expect(dealWindow(OLD)).toBeUndefined();
  });
});

it('reads robots.txt rules for every user agent', () => {
  const robots = 'User-agent: *\nDisallow: /a/\nDisallow: /b*x\n\nUser-agent: Foo\nDisallow: /c/\n';
  expect(disallowedPrefixes(robots)).toEqual(['/a/', '/b']);
});
