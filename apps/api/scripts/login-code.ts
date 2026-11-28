// DEV ONLY: prints a 6-digit login code for the mobile app's email sign-in, without sending email.
// Supabase's default emails contain only a link, and editing them needs a custom SMTP server.
//   npx tsx --env-file=.env scripts/login-code.ts aarav.sharma@demo.teamforge.app
// Tap "Send login code" in the app FIRST, then run this: a new code replaces any earlier one.
// Uses the server's secret key, so it only works on a machine that has apps/api/.env.
import { admin } from '../src/lib/supabase.js';

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
  console.error('Usage: npx tsx --env-file=.env scripts/login-code.ts you@example.com');
  process.exit(1);
}

let { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
if (error && /not.*found|no user/i.test(error.message)) {
  // First sign-in for this email: create the account (already confirmed), then ask again
  const created = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (created.error) throw created.error;
  ({ data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email }));
}
if (error || !data?.properties?.email_otp) throw error ?? new Error('Supabase returned no code');

console.log(`\nLogin code for ${email}:  ${data.properties.email_otp}\n(valid for about an hour, one use)\n`);
