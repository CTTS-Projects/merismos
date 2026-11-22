// Applies supabase/migrations/*.sql in order, once each, and records them in
// public.merismos_migrations.
//
//   npm run db:migrate          from your computer (reads .env.local)
//   node scripts/db-migrate.mjs --deploy
//                               on Vercel, before every build (vercel.json)
//
// Needs a Postgres connection string: POSTGRES_URL_NON_POOLING or POSTGRES_URL
// (the Vercel + Supabase integration sets both) or DATABASE_URL.
//
// With --deploy it only touches the database on production deployments, so a
// preview of an unfinished branch never changes the live database. If no
// connection string is set it warns and lets the build carry on.

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import postgres from "postgres";

const deploy = process.argv.includes("--deploy");
const dir = join(process.cwd(), "supabase", "migrations");
const files = (await readdir(dir)).filter((file) => file.endsWith(".sql")).sort();

if (deploy && process.env.VERCEL && process.env.VERCEL_ENV !== "production") {
  console.log(`[migrations] Skipped on this ${process.env.VERCEL_ENV ?? "non-production"} build. They run on production deploys.`);
  process.exit(0);
}

// Each candidate is tried in turn: the session pooler first, then the
// transaction pooler (port 6543) in case the first isn't reachable from here.
const candidates = [
  ["POSTGRES_URL_NON_POOLING", process.env.POSTGRES_URL_NON_POOLING],
  ["POSTGRES_URL", process.env.POSTGRES_URL],
  ["DATABASE_URL", process.env.DATABASE_URL],
].filter(([, value]) => value && value.trim());

if (candidates.length === 0) {
  if (deploy) {
    console.warn("[migrations] No database connection string, so nothing was migrated.");
    console.warn("[migrations] Connect Supabase to this Vercel project (Storage → Supabase) and redeploy.");
    process.exit(0);
  }
  console.log("No database connection string found in .env.local.");
  console.log("Add POSTGRES_URL_NON_POOLING (Supabase → Connect → Session pooler) and run this again.");
  process.exit(1);
}

/** Drops query options such as ?sslmode=require&supa=…, which postgres.js would send to the server as settings. */
function connect(raw) {
  const url = new URL(raw.trim());
  const isLocal = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  url.search = "";
  return postgres(url.toString(), {
    ssl: isLocal ? false : "require",
    max: 1,
    prepare: false,
    connect_timeout: 15,
    onnotice: () => {},
  });
}

async function migrate(sql) {
  await sql`
    create table if not exists public.merismos_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    )`;
  await sql`alter table public.merismos_migrations enable row level security`;
  await sql`revoke all on public.merismos_migrations from anon, authenticated`.catch(() => {});

  let count = 0;
  for (const file of files) {
    const body = await readFile(join(dir, file), "utf8");
    const applied = await sql.begin(async (tx) => {
      // One deploy at a time: a second build waits here, then sees it's done.
      await tx`select pg_advisory_xact_lock(727274)`;
      const [row] = await tx`select 1 from public.merismos_migrations where name = ${file}`;
      if (row) return false;
      await tx.unsafe(body);
      await tx`insert into public.merismos_migrations (name) values (${file})`;
      return true;
    });
    if (applied) {
      console.log(`[migrations] Applied ${file}`);
      count += 1;
    }
  }
  console.log(count === 0 ? "[migrations] Database is up to date." : `[migrations] Done: ${count} applied.`);
}

const UNREACHABLE = new Set(["ENOTFOUND", "ENETUNREACH", "EHOSTUNREACH", "ECONNREFUSED", "ETIMEDOUT", "CONNECT_TIMEOUT", "EAI_AGAIN"]);

let lastError;
for (const [name, value] of candidates) {
  const sql = connect(value);
  try {
    await migrate(sql);
    lastError = undefined;
    break;
  } catch (error) {
    lastError = error;
    const code = error?.code ?? error?.errno;
    if (UNREACHABLE.has(code)) {
      console.warn(`[migrations] Couldn't reach the database through ${name} (${code}). Trying the next address.`);
      continue;
    }
    break;
  } finally {
    await sql.end({ timeout: 5 }).catch(() => {});
  }
}

if (lastError) {
  console.error("[migrations] Failed:", lastError instanceof Error ? lastError.message : lastError);
  console.error("[migrations] Nothing was half-applied: each file runs in its own transaction.");
  process.exit(1);
}
