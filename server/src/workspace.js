import { api, ok, check } from "./app.js";
import { model, id, Member, Space } from "./db.js";
import { bus, oid } from "./auth.js";
import mongoose from "mongoose";
export const scoped = (name, fields, indexes = []) =>
  model(
    name,
    {
      workspace: { type: id, required: true, ref: "Workspace" },
      user: { type: id, ref: "User" },
      ...fields,
    },
    [[{ workspace: 1, createdAt: -1 }], ...indexes],
  );
export const Activity = scoped("ActivityLog", {
  type: String,
  text: String,
  path: String,
  bytes: Number,
});
export const Notice = scoped(
  "Notification",
  { type: String, text: String, path: String, read: Boolean },
  [[{ workspace: 1, user: 1, read: 1 }]],
);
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
    const { Version } = await import("./files.js");
    const { remove } = await import("./storage.js");
    const result = await Space.deleteOne({ _id: r.w, owner: r.user.id });
    check(result.deletedCount, 409);
    for await (const version of Version.find({ workspace: r.w }).cursor())
      await remove(version.key);
    await Promise.all(
      Object.values(mongoose.models)
        .filter((m) => m.schema.path("workspace"))
        .map((m) => m.deleteMany({ workspace: r.w })),
    );
    bus.emit("update", r.w, "deleted");
    ok(s);
  });
}
