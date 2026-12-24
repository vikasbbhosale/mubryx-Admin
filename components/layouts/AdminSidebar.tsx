"use client";

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import { 
  LayoutDashboard, 
  Activity, 
  CalendarCheck, 
  Users, 
  UserCheck, 
  FileCheck, 
  Layers, 
  Wallet, 
  LifeBuoy, 
  FileText, 
  Settings, 
  LogOut, 
  ChevronLeft, 
  ChevronRight,
  ShieldCheck,
  Wrench,
  Clock,
  AlertTriangle,
  PlusCircle,
  History,
  MapPin,
  Building2,
  ClipboardList,
  ReceiptText,
  HardHat,
  CalendarCheck2,
  GitBranchPlus,
  KeyRound,
  Tag,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useB2bNavCounts } from '@/lib/b2b-nav-counts';

interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
  badgeColor?: string;
  /** Items waiting for action; shown when above zero. */
  count?: number;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const SIDEBAR_KEY = 'mubryx_sidebar_collapsed';
const SIDEBAR_EVENT = 'mubryx-sidebar-change';

function subscribeSidebar(cb: () => void) {
  window.addEventListener('storage', cb);
  window.addEventListener(SIDEBAR_EVENT, cb);
  return () => {
    window.removeEventListener('storage', cb);
    window.removeEventListener(SIDEBAR_EVENT, cb);
  };
}

function getSidebarSnapshot(): boolean {
  return localStorage.getItem(SIDEBAR_KEY) === 'true';
}

function getSidebarServerSnapshot(): boolean {
  return false;
}

