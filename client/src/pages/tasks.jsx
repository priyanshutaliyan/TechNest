import {
  DndContext,
  useDraggable,
  useDroppable,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { columns } from "../../../backend/shared/tasks";
function Column({ name, children }) {
  const { setNodeRef, isOver } = useDroppable({ id: name });
  return (
    <div
      ref={setNodeRef}
      className={
        "rounded-xl p-2 space-y-2 min-h-24 " +
        (isOver ? "bg-violet-500/25" : "bg-slate-500/5")
      }
    >
      <h2>{name}</h2>
      {children}
    </div>
  );
}
function Tile({ task, write, open, who }) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: task._id,
    disabled: !write,
  });
  return (
    <div
      ref={setNodeRef}
      className="card relative"
      style={
        transform
          ? {
              transform:
                "translate(" + transform.x + "px," + transform.y + "px)",
              zIndex: 5,
            }
          : {}
      }
    >
      {write && (
        <span className="cursor-grab touch-none" {...listeners} {...attributes}>
          ⠿{" "}
        </span>
      )}
      <button className="p-0 text-left bg-transparent" onClick={open}>
        {task.title}
      </button>
      <p>
        {task.priority} · {who || "Unassigned"}
      </p>
      <small
        className={
          task.status !== "Completed" && new Date(task.due || "") < Date.now()
            ? "text-rose-400"
            : ""
        }
      >
        {task.due?.slice(0, 10)} {task.labels}
      </small>
    </div>
  );
}
export default function Tasks({ data, write, action, search, go }) {
  const [draft, set] = useState(),
    [q, filter] = useState(""),
    [list, toggle] = useState(false),
    [priority, choose] = useState("");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );
  useEffect(() => {
    const p = new URLSearchParams(search),
      msg = data.messages.find((m) => m._id === p.get("message"));
    if (msg) {
      const names = data.members.filter((m) =>
        msg.text.toLowerCase().includes(m.name.toLowerCase()),
      );
      set({
        message: msg._id,
        title: msg.text.slice(0, 150),
        description: msg.text,
        assignee: names.length === 1 ? names[0].id : "",
        due: msg.text.match(/\d{4}-\d\d-\d\d/)?.[0],
        priority: /urgent/i.test(msg.text) ? "Urgent" : "Normal",
      });
    } else if (p.has("new")) set({});
    else set(data.tasks.find((x) => x._id === p.get("id")));
  }, [search]);
  const close = () => {
    set(null);
    go("/tasks");
  };
  function save(e) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    for (const k of ["due", "assignee", "file"]) if (!d[k]) d[k] = null;
    if (draft.message) d.message = draft.message;
    action(async () => {
      if (draft._id) await api.patch("/tasks/" + draft._id, d);
      else await api.post("/tasks", d);
      close();
    });
  }
  return (
    <div className="space-y-4">
      <div className="flex gap-2 flex-wrap">
        <input
          placeholder="Search tasks"
          onChange={(e) => filter(e.target.value)}
        />
        <select onChange={(e) => choose(e.target.value)}>
          <option value="">All priorities</option>
          {["Low", "Normal", "High", "Urgent"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button onClick={() => toggle(!list)}>{list ? "Board" : "List"}</button>
        {write && (
          <button className="primary" onClick={() => set({})}>
            Create task
          </button>
        )}
      </div>
      {draft && (
        <form
          className="card grid md:grid-cols-2 gap-3"
          onSubmit={save}
          key={draft._id || draft.message || "new"}
        >
          <h2>{draft.message ? "Review task suggestion" : "Task details"}</h2>
          {draft.message && (
            <Link className="accent" to={"/chat?id=" + draft.message}>
              Original message
            </Link>
          )}
          {["title", "description", "labels", "subtasks", "comment"].map(
            (k) => (
              <label key={k}>
                {k}
                <textarea
                  className="block w-full"
                  name={k}
                  required={k === "title"}
                  defaultValue={draft[k]}
                  readOnly={!write}
                />
              </label>
            ),
          )}
          {Object.entries({
            status: columns,
            priority: ["Normal", "Low", "High", "Urgent"],
            assignee: [
              ["", "Unassigned"],
              ...data.members.map((m) => [m.id, m.name]),
            ],
            file: [
              ["", "No attachment"],
              ...data.files.map((f) => [f._id, f.name]),
            ],
          }).map(([k, options]) => (
            <label key={k}>
              {k}
              <select
                className="block"
                name={k}
                defaultValue={draft[k] || undefined}
                disabled={!write}
              >
                {options.map((o) =>
                  Array.isArray(o) ? (
                    <option key={o[0]} value={o[0]}>
                      {o[1]}
                    </option>
                  ) : (
                    <option key={o}>{o}</option>
                  ),
                )}
              </select>
            </label>
          ))}
          <label>
            Due date{" "}
            <input
              type="date"
              name="due"
              disabled={!write}
              defaultValue={draft.due?.slice(0, 10)}
            />
          </label>
          {draft.message && !draft._id && (
            <label>
              <input type="checkbox" required /> I confirmed the assignee and
              deadline, including any missing details.
            </label>
          )}
          <div>
            {draft.comments?.map((c) => (
              <p key={c._id}>
                {c.author} · {c.text}
              </p>
            ))}
            {draft.history?.map((h) => (
              <p key={h}>{h}</p>
            ))}
          </div>
          {write && (
            <button className="primary">
              {draft._id ? "Save changes" : "Confirm task"}
            </button>
          )}
          <button type="button" onClick={close}>
            {draft.message && !draft._id ? "Reject" : "Close"}
          </button>
          {write && draft._id && (
            <button
              type="button"
              onClick={() =>
                confirm("Delete task?") &&
                action(async () => {
                  await api.delete("/tasks/" + draft._id);
                  close();
                })
              }
            >
              Delete
            </button>
          )}
        </form>
      )}
      <DndContext
        sensors={sensors}
        onDragEnd={({ active, over }) =>
          over &&
          action(() => api.patch("/tasks/" + active.id, { status: over.id }))
        }
      >
        <div
          className={
            list ? "space-y-3" : "grid sm:grid-cols-2 xl:grid-cols-5 gap-2"
          }
        >
          {columns.map((name) => (
            <Column key={name} name={name}>
              {data.tasks
                .filter(
                  (t) =>
                    t.status === name &&
                    (!priority || t.priority === priority) &&
                    t.title.toLowerCase().includes(q.toLowerCase()),
                )
                .map((t) => (
                  <Tile
                    key={t._id}
                    task={t}
                    write={write}
                    open={() => set(t)}
                    who={data.members.find((m) => m.id === t.assignee)?.name}
                  />
                ))}
            </Column>
          ))}
        </div>
      </DndContext>
    </div>
  );
}
