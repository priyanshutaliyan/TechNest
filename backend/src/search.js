import { api, ok } from "./app.js";
import { Member } from "../database/db.js";
import { File, Folder, active, Version } from "./files.js";
import { Message, Channel } from "./chat.js";
import { Conversation, Chunk } from "./ai.js";
import { Task } from "./tasks.js";
import { Conflict } from "./knowledge.js";
import { Notice } from "./workspace.js";
import { z } from "zod";
export function search() {
  const resources = {
    files: File,
    folders: Folder,
    "file-versions": Version,
    tasks: Task,
    notifications: Notice,
    conflicts: Conflict,
    conversations: Conversation,
    channels: Channel,
    members: Member,
  };
  function query(r, model) {
    const q = { workspace: r.w };
    if (model === File) Object.assign(q, active());
    if (model === Conversation || model === Notice) q.user = r.user.id;
    if (model === Channel)
      q.$or = [{ people: { $size: 0 } }, { people: r.user.id }];
    return q;
  }
  for (const [path, model] of Object.entries(resources))
    api.get("/" + path, async (r, s) => {
      const page = z.coerce
        .number()
        .int()
        .min(1)
        .max(10000)
        .default(1)
        .parse(r.query.page);
      ok(
        s,
        await model
          .find(query(r, model))
          .select("-key")
          .sort("-createdAt")
          .skip((page - 1) * 50)
          .limit(50),
      );
    });
  api.get("/search", async (r, s) => {
    const term = z.string().trim().min(1).max(120).parse(r.query.q);
    const regex = {
      $regex: term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      $options: "i",
    };
    const channels = await Channel.find(query(r, Channel)).distinct("_id");
    const versions = await Chunk.find({ workspace: r.w, text: regex })
      .limit(50)
      .select("version");
    const out = [];
    for (const [type, model, key, path] of [
      ["Documents", File, "name", "cloud"],
      ["Folders", Folder, "name", "cloud"],
      ["Messages", Message, "text", "chat"],
      ["Tasks", Task, "title", "tasks"],
      ["Conflicts", Conflict, "title", "knowledge"],
      ["Conversations", Conversation, "name", "ai"],
    ]) {
      const q = query(r, model);
      if (model === Message)
        q.channel = { $in: ["general", ...channels.map(String)] };
      const filter =
        model === File
          ? {
              $and: [
                q,
                {
                  $or: [
                    { name: regex },
                    { current: { $in: versions.map((v) => v.version) } },
                  ],
                },
              ],
            }
          : { ...q, [key]: regex };
      for (const x of await model.find(filter).limit(12))
        out.push({
          type,
          text: x[key].slice(0, 120),
          path: "/" + path + "?id=" + x.id,
        });
    }
    for (const m of await Member.find({ workspace: r.w }).populate({
      path: "user",
      select: "name",
      match: { name: regex },
    }))
      if (m.user)
        out.push({ type: "Members", text: m.user.name, path: "/settings" });
    ok(s, out);
  });
}
