import { useState } from "react";
import { Link } from "react-router-dom";
import { api, run, date } from "../api";
import { size } from "../Home";
export default function Knowledge({ data, write, action, search }) {
  const [id, set] = useState(new URLSearchParams(search).get("id") || ""),
    [result, put] = useState(),
    [note, show] = useState("");
  const versions = data.versions.filter((v) => v.file === id);
  const o = data.optimizer;
  return (
    <div className="space-y-5">
      <section className="card space-y-3">
        <h2>Potential conflicts</h2>
        <p>
          Compare numeric requirements in related passages.{" "}
          {data.ai ? "Gemini reviews candidate pairs." : "Local rules only."}
        </p>
        {write && (
          <button
            className="primary"
            onClick={() =>
              action(async () =>
                show((await api.post("/conflicts")) + " new findings"),
              )
            }
          >
            Scan documents
          </button>
        )}
        {note}
        {data.conflicts.map((c) => {
          const update = (d) =>
            action(() => api.patch("/conflicts/" + c._id, d));
          return (
            <article key={c._id} className="space-y-3">
              <h2>
                {c.title} · {c.severity} · {c.state}
              </h2>
              <div className="grid md:grid-cols-2 gap-2">
                {[c.left, c.right].map((x) => (
                  <div className="card" key={x.file}>
                    <pre>{x.text}</pre>
                    {data.files.some((f) => f.current === x.version) ? (
                      <Link className="accent" to={"/cloud?id=" + x.file}>
                        {x.name} · line {x.line}
                      </Link>
                    ) : (
                      <small>{x.name} · historical version</small>
                    )}
                  </div>
                ))}
              </div>
              <p>{c.resolution}</p>
              {write && (
                <>
                  <select
                    value={c.assignee || ""}
                    onChange={(e) => update({ assignee: e.target.value })}
                  >
                    <option disabled value="">
                      Assign reviewer
                    </option>
                    {data.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  {["Resolved", "Dismissed", "Open"].map((state) => (
                    <button key={state} onClick={() => update({ state })}>
                      {state}
                    </button>
                  ))}
                </>
              )}
              <details>
                <summary>History</summary>
                {c.history.map((h) => (
                  <p key={h}>{h}</p>
                ))}
              </details>
            </article>
          );
        })}
      </section>
      <section className="card space-y-3">
        <h2>File time machine</h2>
        <select
          value={id}
          onChange={(e) => {
            set(e.target.value);
            put(null);
          }}
        >
          <option value="">Select document</option>
          {data.files
            .filter((f) => f.status !== "Image")
            .map((f) => (
              <option key={f._id} value={f._id}>
                {f.name}
              </option>
            ))}
        </select>
        {versions.length < 2 ? (
          <p>Choose a document with at least two versions.</p>
        ) : (
          write && (
            <form
              key={id}
              onSubmit={(e) => {
                e.preventDefault();
                const d = Object.fromEntries(new FormData(e.target));
                run(async () =>
                  put(await api.post("/file-versions/" + id + "/compare", d)),
                );
              }}
            >
              {["a", "b"].map((k, i) => (
                <select key={k} name={k} defaultValue={versions[1 - i]._id}>
                  {versions.map((v) => (
                    <option key={v._id} value={v._id}>
                      {date(v.createdAt)}
                    </option>
                  ))}
                </select>
              ))}
              {data.ai && (
                <label>
                  <input type="checkbox" name="explain" /> Explain with Gemini
                </label>
              )}
              <button>Compare</button>
            </form>
          )
        )}
        {result && (
          <>
            <p>{result.summary}</p>
            <pre>
              {result.diff.map((x, i) => (
                <span
                  key={i}
                  className={
                    x.added
                      ? "text-emerald-500"
                      : x.removed
                        ? "text-rose-400"
                        : ""
                  }
                >
                  {x.added ? "+ " : x.removed ? "- " : "  "}
                  {x.value}
                </span>
              ))}
            </pre>
          </>
        )}
      </section>
      <section className="card space-y-3">
        <h2>Storage optimizer</h2>
        <p>
          {size(o.reclaim)} potentially reclaimable across {o.old.length} old or
          recycled versions and {o.duplicates.length} duplicates. Estimated
          monthly storage cost at USD {o.cost}/GB · USD{" "}
          {((data.usage / 1e9) * o.cost).toFixed(4)}.
        </p>
        {[...data.files]
          .sort((a, b) => b.size - a.size)
          .map((f) => (
            <div key={f._id}>
              <Link className="accent" to={"/cloud?id=" + f._id}>
                {f.name}
              </Link>{" "}
              · {size(f.size)} {o.duplicates.includes(f._id) && "· duplicate"}{" "}
              {Date.now() - new Date(f.lastUsed) > 2592000000 &&
                "· unused 30 days"}{" "}
              {f.size > 10485760 && "· large"}
            </div>
          ))}
        {data.ai && write && (
          <button
            onClick={() =>
              run(async () => alert(await api.post("/analytics/cleanup")))
            }
          >
            Recommend cleanup
          </button>
        )}
      </section>
    </div>
  );
}
