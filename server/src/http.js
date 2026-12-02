import { z } from "zod";

export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
export const row = async (db, query, values) =>
  (await db.query(query, values)).rows[0];
export const rows = async (db, query, values) =>
  (await db.query(query, values)).rows;
export const body = (req, shape) => z.object(shape).parse(req.body);
export const word = (max = 160) => z.string().trim().min(1).max(max);
export const optional = (max = 160) => z.string().trim().max(max).default("");
export const id = (value) =>
  z.coerce.number().int().positive().max(2147483647).parse(value);
export const page = (req) =>
  z.coerce
    .number()
    .int()
    .min(1)
    .max(10000)
    .parse(req.query.page ?? 1);
export const list = z
  .array(word(50))
  .max(30)
  .transform((items) => [...new Set(items.map((s) => s.toLowerCase()))])
  .default([]);
export const keyword = (req) =>
  z
    .string()
    .trim()
    .max(160)
    .parse(req.query.q ?? "");
export const group = (req) =>
  z
    .string()
    .trim()
    .max(160)
    .parse(req.query.category ?? "");
export function roles(...allowed) {
  return (req, res, next) =>
    allowed.includes(req.user.role)
      ? next()
      : fail(403, "This action requires a different account role");
}
export function verified(req, res, next) {
  if (req.user.role !== "alumni" || req.user.verification !== "approved")
    fail(403, "Verified alumni access required");
  next();
}
