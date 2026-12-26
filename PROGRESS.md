# Local implementation checkpoints

Checks mark local phase milestones. See open requirements below for partial or externally blocked behavior.

- [x] Workspace, UI primitives and build
- [x] Identity, sessions and workspace roles
- [x] Landing, navigation and dashboard
- [x] Private storage and versions
- [x] Realtime communication and notifications
- [x] Document retrieval and Gemini
- [x] Tasks and catch-up
- [x] Knowledge, expiry and cleanup
- [x] GitHub and project metrics
- [x] Quality checks, containers and handover

Phase 1 — Shared components, routing, Tailwind. bcrypt 11 measured 152 ms. Startup and Vite passed.

Phase 2 — Shared validation, pending accounts, reset races, authorization. Jest passed. Startup and Vite passed.

Phase 3 — Workspace shell, landing and dashboard. Two-member query passed. Startup and Vite passed.

Phase 4 — File validation, upload, preview, download and share-link creation tested locally. Startup and Vite passed.

Phase 5 — Two Socket.IO clients, persisted chat, acknowledgements and duplicate prevention. Startup and Vite passed.

Phase 6 — Local extraction, keyword grounding, source IDs and no-evidence behavior tested. Live vector and model calls pending. Startup and Vite passed.

Phase 7 — Approved message-to-task persisted and visible to second member. Startup and Vite passed.

Phase 8 — Two conflicting Node.js passages detected and stored. Diff, expiry and optimizer implemented. Startup and Vite passed.

Phase 9 — Health missing-data and normalized score tests, GitHub owner guard. No live GitHub calls. Startup and Vite passed.

Phase 10 ? ESLint and Vite passed. Nine Jest cases include the isolated Supertest workflow. Five Vitest/RTL checks and three Playwright scenarios passed. Verified browser navigation at 375, 768, 1024 and 1440 pixels. Native development sign-in passed. Docker images built, PDF text extraction passed on Windows and Linux, and all three services reported healthy. Tested login and logout via Nginx.

## Open requirements

- [ ] Live developer inbox verification, reset and password-change delivery
- [ ] Live private S3, Atlas vector search and Gemini quality checks
- [ ] Live GitHub webhook, build-log analysis and hosted CI execution
- [ ] Streaming answers, richer chat receipts, team AI context and subtasks
- [ ] Durable jobs, production scale, full accessibility and all-control coverage
- [ ] Actual Code0 activity evidence from the developer

See [implementation limits](docs/KNOWN_LIMITATIONS.md) for details.
