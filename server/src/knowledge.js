import { api, ok, check, log } from "./app.js";
import { id, Member } from "./db.js";
import { env, test } from "./config.js";
import { scoped, providers, announce } from "./workspace.js";
import { oid } from "./auth.js";
import { Chunk, generate } from "./ai.js";
import { Task } from "./tasks.js";
import { File, active, contents, changed } from "./files.js";
import { image, extract } from "./storage.js";
import { diffLines } from "diff";
import { z } from "zod";
export const Conflict = scoped(
  "KnowledgeConflict",
  {
    left: Object,
    right: Object,
    severity: String,
    title: String,
    resolution: String,
    state: { type: String, default: "Open" },
    assignee: id,
    history: [String],
    key: String,
  },
  [[{ workspace: 1, key: 1 }, { unique: true }]],
);
export async function scan(w, user) {
  const files = await File.find({ workspace: w, ...active() });
  const chunks = await Chunk.find({
    workspace: w,
    version: { $in: files.map((x) => x.current) },
  })
    .select("-embedding")
    .limit(500);
  const groups = new Map();
  for (const c of chunks) {
    const file = files.find((f) => f.current.equals(c.version));
    if (!file) continue;
    for (const [offset, line] of c.text.split("\n").entries()) {
      const match = line.match(
        /(node(?:\.js)?|python|java|port|react|mongodb|timeout|version)\b[^\d]{0,24}(\d+(?:\.\d+)*)/i,
      );
      if (!match) continue;
      const topic = match[1].toLowerCase().replace(".js", "");
      const list = groups.get(topic) || [];
      list.push({
        text: line.slice(0, 500),
        name: file.name,
        file: file.id,
        version: String(file.current),
        line: c.start + offset,
        value: match[2],
      });
      groups.set(topic, list);
    }
  }
  let total = 0;
  for (const [topic, items] of groups) {
    for (const left of items.slice(0, 20)) {
      const right = items.find(
        (x) =>
          x.file !== left.file &&
          x.value !== left.value &&
          x.version > left.version,
      );
      if (!right) continue;
      const key = [left.version, right.version, topic].join("-");
      if (await Conflict.exists({ workspace: w, key })) continue;
      let finding = {
        title: topic + " values differ",
        severity: "Medium",
        resolution:
          "Check the deployment requirement with the maintainers before updating either document.",
      };
      if (env.GEMINI_API_KEY)
        finding = z
          .object({
            title: z.string(),
            severity: z.enum(["Low", "Medium", "High"]),
            resolution: z.string(),
          })
          .parse(
            JSON.parse(
              await generate(
                "Review this potential contradiction. JSON {title,severity: Low or Medium or High,resolution}.",
                { left: left.text, right: right.text },
                "English",
                true,
              ),
            ),
          );
      const record = await Conflict.create({
        workspace: w,
        user,
        key,
        left,
        right,
        ...finding,
        history: ["Detected " + new Date().toISOString()],
      });
      await announce(
        w,
        user,
        "conflict",
        record.title,
        "/knowledge?id=" + record.id,
      );
      total++;
    }
  }
  return total;
}
export function optimizer(state) {
  const current = new Set(state.files.map((x) => String(x.current))),
    hashes = new Set();
  let reclaim = 0;
  const old = [],
    duplicates = [];
  for (const v of state.versions) {
    if (!current.has(v.id)) {
      old.push(v.id);
      reclaim += v.size;
    } else if (hashes.has(v.hash)) {
      duplicates.push(String(v.file));
      reclaim += v.size;
    } else hashes.add(v.hash);
  }
  return {
    old,
    duplicates,
    reclaim,
    cost: z.coerce
      .number()
      .nonnegative()
      .parse(env.COST_PER_GB || 0.023),
  };
}
export async function sweep() {
  const now = new Date(),
    soon = new Date(+now + 86400000);
  for (const f of await File.find({
    deleted: null,
    expires: { $ne: null, $lte: now },
  })) {
    const item = await File.findOneAndUpdate(
      { _id: f.id, deleted: null, expires: f.expires },
      { deleted: now, expired: now },
      { returnDocument: "after" },
    );
    if (item) {
      await changed(item);
      await announce(
        item.workspace,
        item.user,
        "expiry",
        "Expired " + item.name,
        "/bin",
      );
    }
  }
  for (const f of await File.find({
    deleted: null,
    expires: { $gt: now, $lte: soon },
    reminded: { $ne: true },
  })) {
    await announce(
      f.workspace,
      f.user,
      "expiry",
      "Expiring soon · " + f.name,
      "/cloud?id=" + f.id,
    );
    await File.updateOne({ _id: f.id }, { reminded: true });
  }
  for (const t of await Task.find({
    due: { $gt: now, $lte: soon },
    status: { $ne: "Completed" },
    reminded: { $ne: true },
  })) {
    await announce(
      t.workspace,
      t.user,
      "deadline",
      "Due soon · " + t.title,
      "/tasks?id=" + t.id,
    );
    await Task.updateOne({ _id: t.id }, { reminded: true });
  }
}
export function knowledge() {
  if (!test)
    setInterval(
      () => sweep().catch(() => log.warn("Expiry sweep failed")),
      60000,
    ).unref();
  providers.push(async (r, state) => ({
    conflicts: await Conflict.find({ workspace: r.w }).sort("-updatedAt"),
    optimizer: optimizer(state),
  }));
  api.post("/conflicts", async (r, s) => ok(s, await scan(r.w, r.user.id)));
  api.patch("/conflicts/:id", async (r, s) => {
    const c = await Conflict.findOne({
      workspace: r.w,
      _id: oid.parse(r.params.id),
    });
    check(c, 404);
    if (r.body.assignee) {
      check(
        await Member.exists({
          workspace: r.w,
          user: oid.parse(r.body.assignee),
        }),
      );
      c.assignee = r.body.assignee;
    } else
      c.state = z.enum(["Resolved", "Dismissed", "Open"]).parse(r.body.state);
    c.history.push(
      r.user.name +
        " · " +
        (r.body.assignee || c.state) +
        " · " +
        new Date().toISOString(),
    );
    await c.save();
    await announce(
      r.w,
      r.user.id,
      "conflict",
      c.title + " · " + c.state,
      "/knowledge?id=" + c.id,
    );
    ok(s);
  });
  api.post("/file-versions/:id/compare", async (r, s) => {
    const f = await File.findOne({
      workspace: r.w,
      _id: oid.parse(r.params.id),
      ...active(),
    });
    check(f && !image(f.type));
    const [a, b] = await Promise.all(
      ["a", "b"].map(async (k) =>
        extract(f.type, await contents(f, oid.parse(r.body[k]))),
      ),
    );
    check(a.length + b.length < 500000);
    const diff = diffLines(a, b, { timeout: 1000 });
    check(diff, 400, "Diff too large");
    ok(s, {
      diff,
      summary: r.body.explain
        ? await generate(
            "Explain these changes.",
            diff.filter((x) => x.added || x.removed),
            r.user.language,
          )
        : "",
    });
  });
  api.post("/analytics/cleanup", async (r, s) => {
    const files = await File.find({ workspace: r.w, ...active() }).select(
      "name size lastUsed",
    );
    ok(
      s,
      await generate(
        "Recommend cleanup without deleting files.",
        files,
        r.user.language,
      ),
    );
  });
}
