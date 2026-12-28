import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocumentActionComponent, DocumentActionProps } from 'sanity';

const calls: unknown[] = [];
vi.mock('sanity', () => ({
  useDocumentOperation: () => ({ patch: { execute: (p: unknown) => calls.push(p) } }),
}));

import { publishDealMutations, type DealDraft } from '@/sanity/lib/publish-deal';
import { stripNotesOnPublish } from '@/sanity/actions/strip-notes-on-publish';

type Doc = Record<string, unknown> & { _id: string };

/** Applies mutations the way Sanity does, for the operations publishing uses. */
function apply(store: Map<string, Doc>, mutations: ReturnType<typeof publishDealMutations>) {
  for (const m of mutations) {
    if ('patch' in m && m.patch) {
      const doc = store.get(m.patch.id);
      if (!doc || doc._rev !== m.patch.ifRevisionID) throw new Error('revision mismatch');
      for (const f of m.patch.unset) delete doc[f];
    } else if ('createOrReplace' in m && m.createOrReplace) store.set(m.createOrReplace._id, m.createOrReplace);
    else if ('delete' in m && m.delete) store.delete(m.delete.id);
  }
}

const draft = (): DealDraft => ({
  _id: 'drafts.deal-x', _type: 'deal', _rev: 'r1', title: 'X', price: 100,
  slug: { _type: 'slug', current: 'x' }, editorialNotes: 'SOURCE: internal only',
});

describe('publishDealMutations', () => {
  it('publishes a draft with editorialNotes unset and everything else kept', () => {
    const store = new Map<string, Doc>([['drafts.deal-x', draft()]]);
    apply(store, publishDealMutations(draft()));
    expect([...store.keys()]).toEqual(['deal-x']);
    const published = store.get('deal-x')!;
    expect(published).not.toHaveProperty('editorialNotes');
    expect(published).toMatchObject({ _type: 'deal', title: 'X', price: 100, slug: { current: 'x' } });
  });

  it('clears notes that an already published version had', () => {
    const store = new Map<string, Doc>([
      ['deal-x', { _id: 'deal-x', editorialNotes: 'old notes' }],
      ['drafts.deal-x', draft()],
    ]);
    apply(store, publishDealMutations(draft()));
    expect(store.get('deal-x')).not.toHaveProperty('editorialNotes');
  });

  it('refuses anything that is not a deal draft', () => {
    expect(() => publishDealMutations({ ...draft(), _id: 'deal-x' })).toThrow('not a draft');
    expect(() => publishDealMutations({ ...draft(), _type: 'blogPost' })).toThrow('not a deal');
  });
});

describe('Studio Publish button', () => {
  beforeEach(() => void (calls.length = 0));
  const original: DocumentActionComponent = () => ({ label: 'Publish', onHandle: () => void calls.push('publish') });
  const press = (doc: Partial<DealDraft>) =>
    stripNotesOnPublish(original)({ id: 'deal-x', type: 'deal', draft: doc } as unknown as DocumentActionProps)!.onHandle!();

  it('unsets editorialNotes before publishing', () => {
    press(draft());
    expect(calls).toEqual([[{ unset: ['editorialNotes'] }], 'publish']);
  });

  it('just publishes when there are no notes', () => {
    press({ title: 'X' });
    expect(calls).toEqual(['publish']);
  });
});
