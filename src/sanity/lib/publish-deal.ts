/**
 * Publishing rules for deals, shared by scripts/publish-deal.ts and the Studio
 * Publish button.
 *
 * editorialNotes holds internal sourcing notes, but the deal page shows it to
 * members. It must never survive a publish.
 */
export const STRIP_ON_PUBLISH = ['editorialNotes'] as const;

export type DealDraft = { _id: string; _type: string; _rev: string; [key: string]: unknown };

/**
 * Mutations that publish one deal draft. Send them as a single transaction.
 * The first one fails the whole transaction if the draft changed since it was read.
 */
export function publishDealMutations(draft: DealDraft) {
  if (draft._type !== 'deal') throw new Error(`${draft._id} is a ${draft._type}, not a deal`);
  if (!draft._id.startsWith('drafts.')) throw new Error(`${draft._id} is not a draft`);

  const { _rev, ...rest } = draft;
  const doc: Record<string, unknown> & { _id: string; _type: string } = {
    ...rest,
    _id: draft._id.slice('drafts.'.length),
    _type: 'deal',
  };
  delete doc._updatedAt; // Sanity sets a fresh one
  for (const field of STRIP_ON_PUBLISH) delete doc[field];

  return [
    { patch: { id: draft._id, ifRevisionID: _rev, unset: [...STRIP_ON_PUBLISH] } },
    { createOrReplace: doc },
    { delete: { id: draft._id } },
  ];
}
