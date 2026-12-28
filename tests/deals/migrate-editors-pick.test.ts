import { describe, expect, it } from 'vitest';
import { editorsPickMutations, type DealDoc } from '@/sanity/lib/migrate-editors-pick';

const target = { id: 'deal-x', slug: 'x' };
const published = (extra: Partial<DealDoc> = {}): DealDoc => ({
  _id: 'deal-x', _type: 'deal', _rev: 'r1', _updatedAt: 't', slug: { current: 'x' }, price: 100,
  editorialNotes: 'Honest note.', ...extra,
});

describe('editorsPickMutations', () => {
  it('creates a draft with the copy in both fields', () => {
    expect(editorsPickMutations(target, published())).toEqual([
      {
        create: {
          _id: 'drafts.deal-x', _type: 'deal', slug: { current: 'x' }, price: 100,
          editorialNotes: 'Honest note.', editorsPick: 'Honest note.',
        },
      },
    ]);
  });

  it('patches an existing draft with the published copy, not the draft notes', () => {
    const draft = published({ _id: 'drafts.deal-x', _rev: 'r2', editorialNotes: 'SOURCE: internal' });
    expect(editorsPickMutations(target, published(), draft)).toEqual([
      { patch: { id: 'drafts.deal-x', ifRevisionID: 'r2', set: { editorsPick: 'Honest note.' } } },
    ]);
  });

  it('does nothing once editorsPick is set, on the draft or the published deal', () => {
    const done = { editorsPick: 'Edited since.' };
    expect(editorsPickMutations(target, published(done))).toEqual([]);
    expect(editorsPickMutations(target, published(), published({ _id: 'drafts.deal-x', ...done }))).toEqual([]);
  });

  it('refuses a missing deal, the wrong deal, or one with nothing to copy', () => {
    expect(() => editorsPickMutations(target)).toThrow('not published');
    expect(() => editorsPickMutations(target, published({ slug: { current: 'y' } }))).toThrow('is not the deal');
    expect(() => editorsPickMutations(target, published({ editorialNotes: ' ' }))).toThrow('no editorialNotes');
  });
});
