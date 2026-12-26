import {
  BarChart,
  Bar,
  Tooltip,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
function group(rows, key, amount = () => 1) {
  const map = new Map();
  for (const r of rows) {
    const name = key(r);
    map.set(name, (map.get(name) || 0) + amount(r));
  }
  return [...map].map(([name, value]) => ({ name, value }));
}
export default function Analytics({ data }) {
  const h = data.health;
  const charts = [
    [
      "Health history",
      data.trend
        .filter((x) => x.score !== null)
        .map((x) => ({ name: x.day, value: x.score })),
    ],
    [
      "Storage history · bytes",
      data.trend.map((x) => ({ name: x.day, value: x.bytes })),
    ],
    [
      "Current storage · bytes by type",
      group(
        data.files,
        (x) => x.type,
        (x) => x.size,
      ),
    ],
    [
      "Stored bytes by uploader",
      group(
        data.versions,
        (x) => data.members.find((m) => m.id === x.user)?.name || "Former",
        (x) => x.size,
      ),
    ],
    [
      "Activity · last 7 days",
      group(
        data.activity.filter(
          (a) => Date.now() - Date.parse(a.createdAt) < 604800000,
        ),
        (x) => x.createdAt.slice(5, 10),
      ),
    ],
    ["Tasks by status", group(data.tasks, (x) => x.status)],
    ["Build results", group(data.builds, (x) => x.status)],
  ];
  return (
    <div className="grid md:grid-cols-2 gap-4">
      <section className="card">
        <h2>Project health</h2>
        <div
          className="rounded-full size-32 p-2 my-4"
          style={{
            background:
              "conic-gradient(#7c3aed " + (h.score || 0) + "%,var(--raised) 0)",
          }}
        >
          <div className="rounded-full bg-[var(--panel)] h-full grid place-items-center text-2xl">
            {h.score === null ? "N/A" : h.score + "/100"}
          </div>
        </div>
        <p>
          Weighted mean across available metrics. Each score contributes its
          percentage times its weight, divided by total available weight.
        </p>
        {h.metrics.map((m) => (
          <div key={m.name}>
            {m.name} · {m.value}% × {m.weight}
            {m.value < 100 && <p>{m.hint}</p>}
          </div>
        ))}
      </section>
      {charts.map(([name, rows]) => (
        <section key={name} className="card min-w-0">
          <h2>{name}</h2>
          {rows.length ? (
            <ResponsiveContainer width="100%" height={215}>
              <BarChart data={rows}>
                <XAxis dataKey="name" fontSize={10} />
                <YAxis fontSize={11} />
                <Tooltip contentStyle={{ background: "var(--panel)" }} />
                <Bar dataKey="value" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p>No records yet.</p>
          )}
        </section>
      ))}
    </div>
  );
}
