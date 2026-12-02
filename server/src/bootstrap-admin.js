import bcrypt from "bcryptjs";
import { z } from "zod";
import { database, transaction } from "./db.js";
const email = z.email().parse(process.env.ADMIN_EMAIL).toLowerCase();
const password = process.env.ADMIN_PASSWORD;
if (!password || password.length < 12 || Buffer.byteLength(password) > 72)
  throw new Error(
    "Set ADMIN_PASSWORD with at least 12 characters and at most 72 bytes",
  );
const pool = database();
try {
  const hash = await bcrypt.hash(password, 12);
  await transaction(pool, async (db) => {
    const result = await db.query(
      "INSERT INTO users(name,email,password,role,verification) VALUES($1,$2,$3,'admin','approved') RETURNING id",
      [process.env.ADMIN_NAME || "Campus Administrator", email, hash],
    );
    await db.query("INSERT INTO profiles(user_id) VALUES($1)", [
      result.rows[0].id,
    ]);
  });
  console.log("Administrator created");
} finally {
  await pool.end();
}
