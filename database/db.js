import { readFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { dbPath, tursoUrl, tursoToken } from "../config/env.js";

const schemaSql = readFileSync(
  new URL("./schema.sql", import.meta.url),
  "utf8",
);

const toPlainRow = (row) => (row ? { ...row } : undefined);
const toRunResult = (res) => ({
  changes: Number(res.changes ?? res.rowsAffected ?? 0),
  lastInsertRowid:
    res.lastInsertRowid == null ? undefined : Number(res.lastInsertRowid),
});

let adapter;

if (tursoUrl) {
  const { createClient } = await import("@libsql/client");
  const client = createClient({
    url: tursoUrl,
    authToken: tursoToken || undefined,
  });

  // Remote Turso manages WAL and busy_timeout itself; keep foreign_keys and DDL.
  const remoteSchema = schemaSql
    .split("\n")
    .filter((line) => !/^PRAGMA\s+(journal_mode|busy_timeout)/i.test(line))
    .join("\n");
  await client.executeMultiple(remoteSchema);

  let txQueue = Promise.resolve();

  const beginWriteWithRetry = async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await client.transaction("write");
      } catch (err) {
        if (err?.code === "SQLITE_BUSY" && attempt < 5) {
          await new Promise((r) => setTimeout(r, 25 * (attempt + 1)));
          continue;
        }
        throw err;
      }
    }
  };

  adapter = {
    all: async (sql, ...args) =>
      (await client.execute({ sql, args })).rows.map(toPlainRow),
    one: async (sql, ...args) => {
      const row = (await client.execute({ sql, args })).rows[0];
      return toPlainRow(row);
    },
    run: async (sql, ...args) =>
      toRunResult(await client.execute({ sql, args })),
    exec: async (sql) => {
      await client.executeMultiple(sql);
    },
    close: async () => {
      client.close();
    },
    transaction: (work) => {
      const runTx = txQueue.then(async () => {
        const txClient = await beginWriteWithRetry();
        const tx = {
          all: async (sql, ...args) =>
            (await txClient.execute({ sql, args })).rows.map(toPlainRow),
          one: async (sql, ...args) => {
            const row = (await txClient.execute({ sql, args })).rows[0];
            return toPlainRow(row);
          },
          run: async (sql, ...args) =>
            toRunResult(await txClient.execute({ sql, args })),
        };
        try {
          const result = await work(tx);
          await txClient.commit();
          return result;
        } catch (error) {
          try {
            await txClient.rollback();
          } catch {}
          throw error;
        } finally {
          txClient.close();
        }
      });
      txQueue = runTx.catch(() => {});
      return runTx;
    },
  };
} else {
  const { DatabaseSync } = await import("node:sqlite");
  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec(schemaSql);

  // Serialize async transactions on the single local DatabaseSync connection.
  let txQueue = Promise.resolve();

  const localTx = {
    all: async (sql, ...args) => sqlite.prepare(sql).all(...args),
    one: async (sql, ...args) => sqlite.prepare(sql).get(...args),
    run: async (sql, ...args) => toRunResult(sqlite.prepare(sql).run(...args)),
  };

  adapter = {
    all: localTx.all,
    one: localTx.one,
    run: localTx.run,
    exec: async (sql) => {
      sqlite.exec(sql);
    },
    close: async () => {
      sqlite.close();
    },
    transaction: (work) => {
      const runTx = txQueue.then(async () => {
        sqlite.exec("BEGIN IMMEDIATE");
        try {
          const result = await work(localTx);
          sqlite.exec("COMMIT");
          return result;
        } catch (error) {
          sqlite.exec("ROLLBACK");
          throw error;
        }
      });
      txQueue = runTx.catch(() => {});
      return runTx;
    },
  };
}

export const all = (sql, ...args) => adapter.all(sql, ...args);
export const one = (sql, ...args) => adapter.one(sql, ...args);
export const run = (sql, ...args) => adapter.run(sql, ...args);
export const exec = (sql) => adapter.exec(sql);
export const close = () => adapter.close();
export const transaction = (work) => adapter.transaction(work);

export function requireThat(condition, status, message) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

export function isUniqueError(err) {
  return (
    err?.errcode === 2067 ||
    err?.code === "SQLITE_CONSTRAINT_UNIQUE" ||
    /UNIQUE constraint failed/i.test(err?.message || "")
  );
}

export function isForeignKeyError(err) {
  return (
    err?.errcode === 787 ||
    err?.errcode === 1811 ||
    err?.code === "SQLITE_CONSTRAINT_FOREIGNKEY" ||
    /FOREIGN KEY constraint failed/i.test(err?.message || "")
  );
}

export const startTime = (s) =>
  Date.parse(s.show_date + "T" + s.show_time + ":00+05:30");

export const today = (offset = 0) =>
  new Date(Date.now() + 19800000 + offset * 86400000)
    .toISOString()
    .slice(0, 10);
