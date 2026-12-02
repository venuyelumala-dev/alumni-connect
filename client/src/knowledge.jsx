import React, { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Action, api, Field, Form, Load, Pager, split, useLoad } from "./api";
import { Empty, Heading, Tags } from "./profiles";

const categories = [
  "Software Development",
  "Backend Engineering",
  "Frontend Development",
  "Data Structures & Algorithms",
  "Artificial Intelligence",
  "Cloud Computing",
  "Cybersecurity",
  "Internship Preparation",
  "Placement Experiences",
  "Industry Trends",
  "Career Advice",
];
const types = [
  "PDF",
  "Reference",
  "GitHub",
  "Article",
  "Interview",
  "Roadmap",
  "Project",
];
const pathFor = (item) => "/knowledge/" + item.kind + "/" + item.id;

function ContentCard({ item }) {
  return (
    <article className="card">
      <span className="badge">{item.category}</span>
      <h3>
        <Link to={pathFor(item)}>{item.title}</Link>
      </h3>
      <p>{item.summary}</p>
      <Tags items={item.tags} />
      <p className="muted">
        {item.contributor || "Former contributor"} ·{" "}
        {String(item.created_at).slice(0, 10)}
      </p>
      <Link className="text-link" to={pathFor(item)}>
        Read {item.kind === "bulletin" ? "bulletin" : "resource"} →
      </Link>
    </article>
  );
}
export function Knowledge({ user, bookmarks = false }) {
  const { kind } = useParams();
  const bulletin = kind === "bulletin";
  const [filters, setFilters] = useState({ q: "", category: "" });
  const [page, setPage] = useState(1);
  const path =
    "/knowledge/" +
    (bookmarks
      ? "bookmarks"
      : kind + "?" + new URLSearchParams({ ...filters, page }));
  const state = useLoad(path);
  return (
    <>
      <Heading
        title={
          bookmarks
            ? "Bookmarks"
            : bulletin
              ? "Technology bulletin"
              : "Learning resources"
        }
      >
        {bookmarks
          ? "Return to the contributions you saved."
          : bulletin
            ? "Practical insights and industry perspectives from alumni."
            : "Discover tutorials, roadmaps, and interview preparation materials."}
      </Heading>
      {!bookmarks && (
        <>
          <form
            className="filters"
            onSubmit={(event) => {
              event.preventDefault();
              const values = Object.fromEntries(
                new FormData(event.currentTarget),
              );
              setFilters({
                ...values,
                category:
                  values.category === "All categories" ? "" : values.category,
              });
              setPage(1);
            }}
          >
            <Field name="q" label="Search" placeholder="Search by keyword" />
            <Field
              name="category"
              label="Category"
              value="All categories"
              options={["All categories", ...categories]}
            />
            <button className="primary">Search</button>
          </form>
          {user.role === "alumni" && user.verification === "approved" && (
            <Link
              className="button primary section-link"
              to={"/knowledge/" + kind + "/new"}
            >
              Publish {bulletin ? "a bulletin" : "a resource"}
            </Link>
          )}
        </>
      )}
      <Load state={state}>
        {(data) => {
          const items = bookmarks ? data : data.items;
          return (
            <>
              {items.length ? (
                <div className="grid">
                  {items.map((item) => (
                    <ContentCard key={item.id} item={item} />
                  ))}
                </div>
              ) : (
                <Empty>
                  {bookmarks
                    ? "Your bookmarks will appear here."
                    : "No contributions match this search."}
                </Empty>
              )}
              {!bookmarks && (
                <Pager page={page} setPage={setPage} more={data.more} />
              )}
            </>
          );
        }}
      </Load>
    </>
  );
}
export function ContentDetails({ user }) {
  const { kind, id } = useParams();
  const navigate = useNavigate();
  const path = "/knowledge/" + kind + "/" + id;
  const state = useLoad(path);
  return (
    <Load state={state}>
      {(item) => (
        <>
          <Heading title={item.title}>
            {item.category} · {item.contributor || "Former contributor"}
          </Heading>
          <div className="split">
            <article className="card article">
              <p className="lead">{item.summary}</p>
              <p className="pre">{item.body}</p>
              {item.matters && (
                <>
                  <h2>Why it matters</h2>
                  <p className="pre">{item.matters}</p>
                </>
              )}
              {item.action && (
                <>
                  <h2>Recommended learning action</h2>
                  <p className="pre">{item.action}</p>
                </>
              )}
              <Tags items={item.tags} />
              {item.url && (
                <p>
                  <a
                    className="button primary"
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open {item.resource_type || "source"} ↗
                  </a>
                </p>
              )}
            </article>
            <section className="card">
              <h2>Contribution actions</h2>
              <div className="actions">
                {!item.hidden && (
                  <Action
                    onClick={async () => {
                      await api(path + "/bookmark", "PUT", {
                        saved: !item.saved,
                      });
                      state.reload();
                    }}
                  >
                    {item.saved ? "Remove bookmark" : "Bookmark"}
                  </Action>
                )}
                {item.author === user.id &&
                  user.verification === "approved" && (
                    <>
                      <Link className="button" to={path + "/edit"}>
                        Edit
                      </Link>
                      <Action
                        onClick={async () => {
                          if (window.confirm("Delete this contribution?")) {
                            await api(path, "DELETE");
                            navigate("/knowledge/" + kind);
                          }
                        }}
                      >
                        Delete
                      </Action>
                    </>
                  )}
              </div>
              {!item.hidden && (
                <Form
                  label="Submit report"
                  onDone={(f) => f.reset()}
                  onSubmit={(data) => api(path + "/report", "POST", data)}
                >
                  <Field
                    name="reason"
                    label="Report a concern"
                    maxLength={600}
                    required
                  />
                </Form>
              )}
            </section>
          </div>
        </>
      )}
    </Load>
  );
}
export function ContentEditor() {
  const { kind, id } = useParams();
  const path = "/knowledge/" + kind + (id ? "/" + id : "");
  const navigate = useNavigate();
  const state = useLoad(id ? path : null);
  const bulletin = kind === "bulletin";
  const editor = (item) => (
    <section className="card narrow">
      <Form
        label={id ? "Save changes" : "Publish contribution"}
        onSubmit={async (data) => {
          const saved = await api(path, id ? "PUT" : "POST", {
            ...data,
            tags: split(data.tags),
          });
          navigate("/knowledge/" + kind + "/" + saved.id);
        }}
      >
        <Field
          name="title"
          label="Title"
          value={item.title}
          required
          maxLength={160}
        />
        <Field
          name="category"
          label="Category"
          value={item.category || categories[0]}
          options={categories}
        />
        <Field
          name="summary"
          label="Summary"
          value={item.summary}
          required
          area
          maxLength={500}
        />
        <Field
          name="body"
          label={bulletin ? "Main content" : "Additional notes"}
          value={item.body}
          required={bulletin}
          area
          maxLength={16000}
        />
        {bulletin ? (
          <>
            <Field
              name="matters"
              label="Why it matters"
              value={item.matters}
              required
              area
              maxLength={1200}
            />
            <Field
              name="action"
              label="Recommended learning action"
              value={item.action}
              required
              area
              maxLength={1200}
            />
          </>
        ) : (
          <Field
            name="resource_type"
            label="Resource type"
            value={item.resource_type || types[0]}
            options={types}
          />
        )}
        <Field
          name="url"
          label={bulletin ? "Source URL (optional)" : "Resource URL"}
          value={item.url}
          type="url"
          required={!bulletin}
        />
        <Field
          name="tags"
          label="Tags (comma-separated)"
          value={item.tags?.join(", ")}
        />
      </Form>
    </section>
  );
  return (
    <>
      <Heading
        title={
          id
            ? "Edit contribution"
            : bulletin
              ? "Publish a bulletin"
              : "Share a resource"
        }
      />
      {id ? <Load state={state}>{editor}</Load> : editor({})}
    </>
  );
}
