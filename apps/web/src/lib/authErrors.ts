/** Plain-language message for a Supabase auth error (same wording as the mobile app's lib/email-login.ts). */
export function describeAuthError(e: unknown, step: 'send' | 'verify' | 'password'): string {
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
      return 'That code is wrong or has expired. Use the code from the newest email, or resend it.';
    case 'invalid_credentials':
      return 'Wrong email or password.';
    case 'email_not_confirmed':
      return 'This email is not confirmed yet. Sign in with an email code instead.';
  }
  if (err.name === 'AuthRetryableFetchError' || err.status === 0 || /network|failed to fetch/i.test(message)) {
    return "Couldn't reach the server. Check your connection and try again.";
  }
  if (step === 'verify' && /expired|invalid/i.test(message)) {
    return 'That code is wrong or has expired. Use the code from the newest email, or resend it.';
  }
  return message || 'Something went wrong. Try again.';
}
