import express from "express";
import cors from "cors";
import helmet from "helmet";
import { ZodError } from "zod";
import { auth } from "./auth.js";
import { profiles } from "./profiles.js";
import { mentorship } from "./mentorship.js";
import { knowledge } from "./knowledge.js";
import { admin } from "./admin.js";

export function createApp(
  pool,
  { secret, origin = "http://localhost:5173", trustProxy = false } = {},
) {
  if (!secret || secret.length < 32)
    throw new Error("JWT_SECRET requires at least 32 characters");
  const app = express();
  app.disable("x-powered-by");
  if (trustProxy) app.set("trust proxy", 1);
  app.use(
    helmet(),
    cors({ origin: origin.split(",").map((x) => x.trim()) }),
    express.json({ limit: "64kb" }),
  );
  app.get("/api/health", async (req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ status: "ok" });
    } catch {
      res.status(503).json({ error: "Database unavailable" });
    }
  });
  const security = auth(pool, secret);
  app.use("/api/auth", security.api);
  app.use("/api", security.authenticate);
  app.use("/api", profiles(pool));
  app.use("/api/mentorship", mentorship(pool));
  app.use("/api/knowledge", knowledge(pool));
  app.use("/api/admin", admin(pool));
  app.use((req, res) =>
    res.status(404).json({ error: "Endpoint unavailable" }),
  );
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof ZodError)
      return res
        .status(422)
        .json({
          error: error.issues
            .map((issue) => issue.path.join(".") + ": " + issue.message)
            .join(" • "),
        });
    if (error.code === "23505")
      return res
        .status(409)
        .json({ error: "A matching record already exists" });
    const status = error.status || 500;
    if (status === 500) console.error(error);
    res
      .status(status)
      .json({
        error: status < 500 ? error.message : "Unexpected server error",
      });
  });
  return app;
}
