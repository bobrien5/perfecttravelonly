import type { MetadataRoute } from 'next';
import { getAllBlogPosts, getAllDeals, getAllDestinations } from '@/sanity/lib/fetch';
import { ACTIVE_RESORTS } from '@/lib/resorts/catalog';

const BASE_URL = 'https://www.vacationpro.co';

// Public, indexable routes. Deliberately excludes /go (affiliate redirects),
// /studio, /admin, and the concierge thank-you page. /quote and
// /concierge-planning are noindex quote forms, so they stay out too.
const STATIC_ROUTES: { path: string; priority: number; changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'] }[] = [
  { path: '/', priority: 1.0, changeFrequency: 'weekly' },
  { path: '/blog', priority: 0.9, changeFrequency: 'daily' },
  { path: '/deals', priority: 0.9, changeFrequency: 'daily' },
  { path: '/quiz', priority: 0.9, changeFrequency: 'monthly' },
  { path: '/resorts', priority: 0.8, changeFrequency: 'weekly' },
  { path: '/about', priority: 0.5, changeFrequency: 'yearly' },
  { path: '/contact', priority: 0.5, changeFrequency: 'yearly' },
  { path: '/newsletter', priority: 0.5, changeFrequency: 'monthly' },
  { path: '/partner', priority: 0.4, changeFrequency: 'yearly' },
  { path: '/webinar', priority: 0.4, changeFrequency: 'monthly' },
  { path: '/links', priority: 0.3, changeFrequency: 'monthly' },
  { path: '/legal/privacy', priority: 0.1, changeFrequency: 'yearly' },
  { path: '/legal/terms', priority: 0.1, changeFrequency: 'yearly' },
  { path: '/legal/disclaimer', priority: 0.1, changeFrequency: 'yearly' },
  { path: '/legal/affiliate-disclosure', priority: 0.1, changeFrequency: 'yearly' },
];

export const revalidate = 3600;

function lastModified(value?: string | Date | null): Date | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function sitemapEntry(
  path: string,
  extras: Omit<MetadataRoute.Sitemap[number], 'url' | 'lastModified'> & { lastModified?: string | Date | null },
): MetadataRoute.Sitemap[number] {
  const modified = lastModified(extras.lastModified);
  return {
    url: `${BASE_URL}${path}`,
    changeFrequency: extras.changeFrequency,
    priority: extras.priority,
    ...(modified ? { lastModified: modified } : {}),
  };
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries: MetadataRoute.Sitemap = STATIC_ROUTES.map((r) =>
    sitemapEntry(r.path, { changeFrequency: r.changeFrequency, priority: r.priority }),
  );

  // Sanity can be unconfigured or down. A partial sitemap beats a 500.
  const [posts, destinations, deals] = await Promise.all([
    getAllBlogPosts().catch(() => []),
    getAllDestinations().catch(() => []),
    getAllDeals().catch(() => []),
  ]);

  const postEntries: MetadataRoute.Sitemap = posts
    .filter((p) => p.slug)
    .map((p) =>
      sitemapEntry(`/blog/${p.slug}`, {
        lastModified: p.updatedAt || p.date,
        changeFrequency: 'monthly',
        priority: 0.8,
      }),
    );

  const destinationEntries: MetadataRoute.Sitemap = destinations
    .filter((d) => d.slug)
    .map((d) =>
      sitemapEntry(`/destinations/${d.slug}`, {
        lastModified: d.updatedAt,
        changeFrequency: 'monthly',
        priority: 0.7,
      }),
    );

  const dealEntries: MetadataRoute.Sitemap = deals
    .filter((d) => d.slug)
    .map((d) =>
      sitemapEntry(`/deals/${d.slug}`, {
        lastModified: d.updatedAt,
        changeFrequency: 'daily',
        priority: 0.7,
      }),
    );

  // Researched resorts only; community-sheet pages are noindex for now.
  const resortEntries: MetadataRoute.Sitemap = ACTIVE_RESORTS.filter((r) => r.origin === 'curated').map((r) =>
    sitemapEntry(`/resorts/${r.id}`, {
      lastModified: r.factsCheckedAt,
      changeFrequency: 'monthly',
      priority: 0.7,
    }),
  );

  return [...staticEntries, ...postEntries, ...destinationEntries, ...dealEntries, ...resortEntries];
}
