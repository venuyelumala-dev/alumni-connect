import { createApp } from "../server/src/app.js";
import { database } from "../server/src/db.js";

let app;
export default function handler(req, res) {
  if (!process.env.DATABASE_URL || !process.env.JWT_SECRET) {
    return res.status(503).json({ error: "Database configuration pending" });
  }
  app ??= createApp(database(), {
    secret: process.env.JWT_SECRET,
    origin: process.env.FRONTEND_ORIGIN || "https://alumni-connect-campus-9b9518.vercel.app",
    trustProxy: true
  });
  const url = new URL(req.url, "http://localhost");
  const route = url.searchParams.get("__route");
  if (url.pathname === "/api/entry" && route) {
    url.pathname = "/api/" + route;
  }
  url.searchParams.delete("__route");
  req.url = url.pathname + url.search;
  return app(req, res);
}
