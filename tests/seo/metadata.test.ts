import { describe, it, expect, vi } from 'vitest';
import { ACTIVE_RESORTS, ageLabel, destinationName } from '@/lib/resorts/catalog';
import { PRICE_TIER_LABELS } from '@/lib/resorts/meta';
import { clampText, DESCRIPTION_MAX, resortDescription, resortTitle, TITLE_MAX } from '@/lib/seo/meta';
import nextConfig, { DEAD_BLOG_SLUG_REDIRECTS } from '../../next.config';

vi.mock('@/sanity/lib/fetch', () => ({
  getAllBlogPosts: async () => [
    { slug: 'sample-post', date: '2026-03-05', updatedAt: '2026-04-01' },
  ],
  getAllDestinations: async () => [
    { slug: 'cancun', updatedAt: '2026-05-12' },
  ],
  getAllDeals: async () => [
    { slug: 'sample-deal', updatedAt: '2026-12-01' },
    { slug: 'undated-deal' },
  ],
}));

const DASHES = /[–—]/;
const HYPE = /\b(best|stunning|incredible|amazing|unforgettable|world-class)\b/i;

function resortDesc(r: (typeof ACTIVE_RESORTS)[number]) {
  return resortDescription({
    name: r.name,
    destination: destinationName(r.destination),
    ageLabel: ageLabel(r),
    adultsOnly: r.adultsOnly,
    couplesOnly: r.couplesOnly,
    priceTier: r.priceTier,
    summary: r.summary,
  });
}

describe('clampText', () => {
  it('leaves short text alone and cuts long text on a word boundary', () => {
    expect(clampText('Short text.', 20)).toBe('Short text.');
    const out = clampText('one two three four five six', 14);
    expect(out).toBe('one two three');
    expect(out.length).toBeLessThanOrEqual(14);
  });

  it('drops trailing punctuation left by the cut', () => {
    expect(clampText('alpha beta, gamma delta', 12)).toBe('alpha beta');
  });
});

