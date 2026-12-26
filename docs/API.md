# CloudNest REST API

The prefix is `/api/v1`. Use JSON except for multipart uploads. Successful responses include `success`, `message` and `data`. Errors generally contain `success: false`, `message`, `code` and `errors`. Zod errors contain an issue per invalid field with a path array, code and message. A request can fail with 400 on invalid input, 401 for expired authentication, 403 for lack of permission or origin checks, 404 for missing resources, 409 for a uniqueness collision, 413 for upload limits, 429 for rate limiting or 5xx for provider/database failures. Rate limit and transport errors can use their own body. All writes except signed webhooks require `X-CloudNest: 1`. Send the HTTP-only nest cookie with credentials. Protected workspace requests also require `X-Workspace` with the workspace ObjectId. Unless specified, success is HTTP 200.

## Public and account endpoints

| Method and path | Body | Result |
| --- | --- | --- |
| GET /health | — | status up |
| POST /auth/register | name, email, password, confirmPassword | 202 pending or generic duplicate, local driver flags |
| POST /auth/resend-verification | email | 202, 60-second dispatch cooldown |
| POST /auth/verify-email | token | 200 verified or 400 invalid or expired |
| POST /auth/login | email, password | 200 cookie, 401 mismatch, 403 pending |
| POST /auth/forgot-password | email | 202 identical acceptance for well-formed addresses within limits |
| POST /auth/reset-password | token, password, confirmPassword | 200 session revocation, 400 invalid link |
| POST /auth/change-password | currentPassword, password, confirmPassword | 200 sign in again, 403 current password mismatch |
| POST /auth/logout | empty | 200 cookie cleared |
| GET /auth/sessions | — | current ID, sessions, events |
| POST /auth/sessions/revoke-others | optional id | 200 revoke selected other session or all others |
| GET /users | — | signed-in profile, spaces and effective roles |
| PATCH /users | name, optional language, muted, avatar | profile settings, avatar as small PNG/JPEG/WebP data URI |
| DELETE /users | password | requires no owned workspace |
| POST /workspaces | name | 201 workspace |
| POST /invitations/join | token | workspace ID |
| GET /shared-links/:token | — | public capability download until expiry |
| POST /github/webhook | raw JSON with GitHub signature, delivery ID and event headers | verified workflow_run |

Registration names must contain a letter and have 1–80 Unicode characters. Email uses trimmed, lowercase lookup with a 254-character cap. A fresh password requires 12 or more Unicode code points and at most 72 UTF-8 bytes. Include uppercase, lowercase, digit and punctuation or symbol. Confirmation must match exactly. Send email action tokens in POST bodies only. The browser removes the URL fragment before rendering.

## Workspace resources

| Method and path | Input and behavior |
| --- | --- |
| GET /workspaces | current workspace snapshot including member profiles, role, files, tasks, chat, private assistant history, analytics and notifications |
| PATCH /workspaces | owner only, name or owner user ID |
| DELETE /workspaces | owner only, exact name confirmation |
| GET /members | membership rows |
| PATCH, DELETE /members/:user | owner sets role or removes user |
| POST /invitations | role, returns 24-hour invite URL |
| GET /search?q=term | authorized matching text and destination paths |
| GET /folders, /files, /file-versions | metadata, no storage keys |
| POST /folders | name, optional parent |
| PATCH /folders/:id | name |
| POST /files | multipart file, optional parent, optional fileId for new version, returns 201 |
| GET /files/:id | binary download or redirect, optional version ID and preview=1 for safe text or image data |
| PATCH /files/:id | name with same extension, parent, copy, favourite, deleted or expires (date or null) |
| DELETE /files/:id | confirm equal to filename, only after recycling |
| POST /shared-links/:id | file ID and future expires timestamp |
| PATCH, DELETE /shared-links/:id | link creator or administrator can extend expires or revoke a link |
| POST /file-versions/:id | file ID, version to restore as a new version |
| POST /file-versions/:id/compare | file ID, a and b version IDs, optional explain |
| GET, POST /channels | list or create with name or peer user ID |
| GET /messages | channel, optional before message ID and q, 50 most recent matching |
| POST /messages | channel, text, clientId UUID, optional reply or file ID |
| PATCH, DELETE /messages/:id | text, pin or reaction, or delete own message |
| POST /messages/read | channel |
| POST /ai | question, optional files array and conversation ID, or mode summary |
| PATCH /ai/:id | feedback 1 or -1 |
| GET /conversations | private history list |
| PATCH, DELETE /conversations/:id | name or deletion |
| POST /catch-up | start and end dates, requires Gemini |
| POST /activity/seen | acknowledge through current time |
| GET, POST /tasks | list or create with title and optional description, status, assignee, priority, due, labels, subtasks, message and file IDs (201) |
| PATCH, DELETE /tasks/:id | update task fields or comment, or remove |
| GET, POST /conflicts | list findings or scan current indexed versions |
| PATCH /conflicts/:id | assignee or state Open, Resolved, Dismissed |
| GET, POST /notifications | list or acknowledge optional id, omit for all |
| GET /analytics | recent daily snapshots |
| POST /analytics/cleanup | Gemini suggestions |
| POST, DELETE /github | owner connects or syncs repo in owner/name format, or disconnects |
| GET /builds | recent runs |
| POST /builds/:id | job and step results, optional explain for configured owner |

Generic GET lists support one-based page with up to 50 rows. Viewer access is primarily read-only. The server checks role and workspace membership even when the UI hides a control. Socket clients send workspace:join with w, channel:join with channel, typing:start or typing:stop, and message:send with the REST message shape. Wait for the returned id. On notification:created reload the scoped snapshot.