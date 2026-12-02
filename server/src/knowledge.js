import { Router } from "express";
import { z } from "zod";
import {
  body,
  fail,
  group,
  id,
  keyword,
  list,
  optional,
  page,
  row,
  rows,
  verified,
  word,
} from "./http.js";

const kindOf = (value) => z.enum(["bulletin", "resource"]).parse(value);
const link = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return (
        ["https:", "http:"].includes(url.protocol) &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }, "Use a valid HTTP or HTTPS URL")
  .default("");
function contentInput(req, kind) {
  return body(req, {
    title: word(),
    category: word(80),
    summary: word(500),
    body: kind === "bulletin" ? word(16000) : optional(16000),
    matters: kind === "bulletin" ? word(1200) : optional(1200),
    action: kind === "bulletin" ? word(1200) : optional(1200),
    url:
      kind === "resource"
        ? link.refine(Boolean, "A resource link is required")
        : link,
    resource_type:
      kind === "resource"
        ? z.enum([
            "PDF",
            "Reference",
            "GitHub",
            "Article",
            "Interview",
            "Roadmap",
            "Project",
          ])
        : optional(),
    tags: list,
  });
}
const columns =
  "c.id,c.author,c.kind,c.title,c.category,c.summary,c.body,c.matters,c.action,c.url,c.resource_type,c.tags,c.created_at,c.hidden,u.name AS contributor";

export function knowledge(pool) {
  const api = Router();
  api.get("/bookmarks", async (req, res) =>
    res.json(
      await rows(
        pool,
        "SELECT " +
          columns +
          " FROM bookmarks b JOIN content c ON b.content_id=c.id LEFT JOIN users u ON c.author=u.id WHERE b.user_id=$1 AND NOT c.hidden ORDER BY c.id DESC",
        [req.user.id],
      ),
    ),
  );
  api.get("/:kind", async (req, res) => {
    const p = page(req);
    const found = await rows(
      pool,
      "SELECT " +
        columns +
        ", b.user_id IS NOT NULL AS saved FROM content c LEFT JOIN users u ON c.author=u.id " +
        "LEFT JOIN bookmarks b ON b.content_id=c.id AND b.user_id=$4 WHERE c.kind=$1 AND NOT c.hidden AND ($2='' OR lower(c.category)=lower($2)) AND ($3='' OR c.search @@ websearch_to_tsquery('simple',$3) OR c.tags @> ARRAY[lower($3)]) ORDER BY c.id DESC LIMIT 13 OFFSET $5",
      [
        kindOf(req.params.kind),
        group(req),
        keyword(req),
        req.user.id,
        (p - 1) * 12,
      ],
    );
    res.json({ items: found.slice(0, 12), more: found.length > 12 });
  });
  api.get("/:kind/:id", async (req, res) => {
    const item = await row(
      pool,
      "SELECT " +
        columns +
        ", b.user_id IS NOT NULL AS saved FROM content c LEFT JOIN users u ON c.author=u.id " +
        "LEFT JOIN bookmarks b ON b.content_id=c.id AND b.user_id=$3 WHERE c.kind=$1 AND c.id=$2 AND (NOT c.hidden OR c.author=$3 OR $4)",
      [
        kindOf(req.params.kind),
        id(req.params.id),
        req.user.id,
        req.user.role === "admin",
      ],
    );
    if (!item) fail(404, "Contribution unavailable");
    res.json(item);
  });
  api.post("/:kind", verified, async (req, res) => {
    const kind = kindOf(req.params.kind);
    const fields = contentInput(req, kind);
    res.status(201).json(
      await row(
        pool,
        `INSERT INTO content(author,kind,title,category,summary,body,matters,action,url,resource_type,tags)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [req.user.id, kind, ...Object.values(fields)],
      ),
    );
  });
  api.put("/:kind/:id", verified, async (req, res) => {
    const kind = kindOf(req.params.kind);
    const fields = contentInput(req, kind);
    const item = await row(
      pool,
      `UPDATE content SET title=$4,category=$5,summary=$6,body=$7,matters=$8,action=$9,url=$10,resource_type=$11,tags=$12
      WHERE author=$1 AND kind=$2 AND id=$3 RETURNING id`,
      [req.user.id, kind, id(req.params.id), ...Object.values(fields)],
    );
    if (!item) fail(404, "Contribution unavailable");
    res.json(item);
  });
  api.delete("/:kind/:id", verified, async (req, res) => {
    const item = await row(
      pool,
      "DELETE FROM content WHERE author=$1 AND kind=$2 AND id=$3 RETURNING id",
      [req.user.id, kindOf(req.params.kind), id(req.params.id)],
    );
    if (!item) fail(404, "Contribution unavailable");
    res.sendStatus(204);
  });
  api.put("/:kind/:id/bookmark", async (req, res) => {
    const { saved } = body(req, { saved: z.boolean() });
    const params = [req.user.id, id(req.params.id), kindOf(req.params.kind)];
    if (saved)
      await pool.query(
        "INSERT INTO bookmarks SELECT $1,id FROM content WHERE id=$2 AND kind=$3 AND NOT hidden ON CONFLICT DO NOTHING",
        params,
      );
    else
      await pool.query(
        "DELETE FROM bookmarks b USING content c WHERE b.user_id=$1 AND b.content_id=$2 AND c.id=b.content_id AND c.kind=$3",
        params,
      );
    res.sendStatus(204);
  });
  api.post("/:kind/:id/report", async (req, res) => {
    const { reason } = body(req, { reason: word(600) });
    await pool.query(
      "INSERT INTO reports(reporter,content_id,reason) SELECT $1,id,$4 FROM content WHERE id=$2 AND kind=$3 AND NOT hidden ON CONFLICT(reporter,content_id) DO UPDATE SET reason=excluded.reason,resolved=false",
      [req.user.id, id(req.params.id), kindOf(req.params.kind), reason],
    );
    res.sendStatus(204);
  });
  return api;
}
