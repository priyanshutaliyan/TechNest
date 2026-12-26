import { useState } from "react";
import { api, run } from "../api";
import { Rows } from "../Home";
export default function Catch({ data, user, action }) {
  const [range, choose] = useState("Since last visit"),
    [from, set] = useState(""),
    [until, end] = useState(""),
    [summary, put] = useState("");
  const start =
    range === "Since last visit"
      ? new Date(data.seen || 0)
      : range === "Custom"
        ? new Date(from || 0)
        : new Date(Date.now() - Number(range) * 86400000);
  const finish = new Date(until || Date.now());
  const missed = data.activity.filter(
    (x) => new Date(x.createdAt) >= start && new Date(x.createdAt) <= finish,
  );
  const unread = data.messages.filter(
    (m) =>
      !m.read.includes(user._id) &&
      new Date(m.createdAt) >= start &&
      new Date(m.createdAt) <= finish,
  );
  return (
    <div className="space-y-4">
      <select
        value={range}
        onChange={(e) => {
          choose(e.target.value);
          put("");
        }}
      >
        <option>Since last visit</option>
        <option value="1">Last 24 hours</option>
        <option value="7">Last 7 days</option>
        <option>Custom</option>
      </select>
      {range === "Custom" && (
        <>
          <input type="datetime-local" onChange={(e) => set(e.target.value)} />
          <input type="datetime-local" onChange={(e) => end(e.target.value)} />
        </>
      )}
      {data.ai && data.role !== "Viewer" && (
        <button
          onClick={() =>
            run(async () =>
              put(await api.post("/catch-up", { start, end: finish })),
            )
          }
        >
          Generate AI summary
        </button>
      )}
      <button onClick={() => action(() => api.post("/activity/seen"))}>
        Acknowledge activity through now
      </button>
      <pre>{summary}</pre>
      {[
        [
          "Unread messages",
          unread.map((m) => ({ text: m.text, path: "/chat?id=" + m._id })),
        ],
        [
          "Assigned to you · review deadlines",
          data.tasks
            .filter((t) => t.assignee === user._id && t.status !== "Completed")
            .map((t) => ({
              text: t.title + " · " + (t.due?.slice(0, 10) || "No due date"),
              path: "/tasks?id=" + t._id,
            })),
        ],
        ["Decisions, files, builds and activity", missed],
      ].map(([label, items]) => (
        <section className="card" key={label}>
          <h2>{label}</h2>
          <Rows items={items} />
        </section>
      ))}
    </div>
  );
}
