import { performance } from "node:perf_hooks";
import { randomBytes, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import pg from "pg";
import request from "supertest";
import { createApp } from "../server/src/app.js";
import { schema } from "../server/src/db.js";

const connectionString = process.env.TEST_DATABASE_URL;
if (!connectionString)
  throw new Error("Set TEST_DATABASE_URL for an isolated benchmark schema");
const namespace = "benchmark_" + randomUUID().replaceAll("-", "");
const root = new pg.Pool({ connectionString });
const pool = new pg.Pool({
  connectionString,
  options: "-c search_path=" + namespace,
});
const count = 40000;
const secret = randomBytes(32).toString("hex");
const searchSql = `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)
  SELECT id FROM content WHERE kind='bulletin' AND NOT hidden
  AND search @@ websearch_to_tsquery('simple','replication') ORDER BY id DESC LIMIT 12`;
const percentile = (sorted, fraction) =>
  Number(sorted[Math.ceil(sorted.length * fraction) - 1].toFixed(2));
async function timed(http, path, token) {
  for (let i = 0; i < 3; i++)
    await http
      .get(path)
      .set("Authorization", "Bearer " + token)
      .expect(200);
  const sample = [];
  for (let i = 0; i < 25; i++) {
    const started = performance.now();
    await http
      .get(path)
      .set("Authorization", "Bearer " + token)
      .expect(200);
    sample.push(performance.now() - started);
  }
  sample.sort((a, b) => a - b);
  return {
    requests: sample.length,
    median_ms: percentile(sample, 0.5),
    p95_ms: percentile(sample, 0.95),
  };
}
async function plan() {
  const result = await pool.query(searchSql);
  const data = result.rows[0]["QUERY PLAN"][0];
  function scan(node) {
    return [
      node["Node Type"] +
        (node["Index Name"] ? " (" + node["Index Name"] + ")" : ""),
      ...(node.Plans || []).flatMap(scan),
    ];
  }
  return {
    plan: scan(data.Plan),
    execution_ms: data["Execution Time"],
    planning_ms: data["Planning Time"],
  };
}
try {
  await root.query("CREATE SCHEMA " + namespace);
  await pool.query(await schema());
  await pool.query(`INSERT INTO users(name,email,password,role) VALUES ('Benchmark Student','sample@example.com','!disabled','student');
    INSERT INTO profiles(user_id) VALUES(1);
    INSERT INTO content(kind,title,category,summary) SELECT 'bulletin','Article '||n,
    'Backend Engineering', CASE WHEN n%1250=0 THEN 'replication patterns' ELSE 'query tuning' END
    FROM generate_series(1,${count}) n;
    ANALYZE content;`);
  const token = jwt.sign({}, secret, { subject: "1", algorithm: "HS256" });
  const http = request(createApp(pool, { secret }));
  await pool.query("DROP INDEX content_search");
  const withoutIndex = await plan();
  await pool.query("CREATE INDEX content_search ON content USING gin(search)");
  const withIndex = await plan();
  const version = (await pool.query("SHOW server_version")).rows[0]
    .server_version;
  const directory = await timed(http, "/api/alumni", token);
  const bulletin = await timed(
    http,
    "/api/knowledge/bulletin?q=replication",
    token,
  );
  console.log(
    JSON.stringify(
      {
        node: process.version,
        postgresql: version,
        rows: count,
        matching_rows: count / 1250,
        full_text_without_gin: withoutIndex,
        full_text_with_gin: withIndex,
        endpoint_bulletin_search: bulletin,
        endpoint_empty_directory: directory,
      },
      null,
      2,
    ),
  );
} finally {
  await pool.end();
  await root.query("DROP SCHEMA IF EXISTS " + namespace + " CASCADE");
  await root.end();
}
