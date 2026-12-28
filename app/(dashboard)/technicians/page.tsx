"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Link from 'next/link';
import { 
  Users, 
  Search, 
  Filter, 
  Eye, 
  CheckCircle, 
  XCircle, 
  Clock, 
  Briefcase, 
  Phone, 
  Mail, 
  MapPin, 
  Calendar, 
  Award, 
  Ban, 
  UserCheck, 
  FileCheck, 
  AlertTriangle, 
  Loader2, 
  RefreshCw, 
  Wallet, 
  ShieldCheck, 
  ArrowUpRight,
  ExternalLink,
  Copy,
  Check,
  Wrench,
  Star,
  CreditCard,
  Building,
  ChevronRight,
  FileText,
  BadgeCheck,
  CheckCircle2,
  CalendarCheck,
  ArrowRight,
  Lock,
  UploadCloud
} from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { CaseDrawer } from '@/components/ui/CaseDrawer';
import { DestructiveModal } from '@/components/ui/DestructiveModal';
import { Button, InlineError, Modal, TextArea } from '@/components/b2b/ui';
import {
  b2bAdminApi,
  invalidateAttendance,
  useAdminMutation,
  type WorkforceMode,
} from '@/lib/b2b-admin';
import { queryClient } from '@/lib/query-client';

interface SkillItem {
  id: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  icon?: string;
}

interface DocumentItem {
  id: string;
  type: string;
  objectKey: string;
  mimeType: string;
  fileSize: number;
  signedUrl?: string | null;
  previewUrl?: string | null;
  documentNumber?: string;
  status?: string;
  createdAt: string;
  updatedAt?: string;
}

interface BankDetailsItem {
  id: string;
  bankName: string;
  branchName?: string | null;
  accountNumber: string;
  ifsc: string;
  accountHolder: string;
  upiId?: string | null;
  upiVerified?: boolean;
  isVerified?: boolean;
  passbookDocumentId?: string | null;
}

interface ExperienceItem {
  id: string;
  role: string;
  companyName: string;
  totalExperience?: string;
  startDate?: string;
  endDate?: string;
  responsibilities?: string;
}

interface JobBookingItem {
  id: string;
  bookingNumber: string;
  status: string;
  paymentStatus?: string;
  totalAmount: number;
  scheduledAt?: string | null;
  createdAt: string;
  customer?: {
    name: string | null;
    phone: string;
  };
}

interface JobDispatchItem {
  id: string;
  status: string;
  booking?: {
    id: string;
    bookingNumber: string;
    status: string;
    totalAmount: number;
    scheduledAt?: string | null;
  };
}

interface TechnicianMetrics {
  totalJobs: number;
  completedJobs: number;
  activeJobs: number;
  totalDispatches: number;
  rating: number;
  totalRatings: number;
  walletBalance: number;
}

interface Technician {
  id: string;
  fullName: string | null;
  contact?: string | null;
  phone?: string | null;
  email?: string | null;
  currentCity: string | null;
  currentState?: string | null;
  pinCode?: string | null;
  bio?: string | null;
  experienceYears?: number | null;
  onboardingStatus: string;
  workforceMode?: WorkforceMode;
  workforceModeChangedAt?: string | null;
  isOnline?: boolean;
  rating?: number | null;
  totalRatings?: number;
  createdAt: string;
  updatedAt?: string;
  submittedAt?: string;
  allowDocumentReupload?: boolean;
  reuploadRequestedAt?: string | null;
  reuploadReason?: string | null;
  dateOfBirth?: string;
  gender?: string;
  profilePhoto?: string;
  user?: {
    id: string;
    phone: string;
    name: string | null;
    email: string | null;
    isActive: boolean;
    role?: string;
  };
  skills?: SkillItem[];
  documents?: DocumentItem[];
  experiences?: ExperienceItem[];
  bankDetails?: BankDetailsItem | null;
  wallet?: { availableBalance: number; currency?: string };
  metrics?: TechnicianMetrics;
  bookings?: JobBookingItem[];
  dispatches?: JobDispatchItem[];
}

const getTechniciansCacheKey = (status: string, q: string) =>
  `technicians:list:${status}:${q.trim().toLowerCase()}`;

