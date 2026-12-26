import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "react-hot-toast";
import { api, run, date, copy } from "./api";
export default function Settings({ data, user, action, refresh, theme }) {
  const [sessions, set] = useState(),
    [invite, show] = useState(""),
    [role, choose] = useState("Member");
  const load = () => run(async () => set(await api.get("/auth/sessions")));
  useEffect(() => {
    load();
  }, []);
  const owner = data.role === "Owner";
  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        <h2>My profile · {user.email}</h2>
        <form
          className="flex gap-2 flex-wrap"
          onSubmit={(e) => {
            e.preventDefault();
            const d = Object.fromEntries(new FormData(e.target));
            run(async () => {
              await api.patch("/users", d);
              refresh();
            }, "Saved");
          }}
        >
          <input name="name" aria-label="Full name" defaultValue={user.name} />
          <select
            name="language"
            aria-label="Answer language"
            defaultValue={user.language}
          >
            <option>English</option>
            <option>Hindi</option>
          </select>
          <button>Save</button>
        </form>
        <label>
          Avatar{" "}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files[0];
              if (!f) return;
              if (f.size > 125000) return alert("Choose an image under 125 KB");
              const reader = new FileReader();
              reader.onload = () =>
                run(async () => {
                  await api.patch("/users", { avatar: reader.result });
                  refresh();
                });
              reader.readAsDataURL(f);
            }}
          />
        </label>
        {theme}
        <h2>Notifications</h2>
        {[
          "message",
          "file",
          "task",
          "build",
          "conflict",
          "expiry",
          "mention",
          "deadline",
        ].map((t) => (
          <label key={t} className="mr-3">
            <input
              type="checkbox"
              checked={!user.muted.includes(t)}
              onChange={() =>
                run(async () => {
                  await api.patch("/users", {
                    muted: user.muted.includes(t)
                      ? user.muted.filter((x) => x !== t)
                      : [...user.muted, t],
                  });
                  refresh();
                })
              }
            />{" "}
            {t}
          </label>
        ))}
      </section>
      <section className="card space-y-3">
        <h2>Members · {data.role}</h2>
        <p>
          Owners manage roles. Admins invite members. Members contribute.
          Viewers read.
        </p>
        {["Owner", "Admin"].includes(data.role) && (
          <>
            <select
              aria-label="Invitation role"
              value={role}
              onChange={(e) => choose(e.target.value)}
            >
              <option>Member</option>
              <option>Viewer</option>
              {owner && <option>Admin</option>}
            </select>
            <button
              onClick={() =>
                run(async () => show(await api.post("/invitations", { role })))
              }
            >
              Invite member
            </button>
            {invite && (
              <button onClick={() => copy(invite)}>Copy 24h link</button>
            )}
          </>
        )}
        {data.members.map((m) => (
          <div key={m.id} className="flex gap-2 items-center flex-wrap">
            {m.name} · {m.role}
            {owner && m.role !== "Owner" && (
              <>
                <select
                  aria-label="Role"
                  value={m.role}
                  onChange={(e) =>
                    action(() =>
                      api.patch("/members/" + m.id, { role: e.target.value }),
                    )
                  }
                >
                  {["Viewer", "Member", "Admin"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <button
                  onClick={() =>
                    confirm("Transfer ownership?") &&
                    action(() => api.patch("/workspaces", { owner: m.id }))
                  }
                >
                  Transfer
                </button>
                <button
                  onClick={() =>
                    confirm("Remove member?") &&
                    action(() => api.delete("/members/" + m.id))
                  }
                >
                  Remove
                </button>
              </>
            )}
          </div>
        ))}
        {owner && (
          <>
            <button
              onClick={() => {
                const name = prompt("Workspace name");
                if (name) action(() => api.patch("/workspaces", { name }));
              }}
            >
              Rename workspace
            </button>
            <button
              onClick={() => {
                const name = prompt(
                  "Type the workspace name to permanently delete it",
                );
                if (name)
                  run(async () => {
                    const { id } = await api.delete("/workspaces", { data: { name } });
                    const notice = toast.loading("Workspace deletion pending");
                    try {
                      for (let attempt = 0; attempt < 15; attempt++) {
                        await new Promise((resolve) => setTimeout(resolve, 1000));
                        const { state } = await api.get("/workspaces/" + id + "/cleanup");
                        if (state === "complete") {
                          toast.success("Workspace deleted");
                          return;
                        }
                        if (state === "failed") {
                          toast.error("Cleanup failed. It will retry automatically.");
                          return;
                        }
                      }
                      toast("Deletion continues in the background");
                    } finally {
                      toast.dismiss(notice);
                      refresh();
                    }
                  });
              }}
            >
              Delete workspace
            </button>
          </>
        )}
        <Link className="btn" to="/devops">
          GitHub integration
        </Link>
      </section>
      <section className="card space-y-3">
        <h2>Security</h2>
        <Link className="btn" to="/change-password">
          Change password
        </Link>
        <button
          onClick={() =>
            run(async () => {
              await api.post("/auth/sessions/revoke-others");
              load();
            })
          }
        >
          Sign out other devices
        </button>
        {sessions?.sessions.map((x) => (
          <div key={x._id}>
            {x._id === sessions.current ? (
              "Current device"
            ) : x.revoked ? (
              "Revoked"
            ) : (
              <button
                onClick={() =>
                  run(async () => {
                    await api.post("/auth/sessions/revoke-others", {
                      id: x._id,
                    });
                    load();
                  })
                }
              >
                Revoke
              </button>
            )}{" "}
            · {date(x.active)}
            <p>{x.device}</p>
          </div>
        ))}
        {sessions?.events.map((x) => (
          <p key={x._id}>
            {date(x.createdAt)} · {x.action}
          </p>
        ))}
        <button
          onClick={() => {
            const password = prompt("Current password to delete account");
            if (password && confirm("Permanently delete your account?"))
              run(async () => {
                await api.delete("/users", { data: { password } });
                refresh();
              });
          }}
        >
          Delete account
        </button>
      </section>
    </div>
  );
}
