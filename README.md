# Sentio Music

Online instrument store on Cloudflare (Worker + D1), free tier, deployed from GitHub.
Status: Phase 0 (foundation) and Phase 1 (admin login, admins, roles) are done. The storefront is a placeholder.

## First-time setup (about 20 minutes)

Needs: Node.js 20+, Git, a free Cloudflare account, a GitHub account.

1. **Put the code on GitHub.** Create an empty repo named `sentio-music`, then in this folder:
   `git init && git add . && git commit -m "Phase 0-1" && git branch -M main`
   `git remote add origin https://github.com/YOUR-USERNAME/sentio-music.git && git push -u origin main`
2. `npm install`
3. `npx wrangler login` (opens a browser to sign in to Cloudflare)
4. `npx wrangler d1 create sentio-music-db` then copy the `database_id` it prints into `wrangler.toml`.
5. `npm run db:remote` (creates all tables and the 2 starting roles)
6. Create the first IT Admin:
   `node scripts/make-admin.mjs yourusername "Your Name" "a-long-password"`
   `npx wrangler d1 execute sentio-music-db --remote --file seed/first-admin.sql`
   Then delete `seed/first-admin.sql`.
7. `npx wrangler deploy` and note the URL it prints (`https://sentio-music.<your-subdomain>.workers.dev`).
8. **Hash test:** open `<your-url>/__hashtest`. You should see `{"ok":true}`. Then open `<your-url>/admin/login` and log in. You will be asked to set a new password.
   If the page shows Cloudflare error 1102 (CPU limit), stop and tell your IT team. Do not continue.
9. In `wrangler.toml` set `HASH_TEST = "0"` and run `npx wrangler deploy` again.

## Auto-deploy from GitHub

In the Cloudflare dashboard open Workers & Pages, select `sentio-music`, then Settings, Builds, Connect to Git, and pick your repo and the `main` branch.
Menu names can differ slightly between dashboard versions.
Build command: `npm install`. Deploy command: `npx wrangler d1 migrations apply sentio-music-db --remote && npx wrangler deploy`.
After this, every push to `main` updates the live site and applies new database migrations.

## Local testing

`npm run db:local`, run the make-admin script and execute the SQL with `--local` instead of `--remote`, then `npm run dev`.

## How to customize later

- Store name, session length, lockout rules, admin menu: `src/config.ts`.
- Runtime values (bank info, QRIS image, order expiry, payment-proof switch): the `settings` table.
- New permission or role: add a row to `permissions` in a new migration, or create roles in the CMS.
- New database field or table: add `migrations/0002_xxx.sql` (never edit `0001`), then run `npm run db:remote`.
- New admin page: add a file in `src/routes/admin/`, mount it in `src/index.ts`, add a line to `adminMenu`.

## Export your data

`npx wrangler d1 export sentio-music-db --remote --output backup.sql`
