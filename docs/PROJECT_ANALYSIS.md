# CloudNest AI project analysis

Reviewed 27 December 2026 against the local working tree of `priyanshutaliyan/TechNest`, branch `main`, commit `91a6b4d`. Git reported a clean tree before review. The local tracking branch was aligned with HEAD. No remote fetch or deployment inspection was performed.

**Assessment.** CloudNest combines a shared drive, document assistant and team collaboration in one workspace. The clearest design strengths are shared validation, explicit workspace membership checks, version-aware retrieval and chat retry handling. The first engineering priorities are recoverable deletion, independent document processing and reliable account email. These operations can leave a user unsure what was saved or delivered.

This is a source review. The failure scenarios below follow from code order and limits. They are not claims of observed incidents. Paths are relative to the repository root.

## Interview walkthrough

**Short answer to “What did you build?”**

> CloudNest AI is a team workspace built with React, Express, Node.js and MongoDB. A team can store different versions of a document, ask questions about it and turn a discussion into a task. MongoDB keeps the records that connect those features. The actual files live on disk or in S3. Socket.IO lets teammates know when something changes. The assistant finds relevant passages in the current documents and shows where its answer came from.

**Walk through one example from start to finish**

1. **Start the app.** Node loads configuration, attaches Express and Socket.IO to one HTTP server and connects to MongoDB before listening. The server can also serve the built React app. During development the root `package.json` starts the API and Vite together.
2. **Create an account.** React checks the form and Express checks it again. The server hashes the password and queues a verification email. Opening the link lets the app submit the token. The server checks its digest and expiry and marks the account verified.
3. **Sign in and choose a team.** Login creates a session and sets a browser cookie. React requests `GET /users` for the profile and memberships. The user can create a workspace or join by invitation. React remembers the selected workspace ID. The server checks membership for that ID before returning team data.
4. **Open the dashboard.** React requests `GET /workspaces` with the selected ID and joins the workspace over Socket.IO. The response combines members, activity, notifications and feature data. Most API paths here are relative to `/api/v1`.
5. **Upload a requirements file.** The API validates it, stores its bytes and creates a version record. The file points to that version. The server extracts text, divides it into overlapping passages and optionally calculates embeddings, which are lists of numbers representing meaning.
6. **Ask “When is the release?”** The assistant searches eligible passages from the selected files or the workspace. With Gemini it can generate a response from the evidence. Without Gemini it returns matching excerpts. The source cards identify the file, version and lines in extracted text. If nothing qualifies, the app says it lacks evidence.
7. **Discuss and assign work.** A team member shares a message in a channel. The server saves it, sends notifications and tells connected clients to refresh. A user can review a suggested task from a public discussion, choose an assignee and confirm it. The task keeps comments and history.
8. **Follow up.** Catch-Up summarizes a time window. Knowledge Center compares versions and flags potential conflicts. DevOps can import GitHub build information. Analytics displays workspace health and storage trends. These views depend on available records and configured providers.
9. **Finish the session.** Logout revokes the session, clears the cookie and signals connected sockets to disconnect. A later visit requires a valid session to restore workspace access.

## Architecture and implementation

### React frontend

| Files | Responsibility |
| --- | --- |
| `client/src/main.jsx`, `client/src/App.jsx` | Mount BrowserRouter, the render error boundary and toast UI. Shell chooses a page from the pathname. Vite discovers page modules and React loads them lazily. Redux Toolkit holds theme and sidebar state. React hooks hold account, selected workspace, snapshot, search and connection state. |
| `client/src/Landing.jsx`, `client/src/Auth.jsx`, `client/src/Settings.jsx` | Public entry, account forms and account/workspace controls. `client/src/api.js` centralizes Axios credentials, request headers, errors and link-token handling. |
| `client/src/Home.jsx`, `client/src/pages/cloud.jsx`, `client/src/pages/bin.jsx` | Dashboard, previews, uploads, folders, links and version actions. Bin reuses Cloud with a flag. |
| `client/src/pages/ai.jsx`, `client/src/pages/knowledge.jsx` | Conversation selection, file scope, Markdown answers, cancellation, conflict review and version comparison. |
| `client/src/pages/chat.jsx`, `client/src/pages/tasks.jsx`, `client/src/pages/catch.jsx` | Channel history, composer, task review and activity acknowledgement. |
| `client/src/pages/devops.jsx`, `client/src/pages/analytics.jsx` | Repository sync, build details and health reporting. |

