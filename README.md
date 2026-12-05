# MangaVerse

A web-based platform for discovering, organizing, tracking, and discussing manga, manhwa, manhua, light novels, and web novels.

## Project Overview

MangaVerse centralizes different stories and their adaptations into one discovery platform.

## What you can do

- Browse a MySQL-backed catalog and search by title, alternate title, author, or genre. Filter by format, genre, and free reading link availability, and sort by title or chapter count. **Back to Browse** on a story returns to the search, filters, and page you opened it from.
- Open **Other editions** on a grouped story to find related adaptations. Each edition has its own reading links and progress.
- Register, sign in, and open **Account settings** to verify your email, change your password, sign out all devices, or delete a reader account. **Forgot password?** opens a six-digit code recovery flow.
- Open **My profile** from the account menu to edit your public bio. Open other readers' profiles from comments and reviews. An **Admin** badge identifies administrators on their profiles and posts.
- Follow or unfollow readers from their profiles. Open the follower or following count to see the readers in that list.
- Open **Notifications** from the account menu to see new-follower alerts. Use **Older** and **Newer** to browse your history, and mark alerts as read individually or all at once.
- Save a story to your library and return to the last chapter you recorded.
- Search **My library** by title, alternate title, author, or genre. Filter by reading status and sort by recent activity, title, or author. Under **Your progress** on a saved story, set **Library status** to **On hold** or **Dropped** without clearing progress. Choose **Based on progress** to restore the automatic shelf. Use **Back to Library** to return to the same results.
- Download a spreadsheet of your saved titles in the current filter and sort order, or open a private reading list to download its titles. Under **Recently opened**, **Download full history (CSV)** includes the last opening of every recorded chapter or episode, even those outside the latest 20.
- Choose **Clear history** in **Recently opened** to remove all recorded openings for your account. Saved titles, chapter progress, and reading lists are kept. Opening another chapter starts a new history.
- Signed-in readers can pick up their latest in-progress title from Home. The story page offers the last opened chapter until you confirm it, then offers the next chapter when a direct link is available.
- Create private reading lists from **My library → Reading lists** and add titles from their story pages.
- Find recommendations in **My library** based on genres in your saved titles and reading lists.
- Open a direct reading link while signed in to save your place. **Recently opened** shows the last 20 chapter or episode visits. Use **Your progress** to confirm the last chapter you read or mark a finished series complete, including titles with no chapter count.
- Read public story reviews, or sign in to publish a rating and review with an optional spoiler warning.
- Join general story discussions and discussions for chapters with direct reading links. Reply directly to a comment or mark other readers' comments as helpful.
- Report broken reading links or flag an unmarked spoiler, spam, or harassment. Admins review reports in **Moderation**, under **Reader reports**.
- Switch between light and dark themes.

