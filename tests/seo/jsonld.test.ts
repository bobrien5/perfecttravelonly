import { describe, it, expect } from 'vitest';
import { articleJsonLdData, breadcrumbJsonLdData, resortJsonLdData } from '@/components/seo/JsonLd';
import { getResortRecord, destinationName } from '@/lib/resorts/catalog';

describe('ArticleJsonLd', () => {
  it('uses _updatedAt for dateModified and falls back to datePublished', () => {
    const withUpdate = articleJsonLdData({
      slug: 'sample-post',
      headline: 'Sample',
      datePublished: '2026-03-05',
      dateModified: '2026-04-01',
    });
    expect(withUpdate.datePublished).toBe('2026-03-05');
    expect(withUpdate.dateModified).toBe('2026-04-01');

    const withoutUpdate = articleJsonLdData({
      slug: 'sample-post',
      headline: 'Sample',
      datePublished: '2026-03-05',
    });
    expect(withoutUpdate.dateModified).toBe('2026-03-05');
  });
});

describe('BreadcrumbList JSON-LD', () => {
  it('emits 1-based positions and absolute item URLs', () => {
    const data = breadcrumbJsonLdData([
      { name: 'Home', path: '/' },
      { name: 'Blog', path: '/blog' },
      { name: 'Sample post', path: '/blog/sample-post' },
    ]);
    expect(data['@type']).toBe('BreadcrumbList');
    const items = data.itemListElement as Array<{ position: number; name: string; item: string }>;
    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({ position: 1, name: 'Home', item: 'https://www.vacationpro.co/' });
    expect(items[2]).toMatchObject({
      position: 3,
      name: 'Sample post',
      item: 'https://www.vacationpro.co/blog/sample-post',
    });
  });
});

describe('Resort JSON-LD', () => {
  it('uses only verified resort fields and never fabricates ratings, reviews, or prices', () => {
    const r = getResortRecord('le-blanc-spa-resort-cancun')!;
    const data = resortJsonLdData(r, destinationName(r.destination));
    expect(data['@type']).toBe('Resort');
    expect(data.name).toBe(r.name);
    expect(data.description).toBe(r.summary);
    expect(data.url).toBe(`https://www.vacationpro.co/resorts/${r.id}`);
    expect(data.address).toMatchObject({
      '@type': 'PostalAddress',
      addressLocality: r.area || destinationName(r.destination),
      addressCountry: r.country,
    });
    if (r.roomCount) expect(data.numberOfRooms).toBe(r.roomCount);
    expect(data).not.toHaveProperty('aggregateRating');
    expect(data).not.toHaveProperty('review');
    expect(data).not.toHaveProperty('starRating');
    expect(data).not.toHaveProperty('offers');
    expect(data).not.toHaveProperty('priceRange');
  });
});
