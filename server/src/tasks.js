import { api, ok, check } from "./app.js";
import { id, Member } from "./db.js";
import { oid, title } from "./auth.js";
import { scoped, providers, announce, Activity } from "./workspace.js";
import { Message, channel, assistants, send } from "./chat.js";
import { answer, generate } from "./ai.js";
import { File, active } from "./files.js";
import { env } from "./config.js";
import { z } from "zod";
import { columns } from "../../shared/tasks.js";
export const Task = scoped("Task", {
  title: String,
  description: String,
  status: String,
  priority: String,
  assignee: id,
  due: Date,
  labels: String,
  subtasks: String,
  file: id,
  message: id,
  comments: [{ author: String, text: String, at: Date }],
  history: [String],
  reminded: Boolean,
});
const fields = z.object({
  title,
  description: z.string().max(4000).default(""),
  status: z.enum(columns).default("Backlog"),
  priority: z.enum(["Low", "Normal", "High", "Urgent"]).default("Normal"),
  assignee: oid.nullish(),
  due: z.coerce.date().nullish(),
  labels: z.string().max(200).optional(),
  subtasks: z.string().max(2000).optional(),
  file: oid.nullish(),
  message: oid.optional(),
});
export const buildContext = [];
export function tasks() {
  providers.push(async (r) => ({
    tasks: await Task.find({ workspace: r.w }).sort("-updatedAt"),
  }));
  api.post("/tasks", save);
  api.patch("/tasks/:id", save);
  api.delete("/tasks/:id", async (r, s) => {
    const item = await Task.findOneAndDelete({
      _id: oid.parse(r.params.id),
      workspace: r.w,
    });
    check(item, 404);
    await announce(r.w, r.user.id, "task", "Deleted " + item.title, "/tasks");
    ok(s);
  });
  api.post("/catch-up", async (r, s) => {
    const start = z.coerce.date().parse(r.body.start),
      end = z.coerce.date().parse(r.body.end);
    const events = await Activity.find({
      workspace: r.w,
      createdAt: { $gte: start, $lte: end },
    })
      .sort("-createdAt")
      .limit(100);
    ok(
      s,
      await generate(
        "Summarize missed updates, decisions, unresolved issues and next steps.",
        events.map((x) => x.text),
        r.user.language,
      ),
    );
  });
  assistants.push(async (r, m) => {
    const text = m.text;
    if (
      !/^(@NestAI\b|\/(tasks|summary|status|files|assign|poll)\b)/i.test(text)
    )
      return;
    const respond = (text) =>
      send(
        r,
        {
          channel: m.channel,
          text: text.slice(0, 5900),
          reply: m.id,
          clientId: crypto.randomUUID(),
        },
        true,
      );
    try {
      if (text.startsWith("/poll"))
        return respond("Vote with 👍 or 👎 on the original message.");
      if (text.startsWith("/assign"))
        return respond(
          "Choose Create task on your message and confirm the assignee and deadline.",
        );
      const q = { workspace: r.w };
      const tasks = await Task.find({ ...q, status: { $ne: "Completed" } })
        .limit(50)
        .select("title status due");
      const files = await File.find({ ...q, ...active() }).limit(30);
      if (text.startsWith("/tasks"))
        return respond(
          tasks.map((t) => t.title + " · " + t.status).join("\n") ||
            "No pending tasks.",
        );
      if (text.startsWith("/files"))
        return respond(files.map((f) => f.name).join("\n") || "No files.");
      const messages = await Message.find({ ...q, channel: m.channel })
        .sort("-createdAt")
        .limit(30)
        .select("text createdAt");
      const builds = await Promise.all(buildContext.map((fn) => fn(r)));
      if (text.startsWith("/status"))
        return respond(
          tasks.length +
            " pending (up to 50) · Latest build: " +
            (builds[0]?.status || "Unavailable"),
        );
      if (!env.GEMINI_API_KEY)
        return respond(
          "Gemini is not configured. Use /tasks, /files or /status for local records.",
        );
      const evidence = await answer(r, text);
      await respond(
        await generate(
          "Respond to the user question from these records only. Mention missing information.",
          {
            question: text,
            tasks,
            messages,
            builds,
            evidence: evidence.sources,
          },
          r.user.language,
        ),
      );
    } catch {
      await respond("Nest AI is unavailable. Try again later.");
    }
  });
}
async function save(r, s) {
  const q = { workspace: r.w },
    editing = !!r.params.id;
  const t = editing
    ? await Task.findOne({ ...q, _id: oid.parse(r.params.id) })
    : new Task({ ...q, user: r.user.id });
  check(t, 404);
  const d = fields.parse({ ...JSON.parse(JSON.stringify(t)), ...r.body });
  if (d.assignee) check(await Member.exists({ ...q, user: d.assignee }));
  if (d.file) check(await File.exists({ ...q, _id: d.file, ...active() }));
  if (d.message) {
    const msg = await Message.findOne({ ...q, _id: d.message });
    check(msg);
    check(!(await channel(r, msg.channel)).people.length, 403);
  }
  if (r.body.comment)
    t.comments.push({
      author: r.user.name,
      text: title.parse(r.body.comment),
      at: new Date(),
    });
  if (+t.due !== +d.due) t.reminded = false;
  Object.assign(t, d);
  t.history.push(
    new Date().toISOString() +
      " · " +
      r.user.name +
      " · " +
      (editing ? "Updated" : "Created") +
      " · " +
      t.status,
  );
  await t.save();
  await announce(
    r.w,
    r.user.id,
    "task",
    t.title + " · " + t.status,
    "/tasks?id=" + t.id,
  );
  ok(s, t, editing ? 200 : 201);
}
