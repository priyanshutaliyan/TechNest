import { lazy, Suspense, useState, useEffect, useRef } from "react";
import { useDropzone } from "react-dropzone";
import { Folder, UploadCloud, Star, FileText } from "lucide-react";
import { Link } from "react-router-dom";
import { api, copy, run, date } from "../api";
import { size } from "../Home";
import axios from "axios";
const PdfPreview = lazy(() => import("./PdfPreview"));
export const expiry = () => {
  const x = prompt("Hours (1, 24, 168, 720) or ISO date", "24");
  if (!x) return;
  const d = Number(x)
    ? new Date(Date.now() + Number(x) * 3600000)
    : new Date(x);
  if (d > Date.now()) return d;
  alert("Enter a future date");
};
async function fileBlob(f, w, version, signal) {
  const response = await axios.get(api.defaults.baseURL + "/files/" + f._id, {
    params: { version },
    signal,
    headers: { "x-workspace": w },
    responseType: "blob",
    withCredentials: true,
  });
  return response.data;
}
export async function download(f, w, version) {
  const url = URL.createObjectURL(await fileBlob(f, w, version)),
    a = document.createElement("a");
  a.href = url;
  a.download = f.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export default function Cloud({
  data,
  action,
  user,
  write,
  w,
  search,
  bin = false,
  go,
}) {
  const params = new URLSearchParams(search);
  const [parent, set] = useState(
      data.folders.find((f) => f._id === params.get("id"))?._id || "",
    ),
    [q, filter] = useState(""),
    [kind, type] = useState(""),
    [sort, order] = useState("updatedAt"),
    [list, toggle] = useState(false),
    [jobs, update] = useState({}),
    [preview, show] = useState(),
    [fav, star] = useState(false);
  const all = bin ? data.bin : data.files,
    selected = all.find((x) => x._id === params.get("id"));
  function send(file, fileId, key = crypto.randomUUID(), destination = parent) {
    const controller = new AbortController(),
      body = new FormData();
    body.append("file", file);
    body.append("requestId", key);
    if (destination) body.append("parent", destination);
    if (fileId) body.append("fileId", fileId);
    const progress = (percent, error) =>
      update((old) => ({
        ...old,
        [key]: { file, fileId, destination, controller, percent, error },
      }));
    progress(0);
    action(async () => {
      try {
        await api.post("/files", body, {
          signal: controller.signal,
          onUploadProgress: (e) =>
            progress(Math.floor((e.loaded / e.total) * 99)),
        });
        progress(100);
      } catch (e) {
        progress(0, e.message);
      }
    });
  }
  const drop = useDropzone({
    onDrop: (files) => files.forEach((f) => send(f)),
  });
  const create = () => {
    const name = prompt("Folder name");
    if (name) action(() => api.post("/folders", { name, parent }));
  };
  useEffect(() => {
    if (write && params.get("new") === "folder") {
      create();
      go("/cloud", { replace: true });
    }
  }, []);
  const pending = useRef();
  const view = (f, version) => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    show({ f, loading: true });
    run(async () => {
      try {
        if (/^(application\/)?pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) {
          const blob = await fileBlob(f, w, version, signal);
          if (!(await blob.slice(0, 1024).text()).includes("%PDF-"))
            throw new Error("Invalid PDF response");
          if (!signal.aborted) show({ f, pdf: blob });
        } else {
          const text = await api.get("/files/" + f._id, {
            params: { version, preview: 1 },
            signal,
          });
          if (!signal.aborted) show({ f, text });
        }
      } catch {
        if (!signal.aborted) show({ f, error: true });
      }
    });
  };
  useEffect(() => {
    if (selected && !bin) view(selected);
    else show(null);
    return () => pending.current?.abort();
  }, [selected?._id, selected?.current, w, bin]);
  useEffect(() => {
    if (data.folders.some((f) => f._id === params.get("id")))
      set(params.get("id"));
  }, [search]);
  const folder = data.folders.find((x) => x._id === parent);
  const files = all
    .filter(
      (f) =>
        (bin || q || fav || kind || (f.parent || "") === parent) &&
        (!fav || f.favourites.includes(user._id)) &&
        (!kind || f.type === kind) &&
        f.name.toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) =>
      sort === "size"
        ? b.size - a.size
        : sort === "updatedAt"
          ? b.updatedAt.localeCompare(a.updatedAt)
          : a[sort].localeCompare(b[sort]),
    );
  return (
    <div className="space-y-4">
      {!bin && write && (
        <div
          {...drop.getRootProps()}
          className="card text-center border-dashed cursor-pointer"
        >
          <input {...drop.getInputProps()} />
          <UploadCloud className="mx-auto accent mb-2" />
          Drop files here or browse
        </div>
      )}
      {Object.entries(jobs).map(([key, j]) => (
        <div key={key}>
          {j.file.name} <progress value={j.percent} max={100} />
          {j.error ? (
            <button onClick={() => send(j.file, j.fileId, key, j.destination)}>
              Retry · {j.error}
            </button>
          ) : (
            j.percent < 100 && (
              <button onClick={() => j.controller.abort()}>Cancel</button>
            )
          )}
        </div>
      ))}
      <div className="flex gap-2 flex-wrap">
        <input
          placeholder="Search files"
          onChange={(e) => filter(e.target.value)}
        />
        <select aria-label="Type" onChange={(e) => type(e.target.value)}>
          <option value="">All types</option>
          {[...new Set(all.map((f) => f.type))].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select aria-label="Sort" onChange={(e) => order(e.target.value)}>
          <option value="updatedAt">Newest</option>
          <option value="name">Name</option>
          <option value="size">Size</option>
          <option value="type">Type</option>
        </select>
        <button onClick={() => toggle(!list)}>{list ? "Grid" : "List"}</button>
        <button aria-pressed={fav} onClick={() => star(!fav)}>
          <Star size={16} fill={fav ? "currentColor" : "none"} /> Favourites
        </button>
      </div>
      {!bin && (
        <div className="flex gap-2 flex-wrap">
          {folder && (
            <button onClick={() => set(folder.parent || "")}>
              ↑ {folder.name}
            </button>
          )}
          {write && <button onClick={create}>+ Folder</button>}
          {data.folders
            .filter((f) => (f.parent || "") === parent)
            .map((f) => (
              <div key={f._id}>
                <button onClick={() => set(f._id)}>
                  <Folder size={16} />
                  {f.name}
                </button>
                {write && (
                  <button
                    onClick={() => {
                      const name = prompt("Rename folder", f.name);
                      if (name)
                        action(() => api.patch("/folders/" + f._id, { name }));
                    }}
                  >
                    Rename
                  </button>
                )}
              </div>
            ))}
        </div>
      )}
      {preview && (
        <section className="card">
          <button
            className="float-right"
            onClick={() => {
              pending.current?.abort();
              show(null);
              go("/cloud");
            }}
          >
            Close
          </button>
          <h2>{preview.f.name}</h2>
          {preview.loading ? (
            <p role="status">Loading preview…</p>
          ) : preview.error ? (
            <p role="alert">Preview unavailable. Try downloading the file.</p>
          ) : preview.pdf ? (
            <Suspense fallback={<p>Loading PDF?</p>}>
              <PdfPreview blob={preview.pdf} />
            </Suspense>
          ) : ["jpg", "jpeg", "png", "webp", "gif"].includes(preview.f.type) ? (
            <img className="max-h-96" src={preview.text} alt={preview.f.name} />
          ) : (
            <pre className="max-h-96 overflow-auto">{preview.text}</pre>
          )}
        </section>
      )}
      {!files.length && <p>No matching files.</p>}
      <div
        className={
          list ? "space-y-2" : "grid md:grid-cols-2 xl:grid-cols-3 gap-3"
        }
      >
        {files.map((f) => {
          const path = "/files/" + f._id,
            patch = (d) => action(() => api.patch(path, d));
          return (
            <article key={f._id} className="card min-w-0">
              <FileText className="accent" />
              <h2>{f.name}</h2>
              <p>
                {size(f.size)} · {f.status} {f.error}
              </p>
              {f.expires && <p>Expiry · {date(f.expires)}</p>}
              {bin ? (
                write && (
                  <>
                    <button onClick={() => patch({ deleted: false })}>
                      Restore
                    </button>
                    <button
                      onClick={() =>
                        confirm(
                          "Permanently remove " + f.name + " and all versions?",
                        ) &&
                        action(() =>
                          api.delete(path, { data: { confirm: f.name } }),
                        )
                      }
                    >
                      Delete forever
                    </button>
                  </>
                )
              ) : (
                <>
                  <div className="flex gap-1 my-2 flex-wrap">
                    <Link className="btn" to={"/cloud?id=" + f._id}>
                      Preview
                    </Link>
                    <button onClick={() => run(() => download(f, w))}>
                      Download
                    </button>
                  </div>
                  {write && (
                    <details>
                      <summary className="cursor-pointer accent">
                        File actions
                      </summary>
                      <div className="flex gap-1 flex-wrap py-2">
                        <button
                          onClick={() =>
                            patch({
                              favourite: !f.favourites.includes(user._id),
                            })
                          }
                        >
                          {f.favourites.includes(user._id) ? "Unstar" : "Star"}
                        </button>
                        <button
                          onClick={() => {
                            const name = prompt("Rename", f.name);
                            if (name) patch({ name });
                          }}
                        >
                          Rename
                        </button>
                        <button onClick={() => patch({ copy: true })}>
                          Copy
                        </button>
                        <select
                          aria-label="Move file"
                          value={f.parent || ""}
                          onChange={(e) =>
                            patch({ parent: e.target.value || null })
                          }
                        >
                          <option value="">Root</option>
                          {data.folders.map((x) => (
                            <option value={x._id} key={x._id}>
                              {x.name}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => {
                            const expires = expiry();
                            if (expires)
                              action(async () =>
                                copy(
                                  await api.post("/shared-links/" + f._id, {
                                    expires,
                                  }),
                                ),
                              );
                          }}
                        >
                          Copy share link
                        </button>
                        {data.links
                          ?.filter((x) => x.file === f._id)
                          .map((link) => (
                            <div key={link._id}>
                              <small>Link expires {date(link.expires)}</small>
                              <button
                                onClick={() => {
                                  const expires = expiry();
                                  if (expires)
                                    action(() =>
                                      api.patch("/shared-links/" + link._id, {
                                        expires,
                                      }),
                                    );
                                }}
                              >
                                Extend link
                              </button>
                              <button
                                onClick={() =>
                                  confirm("Revoke this link?") &&
                                  action(() =>
                                    api.delete("/shared-links/" + link._id),
                                  )
                                }
                              >
                                Revoke
                              </button>
                            </div>
                          ))}
                        <button
                          onClick={() => {
                            const expires = expiry();
                            if (expires) patch({ expires });
                          }}
                        >
                          Set expiry
                        </button>
                        {f.expires && (
                          <button onClick={() => patch({ expires: null })}>
                            Cancel expiry
                          </button>
                        )}
                        <button onClick={() => patch({ deleted: true })}>
                          Recycle
                        </button>
                      </div>
                    </details>
                  )}
                  <details>
                    <summary className="cursor-pointer">
                      Version history
                    </summary>
                    {write && (
                      <label>
                        New version
                        <input
                          type="file"
                          onChange={(e) =>
                            e.target.files[0] && send(e.target.files[0], f._id)
                          }
                        />
                      </label>
                    )}
                    {data.versions
                      .filter((v) => v.file === f._id)
                      .map((v) => (
                        <div key={v._id}>
                          <button onClick={() => view(f, v._id)}>
                            {date(v.createdAt)}
                          </button>
                          {write && v._id !== f.current && (
                            <button
                              onClick={() =>
                                confirm("Restore as new version?") &&
                                action(() =>
                                  api.post("/file-versions/" + f._id, {
                                    version: v._id,
                                  }),
                                )
                              }
                            >
                              Restore
                            </button>
                          )}
                        </div>
                      ))}
                    <Link className="accent" to={"/knowledge?id=" + f._id}>
                      Compare versions
                    </Link>
                  </details>
                </>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
