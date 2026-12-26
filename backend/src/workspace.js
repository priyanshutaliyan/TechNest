import { Activity, Notice } from "../database/models/workspace.js";
export { Activity, Notice };
import { api, ok, check } from "./app.js";
import { Member, Space, deleteWorkspaceRecords } from "../database/db.js";
import { bus, oid } from "./auth.js";
import { randomUUID } from "node:crypto";
import { retryAt } from "./jobs.js";
import { Version } from "../database/models/files.js";
import { remove } from "./storage.js";

export async function cleanupOne(erase = remove) {
  const claim = randomUUID();
  const now = new Date();
  const lease = () => new Date(Date.now() + 60000);
  const space = await Space.findOneAndUpdate({
    "cleanup.state": { $in: ["pending", "failed", "processing"] },
    "cleanup.next": { $lte: now },
    "operations.until": { $not: { $gt: now } },
  }, {
    "cleanup.state": "processing", "cleanup.claim": claim,
    "cleanup.next": lease(), $inc: { "cleanup.attempts": 1 },
  }, { returnDocument: "after", sort: { "cleanup.next": 1 } });
  if (!space) return;
  const owned = { _id: space.id, "cleanup.claim": claim };
  const renew = async () => (await Space.updateOne(owned, {
    "cleanup.next": lease(),
  })).matchedCount;
  try {
    for await (const version of Version.find({ workspace: space.id }).cursor()) {
      if (!(await renew())) return;
      await erase(version.key);
    }
    if (!(await renew())) return;
    await deleteWorkspaceRecords(space.id);
    await Space.deleteOne(owned);
  } catch (error) {
    await Space.updateOne(owned, {
      "cleanup.state": "failed", "cleanup.error": error.name || "Error",
      "cleanup.next": retryAt(space.cleanup.attempts),
    });
  }
}
export async function announce(w, user, type, text, path, bytes, only) {
  const item = { workspace: w, type, text, path, bytes };
  if (!only) await Activity.create({ ...item, user });
  const members = await Member.find({
    workspace: w,
    ...(only ? { user: { $in: only } } : {}),
  }).populate("user", "muted");
  await Notice.insertMany(
    members
      .filter((m) => m.user && !m.user.muted.includes(type))
      .map((m) => ({ ...item, user: m.user.id, read: false })),
  );
  bus.emit("update", w, type, only);
}
export const providers = [];
export function workspace() {
  api.get("/workspaces", async (r, s) => {
    const q = { workspace: r.w };
    const state = {
      space: r.space,
      role: r.role,
      seen: r.member.seen,
      members: await Member.find(q)
        .populate("user", "name avatar")
        .then((ms) =>
          ms
            .filter((m) => m.user)
            .map((m) => ({
              id: m.user.id,
              name: m.user.name,
              avatar: m.user.avatar,
              role: r.space.owner.equals(m.user.id) ? "Owner" : m.role,
            })),
        ),
      activity: await Activity.find(q).sort("-createdAt").limit(500),
      notifications: await Notice.find({ ...q, user: r.user.id })
        .sort("-createdAt")
        .limit(100),
    };
    for (const provide of providers)
      Object.assign(state, await provide(r, state));
    ok(s, state);
  });
  api.post("/notifications", async (r, s) => {
    await Notice.updateMany(
      {
        workspace: r.w,
        user: r.user.id,
        ...(r.body.id ? { _id: oid.parse(r.body.id) } : {}),
      },
      { read: true },
    );
    ok(s);
  });
  api.post("/activity/seen", async (r, s) => {
    r.member.seen = new Date();
    await r.member.save();
    ok(s);
  });
  api.delete("/workspaces", async (r, s) => {
    check(r.role === "Owner" && r.body.name === r.space.name, 403);
    const result = await Space.updateOne(
      { _id: r.w, owner: r.user.id, name: r.body.name, "cleanup.state": null },
      { cleanup: { state: "pending", next: new Date(), attempts: 0 }, $inc: { __v: 1 } },
    );
    check(result.matchedCount, 409);
    bus.emit("update", r.w, "deleted");
    ok(s, { state: "pending", id: r.w }, 202);
  });
}
