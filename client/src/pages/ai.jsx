import { useState } from "react";
import { Link } from "react-router-dom";
import Markdown from "react-markdown";
import Syntax from "react-syntax-highlighter/dist/esm/light";
import js from "react-syntax-highlighter/dist/esm/languages/hljs/javascript";
import { api, copy } from "../api";
Syntax.registerLanguage("javascript", js);
export default function AI({ data, action, search }) {
  const [id, set] = useState(new URLSearchParams(search).get("id")),
    [files, scope] = useState([]),
    [question, type] = useState(""),
    [controller, busy] = useState();
  function ask(question) {
    const c = new AbortController();
    busy(c);
    action(async () => {
      const result = await api.post(
        "/ai",
        { question, conversation: id || undefined, files },
        { signal: c.signal, timeout: 90000 },
      );
      set(result.conversation);
      type("");
    }).finally(() => busy(null));
  }
  return (
    <div className="grid gap-4 md:grid-cols-[225px_minmax(0,1fr)]">
      <aside className="card space-y-2">
        <button onClick={() => set(null)}>+ New conversation</button>
        {data.conversations.map((x) => (
          <div key={x._id}>
            <button
              className={x._id === id ? "primary" : ""}
              onClick={() => set(x._id)}
            >
              {x.name}
            </button>
            {x._id === id && (
              <>
                <button
                  onClick={() => {
                    const name = prompt("Title", x.name);
                    if (name)
                      action(() => api.patch("/conversations/" + id, { name }));
                  }}
                >
                  Rename
                </button>
                <button
                  onClick={() =>
                    confirm("Delete history?") &&
                    action(async () => {
                      await api.delete("/conversations/" + id);
                      set(null);
                    })
                  }
                >
                  Delete
                </button>
              </>
            )}
          </div>
        ))}
        <h2>Documents</h2>
        <p>Select files to limit answers to those documents.</p>
        {data.files.map((f) => (
          <label className="block" key={f._id}>
            <input
              type="checkbox"
              checked={files.includes(f._id)}
              onChange={(e) =>
                scope(
                  e.target.checked
                    ? [...files, f._id]
                    : files.filter((x) => x !== f._id),
                )
              }
            />{" "}
            {f.name} · {f.status}
          </label>
        ))}
      </aside>
      <section className="card space-y-4">
        <h2 className="accent">✧ Nest AI</h2>
        <p>
          {data.ai
            ? "Gemini · Short answers from your documents or general knowledge."
            : "Local keyword excerpts only · Gemini offline"}
        </p>
        {data.turns
          .filter((x) => x.conversation === id)
          .reverse()
          .map((t) => (
            <article className="space-y-2" key={t._id}>
              <h2>{t.question}</h2>
              <small>{t.mode}</small>
              <Markdown
                components={{
                  img: () => null,
                  a: ({ children }) => <span>{children}</span>,
                  code: ({ children }) => (
                    <Syntax language="javascript">{String(children)}</Syntax>
                  ),
                }}
              >
                {t.text}
              </Markdown>
              {t.sources.map((s) => (
                <details key={s._id} className="card">
                  <summary>
                    {s.name} · lines {s.start}–{s.end}
                  </summary>
                  <pre>{s.text}</pre>
                  {data.files.some((f) => f.current === s.version) && (
                    <Link className="accent" to={"/cloud?id=" + s.file}>
                      Open source
                    </Link>
                  )}
                </details>
              ))}
              <button onClick={() => copy(t.text)}>Copy</button>
              <button disabled={!!controller} onClick={() => ask(t.question)}>
                Regenerate
              </button>
              {[1, -1].map((feedback) => (
                <button
                  key={feedback}
                  aria-pressed={feedback === t.feedback}
                  onClick={() =>
                    action(() => api.patch("/ai/" + t._id, { feedback }))
                  }
                >
                  {feedback === 1 ? "👍" : "👎"}
                </button>
              ))}
            </article>
          ))}
        <button onClick={() => type("What Node.js version is required?")}>
          What Node.js version is required?
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!controller) ask(question);
          }}
        >
          <textarea
            className="w-full"
            required
            value={question}
            placeholder="Ask a question or explore your documents"
            onChange={(e) => type(e.target.value)}
          />
          {controller ? (
            <button type="button" onClick={() => controller.abort()}>
              Stop
            </button>
          ) : (
            <button className="primary">Ask Nest AI</button>
          )}
        </form>
      </section>
    </div>
  );
}
