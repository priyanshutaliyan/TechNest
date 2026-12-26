import { randomUUID } from "node:crypto";
import { Space } from "../database/db.js";
import { check, log } from "./app.js";

export function worker(run, interval = 1000) {
  let stopped = false, timeout, active;
  function tick() {
    active = run().catch((error) => log.warn({ type: error.name }, "Worker failed"))
      .finally(() => {
        if (!stopped) timeout = setTimeout(tick, interval);
      });
  }
  tick();
  return async () => {
    stopped = true;
    clearTimeout(timeout);
    await active;
  };
}

export const retryAt = (attempt) =>
  new Date(Date.now() + Math.min(300000, 1000 * 2 ** Math.min(attempt, 9)));

// Admit operations and request deletion on the same document. A crashed
// process loses its lease even when it never gets to release it.
export async function acquire(w) {
  const id = randomUUID();
  const until = () => new Date(Date.now() + 120000);
  const result = await Space.updateOne(
    { _id: w, "cleanup.state": null },
    { $push: { operations: { _id: id, until: until() } } },
    { timestamps: false },
  );
  check(result.matchedCount, 403, "Workspace unavailable");
  const warn = () => log.warn("Workspace lease update failed");
  const heartbeat = setInterval(() => {
    Space.updateOne({ _id: w, "operations._id": id },
      { $set: { "operations.$.until": until() } }, { timestamps: false }).catch(warn);
  }, 30000);
  heartbeat.unref();
  return () => {
    clearInterval(heartbeat);
    return Space.updateOne({ _id: w },
      { $pull: { operations: { $or: [{ _id: id }, { until: { $lte: new Date() } }] } } },
      { timestamps: false }).catch(warn);
  };
}

export async function during(w, fn) {
  const release = await acquire(w);
  try {
    return await fn();
  } finally {
    await release();
  }
}
