import { Channel, Message } from "../database/models/chat.js";
export { Channel, Message };
import { Server } from "socket.io";
import { corsOrigin, trustedOrigin } from "./config.js";
import { api, ok, check } from "./app.js";
import { bus, access, authenticate, oid, title } from "./auth.js";
import { announce, providers } from "./workspace.js";
import { during, acquire } from "./jobs.js";
import { Member } from "../database/db.js";
import { File, active } from "./files.js";
import { z } from "zod";
export const assistants = [];
const visible = (r) => ({
  workspace: r.w,
  $or: [{ people: { $size: 0 } }, { people: r.user.id }],
});
export async function channel(r, key) {
  if (key === "general") return { name: "General", people: [] };
  const item = await Channel.findOne({ ...visible(r), _id: oid.parse(key) });
  check(item, 403);
  return item;
}
const body = z.object({
  text: z.string().trim().min(1).max(6000),
  channel: title,
  reply: oid.optional(),
  file: oid.optional(),
  clientId: z.uuid(),
});
export async function send(r, input, bot = false) {
  check(r.role !== "Viewer", 403);
  const d = body.parse(input),
    c = await channel(r, d.channel);
  if (d.reply)
    check(
      await Message.exists({
        workspace: r.w,
        channel: d.channel,
        _id: d.reply,
      }),
    );
  if (d.file)
    check(await File.exists({ workspace: r.w, _id: d.file, ...active() }));
  const q = { workspace: r.w, user: r.user.id, clientId: d.clientId };
  let m;
  try {
    m = await Message.create({ ...q, ...d, bot, read: [r.user.id] });
  } catch (e) {
    if (e.code === 11000) return Message.findOne(q);
    throw e;
  }
  const path = "/chat?id=" + m.id;
  await announce(
    r.w,
    r.user.id,
    d.text.includes("@") ? "mention" : "message",
    c.people.length
      ? "New direct message"
      : c.name + " · " + d.text.slice(0, 100),
    path,
    undefined,
    c.people.length ? c.people.map(String) : null,
  );
  if (!bot) for (const fn of assistants) during(r.w, () => fn(r, m)).catch(() => {});
  return m;
}
export function chat(server) {
  const io = new Server(server, {
    cors: { origin: corsOrigin, credentials: true },
    allowRequest: (req, cb) =>
      cb(null, trustedOrigin(req.headers.origin)),
  });
  const sockets = () => [...io.sockets.sockets.values()];
  const identity = (s) =>
    authenticate(
      s.handshake.headers.cookie?.match(/(?:^|; *)nest=([^;]+)/)?.[1],
    );
  const context = async (s, w) => {
    const r = await identity(s);
    return { ...r, ...(await access(r.user.id, w)) };
  };
  io.use(async (s, next) => {
    try {
      const { user, session } = await identity(s);
      s.data.uid = user.id;
      s.data.sid = session.id;
      next();
    } catch {
      next(Error("Sign in required"));
    }
  });
  bus.on("disconnect", (id) =>
    sockets()
      .filter((s) => [s.data.uid, s.data.sid].includes(id))
      .forEach((s) => s.disconnect(true)),
  );
  bus.on("others", (uid, keep, id) =>
    sockets()
      .filter(
        (s) =>
          s.data.uid === uid &&
          s.data.sid !== keep &&
          (!id || id === s.data.sid),
      )
      .forEach((s) => s.disconnect(true)),
  );
  const peers = (w) => sockets().filter((s) => s.data.w === String(w));
  const presence = (w) => {
    if (w)
      for (const s of peers(w))
        s.emit("presence:changed", [
          ...new Set(peers(w).map((x) => x.data.uid)),
        ]);
  };
  bus.on("update", (w, type, only, payload) => {
    if (type === "deleted") {
      for (const socket of peers(w)) {
        socket.data.w = null;
        socket.emit("deleted");
      }
      return;
    }
    for (const s of peers(w))
      if (!only || only.includes(s.data.uid)) {
        s.emit("notification:created");
        s.emit(
          {
            message: "message:created",
            mention: "message:created",
            task: "task:updated",
            file: "file:uploaded",
            build: "build:updated",
          }[type] || type,
          ...(payload === undefined ? [] : [payload]),
        );
      }
  });
  io.on("connection", (s) => {
    let count = 0;
    const timeout = setInterval(() => {
      count = 0;
      identity(s).catch(() => s.disconnect(true));
    }, 30000);
    s.on("disconnect", () => {
      clearInterval(timeout);
      presence(s.data.w);
    });
    for (const event of [
      "workspace:join",
      "workspace:leave",
      "channel:join",
      "typing:start",
      "typing:stop",
      "message:send",
    ])
      s.on(event, async (d, ack) => {
        const reply = (x) => {
          if (typeof ack === "function") ack(x);
        };
        let release;
        try {
          check(++count < 180, 429);
          const r = await context(
            s,
            event === "workspace:join" ? d.w : s.data.w,
          );
          release = await acquire(r.w);
          if (event === "workspace:join") {
            s.data.w = r.w;
            presence(r.w);
          } else if (event === "workspace:leave") {
            s.data.w = null;
            presence(r.w);
          } else if (event === "message:send")
            return reply({ id: (await send(r, d)).id });
          else {
            await channel(r, d.channel);
            s.data.channel = d.channel;
            if (event.startsWith("typing") && r.role !== "Viewer")
              for (const peer of peers(r.w))
                if (peer !== s && peer.data.channel === d.channel)
                  peer.emit(event, { channel: d.channel, name: r.user.name });
          }
          reply({ ok: true });
        } catch {
          reply({ error: "Unavailable" });
        } finally {
          await release?.();
        }
      });
  });
  providers.push(async (r) => {
    const channels = await Channel.find(visible(r));
    const q = {
      workspace: r.w,
      channel: { $in: ["general", ...channels.map((x) => x.id)] },
    };
    return {
      channels,
      messages: await Message.find(q).sort("-createdAt").limit(200),
      unread: await Message.countDocuments({ ...q, read: { $ne: r.user.id } }),
    };
  });
  api.post("/channels", async (r, s) => {
    const peer = r.body.peer && oid.parse(r.body.peer);
    if (peer) check(await Member.exists({ workspace: r.w, user: peer }));
    const people = peer ? [peer, r.user.id].sort() : [];
    const channelData = {
      workspace: r.w,
      user: r.user.id,
      people,
      name: peer ? "Direct" : title.parse(r.body.name),
      pair: peer ? people.join("-") : undefined,
    };
    // Both teammates can open the same conversation at the same time.
    const c = peer
      ? await Channel.findOneAndUpdate(
          { workspace: r.w, pair: channelData.pair },
          { $setOnInsert: channelData },
          { upsert: true, returnDocument: "after" },
        )
      : await Channel.create(channelData);
    bus.emit("update", r.w, "channel", peer ? people : null);
    ok(s, c);
  });
  api.get("/messages", async (r, s) => {
    const key = title.parse(r.query.channel);
    await channel(r, key);
    const q = { workspace: r.w, channel: key };
    if (r.query.before) q._id = { $lt: oid.parse(r.query.before) };
    if (r.query.q)
      q.text = {
        $regex: title.parse(r.query.q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        $options: "i",
      };
    ok(s, await Message.find(q).sort("-_id").limit(50));
  });
  api.post("/messages", async (r, s) => ok(s, await send(r, r.body)));
  api.post("/messages/read", async (r, s) => {
    const c = await channel(r, r.body.channel);
    await Message.updateMany(
      { workspace: r.w, channel: r.body.channel, read: { $ne: r.user.id } },
      { $addToSet: { read: r.user.id } },
    );
    bus.emit(
      "update",
      r.w,
      "message:read",
      c.people.length ? c.people.map(String) : null,
    );
    ok(s);
  });
  api.route("/messages/:id").all(async (r, s) => {
    check(["PATCH", "DELETE"].includes(r.method) && r.role !== "Viewer", 403);
    const m = await Message.findOne({
      workspace: r.w,
      _id: oid.parse(r.params.id),
    });
    check(m, 404);
    const c = await channel(r, m.channel),
      own = m.user.equals(r.user.id) && !m.bot;
    if (r.method === "DELETE") {
      check(own, 403);
      await m.deleteOne();
    } else {
      if (r.body.reaction) {
        const key =
          z.enum(["👍", "❤️", "🚀", "✅", "👎"]).parse(r.body.reaction) +
          r.user.id;
        m.reactions[m.reactions.includes(key) ? "pull" : "addToSet"](key);
      } else if ("pin" in r.body) m.pin = z.boolean().parse(r.body.pin);
      else {
        check(own, 403);
        m.text = body.shape.text.parse(r.body.text);
      }
      await m.save();
    }
    bus.emit(
      "update",
      r.w,
      r.method === "DELETE" ? "message:deleted" : "message:updated",
      c.people.length ? c.people.map(String) : null,
    );
    ok(s);
  });
  return io;
}