export default function TechniciansPage() {
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [modeFilter, setModeFilter] = useState<'ALL' | WorkforceMode>('ALL');
  const [search, setSearch] = useState('');

  const [technicians, setTechnicians] = useState<Technician[]>(() => {
    const cached = queryClient.getQueryData<any>(getTechniciansCacheKey('ALL', ''));
    if (Array.isArray(cached)) return cached;
    if (Array.isArray(cached?.items)) return cached.items;
    return [];
  });
  const [loading, setLoading] = useState(() => {
    const cached = queryClient.getQueryData<any>(getTechniciansCacheKey('ALL', ''));
    return !cached;
  });
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<{ total: number; approved: number; pending: number; suspended: number } | null>(() => {
    const cachedList = queryClient.getQueryData<any>(getTechniciansCacheKey('ALL', ''));
    if (cachedList?.metrics) return cachedList.metrics;
    return queryClient.getQueryData<any>('technicians:metrics') || null;
  });

  const [selectedTech, setSelectedTech] = useState<Technician | null>(null);
  const [techDetailLoading, setTechDetailLoading] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'overview' | 'documents' | 'jobs' | 'banking'>('overview');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  
  const [suspendTarget, setSuspendTarget] = useState<Technician | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const [modeTarget, setModeTarget] = useState<Technician | null>(null);
  const [modeReason, setModeReason] = useState('');
  const switchMode = useAdminMutation(
    (id: string, mode: WorkforceMode, why: string) =>
      b2bAdminApi.setWorkforceMode(id, mode, why),
  );
  const nextWorkforceMode: WorkforceMode | null = modeTarget
    ? (modeTarget.workforceMode ?? 'TASK_BASED') === 'JOB_BASED'
      ? 'TASK_BASED'
      : 'JOB_BASED'
    : null;

  const openModeModal = (tech: Technician) => {
    switchMode.reset();
    setModeReason('');
    setModeTarget(tech);
  };

  const confirmModeSwitch = async () => {
    if (!modeTarget || !nextWorkforceMode || modeReason.trim().length < 3) return;
    const res = await switchMode.mutate(
      modeTarget.id,
      nextWorkforceMode,
      modeReason.trim(),
    );
    if (res !== undefined) {
      const updatedId = modeTarget.id;
      const nowIso = new Date().toISOString();
      setTechnicians((prev) =>
        prev.map((t) =>
          t.id === updatedId
            ? { ...t, workforceMode: nextWorkforceMode, workforceModeChangedAt: nowIso }
            : t,
        ),
      );
      setSelectedTech((prev) =>
        prev && prev.id === updatedId
          ? { ...prev, workforceMode: nextWorkforceMode, workforceModeChangedAt: nowIso }
          : prev,
      );
      queryClient.invalidateQuery(`technician:detail:${updatedId}`);
      queryClient.invalidateQueriesByPrefix('technicians:list');
      invalidateAttendance(updatedId);
      setModeTarget(null);
      setModeReason('');
      fetchTechnicians(true, true);
    }
  };

  const selectedTechRef = useRef<Technician | null>(null);
  selectedTechRef.current = selectedTech;

  const copyToClipboard = (text: string, key: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const fetchTechnicians = useCallback(async (silent = false, forceRefresh = false, signal?: AbortSignal) => {
    const cacheKey = getTechniciansCacheKey(statusFilter, search);
    const hasCached = !!queryClient.getQueryData(cacheKey);
    if (!silent && !hasCached) setLoading(true);
    setRefreshing(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      params.set('limit', '50');
      if (forceRefresh) params.set('refresh', 'true');

      const data = await queryClient.fetchQuery<any>(
        cacheKey,
        async (sig) => {
          const res = await fetch(`/api/technicians?${params.toString()}`, { signal: sig });
          if (!res.ok) throw new Error(`Failed to load technicians (${res.status})`);
          const json = await res.json();
          const items = Array.isArray(json) ? json : json?.items || [];
          return { items, metrics: json?.metrics };
        },
        {
          staleTime: 20000,
          forceRefresh,
          signal,
        }
      );
      const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
      setTechnicians(items);
      if (data?.metrics) {
        setMetrics(data.metrics);
        queryClient.setCache('technicians:metrics', data.metrics);
      }

      const currentSelected = selectedTechRef.current;
      if (currentSelected) {
        const updated = items.find((t: Technician) => t.id === currentSelected.id);
        if (
          updated &&
          (updated.updatedAt !== currentSelected.updatedAt ||
            updated.onboardingStatus !== currentSelected.onboardingStatus ||
            updated.workforceMode !== currentSelected.workforceMode)
        ) {
          setSelectedTech(prev => prev ? { ...prev, ...updated } : updated);
        }
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      console.error('Failed to load technicians', e);
      setError(e?.message || 'Error connecting to workforce management API');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    const controller = new AbortController();
    fetchTechnicians(false, false, controller.signal);
    return () => {
      controller.abort();
    };
  }, [fetchTechnicians]);

  const openTechDrawer = async (tech: Technician) => {
    setSelectedTech(tech);
    setDrawerTab('overview');
    setTechDetailLoading(true);
    try {
      const full = await queryClient.fetchQuery<Technician>(
        `technician:detail:${tech.id}`,
        async (sig) => {
          const res = await fetch(`/api/technicians/${tech.id}`, { signal: sig });
          if (!res.ok) throw new Error(`Failed to fetch full technician profile (${res.status})`);
          return res.json();
        },
        { staleTime: 30000 }
      );
      setSelectedTech(full);
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      console.error('Failed to fetch full technician profile', e);
    } finally {
      setTechDetailLoading(false);
    }
  };

  const handleUpdateStatus = async (status: string, reason?: string) => {
    if (!selectedTech && !suspendTarget) return;
    const target = suspendTarget || selectedTech;
    if (!target) return;

    setActionLoading(true);
    try {
      const res = await fetch(`/api/technicians/${target.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, reviewNotes: reason || `Status set to ${status} via Admin Console` }),
      });
      if (res.ok) {
        setSuspendTarget(null);
        setSelectedTech(prev => prev ? { ...prev, onboardingStatus: status } : null);
        queryClient.invalidateQuery(`technician:detail:${target.id}`);
        queryClient.invalidateQueriesByPrefix('technicians:list');
        queryClient.invalidateQueriesByPrefix('documents:list');
        queryClient.invalidateQuery('technicians:metrics');
        queryClient.invalidateQuery('dashboard:operations-overview');
        fetchTechnicians(true, true);
      }
    } catch (e) {
      console.error('Status update failed', e);
    } finally {
      setActionLoading(false);
    }
  };

  const [bankVerifyLoading, setBankVerifyLoading] = useState(false);

  const handleVerifyBankDetails = async (isVerified: boolean) => {
    if (!selectedTech || !selectedTech.bankDetails || bankVerifyLoading) return;
    setBankVerifyLoading(true);
    try {
      const res = await fetch(`/api/technicians/${selectedTech.id}/bank-details/verify`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isVerified,
          ...(selectedTech.bankDetails.upiId ? { upiVerified: isVerified } : {}),
          reason: isVerified ? 'Admin verified bank account & passbook' : 'Admin marked bank account unverified',
        }),
      });
      if (res.ok) {
        setSelectedTech((prev) =>
          prev && prev.bankDetails
            ? {
                ...prev,
                bankDetails: {
                  ...prev.bankDetails,
                  isVerified,
                  ...(prev.bankDetails.upiId ? { upiVerified: isVerified } : {}),
                },
              }
            : prev,
        );
        queryClient.invalidateQuery(`technician:detail:${selectedTech.id}`);
        queryClient.invalidateQueriesByPrefix('technicians:list');
        fetchTechnicians(true, true);
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.message || 'Failed to update bank verification status');
      }
    } catch (e: any) {
      alert(e?.message || 'Failed to update bank verification status');
    } finally {
      setBankVerifyLoading(false);
    }
  };

  const [reuploadLoading, setReuploadLoading] = useState(false);

  const handleToggleReupload = async (enable: boolean) => {
    if (!selectedTech || reuploadLoading) return;
    setReuploadLoading(true);
    try {
      const res = await fetch(`/api/technicians/${selectedTech.id}/reupload`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          allowReupload: enable,
          reason: enable ? 'Admin enabled document re-upload' : 'Admin locked document re-upload',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setSelectedTech((prev) =>
          prev
            ? {
                ...prev,
                allowDocumentReupload: enable,
                reuploadRequestedAt: data.reuploadRequestedAt,
                reuploadReason: data.reuploadReason,
              }
            : null,
        );
        queryClient.invalidateQuery(`technician:detail:${selectedTech.id}`);
        queryClient.invalidateQueriesByPrefix('technicians:list');
        queryClient.invalidateQueriesByPrefix('documents:list');
        fetchTechnicians(true, true);
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.message || 'Failed to update document re-upload permission');
      }
    } catch (e: any) {
      console.error('Re-upload permission toggle failed', e);
      alert(e.message || 'Failed to update re-upload permission');
    } finally {
      setReuploadLoading(false);
    }
  };

  // Safely memoize array slice to prevent any object/type collision
  const techList = useMemo(() => {
    const base = Array.isArray(technicians) ? technicians : [];
    if (modeFilter === 'ALL') return base;
    return base.filter((t) => (t.workforceMode ?? 'TASK_BASED') === modeFilter);
  }, [technicians, modeFilter]);

  // Status breakdown metrics
  const countTotal = metrics?.total ?? techList.length;
  const countApproved = metrics?.approved ?? techList.filter((t) => t.onboardingStatus === 'APPROVED').length;
  const countPending = metrics?.pending ?? techList.filter((t) => ['SUBMITTED', 'UNDER_REVIEW'].includes(t.onboardingStatus)).length;
  const countSuspended = metrics?.suspended ?? techList.filter((t) => t.onboardingStatus === 'SUSPENDED').length;

  return (
    <div className="space-y-4 pb-12">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-emerald-600 dark:text-emerald-500" />
            Technician Workforce Roster
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Service partner onboarding, compliance verification, and field capacity management.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            onClick={() => fetchTechnicians(false, true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shadow-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-emerald-500 dark:text-emerald-400' : ''}`} />
            <span>Sync</span>
          </button>
          <Link
            href="/documents"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors shadow-xs"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Document Audits</span>
          </Link>
          <Link
            href="/verifications"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors shadow-xs"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Review Queue ({countPending})</span>
          </Link>
        </div>
      </div>

      {/* Error state if failed */}
      {error && (
        <div className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-xl flex items-center justify-between text-xs text-rose-700 dark:text-rose-400">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{error}</span>
          </div>
          <button
            onClick={() => fetchTechnicians(false, true)}
            className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-medium text-[11px] transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* 2. Workforce Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
            Total Workforce
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black text-slate-900 dark:text-white font-mono">
              {loading && techList.length === 0 ? '-' : countTotal}
            </span>
            <span className="text-[10px] text-slate-400 dark:text-slate-500">partners</span>
          </div>
        </div>

        <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
            Approved & Field Ready
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono">
              {loading && techList.length === 0 ? '-' : countApproved}
            </span>
            <span className="text-[10px] text-emerald-600/80 dark:text-emerald-500/80">ready</span>
          </div>
        </div>

        <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
            Pending KYC Audit
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black text-amber-500 dark:text-amber-400 font-mono">
              {loading && techList.length === 0 ? '-' : countPending}
            </span>
            <span className="text-[10px] text-amber-600/80 dark:text-amber-500/80">awaiting</span>
          </div>
        </div>

        <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
          <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider block">
            Suspended
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-black text-rose-600 dark:text-rose-400 font-mono">
              {loading && techList.length === 0 ? '-' : countSuspended}
            </span>
            <span className="text-[10px] text-rose-600/80 dark:text-rose-500/80">locked</span>
          </div>
        </div>
      </div>

      {/* 3. Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs shadow-xs">
        <div className="relative flex-1 w-full sm:w-auto">
          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search technicians by name, phone, city, or skill..."
            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <select
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value as 'ALL' | WorkforceMode)}
          className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-300 focus:outline-none focus:border-blue-500 cursor-pointer w-full sm:w-auto"
        >
          <option value="ALL">All Modes</option>
          <option value="TASK_BASED">Task-Based</option>
          <option value="JOB_BASED">Job-Based</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-300 focus:outline-none focus:border-blue-500 cursor-pointer w-full sm:w-auto"
        >
          <option value="ALL">All Statuses ({techList.length})</option>
          <option value="APPROVED">Approved Only</option>
          <option value="UNDER_REVIEW">Under Review</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="REJECTED">Rejected</option>
          <option value="SUSPENDED">Suspended</option>
        </select>
      </div>

      {/* 4. Workforce Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400 font-semibold uppercase text-[10px] tracking-wider">
                <th className="py-2.5 px-4">Technician</th>
                <th className="py-2.5 px-4">Contact</th>
                <th className="py-2.5 px-4">Location</th>
                <th className="py-2.5 px-4">Skills</th>
                <th className="py-2.5 px-4">Rating</th>
                <th className="py-2.5 px-4">Compliance Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 dark:text-slate-500">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600 dark:text-emerald-500" />
                    <span>Loading technician profiles...</span>
                  </td>
                </tr>
              ) : techList.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 dark:text-slate-500">
                    No technician records match current criteria.
                  </td>
                </tr>
              ) : (
                techList.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => openTechDrawer(t)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer group"
                  >
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 overflow-hidden flex items-center justify-center font-bold text-emerald-700 dark:text-emerald-300 text-xs flex-shrink-0 relative shadow-2xs">
                          {t.profilePhoto && !t.profilePhoto.startsWith('mock://') ? (
                            <img
                              src={t.profilePhoto}
                              alt={t.fullName || 'T'}
                              className="w-full h-full object-cover relative z-10"
                              onError={(e) => {
                                (e.currentTarget as HTMLElement).style.display = 'none';
                              }}
                            />
                          ) : null}
                          <span className="absolute inset-0 flex items-center justify-center z-0">{t.fullName?.charAt(0) || 'T'}</span>
                          <span className={`absolute bottom-0 right-0 w-2 h-2 rounded-full ring-1 ring-white dark:ring-slate-900 z-20 ${t.isOnline ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                        </div>
                        <div className="truncate">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-900 dark:text-white truncate">
                              {t.fullName || 'Technician'}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold flex-shrink-0 ${
                                (t.workforceMode ?? 'TASK_BASED') === 'JOB_BASED'
                                  ? 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25'
                                  : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/25'
                              }`}
                            >
                              {(t.workforceMode ?? 'TASK_BASED') === 'JOB_BASED' ? 'Job-based' : 'Task-based'}
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-500 dark:text-slate-500 font-mono block">
                            {t.experienceYears ? `${t.experienceYears} yrs exp` : 'Verified Partner'}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-4 font-mono text-slate-700 dark:text-slate-300">
                      {t.contact || t.phone || t.user?.phone || 'No Contact'}
                    </td>

                    <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400">
                      <span className="block font-medium text-slate-800 dark:text-slate-300 truncate">
                        {t.currentCity || 'Gujarat'}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-500 font-mono block">
                        {t.pinCode || 'No PIN'}
                      </span>
                    </td>

                    <td className="py-2.5 px-4 max-w-[200px] truncate">
                      {t.skills && t.skills.length > 0 ? (
                        <div className="flex items-center gap-1 truncate">
                          {t.skills.slice(0, 2).map((s) => (
                            <span
                              key={s.id}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 truncate"
                            >
                              {s.name}
                            </span>
                          ))}
                          {t.skills.length > 2 && (
                            <span className="text-[10px] text-slate-500 dark:text-slate-500">
                              +{t.skills.length - 2}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-600 text-[11px]">No skills listed</span>
                      )}
                    </td>

                    <td className="py-2.5 px-4 font-mono">
                      <span className="text-amber-500 dark:text-amber-400 font-bold flex items-center gap-1">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        {t.rating ? t.rating.toFixed(1) : '5.0'}
                      </span>
                    </td>

                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <StatusBadge status={t.onboardingStatus} size="sm" />
                    </td>

                    <td className="py-2.5 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => openTechDrawer(t)}
                        className="px-2.5 py-1 text-xs font-semibold rounded bg-slate-100 hover:bg-emerald-600 dark:bg-slate-800 dark:hover:bg-emerald-600 text-slate-700 hover:text-white dark:text-slate-200 dark:hover:text-white transition-colors cursor-pointer shadow-xs inline-flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" />
                        Profile
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Modern Slide-Over Profile Case Drawer (Width XL) */}
      <CaseDrawer
        isOpen={!!selectedTech}
        onClose={() => setSelectedTech(null)}
        width="xl"
        title={selectedTech?.fullName || 'Technician Dossier'}
        subtitle={`${selectedTech?.currentCity || 'Gujarat'} • Partner ID: ${selectedTech?.id.slice(-8)}`}
        badge={selectedTech && <StatusBadge status={selectedTech.onboardingStatus} size="sm" />}
        footer={
          selectedTech && (
            <div className="flex items-center justify-between w-full">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">Account Status:</span>
                <StatusBadge status={selectedTech.onboardingStatus} size="sm" />
              </div>
              <div className="flex items-center gap-2">
                {selectedTech.onboardingStatus !== 'APPROVED' && (
                  <button
                    onClick={() => handleUpdateStatus('APPROVED')}
                    disabled={actionLoading}
                    className="px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors cursor-pointer shadow-xs inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve Application
                  </button>
                )}
                {selectedTech.allowDocumentReupload ? (
                  <button
                    onClick={() => handleToggleReupload(false)}
                    disabled={reuploadLoading}
                    className="px-3 py-1.5 text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/60 hover:bg-amber-100 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                    title="Click to lock document re-uploads"
                  >
                    {reuploadLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5 text-amber-600" />}
                    <span>Lock Re-upload</span>
                  </button>
                ) : (
                  <button
                    onClick={() => handleToggleReupload(true)}
                    disabled={reuploadLoading}
                    className="px-3 py-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                    title="Click to allow technician to re-upload documents"
                  >
                    {reuploadLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5 text-indigo-600" />}
                    <span>Allow Re-upload</span>
                  </button>
                )}
                {selectedTech.onboardingStatus !== 'SUSPENDED' ? (
                  <button
                    onClick={() => setSuspendTarget(selectedTech)}
                    disabled={actionLoading}
                    className="px-3 py-1.5 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    Suspend Partner
                  </button>
                ) : (
                  <button
                    onClick={() => handleUpdateStatus('APPROVED')}
                    disabled={actionLoading}
                    className="px-3 py-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    Reactivate Partner
                  </button>
                )}
                <button
                  onClick={() => setSelectedTech(null)}
                  className="px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          )
        }
      >
        {techDetailLoading ? (
          <div className="py-24 text-center text-slate-400 dark:text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-emerald-600 dark:text-emerald-500" />
            <span className="text-sm font-medium">Loading partner portfolio & S3 credentials...</span>
          </div>
        ) : selectedTech && (
          <div className="space-y-5 pb-6">
            {/* Header Hero Profile Card */}
            <div className="p-4 bg-gradient-to-r from-slate-50 via-white to-slate-50 dark:from-slate-900 dark:via-slate-900/90 dark:to-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 overflow-hidden flex items-center justify-center font-black text-xl text-emerald-700 dark:text-emerald-300 flex-shrink-0 relative shadow-xs">
                  {selectedTech.profilePhoto && !selectedTech.profilePhoto.startsWith('mock://') ? (
                    <img
                      src={selectedTech.profilePhoto}
                      alt={selectedTech.fullName || ''}
                      className="w-full h-full object-cover relative z-10"
                      onError={(e) => {
                        (e.currentTarget as HTMLElement).style.display = 'none';
                      }}
                    />
                  ) : null}
                  <span className="absolute inset-0 flex items-center justify-center z-0">{selectedTech.fullName?.charAt(0) || 'T'}</span>
                  <span className={`absolute bottom-1 right-1 w-3 h-3 rounded-full ring-2 ring-white dark:ring-slate-900 z-20 ${selectedTech.isOnline ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      {selectedTech.fullName || 'Service Partner'}
                    </h2>
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-amber-500 dark:text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                      ★ {selectedTech.rating ? selectedTech.rating.toFixed(1) : '5.0'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                    <span>{selectedTech.contact || selectedTech.phone || selectedTech.user?.phone || 'No phone'}</span>
                    <span>•</span>
                    <span>{selectedTech.currentCity || 'Ahmedabad'}, {selectedTech.currentState || 'Gujarat'}</span>
                  </p>
                </div>
              </div>

              {/* Quick Communication triggers */}
              <div className="flex items-center gap-2 w-full md:w-auto">
                {(selectedTech.contact || selectedTech.phone || selectedTech.user?.phone) && (
                  <button
                    onClick={() => copyToClipboard(selectedTech.contact || selectedTech.phone || selectedTech.user!.phone, 'phone')}
                    className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer"
                  >
                    {copiedKey === 'phone' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'phone' ? 'Copied' : 'Copy Phone'}</span>
                  </button>
                )}
                {(selectedTech.email || selectedTech.user?.email) && (
                  <button
                    onClick={() => copyToClipboard(selectedTech.email || selectedTech.user!.email!, 'email')}
                    className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 transition-colors cursor-pointer"
                  >
                    {copiedKey === 'email' ? <Check className="w-3.5 h-3.5 text-blue-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'email' ? 'Copied' : 'Copy Email'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* 4 Sleek KPI Operational Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {/* Wallet Balance */}
              <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Wallet Balance</span>
                  <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="text-xl font-black text-slate-900 dark:text-white font-mono">
                    ₹{Number(selectedTech.wallet?.availableBalance ?? selectedTech.metrics?.walletBalance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                  Ready for payout
                </span>
              </div>

              {/* Completed Jobs */}
              <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Completed Jobs</span>
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                </div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="text-xl font-black text-slate-900 dark:text-white font-mono">
                    {selectedTech.metrics?.completedJobs ?? selectedTech.bookings?.filter(b => ['COMPLETED', 'SERVICE_COMPLETED'].includes(b.status)).length ?? 0}
                  </span>
                  <span className="text-[10px] text-slate-400">fulfilled</span>
                </div>
                <span className="text-[10px] text-slate-500 font-medium">
                  100% resolution
                </span>
              </div>

              {/* Active Jobs */}
              <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Active Jobs</span>
                  <Wrench className="w-3.5 h-3.5 text-amber-500" />
                </div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="text-xl font-black text-slate-900 dark:text-white font-mono">
                    {selectedTech.metrics?.activeJobs ?? 0}
                  </span>
                  <span className="text-[10px] text-slate-400">in-progress</span>
                </div>
                <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                  Assigned dispatches
                </span>
              </div>

              {/* Job Opportunities / Dispatches */}
              <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span className="text-[10px] font-bold uppercase tracking-wider">Dispatches</span>
                  <Briefcase className="w-3.5 h-3.5 text-indigo-500" />
                </div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="text-xl font-black text-slate-900 dark:text-white font-mono">
                    {selectedTech.metrics?.totalDispatches ?? selectedTech.dispatches?.length ?? 0}
                  </span>
                  <span className="text-[10px] text-slate-400">offers</span>
                </div>
                <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium">
                  Dispatch pool history
                </span>
              </div>
            </div>

            {/* Tab Navigation */}
            <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 text-xs">
              <button
                onClick={() => setDrawerTab('overview')}
                className={`pb-2.5 px-3 font-semibold transition-colors border-b-2 cursor-pointer ${
                  drawerTab === 'overview'
                    ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Profile & Onboarding
              </button>
              <button
                onClick={() => setDrawerTab('documents')}
                className={`pb-2.5 px-3 font-semibold transition-colors border-b-2 cursor-pointer flex items-center gap-1.5 ${
                  drawerTab === 'documents'
                    ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <span>KYC Documents</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-mono">
                  {selectedTech.documents?.length || 0}
                </span>
              </button>
              <button
                onClick={() => setDrawerTab('jobs')}
                className={`pb-2.5 px-3 font-semibold transition-colors border-b-2 cursor-pointer flex items-center gap-1.5 ${
                  drawerTab === 'jobs'
                    ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <span>Jobs & History</span>
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono">
                  {(selectedTech.bookings?.length || 0) + (selectedTech.dispatches?.length || 0)}
                </span>
              </button>
              <button
                onClick={() => setDrawerTab('banking')}
                className={`pb-2.5 px-3 font-semibold transition-colors border-b-2 cursor-pointer ${
                  drawerTab === 'banking'
                    ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Payout & Banking
              </button>
            </div>

            {/* Tab 1: Profile & Onboarding */}
            {drawerTab === 'overview' && (
              <div className="space-y-4">
                {/* Workforce Mode Control (Task-Based <-> Job-Based) */}
                <div
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    (selectedTech.workforceMode ?? 'TASK_BASED') === 'JOB_BASED'
                      ? 'bg-violet-50/70 dark:bg-violet-950/25 border-violet-200 dark:border-violet-800/60'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                        <Briefcase className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                        Workforce Mode
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          (selectedTech.workforceMode ?? 'TASK_BASED') === 'JOB_BASED'
                            ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30'
                            : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {(selectedTech.workforceMode ?? 'TASK_BASED') === 'JOB_BASED'
                          ? 'Job-Based (Dedicated B2B)'
                          : 'Task-Based (Retail)'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {(selectedTech.workforceMode ?? 'TASK_BASED') === 'JOB_BASED'
                        ? 'Assigned to dedicated B2B jobs and daily attendance tracking. Retail offers are paused.'
                        : 'Receives nearby retail offers. Switch to Job-Based to assign dedicated B2B jobs & attendance.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openModeModal(selectedTech)}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap flex-shrink-0 shadow-xs ${
                      (selectedTech.workforceMode ?? 'TASK_BASED') === 'JOB_BASED'
                        ? 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        : 'bg-violet-600 hover:bg-violet-500 text-white'
                    }`}
                  >
                    {(selectedTech.workforceMode ?? 'TASK_BASED') === 'JOB_BASED'
                      ? 'Switch to Task-Based'
                      : 'Switch to Job-Based'}
                  </button>
                </div>

                {/* Contact & Identity */}
                <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-blue-500" />
                      Contact & Account Dossier
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">ID: {selectedTech.id}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Primary Phone</span>
                      <span className="text-slate-900 dark:text-white font-mono font-semibold">
                        {selectedTech.user?.phone || selectedTech.contact || 'No phone'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Email Address</span>
                      <span className="text-slate-900 dark:text-white font-medium truncate block">
                        {selectedTech.user?.email || 'No email registered'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Account Role</span>
                      <span className="text-slate-900 dark:text-white font-mono font-bold">
                        {selectedTech.user?.role || 'TECHNICIAN'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Gender</span>
                      <span className="text-slate-900 dark:text-white font-medium capitalize">
                        {selectedTech.gender?.toLowerCase() || 'Male'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Date of Birth</span>
                      <span className="text-slate-900 dark:text-white font-mono">
                        {selectedTech.dateOfBirth || 'Not specified'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Onboarding Submitted</span>
                      <span className="text-slate-900 dark:text-white font-mono">
                        {selectedTech.submittedAt ? new Date(selectedTech.submittedAt).toLocaleDateString('en-IN') : 'Completed'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Service Zone & Location */}
                <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                    Service Territory & Operational Zone
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[11px]">Operating City</span>
                      <span className="text-slate-900 dark:text-white font-semibold">
                        {selectedTech.currentCity || 'Ahmedabad'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">State / Region</span>
                      <span className="text-slate-900 dark:text-white font-semibold">
                        {selectedTech.currentState || 'Gujarat'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[11px]">Postal PIN Code</span>
                      <span className="text-slate-900 dark:text-white font-mono font-bold">
                        {selectedTech.pinCode || '646454'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Professional Skills & Capabilities */}
                <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-indigo-500" />
                    Verified Technical Skills
                  </span>
                  {selectedTech.skills && selectedTech.skills.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {selectedTech.skills.map((skill) => (
                        <div
                          key={skill.id}
                          className="flex items-center gap-1.5 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs shadow-xs"
                        >
                          <BadgeCheck className="w-3.5 h-3.5 text-emerald-500" />
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{skill.name}</span>
                          {skill.description && (
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 max-w-xs truncate">
                              • {skill.description}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">No specific category skills catalogued.</p>
                  )}
                </div>

                {/* Work Experience */}
                <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-amber-500" />
                    Professional Background & Past Experience
                  </span>
                  {selectedTech.experiences && selectedTech.experiences.length > 0 ? (
                    <div className="space-y-2">
                      {selectedTech.experiences.map((exp) => (
                        <div
                          key={exp.id}
                          className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs shadow-xs flex items-center justify-between"
                        >
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white block">{exp.role}</span>
                            <span className="text-slate-500 dark:text-slate-400">{exp.companyName}</span>
                          </div>
                          <div className="text-right">
                            <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-mono font-bold border border-amber-500/20">
                              {exp.totalExperience || 'Experience Verified'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">Self-certified experience (Entry level partner).</p>
                  )}
                </div>
              </div>
            )}

            {/* Tab 2: KYC Documents (S3 Cloud Storage Integration) */}
            {drawerTab === 'documents' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Identity & Regulatory Documents in S3 Storage
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Government identification files authenticated with secure HMAC signatures.
                    </p>
                  </div>
                  <Link
                    href="/documents"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <span>Full Audit View</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>

                {/* Re-upload Permission Control Card */}
                <div className={`p-3.5 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                  selectedTech.allowDocumentReupload
                    ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700/50'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                }`}>
                  <div className="flex items-start gap-2.5">
                    <div className={`p-2 rounded-lg mt-0.5 ${
                      selectedTech.allowDocumentReupload ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                    }`}>
                      {selectedTech.allowDocumentReupload ? <UploadCloud className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          Document Re-upload: {selectedTech.allowDocumentReupload ? 'ENABLED (UNLOCKED)' : 'LOCKED (DISABLED)'}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                          selectedTech.allowDocumentReupload
                            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}>
                          {selectedTech.allowDocumentReupload ? 'Active' : 'Locked'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {selectedTech.allowDocumentReupload
                          ? 'Technician has permission to re-upload documents (Aadhaar, Driving License, PAN). Turn OFF when review is complete.'
                          : 'Technician cannot re-upload or modify existing compliance documents. Turn ON to permit them to update their files.'}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleToggleReupload(!selectedTech.allowDocumentReupload)}
                    disabled={reuploadLoading}
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1.5 flex-shrink-0 disabled:opacity-50 ${
                      selectedTech.allowDocumentReupload
                        ? 'bg-amber-600 hover:bg-amber-500 text-white shadow-xs'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                    }`}
                  >
                    {reuploadLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : selectedTech.allowDocumentReupload ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : (
                      <UploadCloud className="w-3.5 h-3.5" />
                    )}
                    <span>{selectedTech.allowDocumentReupload ? 'Lock Re-upload' : 'Allow Re-upload'}</span>
                  </button>
                </div>

                {!selectedTech.documents || selectedTech.documents.length === 0 ? (
                  <div className="p-8 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-center bg-slate-50/50 dark:bg-slate-950/50">
                    <FileText className="w-8 h-8 text-slate-400 mx-auto mb-2 opacity-50" />
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">No Documents Uploaded</p>
                    <p className="text-[11px] text-slate-400 mt-1">This partner has not uploaded compliance scans to Wasabi.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {selectedTech.documents.map((doc) => {
                      const targetUrl = `/api/documents/${doc.id}/view`;
                      const isImage = doc.mimeType?.startsWith('image/') || doc.objectKey?.match(/\.(jpg|jpeg|png|webp)$/i);

                      return (
                        <div
                          key={doc.id}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-xs space-y-3 flex flex-col justify-between"
                        >
                          <div>
                            {/* Card Header */}
                            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                              <span className="font-bold text-slate-900 dark:text-white text-xs flex items-center gap-1.5">
                                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                {doc.type.replace(/_/g, ' ')}
                              </span>
                              <span className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded ${
                                doc.status === 'VERIFIED'
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                  : doc.status === 'REJECTED'
                                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                  : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                              }`}>
                                {doc.status || 'PENDING'}
                              </span>
                            </div>

                            {/* Visual Image / PDF Scan Viewport */}
                            <div className="mt-3 aspect-video rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden flex items-center justify-center relative group">
                              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center z-0">
                                <FileText className="w-8 h-8 text-blue-500 mb-1" />
                                <span className="text-[11px] font-mono text-slate-700 dark:text-slate-300 font-bold block">
                                  {doc.type} Compliance Scan
                                </span>
                                <span className="text-[10px] text-slate-400">Click to view high-res file</span>
                              </div>
                              {isImage ? (
                                <img
                                  src={`/api/documents/${doc.id}/view`}
                                  alt={doc.type}
                                  className="w-full h-full object-cover transition-transform group-hover:scale-105 relative z-10"
                                  loading="lazy"
                                  onError={(e) => {
                                    if (doc.signedUrl && e.currentTarget.src !== doc.signedUrl) {
                                      e.currentTarget.src = doc.signedUrl;
                                    } else {
                                      (e.currentTarget as HTMLElement).style.display = 'none';
                                    }
                                  }}
                                />
                              ) : null}
                              
                              {/* Overlay Hover button */}
                              <a
                                href={targetUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white font-bold text-xs gap-1.5 cursor-pointer backdrop-blur-xs z-20"
                              >
                                <ExternalLink className="w-4 h-4" />
                                Open in New Tab
                              </a>
                            </div>

                            {/* Metadata */}
                            <div className="mt-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 space-y-1">
                              <div className="flex justify-between">
                                <span>Storage Key:</span>
                                <span className="text-slate-700 dark:text-slate-300 truncate max-w-[150px]" title={doc.objectKey}>
                                  {doc.objectKey.split('/').pop()}
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span>File Size:</span>
                                <span>{(doc.fileSize / 1024).toFixed(0)} KB</span>
                              </div>
                            </div>
                          </div>

                          {/* Action Link Button */}
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                            <a
                              href={targetUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="w-full py-1.5 px-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                              <span>View Full Scan in New Tab</span>
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Tab 3: Jobs & History */}
            {drawerTab === 'jobs' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                    Recent Assigned Orders & Job Executions
                  </h3>
                  <Link
                    href="/bookings"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    <span>View All Orders</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>

                {!selectedTech.bookings || selectedTech.bookings.length === 0 ? (
                  <div className="p-8 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl text-center bg-slate-50/50 dark:bg-slate-950/50">
                    <CalendarCheck className="w-8 h-8 text-slate-400 mx-auto mb-2 opacity-50" />
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">No Orders Assigned Yet</p>
                    <p className="text-[11px] text-slate-400 mt-1">Dispatches offered: {selectedTech.dispatches?.length || 0}</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedTech.bookings.map((booking) => (
                      <div
                        key={booking.id}
                        className="p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs flex items-center justify-between text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              {booking.bookingNumber}
                            </span>
                            <StatusBadge status={booking.status} size="sm" />
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Customer: {booking.customer?.name || 'Customer'} {booking.customer?.phone ? `(${booking.customer.phone})` : ''}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="font-mono font-bold text-slate-900 dark:text-white block text-sm">
                            ₹{Number(booking.totalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {new Date(booking.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 4: Payout & Banking */}
            {drawerTab === 'banking' && (
              <div className="space-y-4">
                <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-blue-500" />
                      Designated Payout Bank Account
                    </span>
                    {selectedTech.bankDetails && (
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${
                            selectedTech.bankDetails.isVerified
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                              : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                          }`}
                        >
                          {selectedTech.bankDetails.isVerified ? 'Verified' : 'Pending Verification'}
                        </span>
                        <button
                          type="button"
                          disabled={bankVerifyLoading}
                          onClick={() => handleVerifyBankDetails(!selectedTech.bankDetails!.isVerified)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                            selectedTech.bankDetails.isVerified
                              ? 'bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          }`}
                        >
                          {bankVerifyLoading
                            ? 'Saving...'
                            : selectedTech.bankDetails.isVerified
                            ? 'Mark Unverified'
                            : 'Verify Bank'}
                        </button>
                      </div>
                    )}
                  </div>

                  {selectedTech.bankDetails ? (
                    <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                      <div>
                        <span className="text-slate-400 block text-[11px]">Bank Name</span>
                        <span className="text-slate-900 dark:text-white font-bold text-sm">
                          {selectedTech.bankDetails.bankName}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Branch Name</span>
                        <span className="text-slate-900 dark:text-white font-semibold">
                          {selectedTech.bankDetails.branchName || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Account Holder</span>
                        <span className="text-slate-900 dark:text-white font-semibold">
                          {selectedTech.bankDetails.accountHolder}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Account Number</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-900 dark:text-white font-mono font-bold">
                            {selectedTech.bankDetails.accountNumber}
                          </span>
                          <button
                            onClick={() => copyToClipboard(selectedTech.bankDetails!.accountNumber, 'acc')}
                            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            title="Copy account number"
                          >
                            {copiedKey === 'acc' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">IFSC Code</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-900 dark:text-white font-mono font-bold">
                            {selectedTech.bankDetails.ifsc}
                          </span>
                          <button
                            onClick={() => copyToClipboard(selectedTech.bankDetails!.ifsc, 'ifsc')}
                            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            title="Copy IFSC code"
                          >
                            {copiedKey === 'ifsc' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                          </button>
                        </div>
                      </div>
                      {selectedTech.bankDetails.upiId && (
                        <div>
                          <span className="text-slate-400 block text-[11px]">UPI ID</span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-slate-900 dark:text-white font-mono font-semibold">
                              {selectedTech.bankDetails.upiId}
                            </span>
                            <span
                              className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${
                                selectedTech.bankDetails.upiVerified
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {selectedTech.bankDetails.upiVerified ? 'Verified' : 'Pending'}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="py-4 text-center">
                      <p className="text-xs text-slate-400">No bank account registered yet.</p>
                      <p className="text-[11px] text-slate-500 mt-1">Earnings will accumulate in partner wallet.</p>
                    </div>
                  )}
                </div>

                {/* Passbook / Cancelled Cheque Proof */}
                {(() => {
                  const passbookDoc = (selectedTech.documents || []).find(
                    (d) =>
                      d.id === selectedTech.bankDetails?.passbookDocumentId ||
                      d.type === 'PASSBOOK',
                  );
                  if (!passbookDoc) {
                    return (
                      <div className="p-4 bg-amber-50/60 dark:bg-amber-950/20 border border-dashed border-amber-300 dark:border-amber-800 rounded-xl text-center">
                        <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                          Passbook / Cancelled Cheque Not Uploaded
                        </p>
                        <p className="text-[11px] text-amber-700/80 dark:text-amber-400/80 mt-0.5">
                          Technician can upload passbook proof anytime from Profile → Payout Information.
                        </p>
                      </div>
                    );
                  }
                  const isImage =
                    passbookDoc.mimeType?.startsWith('image/') ||
                    Boolean(passbookDoc.objectKey?.match(/\.(jpg|jpeg|png|webp)$/i));
                  const docStatus = passbookDoc.status || 'PENDING';
                  return (
                    <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-violet-500" />
                          Passbook / Cancelled Cheque Proof
                        </span>
                        <span
                          className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded border ${
                            docStatus === 'VERIFIED'
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                              : docStatus === 'REJECTED'
                              ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                              : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                          }`}
                        >
                          {docStatus}
                        </span>
                      </div>
                      <div className="aspect-video rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden flex items-center justify-center relative">
                        {isImage ? (
                          <img
                            src={`/api/documents/${passbookDoc.id}/view`}
                            alt="Bank Passbook"
                            className="w-full h-full object-contain"
                            loading="lazy"
                            onError={(e) => {
                              if (passbookDoc.signedUrl && e.currentTarget.src !== passbookDoc.signedUrl) {
                                e.currentTarget.src = passbookDoc.signedUrl;
                              }
                            }}
                          />
                        ) : (
                          <div className="text-center p-4">
                            <FileText className="w-8 h-8 text-violet-500 mx-auto mb-1" />
                            <span className="text-xs font-mono text-slate-600 dark:text-slate-300">
                              {passbookDoc.documentNumber || 'Passbook PDF'}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500 font-mono">
                          {(passbookDoc.fileSize / 1024).toFixed(0)} KB · {passbookDoc.mimeType}
                        </span>
                        <a
                          href={`/api/documents/${passbookDoc.id}/view`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          <span>Open Full Scan</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  );
                })()}

                {/* Ledger & Wallet Summary Card */}
                <div className="p-4 bg-gradient-to-r from-emerald-500/10 to-teal-500/10 border border-emerald-500/20 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 block">
                      Disbursement Ledger Status
                    </span>
                    <span className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
                      Settlements run on weekly cycle every Monday.
                    </span>
                  </div>
                  <Link
                    href="/finance"
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg transition-colors shadow-xs inline-flex items-center gap-1"
                  >
                    <span>View Financials</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </CaseDrawer>

      {/* Workforce Mode Switch Modal */}
      {modeTarget && nextWorkforceMode && (
        <Modal
          open
          title={
            nextWorkforceMode === 'JOB_BASED'
              ? `Switch ${modeTarget.fullName || 'Technician'} to Job-Based`
              : `Switch ${modeTarget.fullName || 'Technician'} to Task-Based`
          }
          description={
            nextWorkforceMode === 'JOB_BASED'
              ? 'Pending retail offers (if offline) will be withdrawn. This technician can be assigned dedicated B2B organizations and appears in Daily Attendance.'
              : 'All dedicated B2B business assignments will be removed, open B2B jobs released back to each organization, pending leave requests cancelled, and all job-based dashboard features revoked immediately.'
          }
          onClose={() => !switchMode.pending && setModeTarget(null)}
          footer={
            <>
              <Button disabled={switchMode.pending} onClick={() => setModeTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                loading={switchMode.pending}
                disabled={modeReason.trim().length < 3}
                onClick={() => void confirmModeSwitch()}
              >
                {nextWorkforceMode === 'JOB_BASED'
                  ? 'Confirm Job-Based'
                  : 'Confirm Task-Based'}
              </Button>
            </>
          }
        >
          <TextArea
            rows={3}
            autoFocus
            maxLength={300}
            value={modeReason}
            onChange={(e) => setModeReason(e.target.value)}
            placeholder="Reason, e.g. Assigned as dedicated B2B technician from today"
            aria-label="Reason for workforce mode change"
          />
          <p className="text-[10.5px] text-slate-400">
            At least 3 characters. Recorded in the audit log.
          </p>
          <InlineError error={switchMode.error} />
        </Modal>
      )}

      {/* Suspend Confirmation Modal */}
      <DestructiveModal
        isOpen={!!suspendTarget}
        onClose={() => setSuspendTarget(null)}
        onConfirm={(reason) => handleUpdateStatus('SUSPENDED', reason)}
        title={`Suspend Technician ${suspendTarget?.fullName}`}
        description="Suspending will immediately lock this technician from accepting new orders and stop field matching."
        confirmKeyword="SUSPEND"
        confirmText="Suspend Technician"
        isLoading={actionLoading}
        consequences={[
          'Technician will be disconnected from the active job dispatch pool',
          'Future dispatches assigned to this technician will be released',
          'A security audit event will be recorded with your administrator ID',
        ]}
      />
    </div>
  );
}
