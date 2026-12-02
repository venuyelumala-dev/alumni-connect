CREATE TABLE IF NOT EXISTS users (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL, email text UNIQUE NOT NULL,
 password text NOT NULL, role text NOT NULL CHECK(role IN ('student','alumni','admin')),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
 verification text NOT NULL DEFAULT 'pending' CHECK(verification IN ('pending','approved','rejected'))
);
CREATE TABLE IF NOT EXISTS profiles (
 user_id integer PRIMARY KEY REFERENCES users ON DELETE CASCADE, branch text NOT NULL DEFAULT '',
 graduation integer CHECK(graduation BETWEEN 1950 AND 2200), domain text NOT NULL DEFAULT '', goal text NOT NULL DEFAULT '',
 company text NOT NULL DEFAULT '', job text NOT NULL DEFAULT '', experience integer NOT NULL DEFAULT 0 CHECK(experience BETWEEN 0 AND 70),
 interests text[] NOT NULL DEFAULT '{}', preferences text[] NOT NULL DEFAULT '{}', available boolean NOT NULL DEFAULT false,
 skills text[] NOT NULL DEFAULT '{}', transition_status text CHECK(transition_status IN ('pending','approved','rejected')),
 capacity integer NOT NULL DEFAULT 3 CHECK(capacity BETWEEN 1 AND 30)
);
CREATE TABLE IF NOT EXISTS profile_versions (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id integer NOT NULL REFERENCES users ON DELETE CASCADE,
 snapshot jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS milestones (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id integer NOT NULL REFERENCES users ON DELETE CASCADE,
 title text NOT NULL, day date NOT NULL
);
CREATE TABLE IF NOT EXISTS mentorships (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, student integer NOT NULL REFERENCES users ON DELETE CASCADE,
 mentor integer NOT NULL REFERENCES users ON DELETE CASCADE, note text NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected','scheduled','completed','cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(), CHECK(student <> mentor)
);
CREATE UNIQUE INDEX IF NOT EXISTS mentor_active_pair ON mentorships(student,mentor) WHERE status IN ('pending','accepted','scheduled');
CREATE INDEX IF NOT EXISTS mentorship_mentor_status ON mentorships(mentor,status);
CREATE TABLE IF NOT EXISTS slots (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, mentor integer NOT NULL REFERENCES users ON DELETE CASCADE,
 starts_at timestamptz NOT NULL, UNIQUE(mentor,starts_at)
);
CREATE TABLE IF NOT EXISTS sessions (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, slot_id integer NOT NULL REFERENCES slots ON DELETE CASCADE,
 mentorship_id integer NOT NULL REFERENCES mentorships ON DELETE CASCADE,
 status text NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','completed','cancelled'))
);
CREATE UNIQUE INDEX IF NOT EXISTS reserved_slot ON sessions(slot_id) WHERE status <> 'cancelled';
CREATE UNIQUE INDEX IF NOT EXISTS scheduled_mentorship ON sessions(mentorship_id) WHERE status = 'scheduled';
CREATE TABLE IF NOT EXISTS messages (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, mentorship_id integer NOT NULL REFERENCES mentorships ON DELETE CASCADE,
 sender integer NOT NULL REFERENCES users ON DELETE CASCADE, body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS tasks (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, mentorship_id integer NOT NULL REFERENCES mentorships ON DELETE CASCADE,
 title text NOT NULL, done boolean NOT NULL DEFAULT false, feedback text NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS content (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, author integer REFERENCES users ON DELETE SET NULL,
 kind text NOT NULL CHECK(kind IN ('bulletin','resource')), title text NOT NULL, category text NOT NULL,
 summary text NOT NULL, body text NOT NULL DEFAULT '', matters text NOT NULL DEFAULT '', action text NOT NULL DEFAULT '',
 url text NOT NULL DEFAULT '', resource_type text NOT NULL DEFAULT '', tags text[] NOT NULL DEFAULT '{}',
 hidden boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(),
 search tsvector GENERATED ALWAYS AS (to_tsvector('simple',title || ' ' || summary || ' ' || body || ' ' || category)) STORED
);
CREATE INDEX IF NOT EXISTS content_search ON content USING gin(search);
CREATE INDEX IF NOT EXISTS content_tags ON content USING gin(tags);
CREATE INDEX IF NOT EXISTS content_browse ON content(kind,lower(category),id DESC) WHERE NOT hidden;
CREATE INDEX IF NOT EXISTS verified_alumni ON users(id) WHERE role='alumni' AND verification='approved' AND status='active';
CREATE TABLE IF NOT EXISTS bookmarks (
 user_id integer REFERENCES users ON DELETE CASCADE, content_id integer REFERENCES content ON DELETE CASCADE, PRIMARY KEY(user_id,content_id)
);
CREATE TABLE IF NOT EXISTS reports (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, reporter integer NOT NULL REFERENCES users ON DELETE CASCADE,
 content_id integer NOT NULL REFERENCES content ON DELETE CASCADE, reason text NOT NULL, resolved boolean NOT NULL DEFAULT false,
 UNIQUE(reporter,content_id)
);
CREATE TABLE IF NOT EXISTS audit (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor integer REFERENCES users ON DELETE SET NULL,
 action text NOT NULL, target integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
