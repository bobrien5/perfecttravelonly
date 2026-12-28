import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Deal } from '@/types/deal';

// The pages rely on Next's automatic JSX runtime; vitest needs the global.
vi.stubGlobal('React', React);

const getDealBySlug = vi.fn();
vi.mock('@/sanity/lib/fetch', () => ({ getDealBySlug }));
vi.mock('@/lib/vault/membership', () => ({ getVaultMembership: async () => ({ isMember: false }) }));
vi.mock('@/sanity/lib/image', () => ({ heroImageSrc: () => null }));
vi.mock('@/components/booking/BookingActions', () => ({ default: () => null }));

const deal = (extra: object = {}) =>
  ({
    id: 'deal-x', title: 'X', slug: 'x', destination: 'Punta Cana', destinationSlug: 'punta-cana', price: 100,
    editorialNotes: 'SOURCE: internal only', ...extra,
  }) as Deal;

async function renderCard(d: Deal) {
  const { default: DealCard } = await import('@/components/deals/DealCard');
  return renderToStaticMarkup(<DealCard deal={d} />);
}

async function renderPage(d: Deal) {
  getDealBySlug.mockResolvedValue(d);
  const { default: Page } = await import('@/app/(site)/deals/[slug]/page');
  return renderToStaticMarkup(await Page({ params: Promise.resolve({ slug: 'x' }) }));
}

describe.each([
  ['deal card', renderCard],
  ['deal page, signed out', renderPage],
])('%s', (_name, render) => {
  it('shows editorsPick as "Why we picked it"', async () => {
    const html = await render(deal({ editorsPick: 'Quiet beach.' }));
    expect(html).toContain('Why we picked it');
    expect(html).toContain('Quiet beach.');
    expect(html).not.toContain('SOURCE');
  });

  it('shows nothing without editorsPick, even if editorialNotes is set', async () => {
    const html = await render(deal());
    expect(html).not.toContain('Why we picked it');
    expect(html).not.toContain('SOURCE');
  });
});

it('deal queries never fetch editorialNotes', async () => {
  const q = await import('@/sanity/lib/queries');
  for (const query of [q.allDealsQuery, q.featuredDealsQuery, q.dealBySlugQuery]) {
    expect(query).toContain('editorsPick');
    expect(query).not.toContain('editorialNotes');
  }
});
