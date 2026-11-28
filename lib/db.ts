import { Pool, PoolClient } from "pg";
import { SCHEMA_SQL } from "./schema";

declare global {
  // eslint-disable-next-line no-var
  var __jjpPool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __jjpSchema: Promise<void> | undefined;
}

function makePool() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.STORAGE_URL || process.env.DATABASE_POSTGRES_URL;
  if (!url) throw new Error("DATABASE_URL орнатылмаған");
  const needsSsl = !/localhost|127\.0\.0\.1|\.railway\.internal/.test(url) && !/sslmode=disable/.test(url);
  return new Pool({
    connectionString: url,
    max: 5,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  });
}

export function pool(): Pool {
  if (!global.__jjpPool) global.__jjpPool = makePool();
  return global.__jjpPool;
}

async function ensureSchema() {
  if (!global.__jjpSchema) {
    const sql = SCHEMA_SQL;
    global.__jjpSchema = pool()
      .query(sql)
      .then(() => undefined)
      .catch((e) => {
        global.__jjpSchema = undefined;
        throw e;
      });
  }
  return global.__jjpSchema;
}

export async function query<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
  await ensureSchema();
  const r = await pool().query(text, params);
  return r.rows as T[];
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  await ensureSchema();
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
