import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { api, ok, check } from "./app.js";
import { env } from "./config.js";
import { Space } from "./db.js";
import { scoped, providers, announce } from "./workspace.js";
import { generate, redact } from "./ai.js";
import { buildContext } from "./tasks.js";
import { oid } from "./auth.js";
import { bus } from "./auth.js";
const Build = scoped(
  "Build",
  {
    repo: String,
    run: Number,
    name: String,
    branch: String,
    status: String,
    duration: Number,
    url: String,
    started: Date,
    stamp: Date,
    sha: String,
  },
  [[{ workspace: 1, repo: 1, run: 1 }, { unique: true }]],
);
const Delivery = scoped("Delivery", { key: String }, [
  [{ workspace: 1, key: 1 }, { unique: true }],
]);
const Integration = scoped("GitHubIntegration", {
  repo: String,
  branch: String,
  description: String,
  commits: [Object],
  deployments: [Object],
});
const Snapshot = scoped(
  "HealthSnapshot",
  { day: String, score: Number, bytes: Number },
  [[{ workspace: 1, day: 1 }, { unique: true }]],
);
export function health({ tasks, conflicts, usage, optimizer, builds }) {
  const done = builds.filter((x) => ["success", "failure"].includes(x.status));
  const metrics = [];
  const add = (name, weight, n, d, hint) => {
    if (d)
      metrics.push({ name, weight, value: Math.round((100 * n) / d), hint });
  };
  add(
    "Build success",
    30,
    done.filter((x) => x.status === "success").length,
    done.length,
    "Review failed jobs",
  );
  add(
    "Tasks complete",
    25,
    tasks.filter((x) => x.status === "Completed").length,
    tasks.length,
    "Finish work in review",
  );
  add(
    "Knowledge reviewed",
    20,
    conflicts.filter((x) => x.state !== "Open").length,
    conflicts.length,
    "Review open findings",
  );
  add(
    "Storage efficiency",
    15,
    usage - optimizer.reclaim,
    usage,
    "Review duplicates and old versions",
  );
  add(
    "Tasks without overdue work",
    10,
    tasks.filter(
      (x) => x.status === "Completed" || !x.due || x.due >= new Date(),
    ).length,
    tasks.length,
    "Revisit missed deadlines",
  );
  return {
    metrics,
    score: metrics.length
      ? Math.round(
          metrics.reduce((n, m) => n + m.value * m.weight, 0) /
            metrics.reduce((n, m) => n + m.weight, 0),
        )
      : null,
  };
}
const allowed = (workspace, repo) =>
  env.GITHUB_WORKSPACE === String(workspace) && env.GITHUB_REPO === repo;
