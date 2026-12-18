'use client';

let redirecting = false;

/**
 * Sends the browser to `/login` at most once even if multiple parallel dashboard
 * requests fail with 401 simultaneously.
 */
export function redirectToAdminLoginOnce(reason = 'session_expired'): void {
  if (typeof window === 'undefined' || redirecting) return;
  if (window.location.pathname === '/login') return;

  redirecting = true;
  try {
    window.localStorage.removeItem('accessToken');
    window.localStorage.removeItem('user');
  } catch {
    // Ignore storage access errors
  }

  const loginUrl = new URL('/login', window.location.origin);
  if (window.location.pathname && window.location.pathname !== '/') {
    loginUrl.searchParams.set('from', window.location.pathname);
  }
  loginUrl.searchParams.set('reason', reason);
  window.location.replace(loginUrl.href);
}
