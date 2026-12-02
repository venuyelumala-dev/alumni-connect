import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import bcrypt from "bcryptjs";
import request from "supertest";
import { createApp } from "../src/app.js";
import { schema } from "../src/db.js";
import { rankMentors } from "../../shared/matching.js";

const password = randomBytes(24).toString("hex");
const connectionString = process.env.TEST_DATABASE_URL;
const namespace = "alumni_test_" + process.pid;
let pool,
  root,
  http,
  mentor,
  student,
  second,
  outsider,
  admin,
  pending,
  mentorship,
  slot,
  bulletin,
  resource;

before(async () => {
  if (!connectionString) return;
  root = new pg.Pool({ connectionString });
  await root.query("CREATE SCHEMA " + namespace);
  pool = new pg.Pool({
    connectionString,
    options: "-c search_path=" + namespace,
  });
  await pool.query(await schema());
  http = request(
    createApp(pool, { secret: randomBytes(32).toString("hex") }),
  );
  const hash = await bcrypt.hash(password, 12);
  const {
    rows: [account],
  } = await pool.query(
    "INSERT INTO users(name,email,password,role,verification) VALUES('Test Admin','admin@example.com',$1,'admin','approved') RETURNING id",
    [hash],
  );
  await pool.query("INSERT INTO profiles(user_id) VALUES($1)", [account.id]);
  admin = (
    await http
      .post("/api/auth/login")
      .send({ email: "admin@example.com", password })
      .expect(200)
  ).body;
});
after(async () => {
  if (!root) return;
  await pool?.end();
  await root.query("DROP SCHEMA IF EXISTS " + namespace + " CASCADE");
  await root.end();
});
const integration = (name, fn) =>
  test(
    name,
    {
      skip:
        !connectionString &&
        "Set TEST_DATABASE_URL for PostgreSQL integration tests",
    },
    fn,
  );
const call = (actor, verb, path, payload) => {
  const query = http[verb]("/api" + path);
  if (actor) query.set("Authorization", "Bearer " + actor.token);
  return payload === undefined ? query : query.send(payload);
};
async function register(key, role = "student") {
  return (
    await call(null, "post", "/auth/register", {
      name: key,
      email: key + "@example.com",
      password,
      role,
    }).expect(201)
  ).body;
}
const profile = {
  name: "Sample",
  branch: "Computer Science",
  graduation: new Date().getUTCFullYear(),
  domain: "Backend Engineering",
  goal: "backend",
  skills: ["JavaScript", "PostgreSQL"],
  preferences: ["portfolio review"],
  interests: ["APIs"],
};
const post = {
  title: "PostgreSQL interview lab",
  category: "Backend Engineering",
  summary: "Practice SQL joins.",
  body: "Try grouping results.",
  matters: "Practice joins.",
  action: "Build a query.",
  tags: ["databases"],
};
const learning = {
  title: "SQL learning path",
  category: "Backend Engineering",
  summary: "Practice SQL joins.",
  url: "https://www.postgresql.org/",
  resource_type: "Reference",
  tags: ["databases"],
};

