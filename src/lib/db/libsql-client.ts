import type { Client, InStatement, TransactionMode } from "@libsql/client";

const BUSY_TIMEOUT_MS = 5000;

/** @libsql/client 0.14 abre nova conexão nativa após transaction() sem reaplicar PRAGMAs. */
export function wrapLibsqlClient(client: Client): Client {
  const rawExecute = client.execute.bind(client);
  const rawBatch = client.batch.bind(client);
  let applying = false;

  async function ensureSessionPragmas() {
    if (applying) return;
    applying = true;
    try {
      await rawExecute(`PRAGMA busy_timeout=${BUSY_TIMEOUT_MS};`);
    } finally {
      applying = false;
    }
  }

  client.execute = async (stmt: InStatement) => {
    await ensureSessionPragmas();
    return rawExecute(stmt);
  };

  client.batch = async (stmts: InStatement[], mode: TransactionMode = "deferred") => {
    await ensureSessionPragmas();
    return rawBatch(stmts, mode);
  };

  return client;
}

export async function initSqliteFilePragmas(client: Client) {
  await client.execute("PRAGMA journal_mode=WAL;");
  await client.execute(`PRAGMA busy_timeout=${BUSY_TIMEOUT_MS};`);
}