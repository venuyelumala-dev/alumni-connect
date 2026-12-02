# API reference

All paths begin with `/api`. Send JSON request bodies and `Authorization: Bearer <token>` after sign-in. The health and authentication routes are public.

| Method and path | Purpose and key inputs |
| --- | --- |
| GET /health | Check database readiness |
| POST /auth/register | name, email, password, role (student or alumni) |
| POST /auth/login | email and password. Returns user and token |
| GET /me | Current identity, profile, versions, milestones, transition, and contributions |
| PUT /me | Profile replacement. name, branch, graduation, domain, goal, skills, interests, preferences, company, job, experience, available, capacity |
| DELETE /me | Password confirmation and optional retainContent flag |
| POST /me/transition | Ask an administrator to approve an eligible student's graduation |
| POST /me/milestones | Verified alumni add a title and ISO date as day |
| DELETE /me/milestones/:id | Remove an owned milestone |
| GET /alumni | Verified directory, using q, branch, graduation, and page |
| GET /alumni/recommendations | Ranked mentorship matches for the student |
| GET /alumni/:id | Verified profile, milestones, and visible contributions |
| GET /mentorship | List mentorships involving the caller |
| POST /mentorship | Student requests mentorship with mentor ID and note |
| GET /mentorship/:id | Private sessions, bookable slots, messages, and tasks |
| PATCH /mentorship/:id | Connected mentor sets an allowed status |
| GET /mentorship/availability | Verified mentor lists their slots |
| POST /mentorship/availability | Publish startsAt as an ISO datetime with offset |
| DELETE /mentorship/availability/:slot | Delete an owned slot with no session history |
| POST /mentorship/:id/sessions | Connected student books a slotId |
| POST /mentorship/:id/messages | Send a private message |
| POST /mentorship/:id/tasks | Connected verified alumni assigns a task title |
| PATCH /mentorship/:id/tasks/:task | Student sets done, mentor sets feedback |
| GET /knowledge/bookmarks | List the caller's visible bookmarks |
| GET /knowledge/:kind | Browse bulletin or resource. Filters are q, category, page |
| GET /knowledge/:kind/:id | Read one permitted contribution |
| POST /knowledge/:kind | Verified alumni publish a title, category, summary, tags and kind-specific fields |
| PUT /knowledge/:kind/:id | Owner edits a contribution |
| DELETE /knowledge/:kind/:id | Owner deletes a contribution |
| PUT /knowledge/:kind/:id/bookmark | Set saved to true or false |
| POST /knowledge/:kind/:id/report | Report a concern with reason |
| GET /admin/stats | Live database aggregates |
| GET /admin/users | Account and verification records, paginated with page |
| PATCH /admin/users/:id | action is verify, reject, graduate, deny-transition, suspend, or activate |
| GET /admin/content | Moderation records and unresolved reports, paginated with page |
| PATCH /admin/content/:id | Set hidden and resolve open reports |
| GET /admin/audit | Recent administrator actions, paginated with page |

Bulletin fields include `body`, `matters`, `action`, and an optional `url`. Resource fields include `resource_type` and a required `url`, with optional `body`. Skill, tag, interest, and preference payloads are string arrays. Directory and content list responses expose `items` and `more`. Dates and timestamps use ISO formats.
