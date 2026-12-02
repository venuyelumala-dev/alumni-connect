# Architecture and data model

The browser uses React Router for public and protected pages. Express modules expose JSON endpoints. Each protected request checks a signed JWT and loads the current account from PostgreSQL. Express validates typed payloads with Zod, binds SQL parameters, and uses a shared pool. Errors return a consistent `error` field, including 401 for authentication, 403 for role restrictions, 404 for inaccessible records, 409 for conflicts, and 422 for invalid input.

| Data | Relationships and lifecycle |
| --- | --- |
| `users`, `profiles` | One stable user ID, a shared profile, normalized skill names in a text array, and graduation request status |
| `profile_versions`, `milestones` | Profile snapshots and alumni career timeline |
| `mentorships`, `slots`, `sessions` | Student and mentor membership, offered times, and booking history |
| `messages`, `tasks` | Scoped to a mentorship with server-side membership checks |
| `content`, `bookmarks`, `reports` | Shared searchable content structure for bulletins and resources, with bookmark and moderation relations |
| `audit` | Administrative actions with actor, target record ID, and timestamp |

The application locks the account row during profile updates, records the previous profile and skills, then commits the profile changes as one transaction. Graduation uses the same identity, stores a snapshot, updates verification and role, records the decision, and leaves existing relations attached to the original user. User-owned personal data is removed on account deletion. Contribution attribution is cleared when the author opts to retain visible contributions.

## Matching

Eligibility is queried in PostgreSQL using role, verification, availability, and the count of active mentorships against capacity. JavaScript computes a weighted average:

| Component | Weight | Normalization |
| --- | ---: | --- |
| Technical skills | 40% | Jaccard similarity of normalized skill sets |
| Career alignment | 30% | Jaccard similarity of goal terms, domain, role terms, and interests |
| Related professional experience | 20% | Years capped at ten, multiplied by domain overlap or skill overlap when domain overlap is zero |
| Mentoring preferences | 10% | Jaccard similarity of stated preferences |

Empty sets contribute zero. Scores are presented as whole percentages. Equal displayed scores use ascending user ID to produce stable order. Matching explanations cite the overlapping skills, career terms, and preferences.

## Booking and status changes

```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Accepted
    Pending --> Rejected
    Accepted --> Scheduled
    Accepted --> Cancelled
    Scheduled --> Completed
    Scheduled --> Cancelled
```

Acceptance locks the mentor's user row before checking capacity. The booking operation locks the accepted mentorship and the requested slot with `FOR UPDATE`. It checks that the slot belongs to the connected mentor and is in the future, inserts a session, and moves the mentorship to scheduled inside the same transaction. Unique partial indexes independently protect active slot reservations and scheduled sessions for a mentorship. A competing insert that reaches a reserved slot receives HTTP 409. Cancellation releases the reservation while retaining the recorded session. Completion retains that slot's historical reservation.

## Backup and restoration

Schedule database backups with a retention period suited to the project. Encrypt backups and restrict access. Use `pg_dump --format=custom --file=alumni.dump "$DATABASE_URL"` for an export. Restore to a new, empty database with `pg_restore --exit-on-error --no-owner --dbname="$RESTORE_DATABASE_URL" alumni.dump`. Use PostgreSQL client tools compatible with the server version. Verify API health, profile history, booking integrity, and content before switching the application connection string. Review any account deletion requests that were processed after the backup before restoring production access.

The database has 13 application tables. The migration runner maintains one additional infrastructure table, schema_migrations.