### Node.js, Express and API contracts

- `server/src/server.js` owns startup, static delivery and shutdown. `server/src/app.js` configures Helmet, credentialed CORS, a global rate limit, cookies and a 256 KB JSON limit. It retains raw JSON bytes for signature checks.
- `server/src/mount.js` registers public share downloads and the GitHub webhook before `mountAuth()`. In `server/src/auth.js`, account entry routes precede session checks. Workspace creation and joining precede the workspace guard. Feature routes registered afterward inherit that guard. Owner status comes from the workspace owner ID. Viewer writes are limited to specified actions.
- `server/src/workspace.js` builds the workspace response by awaiting registered feature providers in order. `announce()` writes shared activity when appropriate, creates notices for eligible members and emits an update. `server/src/search.js` provides bounded lookup across workspace resources.
- `server/src/app.js` wraps success in `{ success, message, data }`. It maps duplicate keys to 409, Zod and cast errors to 400 and Multer errors to 413. Unexpected failures receive a generic message. `client/src/api.js` unwraps data and signals expiry for qualifying 401 responses.

### MongoDB and Mongoose

`server/src/db.js` selects the configured MongoDB URI or starts a local MongoDB process. Development can persist data in `.local/data`. Tests use an isolated instance. `server/src/config.js` requires a URI in production. The common model helper enables timestamps and optimistic concurrency and initializes indexes on connection. Document save checks do not make an entire multi-record operation atomic.

| Definition | Relationships and important constraints |
| --- | --- |
| `server/src/db.js` | User has a unique email and hidden password/token fields. Session references User and has an expiry index. SecurityEvent records account actions. WorkspaceMember uniquely pairs workspace and user with Admin, Member or Viewer role. Invitation stores a unique digest and expiry. |
| `server/src/workspace.js` | The scoped model helper adds a required workspace reference, a user reference and a workspace/creation-time index. ActivityLog and Notification separate team history from personal read state. |
| `server/src/files.js`, `server/src/ai.js` | Folder and File organize content. FileVersion stores an object key, size and hash. SharedLink controls sharing. DocumentChunk ties text and optional embeddings to a specific version. AIConversation and AIMessage preserve questions, answers, source excerpts and feedback. |
| `server/src/chat.js`, `server/src/tasks.js` | Channel has a partial unique index for direct-message pairs. Message uniqueness covers workspace, sender and client ID. Task embeds comments and history and can reference a member, file or message. |
| `server/src/knowledge.js`, `server/src/devops.js` | Conflict stores review data. Build is unique by workspace, repository and run. Delivery tracks webhook processing. GitHubIntegration and HealthSnapshot support repository status and one trend record per workspace per UTC day. |

### Authentication and EmailJS

`shared/validation/account.js` normalizes email, compares password confirmation and checks a minimum of 12 characters plus a maximum of 72 UTF-8 bytes. `server/src/auth.js` uses bcrypt with cost 11, requires verification and signs a JWT containing session ID and account version. The HttpOnly `nest` cookie defaults to seven days and uses Secure in production. Authentication also checks the live session and user version, allowing revocation before token expiry.

`server/src/mail.js` uses the EmailJS Node SDK for verification, reset and password-change messages. Verification and reset links carry a random token in the URL fragment. `client/src/api.js` reads it and removes the fragment from browser history. The database stores a digest. Default lifetimes are 24 hours for verification and 15 minutes for reset. The test driver uses an in-process mailbox. A 202 response acknowledges a request and does not establish delivery.

