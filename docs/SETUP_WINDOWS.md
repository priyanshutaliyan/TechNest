# Windows and VS Code

1. Install Node.js 24 LTS, Git and VS Code. Reopen PowerShell and verify with `node -v` and `npm.cmd -v`.
2. In VS Code select File → Open Folder → cloudnest-ai. Open Terminal → New Terminal. The root includes PLAN.md, client, server and package-lock.json.
3. Run `npm.cmd ci`. Use npm.cmd if script execution policy blocks npm.ps1.
4. For the simplest local demo leave backend/.env absent. Run `npm.cmd run seed` once before starting the server. A local mongod process will run with data in .local/data. On a fresh computer mongodb-memory-server downloads a binary on first use. Alternatively install MongoDB Community and set MONGODB_URI=mongodb://127.0.0.1:27017/cloudnest in backend/.env. Keep only one process using a local data directory.
5. Run `npm.cmd run dev`. Wait for the log on port 5000 and the Vite URL. Visit http://localhost:5173/login using localhost as configured. Enter priyanshu@demo.invalid and CloudDemo!2026. These credentials are only for the fictional seed.
6. Open My Cloud and preview README.md. In AI Assistant ask “What port does the Aurora gateway use?” and check line 2. Local mode will show excerpts. Open Knowledge Center to review the runtime mismatch. Use Ctrl+K to search.
7. Press Ctrl+C in the terminal to stop. For live verification, copy backend/.env.example to backend/.env, configure [EmailJS](EMAILJS_SETUP.md) and restart. Never put private values in client/.env. A test mailbox exists only inside its Node process. Run `npm.cmd run build`, `npx.cmd playwright install chromium --only-shell`, then `npm.cmd run e2e` to exercise that path.
8. Docker Desktop is optional. Choose Linux containers. Stop the native servers before starting `docker compose up --build`. In another terminal run `docker compose exec backend node backend/database/seeds/seed.js`. Docker has separate persistent volumes. Stop with `docker compose stop` to keep data.

If ports 5173 or 5000 are busy, stop your other copy before restarting. If there is a lock on the database, close the running local server before seeding again. If a live credential is unavailable, clear its environment setting and use the documented local mode.