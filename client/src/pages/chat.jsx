import { useState, useEffect, useRef } from "react";
import { api, copy, date, run } from "../api";
import { Link } from "react-router-dom";
export default function Chat({
  user,
  data,
  socket,
  write,
  action,
  load: refreshWorkspace,
  search,
  go,
}) {
  const [key, set] = useState("general"),
    [invite, setInvite] = useState(""),
    [text, type] = useState(""),
    [reply, respond] = useState(),
    [q, filter] = useState(""),
    [file, attach] = useState(""),
    [typing, signal] = useState(""),
    [rows, put] = useState([]),
    [pending, busy] = useState(false);
  const timer = useRef(),
    activeChannel = useRef(key),
    request = useRef(0),
    lastTyping = useRef(0),
    id = new URLSearchParams(search).get("id");
  const who = (uid) =>
    data.members.find((m) => m.id === uid)?.name || "Former member";
  const channels = [
    { _id: "general", name: "General", people: [] },
    ...data.channels,
  ];
  const current = channels.find((c) => c._id === key) || channels[0];
  const members = data.members.filter(
    (m) => !current.people.length || current.people.includes(m.id),
  );
  useEffect(() => {
    const m = data.messages.find((x) => x._id === id);
    if (m) set(m.channel);
  }, [id]);
  const load = (before) =>
    run(async () => {
      const sequence = ++request.current;
      const res = await api.get("/messages", {
        params: { channel: key, before, q },
      });
      if (sequence === request.current)
        put((old) => (before ? [...old, ...res] : res));
    });
  useEffect(() => {
    load();
    if (socket) return;
    let ticks = 0;
    const poll = setInterval(() => {
      if (!document.hidden && navigator.onLine) {
        if (++ticks % 3 === 0) refreshWorkspace();
        else load();
      }
    }, 5000);
    return () => clearInterval(poll);
  }, [key, data.messages, q, socket]);
  useEffect(() => {
    activeChannel.current = key;
    put([]);
    respond(null);
    type("");
    attach("");
  }, [key]);
  useEffect(() => {
    signal("");
    if (!socket) return;
    socket.emit("channel:join", { channel: key });
    const show = ({ channel, name }) => {
      if (channel === key) {
        signal(name + " is typing…");
        clearTimeout(timer.current);
        timer.current = setTimeout(() => signal(""), 2400);
      }
    };
    socket.on("typing:start", show);
    return () => {
      clearTimeout(timer.current);
      socket.off("typing:start", show);
    };
  }, [key, socket]);
  const choose = (channel) => {
    go("/chat");
    set(channel);
    filter("");
  };
  const create = (d) =>
    action(async () => choose((await api.post("/channels", d))._id));
  function submit(e) {
    e.preventDefault();
    if (!text.trim() || pending) return;
    if (text === "/help") {
      alert(
        "/summary /tasks /status /files /decision text /poll question /assign task · @NestAI question",
      );
      return;
    }
    const payload = {
      text,
      channel: key,
      reply: reply?._id,
      file: file || undefined,
      clientId: crypto.randomUUID(),
    };
    busy(true);
    run(async () => {
      let result;
      try {
        if (socket?.connected)
          result = await socket
            .timeout(4500)
            .emitWithAck("message:send", payload);
      } catch {
        // The same clientId makes retries safe if the acknowledgement was lost.
      }
      if (!result || result.error) await api.post("/messages", payload);
      if (activeChannel.current !== key) return;
      type((draft) => draft === text ? "" : draft);
      respond(null);
      attach("");
      load();
    }).finally(() => busy(false));
  }
  return (
    <div className="grid xl:grid-cols-[180px_minmax(0,1fr)_200px] gap-3">
      <div className="card space-y-2 min-w-0">
        <h2>{data.space.name}</h2>
        <p className="text-sm">
          {data.members.length} members · {data.online?.length || 0} online
        </p>
        {["Owner", "Admin"].includes(data.role) &&
          (invite ? (
            <div className="space-y-2">
              <input
                className="w-full"
                aria-label="Team invite link"
                readOnly
                value={invite}
                onFocus={(e) => e.target.select()}
              />
              <button className="primary" onClick={() => copy(invite)}>
                Copy invite link
              </button>
              <p className="text-xs">
                Anyone with this link can join this workspace as a Member for
                the next 24 hours.
              </p>
            </div>
          ) : (
            <button
              className="primary"
              onClick={() =>
                run(async () => {
                  setInvite(await api.post("/invitations", { role: "Member" }));
                })
              }
            >
              Invite teammates
            </button>
          ))}
        <h2>Channels</h2>
        {channels
          .filter((c) => !c.people.length)
          .map((c) => (
            <button
              key={c._id}
              className={"w-full " + (c._id === key ? "primary" : "")}
              onClick={() => choose(c._id)}
            >
              # {c.name}
            </button>
          ))}
        {write && (
          <button
            onClick={() => {
              const name = prompt("Channel name");
              if (name) create({ name });
            }}
          >
            + Channel
          </button>
        )}
        <h2>Direct</h2>
        {data.members
          .filter((m) => m.id !== user._id)
          .map((m) => (
            <button
              key={m.id}
              className={
                "block w-full text-left " +
                (current.people.includes(m.id) ? "primary" : "")
              }
              onClick={() => {
                const c = channels.find((c) => c.people.includes(m.id));
                if (c) choose(c._id);
                else if (write) create({ peer: m.id });
                else alert("No existing conversation");
              }}
            >
              {data.online?.includes(m.id) ? "🟢" : "○"} {m.name}
            </button>
          ))}
      </div>
      <section className="card min-w-0">
        <h2>
          {current.people.length
            ? who(current.people.find((uid) => uid !== user._id))
            : "# " + current.name}
        </h2>
        <p className="mb-3 text-sm">
          {current.people.length
            ? "Private conversation"
            : "Everyone in this workspace can read this channel."}
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            placeholder="Search messages"
            value={q}
            onChange={(e) => filter(e.target.value)}
          />
          <button
            onClick={() =>
              action(() => api.post("/messages/read", { channel: key }))
            }
          >
            Mark read
          </button>
        </div>
        <div
          className="overflow-auto h-[48vh] py-4"
          ref={(el) => {
            if (el && !q && !id && rows.length <= 50)
              el.scrollTop = el.scrollHeight;
          }}
        >
          {rows.length >= 50 && (
            <button onClick={() => load(rows.at(-1)._id)}>
              Older messages
            </button>
          )}
          {!rows.length && <p>No messages yet</p>}
          {[...rows].reverse().map((m) => {
            const own = m.user === user._id && !m.bot,
              path = "/messages/" + m._id,
              patch = (d) => action(() => api.patch(path, d));
            return (
              <article
                id={m._id}
                key={m._id}
                className={
                  "py-3 border-b border-slate-500/20 " +
                  (m.bot || id === m._id ? "bg-violet-500/10 p-3" : "")
                }
              >
                <b className="accent">{m.bot ? "✧ Nest AI" : who(m.user)}</b>{" "}
                <small>
                  {date(m.createdAt)} · {m.read.length > 1 ? "Read" : "Saved"}{" "}
                  {m.pin ? "📌" : ""}
                </small>
                {m.reply && (
                  <p>
                    ↳{" "}
                    {data.messages.find((x) => x._id === m.reply)?.text ||
                      "Earlier message"}
                  </p>
                )}
                <pre>{m.text}</pre>
                {m.file && (
                  <Link className="accent" to={"/cloud?id=" + m.file}>
                    Open shared file
                  </Link>
                )}
                {m.reactions.map((x) => x.slice(0, -24)).join(" ")}
                {write && (
                  <div className="flex flex-wrap gap-1 text-xs mt-1">
                    <button onClick={() => respond(m)}>Reply</button>
                    <button onClick={() => patch({ pin: !m.pin })}>
                      {m.pin ? "Unpin" : "Pin"}
                    </button>
                    <select
                      aria-label="React"
                      value=""
                      onChange={(e) => patch({ reaction: e.target.value })}
                    >
                      <option disabled value="">
                        ☺
                      </option>
                      {["👍", "❤️", "🚀", "✅", "👎"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                    {own && (
                      <>
                        <button
                          onClick={() => {
                            const text = prompt("Edit", m.text);
                            if (text) patch({ text });
                          }}
                        >
                          Edit
                        </button>
                        <button
                          onClick={() =>
                            confirm("Delete message?") &&
                            action(() => api.delete(path))
                          }
                        >
                          Delete
                        </button>
                      </>
                    )}
                    {!current.people.length && (
                      <Link className="btn" to={"/tasks?message=" + m._id}>
                        {/complete|finish|assign|please|by |todo/i.test(m.text)
                          ? "Review suggested task"
                          : "Create task"}
                      </Link>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
        <p className="h-6 animate-pulse">{typing}</p>
        {write && (
          <form onSubmit={submit}>
            {reply && (
              <button type="button" onClick={() => respond(null)}>
                Replying to {who(reply.user)} ×
              </button>
            )}
            <textarea
              className="w-full"
              placeholder="Message or /help"
              value={text}
              onChange={(e) => {
                type(e.target.value);
                if (
                  socket?.connected &&
                  Date.now() - lastTyping.current > 1000
                ) {
                  lastTyping.current = Date.now();
                  socket.emit("typing:start", { channel: key });
                }
              }}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  e.currentTarget.form.requestSubmit();
                }
              }}
            />
            <div className="flex flex-wrap gap-2">
              <select
                value={file}
                onChange={(e) => attach(e.target.value)}
                aria-label="Attach"
              >
                <option value="">Attach file</option>
                {data.files.map((f) => (
                  <option key={f._id} value={f._id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <button type="button" onClick={() => type(text + "🚀")}>
                🚀
              </button>
              <button className="primary" disabled={pending}>
                Send
              </button>
            </div>
          </form>
        )}
      </section>
      <aside className="card space-y-3">
        <h2>{current.people.length ? "Participants" : "Team members"}</h2>
        {members.map((m) => (
          <p key={m.id}>
            {m.name}
            {m.id === user._id && " (you)"} ·{" "}
            {data.online?.includes(m.id) ? "Online" : "Offline"}
          </p>
        ))}
        <h2>Pinned</h2>
        {rows
          .filter((m) => m.pin)
          .map((m) => (
            <a className="block accent" key={m._id} href={"#" + m._id}>
              {m.text}
            </a>
          ))}
        <h2>Files</h2>
        {rows
          .filter((m) => m.file)
          .map((m) => (
            <Link className="block" key={m._id} to={"/cloud?id=" + m.file}>
              {data.files.find((f) => f._id === m.file)?.name}
            </Link>
          ))}
      </aside>
    </div>
  );
}
