'use client';

import React, { useState } from 'react';
import { AlertCircle, Check, Copy, Eye, EyeOff, Loader2, X } from 'lucide-react';

/** Small, consistent building blocks for the Businesses screens. */

export function Panel({
  title,
  description,
  actions,
  children,
  className = '',
}: {
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs ${className}`}
    >
      {(title || actions) && (
        <header className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="min-w-0">
            {title && (
              <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                {title}
              </h2>
            )}
            {description && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{description}</p>
            )}
          </div>
          {actions && <div className="flex items-center gap-2 flex-shrink-0">{actions}</div>}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Field({
  label,
  hint,
  error,
  required,
  children,
  className = '',
}: {
  label: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
        {label}
        {required && <span className="text-rose-500 ml-0.5">*</span>}
      </span>
      {children}
      {error ? (
        <span className="block text-[11px] text-rose-600 dark:text-rose-400 mt-1">{error}</span>
      ) : hint ? (
        <span className="block text-[11px] text-slate-400 dark:text-slate-500 mt-1">{hint}</span>
      ) : null}
    </label>
  );
}

const inputBase =
  'w-full px-2.5 py-1.5 text-xs rounded-lg border bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 disabled:opacity-60 transition-colors';

export const TextInput = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }
>(function TextInput({ invalid, className = '', ...props }, ref) {
  return (
    <input
      ref={ref}
      {...props}
      className={`${inputBase} ${invalid ? 'border-rose-400 dark:border-rose-500/60' : 'border-slate-200 dark:border-slate-700'} ${className}`}
    />
  );
});

export function TextArea({
  invalid,
  className = '',
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return (
    <textarea
      {...props}
      className={`${inputBase} ${invalid ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'} ${className}`}
    />
  );
}

export function Select({
  className = '',
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...props} className={`${inputBase} border-slate-200 dark:border-slate-700 ${className}`}>
      {children}
    </select>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

const buttonStyles: Record<ButtonVariant, string> = {
  primary: 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600',
  secondary:
    'bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700',
  danger: 'bg-rose-600 hover:bg-rose-700 text-white border-rose-600',
  ghost:
    'bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 border-transparent',
};

export function Button({
  variant = 'secondary',
  loading,
  icon,
  children,
  className = '',
  disabled,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  loading?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 ${buttonStyles[variant]} ${className}`}
    >
      {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : icon}
      {children}
    </button>
  );
}

export function InlineError({ error }: { error?: Error | string | null }) {
  if (!error) return null;
  const message = typeof error === 'string' ? error : error.message;
  return (
    <div
      role="alert"
      className="flex items-start gap-2 p-2.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300"
    >
      <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function Notice({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'success' | 'warning';
  children: React.ReactNode;
}) {
  const styles = {
    info: 'border-blue-200 dark:border-blue-500/30 bg-blue-50 dark:bg-blue-500/10 text-blue-800 dark:text-blue-200',
    success:
      'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
    warning:
      'border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200',
  }[tone];
  return <div className={`p-2.5 rounded-lg border text-xs ${styles}`}>{children}</div>;
}

/** Displays a one-time secret (activation code) with copy, and says it won't be shown again. */
export function OneTimeSecret({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-lg border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 p-3 space-y-2">
      <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-200">{label}</div>
      <div className="flex items-center gap-2">
        <code className="flex-1 min-w-0 truncate font-mono text-xs px-2 py-1.5 rounded bg-white dark:bg-slate-950 border border-amber-200 dark:border-amber-500/30 text-slate-900 dark:text-slate-100">
          {value}
        </code>
        <Button
          icon={copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            } catch {
              /* clipboard unavailable: the code is still selectable */
            }
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <p className="text-[11px] text-amber-700 dark:text-amber-300">
        Shown once. Share it with the business owner over a verified channel; it is not stored in
        readable form and cannot be displayed again.
      </p>
    </div>
  );
}

/** Read-only value (generated credential) with a copy button. */
export function CopyValue({
  value,
  placeholder,
  secret,
  label,
}: {
  value: string;
  placeholder?: string;
  secret?: boolean;
  label: string;
}) {
  const [copied, setCopied] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const shown = secret && !revealed ? '•'.repeat(Math.min(value.length, 16)) : value;
  return (
    <div className="flex items-center gap-1.5">
      <code
        aria-label={label}
        className="flex-1 min-w-0 truncate font-mono text-xs px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 select-all"
      >
        {value ? shown : <span className="text-slate-400 font-sans">{placeholder}</span>}
      </code>
      {secret && value && (
        <Button
          aria-label={revealed ? `Hide ${label}` : `Show ${label}`}
          icon={revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          onClick={() => setRevealed((r) => !r)}
        />
      )}
      <Button
        aria-label={`Copy ${label}`}
        disabled={!value}
        icon={copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            /* clipboard unavailable: the value is still selectable */
          }
        }}
      />
    </div>
  );
}

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  wide,
  size,
  bodyClassName,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
  /** md (default) · lg = wide · xl for list workspaces. */
  size?: 'md' | 'lg' | 'xl';
  /** Replaces the default padded, scrolling body (for layouts that manage their own scroll). */
  bodyClassName?: string;
}) {
  const width = { md: 'max-w-md', lg: 'max-w-2xl', xl: 'max-w-5xl' }[size ?? (wide ? 'lg' : 'md')];
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div
        className={`w-full ${width} max-h-[90vh] flex flex-col bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl`}
      >
        <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
            {description && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className={bodyClassName ?? 'p-4 overflow-y-auto custom-scrollbar space-y-3'}>
          {children}
        </div>
        {footer && (
          <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-slate-100 dark:border-slate-800">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function OrgStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    ACTIVE: {
      label: 'Active',
      cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
    },
    PENDING_ACTIVATION: {
      label: 'Awaiting activation',
      cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
    },
    SUSPENDED: {
      label: 'Suspended',
      cls: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25',
    },
    OPEN: { label: 'Open', cls: 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/25' },
    RESOLVED: {
      label: 'Resolved',
      cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
    },
    DISMISSED: {
      label: 'Dismissed',
      cls: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/25',
    },
    IN_REVIEW: {
      label: 'Awaiting verification',
      cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
    },
    APPROVED: {
      label: 'Verified',
      cls: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
    },
    REJECTED: {
      label: 'Rejected',
      cls: 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25',
    },
    INACTIVE: {
      label: 'Inactive',
      cls: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/25',
    },
    INVITED: {
      label: 'Invited',
      cls: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25',
    },
  };
  const m = map[status] ?? {
    label: status,
    cls: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/25',
  };
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold ${m.cls}`}
    >
      {m.label}
    </span>
  );
}

export function formatDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
}

/** Strong random password meeting the backend policy (≥10 chars, mixed classes). */

/**
 * Placed after the last row of an infinite list: when it scrolls into view
 * (or is already visible) the next batch is requested. `itemCount` re-arms
 * the observer after every batch, so a sentinel that is still on screen
 * (short first page, fast scrolling) keeps loading instead of stalling.
 */
export function LoadMore({
  onVisible,
  itemCount,
  children,
}: {
  onVisible: () => void;
  itemCount: number;
  children?: React.ReactNode;
}) {
  const onVisibleRef = React.useRef(onVisible);
  React.useEffect(() => {
    onVisibleRef.current = onVisible;
  });
  const attach = React.useCallback((el: HTMLDivElement | null) => {
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onVisibleRef.current();
      },
      { rootMargin: '240px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  // A new key remounts the sentinel, giving a fresh observer whose first
  // callback reports the current visibility.
  return (
    <div key={itemCount} ref={attach}>
      {children}
    </div>
  );
}
