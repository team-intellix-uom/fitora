import { zodResolver } from '@hookform/resolvers/zod';
import { Pin, PinOff, StickyNote } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  FormField,
  Skeleton,
  toast,
} from '@/components/ui';
import { formatDateTime } from '@/lib/utils/date';

import {
  useCreateMemberNoteMutation,
  useDeleteMemberNoteMutation,
  useMemberNotesQuery,
  useMemberQuery,
  useUpdateMemberNoteMutation,
} from '../../api';
import { isReadOnlyMember } from '../../display';
import { NOTE_MAX, PIN_LIMIT } from '../../fieldRules';
import type { MemberProfileTabProps } from '../../profileTabs';
import type { MemberNote } from '../../types';
import { Textarea } from '../Textarea';

const noteSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Write a note first')
    .max(NOTE_MAX, `Keep it under ${NOTE_MAX + 1} characters`),
  pinned: z.boolean(),
});
type NoteValues = z.infer<typeof noteSchema>;

export default function NotesTab({ memberId }: MemberProfileTabProps) {
  const { data: member } = useMemberQuery(memberId);
  const notes = useMemberNotesQuery(memberId);
  const update = useUpdateMemberNoteMutation(memberId);
  const remove = useDeleteMemberNoteMutation(memberId);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<MemberNote | null>(null);

  const readOnly = !!member && isReadOnlyMember(member);
  const all = notes.data?.pages.flatMap((p) => p.content) ?? [];
  const pinnedCount = all.filter((n) => n.pinned).length;

  function togglePin(note: MemberNote) {
    update.mutate(
      { noteId: note.id, pinned: !note.pinned },
      { onSuccess: (saved) => toast.success(saved.pinned ? 'Note pinned' : 'Note unpinned') },
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {readOnly ? (
        <p className="rounded-lg border border-border bg-carbon-50 p-3 text-sm text-muted">
          {member.status === 'ERASED'
            ? "This member's personal data was erased, notes included."
            : 'This member is archived. Restore them to add or change notes.'}
        </p>
      ) : (
        <NoteComposer memberId={memberId} pinDisabled={pinnedCount >= PIN_LIMIT} />
      )}

      {notes.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : all.length === 0 ? (
        <EmptyState
          icon={StickyNote}
          title="No notes yet"
          description="Notes are visible to the owner and reception staff."
        />
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Notes">
          {all.map((note) => (
            <li
              key={note.id}
              aria-label={`Note by ${note.authorName}`}
              className="rounded-xl border border-border bg-surface p-4"
            >
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                {note.pinned && <Badge variant="pending">Pinned</Badge>}
                <span className="font-medium text-carbon-800">{note.authorName}</span>
                <span>{formatDateTime(note.createdAt)}</span>
                {note.updatedAt !== note.createdAt && <span>(edited)</span>}
              </div>

              {editingId === note.id ? (
                <NoteEditor memberId={memberId} note={note} onDone={() => setEditingId(null)} />
              ) : (
                <p className="whitespace-pre-wrap text-sm text-carbon-900">{note.body}</p>
              )}

              {!readOnly && editingId !== note.id && (
                <div className="mt-3 flex flex-wrap gap-1">
                  <Button
                    variant="tertiary"
                    size="sm"
                    leftIcon={
                      note.pinned ? (
                        <PinOff aria-hidden="true" className="h-4 w-4" />
                      ) : (
                        <Pin aria-hidden="true" className="h-4 w-4" />
                      )
                    }
                    disabled={!note.pinned && pinnedCount >= PIN_LIMIT}
                    title={
                      !note.pinned && pinnedCount >= PIN_LIMIT
                        ? `At most ${PIN_LIMIT} notes can be pinned`
                        : undefined
                    }
                    loading={update.isPending && update.variables.noteId === note.id}
                    onClick={() => togglePin(note)}
                  >
                    {note.pinned ? 'Unpin' : 'Pin'}
                  </Button>
                  <Button variant="tertiary" size="sm" onClick={() => setEditingId(note.id)}>
                    Edit
                  </Button>
                  <Button variant="tertiary" size="sm" onClick={() => setDeleting(note)}>
                    Delete
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {notes.hasNextPage && (
        <div>
          <Button
            variant="secondary"
            loading={notes.isFetchingNextPage}
            onClick={() => void notes.fetchNextPage()}
          >
            Load older notes
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={deleting !== null}
        title="Delete this note?"
        description="It will be removed for everyone. This can't be undone."
        confirmLabel="Delete note"
        destructive
        loading={remove.isPending}
        onConfirm={() => {
          if (!deleting) return;
          remove.mutate(deleting.id, {
            onSuccess: () => toast.success('Note deleted'),
            onSettled: () => setDeleting(null),
          });
        }}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

function NoteComposer({ memberId, pinDisabled }: { memberId: string; pinDisabled: boolean }) {
  const create = useCreateMemberNoteMutation(memberId);
  const pinId = useId();
  const form = useForm<NoteValues>({
    resolver: zodResolver(noteSchema),
    defaultValues: { body: '', pinned: false },
  });

  const onSubmit = form.handleSubmit((values) =>
    create.mutate(
      { body: values.body, pinned: values.pinned && !pinDisabled },
      {
        onSuccess: () => {
          toast.success('Note added');
          form.reset();
        },
      },
    ),
  );

  return (
    <form
      noValidate
      aria-label="Add a note"
      className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4"
      onSubmit={(e) => void onSubmit(e)}
    >
      <FormField label="New note" error={form.formState.errors.body?.message}>
        <Textarea placeholder="e.g. Asked about the yoga timetable" {...form.register('body')} />
      </FormField>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label htmlFor={pinId} className="flex items-center gap-2 text-sm text-carbon-900">
          <input
            id={pinId}
            type="checkbox"
            disabled={pinDisabled}
            className="h-4 w-4 rounded border-border text-brand-primary"
            {...form.register('pinned')}
          />
          Pin to the top
          {pinDisabled && <span className="text-xs text-muted">({PIN_LIMIT} already pinned)</span>}
        </label>
        <Button type="submit" loading={create.isPending}>
          Add note
        </Button>
      </div>
    </form>
  );
}

function NoteEditor({
  memberId,
  note,
  onDone,
}: {
  memberId: string;
  note: MemberNote;
  onDone: () => void;
}) {
  const update = useUpdateMemberNoteMutation(memberId);
  const form = useForm<{ body: string }>({
    resolver: zodResolver(noteSchema.pick({ body: true })),
    defaultValues: { body: note.body },
  });

  const onSubmit = form.handleSubmit((values) =>
    update.mutate(
      { noteId: note.id, body: values.body },
      {
        onSuccess: () => {
          toast.success('Note updated');
          onDone();
        },
      },
    ),
  );

  return (
    <form noValidate className="flex flex-col gap-2" onSubmit={(e) => void onSubmit(e)}>
      <FormField label="Edit note" error={form.formState.errors.body?.message}>
        {/* eslint-disable-next-line jsx-a11y/no-autofocus -- focus follows the Edit click */}
        <Textarea autoFocus {...form.register('body')} />
      </FormField>
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={update.isPending}>
          Save
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
