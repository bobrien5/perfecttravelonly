import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import AdvisorCta from '@/components/ui/AdvisorCta';
import { destinationName, inferDestinationSlug } from '@/lib/resorts/catalog';
import {
  getBlogPostBySlug,
  getAllBlogPostParams,
  getRecentBlogPosts,
} from '@/sanity/lib/fetch';
import BlogCard from '@/components/ui/BlogCard';
import NewsletterSignup from '@/components/ui/NewsletterSignup';
import Breadcrumbs from '@/components/ui/Breadcrumbs';
import Stay22Scripts from '@/components/monetization/Stay22Scripts';
import Stay22Map from '@/components/monetization/Stay22Map';
import Stay22CTA, { type Stay22CTAValue } from '@/components/blog/Stay22CTA';
import { ArticleJsonLd, BreadcrumbJsonLd } from '@/components/seo/JsonLd';
import { PortableText, PortableTextComponents } from '@portabletext/react';

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return getAllBlogPostParams();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await getBlogPostBySlug(slug);
  if (!post) return {};
  const rawTitle = post.seoTitle || post.title;
  const rawDesc = post.metaDescription || post.excerpt;
  const cleanTitle = rawTitle.replace(/\s*\|\s*VacationPro\s*$/i, '').replace(/\s*[—–]\s*/g, ', ').replace(/\s+,/g, ',').trim();
  const cleanDesc = rawDesc.replace(/\s*[—–]\s*/g, ', ').replace(/\s+,/g, ',').trim();
  return {
    title: { absolute: cleanTitle },
    description: cleanDesc,
    alternates: { canonical: `/blog/${slug}` },
    openGraph: {
      title: cleanTitle,
      description: cleanDesc,
      // An empty array OVERRIDES the root layout's default og:image, so a post
      // without a hero shipped with no og:image at all and shared as a bare
      // link. Falling back to the site default keeps every post shareable.
      images: [{ url: post.image || '/og-default.png' }],
    },
  };
}