### Socket.IO and chat

`server/src/chat.js` authenticates the cookie, checks workspace access on events and tracks connected peers in memory. It handles presence, typing, channel joins and messages. `client/src/pages/chat.jsx` waits 4.5 seconds for a send acknowledgement and falls back to HTTP on failure. Both paths use the same client UUID and server send function. The unique message index and duplicate lookup protect against a delayed acknowledgement creating a second message. The client fetches older messages separately.

### Storage and document retrieval

`server/src/storage.js` accepts one buffered upload with a default 20 MiB limit. It checks filenames and supported types, including signatures for images, PDF and DOCX. Local storage uses UUID keys. The S3 driver redirects downloads to signed URLs with a default 60-second lifetime. `server/src/files.js` manages links, recycling and restoration. Restoring a historical version saves its content as another version. The change hook invalidates existing links and runs indexers.

`server/src/ai.js` normalizes text, splits long lines and caps processing at 500 chunks. Retrieval restricts candidates to current versions of active, indexed files. With Gemini and a configured Atlas vector index it requests six results and keeps scores of at least 0.72. A vector query exception propagates in production. Outside production it can fall back to keyword search. Keyword mode ranks up to 3,000 chunks and keeps five matches. Gemini can generate from either retrieval mode. The server checks returned source indexes before saving the answer. Valid indexes alone cannot establish that every claim is supported.

## Prioritized findings and suggested improvements

High means a failure can prevent account access or leave stored data inconsistent. Medium covers correctness, scaling and recovery issues. Low covers maintainability and user experience. Priorities reflect impact estimates from the implementation.

### High

1. **Workspace deletion can stop halfway.** In `server/src/workspace.js`, the delete handler removes the Workspace first, then removes objects and finally deletes related records. A storage failure can leave objects and records behind after the normal workspace route loses its parent. Mark the workspace as deleting, persist a cleanup job, retry each removal safely and finalize the parent last. Verify by interrupting the second object deletion and resuming after restart.
2. **Uploads can time out after the file is saved.** `server/src/files.js` awaits `changed()` after saving the file. `server/src/ai.js` awaits each embedding sequentially. `client/src/pages/cloud.jsx` inherits the 45-second Axios timeout from `client/src/api.js`. A slow provider can produce a client error while processing continues. Return a file ID and processing state after durable storage, queue indexing by version and make upload retries idempotent. Test a slow provider, retry and version replacement during indexing.
3. **Account email can disappear from the queue.** `server/src/mail.js` serializes work in a process-local promise chain, retries up to three times and drops work older than five minutes. A restart loses pending jobs. `server/src/auth.js` requires verification for login. Persist pending mail, track failed attempts and expose a safe resend path with delivery monitoring. Test restart, throttling and permanent provider failure using a fake sender.

### Medium

