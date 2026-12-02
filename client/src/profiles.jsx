import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Action,
  api,
  Field,
  Form,
  Load,
  Pager,
  setToken,
  split,
  useLoad,
} from "./api";
import { ArrowRight, BriefcaseBusiness, GraduationCap } from "lucide-react";

export function Heading({ title, children }) {
  return (
    <header className="page-heading">
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </header>
  );
}
export function Empty({ children }) {
  return <p className="empty">{children}</p>;
}
export function Avatar({ name }) {
  return (
    <span className="avatar">
      {name
        ?.split(" ")
        .slice(0, 2)
        .map((x) => x[0])
        .join("")}
    </span>
  );
}
export function Tags({ items = [] }) {
  return (
    <div className="tags">
      {items.map((item) => (
        <span key={item}>{item}</span>
      ))}
    </div>
  );
}
function MentorCard({ mentor }) {
  return (
    <article className="card mentor-card">
      <div className="person">
        <Avatar name={mentor.name} />
        <div>
          <h3>{mentor.name}</h3>
          <p>{mentor.job || mentor.domain || "Alumni mentor"}</p>
        </div>
      </div>
      <p className="subline">
        <BriefcaseBusiness size={15} />
        {mentor.company || "Independent"} · {mentor.experience} yrs experience
      </p>
      <Tags items={mentor.skills} />
      {mentor.score !== undefined && (
        <div className="match">
          <strong>{mentor.score}% match</strong>
          <p>{mentor.explanation}</p>
        </div>
      )}
      <Link className="text-link" to={"/alumni/" + mentor.user_id}>
        View profile <ArrowRight size={16} />
      </Link>
    </article>
  );
}
export function Directory({ recommended = false }) {
  const [filters, setFilters] = useState({ q: "", branch: "", graduation: "" });
  const [page, setPage] = useState(1);
  const state = useLoad(
    recommended
      ? "/alumni/recommendations"
      : "/alumni?" + new URLSearchParams({ ...filters, page }),
  );
  return (
    <>
      <Heading title={recommended ? "Mentor matches" : "Alumni directory"}>
        {recommended
          ? "Find verified alumni whose experience aligns with your goals."
          : "Explore verified alumni by field, skill, and graduation year."}
      </Heading>
      {!recommended && (
        <form
          className="filters"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setFilters(Object.fromEntries(new FormData(e.currentTarget)));
          }}
        >
          <Field
            name="q"
            label="Search"
            placeholder="Name, company, or skill"
          />
          <Field name="branch" label="Department" />
          <Field
            name="graduation"
            label="Graduation year"
            type="number"
            min="1950"
          />
          <button className="primary">Search</button>
        </form>
      )}
      <Load state={state}>
        {(data) => {
          const items = recommended ? data : data.items;
          return (
            <>
              {items.length ? (
                <div className="grid">
                  {items.map((mentor) => (
                    <MentorCard key={mentor.user_id} mentor={mentor} />
                  ))}
                </div>
              ) : (
                <Empty>
                  No mentors matched.{" "}
                  {recommended
                    ? "Update your profile to improve future matches."
                    : "Try a different search."}
                </Empty>
              )}
              {!recommended && (
                <Pager page={page} setPage={setPage} more={data.more} />
              )}
            </>
          );
        }}
      </Load>
    </>
  );
}
export function MentorDetails({ user }) {
  const { id } = useParams();
  const state = useLoad("/alumni/" + id);
  const [sent, setSent] = useState(false);
  return (
    <Load state={state}>
      {(m) => (
        <>
          <Heading title={m.name}>
            {[m.job, m.company].filter(Boolean).join(" at ")}
          </Heading>
          <div className="split">
            <section className="card">
              <h2>Professional profile</h2>
              <p>
                {m.domain || "Domain pending"} · {m.experience} years
              </p>
              <p>
                <GraduationCap size={17} /> {m.branch} {m.graduation}
              </p>
              <Tags items={m.skills} />
              <h3>Career milestones</h3>
              {m.milestones.map((item, index) => (
                <p key={index}>
                  {String(item.day).slice(0, 10)} · {item.title}
                </p>
              ))}
              <h3>Contributions</h3>
              {m.contributions.map((item) => (
                <p key={item.id}>
                  <Link to={"/knowledge/" + item.kind + "/" + item.id}>
                    {item.title}
                  </Link>
                </p>
              ))}
            </section>
            {user.role === "student" && (
              <section className="card">
                <h2>Request mentorship</h2>
                {sent ? (
                  <Link to="/mentorship">
                    Request sent. View your requests.
                  </Link>
                ) : m.available ? (
                  <Form
                    label="Send request"
                    onSubmit={async (data) => {
                      await api("/mentorship", "POST", {
                        mentor: Number(id),
                        ...data,
                      });
                      setSent(true);
                    }}
                  >
                    <Field
                      name="note"
                      label="What would you like guidance on?"
                      area
                      required
                      maxLength={1200}
                    />
                  </Form>
                ) : (
                  <Empty>This mentor is currently unavailable.</Empty>
                )}
              </section>
            )}
          </div>
        </>
      )}
    </Load>
  );
}
export function Profile({ user, onUser }) {
  const state = useLoad("/me");
  return (
    <>
      <Heading
        title={user.role === "alumni" ? "Professional profile" : "My profile"}
      >
        Keep your skills, interests, and career goals current.
      </Heading>
      <Load state={state}>
        {({
          user: account,
          profile: p,
          history,
          milestones,
          transition,
          contributions,
        }) => (
          <div className="split">
            <section className="card">
              <h2>Profile details</h2>
              <Form
                onSubmit={async (data) => {
                  await api("/me", "PUT", {
                    ...data,
                    graduation: data.graduation
                      ? Number(data.graduation)
                      : null,
                    experience: Number(data.experience || 0),
                    capacity: Number(data.capacity || 3),
                    available: data.available === "on",
                    skills: split(data.skills),
                    interests: split(data.interests),
                    preferences: split(data.preferences),
                  });
                  onUser({ ...account, name: data.name });
                  state.reload();
                }}
              >
                <div className="form-grid">
                  <Field
                    name="name"
                    label="Full name"
                    value={account.name}
                    required
                    maxLength={100}
                  />
                  <Field name="branch" label="Department" value={p.branch} />
                  <Field
                    name="graduation"
                    type="number"
                    label="Graduation year"
                    value={p.graduation}
                    min="1950"
                    max="2200"
                  />
                  <Field
                    name="domain"
                    label="Preferred or professional domain"
                    value={p.domain}
                  />
                </div>
                <Field
                  name="goal"
                  label="Career goal"
                  value={p.goal}
                  area
                  maxLength={600}
                />
                <Field
                  name="skills"
                  label="Skills (comma-separated)"
                  value={p.skills.join(", ")}
                />
                <Field
                  name="interests"
                  label="Interests (comma-separated)"
                  value={p.interests.join(", ")}
                />
                <Field
                  name="preferences"
                  label="Mentoring preferences (comma-separated)"
                  value={p.preferences.join(", ")}
                />
                {account.role === "alumni" && (
                  <>
                    <div className="form-grid">
                      <Field name="company" label="Company" value={p.company} />
                      <Field name="job" label="Job title" value={p.job} />
                      <Field
                        name="experience"
                        label="Years of experience"
                        type="number"
                        value={p.experience}
                        min="0"
                        max="70"
                      />
                      <Field
                        name="capacity"
                        label="Mentorship capacity"
                        type="number"
                        value={p.capacity}
                        min="1"
                        max="30"
                        required
                      />
                    </div>
                    <label className="check">
                      <input
                        type="checkbox"
                        name="available"
                        defaultChecked={p.available}
                      />{" "}
                      Available for mentorship
                    </label>
                    <p>
                      Verification: <strong>{account.verification}</strong>
                    </p>
                  </>
                )}
              </Form>
            </section>
            <div className="stack">
              <section className="card">
                <h2>Profile history</h2>
                {history.length ? (
                  history.map((version) => (
                    <details key={version.id}>
                      <summary>
                        {new Date(version.created_at).toLocaleString()}
                      </summary>
                      <dl>
                        {Object.entries(version.snapshot)
                          .filter(
                            ([key, value]) =>
                              key !== "user_id" && Boolean(String(value ?? "")),
                          )
                          .map(([key, value]) => (
                            <div key={key}>
                              <dt>{key.replaceAll("_", " ")}</dt>
                              <dd>
                                {Array.isArray(value)
                                  ? value.join(", ")
                                  : String(value)}
                              </dd>
                            </div>
                          ))}
                      </dl>
                    </details>
                  ))
                ) : (
                  <Empty>
                    Your previous profile versions will appear here.
                  </Empty>
                )}
              </section>
              {account.role === "student" && (
                <section className="card">
                  <h2>Graduated?</h2>
                  <p>
                    Request alumni access once your graduation year is current
                    or past.
                  </p>
                  {transition && <p>Status: {transition.status}</p>}
                  {transition?.status !== "pending" && (
                    <Action
                      onClick={async () => {
                        await api("/me/transition", "POST");
                        state.reload();
                      }}
                    >
                      Request alumni transition
                    </Action>
                  )}
                </section>
              )}
              {account.role === "alumni" && (
                <>
                  <section className="card">
                    <h2>Career milestones</h2>
                    {milestones.map((item) => (
                      <div className="actions" key={item.id}>
                        <span>
                          {String(item.day).slice(0, 10)} · {item.title}
                        </span>
                        <Action
                          onClick={async () => {
                            await api("/me/milestones/" + item.id, "DELETE");
                            state.reload();
                          }}
                        >
                          Remove
                        </Action>
                      </div>
                    ))}
                    {account.verification === "approved" && (
                      <Form
                        label="Add milestone"
                        onSubmit={async (data) => {
                          await api("/me/milestones", "POST", data);
                          state.reload();
                        }}
                        onDone={(f) => f.reset()}
                      >
                        <Field name="title" label="Milestone" required />
                        <Field name="day" label="Date" type="date" required />
                      </Form>
                    )}
                  </section>
                  <section className="card">
                    <h2>Contribution history</h2>
                    {contributions.length ? (
                      contributions.map((item) => (
                        <p key={item.id}>
                          <Link to={"/knowledge/" + item.kind + "/" + item.id}>
                            {item.title}
                          </Link>
                          {item.hidden && " · Hidden"}
                        </p>
                      ))
                    ) : (
                      <Empty>Your published work will appear here.</Empty>
                    )}
                  </section>
                </>
              )}
            </div>
            <section className="card">
              <h2>Delete account</h2>
              <p>
                Account deletion removes your profile and mentorship records.
                You may leave visible contributions in the repository without an
                author name.
              </p>
              <Form
                label="Delete my account"
                onSubmit={async (data) => {
                  if (!window.confirm("Permanently delete your account?"))
                    return;
                  await api("/me", "DELETE", {
                    password: data.password,
                    retainContent: data.retainContent === "on",
                  });
                  setToken(null);
                  onUser(null);
                }}
              >
                <Field
                  name="password"
                  label="Confirm password"
                  type="password"
                  required
                />
                <label className="check">
                  <input type="checkbox" name="retainContent" /> Keep my visible
                  contributions
                </label>
              </Form>
            </section>
          </div>
        )}
      </Load>
    </>
  );
}
