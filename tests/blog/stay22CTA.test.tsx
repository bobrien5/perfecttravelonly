import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import Stay22CTA from '@/components/blog/Stay22CTA';
import { STAY22_AID } from '@/lib/monetization/stay22';

// riu-palace-antillas has expediaId 28648 in catalog.generated.json, so the
// resolved URL exercises the full Expedia-property payload.
const RESORT_ID = 'riu-palace-antillas';
const POST_SLUG = 'best-aruba-adults-only-resorts';

describe('Stay22CTA', () => {
  it('allez variant renders a sponsored button with the server-resolved Stay22 URL', () => {
    const html = renderToStaticMarkup(
      <Stay22CTA value={{ resortSlug: RESORT_ID, variant: 'allez' }} postSlug={POST_SLUG} />,
    );
    expect(html).toContain(`aid=${STAY22_AID}`);
    expect(html).toContain('expedia.com%2Fh28648');
    expect(html).toContain('rel="noopener sponsored"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('Check live rates for Riu Palace Antillas');
    expect(html).toContain('We may earn a commission at no extra cost to you.');
    expect(html).toContain(`campaign=vp_blog_${POST_SLUG.replace(/-/g, '_')}`);
  });

  it('card variant renders resort name, area, and the sponsored button', () => {
    const html = renderToStaticMarkup(
      <Stay22CTA value={{ resortSlug: RESORT_ID, variant: 'card' }} postSlug={POST_SLUG} />,
    );
    expect(html).toContain('Featured resort');
    expect(html).toContain('Riu Palace Antillas');
    expect(html).toContain('Palm - Eagle Beach');
    expect(html).toContain('aid=' + STAY22_AID);
    expect(html).toContain('rel="noopener sponsored"');
  });

  it('inline variant renders a compact sponsored link honoring custom label and campaign', () => {
    const html = renderToStaticMarkup(
      <Stay22CTA
        value={{
          resortSlug: RESORT_ID,
          variant: 'inline',
          label: 'See tonight’s price',
          campaign: 'winter_guide',
        }}
        postSlug={POST_SLUG}
      />,
    );
    expect(html).toContain('See tonight');
    expect(html).toContain('rel="noopener sponsored"');
    // Explicit campaign overrides postSlug.
    expect(html).toContain('campaign=vp_blog_winter_guide');
    expect(html).toContain('We may earn a commission');
  });

  it('returns null for an unknown resort id', () => {
    const html = renderToStaticMarkup(
      <Stay22CTA value={{ resortSlug: 'does-not-exist' }} postSlug={POST_SLUG} />,
    );
    expect(html).toBe('');
  });
});
