import { readFile } from "node:fs/promises";
import { database, schema, transaction } from "./db.js";
const pool = database();
try {
  const sql = await schema();
  await transaction(pool, async (db) => {
    await db.query("SELECT pg_advisory_xact_lock(178023)");
    await db.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations(version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    const result = await db.query(
      "INSERT INTO schema_migrations(version) VALUES('001') ON CONFLICT DO NOTHING RETURNING version",
    );
    const next = await db.query("INSERT INTO schema_migrations(version) VALUES('002') ON CONFLICT DO NOTHING RETURNING version");
    if (result.rowCount) await db.query(sql);
    else if (next.rowCount) await db.query(await readFile(new URL("../../database/migrations/002.sql", import.meta.url),"utf8"));
  });
} finally {
  await pool.end();
}
