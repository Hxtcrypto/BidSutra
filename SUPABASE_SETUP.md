# BidSutra Supabase setup

The app remains a static GitHub Pages site. Supabase provides hosted email/password authentication and per-user data storage; no Vercel or Node server is required.

## 1. Create/configure Supabase
1. Create a Supabase project.
2. Open SQL Editor and run `supabase/migrations/0001_workspace_data.sql`.
3. In Authentication → URL Configuration, set Site URL to `https://bidsutra.bd/` and add `https://bidsutra.bd/**` to Redirect URLs. If you also use the GitHub Pages address, add `https://hxtcrypto.github.io/BidSutra/**` too. The confirmation link must return to the exact host where the user started sign-up; do not use a different host for the confirmation click.
4. In Authentication → Providers → Email, enable email/password. Keep email confirmation enabled for production.
5. Configure a dedicated SMTP provider in Authentication → SMTP Settings (for example, Amazon SES, Postmark, Resend, or another provider you control). Verify your sending domain and configure SPF, DKIM and DMARC. Supabase's built-in email service is restricted and rate-limited; custom SMTP raises the Supabase-side restriction but the SMTP provider still has its own sending quotas, reputation controls and anti-abuse limits. No legitimate email service guarantees unlimited sending.
6. In Authentication → Rate Limits, set limits appropriate to your provider's documented quota and abuse protections. Do not disable protections or promise unlimited confirmation emails. Consider CAPTCHA/Turnstile for public sign-up.

## 2. Add the public browser keys
Edit `supabase-config.js`: set `url` to the Project URL and `anonKey` to the publishable key (or legacy anon key) from Project Settings → API.

These two values are designed for browser use. Never use the service_role key, secret API keys, database password, or JWT signing secret in this file or in GitHub Pages.

## 3. Deploy
Commit/push the branch to GitHub and enable GitHub Pages for the branch after review. The existing static hosting is retained. GitHub Pages serves the files; Supabase serves authentication and workspace records.

## 4. Security model
- Email/password is handled by Supabase Auth; sessions are persisted and refreshed by the official Supabase JS client.
- `workspace_data` has RLS enabled and forced. Each authenticated user can only read/write/delete the row whose `user_id` equals `auth.uid()`.
- The frontend only uses the public anon/publishable key. Database authorization is enforced by Postgres RLS, not by hiding UI controls.
- Uploaded PDFs are parsed in the browser and are not uploaded by the existing tender parser. Extracted tender text and profile data are saved in the user's Supabase row.
- The browser-side data store is JSONB and capped at 10 MiB per account row by the database constraint.

## 5. Before public launch
- Configure custom SMTP and test confirmation/reset emails.
- Add CAPTCHA/abuse protection and review Supabase Auth rate limits.
- Enable MFA in Supabase Auth if required.
- Test account isolation using two accounts and verify one cannot select/update/delete the other's row.
- GitHub Pages is public static hosting. Do not put secrets or private tender documents in the repository.
- Existing browser-local data is not automatically migrated. Export/backup needed data before switching.

## Verification checklist
- [ ] Sign up; confirmation email arrives through the configured custom SMTP provider.
- [ ] Request a resend from the sign-up success message; verify throttling/error messages are clear and the newest email link works.
- [ ] Confirm email and sign in.
- [ ] Refresh page; session remains active.
- [ ] Save profile, tender, checklist and amendment; refresh and confirm persistence.
- [ ] Sign out; dashboard is inaccessible until sign-in.
- [ ] Sign in as a second account; first account's data is not visible.
- [ ] Password reset works.
- [ ] Verify no service-role key or database password appears in browser traffic.
