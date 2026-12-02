import bcrypt from "bcryptjs";
import { database, transaction } from "../server/src/db.js";
const password = process.env.DEMO_PASSWORD;
if (!password || password.length < 10 || Buffer.byteLength(password) > 72)
  throw new Error("Set DEMO_PASSWORD (10+ characters, at most 72 bytes)");
if (
  process.env.NODE_ENV === "production" &&
  process.env.ALLOW_DEMO_SEED !== "1"
)
  throw new Error("Demo seeding is disabled in production");
const pool = database();
const hash = await bcrypt.hash(password, 12);
const accounts = [
  [
    "Aarav Mehta",
    "student",
    "student",
    "Computer Science",
    "Backend Engineering",
    "",
    "",
    0,
    ["javascript", "postgresql", "node.js"],
  ],
  [
    "Isha Rao",
    "isha",
    "student",
    "Information Technology",
    "Frontend Development",
    "",
    "",
    0,
    ["react", "javascript"],
  ],
  [
    "Priya Sharma",
    "alumni",
    "alumni",
    "Computer Science",
    "Backend Engineering",
    "Northstar Labs",
    "Backend Engineer",
    7,
    ["javascript", "node.js", "postgresql"],
  ],
  [
    "Daniel Kim",
    "daniel",
    "alumni",
    "Information Technology",
    "Frontend Development",
    "Pixel Works",
    "Frontend Engineer",
    6,
    ["react", "css", "javascript"],
  ],
  [
    "Maya Patel",
    "maya",
    "alumni",
    "Computer Science",
    "Cloud Computing",
    "Meridian Systems",
    "Cloud Engineer",
    9,
    ["linux", "terraform", "postgresql"],
  ],
  [
    "Nina Bose",
    "pending",
    "alumni",
    "Electronics",
    "Data Engineering",
    "Juniper Data",
    "Data Engineer",
    4,
    ["python", "sql"],
  ],
  ["Campus Administrator", "admin", "admin", "", "", "", "", 0, []],
];
try {
  await transaction(pool, async (db) => {
    const ids = {};
    for (const [
      name,
      key,
      role,
      branch,
      domain,
      company,
      job,
      experience,
      skills,
    ] of accounts) {
      const address = key + "@alumniconnect.example";
      const check = await db.query("SELECT id FROM users WHERE email=$1", [
        address,
      ]);
      if (check.rowCount) {
        ids[key] = check.rows[0].id;
        continue;
      }
      const {
        rows: [user],
      } = await db.query(
        "INSERT INTO users(name,email,password,role,verification) VALUES($1,$2,$3,$4,$5) RETURNING id",
        [name, address, hash, role, key === "pending" ? "pending" : "approved"],
      );
      ids[key] = user.id;
      await db.query(
        "INSERT INTO profiles(user_id,branch,domain,company,job,experience,graduation,available,preferences,skills) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        [
          user.id,
          branch,
          domain,
          company,
          job,
          experience,
          role === "alumni" ? 2020 : new Date().getUTCFullYear(),
          role === "alumni",
          ["portfolio reviews"],
          [...skills].sort(),
        ],
      );
    }
    const marker = await db.query(
      "SELECT id FROM content WHERE author=$1 AND title=$2",
      [ids.alumni, "How I prepare for backend interviews"],
    );
    if (marker.rowCount) return;
    for (const key of ["alumni", "daniel", "maya"])
      await db.query(
        "INSERT INTO slots(mentor,starts_at) SELECT $1,date_trunc('day',now())+day*interval '1 day'+interval '12 hours' FROM generate_series(1,4) day ON CONFLICT DO NOTHING",
        [ids[key]],
      );
    await db.query(
      `INSERT INTO content(author,kind,title,category,summary,body,matters,action)
      VALUES($1,'bulletin','How I prepare for backend interviews','Backend Engineering','A practical interview checklist for your first backend role.',
      'Build an API with pagination and write down the tradeoffs you made. Practice explaining database constraints before discussing caching.',
      'Clear tradeoff explanations show how you reason about production systems.','Build a small API and explain one data integrity decision.')`,
      [ids.alumni],
    );
    await db.query(
      `INSERT INTO content(author,kind,title,category,summary,url,resource_type)
      VALUES($1,'resource','PostgreSQL fundamentals','Backend Engineering','Read the official tutorial and practice joins with a small dataset.','https://www.postgresql.org/docs/current/tutorial.html','Reference')`,
      [ids.alumni],
    );
    const {
      rows: [request],
    } = await db.query(
      "INSERT INTO mentorships(student,mentor,note,status) VALUES($1,$2,'I would love a review of my first React portfolio.','accepted') ON CONFLICT DO NOTHING RETURNING id",
      [ids.isha, ids.daniel],
    );
    if (request)
      await db.query(
        "INSERT INTO tasks(mentorship_id,title) VALUES($1,'Send a portfolio outline and one component for review')",
        [request.id],
      );
    await db.query(
      "INSERT INTO milestones(user_id,title,day) VALUES($1,'Joined Northstar Labs as a backend engineer','2022-07-01')",
      [ids.alumni],
    );
  });
  console.log("Fictional demo accounts and content are ready");
} finally {
  await pool.end();
}
