import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { transaction } from "./db.js";
import { body, fail, row, word } from "./http.js";

const email = z
  .email()
  .max(254)
  .transform((value) => value.toLowerCase());
const password = z
  .string()
  .min(10)
  .refine(
    (value) => Buffer.byteLength(value) <= 72,
    "Password must fit within 72 bytes",
  );
export const publicUser = "id,name,email,role,status,verification";

export function auth(pool, secret) {
  const api = express.Router();
  const issue = (user) => ({
    user,
    token: jwt.sign({}, secret, {
      subject: String(user.id),
      expiresIn: "2h",
      algorithm: "HS256",
    }),
  });
  api.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 80,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      handler: (req, res) =>
        res.status(429).json({ error: "Too many attempts. Try again later." }),
    }),
  );
  api.post("/register", async (req, res) => {
    const values = body(req, {
      name: word(100),
      email,
      password,
      role: z.enum(["student", "alumni"]),
    });
    const hash = await bcrypt.hash(values.password, 12);
    const user = await transaction(pool, async (db) => {
      const account = await row(
        db,
        "INSERT INTO users(name,email,password,role) VALUES($1,$2,$3,$4) RETURNING " +
          publicUser,
        [values.name, values.email, hash, values.role],
      );
      await db.query("INSERT INTO profiles(user_id) VALUES($1)", [account.id]);
      return account;
    });
    res.status(201).json(issue(user));
  });
  api.post("/login", async (req, res) => {
    const input = body(req, { email, password });
    const account = await row(
      pool,
      "SELECT " + publicUser + ",password FROM users WHERE email=$1",
      [input.email],
    );
    const hash =
      account?.password ||
      "$2b$12$abcdefghijklmnopqrstuunWJmzj8Y8m3JyMHNYT/npk8yW8A5HM.";
    const valid = await bcrypt.compare(input.password, hash);
    if (!valid || account?.status !== "active")
      fail(401, "Invalid email or password");
    const { password: ignored, ...user } = account;
    res.json(issue(user));
  });
  const authenticate = async (req, res, next) => {
    let claims;
    try {
      const header = req.get("Authorization") || "";
      claims = jwt.verify(
        header.startsWith("Bearer ") ? header.slice(7) : "",
        secret,
        { algorithms: ["HS256"] },
      );
    } catch {
      fail(401, "Sign in to continue");
    }
    req.user = await row(
      pool,
      "SELECT " + publicUser + " FROM users WHERE id=$1 AND status='active'",
      [claims.sub],
    );
    if (!req.user) fail(401, "Account unavailable");
    next();
  };
  return { api, authenticate };
}