The starter catalog includes 100 curated editions, 16 fictional examples, and four titles with external sources. The curated additions include selections from the [MANGA Plus ranking](https://mangaplus.shueisha.co.jp/ranking/hottest) and [WEBTOON Originals rankings](https://www.webtoons.com/en/ranking/originals). These are editorial selections alongside established titles. MangaVerse stores catalog metadata, links, and progress. The source sites serve the reading content.

For an existing database, run `node --env-file=.env server/setup.js --expand-catalog` with its configured environment file. This adds missing curated titles without running a schema migration or overwriting existing entries. New catalog-only entries have no reading links, chapter counts, or ratings until those details are verified.

Open **Free reading links** on Home or Browse to find the linked titles. **Mother of Learning** is available in full on Royal Road. **One Piece** links to MANGA Plus. **Tower of God** and **Omniscient Reader** link to WEBTOON, with direct links for Episodes 1 and 2. Providers set free chapter availability. Run `npm run db:setup` to add new starter titles to an existing database.

Admins can set **Cover image URL** under **Add a story** or **Edit story** using a direct HTTPS image link. Leave it blank to use the title's default cover. Add localized names or alternate spellings under **Alternate titles**, one per line. Run `npm run db:setup` on existing databases before starting this version to add new catalog, progress, and report fields.

## Run locally

Use Node.js 22.12+ and MySQL 8.0+. Create a MySQL database and a dedicated account with access to that database. Keep the MySQL password in a local `.env` file derived from `.env.example`.

```powershell
npm ci
if (!(Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
# Fill in DB_HOST, DB_PORT, DB_NAME, DB_USER, and DB_PASSWORD in .env.
npm run db:setup
```

Start `npm run dev:api` and `npm run dev` in two terminals, then open the URL printed by Vite. The frontend proxies `/api` to port 3001. Running the database setup again preserves existing accounts, saved progress, and catalog edits.

## Verify and demonstrate

To set up an admin for your demo, register the account through MangaVerse. Then, as the database operator, run `npm run admin:grant -- DemoReader` from the project folder, substituting the account's MangaVerse username. Refresh MangaVerse to load the updated role. The command uses the database configured in `.env`.

Run `npm run test:smoke` with the configured MySQL server running. The smoke test uses temporary tables to exercise registration, sign-in, admin publishing and reading source changes, automatic and manual progress, private reading history and lists, follower notifications, spoiler reviews, chapter comments, helpful votes, and moderation. Run `npm run build` to verify the production bundle.

For a browser demo:

1. Register a reader and search for **Mother of Learning**. Open a chapter and check **My library** for progress and reading history. Sign out and back in to check that progress persists.
2. Add the title to a custom list. Post a review or discussion comment and check that public content appears on the story page.
3. Use a second account to follow the first reader. Sign back into the first account and open **Notifications**.
4. Sign in as an admin, edit a story or its reading sources, then open **Moderation**. Check the layouts at phone width and switch themes before presenting.

## Deploy

### Vercel

For TiDB Cloud Starter, connect the existing TiDB instance to the Vercel project with the TiDB Cloud Marketplace integration. Use the General connection settings and add them to Preview. MangaVerse can read `TIDB_HOST`, `TIDB_PORT`, `TIDB_USER`, `TIDB_PASSWORD`, and `TIDB_DATABASE` directly and uses verified TLS. If using these variables, leave the `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` fields unset in Preview.

For initial TiDB setup, save the same five `TIDB_*` values in a local, Git-ignored `.env.preview` file. Use the full username shown by the provider, including its prefix. Make sure the target database already exists, then run `node --env-file=.env.preview server/setup.js` from the project root. This creates tables and seeds the starter catalog. Existing local reader accounts and reading activity stay in your local database. Follow steps 3 and 4 below after setup. Use the hosted MySQL steps 1 and 2 if configuring the project with `DB_*` variables.

Import the GitHub repository into Vercel and leave the root directory at the repository root. `vercel.json` builds the Vite frontend and keeps `/api/*` on the same domain through the Express function. Direct links such as `/browse` and `/story/one-piece` load the React app.

1. Create a hosted MySQL 8.0+ database reachable from Vercel. Run `npm run db:setup` against that database using its database operator credentials before testing the preview.
2. Set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` in Vercel for each deployment environment that needs database access. Enable `DB_SSL=true` when the host uses TLS with a trusted certificate. Use a separate database or schema for Preview when testing writes.
3. Set `NODE_ENV=production` and `NODEJS_HELPERS=0` for Preview and Production. This enables production session cookies and lets Express handle the raw request body. Keep database credentials in server-side environment variables.
4. Deploy a Preview from `feat/discovery`. Open `/api/health` and a direct story URL, then test sign-in and a saved progress update before releasing to the production domain.

Run `npm run test:release -- https://your-preview.vercel.app` against the actual Preview URL. The read-only check verifies the catalog, a linked story, built assets, direct page loads (including account routes), and guest access to the private library. In a browser, also open `/login` and verify that **Forgot password?** is visible and opens `/forgot-password`. The HTTP check confirms the account routes serve the app shell. For a protected Preview, set the project's automation bypass secret in the terminal environment as `VERCEL_AUTOMATION_BYPASS_SECRET` and append `--protected`. To run the same check locally, build the app, start the Express server, then run `npm run test:release`.

### Standalone Node.js host

Use a Node.js host with HTTPS and a reachable MySQL 8.0+ database. Set the database variables from `.env.example`, set `NODE_ENV=production`, and set `PUBLIC_ORIGIN` to the exact public HTTPS origin. Enable `DB_SSL=true` if the database provider requires TLS with a trusted certificate. Configure `TRUST_PROXY_HOPS` to match the hosting proxy, if any.

1. Install build dependencies with `npm ci --include=dev` and build with `npm run build`.
2. Run `npm run db:setup` against the deployment database.
3. Start with `npm start`. Express serves the frontend and API from the same origin. Use `GET /api/health` to check the database connection.

### Account verification email

Use the schema-only setup for an existing hosted database. It applies additive tables, columns, and constraints, including `account_email_codes` and `users.email_verified_at`, without running the starter-catalog writes. First confirm a recent backup and rehearse the migration on a separate Preview database. With the target database credentials in a Git-ignored file, run from the repository root using a shell without conflicting database variables:

```powershell
node --env-file=.env.preview server/setup.js --schema-only
```

For an empty Preview database that also needs a starter catalog, run the initial setup above. For the existing Production database, use the Production environment file and operator credentials only after approval. Confirm `users.email_verified_at` and the `account_email_codes` table exist after migration. The migration also includes any missing earlier library and discussion schema changes. Use the least privileged application credentials in Vercel.

Configure these server-side variables in local `.env` or the matching Vercel environment.

| Variable | Value |
| --- | --- |
| `RESEND_API_KEY` | Resend sending API key. Keep this secret. |
| `PASSWORD_RESET_FROM` | An address on your verified sending domain, such as `MangaVerse <accounts@example.com>`. |
| `ACCOUNT_CODE_SECRET` | A private, cryptographically random 32-byte value written as 64 hexadecimal characters. Store it directly in the environment's secret manager. Use a stable value per environment so issued codes remain verifiable. |

Redeploy Vercel after adding the variables. Use a test account and a mailbox you control to verify registration, resend, recovery, and a signed-in password change. Codes expire after 10 minutes and allow five failed attempts. Each workflow enforces a 60-second resend cooldown in the database. The smoke suite uses in-memory test delivery. New recovery requests use six-digit codes. Reset links issued by earlier builds remain redeemable until they expire or are used. Missing mail configuration returns `503` for code requests. A recovery request that can contact the mail service keeps its response conditional to protect account privacy. A provider acceptance response alone does not confirm mailbox delivery.

Public registration creates reader accounts. Administrator access can only be assigned directly by the database operator. Administrators can use **Add a story** in the account menu to publish catalog entries. Open **Edit story → Free reading sources** to add, update, or remove links. New and updated links require HTTPS and the admin’s confirmation that the provider offers free reading. Enter the same **Edition group** key on each related entry to link them. From **Moderation**, admins can browse and remove comments and reviews. They can also remove comments directly from story or chapter discussions.

## Developer

Josiah Sandajan
