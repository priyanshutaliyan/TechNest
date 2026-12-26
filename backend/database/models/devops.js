import { scoped } from "./core.js";
export const Build = scoped(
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
export const Delivery = scoped("Delivery", { key: String }, [
  [{ workspace: 1, key: 1 }, { unique: true }],
]);
export const Integration = scoped("GitHubIntegration", {
  repo: String,
  branch: String,
  description: String,
  commits: [Object],
  deployments: [Object],
});
export const Snapshot = scoped(
  "HealthSnapshot",
  { day: String, score: Number, bytes: Number },
  [[{ workspace: 1, day: 1 }, { unique: true }]],
);
