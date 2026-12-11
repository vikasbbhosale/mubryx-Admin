"use client";

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Ban,
  Building2,
  Check,
  ChevronRight,
  KeyRound,
  MapPin,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldAlert,
  Ticket,
  Trash2,
  UserCog,
  Users,
  Wrench,
  X,
  ClipboardList,
} from 'lucide-react';
import {
  AdminApiError,
  b2bAdminApi,
  b2bKeys,
  BUSINESS_TYPES,
  invalidateB2b,
  useAdminMutation,
  useAdminQuery,
  useInfiniteList,
  type MembersPage,
  type OrgBranch,
  type OrgMember,
  type OrganizationSummary,
} from '@/lib/b2b-admin';
import {
  Button,
  Field,
  formatDate,
  CopyValue,
  InlineError,
  LoadMore,
  Modal,
  Notice,
  OneTimeSecret,
  OrgStatusBadge,
  Panel,
  TextArea,
  TextInput,
} from '@/components/b2b/ui';
import { Avatar, TechnicianAssignModal } from '@/components/b2b/TechnicianAssignModal';
import { MemberRow, MembersModal } from '@/components/b2b/MembersModal';
import { ReviewBranchDialog } from '@/components/b2b/ReviewBranchDialog';
import { DestructiveModal } from '@/components/ui/DestructiveModal';

type Dialog =
  | null
  | 'loginId'
  | 'password'
  | 'reactivate'
  | 'suspend'
  | 'ownerRecovery'
  | 'technicians'
  | 'members'
  | 'delete'
  | { branch: OrgBranch | 'new' }
  | { review: OrgBranch; decision: 'APPROVE' | 'REJECT' };

/** Members shown inline before "View all". */
const MEMBER_PREVIEW = 4;

const MOBILE = /^(\+?91[\s-]?)?[6-9]\d{9}$/;

