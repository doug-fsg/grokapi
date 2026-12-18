import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { databaseUrl } from "@/lib/env";
import { ensureDataDir } from "@/lib/env-fs";
import { initSqliteFilePragmas, wrapLibsqlClient } from "@/lib/db/libsql-client";
import * as schema from "./schema";

let client: Client | null = null;
let cached: ReturnType<typeof drizzle<typeof schema>> | null = null;
let pragmaInit: Promise<void> | null = null;

function openClient(): Client {
  ensureDataDir();
  const next = wrapLibsqlClient(createClient({ url: databaseUrl() }));
  pragmaInit = initSqliteFilePragmas(next).catch((err) => {
    console.error("[db] falha ao aplicar PRAGMAs iniciais:", err);
    throw err;
  });
  return next;
}

export async function ensureDbPragmas() {
  getSqliteClient();
  if (pragmaInit) await pragmaInit;
}

/** Descarta conexão após SQLITE_BUSY (evita lock preso no driver 0.14). */
export function resetDbConnection() {
  if (client) {
    try {
      client.close();
    } catch {
      /* ignore */
    }
  }
  client = null;
  cached = null;
  pragmaInit = null;
}

export function getSqliteClient(): Client {
  if (!client) client = openClient();
  return client;
}

export function getDb() {
  if (cached) return cached;
  const c = getSqliteClient();
  cached = drizzle(c, { schema });
  return cached;
}

export { schema };