function buildPortableTextComponents(postSlug: string): PortableTextComponents {
  return {
  types: {
    stay22CTA: ({ value }) => (
      <Stay22CTA value={value as Stay22CTAValue} postSlug={postSlug} />
    ),
    image: ({ value }) => (
      <figure>
        <img
          src={value.asset?.url || value.url}
          alt={value.alt || ''}
          loading="lazy"
        />
        {value.caption && <figcaption>{value.caption}</figcaption>}
      </figure>
    ),
    stay22Map: ({ value }) => (
      <Stay22Map
        address={value.address}
        checkin={value.checkin}
        checkout={value.checkout}
      />
    ),
    table: ({ value }) => {
      const rows: Array<{ cells?: string[] }> = value?.rows || [];
      if (rows.length === 0) return null;
      const [headerRow, ...bodyRows] = rows;
      return (
        <div className="not-prose my-6 overflow-x-auto rounded-lg border border-gray-200">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50">
              <tr>
                {(headerRow.cells || []).map((cell, i) => (
                  <th key={i} className="px-4 py-3 font-semibold text-gray-900 border-b border-gray-200">
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, ri) => (
                <tr key={ri} className={ri % 2 === 1 ? 'bg-gray-50' : undefined}>
                  {(row.cells || []).map((cell, ci) => (
                    <td key={ci} className="px-4 py-3 text-gray-600 align-top border-b border-gray-100">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    },
  },
  marks: {
    link: ({ value, children }) => {
      const href: string = value?.href || '';
      if (!href) return <>{children}</>;
      const external = /^https?:\/\//.test(href);
      const isAffiliate = href.includes('expedia.');
      const rel = isAffiliate
        ? 'sponsored noopener noreferrer'
        : external
          ? 'noopener noreferrer'
          : undefined;
      const target = external ? '_blank' : undefined;
      // Affiliate CTAs render as a prominent brand button; everything else as an inline link.
      if (isAffiliate) {
        return (
          <a
            href={href}
            target={target}
            rel={rel}
            className="affiliate-cta not-prose inline-flex items-center gap-2 my-2 px-5 py-2.5 rounded-lg bg-brand-600 text-white font-semibold no-underline hover:bg-brand-700 transition-colors"
          >
            {children}
            <span aria-hidden="true">&rarr;</span>
          </a>
        );
      }
      return (
        <a
          href={href}
          target={target}
          rel={rel}
          className="text-brand-600 underline underline-offset-2 hover:text-brand-700"
        >
          {children}
        </a>
      );
    },
  },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const post = await getBlogPostBySlug(slug);
  if (!post) notFound();

  const recentPosts = await getRecentBlogPosts(3);
  const relatedPosts = recentPosts.filter((p) => p.slug !== slug).slice(0, 3);

  const formattedDate = post.publishedAt
    ? new Date(post.publishedAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : post.date
      ? new Date(post.date).toLocaleDateString('en-US', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })
      : null;

  const categoryName = post.blogCategory?.name || post.category;

  return (
    <div>
      <ArticleJsonLd
        slug={slug}
        headline={post.seoTitle || post.title}
        description={post.metaDescription || post.excerpt}
        image={post.image}
        author={post.author}
        datePublished={post.publishedAt || post.date}
        dateModified={post.updatedAt || post.publishedAt || post.date}
      />
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', path: '/' },
          { name: 'Blog', path: '/blog' },
          { name: post.title, path: `/blog/${slug}` },
        ]}
      />

      {/* Breadcrumbs */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <Breadcrumbs
          items={[{ label: 'Blog', href: '/blog' }, { label: post.title }]}
        />
      </div>

      <article>
        {/* Header: single column, aligned to the reading width */}
        <header className="max-w-[45rem] mx-auto px-4 sm:px-6 pt-4 pb-10">
          {categoryName && (
            <p className="text-xs font-semibold text-brand-600 uppercase tracking-[0.2em] mb-4">
              {categoryName}
            </p>
          )}

          <h1 className="text-3xl sm:text-4xl md:text-[2.75rem] lg:text-[3.25rem] font-bold text-gray-900 leading-[1.12] tracking-tight mb-6">
            {post.title}
          </h1>

          {post.excerpt && (
            <p className="text-lg sm:text-xl text-gray-500 leading-relaxed">
              {post.excerpt}
            </p>
          )}

          {/* Byline */}
          <div className="mt-8 pt-6 border-t border-gray-200 flex items-center gap-3 text-sm text-gray-500">
            {post.author && (
              <span className="font-medium text-gray-900">
                By {post.author}
              </span>
            )}
            {post.author && formattedDate && (
              <span className="text-gray-300">|</span>
            )}
            {formattedDate && <span>{formattedDate}</span>}
            {post.readTime && (
              <>
                <span className="text-gray-300">|</span>
                <span>{post.readTime}</span>
              </>
            )}
          </div>
        </header>

        {/* Hero Image: full reading width, gently rounded */}
        {post.image && (
          <div className="w-full max-w-[52rem] mx-auto px-4 sm:px-6 mb-12">
            <img
              src={post.image}
              alt={post.title}
              className="w-full h-auto aspect-[16/9] object-cover rounded-xl"
            />
          </div>
        )}

        {/* Tags */}
        {post.blogTags && post.blogTags.length > 0 && (
          <div className="max-w-[45rem] mx-auto px-4 sm:px-6 flex flex-wrap gap-2 mb-10">
            {post.blogTags.map((tag) => (
              <span
                key={tag.slug}
                className="px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-xs font-medium uppercase tracking-wide"
              >
                {tag.name}
              </span>
            ))}
          </div>
        )}

        {/* Body Content */}
        <div className="max-w-[45rem] mx-auto px-4 sm:px-6">
          <div className="blog-article">
            {post.body && Array.isArray(post.body) && post.body.length > 0 ? (
              <PortableText
                value={post.body}
                components={buildPortableTextComponents(slug)}
              />
            ) : post.bodyHtml ? (
              <div dangerouslySetInnerHTML={{ __html: post.bodyHtml }} />
            ) : (
              <div className="text-center py-12 bg-gray-50 rounded-2xl">
                <p className="text-gray-500 text-lg mb-4">
                  Full article coming soon.
                </p>
                <p className="text-gray-400">
                  In the meantime, check out the planning options below.
                </p>
              </div>
            )}
          </div>

          {/* Share / CTA */}
          <div className="mt-14 pt-8 border-t border-gray-200">
            {(() => {
              const dest = inferDestinationSlug(slug);
              return <AdvisorCta source="blog" destinationSlug={dest ?? undefined} destination={dest ? destinationName(dest) : undefined} />;
            })()}
          </div>
        </div>
      </article>

      {/* Related Posts */}
      {relatedPosts.length > 0 && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-20">
          <h2 className="text-2xl font-bold tracking-tight text-gray-900 mb-8">
            More from the Blog
          </h2>
          <div className="grid md:grid-cols-3 gap-6">
            {relatedPosts.map((p) => (
              <BlogCard key={p.id} post={p} />
            ))}
          </div>
        </div>
      )}

      {/* Newsletter */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-16 pb-12">
        <NewsletterSignup
          heading="Get travel tips & deals in your inbox"
          subheading="Join 5,000+ travelers who get our best content and deals every week."
          utmCampaign="blog_post"
        />
      </div>
      <Stay22Scripts />
    </div>
  );
}
