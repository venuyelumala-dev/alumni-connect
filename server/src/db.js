import pg from "pg";
import { readFile } from "node:fs/promises";

export const schema = () =>
  readFile(new URL("../../database/schema.sql", import.meta.url), "utf8");

export function database() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  return new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
}

export async function transaction(pool, work) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
