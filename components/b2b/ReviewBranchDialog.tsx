'use client';

import { useState } from 'react';
import { AdminApiError, b2bAdminApi, useAdminMutation, type OrgBranch } from '@/lib/b2b-admin';
import { Button, Field, InlineError, Modal, TextArea } from '@/components/b2b/ui';

function fieldError(err: Error | null, field: string): string | undefined {
  return err instanceof AdminApiError && err.field === field ? err.message : undefined;
}

/** Approve or reject a branch the owner requested from the business portal. */
export function ReviewBranchDialog({
  orgId,
  branch,
  decision,
  onClose,
  onDone,
}: {
  orgId: string;
  branch: OrgBranch;
  decision: 'APPROVE' | 'REJECT';
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [note, setNote] = useState('');
  const approve = decision === 'APPROVE';
  const m = useAdminMutation(
    () => b2bAdminApi.reviewBranch(orgId, branch.id, { decision, note: note.trim() || undefined }),
    {
      onSuccess: (b) => {
        onDone(
          approve
            ? b.isPinCovered
              ? `${branch.name} verified. The owner can now add members to it.`
              : `${branch.name} verified, but PIN ${branch.pinCode} is outside Mubryx coverage, so it still shows as uncovered.`
            : `${branch.name} rejected. The owner sees your note.`,
        );
        onClose();
      },
    },
  );
  const valid = approve || note.trim().length >= 4;
  return (
    <Modal
      open
      onClose={onClose}
      title={approve ? `Approve ${branch.name}` : `Reject ${branch.name}`}
      description={
        approve
          ? 'The branch becomes active, its PIN coverage is re-checked and the owner gets access to it.'
          : 'The branch stays unusable. The owner sees the note and can request it again with corrected details.'
      }
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant={approve ? 'primary' : 'danger'}
            loading={m.pending}
            disabled={!valid}
            onClick={() => void m.mutate()}
          >
            {approve ? 'Approve branch' : 'Reject branch'}
          </Button>
        </>
      }
    >
      <InlineError error={m.error && !fieldError(m.error, 'note') ? m.error : null} />
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-xs space-y-0.5">
        <div className="font-semibold text-slate-900 dark:text-white">
          {branch.name} <span className="font-mono text-[10px] text-slate-400">{branch.code}</span>
        </div>
        <div className="text-slate-500 dark:text-slate-400">
          {branch.addressLine}, {branch.city}, {branch.state} {branch.pinCode}
        </div>
        {branch.buildings.length > 0 && <div className="text-slate-400">{branch.buildings.join(', ')}</div>}
      </div>
      <Field
        label={approve ? 'Note' : 'Reason for the owner'}
        required={!approve}
        hint={approve ? 'Optional. Saved to the audit log.' : 'At least 4 characters. Shown to the owner.'}
        error={fieldError(m.error, 'note')}
      >
        <TextArea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Modal>
  );
}
