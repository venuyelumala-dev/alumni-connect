import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  CalendarDays,
  ClipboardList,
  Compass,
  GraduationCap,
  House,
  LogOut,
  Menu,
  Newspaper,
  ShieldCheck,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { api, Field, Form, Load, setToken, useLoad } from "./api";
import { AdminList, AdminStats } from "./admin";
import { ContentDetails, ContentEditor, Knowledge } from "./knowledge";
import { Availability, Mentorship, MentorshipDetails } from "./mentorship";
import { Avatar, Directory, Heading, MentorDetails, Profile } from "./profiles";
import "./styles.css";

function Brand() {
  return (
    <Link to="/" className="brand">
      <span className="brand-icon">
        <GraduationCap size={25} />
      </span>
      <span>
        Alumni<span className="brand-accent">Connect</span>
      </span>
    </Link>
  );
}
function Landing({ about = false, user }) {
  return (
    <div className="public">
      <header className="public-nav">
        <Brand />
        <nav>
          <Link to={about ? "/" : "/about"}>{about ? "Home" : "About"}</Link>
          <Link to={user ? "/dashboard" : "/login"} className="button">
            {user ? "Dashboard" : "Sign in"}
          </Link>
        </nav>
      </header>
      <main>
        <section className="hero">
          <div>
            <span className="badge">The campus alumni network</span>
            <h1>
              {about ? (
                "Knowledge that stays with campus."
              ) : (
                <>
                  Your next step
                  <br />
                  starts with <em>connection.</em>
                </>
              )}
            </h1>
            <p>
              {about
                ? "Alumni Connect preserves contributions across graduating classes. Verified alumni can share professional knowledge and mentor students, while students keep their activity when they graduate."
                : "Connect with verified alumni, find mentorship aligned to your career goals, and learn from people who started where you are."}
            </p>
            <div className="actions">
              <Link
                to={user ? "/dashboard" : "/register"}
                className="button primary"
              >
                {user ? "Open my dashboard" : "Join the network"}{" "}
                <ArrowRight size={19} />
              </Link>
              {!about && (
                <Link className="button" to="/about">
                  Explore the platform
                </Link>
              )}
            </div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="orbit orbit-a" />
            <div className="orbit orbit-b" />
            <div className="hero-cap">
              <GraduationCap size={82} strokeWidth={1.4} />
            </div>
            <div className="art-float top">
              <Users size={22} />
            </div>
            <div className="art-float bottom">
              <BookOpen size={23} />
            </div>
            <div className="art-float side">
              <CalendarDays size={21} />
            </div>
          </div>
        </section>
        <section className="public-features">
          <h2>Built for every stage of your career</h2>
          <div className="grid">
            {[
              [
                Compass,
                "Find your mentor",
                "Discover alumni through skills, career goals, and mentoring preferences.",
              ],
              [
                CalendarDays,
                "Make a plan",
                "Request mentorship, book time, and track progress with learning tasks.",
              ],
              [
                BookOpen,
                "Learn from alumni",
                "Explore resources, interview experiences, and technology bulletins.",
              ],
            ].map(([Icon, title, copy]) => (
              <article className="card" key={title}>
                <span className="feature-icon">
                  <Icon size={22} />
                </span>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
      <footer>Alumni Connect</footer>
    </div>
  );
}
function SignIn({ register, onUser, user }) {
  const navigate = useNavigate();
  if (user) return <Navigate to="/dashboard" replace />;
  return (
    <div className="public">
      <header className="public-nav">
        <Brand />
        <Link to={register ? "/login" : "/register"}>
          {register ? "Sign in" : "Create account"}
        </Link>
      </header>
      <main className="auth-wrap">
        <section className="card auth-card">
          <span className="feature-icon">
            <GraduationCap size={24} />
          </span>
          <h1>{register ? "Join Alumni Connect" : "Welcome back"}</h1>
          <p>
            {register
              ? "Create your campus network account."
              : "Sign in to your alumni network."}
          </p>
          <Form
            label={register ? "Create account" : "Sign in"}
            onSubmit={async (data) => {
              const result = await api(
                "/auth/" + (register ? "register" : "login"),
                "POST",
                data,
              );
              setToken(result.token);
              onUser(result.user);
              navigate("/dashboard", { replace: true });
            }}
          >
            {register && (
              <Field name="name" label="Full name" maxLength={100} required />
            )}
            <Field
              name="email"
              label="Email address"
              type="email"
              required
              autoComplete="email"
            />
            <Field
              name="password"
              label="Password"
              type="password"
              required
              minLength={10}
              autoComplete={register ? "new-password" : "current-password"}
            />
            {register && (
              <Field
                name="role"
                label="Account type"
                value="student"
                options={["student", "alumni"]}
              />
            )}
          </Form>
        </section>
      </main>
    </div>
  );
}
const core = [
  ["/dashboard", "Overview", House],
  ["/profile", "My profile", UserRound],
];
const knowledge = [
  ["/knowledge/bulletin", "Technology bulletin", Newspaper],
  ["/knowledge/resource", "Learning resources", BookOpen],
  ["/bookmarks", "Bookmarks", Bookmark],
];
function Shell({ user, onUser }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  const nav =
    user.role === "admin"
      ? [
          ["/dashboard", "Overview", House],
          ["/admin/users", "Users & verification", Users],
          ["/admin/content", "Content moderation", ShieldCheck],
          ["/admin/audit", "Audit history", ClipboardList],
        ]
      : [
          ...core,
          ["/alumni", "Alumni directory", Users],
          ...(user.role === "student"
            ? [["/recommendations", "Mentor matches", Compass]]
            : []),
          ["/mentorship", "Mentorship", CalendarDays],
          ...(user.role === "alumni" && user.verification === "approved"
            ? [["/availability", "Availability", ClipboardList]]
            : []),
          ...knowledge,
        ];
  return (
    <div className="workspace">
      <aside className={"sidebar " + (open ? "open" : "")}>
        <Brand />
        <nav aria-label="Workspace">
          {nav.map(([url, label, Icon]) => (
            <NavLink to={url} key={url} end={url === "/alumni"}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <button
          className="signout"
          onClick={() => {
            setToken(null);
            onUser(null);
          }}
        >
          <LogOut size={17} /> Sign out
        </button>
      </aside>
      <div className="main-area">
        <header className="topbar">
          <button
            className="mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
          <span className="top-label">Campus workspace</span>
          <div className="top-person">
            <Avatar name={user.name} />
            <div>
              <strong>{user.name}</strong>
              <span>{user.role}</span>
            </div>
          </div>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
function Dashboard({ user }) {
  const state = useLoad(user.role === "admin" ? null : "/mentorship");
  if (user.role === "admin") return <AdminStats />;
  const student = user.role === "student";
  return (
    <>
      <Heading title="Overview" />
      <section className="dashboard-hero">
        <div>
          <span className="badge">
            {student ? "Student workspace" : "Alumni workspace"}
          </span>
          <h2>Welcome, {user.name.split(" ")[0]}.</h2>
          <p>
            {student
              ? "Find your next mentor, build skills, and keep moving toward your career goals."
              : "Guide students and share the knowledge you’ve gained since graduation."}
          </p>
          <Link
            className="button primary"
            to={student ? "/recommendations" : "/mentorship"}
          >
            {student ? "Find mentor matches" : "View mentorship requests"}{" "}
            <ArrowRight size={17} />
          </Link>
        </div>
        <GraduationCap className="dashboard-cap" size={128} strokeWidth={1} />
      </section>
      {user.role === "alumni" && user.verification !== "approved" && (
        <p className="notice">
          Verification status is {user.verification}. Complete your professional
          profile for administrator review.
        </p>
      )}
      <Load state={state}>
        {(items) => (
          <div className="grid metrics">
            {[
              ["Mentorship requests", items.length, CalendarDays],
              [
                "Connected mentorships",
                items.filter((x) =>
                  ["accepted", "scheduled"].includes(x.status),
                ).length,
                Users,
              ],
              [
                "Completed mentorships",
                items.filter((x) => x.status === "completed").length,
                ShieldCheck,
              ],
            ].map(([name, n, Icon]) => (
              <article key={name} className="card stat">
                <span className="feature-icon">
                  <Icon size={19} />
                </span>
                <strong>{n}</strong>
                <span>{name}</span>
              </article>
            ))}
          </div>
        )}
      </Load>
      <h2>Explore your network</h2>
      <div className="grid">
        {knowledge.map(([url, label, Icon]) => (
          <Link className="card list-row" to={url} key={label}>
            <Icon size={22} />
            <strong>{label}</strong>
            <ArrowRight size={16} />
          </Link>
        ))}
      </div>
    </>
  );
}
function KnowledgeRoute({ user }) {
  const { kind } = useParams();
  return <Knowledge key={kind} user={user} />;
}
function App() {
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(
    Boolean(sessionStorage.getItem("alumni-token")),
  );
  useEffect(() => {
    if (sessionStorage.getItem("alumni-token"))
      api("/me")
        .then((result) => setUser(result.user))
        .catch(() => setToken(null))
        .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    if (user)
      api("/me")
        .then((result) => setUser(result.user))
        .catch((error) => {
          if (
            ["Sign in to continue", "Account unavailable"].includes(
              error.message,
            )
          ) {
            setToken(null);
            setUser(null);
          }
        });
  }, [location.pathname, user?.id]);
  if (loading)
    return (
      <main className="auth-wrap">
        <p role="status">Loading your workspace…</p>
      </main>
    );
  const allow = (roles, element) =>
    roles.includes(user?.role) ? element : <Navigate to="/dashboard" replace />;
  return (
    <Routes>
      <Route index element={<Landing user={user} />} />
      <Route path="about" element={<Landing about user={user} />} />
      <Route path="login" element={<SignIn user={user} onUser={setUser} />} />
      <Route
        path="register"
        element={
          <SignIn key="register" register user={user} onUser={setUser} />
        }
      />
      <Route
        element={
          user ? (
            <Shell user={user} onUser={setUser} />
          ) : (
            <Navigate to="/login" replace />
          )
        }
      >
        <Route path="dashboard" element={<Dashboard user={user} />} />
        <Route
          path="profile"
          element={<Profile user={user} onUser={setUser} />}
        />
        <Route path="alumni" element={<Directory />} />
        <Route
          path="alumni/:id"
          element={<MentorDetails key={location.pathname} user={user} />}
        />
        <Route
          path="recommendations"
          element={allow(["student"], <Directory recommended />)}
        />
        <Route
          path="availability"
          element={allow(["alumni"], <Availability />)}
        />
        <Route path="mentorship" element={<Mentorship user={user} />} />
        <Route
          path="mentorship/:id"
          element={<MentorshipDetails user={user} />}
        />
        <Route
          path="knowledge/:kind"
          element={<KnowledgeRoute user={user} />}
        />
        <Route
          path="knowledge/:kind/new"
          element={allow(["alumni"], <ContentEditor />)}
        />
        <Route
          path="knowledge/:kind/:id"
          element={<ContentDetails user={user} />}
        />
        <Route
          path="knowledge/:kind/:id/edit"
          element={allow(["alumni"], <ContentEditor />)}
        />
        <Route path="bookmarks" element={<Knowledge user={user} bookmarks />} />
        {["users", "content", "audit"].map((type) => (
          <Route
            key={type}
            path={"admin/" + type}
            element={allow(["admin"], <AdminList key={type} type={type} />)}
          />
        ))}
      </Route>
      <Route
        path="*"
        element={
          <main className="auth-wrap">
            <h1>Page not found</h1>
            <Link to="/">Back to Alumni Connect</Link>
          </main>
        }
      />
    </Routes>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
