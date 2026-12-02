import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { transaction } from "./db.js";
import {
  body,
  fail,
  id,
  keyword,
  list,
  optional,
  page,
  roles,
  row,
  rows,
  verified,
  word,
} from "./http.js";
import { rankMentors } from "../../shared/matching.js";

const fields = "p.user_id,p.branch,p.graduation,p.domain,p.goal,p.company,p.job,p.experience,p.interests,p.preferences,p.available,p.capacity,p.skills";
export const profile = (db, userId) =>
  row(db, "SELECT " + fields + " FROM profiles p WHERE user_id=$1", [userId]);
const eligible =
  "u.role='alumni' AND u.verification='approved' AND u.status='active'";

export function profiles(pool) {
  const api = Router();
  api.get("/me", async (req, res) => {
    const uid = req.user.id;
    const [data, history, milestones, transition, contributions] =
      await Promise.all([
        profile(pool, uid),
        rows(
          pool,
          "SELECT * FROM profile_versions WHERE user_id=$1 ORDER BY id DESC LIMIT 30",
          [uid],
        ),
        rows(
          pool,
          "SELECT * FROM milestones WHERE user_id=$1 ORDER BY day DESC",
          [uid],
        ),
        row(pool, "SELECT transition_status AS status FROM profiles WHERE user_id=$1 AND transition_status IS NOT NULL", [uid]),
        rows(
          pool,
          "SELECT id,kind,title,hidden FROM content WHERE author=$1 ORDER BY id DESC",
          [uid],
        ),
      ]);
    res.json({
      user: req.user,
      profile: data,
      history,
      milestones,
      transition,
      contributions,
    });
  });
  api.put("/me", async (req, res) => {
    const input = body(req, {
      name: word(100),
      branch: optional(),
      graduation: z.number().int().min(1950).max(2200).nullable(),
      domain: optional(),
      goal: optional(600),
      company: optional(),
      job: optional(),
      experience: z.number().int().min(0).max(70).default(0),
      interests: list,
      preferences: list,
      skills: list,
      available: z.boolean().default(false),
      capacity: z.number().int().min(1).max(30).default(3),
    });
    const uid = req.user.id;
    const updated = await transaction(pool, async (db) => {
      const account = await row(
        db,
        "SELECT name,role FROM users WHERE id=$1 FOR UPDATE",
        [uid],
      );
      const previous = await profile(db, uid);
      await db.query(
        "INSERT INTO profile_versions(user_id,snapshot) VALUES($1,$2)",
        [uid, { ...previous, ...account }],
      );
      await db.query("UPDATE users SET name=$2 WHERE id=$1", [uid, input.name]);
      const alumni = account.role === "alumni";
      await db.query(
        "UPDATE profiles SET branch=$2,graduation=$3,domain=$4,goal=$5,company=$6,job=$7,experience=$8,interests=$9,preferences=$10,available=$11,capacity=$12,skills=$13 WHERE user_id=$1",
        [
          uid,
          input.branch,
          input.graduation,
          input.domain,
          input.goal,
          alumni ? input.company : "",
          alumni ? input.job : "",
          alumni ? input.experience : 0,
          input.interests,
          input.preferences,
          alumni && input.available,
          input.capacity,
          [...input.skills].sort(),
        ],
      );
      return profile(db, uid);
    });
    res.json(updated);
  });
  api.delete("/me", roles("student", "alumni"), async (req, res) => {
    const { password, retainContent } = body(req, {
      password: z
        .string()
        .min(1)
        .refine((value) => Buffer.byteLength(value) <= 72),
      retainContent: z.boolean().default(false),
    });
    await transaction(pool, async (db) => {
      const account = await row(
        db,
        "SELECT password FROM users WHERE id=$1 FOR UPDATE",
        [req.user.id],
      );
      if (!account || !(await bcrypt.compare(password, account.password)))
        fail(403, "Password confirmation failed");
      if (!retainContent)
        await db.query("DELETE FROM content WHERE author=$1", [req.user.id]);
      else
        await db.query("DELETE FROM content WHERE author=$1 AND hidden", [
          req.user.id,
        ]);
      await db.query("DELETE FROM users WHERE id=$1", [req.user.id]);
    });
    res.sendStatus(204);
  });
  api.post("/me/milestones", verified, async (req, res) => {
    const input = body(req, { title: word(), day: z.iso.date() });
    res
      .status(201)
      .json(
        await row(
          pool,
          "INSERT INTO milestones(user_id,title,day) VALUES($1,$2,$3) RETURNING *",
          [req.user.id, input.title, input.day],
        ),
      );
  });
  api.delete("/me/milestones/:id", verified, async (req, res) => {
    await pool.query("DELETE FROM milestones WHERE user_id=$1 AND id=$2", [
      req.user.id,
      id(req.params.id),
    ]);
    res.sendStatus(204);
  });
  api.post("/me/transition", roles("student"), async (req, res) => {
    const saved = await transaction(pool, async (db) => {
      const user = await row(
        db,
        "SELECT role FROM users WHERE id=$1 FOR UPDATE",
        [req.user.id],
      );
      const data = await profile(db, req.user.id);
      if (
        user.role !== "student" ||
        !data.graduation ||
        data.graduation > new Date().getUTCFullYear()
      )
        fail(409, "Set an eligible graduation year first");
      const item = await row(
        db,
        "UPDATE profiles SET transition_status='pending' WHERE user_id=$1 AND (transition_status IS NULL OR transition_status='rejected') RETURNING user_id,transition_status AS status",
        [req.user.id],
      );
      if (!item) fail(409, "Transition already requested");
      return item;
    });
    res.status(201).json(saved);
  });
  api.get("/alumni", async (req, res) => {
    const current = page(req);
    const search = keyword(req);
    const branch = optional().parse(req.query.branch);
    const graduation = req.query.graduation ? id(req.query.graduation) : null;
    const found = await rows(
      pool,
      "SELECT u.name," +
        fields +
        " FROM users u JOIN profiles p ON p.user_id=u.id WHERE " +
        eligible +
        " AND ($1='' OR strpos(lower(concat_ws(' ',u.name,p.company,p.domain,p.job)),lower($1))>0 OR EXISTS(SELECT 1 FROM unnest(p.skills) skill WHERE strpos(skill,lower($1))>0)) AND ($2='' OR lower(p.branch)=lower($2)) AND ($3::int IS NULL OR p.graduation=$3) ORDER BY u.name,u.id LIMIT 13 OFFSET $4",
      [search, branch, graduation, (current - 1) * 12],
    );
    res.json({ items: found.slice(0, 12), more: found.length > 12 });
  });
  api.get("/alumni/recommendations", roles("student"), async (req, res) => {
    const student = await profile(pool, req.user.id);
    const mentors = await rows(
      pool,
      "SELECT u.name," +
        fields +
        " , counts.active_count FROM users u JOIN profiles p ON p.user_id=u.id CROSS JOIN LATERAL (SELECT count(*)::int AS active_count FROM mentorships WHERE mentor=u.id AND status IN ('accepted','scheduled')) counts WHERE " +
        eligible +
        " AND p.available AND counts.active_count<p.capacity",
      [],
    );
    res.json(rankMentors(student, mentors).slice(0, 24));
  });
  api.get("/alumni/:id", async (req, res) => {
    const uid = id(req.params.id);
    const data = await row(
      pool,
      "SELECT u.name," +
        fields +
        " FROM users u JOIN profiles p ON p.user_id=u.id WHERE " +
        eligible +
        " AND u.id=$1",
      [uid],
    );
    if (!data) fail(404, "Mentor profile unavailable");
    res.json({
      ...data,
      milestones: await rows(
        pool,
        "SELECT title,day FROM milestones WHERE user_id=$1 ORDER BY day DESC",
        [uid],
      ),
      contributions: await rows(
        pool,
        "SELECT id,title,kind FROM content WHERE author=$1 AND NOT hidden ORDER BY id DESC",
        [uid],
      ),
    });
  });
  return api;
}