describe('resort metadata', () => {
  it('fits every active resort title and description into search limits', () => {
    for (const r of ACTIVE_RESORTS) {
      const title = resortTitle(r.name);
      const desc = resortDesc(r);
      expect(title.length, title).toBeLessThanOrEqual(TITLE_MAX);
      expect(title.endsWith(' | VacationPro')).toBe(true);
      expect(desc.length, desc).toBeLessThanOrEqual(DESCRIPTION_MAX);
      expect(DASHES.test(title) || DASHES.test(desc)).toBe(false);
      expect(HYPE.test(title) || HYPE.test(desc), `${title} / ${desc}`).toBe(false);
    }
  });

  it('uses high-intent review phrasing when the name allows it', () => {
    expect(resortTitle('Riu Republica')).toBe('Riu Republica Review (2026): Who Should Skip It | VacationPro');
    expect(resortTitle('Le Blanc Spa Resort Cancun')).toBe('Le Blanc Spa Resort Cancun Review (2026) | VacationPro');
  });

  it('degrades gracefully for very long names', () => {
    const t = resortTitle('A Very Long Resort Name That Keeps Going and Going Past Any Reasonable Limit');
    expect(t.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(t.endsWith(' | VacationPro')).toBe(true);
  });

  it('pulls destination, age policy, and price tier into curated descriptions', () => {
    const r = ACTIVE_RESORTS.find((x) => x.id === 'le-blanc-spa-resort-cancun')!;
    const desc = resortDesc(r);
    expect(desc).toContain('Le Blanc Spa Resort Cancun');
    expect(desc).toContain(destinationName(r.destination));
    expect(desc.toLowerCase()).toMatch(/adults-only/);
    expect(desc.toLowerCase()).toContain(PRICE_TIER_LABELS[r.priceTier!].toLowerCase());
    expect(desc).not.toMatch(/strengths, tradeoffs and who should skip it, with sources/);
  });

  it('labels family resorts as family-friendly in the description', () => {
    const r = ACTIVE_RESORTS.find((x) => x.id === 'hyatt-ziva-cancun')!;
    expect(r.adultsOnly).toBe(false);
    expect(resortDesc(r).toLowerCase()).toContain('family-friendly');
  });
});

describe('page metadata', () => {
  it('gives /quiz its own title and a short description', async () => {
    const { metadata } = await import('@/app/quiz/layout');
    const title = (metadata.title as { absolute: string }).absolute;
    expect(title).not.toBe('Find Your All-Inclusive Resort | VacationPro');
    expect(title.length).toBeLessThanOrEqual(TITLE_MAX);
    expect((metadata.description ?? '').length).toBeLessThan(155);
  });

  it('adds a canonical to /auth/signin', async () => {
    const { metadata } = await import('@/app/auth/signin/page');
    expect(metadata.alternates?.canonical).toBe('/auth/signin');
  });

  it('gives /partner verified audience copy and page-specific Open Graph tags', async () => {
    const { metadata } = await import('@/app/(site)/partner/page');
    expect(metadata.alternates?.canonical).toBe('/partner');
    expect(metadata.openGraph?.title).toBeTruthy();
    expect(metadata.openGraph?.description).toBeTruthy();
    const blob = `${metadata.title} ${metadata.description} ${metadata.openGraph?.title} ${metadata.openGraph?.description}`;
    expect(blob).not.toMatch(/50K|50,000|3\.5|85%/);
    expect(String(metadata.openGraph?.description)).toMatch(/425/);
  });
});

describe('sitemap', () => {
  it('leaves out the noindex quote forms', async () => {
    const { default: sitemap } = await import('@/app/sitemap');
    const urls = (await sitemap()).map((e) => new URL(e.url).pathname);
    expect(urls).toContain('/quiz');
    expect(urls).not.toContain('/quote');
    expect(urls).not.toContain('/concierge-planning');
  });

  it('includes /deals and active deal URLs', async () => {
    const { default: sitemap } = await import('@/app/sitemap');
    const entries = await sitemap();
    const urls = entries.map((e) => new URL(e.url).pathname);
    expect(urls).toContain('/deals');
    expect(urls).toContain('/deals/sample-deal');
    expect(urls).toContain('/deals/undated-deal');
    const undated = entries.find((e) => e.url.endsWith('/deals/undated-deal'));
    expect(undated?.lastModified).toBeUndefined();
    const dated = entries.find((e) => e.url.endsWith('/deals/sample-deal'));
    expect(dated?.lastModified).toEqual(new Date('2026-12-01'));
  });

  it('does not stamp a generated lastModified on static routes', async () => {
    const { default: sitemap } = await import('@/app/sitemap');
    const entries = await sitemap();
    const staticPaths = ['/', '/blog', '/quiz', '/resorts', '/about', '/partner', '/deals'];
    for (const path of staticPaths) {
      const entry = entries.find((e) => new URL(e.url).pathname === path);
      expect(entry, path).toBeTruthy();
      expect(entry?.lastModified, path).toBeUndefined();
    }
  });

  it('uses real destination and blog dates when they exist', async () => {
    const { default: sitemap } = await import('@/app/sitemap');
    const entries = await sitemap();
    const dest = entries.find((e) => e.url.endsWith('/destinations/cancun'));
    expect(dest?.lastModified).toEqual(new Date('2026-05-12'));
    const post = entries.find((e) => e.url.endsWith('/blog/sample-post'));
    expect(post?.lastModified).toEqual(new Date('2026-04-01'));
  });

  it('keeps curated resort lastModified on factsCheckedAt', async () => {
    const { default: sitemap } = await import('@/app/sitemap');
    const entries = await sitemap();
    const resort = ACTIVE_RESORTS.find((r) => r.origin === 'curated' && r.factsCheckedAt)!;
    const entry = entries.find((e) => e.url.endsWith(`/resorts/${resort.id}`));
    expect(entry?.lastModified).toEqual(new Date(resort.factsCheckedAt!));
  });
});

describe('redirects', () => {
  it('sends dead blog and destination links to live pages, permanently', async () => {
    const rules = await nextConfig.redirects!();
    const find = (source: string) => rules.find((r) => r.source === source);
    expect(find('/destinations')).toMatchObject({ destination: '/resorts', permanent: true });
    expect(find('/destinations/riviera-maya')).toMatchObject({ destination: '/destinations/cancun', permanent: true });
    expect(DEAD_BLOG_SLUG_REDIRECTS).toHaveLength(6);
    for (const [from, to] of DEAD_BLOG_SLUG_REDIRECTS) {
      expect(find(`/blog/${from}`)).toMatchObject({ destination: `/blog/${to}`, permanent: true });
    }
    // Only the exact index path: no wildcard rule may swallow /destinations/<slug>.
    expect(rules.some((r) => /^\/destinations\/:/.test(r.source))).toBe(false);
  });
});