4. **Storage writes have no complete recovery sequence.** In `server/src/files.js`, `put()` precedes Version creation, which precedes File save. Failure at either database step can leave unreferenced data. Track pending writes, compensate failed steps and reconcile unreferenced keys. Test each write boundary. A MongoDB transaction alone cannot roll back S3.
5. **One update can trigger substantial work.** `client/src/App.jsx` reloads on connection, notifications and successful actions. `server/src/workspace.js` awaits each provider. `files.js` and `tasks.js` load entire lists, and `devops.js` upserts a daily snapshot on reads. Split the overview from paginated detail, refresh only changed resources and schedule trend collection independently. Measure request count and response size for a busy workspace.
6. **Overlapping refreshes can replace newer state.** In `client/src/App.jsx`, `load()` checks the workspace ID but cannot distinguish two requests for the same workspace. A slower earlier response can overwrite a newer one. Replacing the snapshot can also discard the locally merged online list. Use request sequence numbers or cancellation and keep presence separate. Test reversed responses and a notification following a presence event.
7. **Conversation history and retrieval have different scopes.** `server/src/ai.js` stores turns but passes only the current question and file IDs to retrieval. A follow-up such as “Who owns it?” can lose its subject. The unsorted 3,000-chunk keyword cap can also exclude the best passage. Add bounded context for query clarification and indexed text ranking. Test follow-ups and a known match outside the current candidate window.
8. **Removing a document does not automatically remove earlier quotations.** `server/src/ai.js` copies source text into AIMessage. The file removal path in `server/src/files.js` cleans versions, links and indexed chunks separately. Decide how long historical excerpts should remain, mark unavailable sources and implement the chosen retention rule. Verify history after recycle, restore and permanent deletion.
9. **Error detail is lost between API and UI.** `server/src/app.js` maps every Multer error to 413, including unexpected fields. `client/src/api.js` replaces Axios errors with a message-only Error, losing status and structured field issues. Distinguish size and shape errors, preserve a typed error object and render field feedback. Test an unexpected upload field, an oversized file and a multi-field validation error.
10. **Live updates assume one server process.** `server/src/chat.js` scans local sockets and recomputes peers for each presence recipient. `server/src/auth.js` uses an in-memory event bus. Compute the peer list once per change. Before adding replicas, share event delivery and presence state. Verify updates and logout with two clients on separate instances.

### Low

11. **Feature wiring depends on registration order.** `server/src/mount.js` populates shared arrays such as providers, indexers and assistants. The health calculation in `server/src/devops.js` consumes earlier providers' output. Make dependencies explicit and test the assembled snapshot with optional integrations disabled.
12. **Large UI modules mix data access and interaction logic.** Extract workspace loading and socket lifecycle hooks from `client/src/App.jsx`. Separate upload progress, sharing and version controls in `client/src/pages/cloud.jsx`. Preserve the existing Bin reuse and cover each extracted interaction with component tests.

## Incomplete features and demo boundaries

These are implementation limits, not assumed product requirements. See also [known limitations](KNOWN_LIMITATIONS.md).

| Area | Current boundary | Suggested next step |
| --- | --- | --- |
| Documents | `server/src/storage.js` extracts embedded PDF text and DOCX text. Images bypass indexing. Scanned pages need OCR. | Explain unsupported input in the upload UI and offer OCR if scanned documents matter. |
| AI | `client/src/pages/ai.jsx` waits for a complete response. `server/src/ai.js` parses complete JSON. | Show retrieval and generation progress. Keep final citation checks if streaming is introduced. |
| Collaboration | `client/src/pages/chat.jsx` and `tasks.jsx` use reactions and text patterns for parts of polling and task creation. | Add explicit voting records if tallies are required. Keep human confirmation for ambiguous dates and names. |
| Knowledge | `server/src/knowledge.js` checks selected numeric differences over a bounded chunk set. | Show scan coverage and label results as candidates for human review. |
| GitHub and analytics | `server/src/devops.js` imports selected run and deployment data. Health history depends on workspace reads. | Distinguish missing observations from healthy days. Add report parsing if detailed test results are needed. |

## Verification record

- Ran `npm.cmd run lint` from the repository root. ESLint exited with code 0 and printed no diagnostics.
- Inspected test definitions in `server/tests/core.test.js`, `server/tests/flow.js`, `client/tests/components.test.jsx` and `e2e/workspace.spec.js`. They include account validation, application workflow, component interactions and browser journeys. Their presence does not establish passing results.
- Did not run the build, server or client test suites, browser tests, load tests or live provider checks. EmailJS delivery, S3 operations, Atlas search, Gemini responses, GitHub synchronization and deployment health remain unverified. The checks proposed above are future tests.
- For an interview demo, prepare a small text document with a known answer, show the source lines and version, then ask an unrelated question. Explain which provider mode is active. Use [testing guidance](TESTING.md) and [EmailJS setup](EMAILJS_SETUP.md) for environment-specific preparation.
