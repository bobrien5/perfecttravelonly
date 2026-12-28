import groq from 'groq';

// ============================================================
// Shared projections — flatten Sanity fields to match TypeScript types
// ============================================================

const categoryProjection = groq`{
  "id": _id,
  name,
  "slug": slug.current,
  description,
  shortDescription,
  icon,
  heroImage,
  heroImageAsset,
  seoTitle,
  metaDescription
}`;

const destinationProjection = groq`{
  "id": _id,
  name,
  "slug": slug.current,
  country,
  region,
  heroImage,
  heroImageAsset,
  description,
  shortDescription,
  categories,
  faq,
  seoTitle,
  metaDescription,
  "updatedAt": _updatedAt
}`;

const blogPostProjection = groq`{
  "id": _id,
  title,
  "slug": slug.current,
  excerpt,
  "image": coalesce(image, featuredImage.asset->url),
  category,
  author,
  "date": coalesce(publishedAt, date),
  "updatedAt": _updatedAt,
  readTime
}`;

// ============================================================
// CATEGORY QUERIES
// ============================================================

export const categoryBySlugQuery = groq`
  *[_type == "category" && slug.current == $slug][0] ${categoryProjection}
`;

export const allCategoriesQuery = groq`
  *[_type == "category"] | order(name asc) ${categoryProjection}
`;

export const allCategoryParamsQuery = groq`
  *[_type == "category"] { "category": slug.current }
`;

// ============================================================
// DESTINATION QUERIES
// ============================================================

export const destinationBySlugQuery = groq`
  *[_type == "destination" && slug.current == $slug][0] ${destinationProjection}
`;

export const allDestinationsQuery = groq`
  *[_type == "destination"] | order(name asc) ${destinationProjection}
`;

export const allDestinationParamsQuery = groq`
  *[_type == "destination"] { "slug": slug.current }
`;

// ============================================================
// BLOG POST QUERIES
// ============================================================

export const allBlogPostsQuery = groq`
  *[_type == "blogPost" && (brand == "vacationpro" || !defined(brand))] | order(coalesce(publishedAt, date) desc) ${blogPostProjection}
`;

export const recentBlogPostsQuery = groq`
  *[_type == "blogPost" && (brand == "vacationpro" || !defined(brand))] | order(coalesce(publishedAt, date) desc) [0...$count] ${blogPostProjection}
`;

export const blogPostBySlugQuery = groq`
  *[_type == "blogPost" && slug.current == $slug && (brand == "vacationpro" || !defined(brand))][0] {
    "id": _id,
    title,
    "slug": slug.current,
    excerpt,
    "image": coalesce(image, featuredImage.asset->url),
    category,
    author,
    date,
    readTime,
    body,
    bodyHtml,
    featuredImage,
    "blogCategory": blogCategory->{ name, "slug": slug.current },
    "blogTags": blogTags[]->{ name, "slug": slug.current },
    publishedAt,
    "updatedAt": _updatedAt,
    status,
    seoTitle,
    metaDescription,
    brand
  }
`;

export const allBlogPostParamsQuery = groq`
  *[_type == "blogPost" && (brand == "vacationpro" || !defined(brand))] { "slug": slug.current }
`;

// ============================================================
// RESORT QUERIES
// ============================================================

const resortProjection = groq`{
  "slug": slug.current,
  name,
  destinationSlug,
  priceBand,
  styles,
  vibeScores,
  adultsOnly,
  allInclusive,
  verdict,
  expediaUrl,
  heroImageUrl,
  heroImageAsset
}`;

export const resortsByDestinationQuery = groq`
  *[_type == "resort" && destinationSlug == $destinationSlug] ${resortProjection}
`;

// ============================================================
// DEAL QUERIES
// ============================================================

// Rebuilt 2026-09-23. The deals catalog was removed in July 2026 and its
// queries deleted with it; the documents were never touched. isTimeshare is
// filtered rather than merely unused, because the purged Tristar-era deals
// must never resurface if any are restored from backup. editorialNotes is left
// out on purpose: it is internal, and anything here reaches the browser on /deals.
const dealProjection = groq`{
  "id": _id,
  title,
  "slug": slug.current,
  shortDescription,
  fullDescription,
  heroImage,
  heroImageAsset,
  galleryImages,
  destination,
  destinationSlug,
  country,
  region,
  price,
  originalPrice,
  savingsAmount,
  savingsPercent,
  duration,
  travelDates,
  bookingWindow,
  expiresAt,
  whatsIncluded,
  disclaimer,
  editorsPick,
  faq,
  category,
  categorySlug,
  featured,
  isFamilyFriendly,
  isAdultsOnly,
  isLuxury,
  isBudget,
  isAdvisorPackage,
  affiliateLink,
  ctaText,
  provider,
  tags,
  seoTitle,
  metaDescription,
  "updatedAt": _updatedAt
}`;

/** Live deals only: not expired, never timeshare. Cheapest first. */
export const allDealsQuery = groq`
  *[_type == "deal" && isTimeshare != true && (!defined(expiresAt) || expiresAt >= $today)]
    | order(price asc) ${dealProjection}
`;

export const featuredDealsQuery = groq`
  *[_type == "deal" && featured == true && isTimeshare != true && (!defined(expiresAt) || expiresAt >= $today)]
    | order(price asc) ${dealProjection}
`;

export const dealBySlugQuery = groq`
  *[_type == "deal" && slug.current == $slug][0] ${dealProjection}
`;

export const allDealParamsQuery = groq`
  *[_type == "deal" && isTimeshare != true && defined(slug.current)]{ "slug": slug.current }
`;
