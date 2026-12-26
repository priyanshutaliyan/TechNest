# Verification

Use Node 24 and run the following from the root.

```powershell
npm.cmd ci
npm.cmd run lint
npm.cmd test
npm.cmd run build
npx.cmd playwright install chromium --only-shell
npm.cmd run e2e
docker compose config --quiet
docker compose build
```

Jest invokes a Supertest and Socket.IO workflow as an isolated Node process. The temporary MongoDB instance ignores MONGODB_URI. The workflow uses local storage, a test mailbox, and controlled provider behavior. Vitest runs component interactions in jsdom. Playwright starts the built application on 127.0.0.1 port 5087 with its own MongoDB instance. Only the test process can access the mailbox. Screenshots are written from Chromium into docs.

For opt-in external connectivity, use a dedicated test Atlas database and S3 bucket with narrowly scoped permissions and a Gemini project. Configure backend/.env, set LIVE_CHECK=yes and run `node backend/tests/live.js`. This issues HeadBucket, MongoDB ping and a small billable embedding request. It does not establish full retrieval quality. Verify email via [the developer inbox procedure](EMAILJS_SETUP.md). To verify GitHub, connect a repository you control, sync a known run and compare status and branch against Actions. Trigger a workflow through GitHub and verify the delivery, notification and single stored run.

Manual checks still needed include two browsers with separate profiles, IME and assistive technology use, large files, private S3 CORS and production TLS. Use only fictional data.

For an additional native Windows smoke check run node client/e2e/check-dev.mjs after seeding, with ports 5000 and 5175 available. The script starts a local API, Vite and a headless Chromium instance and checks the fictional account. Run node backend/scripts/check-pdf.js to generate a tiny PDF in memory and check text extraction.