export default function BusinessDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activationToken, setActivationToken] = useState<string | null>(null);

  const org = useAdminQuery(id ? b2bKeys.organization(id) : null, (signal) =>
    b2bAdminApi.getOrganization(id, signal),
  );
  const members = useAdminQuery<MembersPage>(id ? `${b2bKeys.members(id)}:preview` : null, (signal) =>
    b2bAdminApi.listMembers(id, { limit: MEMBER_PREVIEW }, signal),
  );

  /** After any command: drop caches and reload this business. */
  const refresh = async (message?: string) => {
    invalidateB2b(id);
    if (message) setNotice(message);
    await Promise.all([org.refetch(), members.refetch()]);
  };

  const close = () => setDialog(null);

  const issueToken = useAdminMutation(() => b2bAdminApi.issueActivationToken(id), {
    onSuccess: (r) => setActivationToken(r.activationToken),
  });
  const suspend = useAdminMutation((reason: string) => b2bAdminApi.setStatus(id, 'suspend', reason), {
    onSuccess: () => refresh('Business suspended. Every member was signed out.'),
  });

  const o = org.data;

  if (org.loading) {
    return <div className="p-6 text-xs text-slate-400">Loading business…</div>;
  }
  if (!o) {
    return (
      <div className="space-y-3">
        <BackLink />
        <InlineError error={org.error ?? 'Business not found.'} />
      </div>
    );
  }

  const typeLabel = BUSINESS_TYPES.find((t) => t.value === o.businessType)?.label ?? o.businessType;
  const techs = o.dedicatedTechnicians ?? [];
  const preview = members.data;
  const previewRows: OrgMember[] = preview
    ? [...(preview.owner ? [preview.owner] : []), ...preview.items.slice(0, MEMBER_PREVIEW)]
    : [];
  const memberTotal = preview?.meta.total ?? o.memberCount;
  const pendingBranches = o.branches.filter((b) => b.status === 'IN_REVIEW');

  return (
    <div className="space-y-4 pb-12">
      <BackLink />

      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {o.displayName}
            </h1>
            <OrgStatusBadge status={o.status} />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {o.legalName !== o.displayName && <>{o.legalName} · </>}
            {typeLabel} · <span className="font-mono">{o.internalCode}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/service-requests?org=${encodeURIComponent(o.id)}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border shadow-xs bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700"
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Service requests
          </Link>
          <Button
            icon={<RefreshCw className={`w-3.5 h-3.5 ${org.refreshing ? 'animate-spin' : ''}`} />}
            onClick={() => void refresh()}
          >
            Refresh
          </Button>
          {o.status === 'PENDING_ACTIVATION' && (
            <Button
              icon={<Ticket className="w-3.5 h-3.5" />}
              loading={issueToken.pending}
              onClick={() => void issueToken.mutate()}
            >
              New activation code
            </Button>
          )}
          {o.status === 'SUSPENDED' && (
            <Button
              variant="primary"
              icon={<PlayCircle className="w-3.5 h-3.5" />}
              onClick={() => setDialog('reactivate')}
            >
              Reactivate
            </Button>
          )}
          {o.status === 'ACTIVE' && (
            <Button
              variant="danger"
              icon={<Ban className="w-3.5 h-3.5" />}
              onClick={() => setDialog('suspend')}
            >
              Suspend
            </Button>
          )}
        </div>
      </div>

      {notice && (
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1">
            <Notice tone="success">{notice}</Notice>
          </div>
          <Button variant="ghost" onClick={() => setNotice(null)}>
            Dismiss
          </Button>
        </div>
      )}
      <InlineError error={org.error} />
      <InlineError error={issueToken.error} />
      {activationToken && (
        <OneTimeSecret label="New activation code (previous codes no longer work)" value={activationToken} />
      )}
      {o.openRecoveryRequests > 0 && (
        <Notice tone="warning">
          {o.openRecoveryRequests} open recovery request{o.openRecoveryRequests > 1 ? 's' : ''} for
          this business.{' '}
          <Link href="/recovery-requests" className="font-semibold underline">
            Review requests
          </Link>
        </Notice>
      )}

      {pendingBranches.length > 0 && (
        <Notice tone="warning">
          {pendingBranches.length === 1
            ? `${pendingBranches[0].name} is waiting for verification.`
            : `${pendingBranches.length} branches are waiting for verification.`}{' '}
          The owner cannot add members to {pendingBranches.length === 1 ? 'it' : 'them'} until you approve.
        </Notice>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 space-y-4">
          <Panel title="Overview">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-xs">
              <Item label="Login ID" value={<span className="font-mono">{o.loginId}</span>} />
              <Item label="Internal code" value={<span className="font-mono">{o.internalCode}</span>} />
              {o.loginEmail && <Item label="Login email" value={o.loginEmail} />}
              <Item
                label="Owner"
                value={
                  o.owner ? (
                    <>
                      {o.owner.fullName}{' '}
                      <span className="text-slate-400">{o.owner.phoneMasked}</span>
                    </>
                  ) : (
                    <span className="text-rose-500">No owner. Use owner recovery.</span>
                  )
                }
              />
              <Item
                label="Coordinator"
                value={
                  <>
                    {o.coordinatorName}{' '}
                    <span className="text-slate-400">{o.coordinatorPhoneMasked}</span>
                  </>
                }
              />
              <Item label="Onboarded" value={formatDate(o.createdAt)} />
              <Item
                label={o.status === 'SUSPENDED' ? 'Suspended' : 'Activated'}
                value={formatDate(o.status === 'SUSPENDED' ? o.suspendedAt : o.activatedAt)}
              />
            </dl>
          </Panel>

          <Panel
            title="Branches"
            description="Branches the owner requests stay unusable (no members, shown as uncovered) until Mubryx verifies them here."
            actions={
              <Button
                icon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => setDialog({ branch: 'new' })}
              >
                Add branch
              </Button>
            }
          >
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 -my-2">
              {o.branches.map((b) => (
                <li key={b.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {b.name}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">{b.code}</span>
                      {b.status && b.status !== 'APPROVED' ? (
                        <OrgStatusBadge status={b.status} />
                      ) : (
                        !b.isActive && <OrgStatusBadge status="INACTIVE" />
                      )}
                      {b.status === 'APPROVED' && !b.isPinCovered && (
                        <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                          PIN not serviceable
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3 h-3" />
                      {b.addressLine}, {b.city}, {b.state} {b.pinCode}
                    </div>
                    {b.buildings.length > 0 && (
                      <div className="text-[11px] text-slate-400 mt-0.5">{b.buildings.join(', ')}</div>
                    )}
                    {b.status === 'IN_REVIEW' && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                        Requested by the owner{b.createdAt ? ` on ${formatDate(b.createdAt)}` : ''}. Check
                        the address and PIN, then approve or reject.
                      </div>
                    )}
                    {b.status === 'REJECTED' && b.reviewNote && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                        Rejected: {b.reviewNote}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-none items-center gap-1.5">
                    {b.status === 'IN_REVIEW' && (
                      <>
                        <Button
                          variant="ghost"
                          icon={<X className="w-3.5 h-3.5" />}
                          onClick={() => setDialog({ review: b, decision: 'REJECT' })}
                        >
                          Reject
                        </Button>
                        <Button
                          variant="primary"
                          icon={<Check className="w-3.5 h-3.5" />}
                          onClick={() => setDialog({ review: b, decision: 'APPROVE' })}
                        >
                          Approve
                        </Button>
                      </>
                    )}
                    {b.status !== 'REJECTED' && (
                      <Button
                        variant="ghost"
                        icon={<Pencil className="w-3.5 h-3.5" />}
                        onClick={() => setDialog({ branch: b })}
                      >
                        Edit
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel
            title={`Members (${memberTotal})`}
            description="Managed by the business owner in the portal. Shown here for support."
            actions={
              memberTotal > previewRows.length ? (
                <Button icon={<Users className="w-3.5 h-3.5" />} onClick={() => setDialog('members')}>
                  View all
                  <ChevronRight className="w-3.5 h-3.5 -mr-1" />
                </Button>
              ) : undefined
            }
          >
            <InlineError error={members.error} />
            {members.loading ? (
              <div className="text-xs text-slate-400">Loading members…</div>
            ) : (
              <ul className="-mx-4 -my-2 divide-y divide-slate-100 dark:divide-slate-800">
                {previewRows.map((m) => (
                  <li key={m.id} className={m.isOwner ? 'bg-blue-50/50 dark:bg-blue-500/5' : undefined}>
                    <MemberRow member={m} pinned={m.isOwner} />
                  </li>
                ))}
              </ul>
            )}
            {!members.loading && memberTotal > previewRows.length && (
              <button
                type="button"
                onClick={() => setDialog('members')}
                className="mt-3 w-full text-center text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {memberTotal - previewRows.length} more member{memberTotal - previewRows.length === 1 ? '' : 's'}
              </button>
            )}
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title="Sign-in credentials" description="Shared organization login. Members still verify with their own OTP.">
            <div className="space-y-2">
              <Button
                className="w-full justify-start"
                icon={<UserCog className="w-3.5 h-3.5" />}
                onClick={() => setDialog('loginId')}
              >
                Change login ID
              </Button>
              <Button
                className="w-full justify-start"
                icon={<KeyRound className="w-3.5 h-3.5" />}
                onClick={() => setDialog('password')}
              >
                Reset organization password
              </Button>
              <Button
                className="w-full justify-start"
                icon={<ShieldAlert className="w-3.5 h-3.5" />}
                onClick={() => setDialog('ownerRecovery')}
              >
                Owner recovery
              </Button>
            </div>
          </Panel>

          <Panel
            title={`Dedicated technicians${techs.length ? ` (${techs.length})` : ''}`}
            description="Only these technicians receive this business's work orders."
            actions={
              techs.length > 0 ? (
                <Button icon={<UserCog className="w-3.5 h-3.5" />} onClick={() => setDialog('technicians')}>
                  Manage
                </Button>
              ) : undefined
            }
          >
            {techs.length > 0 ? (
              <ul className="space-y-2">
                {techs.map((a) => (
                  <li key={a.id} className="flex items-start gap-2.5">
                    <Avatar name={a.technician?.fullName ?? '?'} small />
                    <div className="min-w-0 text-xs">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">
                        {a.technician?.fullName ?? a.technicianId}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {a.technician?.workforceMode === 'JOB_BASED' ? 'Job-based' : 'Task-based'}
                        {a.technician?.currentCity ? ` · ${a.technician.currentCity}` : ''} · since{' '}
                        {formatDate(a.effectiveFrom)}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        PINs {a.coveredPinCodes.join(', ')}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <Wrench className="w-4 h-4 mt-0.5 text-slate-400" />
                  <span>No dedicated technician. Work orders cannot be dispatched until one is assigned.</span>
                </div>
                <Button
                  variant="primary"
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => setDialog('technicians')}
                >
                  Assign technicians
                </Button>
              </div>
            )}
          </Panel>

          <Panel title="Danger zone">
            <div className="space-y-2">
              <Button
                variant="danger"
                className="w-full justify-start"
                icon={<Trash2 className="w-3.5 h-3.5" />}
                onClick={() => setDialog('delete')}
              >
                Delete permanently
              </Button>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Deleting removes the business, its branches, members and sessions for good. Suspend instead if
                it may come back.
              </p>
            </div>
          </Panel>
        </div>
      </div>

      {/* ── Dialogs ── */}
      {dialog === 'loginId' && (
        <LoginIdDialog org={o} onClose={close} onDone={() => refresh('Login ID changed. Signed-in members stay signed in.')} />
      )}
      {dialog === 'password' && (
        <PasswordDialog
          orgId={o.id}
          orgName={o.displayName}
          onClose={close}
          onDone={(n) =>
            refresh(
              n > 0
                ? `Password reset. ${n} active session${n > 1 ? 's were' : ' was'} signed out.`
                : 'Password reset.',
            )
          }
        />
      )}
      {dialog === 'reactivate' && (
        <ReasonDialog
          title="Reactivate business"
          description="Members can sign in again with the current credentials."
          confirm="Reactivate"
          onClose={close}
          action={(reason) => b2bAdminApi.setStatus(o.id, 'reactivate', reason)}
          onDone={() => refresh('Business reactivated.')}
        />
      )}
      {dialog === 'ownerRecovery' && (
        <OwnerRecoveryDialog
          org={o}
          onClose={close}
          onDone={(n) => refresh(`Owner recovery complete. ${n} session${n === 1 ? '' : 's'} signed out.`)}
        />
      )}
      {typeof dialog === 'object' && dialog !== null && 'branch' in dialog && (
        <BranchDialog
          orgId={o.id}
          branch={dialog.branch === 'new' ? null : dialog.branch}
          onClose={close}
          onDone={(msg) => refresh(msg)}
        />
      )}
      {dialog === 'technicians' && (
        <TechnicianAssignModal
          org={o}
          onClose={close}
          onChanged={async () => {
            invalidateB2b(id);
            await org.refetch();
          }}
        />
      )}
      {dialog === 'members' && (
        <MembersModal orgId={o.id} orgName={o.displayName} total={memberTotal} onClose={close} />
      )}
      {typeof dialog === 'object' && dialog !== null && 'review' in dialog && (
        <ReviewBranchDialog
          orgId={o.id}
          branch={dialog.review}
          decision={dialog.decision}
          onClose={close}
          onDone={(msg) => refresh(msg)}
        />
      )}
      {dialog === 'delete' && (
        <DeleteOrganizationDialog
          org={o}
          onClose={close}
          onDeleted={() => {
            invalidateB2b(id);
            router.replace('/businesses');
          }}
        />
      )}

      <DestructiveModal
        isOpen={dialog === 'suspend'}
        onClose={close}
        title={`Suspend ${o.displayName}`}
        description="Blocks sign-in for the whole business until it is reactivated."
        confirmText="Suspend business"
        confirmKeyword="SUSPEND"
        consequences={[
          'Every member is signed out immediately.',
          'Pending sign-in codes stop working.',
          'Data, branches and members are kept.',
        ]}
        isLoading={suspend.pending}
        onConfirm={async (reason) => {
          const r = await suspend.mutate(reason);
          if (r) close();
        }}
      />
      {dialog === 'suspend' && suspend.error && (
        <div className="fixed bottom-4 right-4 z-[60] max-w-sm">
          <InlineError error={suspend.error} />
        </div>
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Link
      href="/businesses"
      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
    >
      <ArrowLeft className="w-3.5 h-3.5" /> Businesses
    </Link>
  );
}

function Item({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="text-slate-900 dark:text-slate-100 mt-0.5">{value}</dd>
    </div>
  );
}

function fieldError(err: Error | null, field: string): string | undefined {
  return err instanceof AdminApiError && err.field === field ? err.message : undefined;
}

// ── Dialog components ────────────────────────────────────────────────────

function LoginIdDialog({
  org,
  onClose,
  onDone,
}: {
  org: OrganizationSummary;
  onClose: () => void;
  onDone: () => void;
}) {
  const [loginId, setLoginId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const suggest = useAdminMutation(() => b2bAdminApi.suggestCredentials(org.displayName), {
    onSuccess: (c) => setLoginId(c.loginId),
  });
  const m = useAdminMutation(
    () =>
      b2bAdminApi.updateLoginId(org.id, {
        loginId: loginId ?? '',
        reason: reason.trim() || undefined,
      }),
    {
      onSuccess: () => {
        onDone();
        onClose();
      },
    },
  );
  return (
    <Modal
      open
      onClose={onClose}
      title="Change login ID"
      description="The business signs in with the new ID from now on. Sign-ins in progress must start again; members already signed in stay signed in. The internal code stays the same."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={m.pending} disabled={!loginId || suggest.pending} onClick={() => void m.mutate()}>
            Save new login ID
          </Button>
        </>
      }
    >
      {m.error && <InlineError error={m.error} />}
      {suggest.error && <InlineError error={suggest.error} />}
      <Field label="Current login ID">
        <CopyValue label="current login ID" value={org.loginId} />
      </Field>
      <Field label="New login ID" hint="Generated by Mubryx and not in use by any other business.">
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <CopyValue label="new login ID" value={loginId ?? ''} placeholder="Not generated yet" />
          </div>
          <Button
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            loading={suggest.pending}
            onClick={() => {
              m.reset();
              void suggest.mutate();
            }}
          >
            {loginId ? 'Regenerate' : 'Generate'}
          </Button>
        </div>
      </Field>
      <Field label="Reason" hint="Saved to the audit log.">
        <TextInput value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Modal>
  );
}

function PasswordDialog({
  orgId,
  orgName,
  onClose,
  onDone,
}: {
  orgId: string;
  orgName: string;
  onClose: () => void;
  onDone: (sessionsRevoked: number) => void;
}) {
  const [password, setPassword] = useState<string | null>(null);
  const [revokeSessions, setRevokeSessions] = useState(true);
  const [reason, setReason] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const suggest = useAdminMutation(() => b2bAdminApi.suggestCredentials(orgName), {
    onSuccess: (c) => setPassword(c.password),
  });
  const m = useAdminMutation(
    () =>
      b2bAdminApi.resetPassword(orgId, {
        password: password ?? '',
        revokeSessions,
        reason: reason.trim() || undefined,
      }),
    {
      onSuccess: (r) => {
        setSaved(password);
        onDone(r.sessionsRevoked);
      },
    },
  );
  if (saved) {
    return (
      <Modal
        open
        onClose={onClose}
        title="Password reset"
        footer={
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        }
      >
        <OneTimeSecret label="New organization password" value={saved} />
      </Modal>
    );
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="Reset organization password"
      description="Replaces the shared password with a new generated one. Mubryx never shows the old one."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" loading={m.pending} disabled={!password || suggest.pending} onClick={() => void m.mutate()}>
            Reset password
          </Button>
        </>
      }
    >
      {m.error && <InlineError error={m.error} />}
      {suggest.error && <InlineError error={suggest.error} />}
      <Field label="New password" hint="16 random characters, shown once after the reset.">
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0">
            <CopyValue label="new password" secret value={password ?? ''} placeholder="Not generated yet" />
          </div>
          <Button
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            loading={suggest.pending}
            onClick={() => void suggest.mutate()}
          >
            {password ? 'Regenerate' : 'Generate'}
          </Button>
        </div>
      </Field>
      <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
        <input type="checkbox" className="mt-0.5" checked={revokeSessions} onChange={(e) => setRevokeSessions(e.target.checked)} />
        <span>
          Sign out every member now. Recommended when the password may be compromised; leave off for
          routine rotation.
        </span>
      </label>
      <Field label="Reason" hint="Saved to the audit log.">
        <TextInput value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Modal>
  );
}

function ReasonDialog({
  title,
  description,
  confirm,
  onClose,
  action,
  onDone,
}: {
  title: string;
  description: string;
  confirm: string;
  onClose: () => void;
  action: (reason?: string) => Promise<unknown>;
  onDone: () => void;
}) {
  const [reason, setReason] = useState('');
  const m = useAdminMutation(() => action(reason.trim() || undefined), {
    onSuccess: () => {
      onDone();
      onClose();
    },
  });
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={m.pending} onClick={() => void m.mutate()}>
            {confirm}
          </Button>
        </>
      }
    >
      <InlineError error={m.error} />
      <Field label="Reason" hint="Saved to the audit log.">
        <TextInput value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Modal>
  );
}

function OwnerRecoveryDialog({
  org,
  onClose,
  onDone,
}: {
  org: OrganizationSummary;
  onClose: () => void;
  onDone: (sessionsRevoked: number) => void;
}) {
  const [mode, setMode] = useState<'phone' | 'transfer'>(org.owner ? 'phone' : 'transfer');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [newOwnerMemberId, setNewOwnerMemberId] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [memberQuery, setMemberQuery] = useState('');
  const candidates = useInfiniteList<OrgMember, MembersPage>(
    (cursor, signal) =>
      b2bAdminApi.listMembers(org.id, { cursor, limit: 20, search: memberQuery }, signal),
    [org.id, memberQuery],
    { enabled: mode === 'transfer' },
  );
  const [reason, setReason] = useState('');
  const [verificationReference, setVerificationReference] = useState('');
  const m = useAdminMutation(
    () =>
      b2bAdminApi.recoverOwner(org.id, {
        ...(mode === 'phone' ? { ownerPhone: ownerPhone.trim() } : { newOwnerMemberId }),
        reason: reason.trim(),
        verificationReference: verificationReference.trim(),
      }),
    {
      onSuccess: (r) => {
        onDone(r.sessionsRevoked);
        onClose();
      },
    },
  );
  const valid =
    reason.trim().length >= 4 &&
    verificationReference.trim().length >= 3 &&
    (mode === 'phone' ? MOBILE.test(ownerPhone.replace(/\s/g, '')) : Boolean(newOwnerMemberId));
  return (
    <Modal
      open
      onClose={onClose}
      title="Owner recovery"
      description="Use only after verifying the business through an independent channel (registered coordinator, documents)."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" loading={m.pending} disabled={!valid} onClick={() => void m.mutate()}>
            {mode === 'phone' ? 'Replace owner mobile' : 'Transfer ownership'}
          </Button>
        </>
      }
    >
      <InlineError error={m.error} />
      <div className="flex gap-1 text-xs">
        {(
          [
            { id: 'phone', label: 'Owner changed mobile', disabled: !org.owner },
            { id: 'transfer', label: 'Transfer to another member', disabled: org.memberCount < 2 },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            disabled={opt.disabled}
            onClick={() => setMode(opt.id)}
            className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              mode === opt.id
                ? 'bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
      {mode === 'phone' ? (
        <Field
          label={`New mobile for ${org.owner?.fullName ?? 'the owner'}`}
          required
          hint={`Current: ${org.owner?.phoneMasked ?? '—'}. The owner is signed out and verifies the new number at next sign-in.`}
          error={fieldError(m.error, 'ownerPhone')}
        >
          <TextInput inputMode="tel" value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} />
        </Field>
      ) : (
        <Field
          label="New owner"
          required
          hint="They gain owner rights and access to every branch; the previous owner keeps a member seat."
          error={fieldError(m.error, 'newOwnerMemberId')}
        >
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
            <input
              type="search"
              value={memberSearch}
              onChange={(e) => {
                setMemberSearch(e.target.value);
                setMemberQuery(e.target.value.trim());
              }}
              placeholder="Search members by name, email or mobile"
              aria-label="Search members"
              className="w-full h-8 px-2.5 text-xs border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 focus:outline-none"
            />
            <div role="radiogroup" className="max-h-44 overflow-y-auto custom-scrollbar">
              {candidates.loading && <div className="p-2 text-[11px] text-slate-400">Loading members…</div>}
              {!candidates.loading && candidates.items.length === 0 && (
                <div className="p-2 text-[11px] text-slate-500">No other member matches.</div>
              )}
              {candidates.items.map((c) => (
                <label
                  key={c.id}
                  className={`flex items-center gap-2 px-2.5 py-1.5 text-xs cursor-pointer ${
                    newOwnerMemberId === c.id ? 'bg-blue-50 dark:bg-blue-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <input
                    type="radio"
                    name="new-owner"
                    checked={newOwnerMemberId === c.id}
                    onChange={() => setNewOwnerMemberId(c.id)}
                  />
                  <span className="font-medium text-slate-900 dark:text-white truncate">{c.fullName}</span>
                  <span className="ml-auto text-slate-400 tabular-nums">{c.phoneMasked}</span>
                </label>
              ))}
              {candidates.hasMore && candidates.items.length > 0 && (
                <LoadMore onVisible={candidates.loadMore} itemCount={candidates.items.length}><div className="p-2 text-[11px] text-slate-400">
                  Loading more…
                </div></LoadMore>
              )}
            </div>
          </div>
        </Field>
      )}
      <Field label="Reason" required>
        <TextArea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      <Field
        label="Verification reference"
        required
        hint="How the request was verified, e.g. ticket number or call log ID."
      >
        <TextInput value={verificationReference} onChange={(e) => setVerificationReference(e.target.value)} />
      </Field>
    </Modal>
  );
}

function BranchDialog({
  orgId,
  branch,
  onClose,
  onDone,
}: {
  orgId: string;
  branch: OrgBranch | null;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [name, setName] = useState(branch?.name ?? '');
  const [code, setCode] = useState(branch?.code ?? '');
  const [addressLine, setAddressLine] = useState(branch?.addressLine ?? '');
  const [city, setCity] = useState(branch?.city ?? '');
  const [state, setState] = useState(branch?.state ?? '');
  const [pinCode, setPinCode] = useState(branch?.pinCode ?? '');
  const [buildings, setBuildings] = useState((branch?.buildings ?? []).join(', '));

  const payload = () => ({
    name: name.trim(),
    code: code.trim() || undefined,
    addressLine: addressLine.trim(),
    city: city.trim(),
    state: state.trim(),
    pinCode: pinCode.trim(),
    buildings: buildings
      .split(',')
      .map((b) => b.trim())
      .filter(Boolean),
  });
  const save = useAdminMutation(
    () => (branch ? b2bAdminApi.updateBranch(orgId, branch.id, payload()) : b2bAdminApi.createBranch(orgId, payload())),
    {
      onSuccess: () => {
        onDone(branch ? 'Branch updated.' : 'Branch added and granted to the owner.');
        onClose();
      },
    },
  );
  const toggle = useAdminMutation(
    () => b2bAdminApi.updateBranch(orgId, branch!.id, { isActive: !branch!.isActive }),
    {
      onSuccess: () => {
        onDone(branch!.isActive ? 'Branch deactivated. Members lose access to it immediately.' : 'Branch reactivated.');
        onClose();
      },
    },
  );
  const valid =
    name.trim() && addressLine.trim() && city.trim() && state.trim() && /^\d{6}$/.test(pinCode.trim());
  const err = save.error ?? toggle.error;
  return (
    <Modal
      open
      onClose={onClose}
      wide
      title={branch ? `Edit ${branch.name}` : 'Add branch'}
      footer={
        <>
          {branch && (branch.status ?? 'APPROVED') === 'APPROVED' && (
            <Button
              variant={branch.isActive ? 'ghost' : 'secondary'}
              loading={toggle.pending}
              onClick={() => void toggle.mutate()}
              className="mr-auto"
            >
              {branch.isActive ? 'Deactivate branch' : 'Reactivate branch'}
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.pending} disabled={!valid} onClick={() => void save.mutate()}>
            {branch ? 'Save branch' : 'Add branch'}
          </Button>
        </>
      }
    >
      {err && !(err instanceof AdminApiError && err.field && ['name', 'code', 'pinCode'].includes(err.field)) && (
        <InlineError error={err} />
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <Field label="Branch name" required error={fieldError(err, 'name')}>
          <TextInput value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Code" hint="Optional; generated when empty." error={fieldError(err, 'code')}>
          <TextInput value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
        </Field>
        <Field label="Address" required className="sm:col-span-2">
          <TextInput value={addressLine} onChange={(e) => setAddressLine(e.target.value)} />
        </Field>
        <Field label="City" required>
          <TextInput value={city} onChange={(e) => setCity(e.target.value)} />
        </Field>
        <Field label="State" required>
          <TextInput value={state} onChange={(e) => setState(e.target.value)} />
        </Field>
        <Field label="PIN code" required error={fieldError(err, 'pinCode')}>
          <TextInput
            inputMode="numeric"
            maxLength={6}
            value={pinCode}
            onChange={(e) => setPinCode(e.target.value.replace(/\D/g, ''))}
          />
        </Field>
        <Field label="Buildings" hint="Comma separated.">
          <TextInput value={buildings} onChange={(e) => setBuildings(e.target.value)} />
        </Field>
      </div>
      {!branch && (
        <p className="text-[11px] text-slate-500">
          <Building2 className="w-3 h-3 inline mr-1" />
          Serviceability is checked against Mubryx coverage for the PIN.
        </p>
      )}
    </Modal>
  );
}

function DeleteOrganizationDialog({
  org,
  onClose,
  onDeleted,
}: {
  org: OrganizationSummary;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [confirmLoginId, setConfirmLoginId] = useState('');
  const [reason, setReason] = useState('');
  const m = useAdminMutation(
    () => b2bAdminApi.deleteOrganization(org.id, { confirmLoginId: confirmLoginId.trim(), reason: reason.trim() }),
    { onSuccess: () => onDeleted() },
  );
  const matches = confirmLoginId.trim().toLowerCase() === org.loginId.toLowerCase();
  const valid = matches && reason.trim().length >= 4;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Delete ${org.displayName} permanently`}
      description="This cannot be undone. Suspend the business instead if it may return."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="danger"
            loading={m.pending}
            disabled={!valid}
            icon={<Trash2 className="w-3.5 h-3.5" />}
            onClick={() => void m.mutate()}
          >
            Delete permanently
          </Button>
        </>
      }
    >
      <InlineError error={m.error && !fieldError(m.error, 'confirmLoginId') ? m.error : null} />
      <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1 list-disc pl-4">
        <li>
          {org.branches.length} branch{org.branches.length === 1 ? '' : 'es'} and {org.memberCount} member
          {org.memberCount === 1 ? '' : 's'} are deleted; everyone is signed out.
        </li>
        <li>
          {org.dedicatedTechnicians.length
            ? `${org.dedicatedTechnicians.length} dedicated technician assignment${org.dedicatedTechnicians.length === 1 ? ' ends' : 's end'}; the technicians keep their accounts.`
            : 'No technician is assigned.'}
        </li>
        <li>The login ID {org.loginId} becomes free. An audit record of the deletion is kept.</li>
      </ul>
      <Field
        label={`Type the login ID (${org.loginId}) to confirm`}
        required
        error={fieldError(m.error, 'confirmLoginId')}
      >
        <TextInput
          autoComplete="off"
          spellCheck={false}
          value={confirmLoginId}
          onChange={(e) => setConfirmLoginId(e.target.value)}
          className="font-mono"
        />
      </Field>
      <Field label="Reason" required hint="At least 4 characters. Saved to the audit log.">
        <TextInput value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Modal>
  );
}
