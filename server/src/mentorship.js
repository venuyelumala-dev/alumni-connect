import { Router } from "express";
import { z } from "zod";
import { transaction } from "./db.js";
import {
  body,
  fail,
  id,
  roles,
  row,
  rows,
  verified,
  word,
  optional,
} from "./http.js";

async function member(db, req, lock = false) {
  const item = await row(
    db,
    "SELECT * FROM mentorships WHERE id=$1 AND (student=$2 OR mentor=$2)" +
      (lock ? " FOR UPDATE" : ""),
    [id(req.params.id), req.user.id],
  );
  if (!item) fail(404, "Mentorship unavailable");
  return item;
}
function connected(item) {
  if (
    !["accepted", "scheduled", "completed", "cancelled"].includes(item.status)
  )
    fail(409, "Mentorship has not been accepted");
}
export function mentorship(pool) {
  const api = Router();
  api.get("/", async (req, res) =>
    res.json(
      await rows(
        pool,
        `SELECT m.*,s.name AS student_name,a.name AS mentor_name
    FROM mentorships m JOIN users s ON m.student=s.id JOIN users a ON m.mentor=a.id WHERE $1 IN (m.student,m.mentor) ORDER BY m.id DESC`,
        [req.user.id],
      ),
    ),
  );
  api.post("/", roles("student"), async (req, res) => {
    const input = body(req, {
      mentor: z.number().int().positive(),
      note: word(1200),
    });
    const result = await row(
      pool,
      `INSERT INTO mentorships(student,mentor,note)
      SELECT $1,u.id,$3 FROM users u JOIN profiles p ON p.user_id=u.id
      WHERE u.id=$2 AND u.role='alumni' AND u.status='active' AND u.verification='approved' AND p.available
      AND (SELECT count(*) FROM mentorships WHERE mentor=u.id AND status IN ('accepted','scheduled')) < p.capacity RETURNING *`,
      [req.user.id, input.mentor, input.note],
    );
    if (!result) fail(409, "Mentor is unavailable");
    res.status(201).json(result);
  });
  api.get("/availability", verified, async (req, res) =>
    res.json(
      await rows(
        pool,
        `SELECT s.*, ss.status FROM slots s
    LEFT JOIN sessions ss ON s.id=ss.slot_id AND ss.status <> 'cancelled' WHERE mentor=$1 ORDER BY starts_at DESC LIMIT 100`,
        [req.user.id],
      ),
    ),
  );
  api.post("/availability", verified, async (req, res) => {
    const { startsAt } = body(req, {
      startsAt: z.iso.datetime({ offset: true }),
    });
    if (Date.parse(startsAt) <= Date.now()) fail(422, "Choose a future date");
    res
      .status(201)
      .json(
        await row(
          pool,
          "INSERT INTO slots(mentor,starts_at) VALUES($1,$2) RETURNING *",
          [req.user.id, startsAt],
        ),
      );
  });
  api.delete("/availability/:slot", verified, async (req, res) => {
    const removed = await transaction(pool, async (db) => {
      const slot = await row(
        db,
        "SELECT id FROM slots WHERE id=$1 AND mentor=$2 FOR UPDATE",
        [id(req.params.slot), req.user.id],
      );
      if (!slot) fail(404, "Slot unavailable");
      return row(
        db,
        "DELETE FROM slots WHERE id=$1 AND NOT EXISTS(SELECT 1 FROM sessions WHERE slot_id=$1) RETURNING id",
        [slot.id],
      );
    });
    if (!removed) fail(409, "This slot has session history");
    res.sendStatus(204);
  });
  api.get("/:id", async (req, res) => {
    const item = await member(pool, req);
    const allowed = ["accepted", "scheduled", "completed"].includes(
      item.status,
    );
    const [sessions, slots, messages, tasks] = await Promise.all([
      rows(
        pool,
        "SELECT ss.*,s.starts_at FROM sessions ss JOIN slots s ON s.id=ss.slot_id WHERE mentorship_id=$1 ORDER BY starts_at DESC",
        [item.id],
      ),
      allowed && item.status === "accepted"
        ? rows(
            pool,
            `SELECT s.* FROM slots s WHERE mentor=$1 AND starts_at>now()
        AND NOT EXISTS(SELECT 1 FROM sessions ss WHERE ss.slot_id=s.id AND status<>'cancelled') ORDER BY starts_at LIMIT 50`,
            [item.mentor],
          )
        : [],
      rows(
        pool,
        "SELECT * FROM (SELECT * FROM messages WHERE mentorship_id=$1 ORDER BY id DESC LIMIT 100) recent ORDER BY id",
        [item.id],
      ),
      rows(pool, "SELECT * FROM tasks WHERE mentorship_id=$1 ORDER BY id", [
        item.id,
      ]),
    ]);
    res.json({ item, sessions, slots, messages, tasks });
  });
  api.patch("/:id", verified, async (req, res) => {
    const { status } = body(req, {
      status: z.enum(["accepted", "rejected", "completed", "cancelled"]),
    });
    const result = await transaction(pool, async (db) => {
      await db.query("SELECT id FROM users WHERE id=$1 FOR UPDATE", [
        req.user.id,
      ]);
      const item = await member(db, req, true);
      if (item.mentor !== req.user.id)
        fail(403, "Only the connected mentor can change this status");
      const allowed = {
        pending: ["accepted", "rejected"],
        accepted: ["cancelled"],
        scheduled: ["completed", "cancelled"],
      };
      if (!allowed[item.status]?.includes(status))
        fail(409, "Invalid mentorship state change");
      if (status === "accepted") {
        const mentor = await row(
          db,
          `SELECT available,capacity,(SELECT count(*)::int FROM mentorships WHERE mentor=$1 AND status IN ('accepted','scheduled')) AS count FROM profiles WHERE user_id=$1`,
          [req.user.id],
        );
        if (!mentor.available || mentor.count >= mentor.capacity)
          fail(409, "Mentor capacity reached or availability disabled");
      }
      if (item.status === "scheduled")
        await db.query(
          "UPDATE sessions SET status=$2 WHERE mentorship_id=$1 AND status='scheduled'",
          [item.id, status],
        );
      return row(
        db,
        "UPDATE mentorships SET status=$2 WHERE id=$1 RETURNING *",
        [item.id, status],
      );
    });
    res.json(result);
  });
  api.post("/:id/sessions", async (req, res) => {
    const { slotId } = body(req, { slotId: z.number().int().positive() });
    const booking = await transaction(pool, async (db) => {
      const item = await member(db, req, true);
      if (item.student !== req.user.id)
        fail(403, "Only the connected student can book");
      if (item.status !== "accepted")
        fail(409, "Mentorship must be accepted before booking");
      const slot = await row(
        db,
        "SELECT id FROM slots WHERE id=$1 AND mentor=$2 AND starts_at>clock_timestamp() FOR UPDATE",
        [slotId, item.mentor],
      );
      if (!slot) fail(409, "Slot is unavailable");
      const session = await row(
        db,
        "INSERT INTO sessions(slot_id,mentorship_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING *",
        [slot.id, item.id],
      );
      if (!session) fail(409, "This slot has already been booked");
      await db.query("UPDATE mentorships SET status='scheduled' WHERE id=$1", [
        item.id,
      ]);
      return session;
    });
    res.status(201).json(booking);
  });
  api.post("/:id/messages", async (req, res) => {
    const item = await member(pool, req);
    connected(item);
    if (item.status === "cancelled")
      fail(409, "Cancelled mentorships are read-only");
    const input = body(req, { message: word(2000) });
    res
      .status(201)
      .json(
        await row(
          pool,
          "INSERT INTO messages(mentorship_id,sender,body) VALUES($1,$2,$3) RETURNING *",
          [item.id, req.user.id, input.message],
        ),
      );
  });
  api.post("/:id/tasks", verified, async (req, res) => {
    const item = await member(pool, req);
    connected(item);
    if (item.mentor !== req.user.id || item.status === "cancelled")
      fail(403, "Task assignment unavailable");
    const input = body(req, { title: word(300) });
    res
      .status(201)
      .json(
        await row(
          pool,
          "INSERT INTO tasks(mentorship_id,title) VALUES($1,$2) RETURNING *",
          [item.id, input.title],
        ),
      );
  });
  api.patch("/:id/tasks/:task", async (req, res) => {
    const item = await member(pool, req);
    connected(item);
    if (item.status === "cancelled")
      fail(409, "Cancelled mentorships are read-only");
    const key = [id(req.params.task), item.id];
    const result =
      item.student === req.user.id
        ? await row(
            pool,
            "UPDATE tasks SET done=$3 WHERE id=$1 AND mentorship_id=$2 RETURNING *",
            [...key, body(req, { done: z.boolean() }).done],
          )
        : await row(
            pool,
            "UPDATE tasks SET feedback=$3 WHERE id=$1 AND mentorship_id=$2 RETURNING *",
            [...key, body(req, { feedback: optional(1200) }).feedback],
          );
    if (!result) fail(404, "Task unavailable");
    res.json(result);
  });
  return api;
}
