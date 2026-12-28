import { useDocumentOperation, type DocumentActionComponent } from 'sanity';
import { STRIP_ON_PUBLISH } from '../lib/publish-deal';

/** Wraps Studio's Publish action so internal-only fields are cleared from the draft first. */
export function stripNotesOnPublish(publishAction: DocumentActionComponent): DocumentActionComponent {
  const StripNotesAndPublish: DocumentActionComponent = (props) => {
    const { patch } = useDocumentOperation(props.id, props.type);
    const original = publishAction(props);
    if (!original?.onHandle) return original;
    return {
      ...original,
      onHandle: () => {
        // Studio sends operations in order, so the publish sees the patched draft.
        if (STRIP_ON_PUBLISH.some((field) => props.draft?.[field] !== undefined)) {
          patch.execute([{ unset: [...STRIP_ON_PUBLISH] }]);
        }
        original.onHandle?.();
      },
    };
  };
  StripNotesAndPublish.action = 'publish';
  StripNotesAndPublish.displayName = 'StripNotesAndPublish';
  return StripNotesAndPublish;
}
