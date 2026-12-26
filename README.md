# CloudNest AI

**Your Cloud. Your Team. One Intelligent Workspace.**

A MERN engineering workspace for the Frigga Cloud developer internship assessment by **Priyanshu Taliyan**, MCA student at Lovely Professional University.

Teams often make a decision in chat, leave conflicting runtime versions in two guides and discover the discrepancy in a failed deployment. CloudNest links conversations, tasks, versioned documents and builds inside a workspace with server-enforced roles. Its local search returns source excerpts. With Gemini configured, the assistant can interpret retrieved evidence.

![CloudNest landing page](docs/landing.png)
![Fictional workspace in Chromium](docs/dashboard.png)

## Try the local project

Use Node.js 24 LTS. From the directory with this README, install the locked dependencies, create the optional local demo and start both services. A separate MongoDB installation is optional. Without a URI, a local MongoDB binary is downloaded on first use and a persistent database lives under .local/data. The seed and dev commands must run sequentially. Keep .local private.

```powershell
npm.cmd ci
npm.cmd run seed
npm.cmd run dev
```

Open [the login page](http://localhost:5173/login). The fictional **Frigga Engineering Demo** account is **priyanshu@demo.invalid** with password **CloudDemo!2026**. Use this only with a local disposable database. Passwords are bcrypt hashes. No development login bypass exists. Without configured email, use the seeded account. A new registration remains pending until verified. A development signing key is generated per process unless you provide a stable JWT_ACCESS_SECRET.

1. Preview README.md in My Cloud. Ask Nest AI “What port does the Aurora gateway use?” and verify **8012** against the second line.
2. Review the Node.js 22 versus 18 requirement in Knowledge Center. Assign a reviewer without modifying either file.
3. In Team Chat open the suggested task on a message. Confirm the details before creation. Move it to In Progress. Review project health and the activity feed.
4. Upload a changed Markdown version and compare it with the previous one. Restore as a new version if desired.
5. Use Settings to create a 24-hour invitation. Open it in another browser profile with another verified account to try collaboration.

The standard npm commands work on other platforms by replacing npm.cmd with npm. Separate scripts include dev:client, dev:server, build, start, lint, test, e2e and seed. The health endpoint is [GET /api/v1/health](http://localhost:5000/api/v1/health) when running natively. For a single-server build run npm run build and npm start with CLIENT_URL=http://localhost:5000 in server/.env. Use port 5173 for the normal development proxy.

## Containers

```powershell
docker compose up --build
```

Open a second terminal and run `docker compose exec server node server/scripts/seed.js`. The client is on http://localhost:5173. Nginx proxies /api and /socket.io. MongoDB and object files have their own persistent volumes. Compose binds to loopback and uses a development database. Do not run native Vite and Compose on the same port.

## Configuration and deployment

No environment file is needed for the seeded local workflow. Configure server/.env using server/.env.example for optional services. An enabled service requires its corresponding keys. Use the same origin in CLIENT_URL and the address bar. Client variables are public. The default relative API and socket paths work behind a proxy. No API keys belong in VITE variables.

- **Identity and mail.** Follow [EmailJS setup](docs/EMAILJS_SETUP.md). The server owns all three templates and recipients. Set EMAIL_DRIVER=emailjs, service and template IDs, keys and support address. Test mode requires explicit opt-in and has no public inbox. In production set NODE_ENV=production, a high-entropy JWT_ACCESS_SECRET of at least 32 characters, HTTPS CLIENT_URL, MONGODB_URI and live email settings. ACCESS_TOKEN_TTL defaults to 7d. There is one revocable session JWT. The sample refresh, SMTP, GitHub OAuth and APP_URL settings are reserved and unused.
- **MongoDB Atlas.** Create a cluster, a database-scoped user and restricted network access for the backend. Put the connection string including database name in MONGODB_URI. Create an Atlas vector search index named documents on documentchunks using [this JSON](docs/vector-index.json). Match EMBEDDING_DIMENSIONS to the index. Use VECTOR_INDEX_NAME to enable vector queries. Upload new versions to reindex existing local documents after enabling embeddings.
- **AWS S3.** Set STORAGE_DRIVER=s3, AWS_REGION and AWS_S3_BUCKET. Keep public access blocked, object ownership enforced and encryption enabled. Grant a dedicated server role only object Get, Put and Delete on the private bucket. Prefer the SDK role chain over static keys. Allow GET from the exact web origin in bucket CORS when using browser redirects. Downloads are authorized before short-lived signing. Configure MAX_UPLOAD_SIZE_MB and keep proxy limits aligned. Local files are under .local/uploads. Changing drivers does not migrate content.
- **Gemini.** Use GEMINI_API_KEY, GEMINI_MODEL and EMBEDDING_MODEL with models available to your project. Indexing sends extracted text to the embedding service. Do not upload secrets. Review the [retrieval design](docs/ARCHITECTURE.md). Local keyword excerpts work without billing or an API key.
- **GitHub Actions.** As owner enter owner/repository in DevOps Center. Public metadata uses the GitHub API. For a private repository or job logs configure GITHUB_WORKSPACE to the displayed workspace ID, GITHUB_REPO to the exact repository and GITHUB_TOKEN to a narrowly scoped read-only token. Set GITHUB_WEBHOOK_SECRET and configure a JSON workflow_run webhook to the public HTTPS /api/v1/github/webhook endpoint with the same secret. Webhooks use the original request bytes. Refresh commits and deployments with Sync. This app never triggers a deployment.
- **Hosting.** Serve client/dist with SPA fallback and forward /api and WebSocket upgrades to a long-lived Node service. Alternatively use Express to serve the built client. Terminate TLS before the app. Use a single backend instance until jobs and socket coordination have shared infrastructure. Keep credentials in the host secret store and maintain backups. No external deployment is configured.

## Stack, structure and verification

React, Vite, Tailwind, Redux Toolkit, React Router, Axios, React Hook Form, Zod, Lucide, Framer Motion, Recharts, dnd-kit, React Dropzone and Markdown power client/src. Express, Mongoose, Socket.IO, JWT cookies, bcrypt, Multer, Pino and the AWS and Google SDKs live in server/src. shared contains common schemas and task states. server/scripts contains local fixtures. docs covers delivery and integration decisions. See [database design and Socket.IO](docs/ARCHITECTURE.md), [API](docs/API.md), [Windows setup](docs/SETUP_WINDOWS.md) and [testing](docs/TESTING.md).

CI installs from package-lock.json, runs ESLint, Jest/Supertest, Vitest, Vite, Playwright and Docker builds. See [progress](PROGRESS.md) for actual results. This implementation was developed with Codex assistance. The [Code0 activity template](docs/AI_USAGE.md) is intentionally unfilled. No Code0 use is claimed.

Review [known limitations](docs/KNOWN_LIMITATIONS.md) before evaluating production use. Priorities for further work are durable ingestion and email jobs, narrower page-specific queries, external service verification, and multi-instance synchronization.