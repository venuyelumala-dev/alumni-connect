# Verification

The API and unit suite ran with Node.js 24.22.3, Chromium-independent Supertest, and local PostgreSQL 19.0 (embedded binary distribution, real PostgreSQL server). Eight tests passed with zero failures and zero skips. They exercise matching, account creation and login, role checks, profile snapshots, verification, private mentorship and learning progress, publishing and moderation, graduation continuity, and account deletion.

In the booking concurrency test, two concurrent HTTP calls from different students with accepted mentorships competed for one slot. The API returned one HTTP 201 and one HTTP 409, and PostgreSQL contained exactly one session for the slot.

## Performance snapshot

The synthetic corpus contained 40,000 bulletin records. Thirty-two matched the query `replication`. The SQL measurement used `EXPLAIN (ANALYZE, BUFFERS)` for a filtered, reverse-ordered query with a limit of 12.

| Configuration | Observed query plan | PostgreSQL execution |
| --- | --- | ---: |
| Without the full-text GIN index | Backward primary-key scan and text filter | 4.098 ms |
| With `content_search` | GIN bitmap index scan, bitmap heap scan, and sort | 0.132 ms |

Supertest measured each endpoint 25 times after three warm-up requests. Results include local HTTP and API processing. The directory fixture contained zero alumni and represents empty directory overhead.

| Endpoint | Median | p95 |
| --- | ---: | ---: |
| Bulletin search | 4.73 ms | 5.52 ms |
| Empty alumni directory | 2.50 ms | 3.39 ms |

Repeat with `TEST_DATABASE_URL=… npm run benchmark`. These are local synthetic timings. Hosting, data shape, and concurrent use can produce different results.

## Browser and production build

The Vite production build passed. The Playwright smoke test passed in Chromium against the running Express API and a freshly seeded PostgreSQL database. The 390px student flow covered registration, profile editing, mentor matches, mentorship requests, session booking, private messages, learning progress, bulletin search, and bookmarks. Desktop flows covered alumni request acceptance, task assignment, message refresh, and administrator verification.
