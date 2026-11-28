import assert from 'node:assert/strict';
import test from 'node:test';
import { describeAuthError, isDemoEmail, readEmailLink } from '../lib/email-login.ts';

test('recognises the seeded demo accounts, which cannot receive email', () => {
  assert.equal(isDemoEmail(' Aarav.Sharma@demo.teamforge.app '), true);
  assert.equal(isDemoEmail('someone@gmail.com'), false);
  assert.equal(isDemoEmail('demo.teamforge.app@gmail.com'), false);
});

test('reads the session Supabase puts in the fragment after the email link', () => {
  assert.deepEqual(
    readEmailLink('teamforge://login#access_token=abc&expires_in=3600&refresh_token=def&token_type=bearer&type=magiclink'),
    { kind: 'session', accessToken: 'abc', refreshToken: 'def' },
  );
  assert.deepEqual(
    readEmailLink('exp://192.168.1.5:8081/--/login#access_token=abc&refresh_token=def'),
    { kind: 'session', accessToken: 'abc', refreshToken: 'def' },
  );
});

test('reads a token hash link from a custom email template', () => {
  assert.deepEqual(readEmailLink('teamforge://login?token_hash=h1&type=email'), { kind: 'tokenHash', tokenHash: 'h1', type: 'email' });
  assert.equal(readEmailLink('teamforge://login?token_hash=h1&type=recovery'), null);
});

test('turns an expired link into a plain message', () => {
  const link = readEmailLink('teamforge://login#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
  assert.equal(link?.kind, 'error');
  assert.match(link.message, /expired or was already used/);
});

test('ignores links that are not sign-in links', () => {
  assert.equal(readEmailLink('teamforge://join?code=ABCD1234'), null);
  assert.equal(readEmailLink('teamforge://'), null);
  assert.equal(readEmailLink('exp://192.168.1.5:8081'), null);
});

test('explains the common Supabase email errors', () => {
  assert.match(describeAuthError({ message: 'For security purposes, you can only request this after 42 seconds.', code: 'over_email_send_rate_limit' }, 'send'), /Wait 42 seconds/);
  assert.match(describeAuthError({ message: 'email rate limit exceeded', code: 'over_email_send_rate_limit' }, 'send'), /Too many sign-in emails/);
  assert.match(describeAuthError({ message: 'Email address not authorized', code: 'email_address_not_authorized' }, 'send'), /SMTP/);
  assert.match(describeAuthError({ message: 'Token has expired or is invalid', code: 'otp_expired' }, 'verify'), /wrong or has expired/);
  assert.match(describeAuthError({ name: 'AuthRetryableFetchError', message: 'Network request failed', status: 0 }, 'send'), /Couldn't reach the server/);
  assert.equal(describeAuthError({ message: 'Something new' }, 'send'), 'Something new');
  assert.equal(describeAuthError(null, 'verify'), 'That code did not work. Try again.');
});
