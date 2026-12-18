"use client";

import { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Loader2,
  ShieldCheck,
  Phone,
  ArrowRight,
  Lock,
  Sparkles,
  RefreshCw,
  ArrowLeft,
  Mail,
  Eye,
  EyeOff,
  X,
  CheckCircle2,
} from 'lucide-react';

const OTP_LENGTH = 6;
const DEFAULT_RESEND_SECONDS = 45;

interface DeliveryInfo {
  challengeToken?: string;
  phoneMasked?: string;
  emailMasked?: string | null;
  deliveryChannels?: {
    sms: boolean;
    email: boolean;
  };
  resendAvailableIn?: number;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawFrom = searchParams?.get('from') || '/';
  const returnTo =
    rawFrom.startsWith('/') && !rawFrom.startsWith('//') && !rawFrom.startsWith('/login')
      ? rawFrom
      : '/';
  const expiredReason = searchParams?.get('reason') === 'session_expired';

  const [phone, setPhone] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''));
  const [step, setStep] = useState<'PHONE' | 'OTP'>('PHONE');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState(
    expiredReason ? 'Your previous session expired or was revoked. Please sign in again.' : '',
  );
  const [successMessage, setSuccessMessage] = useState('');
  const [timer, setTimer] = useState(0);
  const [resendTotal, setResendTotal] = useState(DEFAULT_RESEND_SECONDS);
  const [hideDigits, setHideDigits] = useState(false);
  const [delivery, setDelivery] = useState<DeliveryInfo | null>(null);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digitsRef = useRef<string[]>(Array(OTP_LENGTH).fill(''));

  useEffect(() => {
    if (timer <= 0) return;
    const interval = setInterval(() => {
      setTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [timer]);

  useEffect(() => {
    if (step === 'OTP') {
      const id = setTimeout(() => {
        inputRefs.current[0]?.focus();
        inputRefs.current[0]?.select();
      }, 60);
      return () => clearTimeout(id);
    }
  }, [step]);

  const setDigits = (next: string[]) => {
    digitsRef.current = next;
    setOtpDigits(next);
  };

  const focusCell = (index: number) => {
    const safeIdx = Math.max(0, Math.min(OTP_LENGTH - 1, index));
    const el = inputRefs.current[safeIdx];
    if (el) {
      el.focus();
      el.select();
    }
  };

  const applyJoinedCode = (raw: string, startIndex = 0) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) return;
    const next = [...digitsRef.current];
    if (cleaned.length >= OTP_LENGTH) {
      for (let i = 0; i < OTP_LENGTH; i++) {
        next[i] = cleaned[i] || '';
      }
      setDigits(next);
      focusCell(OTP_LENGTH - 1);
      return;
    }
    let cursor = startIndex;
    for (const ch of cleaned) {
      if (cursor >= OTP_LENGTH) break;
      next[cursor] = ch;
      cursor += 1;
    }
    setDigits(next);
    if (cursor < OTP_LENGTH) {
      focusCell(cursor);
    } else {
      focusCell(OTP_LENGTH - 1);
    }
  };

  const handleCellChange = (index: number, value: string) => {
    if (error) setError('');
    const digitsOnly = value.replace(/\D/g, '');
    if (!digitsOnly) {
      const next = [...digitsRef.current];
      next[index] = '';
      setDigits(next);
      return;
    }
    if (digitsOnly.length > 1) {
      applyJoinedCode(digitsOnly, digitsOnly.length >= OTP_LENGTH ? 0 : index);
      return;
    }
    const next = [...digitsRef.current];
    next[index] = digitsOnly;
    setDigits(next);
    if (index < OTP_LENGTH - 1) {
      focusCell(index + 1);
    }
  };

  const handleCellKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    const current = digitsRef.current;
    if (e.key === 'Backspace') {
      e.preventDefault();
      const next = [...current];
      if (next[index]) {
        next[index] = '';
        setDigits(next);
      } else if (index > 0) {
        next[index - 1] = '';
        setDigits(next);
        focusCell(index - 1);
      }
      return;
    }
    if (e.key === 'Delete') {
      e.preventDefault();
      if (current[index]) {
        const next = [...current];
        next[index] = '';
        setDigits(next);
      }
      return;
    }
    if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      focusCell(index - 1);
      return;
    }
    if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      e.preventDefault();
      focusCell(index + 1);
      return;
    }
    if (e.key === 'Home') {
      e.preventDefault();
      focusCell(0);
      return;
    }
    if (e.key === 'End') {
      e.preventDefault();
      focusCell(OTP_LENGTH - 1);
    }
  };

  const handleCellPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!pasted) return;
    if (error) setError('');
    applyJoinedCode(pasted, 0);
  };

  const clearOtp = () => {
    setDigits(Array(OTP_LENGTH).fill(''));
    focusCell(0);
  };

  const handleRequestOtp = async (e?: React.FormEvent, isResend = false) => {
    if (e) e.preventDefault();
    const digits = phone.replace(/\D/g, '');
    const cleanPhone = digits.length > 10 ? digits.slice(-10) : digits;

    if (!cleanPhone || cleanPhone.length !== 10 || !/^[6-9]/.test(cleanPhone)) {
      setError('Please enter a valid 10-digit authorized admin mobile number.');
      return;
    }

    if (isResend) {
      setResending(true);
    } else {
      setLoading(true);
    }
    setError('');
    setSuccessMessage('');

    try {
      const res = await fetch('/api/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok && data.success) {
        const cooldown = Number(data.resendAvailableIn) || DEFAULT_RESEND_SECONDS;
        setDelivery({
          challengeToken: data.challengeToken,
          phoneMasked: data.phoneMasked || `+91******${cleanPhone.slice(-4)}`,
          emailMasked: data.emailMasked ?? null,
          deliveryChannels: data.deliveryChannels ?? {
            sms: true,
            email: Boolean(data.emailMasked),
          },
          resendAvailableIn: cooldown,
        });
        setDigits(Array(OTP_LENGTH).fill(''));
        setStep('OTP');
        setResendTotal(cooldown);
        setTimer(cooldown);

        const smsSent = data.deliveryChannels?.sms ?? true;
        const emailSent = Boolean(data.deliveryChannels?.email && data.emailMasked);
        if (smsSent && emailSent) {
          setSuccessMessage(
            `6-digit OTP sent via SMS (${data.phoneMasked}) and Email (${data.emailMasked}).`,
          );
        } else if (emailSent) {
          setSuccessMessage(`6-digit OTP sent to your email (${data.emailMasked}).`);
        } else {
          setSuccessMessage(
            `6-digit OTP sent to your mobile (${data.phoneMasked || cleanPhone}).`,
          );
        }
      } else {
        if (!isResend) setStep('PHONE');
        setError(
          data.message || 'Access Denied: You are not authorized to access the Admin Portal.',
        );
      }
    } catch (err: any) {
      setError(err?.message || 'Network error requesting administrator OTP.');
    } finally {
      setLoading(false);
      setResending(false);
    }
  };

  const otpValue = otpDigits.join('');

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = phone.replace(/\D/g, '');
    const cleanPhone = digits.length > 10 ? digits.slice(-10) : digits;
    const cleanOtp = otpValue.replace(/\D/g, '').trim();

    if (cleanOtp.length !== OTP_LENGTH) {
      setError('Please enter all 6 digits of your verification code.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          code: cleanOtp,
          challengeToken: delivery?.challengeToken,
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok && data.success) {
        if (data.accessToken) {
          localStorage.setItem('accessToken', data.accessToken);
        }
        if (data.user) {
          localStorage.setItem('user', JSON.stringify(data.user));
        }
        window.location.replace(returnTo);
      } else {
        setError(data.message || 'Verification failed. Please check the code and try again.');
      }
    } catch (err: any) {
      setError(err?.message || 'An error occurred during authentication.');
    } finally {
      setLoading(false);
    }
  };

  const progressPercent =
    resendTotal > 0 ? Math.min(100, Math.max(0, ((resendTotal - timer) / resendTotal) * 100)) : 100;

  return (
    <div className="w-full max-w-md relative z-10">
      {/* Brand Header */}
      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 text-white shadow-lg shadow-blue-500/30 mb-4">
          <Sparkles className="w-7 h-7" />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Mubryx <span className="text-blue-600 dark:text-blue-500">Admin</span>
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Secure Administrator Portal Access
        </p>
      </div>

      {/* Card */}
      <div className="bg-white/90 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl dark:shadow-2xl dark:shadow-black/50">
        {/* Compact 2-Step Indicator */}
        <div className="mb-6 flex items-center gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center ${step === 'PHONE'
                ? 'bg-blue-600 text-white'
                : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                }`}
            >
              {step === 'OTP' ? <CheckCircle2 className="w-3.5 h-3.5" /> : '01'}
            </span>
            <span
              className={`text-xs font-semibold ${step === 'PHONE'
                ? 'text-slate-900 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
                }`}
            >
              Admin Mobile
            </span>
          </div>
          <div
            className={`flex-1 h-0.5 rounded-full ${step === 'OTP' ? 'bg-blue-500' : 'bg-slate-200 dark:bg-slate-700'
              }`}
          />
          <div className="flex items-center gap-2">
            <span
              className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center ${step === 'OTP'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                }`}
            >
              02
            </span>
            <span
              className={`text-xs font-semibold ${step === 'OTP'
                ? 'text-slate-900 dark:text-white'
                : 'text-slate-400 dark:text-slate-500'
                }`}
            >
              Dual-Channel OTP
            </span>
          </div>
        </div>

        {error && (
          <div className="mb-5 bg-rose-50 dark:bg-rose-950/80 border border-rose-200 dark:border-rose-500/50 text-rose-800 dark:text-rose-200 px-4 py-3 rounded-2xl text-xs font-medium flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="mb-5 bg-emerald-50 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-500/50 text-emerald-800 dark:text-emerald-200 px-4 py-3 rounded-2xl text-xs font-medium flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>{successMessage}</span>
          </div>
        )}

        {step === 'PHONE' ? (
          <form className="space-y-6" onSubmit={(e) => handleRequestOtp(e, false)}>
            <div>
              <label
                htmlFor="phone"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2"
              >
                Admin Mobile Number
              </label>
              <div className="relative flex items-center">
                <div className="absolute left-3.5 text-slate-500 dark:text-slate-400 flex items-center gap-1.5 text-xs font-semibold select-none border-r border-slate-200 dark:border-slate-700 pr-2.5">
                  <Phone className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>+91</span>
                </div>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  required
                  autoFocus
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value.replace(/[^\d\s+-]/g, ''));
                    if (error) setError('');
                  }}
                  className="w-full bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-700/80 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 text-sm font-medium rounded-xl pl-20 pr-4 py-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-all caret-blue-500"
                  placeholder="Enter 10-digit authorized number"
                />
              </div>
              <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                Verification code will be dispatched simultaneously via SMS and your registered admin email.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full group relative flex justify-center items-center py-3.5 px-4 border border-transparent rounded-xl text-sm font-bold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 focus:ring-offset-slate-900 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-blue-600/25 transition-all cursor-pointer"
            >
              {loading ? (
                <Loader2 className="animate-spin h-5 w-5 text-white" />
              ) : (
                <span className="flex items-center gap-2">
                  Send SMS &amp; Email OTP <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </span>
              )}
            </button>
          </form>
        ) : (
          <form className="space-y-5" onSubmit={handleVerifyOtp}>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setStep('PHONE');
                  setError('');
                  setSuccessMessage('');
                  setDelivery(null);
                  setDigits(Array(OTP_LENGTH).fill(''));
                }}
                className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white flex items-center gap-1 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Change Number
              </button>
              <span className="text-xs text-slate-600 dark:text-slate-400 font-mono font-medium">
                {delivery?.phoneMasked || `+91 ${phone}`}
              </span>
            </div>

            {/* Active Delivery Channels Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                <Phone className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    SMS {delivery?.deliveryChannels?.sms ? 'Sent' : 'Unavailable'}
                  </div>
                  <div className="text-xs font-mono font-medium text-slate-700 dark:text-slate-200 truncate">
                    {delivery?.phoneMasked || `+91 ${phone}`}
                  </div>
                </div>
              </div>
              {delivery?.emailMasked && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                  <Mail className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Email {delivery?.deliveryChannels?.email ? 'Sent' : 'Pending SMTP'}
                    </div>
                    <div className="text-xs font-mono font-medium text-slate-700 dark:text-slate-200 truncate">
                      {delivery.emailMasked}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 6-Cell Framed OTP Panel */}
            <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  6-Digit Verification Code
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHideDigits((v) => !v)}
                    aria-label={hideDigits ? 'Show OTP digits' : 'Hide OTP digits'}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    {hideDigits ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  {otpValue.length > 0 && (
                    <button
                      type="button"
                      onClick={clearOtp}
                      className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" /> Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-center gap-2">
                {otpDigits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => {
                      inputRefs.current[index] = el;
                    }}
                    type={hideDigits ? 'password' : 'text'}
                    inputMode="numeric"
                    autoComplete={index === 0 ? 'one-time-code' : 'off'}
                    aria-label={`OTP digit ${index + 1}`}
                    maxLength={OTP_LENGTH}
                    value={digit}
                    onChange={(e) => handleCellChange(index, e.target.value)}
                    onKeyDown={(e) => handleCellKeyDown(index, e)}
                    onPaste={handleCellPaste}
                    className={`w-11 h-12 sm:w-12 sm:h-13 rounded-xl border text-center text-lg font-mono font-bold transition-all focus:outline-none focus:ring-2 focus:ring-blue-500 ${digit
                      ? 'border-blue-500/70 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 text-slate-900 dark:text-white'
                      }`}
                  />
                ))}
              </div>

              {/* Resend Countdown Bar */}
              <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">
                    {timer > 0 ? `Resend available in ${timer}s` : "Didn't receive the verification code?"}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRequestOtp(undefined, true)}
                    disabled={timer > 0 || resending || loading}
                    className="text-blue-600 dark:text-blue-400 hover:text-blue-500 disabled:text-slate-400 disabled:cursor-not-allowed font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${resending ? 'animate-spin' : ''}`} />
                    {resending ? 'Sending...' : timer > 0 ? `${timer}s` : 'Resend OTP'}
                  </button>
                </div>
                {timer > 0 && (
                  <div className="mt-2 h-1 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 transition-all duration-1000 ease-linear"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || otpValue.length !== OTP_LENGTH}
              className="w-full group relative flex justify-center items-center py-3.5 px-4 border border-transparent rounded-xl text-sm font-bold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 focus:ring-offset-slate-900 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-blue-600/25 transition-all cursor-pointer"
            >
              {loading ? (
                <Loader2 className="animate-spin h-5 w-5 text-white" />
              ) : (
                <span className="flex items-center gap-2">
                  Verify &amp; Authenticate <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </span>
              )}
            </button>
          </form>
        )}
      </div>

      {/* Footer info */}
      <p className="mt-8 text-center text-xs text-slate-400 dark:text-slate-500">
        &copy; {new Date().getFullYear()} Mubryx Home Services Platform. Confidential &amp; Restricted.
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen relative overflow-hidden bg-slate-50 dark:bg-slate-950 flex flex-col justify-center items-center p-4 sm:p-6 lg:p-8 transition-colors">
      {/* Background Ambient Glow Lights */}
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-blue-600/10 dark:bg-blue-600/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-indigo-600/10 dark:bg-indigo-600/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-sky-500/5 rounded-full blur-3xl pointer-events-none" />

      <Suspense
        fallback={
          <div className="flex items-center justify-center p-8">
            <Loader2 className="animate-spin h-8 w-8 text-blue-500" />
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </div>
  );
}
