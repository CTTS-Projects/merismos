// Applies supabase/migrations/*.sql in order, once each.
// Usage: npm run db:migrate
// Needs a Postgres connection string in POSTGRES_URL_NON_POOLING, POSTGRES_URL
// or DATABASE_URL (the Vercel + Supabase integration sets the first two).
// Use Supabase's "Session pooler" string if you copy it by hand: the direct
// connection is IPv6-only on most networks.

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import postgres from "postgres";

const connectionString =
  process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL || process.env.DATABASE_URL;

const dir = join(process.cwd(), "supabase", "migrations");
const files = (await readdir(dir)).filter((file) => file.endsWith(".sql")).sort();

if (!connectionString) {
  console.log("No database connection string found in .env.local.");
  console.log("Either add POSTGRES_URL_NON_POOLING (Supabase → Connect → Session pooler),");
  console.log("or paste these files into Supabase → SQL Editor and run them in order:");
  files.forEach((file) => console.log(`  supabase/migrations/${file}`));
  process.exit(1);
}

const isLocal = /@(localhost|127\.0\.0\.1)(:|\/)/.test(connectionString);
const sql = postgres(connectionString, { ssl: isLocal ? false : "require", max: 1, onnotice: () => {} });

try {
  await sql`
    create table if not exists public.merismos_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    )`;
  await sql`alter table public.merismos_migrations enable row level security`;
  const applied = new Set((await sql`select name from public.merismos_migrations`).map((row) => row.name));

  let count = 0;
  for (const file of files) {
    if (applied.has(file)) continue;
    const body = await readFile(join(dir, file), "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(body);
      await tx`insert into public.merismos_migrations (name) values (${file})`;
    });
    console.log(`Applied ${file}`);
    count += 1;
  }
  console.log(count === 0 ? "Database is up to date." : `Done: ${count} migration(s) applied.`);
} catch (error) {
  console.error("Migration failed:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await sql.end();
}
