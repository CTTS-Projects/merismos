# Phase 1 setup: real website analysis, sign-in and saving

Phase 1 makes three screens real: **sign-in**, **New workspace** (live website analysis) and **Knowledge** (your saved, approvable Business Twin). Every other screen keeps showing sample data and says so in a notice at the top.

Nothing in Phase 1 contacts anyone. It reads your public website, asks the AI (Grok or Claude) to draft the twin, and stores the result in your own database.

## What each key unlocks

| Key | Without it | With it |
|---|---|---|
| `XAI_API_KEY` or `ANTHROPIC_API_KEY` (one is enough) | New workspace returns sample output | Real analysis of any website. With Grok (grok-4.7): about $0.06 and just over a minute each. With Claude: about $0.10–0.20 |
| `FIRECRAWL_API_KEY` | Built-in reader (respects robots.txt; can't see JavaScript-only sites) | Firecrawl reads any site, including JavaScript-heavy ones |
| Supabase URL + publishable key | Demo mode: no sign-in, nothing saved | Sign-in, saved analyses, approvals, audit log |
| `ALLOWED_EMAILS` | Anyone who reaches the site can create an account | Only listed emails can create accounts |

## Option A: Supabase through Vercel (recommended)

1. **Vercel → your project → Storage → Create Database → Supabase.** Pick the region closest to your customers. Vercel creates the Supabase project, bills it with your Vercel plan, and adds its environment variables to the project automatically.
2. **Add your other keys in Vercel**: Project → Settings → Environment Variables. Add `XAI_API_KEY` (or `ANTHROPIC_API_KEY`), `FIRECRAWL_API_KEY` and `ALLOWED_EMAILS` (your email).
3. **Pull everything to your machine**:
   ```bash
   npx vercel link        # once, connects this folder to the Vercel project
   npx vercel env pull .env.local
   ```
   This **replaces** `.env.local`. That's why the keys go into Vercel first: Vercel stays the single place they live.
4. **Tables**: created by the next production deploy. To create them from your computer instead, run `npm run db:migrate`; the Vercel integration supplies the connection string.
5. **Restart** `npm run dev`, open http://127.0.0.1:3000 and create your account.

## Option B: Supabase directly

1. Create a project at supabase.com.
2. Copy its keys from **Project Settings → API keys** into `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
3. Create the tables, either way works:
   - On Vercel nothing is needed: every production deploy runs the migrations first (see below).
   - From your computer: copy the **Session pooler** string from **Connect** into `POSTGRES_URL_NON_POOLING`, then run `npm run db:migrate`.

## Database tables: automatic

Every production deploy on Vercel runs `scripts/db-migrate.mjs` before building (see `buildCommand` in `vercel.json`):

- It applies each file in `supabase/migrations/` once, in order, and records it in `merismos_migrations`.
- It uses `POSTGRES_URL_NON_POOLING`, which the Vercel + Supabase integration sets. If that address can't be reached it tries `POSTGRES_URL`.
- Preview deploys skip it, so an unfinished branch never changes the live database.
- Each file runs in a transaction. If one fails, the deploy stops and the live site keeps running the previous version.

Nobody needs to paste SQL into Supabase. To add a change, put a new numbered file in `supabase/migrations/` and deploy.

## Supabase settings to change (both options)

In **Authentication**:

- **URL Configuration** → set *Site URL* to your Vercel address. Add `http://127.0.0.1:3000/**` and `https://<your-vercel-domain>/**` to *Redirect URLs*.
- **Sign In / Providers → Email**: keep **Confirm email** on. Merismos sends the confirmation email itself (next point).
- **Hooks → Add hook → Send Email hook**: type HTTPS, URL `https://www.merismos.io/api/auth/email-hook`, then **Generate secret** and put it in Vercel as `SEND_EMAIL_HOOK_SECRET`. From then on every sign-in email (confirm your email, reset your password) is a Merismos email sent through Resend from `EMAIL_FROM`, and Supabase's own mailer isn't used. The link opens `/auth/confirm`, which asks for one click, so email scanners that open links can't use it up.
- **Rate Limits**: check *Rate limit for sending emails* is at least 30 an hour.
- After creating your own account, switch **Allow new users to sign up** off, or keep `ALLOWED_EMAILS` set.

## How the analysis works

1. The URL is checked: public websites only, no internal addresses.
2. Up to 7 pages are read: home, pricing, customers, product, about and similar.
3. Claude (`claude-opus-5-5`) drafts the twin as structured data:
   - facts
   - claims, each with a verbatim quote and page
   - never-claim list
   - three segments
   - a first-touch email
4. **Every quote is checked in code** against the page text. Claims whose quote isn't on the page are marked *Not found*.
5. The pages, a new draft twin version, claims and segments are saved, with an audit entry and the cost.
6. **Use this as the starting point** approves the version. Claims with verified quotes become *Approved*; the rest stay *Inferred* until you approve or dispute them in Knowledge.

Each workspace can run 25 analyses a day, to protect your API credit.

## Security model

- Row-level security on every table: people only see rows from workspaces they belong to.
- The audit log is append-only. Nobody, including the owner, can edit or delete entries through the app.
- Live analysis requires sign-in whenever Supabase is configured, and is refused in production without it.
- Keys stay server-side. Only the Supabase URL and publishable key reach the browser, and they're designed for that.

## Phase 2: research tools

Phase 2 adds six live screens:

- **Customers:** themes and hooks from reviews, transcripts and tickets.
- **Competitors:** a comparison with competitors' websites.
- **AI search:** whether Claude (and Grok, if you add an xAI key) mention and link to you.
- **Test planner:** sample sizes before you start a test.
- **Tracking:** which tags your site sends, what's missing and what's counted twice.
- **Reports:** the weekly summary, which can be posted to Slack.

**Setup:**

- New tables are created automatically on the next production deploy, or with `npm run db:migrate`.
- The AI key (xAI or Anthropic) powers Customers, Competitors, AI visibility and the report headline. With both keys set, Claude does the work unless `AI_PROVIDER=grok`, and AI visibility asks both assistants.
- Tracking and the Test planner need no AI key.
- The weekly summary is sent wherever each workspace chooses on the Weekly summary screen. Email needs `RESEND_API_KEY` and `EMAIL_FROM`; see docs/07, section 8.

**Costs (estimates):**

- **Customer research:** $0.10–0.50 a run.
- **Competitor comparison:** $0.20–0.40.
- **AI visibility:** about $0.10–0.15 per question per assistant.
- **Tracking check:** free, apart from Firecrawl credits if that key is set (about 3 per check).

Each workspace can run 40 research runs a day.
