# BidSutra (local edition)

Runs on your own computer with an encrypted SQLite database. Fonts and the PDF reader library load from Google Fonts and cdnjs, so an internet connection is needed for those.

## Run it
1. Install Node.js 22.13 or newer (nodejs.org).
2. In this folder run `npm start`, then open http://localhost:3000.
3. Choose Sign up, create a password (10+ characters), then add the shown key to an authenticator app and enter the 6-digit code.
4. Save the 8 recovery codes. They are shown once.
5. Run `npm test` to check the security behaviour on your machine (17 checks).

## Security built in
- **Two-factor login (TOTP):** password, then an authenticator code, on every session. Codes cannot be reused. 5 wrong attempts close the session and lock attempts for 15 minutes. Recovery codes work once each.
- **Encryption at rest:** your data is encrypted with AES-256-GCM using a key derived from your password with scrypt. The key lives only in memory during a session. The database file alone reveals nothing readable. **If you forget the password, the data cannot be recovered.**
- **Database safety:** integrity check on every start (the server refuses to run on a damaged file), WAL journaling with full sync, transactions, and a version check so a second tab cannot silently overwrite newer data.
- **Backups:** automatic copies in `data/backups/` at start, every 6 hours and after saves (newest 14 kept). They are encrypted too. To restore, stop the server and copy a backup over `data/bidsutra.db`.
- **Network:** listens on 127.0.0.1 only, host header and origin checks, custom-header CSRF guard, SameSite=Strict HttpOnly cookies, 30-minute idle and 8-hour session limits, strict Content-Security-Policy, no caching.
- **Audit log:** login, failed login, second-factor and deletion events are written to the `audit` table.

## What this cannot protect against
- Malware or someone using your logged-in computer. Turn on disk encryption (BitLocker or FileVault) and lock your screen.
- Losing both your password and the database. Copy `data/backups/` to a second location regularly.
- Never expose this server to the internet. For teams or remote access use a hosted design with managed authentication.

## Upgrading from the first local edition
That edition had no two-factor and unencrypted data. The server detects it and stops. Export what you need, move the `data` folder aside and start again.

## No Node? Use the standalone file
`public/index.html` also works on its own: double-click it (or host it anywhere). If no server is found it switches to standalone mode and stores everything encrypted in the browser (AES-256-GCM, key from your password via PBKDF2, 600,000 rounds), with 12-character passwords, lockout after repeated wrong passwords, a 15-minute idle lock and encrypted backup and restore under Security and data. Standalone mode has no second factor, because without a server a code check cannot add real protection. Use the Node server for two-factor login.
