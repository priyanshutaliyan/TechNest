# Architecture

The browser uses React Router, Redux Toolkit for display state, Axios with cookies for REST and Socket.IO for presence, delivery acknowledgements and data invalidation. Vite and Nginx route both protocols to Express. The root npm workspace shares validation with both packages.

```
Browser → /api/v1 → session + membership → feature handler → MongoDB
       ↘ /socket.io → authorized events ↗             ↘ private object adapter
                                                       ↘ Gemini / GitHub / EmailJS
```

## Data ownership

User owns an email identity, hidden bcrypt hash and separate hidden action digests. Session records and security events use the user ID. There is one token tied to a server-side session with a fixed expiration. Workspace.owner is authoritative. WorkspaceMember has a unique workspace/user pair and a fallback role for ownership transfer. Invitation stores a digest. Folder parent IDs support nesting. File points at a current FileVersion. Each version has a unique storage key, SHA-256 content hash and byte count. SharedLink points to the file and expires at read time. DocumentChunk stores normalized lines and optional vector data, scoped by workspace and version.

Channel.people is empty for public workspace channels or contains both DM participants. Each Message is separate, with a unique workspace/user/client ID, reply ID and reader IDs. AIConversation and AIMessage are user-private within a workspace. Tasks store change notes, attachments and references to public messages. Private chat never enters the shared activity feed. Notifications are per user. KnowledgeConflict preserves source snapshots. Build keys combine repository, workspace and run ID. Delivery records deduplicate callbacks. Daily HealthSnapshot rows update when the dashboard loads.

## Runtime

Express verifies the signed cookie, checks user version, expiry and session revocation, then resolves the workspace. Protected writes require a custom header with restricted origin policy. Socket joins and inbound events repeat session and membership checks. Update events cause clients to read current state using REST. A minute timer evaluates file expiry and reminders. Expired links and files are denied independently of that timer.

File text is decoded as UTF-8 or extracted with pdf-parse or Mammoth. Retrieval uses overlapping line groups. Atlas candidates must match current authorized versions, then pass a similarity threshold and metadata checks. Gemini returns evidence indexes. The server maps those to real source metadata. Without Gemini, matches are plain excerpts. Raw HTML is never executed.

## Health

Available ratios are successful / successful plus failed runs (30), completed / total tasks (25), reviewed / total findings (20), retained nonduplicate current bytes / all stored bytes (15), and non-overdue / total tasks (10). Each is rounded to percent, weighted and divided by available weight. Empty denominators are omitted. The score is unavailable when no signals exist.