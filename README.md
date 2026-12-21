# Effective OS

A calm, fast task system that runs **GTD every day**, the **7 Habits every week**, and **Atomic Habits** for the routines in between, with **Notion** as its long-term store.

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
               retries, temp-id swap, 1-minute pull from Notion, merge by edit time.
src/ui/        React screens (Today, Inbox, Clarify, Next, Projects, Waiting,
               Someday, Matrix, Weekly plan, Weekly review, Compass, Guide, Settings)
               and the onboarding flow.
server/        Hono API over a StorageAdapter. NotionStore is the first adapter
               (Notion API 2025-09-03, 3 req/s queue, retry on 429/5xx).
api/index.ts   Vercel entry point.
tests/         Rules, Notion mapping, and the Notion adapter against a fake API.
```

Why these choices: the API is stateless (each user's Notion token rides in an encrypted cookie), so it runs on Vercel, any Node host or a container and scales out freely. The storage adapter keeps Notion swappable (Postgres or files later) without touching the UI. The domain core is plain TypeScript, so the phase 2 MCP server reuses the exact same rules.

## Notion

The app keeps eight databases under one Notion page: **Items, Projects, Roles, Goals, Reviews, Compass, Routines, Habits**. It finds them by name, creates any that are missing, and adds missing properties, so it is safe to run on a fresh page or an existing setup.

- A row added to **Items** with an empty **Status** shows up in the app's Inbox.
- Roles carry a **Sphere** (Work or Personal), which drives the Work/Personal switch.
- Mission, values and app settings are rows in **Compass**, so they sync too.
- Each habit's check-ins are a comma-separated date list in its **Done on** property (one row per habit, not per day, to keep Notion API calls low).
- Roles carry an **Identity** statement; every habit check-off counts as a vote for it.
- Reference material stays as plain Notion pages.

## Run it

```bash
npm install
cp .env.example .env    # then fill in one of the two options below
npm run dev             # web on http://localhost:5173, API on :8787
```

**Personal mode (fastest):** create an internal integration at <https://www.notion.so/profile/integrations>, open your *Effective OS* page in Notion, choose **⋯ → Connections → add your integration**, and set `NOTION_TOKEN` (and optionally `NOTION_ROOT_PAGE_ID`).

**Multi-user mode:** create a public integration, set its redirect URI to `https://<your-domain>/api/auth/notion/callback`, and set `NOTION_CLIENT_ID`, `NOTION_CLIENT_SECRET`, `APP_URL` and `SESSION_SECRET` (`openssl rand -base64 32`). Each user connects their own Notion during onboarding.

Without either, the app still runs fully in the browser ("Try with sample data" or "Start fresh on this device").

## Deploy to Vercel

Import the repo in Vercel, add the environment variables above, and deploy. `vercel.json` sends `/api/*` to the Hono app and everything else to the web app.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | API and web app with hot reload |
| `npm test` | Unit and adapter tests |
| `npm run build` | Type-check and build the web app to `dist/` |
| `npm run build:demo` | Single-file, browser-only build to `dist-demo/` (sample data, no Notion) |
| `npm start` | Serve `dist/` and the API from one Node process |

## Keyboard

`N` capture · `G` then `T/I/N/P/W/M/H/R/C/S/L` to jump · `Y`/`N` in Clarify · `Esc` closes · `?` opens the guide.
