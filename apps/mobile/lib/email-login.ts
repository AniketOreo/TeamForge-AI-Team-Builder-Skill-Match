/**
 * Helpers for email sign-in. Kept free of React Native imports so tests can run them in Node.
 *
 * Supabase's default sign-in email contains only a link, not a typed code. Tapping it opens
 * <project>.supabase.co/auth/v1/verify, which signs the user in and redirects to the app:
 *   teamforge://login#access_token=…&refresh_token=…&type=magiclink
 *   teamforge://login#error=access_denied&error_code=otp_expired&error_description=…
 * A custom email template may instead link to the app with ?token_hash=…&type=email.
 */

export type EmailLinkType = 'email' | 'magiclink' | 'signup';

export type EmailLink =
  | { kind: 'session'; accessToken: string; refreshToken: string }
  | { kind: 'tokenHash'; tokenHash: string; type: EmailLinkType }
  | { kind: 'error'; message: string };

const LINK_TYPES: readonly string[] = ['email', 'magiclink', 'signup'];

/** Seeded demo accounts (apps/api/scripts/seed.ts) use this domain, which can't receive email */
export const isDemoEmail = (email: string) => /@demo\.teamforge\.app$/i.test(email.trim());

/** Query and fragment parameters together; fragment values win. */
function linkParams(url: string): URLSearchParams {
  const hashAt = url.indexOf('#');
  const queryAt = url.indexOf('?');
  const hasQuery = queryAt >= 0 && (hashAt < 0 || queryAt < hashAt);
  const params = new URLSearchParams(hasQuery ? url.slice(queryAt + 1, hashAt < 0 ? undefined : hashAt) : '');
  if (hashAt >= 0) new URLSearchParams(url.slice(hashAt + 1)).forEach((v, k) => params.set(k, v));
  return params;
}

/** Returns null when the URL is not a sign-in link (a join link, a plain app open, …). */
export function readEmailLink(url: string): EmailLink | null {
  const p = linkParams(url);
  const accessToken = p.get('access_token');
  const refreshToken = p.get('refresh_token');
  if (accessToken && refreshToken) return { kind: 'session', accessToken, refreshToken };

  const tokenHash = p.get('token_hash');
  const type = p.get('type') ?? 'email';
  if (tokenHash && LINK_TYPES.includes(type)) return { kind: 'tokenHash', tokenHash, type: type as EmailLinkType };

  if (p.get('error') || p.get('error_code')) {
    return {
      kind: 'error',
      message: p.get('error_code') === 'otp_expired'
        ? 'That sign-in link has expired or was already used. Ask for a new code.'
        : p.get('error_description') || 'That sign-in link did not work. Ask for a new code.',
    };
  }
  return null;
}

/** Plain-language message for a Supabase auth error, for the step the user was on. */
export function describeAuthError(e: unknown, step: 'send' | 'verify'): string {
  const err = (e ?? {}) as { code?: string; message?: string; name?: string; status?: number };
  const message = err.message ?? '';
  const wait = message.match(/after (\d+) seconds?/i);
  if (wait) return `Wait ${wait[1]} seconds before asking for another code.`;
  switch (err.code) {
    case 'over_email_send_rate_limit':
      return 'Too many sign-in emails were sent recently. Wait a few minutes, then try again.';
    case 'over_request_rate_limit':
      return 'Too many attempts. Wait a minute, then try again.';
    case 'email_address_not_authorized':
      return "Sign-in emails can't be sent to this address yet. The project needs its own email (SMTP) set up in Supabase.";
    case 'email_address_invalid':
      return 'Enter a valid email address.';
    case 'otp_disabled':
    case 'signup_disabled':
      return 'Email sign-in is turned off for this project.';
    case 'otp_expired':
      return 'That code is wrong or has expired. Use the code from the newest email, or tap Resend code.';
  }
  if (err.name === 'AuthRetryableFetchError' || err.status === 0 || /network|failed to fetch/i.test(message)) {
    return "Couldn't reach the server. Check your connection and try again.";
  }
  if (step === 'verify' && /expired|invalid/i.test(message)) {
    return 'That code is wrong or has expired. Use the code from the newest email, or tap Resend code.';
  }
  return message || (step === 'send' ? 'Could not send the code. Try again.' : 'That code did not work. Try again.');
}
