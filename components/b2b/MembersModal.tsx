'use client';

import { useRef, useState } from 'react';
import { Crown, Search, SearchX, X } from 'lucide-react';
import { b2bAdminApi, useInfiniteList, type MembersPage, type OrgMember } from '@/lib/b2b-admin';
import { Button, InlineError, LoadMore, Modal, OrgStatusBadge } from '@/components/b2b/ui';
import { Avatar } from '@/components/b2b/TechnicianAssignModal';

const BATCH = 25;

/** Full roster for support: owner pinned on top, everyone else loads as you scroll. */
export function MembersModal({
  orgId,
  orgName,
  total,
  onClose,
}: {
  orgId: string;
  orgName: string;
  total?: number;
  onClose: () => void;
}) {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [owner, setOwner] = useState<OrgMember | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const list = useInfiniteList<OrgMember, MembersPage>(
    (cursor, signal) =>
      b2bAdminApi.listMembers(orgId, { cursor, limit: BATCH, search: query }, signal),
    [orgId, query],
    { onFirstPage: (page) => setOwner(page.owner) },
  );

  const onSearch = (value: string) => {
    setInput(value);
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => setQuery(value.trim()), 250);
  };
  const clear = () => {
    if (debounce.current) clearTimeout(debounce.current);
    setInput('');
    setQuery('');
    searchRef.current?.focus();
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Members${total !== undefined ? ` (${total})` : ''}`}
      description={`${orgName}'s roster, managed by the owner in the business portal.`}
      bodyClassName="flex-1 min-h-0 flex flex-col"
    >
      <div className="p-3 border-b border-slate-100 dark:border-slate-800">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            ref={searchRef}
            autoFocus
            type="search"
            aria-label="Search members"
            value={input}
            onChange={(e) => onSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && input) {
                e.stopPropagation();
                clear();
              }
            }}
            placeholder="Search by name, email, designation or mobile"
            className="w-full h-9 pl-9 pr-9 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 [&::-webkit-search-cancel-button]:hidden"
          />
          {input && (
            <button
              type="button"
              onClick={clear}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-[320px] max-h-[62vh] overflow-y-auto custom-scrollbar">
        {owner && (
          <div className="sticky top-0 z-10 bg-blue-50/95 dark:bg-blue-500/10 backdrop-blur border-b border-blue-100 dark:border-blue-500/20">
            <MemberRow member={owner} pinned />
          </div>
        )}
        <div className="px-1 py-1">
          {list.error && (
            <div className="p-2 space-y-2">
              <InlineError error={list.error} />
              <Button onClick={list.reload}>Try again</Button>
            </div>
          )}
          {list.loading && <Skeletons count={6} />}
          {!list.loading && !list.error && list.items.length === 0 && (
            <div className="py-12 text-center px-6">
              {query ? (
                <>
                  <SearchX className="w-5 h-5 mx-auto text-slate-400 mb-2" />
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    No member matches “{query}”
                  </p>
                  <button type="button" onClick={clear} className="mt-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 cursor-pointer">
                    Clear search
                  </button>
                </>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Only the owner so far. Members the owner adds in the portal appear here.
                </p>
              )}
            </div>
          )}
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {list.items.map((m) => (
              <li key={m.id}>
                <MemberRow member={m} />
              </li>
            ))}
          </ul>
          {list.items.length > 0 && list.hasMore && !list.error && (
            <LoadMore onVisible={list.loadMore} itemCount={list.items.length}>
              <Skeletons count={2} />
            </LoadMore>
          )}
          {list.items.length > 0 && !list.hasMore && (
            <p className="py-3 text-center text-[11px] text-slate-400">
              {query ? 'No more matches.' : 'End of the roster.'}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}

export function MemberRow({ member: m, pinned }: { member: OrgMember; pinned?: boolean }) {
  const role = m.isOwner ? 'Owner' : m.roles.includes('ADMIN') ? 'Admin (view only)' : 'Member';
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <Avatar name={m.fullName} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">{m.fullName}</span>
          {pinned && <Crown className="w-3.5 h-3.5 flex-none text-amber-500" aria-label="Owner" />}
        </div>
        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
          {[m.designation, m.email].filter(Boolean).join(' · ')}
        </div>
      </div>
      <div className="hidden sm:block text-right text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
        <div>{m.phoneMasked}</div>
        <div>
          {m.branchIds.length} branch{m.branchIds.length === 1 ? '' : 'es'}
        </div>
      </div>
      <div className="flex-none flex flex-col items-end gap-1 w-28">
        <span
          className={`text-[11px] font-semibold ${
            m.isOwner ? 'text-blue-600 dark:text-blue-400' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {role}
        </span>
        <OrgStatusBadge status={m.inviteStatus} />
      </div>
    </div>
  );
}

function Skeletons({ count }: { count: number }) {
  return (
    <div aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-3 py-2.5">
          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 animate-pulse" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 w-1/3 rounded bg-slate-100 dark:bg-slate-800 animate-pulse" />
            <div className="h-2.5 w-1/2 rounded bg-slate-100 dark:bg-slate-800 animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}
