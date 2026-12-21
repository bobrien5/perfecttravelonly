/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Portable Text block that embeds a Stay22 affiliate CTA for a specific
 * resort in a blog post. The resort is referenced by its catalog id
 * (src/data/resorts/catalog.generated.json), not a Sanity reference, so
 * monetization stays wired to the server-rendered catalog and never leaks
 * the client-side Stay22 aid issue noted in stay22-account.ts.
 */
const stay22CTA = {
  name: 'stay22CTA',
  title: 'Stay22 CTA',
  type: 'object',
  fields: [
    {
      name: 'resortSlug',
      title: 'Resort id',
      type: 'string',
      description: 'Catalog id from src/data/resorts/catalog.generated.json (e.g. riu-palace-antillas)',
      validation: (r: any) => r.required(),
    },
    {
      name: 'label',
      title: 'Button label (optional)',
      type: 'string',
      description: 'Overrides "See live rates" micro-copy',
    },
    {
      name: 'variant',
      title: 'Variant',
      type: 'string',
      options: { list: ['allez', 'card', 'inline'] },
      initialValue: 'allez',
    },
    {
      name: 'campaign',
      title: 'Campaign (optional)',
      type: 'string',
      description: 'Stay22 campaign label; defaults to the containing post slug. [a-z0-9_]{1,60}',
      validation: (r: any) =>
        r.custom((v?: string) => {
          if (!v) return true;
          return /^[a-z0-9_]{1,60}$/.test(v) || 'Must match [a-z0-9_]{1,60}';
        }),
    },
  ],
  preview: {
    select: { resortSlug: 'resortSlug', variant: 'variant' },
    prepare({ resortSlug, variant }: { resortSlug?: string; variant?: string }) {
      return { title: resortSlug ? `Stay22 CTA: ${resortSlug}` : 'Stay22 CTA', subtitle: variant || 'allez' };
    },
  },
};

export default stay22CTA;
