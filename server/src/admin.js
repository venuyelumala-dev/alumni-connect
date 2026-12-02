import { Router } from "express";
import { z } from "zod";
import { transaction } from "./db.js";
import { profile } from "./profiles.js";
import { body, fail, id, page, roles, row, rows } from "./http.js";

export function admin(pool) {
  const api = Router();
  api.use(roles("admin"));
  api.get("/stats", async (req, res) =>
    res.json(
      await row(
        pool,
        `SELECT
    (SELECT count(*)::int FROM users WHERE role='student') AS students,
    (SELECT count(*)::int FROM users WHERE role='alumni' AND verification='approved') AS verified_alumni,
    (SELECT count(*)::int FROM users WHERE role='alumni' AND verification='pending') AS pending_alumni,
    (SELECT count(*)::int FROM mentorships) AS mentorship_requests,
    (SELECT count(*)::int FROM sessions WHERE status='completed') AS completed_sessions,
    (SELECT count(*)::int FROM content WHERE kind='bulletin' AND NOT hidden) AS bulletin_posts,
    (SELECT count(*)::int FROM content WHERE kind='resource' AND NOT hidden) AS resources`,
      ),
    ),
  );
  api.get("/users", async (req, res) =>
    res.json(
      await rows(
        pool,
        `SELECT u.id,u.name,u.email,u.role,u.status,u.verification,p.graduation,p.branch,p.company,p.job,p.transition_status AS transition
    FROM users u JOIN profiles p ON p.user_id=u.id
    ORDER BY (p.transition_status='pending') DESC NULLS LAST,(u.role='alumni' AND u.verification='pending') DESC,u.id DESC LIMIT 50 OFFSET $1`,
        [(page(req) - 1) * 50],
      ),
    ),
  );
  api.patch("/users/:id", async (req, res) => {
    const target = id(req.params.id);
    const { action } = body(req, {
      action: z.enum([
        "verify",
        "reject",
        "graduate",
        "deny-transition",
        "suspend",
        "activate",
      ]),
    });
    await transaction(pool, async (db) => {
      const user = await row(
        db,
        "SELECT role,verification FROM users WHERE id=$1 FOR UPDATE",
        [target],
      );
      if (!user || user.role === "admin")
        fail(404, "Manageable account unavailable");
      if (action === "verify" || action === "reject") {
        if (user.role !== "alumni") fail(409, "Account is not alumni");
        await db.query("UPDATE users SET verification=$2 WHERE id=$1", [
          target,
          action === "verify" ? "approved" : "rejected",
        ]);
      } else if (action === "graduate" || action === "deny-transition") {
        const request = await row(
          db,
          "SELECT user_id FROM profiles WHERE user_id=$1 AND transition_status='pending' FOR UPDATE",
          [target],
        );
        const data = await profile(db, target);
        if (!request || user.role !== "student")
          fail(409, "No pending student transition");
        if (action === "graduate") {
          if (!data.graduation || data.graduation > new Date().getUTCFullYear())
            fail(409, "Student does not meet graduation eligibility");
          await db.query(
            "INSERT INTO profile_versions(user_id,snapshot) VALUES($1,$2)",
            [target, { ...data, role: "student" }],
          );
          await db.query(
            "UPDATE users SET role='alumni',verification='approved' WHERE id=$1",
            [target],
          );
        }
        await db.query("UPDATE profiles SET transition_status=$2 WHERE user_id=$1", [
          target,
          action === "graduate" ? "approved" : "rejected",
        ]);
      } else
        await db.query("UPDATE users SET status=$2 WHERE id=$1", [
          target,
          action === "suspend" ? "suspended" : "active",
        ]);
      await db.query(
        "INSERT INTO audit(actor,action,target) VALUES($1,$2,$3)",
        [req.user.id, action, target],
      );
    });
    res.sendStatus(204);
  });
  api.get("/content", async (req, res) =>
    res.json(
      await rows(
        pool,
        `SELECT c.id,c.title,c.kind,c.hidden,u.name,
    coalesce((SELECT json_agg(r.reason ORDER BY r.id) FROM reports r WHERE r.content_id=c.id AND NOT r.resolved),'[]') AS reports
    FROM content c LEFT JOIN users u ON u.id=c.author ORDER BY json_array_length(coalesce((SELECT json_agg(r.id) FROM reports r
    WHERE r.content_id=c.id AND NOT r.resolved),'[]')) DESC,c.id DESC LIMIT 50 OFFSET $1`,
        [(page(req) - 1) * 50],
      ),
    ),
  );
  api.patch("/content/:id", async (req, res) => {
    const target = id(req.params.id);
    const { hidden } = body(req, { hidden: z.boolean() });
    await transaction(pool, async (db) => {
      if (
        !(await row(
          db,
          "UPDATE content SET hidden=$2 WHERE id=$1 RETURNING id",
          [target, hidden],
        ))
      )
        fail(404, "Contribution unavailable");
      await db.query("UPDATE reports SET resolved=true WHERE content_id=$1", [
        target,
      ]);
      await db.query(
        "INSERT INTO audit(actor,action,target) VALUES($1,$2,$3)",
        [
          req.user.id,
          hidden ? "hide content" : "restore or retain content",
          target,
        ],
      );
    });
    res.sendStatus(204);
  });
  api.get("/audit", async (req, res) =>
    res.json(
      await rows(
        pool,
        "SELECT a.*,u.name FROM audit a LEFT JOIN users u ON u.id=a.actor ORDER BY a.id DESC LIMIT 50 OFFSET $1",
        [(page(req) - 1) * 50],
      ),
    ),
  );
  return api;
}