export default function AdminSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const collapsed = useSyncExternalStore(
    subscribeSidebar,
    getSidebarSnapshot,
    getSidebarServerSnapshot,
  );
  const [showSignoutConfirm, setShowSignoutConfirm] = useState(false);
  const b2bCounts = useB2bNavCounts();

  const toggleCollapsed = () => {
    const next = !collapsed;
    localStorage.setItem(SIDEBAR_KEY, String(next));
    window.dispatchEvent(new Event(SIDEBAR_EVENT));
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (e) {
      console.error('Logout error', e);
    }
    localStorage.removeItem('accessToken');
    localStorage.removeItem('user');
    router.push('/login');
  };

  const navSections: NavSection[] = [
    {
      title: 'D2C Operations',
      items: [
        { name: 'D2C Jobs', href: '/d2c-jobs', icon: Wrench, badge: 'D2C', badgeColor: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30' },
        { name: 'Create Job', href: '/d2c-jobs?tab=create', icon: PlusCircle },
        { name: 'Assignment Board', href: '/d2c-jobs?tab=assignments', icon: UserCheck },
        { name: 'Approval Queue', href: '/d2c-jobs?tab=approvals', icon: Clock },
        { name: 'Cancellation Tracker', href: '/d2c-jobs?tab=cancellations', icon: AlertTriangle },
        { name: 'Completed & Docs', href: '/d2c-jobs?tab=documents', icon: FileCheck },
        { name: 'D2C Audit Trail', href: '/d2c-jobs?tab=audit', icon: History },
      ],
    },
    {
      title: 'Operations',
      items: [
        { name: 'Dashboard', href: '/', icon: LayoutDashboard },
        { name: 'Live Operations', href: '/live-ops', icon: Activity, badge: 'LIVE', badgeColor: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30' },
        { name: 'Orders & Dispatches', href: '/bookings', icon: CalendarCheck },
      ],
    },
    {
      title: 'Mubryx Business',
      items: [
        { name: 'Businesses', href: '/businesses', icon: Building2, badge: 'B2B', badgeColor: 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30' },
        { name: 'Service Requests', href: '/service-requests', icon: ClipboardList, count: b2bCounts.requests },
        { name: 'Business Billing', href: '/b2b-billing', icon: ReceiptText },
        { name: 'Business Technicians', href: '/b2b-technicians', icon: HardHat },
        { name: 'Attendance', href: '/attendance', icon: CalendarCheck2 },
        { name: 'Branch Requests', href: '/branch-requests', icon: GitBranchPlus, count: b2bCounts.branches },
        { name: 'Recovery Requests', href: '/recovery-requests', icon: KeyRound, count: b2bCounts.recovery },
      ],
    },
    {
      title: 'Workforce & KYC',
      items: [
        { name: 'D2C Verifications', href: '/d2c-verifications', icon: ShieldCheck, badge: 'D2C', badgeColor: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30' },
        { name: 'Technicians', href: '/technicians', icon: Users },
        { name: 'KYC Verifications', href: '/verifications', icon: UserCheck },
        { name: 'Document Audits', href: '/documents', icon: FileCheck },
      ],
    },
    {
      title: 'Finance & Catalog',
      items: [
        { name: 'Ledger & Wallets', href: '/finance', icon: Wallet },
        { name: 'Offers & Coupons', href: '/offers', icon: Tag },
        { name: 'Services Catalog', href: '/services', icon: Layers },
        { name: 'Service Coverage', href: '/coverage', icon: MapPin },
      ],
    },
    {
      title: 'Customer Experience',
      items: [
        { name: 'Support & Disputes', href: '/support', icon: LifeBuoy },
      ],
    },
    {
      title: 'Security & Governance',
      items: [
        { name: 'Audit Logs', href: '/audit-logs', icon: FileText },
        { name: 'System Settings', href: '/settings', icon: Settings },
      ],
    },
  ];

  return (
    <aside
      className={`flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 h-full flex-shrink-0 select-none z-30 transition-all duration-200 ${
        collapsed ? 'w-16' : 'w-60'
      }`}
    >
      {/* Brand Header */}
      <div className="flex items-center justify-between h-14 px-3.5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center font-black text-xs flex-shrink-0 shadow-xs">
            M
          </div>
          {!collapsed && (
            <div className="truncate">
              <span className="text-xs font-bold tracking-tight text-slate-900 dark:text-white block leading-tight">
                Mubryx Ops
              </span>
              <span className="text-[9px] text-slate-400 dark:text-slate-500 font-mono block leading-none font-semibold uppercase tracking-wider">
                Admin Console
              </span>
            </div>
          )}
        </div>

        {/* Collapse Toggle Button */}
        <button
          onClick={toggleCollapsed}
          className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      {/* Navigation Sections */}
      <div className="flex flex-col flex-1 overflow-y-auto px-2.5 py-4 space-y-5 custom-scrollbar">
        {navSections.map((section) => (
          <div key={section.title} className="space-y-1">
            {!collapsed && (
              <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest px-2.5 mb-1.5">
                {section.title}
              </div>
            )}
            {section.items.map((item) => {
              const isActive =
                pathname === item.href ||
                (item.href !== '/' && pathname?.startsWith(`${item.href}`));

              return (
                <Link
                  key={item.name}
                  href={item.href}
                  title={collapsed ? item.name : undefined}
                  className={`group flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-blue-50 dark:bg-blue-600/15 text-blue-600 dark:text-blue-400 font-semibold border border-blue-200 dark:border-blue-500/20 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <item.icon
                      className={`h-4 w-4 flex-shrink-0 ${
                        isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300'
                      }`}
                    />
                    {!collapsed && <span className="truncate tracking-wide">{item.name}</span>}
                  </div>

                  {!collapsed && !item.badge && item.count ? (
                    <span
                      className="min-w-5 text-center text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      title={`${item.count} waiting`}
                    >
                      {item.count > 99 ? '99+' : item.count}
                    </span>
                  ) : null}
                  {!collapsed && item.badge && (
                    <span
                      className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border uppercase ${
                        item.badgeColor || 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </div>

      {/* Footer / Operator Session */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-xs">
        {showSignoutConfirm ? (
          <div className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-rose-300 dark:border-rose-500/30 text-slate-700 dark:text-slate-300 space-y-2 shadow-sm">
            <p className="text-[11px] font-semibold text-slate-900 dark:text-white leading-snug text-center">
              End session?
            </p>
            <div className="flex gap-1.5">
              <button
                onClick={handleLogout}
                className="flex-1 py-1 text-[11px] font-bold bg-rose-600 hover:bg-rose-500 text-white rounded transition-colors cursor-pointer"
              >
                Sign Out
              </button>
              <button
                onClick={() => setShowSignoutConfirm(false)}
                className="py-1 px-2.5 text-[11px] font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setShowSignoutConfirm(true)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer group"
            title="Sign Out"
          >
            <span className="flex items-center gap-2 text-xs font-medium tracking-wide truncate">
              <LogOut className="h-4 w-4 flex-shrink-0 group-hover:-translate-x-0.5 transition-transform" />
              {!collapsed && <span className="truncate">Sign Out</span>}
            </span>
            {!collapsed && (
              <span className="text-[9px] font-mono text-slate-400 dark:text-slate-600 group-hover:text-rose-500 uppercase">
                ESC
              </span>
            )}
          </button>
        )}
      </div>
    </aside>
  );
}
