import { useState } from "react";
import { api, date, run } from "../api";
export default function DevOps({ data, action, w }) {
  const repo = data.integration,
    owner = data.role === "Owner";
  const [details, put] = useState();
  function jobs(id, explain = false) {
    run(async () => put(await api.post("/builds/" + id, { explain })));
  }
  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <h2>{repo?.repo || "Connect GitHub Actions"}</h2>
        <p>
          {repo?.description ||
            "The owner can import a repository’s workflows. Private access and job logs require operator configuration."}
        </p>
        {owner && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const repo = e.target.repo.value;
              action(() => api.post("/github", { repo }));
            }}
          >
            <input
              name="repo"
              placeholder="owner/repository"
              required
              defaultValue={repo?.repo}
            />
            <button className="primary">{repo ? "Sync" : "Connect"}</button>
            {repo && (
              <button
                type="button"
                onClick={() =>
                  confirm("Disconnect GitHub?") &&
                  action(() => api.delete("/github"))
                }
              >
                Disconnect
              </button>
            )}
            <p>Workspace ID · {w}</p>
          </form>
        )}
      </section>
      {repo && (
        <section className="card">
          <h2>Latest commits · {repo.branch}</h2>
          {repo.commits.map((c) => (
            <a key={c.sha} className="block accent py-1" href={c.url}>
              {c.sha.slice(0, 7)} · {c.text}
            </a>
          ))}
          {repo.deployments.map((x, i) => (
            <p key={i}>
              {x.environment} · {x.status}
            </p>
          ))}
        </section>
      )}
      {data.builds.map((b) => (
        <article className="card" key={b._id}>
          <a href={b.url}>
            {b.name} · {b.branch} · {b.status}
          </a>
          <p>
            {date(b.started)} · {b.duration ?? "—"} s
          </p>
          {data.role !== "Viewer" && (
            <button onClick={() => jobs(b._id)}>Jobs and tests</button>
          )}
          {owner && data.ai && b.status === "failure" && (
            <button onClick={() => jobs(b._id, true)}>Analyze failure</button>
          )}
        </article>
      ))}
      {details && (
        <section className="card">
          <button onClick={() => put(null)}>Close</button>
          <pre>{details.analysis}</pre>
          {details.logs?.map((l) => (
            <pre key={l.line}>
              {l.line} · {l.text}
            </pre>
          ))}
          {details.results.map((j, i) => (
            <article key={i}>
              <h2>
                {j.name} · {j.status}
              </h2>
              {j.steps?.map(([x, y], k) => (
                <p key={k}>
                  {x} · {y}
                </p>
              ))}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
