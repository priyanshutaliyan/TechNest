import { useState } from "react";
import { Link } from "react-router-dom";
import {
  HardDrive,
  Files,
  Users,
  ListChecks,
  ArrowUpRight,
} from "lucide-react";
export const size = (n) =>
  n < 1024
    ? n + " B"
    : n < 1048576
      ? (n / 1024).toFixed(1) + " KB"
      : (n / 1048576).toFixed(2) + " MB";
export function Rows({ items = [] }) {
  return items.length ? (
    items.map((a, i) => (
      <Link
        key={i}
        className="flex items-center justify-between gap-3 py-3 border-b border-slate-500/20 hover:text-violet-400"
        to={a.path}
      >
        <span className="truncate">{a.text}</span>
        <ArrowUpRight size={16} />
      </Link>
    ))
  ) : (
    <p className="py-6">Nothing here yet.</p>
  );
}
export default function Home({ data, user, demo = false, action }) {
  const {
    files = [],
    tasks = [],
    members,
    activity,
    notifications = [],
    builds = [],
    usage = 0,
    unread = 0,
  } = data;
  const [tab, set] = useState(0);
  const complete = tasks.filter((t) => t.status === "Completed").length;
  return (
    <div className="space-y-5 py-4">
      <div className="flex justify-between items-center flex-wrap gap-3">
        <div>
          <small className="uppercase tracking-widest">
            Workspace overview
          </small>
          <h1>Welcome back, {user.name.split(" ")[0]}</h1>
        </div>
        {data.health && (
          <Link to="/analytics" className="flex gap-3 items-center">
            <div
              className="rounded-full p-1"
              style={{
                background:
                  "conic-gradient(#10b981 " +
                  (data.health.score || 0) +
                  "%,var(--raised) 0)",
              }}
            >
              <div className="rounded-full size-12 grid place-items-center bg-[var(--bg)] font-bold">
                {data.health.score ?? "—"}
              </div>
            </div>
            <div>
              Project health<p className="accent text-xs">View analytics ↗</p>
            </div>
          </Link>
        )}
      </div>
      <p>
        {data.space.name} · {complete} completed{" "}
        {complete === 1 ? "task" : "tasks"} · {unread} unread messages
      </p>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          [HardDrive, "Storage", size(usage)],
          [Files, "Files", files.length],
          [Users, "Members", members.length],
          [ListChecks, "Pending tasks", tasks.length - complete],
        ].map(([Icon, name, value], i) => (
          <div key={name} className="card">
            <div
              className={
                "w-fit float-right p-2 rounded-xl " +
                [
                  "bg-violet-500/15 accent",
                  "bg-cyan-500/15 text-cyan-500",
                  "bg-emerald-500/15 text-emerald-500",
                  "bg-amber-500/15 text-amber-500",
                ][i]
              }
            >
              <Icon size={19} />
            </div>
            <p>{name}</p>
            <h1>{value}</h1>
          </div>
        ))}
      </div>
      {demo ? (
        <>
          <div className="flex gap-2">
            {["Nest AI", "Discussion"].map((label, i) => (
              <button
                key={i}
                onClick={() => set(i)}
                className={tab === i ? "primary" : ""}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="card">
            {tab
              ? "Mira · Can we ship on Friday?  /  Dev · I’ll review the build today."
              : "Example question · What runtime does Atlas use?"}
            <p>
              {tab
                ? "Suggested task · Review the build"
                : "Sample source · Release.md, line 1 — Atlas uses Node.js 22."}
            </p>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {[
              ["cloud", "Upload file"],
              ["cloud?new=folder", "Create folder"],
              ["tasks?new=task", "Create task"],
              ["settings", "Invite member"],
              ["ai", "Ask AI"],
              ["chat", "Start discussion"],
              ["catch", "Catch Me Up"],
            ].map(([path, text], i) => (
              <Link
                className={"btn " + (!i ? "primary" : "")}
                key={text}
                to={"/" + path}
              >
                {text}
              </Link>
            ))}
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {[
              [
                "Recent uploads",
                files
                  .slice(0, 5)
                  .map((f) => ({ text: f.name, path: "/cloud?id=" + f._id })),
              ],
              ["Team activity", activity.slice(0, 5)],
              ["Notifications", notifications.slice(0, 5)],
              [
                "Latest build",
                builds.slice(0, 1).map((b) => ({
                  text: b.name + " · " + b.status,
                  path: "/devops",
                })),
              ],
            ].map(([label, items]) => (
              <section className="card" key={label}>
                <h2>{label}</h2>
                <Rows items={items} />
              </section>
            ))}
          </div>

          {data.ai && (
            <button
              onClick={() =>
                action(() =>
                  import("./api").then(async ({ api }) =>
                    alert(await api.post("/ai", { mode: "summary" })),
                  ),
                )
              }
            >
              Summarize workspace
            </button>
          )}
        </>
      )}
    </div>
  );
}
export function Preview() {
  const sample = {
    space: { name: "Atlas · fictional preview" },
    members: ["Mira", "Dev"],
    files: [{ name: "Release.md" }],
    usage: new TextEncoder().encode("Atlas uses Node.js 22.").length,
    tasks: [{ status: "In review" }],
  };
  return <Home user={{ name: "Mira" }} data={sample} demo />;
}
