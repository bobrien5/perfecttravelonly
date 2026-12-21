import 'server-only';
import React from 'react';
import { getActiveResort, getResortRecord } from '@/lib/resorts/catalog';
import { destinationName } from '@/lib/resorts/meta';
import { stay22Campaign, stay22HotelUrl } from '@/lib/monetization/stay22';

export interface Stay22CTAValue {
  resortSlug: string;
  label?: string;
  variant?: 'allez' | 'card' | 'inline';
  campaign?: string;
}

interface Props {
  value: Stay22CTAValue;
  /** The blog post slug, used as the default Stay22 campaign label. */
  postSlug?: string;
}

const DISCLOSURE = 'We may earn a commission at no extra cost to you.';

export default function Stay22CTA({ value, postSlug }: Props) {
  const resort = getActiveResort(value.resortSlug) || getResortRecord(value.resortSlug);
  if (!resort) return null;

  const address = [resort.area, destinationName(resort.destination), resort.country]
    .filter((x, i, all): x is string => Boolean(x) && all.indexOf(x) === i)
    .join(', ');

  const rawCampaign = value.campaign || postSlug || 'blog_post';
  const campaign = stay22Campaign(`vp_blog_${rawCampaign}`);

  const url = stay22HotelUrl(
    { name: resort.name, address, expediaId: resort.expediaId },
    campaign,
  );

  const label = value.label || `Check live rates for ${resort.name}`;
  const variant = value.variant || 'allez';
  const image = resort.images?.[0];

  if (variant === 'inline') {
    return (
      <span className="not-prose my-2 inline-block text-sm">
        <a
          href={url}
          target="_blank"
          rel="noopener sponsored"
          className="text-brand-600 underline underline-offset-2 hover:text-brand-700 font-medium"
        >
          {label} &rarr;
        </a>
        <span className="ml-2 text-gray-400 text-xs">{DISCLOSURE}</span>
      </span>
    );
  }

  if (variant === 'card') {
    return (
      <aside className="not-prose my-8 overflow-hidden rounded-xl border border-gray-200 bg-white">
        {image?.src && (
          <img
            src={image.src}
            alt={image.alt || resort.name}
            className="w-full h-48 object-cover"
            loading="lazy"
          />
        )}
        <div className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
            Featured resort
          </p>
          <h3 className="mt-1 text-lg font-bold text-gray-900">{resort.name}</h3>
          {(resort.area || resort.country) && (
            <p className="mt-1 text-sm text-gray-500">
              {[resort.area, resort.country].filter(Boolean).join(', ')}
            </p>
          )}
          <a
            href={url}
            target="_blank"
            rel="noopener sponsored"
            className="affiliate-cta mt-4 inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 font-semibold text-white no-underline hover:bg-brand-700 transition-colors"
          >
            {label}
            <span aria-hidden="true">&rarr;</span>
          </a>
          <p className="mt-3 text-xs text-gray-400">{DISCLOSURE}</p>
        </div>
      </aside>
    );
  }

  return (
    <div className="not-prose my-6">
      <a
        href={url}
        target="_blank"
        rel="noopener sponsored"
        className="affiliate-cta inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 font-semibold text-white no-underline hover:bg-brand-700 transition-colors"
      >
        {label}
        <span aria-hidden="true">&rarr;</span>
      </a>
      <p className="mt-2 text-xs text-gray-400">{DISCLOSURE}</p>
    </div>
  );
}
