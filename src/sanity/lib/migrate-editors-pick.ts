/**
 * One-off migration: copy the public "Why we picked it" text from
 * editorialNotes to editorsPick on four Punta Cana deals.
 * Run by scripts/migrate-editors-pick.ts.
 */
export const PUNTA_CANA_DEALS = [
  { id: 'deal-barcelo-bavaro-beach-3-nights', slug: 'barcelo-bavaro-beach-3-nights' },
  { id: 'deal-hard-rock-punta-cana-3-nights', slug: 'hard-rock-punta-cana-3-nights' },
  { id: 'deal-riu-palace-macao-3-nights', slug: 'riu-palace-macao-3-nights' },
  { id: 'deal-riu-palace-punta-cana-3-nights', slug: 'riu-palace-punta-cana-3-nights' },
] as const;

export type DealDoc = {
  _id: string;
  _type: string;
  _rev: string;
  slug?: { current?: string };
  editorialNotes?: string;
  editorsPick?: string;
  [key: string]: unknown;
};

type DraftMutation =
  | { create: Record<string, unknown> & { _id: string; _type: string } }
  | { patch: { id: string; ifRevisionID: string; set: { editorsPick: string } } };

/**
 * Mutations for one deal, or none if it is already migrated. They only ever
 * touch the draft, and editorialNotes is left in place.
 *
 * The text comes from the published deal, because a draft's editorialNotes may
 * hold internal sourcing notes.
 */
export function editorsPickMutations(
  target: { id: string; slug: string },
  published?: DealDoc,
  draft?: DealDoc,
): DraftMutation[] {
  if (!published) throw new Error(`${target.id} is not published`);
  if (published._type !== 'deal' || published.slug?.current !== target.slug) {
    throw new Error(`${target.id} is not the deal "${target.slug}"`);
  }
  // A draft replaces the published deal when it is published, so it decides.
  if ((draft ?? published).editorsPick?.trim()) return [];

  const editorsPick = published.editorsPick?.trim() || published.editorialNotes?.trim();
  if (!editorsPick) throw new Error(`${target.id} has no editorialNotes to copy`);

  const draftId = `drafts.${target.id}`;
  if (draft) return [{ patch: { id: draftId, ifRevisionID: draft._rev, set: { editorsPick } } }];

  const doc: Record<string, unknown> & { _id: string; _type: string } = {
    ...published,
    _id: draftId,
    _type: 'deal',
    editorsPick,
  };
  delete doc._rev;
  delete doc._updatedAt;
  // `create` fails if someone starts a draft in the meantime, so none is overwritten.
  return [{ create: doc }];
}