async function github(workspace, repo, path, raw = false) {
  const headers = { Accept: "application/vnd.github+json" };
  if (allowed(workspace, repo) && env.GITHUB_TOKEN)
    headers.Authorization = "Bearer " + env.GITHUB_TOKEN;
  const res = await fetch("https://api.github.com/repos/" + repo + path, {
    headers,
    signal: AbortSignal.timeout(15000),
  });
  check(res.ok, 400, "Repository or GitHub data unavailable");
  return raw ? res.text() : res.json();
}
async function store(space, run, notify = false) {
  const key = { workspace: space.id, repo: space.repo, run: run.id };
  const old = await Build.findOne(key);
  if (old && old.stamp >= new Date(run.updated_at)) return;
  const b = await Build.findOneAndUpdate(
    key,
    {
      name: run.name,
      branch: run.head_branch,
      status: run.conclusion || run.status,
      started: run.run_started_at,
      stamp: run.updated_at,
      url: run.html_url,
      sha: run.head_sha,
      duration:
        run.run_started_at && run.conclusion
          ? Math.max(
              0,
              (Date.parse(run.updated_at) - Date.parse(run.run_started_at)) /
                1000,
            )
          : null,
    },
    { upsert: true, returnDocument: "after" },
  );
  if (notify)
    await announce(
      space.id,
      space.owner,
      "build",
      b.name + " · " + b.status,
      "/devops?id=" + b.id,
    );
}
export function webhook() {
  api.post("/github/webhook", async (r, s) => {
    check(env.GITHUB_WEBHOOK_SECRET, 503);
    const given = Buffer.from(r.get("x-hub-signature-256") || "");
    const expected = Buffer.from(
      "sha256=" +
        createHmac("sha256", env.GITHUB_WEBHOOK_SECRET)
          .update(r.raw)
          .digest("hex"),
    );
    check(
      given.length === expected.length && timingSafeEqual(given, expected),
      401,
    );
    if (r.get("x-github-event") !== "workflow_run") return ok(s);
    const key = z.string().min(1).max(100).parse(r.get("x-github-delivery"));
    const repo = z.string().parse(r.body.repository.full_name);
    for (const space of await Space.find({ repo })) {
      if (r.body.repository.private && !allowed(space.id, repo)) continue;
      const result = await Delivery.updateOne(
        { workspace: space.id, key },
        { $setOnInsert: { key } },
        { upsert: true },
      );
      if (result.upsertedCount) await store(space, r.body.workflow_run, true);
    }
    ok(s);
  });
}
export function devops() {
  buildContext.push((r) =>
    Build.findOne({ workspace: r.w, repo: r.space.repo }).sort("-started"),
  );
  providers.push(async (r, state) => {
    const q = { workspace: r.w, repo: r.space.repo };
    state.builds = r.space.repo
      ? await Build.find(q).sort("-started").limit(100)
      : [];
    const h = health(state),
      day = new Date().toISOString().slice(0, 10);
    await Snapshot.updateOne(
      { workspace: r.w, day },
      { score: h.score, bytes: state.usage },
      { upsert: true },
    );
    return {
      health: h,
      trend: (
        await Snapshot.find({ workspace: r.w }).sort("-day").limit(30)
      ).reverse(),
      integration: r.space.repo ? await Integration.findOne(q) : null,
    };
  });
  api.get("/builds", async (r, s) =>
    ok(
      s,
      r.space.repo
        ? await Build.find({ workspace: r.w, repo: r.space.repo })
            .sort("-started")
            .limit(100)
        : [],
    ),
  );
  api.get("/analytics", async (r, s) =>
    ok(s, await Snapshot.find({ workspace: r.w }).sort("-day").limit(30)),
  );
  api.post("/github", async (r, s) => {
    check(r.role === "Owner", 403);
    const repo = z
      .string()
      .regex(/^[\w-]+\/[\w.-]+$/)
      .parse(r.body.repo);
    check(!repo.endsWith("/.") && !repo.endsWith("/.."));
    const get = (p) => github(r.w, repo, p);
    const [info, commits, runs, deps] = await Promise.all([
      get(""),
      get("/commits?per_page=8"),
      get("/actions/runs?per_page=30"),
      get("/deployments?per_page=5").catch(() => []),
    ]);
    r.space.repo = repo;
    const deployments = await Promise.all(
      deps.map(async (d) => ({
        environment: d.environment,
        status:
          (await get("/deployments/" + d.id + "/statuses").catch(() => []))[0]
            ?.state || "Unknown",
      })),
    );
    await Integration.findOneAndUpdate(
      { workspace: r.w },
      {
        repo,
        branch: info.default_branch,
        description: info.description,
        commits: commits.map((c) => ({
          sha: c.sha,
          text: c.commit.message,
          url: c.html_url,
        })),
        deployments,
      },
      { upsert: true },
    );
    await r.space.save();
    for (const run of runs.workflow_runs) await store(r.space, run);
    bus.emit("update", r.w, "build");
    ok(s);
  });
  api.delete("/github", async (r, s) => {
    check(r.role === "Owner", 403);
    r.space.repo = undefined;
    await r.space.save();
    await Integration.deleteMany({ workspace: r.w });
    ok(s);
  });
  api.post("/builds/:id", async (r, s) => {
    const repo = r.space.repo,
      b = await Build.findOne({
        _id: oid.parse(r.params.id),
        workspace: r.w,
        repo,
      });
    check(repo && b, 404);
    const get = (p, raw) => github(r.w, repo, p, raw);
    const { jobs } = await get("/actions/runs/" + b.run + "/jobs");
    const results = jobs.map((j) => ({
      name: j.name,
      status: j.conclusion,
      steps: j.steps?.map((x) => [x.name, x.conclusion]),
    }));
    if (!r.body.explain) return ok(s, { results });
    check(
      allowed(r.w, repo) && r.role === "Owner",
      403,
      "Configure repository log access",
    );
    const job = jobs.find((j) => j.conclusion === "failure");
    check(job, 404, "No failed jobs");
    const logs = redact(await get("/actions/jobs/" + job.id + "/logs", true))
      .split("\n")
      .map((text, i) => ({ line: i + 1, text: text.slice(0, 500) }))
      .filter((x) => /error|failed|exception/i.test(x.text))
      .slice(-24);
    check(logs.length, 404, "No error lines available");
    ok(s, {
      results,
      logs,
      analysis: await generate(
        "Identify likely causes and propose fixes. Refer to supplied line numbers only.",
        logs,
        r.user.language,
      ),
    });
  });
}
