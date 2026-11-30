import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import path from "node:path";
import fs from "node:fs";

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS chapterly_books (
  id text PRIMARY KEY,
  title text NOT NULL,
  subject text NOT NULL,
  grade integer NOT NULL,
  board text NOT NULL,
  price integer NOT NULL,
  description text NOT NULL,
  cover text NOT NULL,
  badge text NOT NULL DEFAULT '',
  chapters jsonb NOT NULL,
  pages integer NOT NULL DEFAULT 8,
  has_file boolean NOT NULL DEFAULT false,
  published boolean NOT NULL DEFAULT true,
  position integer NOT NULL DEFAULT 100,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS chapterly_documents (
  book_id text PRIMARY KEY REFERENCES chapterly_books(id),
  full_pdf text NOT NULL,
  preview_pdf text NOT NULL
);
CREATE TABLE IF NOT EXISTS chapterly_book_files (
  id text PRIMARY KEY,
  book_id text NOT NULL REFERENCES chapterly_books(id),
  title text NOT NULL,
  full_pdf text NOT NULL,
  preview_pdf text NOT NULL,
  pages integer NOT NULL DEFAULT 8,
  position integer NOT NULL DEFAULT 0,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS chapterly_students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS chapterly_sessions (
  token_hash text PRIMARY KEY,
  guest_id uuid NOT NULL DEFAULT gen_random_uuid(),
  student_id uuid REFERENCES chapterly_students(id),
  admin boolean NOT NULL DEFAULT false,
  expires_at timestamp NOT NULL
);
CREATE TABLE IF NOT EXISTS chapterly_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner text NOT NULL,
  book_id text NOT NULL REFERENCES chapterly_books(id),
  email text NOT NULL,
  phone text NOT NULL,
  price integer NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  delivery text NOT NULL DEFAULT 'pending',
  gateway_order_id text UNIQUE,
  payment_id text UNIQUE,
  terms_version text,
  terms_accepted_at timestamp,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chapterly_order_owner_idx ON chapterly_orders (owner);
CREATE TABLE IF NOT EXISTS chapterly_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner text NOT NULL,
  order_id uuid REFERENCES chapterly_orders(id),
  email text NOT NULL,
  subject text NOT NULL,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'Open',
  reply text NOT NULL DEFAULT '',
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chapterly_ticket_owner_idx ON chapterly_tickets (owner);
CREATE TABLE IF NOT EXISTS chapterly_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  answer_hash text NOT NULL,
  expires_at timestamp NOT NULL
);
CREATE TABLE IF NOT EXISTS chapterly_rate_limits (
  key text PRIMARY KEY,
  hits integer NOT NULL DEFAULT 1,
  expires_at timestamp NOT NULL
);
CREATE TABLE IF NOT EXISTS chapterly_admin_credentials (
  id text PRIMARY KEY,
  password_hash text NOT NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS chapterly_demo_activity (
  id text PRIMARY KEY,
  base_count integer NOT NULL DEFAULT 449,
  started_at timestamp with time zone NOT NULL DEFAULT now()
);
`;

const databaseUrl = process.env.DATABASE_URL;

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: any;
  __chapterlyDb?: any;
  __chapterlyPglite?: PGlite;
  __schemaInitialized?: boolean;
  __persistTimer?: any;
};

const DB_SNAPSHOT_FILE = path.join(process.cwd(), '.chapterly_db.tar.gz');

export async function persistDb() {
  if (globalForDb.__chapterlyPglite) {
    try {
      const blob = await globalForDb.__chapterlyPglite.dumpDataDir('gzip');
      const buf = Buffer.from(await blob.arrayBuffer());
      fs.writeFileSync(DB_SNAPSHOT_FILE, buf);
    } catch (err) {
      console.error('Error persisting Chapterly database snapshot:', err);
    }
  }
}

export function queuePersistDb() {
  if (globalForDb.__persistTimer) clearTimeout(globalForDb.__persistTimer);
  globalForDb.__persistTimer = setTimeout(() => {
    persistDb().catch(() => {});
  }, 1000);
}

let poolInstance: any = null;
let dbInstance: any = null;

if (databaseUrl && (databaseUrl.startsWith('postgres://') || databaseUrl.startsWith('postgresql://'))) {
  poolInstance =
    globalForDb.__arenaNextJsPostgresqlPool ??
    new Pool({
      connectionString: databaseUrl,
      ssl: databaseUrl.includes('localhost') ? false : { rejectUnauthorized: false },
    });
  if (process.env.NODE_ENV !== "production") {
    globalForDb.__arenaNextJsPostgresqlPool = poolInstance;
  }
  dbInstance = drizzlePg(poolInstance);

  if (!globalForDb.__schemaInitialized) {
    globalForDb.__schemaInitialized = true;
    poolInstance.query(SCHEMA_SQL).catch((err: any) => {
      console.error('PostgreSQL schema auto-init error:', err?.message || err);
    });
  }
} else {
  let pglite = globalForDb.__chapterlyPglite;
  if (!pglite) {
    if (fs.existsSync(DB_SNAPSHOT_FILE)) {
      try {
        const fileBuf = fs.readFileSync(DB_SNAPSHOT_FILE);
        pglite = new PGlite({ loadDataDir: new Blob([fileBuf]) });
      } catch {
        pglite = new PGlite();
      }
    } else {
      pglite = new PGlite();
    }

    if (process.env.NODE_ENV !== "production") {
      globalForDb.__chapterlyPglite = pglite;
    }

    process.on('beforeExit', () => {
      persistDb().catch(() => {});
    });
  }

  if (!globalForDb.__schemaInitialized) {
    globalForDb.__schemaInitialized = true;
    pglite.waitReady
      .then(async () => {
        await pglite!.exec(SCHEMA_SQL);
        queuePersistDb();
      })
      .catch(() => {});
  }

  dbInstance = globalForDb.__chapterlyDb ?? drizzlePglite(pglite);
  if (process.env.NODE_ENV !== "production") {
    globalForDb.__chapterlyDb = dbInstance;
  }

  poolInstance = {
    end: async () => {
      await persistDb();
      if (pglite) {
        await pglite.close().catch(() => {});
      }
    },
  };
}

export const pool = poolInstance;
export const db = dbInstance;
