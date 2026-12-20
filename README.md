# BidSutra

BidSutra is a tender-readiness workspace for Indian MSMEs. It extracts requirements from tender PDFs in the browser, links each requirement to its source page, compares requirements with a business profile, and manages preparation tasks and amendments.

## Hosted deployment

The public app is a static GitHub Pages site. Supabase provides email/password authentication and private per-user workspace persistence. No Vercel migration or Node server is required.

### First-time setup
1. Create a Supabase project.
2. Run `supabase/migrations/0001_workspace_data.sql` in the Supabase SQL Editor.
3. Set the Supabase Site URL and Redirect URLs for the GitHub Pages site.
4. Copy the project URL and public publishable/anon key into `supabase-config.js`.
5. Enable email/password authentication and configure email confirmation/SMTP.
6. Follow `SUPABASE_SETUP.md` for the security checklist and deployment steps.

Only the Supabase publishable/anon key belongs in the browser. Never commit service-role keys, secret API keys, database passwords or JWT signing secrets.

## Security

- Supabase Auth manages account creation, login, session refresh and logout.
- `workspace_data` is protected by PostgreSQL Row Level Security. Each account can access only its own `user_id` row.
- Tender PDFs are parsed locally in the browser; extracted tender text and profile data are saved to the signed-in user's private Supabase workspace.
- The SQL migration caps each workspace JSON document at 10 MiB.

## Existing local server

`server.mjs` and `test.mjs` are retained for the earlier local-only edition. They are not used by GitHub Pages. Do not expose the local Node server directly to the public internet.

## Verification

Run `npm test` with Node.js 22.13 or newer. It runs:
- Frontend JavaScript syntax and hosted logout/save-guard checks.
- Synthetic two-page PDF fixture integrity checks.
- Existing local-server authentication, 2FA, CSRF, encrypted-storage, version-conflict and backup-integrity tests.

The synthetic PDF at `fixtures/synthetic-msme-tender.pdf` is clearly labelled as fictional. It contains Udyam, turnover, EMD, delivery, deadline, ISO 9001, past-performance and manufacturer-authorisation clauses. It is suitable for a manual upload smoke test; fixture integrity checks alone do not prove the live browser upload flow works.

For hosted end-to-end verification, use the checklist in `SUPABASE_SETUP.md`: sign up, confirm email, sign in, refresh, save and reload data, sign out, test password reset, and verify isolation with a second account. This requires access to the configured Supabase project and test email accounts.

## Product notice

BidSutra is an information and workflow aid. It does not guarantee eligibility or tender success and is not legal, procurement or financial advice. Always verify requirements against the original tender.
