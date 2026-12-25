import { zodResolver } from '@hookform/resolvers/zod';
import { FileText, Upload } from 'lucide-react';
import { useId, useState, type ChangeEvent } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import {
  Button,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  Skeleton,
  toast,
} from '@/components/ui';
import { formatDateTime } from '@/lib/utils/date';

import {
  useDeleteMemberDocumentMutation,
  useMemberDocumentsQuery,
  useMemberQuery,
  useUploadMemberDocumentMutation,
} from '../../api';
import { DOCUMENT_CATEGORY_LABEL, formatBytes, isReadOnlyMember } from '../../display';
import {
  DOCUMENT_DESCRIPTION_MAX,
  DOCUMENT_LIMIT,
  DOCUMENT_MAX_BYTES,
  DOCUMENT_TYPES,
} from '../../fieldRules';
import type { MemberProfileTabProps } from '../../profileTabs';
import { DOCUMENT_CATEGORIES, type DocumentCategory, type MemberDocument } from '../../types';
import { Select } from '../Select';

export default function DocumentsTab({ memberId }: MemberProfileTabProps) {
  const { data: member } = useMemberQuery(memberId);
  const documents = useMemberDocumentsQuery(memberId);
  const remove = useDeleteMemberDocumentMutation(memberId);
  const [deleting, setDeleting] = useState<MemberDocument | null>(null);

  const readOnly = !!member && isReadOnlyMember(member);
  const count = documents.data?.length ?? 0;

  return (
    <div className="flex flex-col gap-4">
      {readOnly ? (
        <p className="rounded-lg border border-border bg-carbon-50 p-3 text-sm text-muted">
          {member.status === 'ERASED'
            ? "This member's personal data was erased, documents included."
            : 'This member is archived. Restore them to add or remove documents.'}
        </p>
      ) : (
        <UploadForm memberId={memberId} full={count >= DOCUMENT_LIMIT} />
      )}

      {documents.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : count === 0 ? (
        <EmptyState
          icon={FileText}
          title="No documents yet"
          description="Upload ID copies, medical clearances or signed waivers."
        />
      ) : (
        <ul
          className="divide-y divide-border rounded-xl border border-border bg-surface"
          aria-label="Documents"
        >
          {documents.data?.map((doc) => (
            <li key={doc.id} className="flex flex-wrap items-center gap-3 p-4">
              <FileText aria-hidden="true" className="h-5 w-5 shrink-0 text-muted" />
              <div className="min-w-0 flex-1">
                <a
                  href={doc.url}
                  download={doc.fileName}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-brand-primary hover:underline"
                >
                  {doc.fileName}
                </a>
                <p className="text-xs text-muted">
                  {DOCUMENT_CATEGORY_LABEL[doc.category]} · {formatBytes(doc.sizeBytes)} ·{' '}
                  {doc.uploadedByName}, {formatDateTime(doc.uploadedAt)}
                </p>
                {doc.description && <p className="text-sm text-carbon-700">{doc.description}</p>}
              </div>
              {!readOnly && (
                <Button
                  variant="tertiary"
                  size="sm"
                  aria-label={`Delete ${doc.fileName}`}
                  onClick={() => setDeleting(doc)}
                >
                  Delete
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? `Delete ${deleting.fileName}?` : ''}
        description="The file will be removed from this member's record. This can't be undone."
        confirmLabel="Delete document"
        destructive
        loading={remove.isPending}
        onConfirm={() => {
          if (!deleting) return;
          remove.mutate(deleting.id, {
            onSuccess: () => toast.success('Document deleted'),
            onSettled: () => setDeleting(null),
          });
        }}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

const uploadSchema = z.object({
  category: z
    .string()
    .refine(
      (v): v is DocumentCategory => (DOCUMENT_CATEGORIES as readonly string[]).includes(v),
      'Choose a category',
    ),
  description: z
    .string()
    .trim()
    .max(DOCUMENT_DESCRIPTION_MAX, `Keep it under ${DOCUMENT_DESCRIPTION_MAX + 1} characters`),
});
type UploadInput = z.input<typeof uploadSchema>;

/** Same limits as POST /members/{id}/documents, checked before uploading. */
function checkFile(file: File): string | null {
  if (!DOCUMENT_TYPES.includes(file.type)) return 'Use a PDF, JPEG or PNG file.';
  if (file.size > DOCUMENT_MAX_BYTES) return 'The file must be 10 MB or smaller.';
  return null;
}

function UploadForm({ memberId, full }: { memberId: string; full: boolean }) {
  const upload = useUploadMemberDocumentMutation(memberId);
  const fileId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const form = useForm<UploadInput>({
    resolver: zodResolver(uploadSchema),
    defaultValues: { category: '', description: '' },
  });

  function onFile(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0] ?? null;
    const problem = picked ? checkFile(picked) : null;
    setFileError(problem);
    setFile(problem ? null : picked);
    if (problem) e.target.value = '';
  }

  const onSubmit = form.handleSubmit((values) => {
    if (!file) {
      setFileError('Choose a file');
      return;
    }
    upload.mutate(
      {
        file,
        category: values.category as DocumentCategory,
        description: values.description.trim(),
      },
      {
        onSuccess: (doc) => {
          toast.success(`${doc.fileName} uploaded`);
          form.reset();
          setFile(null);
        },
      },
    );
  });

  if (full) {
    return (
      <p className="rounded-lg border border-border bg-carbon-50 p-3 text-sm text-muted">
        This member has {DOCUMENT_LIMIT} documents, the maximum. Delete one to upload another.
      </p>
    );
  }

  return (
    <form
      noValidate
      aria-label="Upload a document"
      className="grid gap-3 rounded-xl border border-border bg-surface p-4 md:grid-cols-[1.2fr_1fr_1.5fr_auto] md:items-end"
      onSubmit={(e) => void onSubmit(e)}
    >
      <FormField
        label="File"
        hint="PDF, JPEG or PNG, up to 10 MB."
        error={fileError ?? undefined}
        required
      >
        <Input
          key={file ? 'picked' : 'empty'}
          id={fileId}
          type="file"
          accept={DOCUMENT_TYPES.join(',')}
          className="py-1.5"
          onChange={onFile}
        />
      </FormField>
      <FormField label="Category" error={form.formState.errors.category?.message} required>
        <Select {...form.register('category')}>
          <option value="">Choose…</option>
          {DOCUMENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {DOCUMENT_CATEGORY_LABEL[c]}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField label="Description" error={form.formState.errors.description?.message}>
        <Input autoComplete="off" {...form.register('description')} />
      </FormField>
      <Button
        type="submit"
        loading={upload.isPending}
        leftIcon={<Upload aria-hidden="true" className="h-4 w-4" />}
      >
        Upload
      </Button>
    </form>
  );
}
