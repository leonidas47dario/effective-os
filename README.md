# Effective OS

A calm, fast task system that runs **GTD every day**, the **7 Habits every week**, and **Atomic Habits** for the routines in between, behind **Sign in with Google**, with **Notion** as an optional store.

- **Capture** anything in under three seconds (press `N` anywhere, or add a row in Notion).
- **Clarify** one item at a time with GTD's decision tree and the two-minute rule.
- **Engage** from a Today list that puts big rocks first, filtered by context, time and energy.
- **Plan** the week by role with Covey's big rocks, and see your work on the urgent/important **Matrix**.
- **Build habits** with Atomic Habits' four laws: routines of stacked habits, each with a cue, a two-minute version, an optional pairing, a dot tracker and never-miss-twice streaks. Today shows the routine that is due now, one tap per habit.
- **Review** weekly with a guided, one-hour walkthrough that ends in a planned week and a habit scorecard.
- **Onboarding** teaches all of it in about 15 minutes, on your own real stuff.

Phase 2 adds an MCP server, so any LLM can run the system through the same API.

## How it is built

```
src/core/      Domain model and the method's rules (quadrants, project health,
               shortlist, never-miss-twice streaks, habits, weekly review steps).
               Shared by every client.
src/client/    Local-first store: instant UI, offline capture, write queue with
               retries, temp-id swap, 1-minute pull, merge by edit time.
               account.ts: who is signed in, and moving data between stores.
src/ui/        React screens (Today, Inbox, Clarify, Next, Projects, Waiting,
               Someday, Matrix, Weekly plan, Weekly review, Compass, Guide, Settings)
               and the onboarding flow.
server/        Hono API on Cloudflare Workers, over a StorageAdapter with two
               implementations: AccountStore (D1) and NotionStore (Notion API
               2025-09-03, 3 req/s queue, retry on 429/5xx).
               accounts.ts and google.ts: accounts, sessions, Google sign-in.
migrations/    Database schema, applied on every deploy.
scripts/       deploy.mjs: deploys one tier.
tests/         Rules, Notion mapping, the API against a local D1, and the Notion adapter against a fake API.
```

Why these choices: the Worker serves the web app and the API from one address with no servers to run. The storage adapter keeps the store swappable without touching the UI. The domain core is plain TypeScript, so the phase 2 MCP server reuses the exact same rules.

## Accounts

Signing in with Google opens the same profile (tasks, habits and settings) on every device. New accounts keep their data in the app's own database; connecting Notion in Settings moves it to Notion, and disconnecting moves it back. The first sign-in on a device that already has data asks whether to add it to the account.

Sessions are httpOnly cookies, stored only as hashes and revoked on sign-out. Notion tokens are encrypted at rest.

## Notion

Once connected, the app keeps eight databases under one Notion page: **Items, Projects, Roles, Goals, Reviews, Compass, Routines, Habits**. It finds them by name, creates any that are missing, and adds missing properties, so it is safe to run on a fresh page or an existing setup.

- A row added to **Items** with an empty **Status** shows up in the app's Inbox.
- Roles carry a **Sphere** (Work or Personal), which drives the Work/Personal switch.
- Mission, values and app settings are rows in **Compass**, so they sync too.
- Each habit's check-ins are a comma-separated date list in its **Done on** property (one row per habit, not per day, to keep Notion API calls low).
- Roles carry an **Identity** statement; every habit check-off counts as a vote for it.
- Reference material stays as plain Notion pages.

## Run it

```bash
npm install
cp .dev.vars.example .dev.vars   # optional: Google client for local sign-in
npm run dev                      # web on http://localhost:5173, API on :8787
```

Without a Google client the app still runs in the browser ("Try with sample data" or "Start fresh on this device").

## UAT and production

| Tier | Deployed when | Address |
| --- | --- | --- |
| UAT | a pull request is opened or updated | `https://effective-os-uat.<account>.workers.dev` |
| Production | a pull request is merged to `main` | `https://effective-os.<account>.workers.dev` |

Each tier has its own Worker, database, accounts and encryption key, so nothing done on UAT can touch real data. UAT shows a yellow badge. There is one UAT site, so with several pull requests open it shows the last one pushed.

### Deploy: one-time setup

1. **Cloudflare token.** Create an API token with *Workers Scripts: Edit* and *D1: Edit*, and save it as the repository secret `CLOUDFLARE_API_TOKEN`.
2. **Google client.** In Google Cloud, create an OAuth client of type *Web application* with both redirect URIs, `<address>/api/auth/google/callback` for UAT and for production. Save it as the secrets `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. While the Google app is in *Testing*, only the test users you list can sign in.
3. Optional: `NOTION_CLIENT_ID` and `NOTION_CLIENT_SECRET` from a public Notion integration turn on one-click Notion connection. Its redirect URIs are `<address>/api/auth/notion/callback`. Without them, people paste an internal integration secret in Settings.

The first deploy of each tier creates its database and encryption key. To deploy by hand: `npm run build && npm run deploy -- uat`.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | API and web app with hot reload |
| `npm test` | Unit and adapter tests |
| `npm run build` | Type-check and build the web app to `dist/` |
| `npm run build:demo` | Single-file, browser-only build to `dist-demo/` (sample data, no Notion) |
| `npm run deploy -- uat` | Deploy a tier by hand (`uat` or `production`) |

## Keyboard

`N` capture · `G` then `T/I/N/P/W/M/H/R/C/S/L` to jump · `Y`/`N` in Clarify · `Esc` closes · `?` opens the guide.