test("matching ranks normalized skill and career overlap, excludes unavailable and full mentors, and breaks ties by ID", () => {
  const candidate = {
    skills: ["javascript", "postgresql"],
    interests: ["apis"],
    domain: "Backend Engineering",
    experience: 8,
    preferences: ["portfolio review"],
    available: true,
    capacity: 3,
    active_count: 1,
  };
  const studentInput = {
    ...profile,
    interests: ["apis"],
    skills: ["javascript", "postgresql"],
  };
  const scores = rankMentors(studentInput, [
    { ...candidate, user_id: 3 },
    { ...candidate, user_id: 2 },
    { ...candidate, user_id: 4, available: false },
    { ...candidate, user_id: 5, active_count: 3 },
    { ...candidate, user_id: 6, skills: [], domain: "Frontend" },
  ]);
  assert.deepEqual(
    scores.map((m) => m.user_id),
    [2, 3, 6],
  );
  assert.ok(scores[0].score > scores[2].score);
  assert.match(scores[0].explanation, /javascript/);
});
test("matching works with empty profiles and no candidates", () => {
  const empty = { skills: [], interests: [], preferences: [] };
  assert.equal(
    rankMentors(empty, [
      {
        ...empty,
        user_id: 1,
        available: true,
        capacity: 1,
        active_count: 0,
        experience: 4,
      },
    ])[0].score,
    0,
  );
  assert.deepEqual(rankMentors(empty, []), []);
});
integration(
  "registration, login, validation, and role enforcement",
  async () => {
    await call(null, "get", "/health").expect(200);
    await call(null, "get", "/me").expect(401);
    await call(null, "post", "/auth/register", {
      name: "Bad Admin",
      email: "bad@example.com",
      password,
      role: "admin",
    }).expect(422);
    student = await register("student");
    second = await register("second");
    outsider = await register("outsider");
    mentor = await register("mentor", "alumni");
    pending = await register("pending", "alumni");
    await call(null, "post", "/auth/login", {
      email: "student@example.com",
      password,
    }).expect(200);
    await call(null, "post", "/auth/login", {
      email: "student@example.com",
      password: randomBytes(24).toString("hex"),
    }).expect(401);
    await call(student, "get", "/admin/stats").expect(403);
    await call(pending, "post", "/knowledge/bulletin", post).expect(403);
  },
);
integration(
  "profile snapshots, alumni verification, and personalized database recommendations",
  async () => {
    await call(student, "put", "/me", profile).expect(200);
    await call(second, "put", "/me", {
      ...profile,
      name: "Another Student",
      skills: ["React"],
      domain: "Frontend",
    }).expect(200);
    await call(mentor, "put", "/me", {
      ...profile,
      name: "Verified Mentor",
      available: true,
      experience: 8,
    }).expect(200);
    await call(pending, "put", "/me", {
      ...profile,
      name: "Pending Mentor",
      available: true,
      experience: 10,
    }).expect(200);
    await call(admin, "patch", "/admin/users/" + mentor.user.id, {
      action: "verify",
    }).expect(204);
    await call(student, "get", "/alumni/" + pending.user.id).expect(404);
    const matched = (
      await call(student, "get", "/alumni/recommendations").expect(200)
    ).body;
    assert.deepEqual(
      matched.map((m) => m.user_id),
      [mentor.user.id],
    );
    assert.match(matched[0].explanation, /postgresql/);
    const another = (
      await call(second, "get", "/alumni/recommendations").expect(200)
    ).body;
    assert.ok(matched[0].score > another[0].score);
    const saved = (await call(student, "get", "/me").expect(200)).body;
    assert.equal(saved.history.length, 1);
    assert.equal(saved.history[0].snapshot.name, "student");
    await call(outsider, "put", "/alumni/" + mentor.user.id, profile).expect(
      404,
    );
  },
);
integration(
  "two accepted students race for one slot, then exchange messages and track progress",
  async () => {
    const create = async (actor) =>
      (
        await call(actor, "post", "/mentorship", {
          mentor: mentor.user.id,
          note: "Please review my portfolio.",
        }).expect(201)
      ).body;
    const first = await create(student);
    const other = await create(second);
    await call(student, "post", "/mentorship", {
      mentor: mentor.user.id,
      note: "Duplicate.",
    }).expect(409);
    for (const item of [first, other])
      await call(mentor, "patch", "/mentorship/" + item.id, {
        status: "accepted",
      }).expect(200);
    await call(mentor, "patch", "/mentorship/" + first.id, {
      status: "rejected",
    }).expect(409);
    slot = (
      await call(mentor, "post", "/mentorship/availability", {
        startsAt: new Date(Date.now() + 86400000).toISOString(),
      }).expect(201)
    ).body;
    await call(outsider, "post", "/mentorship/" + first.id + "/sessions", {
      slotId: slot.id,
    }).expect(404);
    await call(mentor, "post", "/mentorship/" + first.id + "/sessions", {
      slotId: slot.id,
    }).expect(403);
    await call(student, "post", "/mentorship/" + first.id + "/sessions", {
      slotId: slot.id + 500,
    }).expect(409);
    const attempts = await Promise.all(
      [
        [student, first],
        [second, other],
      ].map(([actor, item]) =>
        call(actor, "post", "/mentorship/" + item.id + "/sessions", {
          slotId: slot.id,
        }),
      ),
    );
    assert.deepEqual(attempts.map((r) => r.status).sort(), [201, 409]);
    assert.equal(
      (
        await pool.query(
          "SELECT count(*)::int AS n FROM sessions WHERE slot_id=$1",
          [slot.id],
        )
      ).rows[0].n,
      1,
    );
    const won =
      attempts[0].status === 201
        ? { actor: student, item: first }
        : { actor: second, item: other };
    mentorship = won.item;
    const path = "/mentorship/" + mentorship.id;
    await call(won.actor, "post", path + "/sessions", {
      slotId: slot.id,
    }).expect(409);
    await call(won.actor, "post", path + "/messages", {
      message: "Here is my project outline.",
    }).expect(201);
    await call(mentor, "post", path + "/messages", {
      message: "Thanks, I will review it.",
    }).expect(201);
    const task = (
      await call(mentor, "post", path + "/tasks", {
        title: "Create a schema diagram",
      }).expect(201)
    ).body;
    await call(won.actor, "patch", path + "/tasks/" + task.id, {
      done: true,
    }).expect(200);
    await call(mentor, "patch", path + "/tasks/" + task.id, {
      feedback: "Nice work",
    }).expect(200);
    await call(outsider, "get", path).expect(404);
    await call(mentor, "patch", path, { status: "completed" }).expect(200);
    const detail = (await call(mentor, "get", path).expect(200)).body;
    assert.equal(detail.messages.length, 2);
    assert.equal(detail.tasks[0].done, true);
    assert.equal(detail.tasks[0].feedback, "Nice work");
    assert.equal(detail.sessions[0].status, "completed");
    await call(mentor, "patch", path, { status: "cancelled" }).expect(409);
  },
);
integration(
  "knowledge publishing, search, filtering, pagination, ownership and moderation",
  async () => {
    bulletin = (
      await call(mentor, "post", "/knowledge/bulletin", post).expect(201)
    ).body;
    resource = (
      await call(mentor, "post", "/knowledge/resource", learning).expect(201)
    ).body;
    await call(
      mentor,
      "put",
      "/knowledge/bulletin/" + bulletin.id,
      post,
    ).expect(200);
    await call(mentor, "post", "/knowledge/resource", {
      ...learning,
      url: "javascript:alert(1)",
    }).expect(422);
    const found = (
      await call(
        student,
        "get",
        "/knowledge/bulletin?q=postgresql&category=Backend%20Engineering",
      ).expect(200)
    ).body;
    assert.equal(found.items[0].id, bulletin.id);
    assert.equal(
      (await call(student, "get", "/knowledge/resource?q=SQL").expect(200)).body
        .items[0].id,
      resource.id,
    );
    assert.equal(
      (
        await call(
          student,
          "get",
          "/knowledge/bulletin?category=Cloud%20Computing",
        ).expect(200)
      ).body.items.length,
      0,
    );
    assert.equal(
      (await call(student, "get", "/knowledge/bulletin?page=2").expect(200))
        .body.items.length,
      0,
    );
    await call(admin, "patch", "/admin/users/" + pending.user.id, {
      action: "verify",
    }).expect(204);
    await call(
      pending,
      "put",
      "/knowledge/bulletin/" + bulletin.id,
      post,
    ).expect(404);
    await call(
      student,
      "put",
      "/knowledge/resource/" + resource.id + "/bookmark",
      { saved: true },
    ).expect(204);
    assert.equal(
      (await call(student, "get", "/knowledge/bookmarks").expect(200)).body[0]
        .id,
      resource.id,
    );
    await call(
      student,
      "post",
      "/knowledge/bulletin/" + bulletin.id + "/report",
      { reason: "Check the source" },
    ).expect(204);
    assert.equal(
      (await call(admin, "get", "/admin/content").expect(200)).body[0]
        .reports[0],
      "Check the source",
    );
    await call(admin, "patch", "/admin/content/" + bulletin.id, {
      hidden: true,
    }).expect(204);
    await call(student, "get", "/knowledge/bulletin/" + bulletin.id).expect(
      404,
    );
    await call(admin, "patch", "/admin/content/" + bulletin.id, {
      hidden: false,
    }).expect(204);
    await call(student, "get", "/knowledge/bulletin/" + bulletin.id).expect(
      200,
    );
  },
);
integration(
  "graduation preserves user ID, skills, mentorship and bookmarks, with an audit trail",
  async () => {
    await call(student, "post", "/me/transition").expect(201);
    await call(student, "post", "/me/transition").expect(409);
    await call(admin, "patch", "/admin/users/" + student.user.id, {
      action: "graduate",
    }).expect(204);
    const current = (await call(student, "get", "/me").expect(200)).body;
    assert.equal(current.user.id, student.user.id);
    assert.equal(current.user.role, "alumni");
    assert.deepEqual(current.profile.skills, ["javascript", "postgresql"]);
    assert.equal(current.history.length, 2);
    assert.equal(
      (await call(student, "get", "/mentorship").expect(200)).body.length,
      1,
    );
    assert.equal(
      (await call(student, "get", "/knowledge/bookmarks").expect(200)).body
        .length,
      1,
    );
    const stats = (await call(admin, "get", "/admin/stats").expect(200)).body;
    assert.equal(stats.verified_alumni, 3);
    assert.equal(stats.completed_sessions, 1);
    assert.equal(
      (await call(admin, "get", "/admin/audit").expect(200)).body[0].action,
      "graduate",
    );
  },
);
integration(
  "account deletion can retain visible content with no author attribution",
  async () => {
    await call(mentor, "delete", "/me", {
      password,
      retainContent: true,
    }).expect(204);
    await call(mentor, "get", "/me").expect(401);
    const retained = (
      await call(second, "get", "/knowledge/resource/" + resource.id).expect(
        200,
      )
    ).body;
    assert.equal(retained.contributor, null);
    assert.equal(retained.author, null);
  },
);
