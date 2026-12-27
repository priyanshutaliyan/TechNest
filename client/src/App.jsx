import { useEffect, useState, useRef, lazy, Suspense } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { configureStore, createSlice } from "@reduxjs/toolkit";
import { Provider, useSelector, useDispatch } from "react-redux";
import {
  LayoutDashboard,
  Cloud,
  Sparkles,
  MessagesSquare,
  History,
  ListChecks,
  BookOpen,
  GitBranch,
  ChartColumn,
  Trash2,
  Settings as Gear,
  Bell,
  Search,
  Menu,
  Sun,
  Moon,
  LogOut,
  X,
} from "lucide-react";
import { motion, MotionConfig } from "framer-motion";
import { api, run, pendingInvite, clearInvite, report, localEndpoint, vercelProxy } from "./api";
import Auth from "./Auth";
import Landing from "./Landing";
import Home, { Preview, size } from "./Home";
import Settings from "./Settings";
import { Brand } from "./ui";
import { forms } from "../../backend/shared/validation/account";
const ui = createSlice({
  name: "ui",
  initialState: { light: localStorage.theme === "light", collapsed: false },
  reducers: {
    toggle(s, k) {
      s[k.payload] = !s[k.payload];
    },
  },
});
const store = configureStore({ reducer: ui.reducer });
const pages = { dashboard: Home, settings: Settings };
for (const [file, load] of Object.entries(import.meta.glob("./pages/*.jsx")))
  pages[file.split("/").pop().split(".")[0]] = lazy(load);
const nav = [
  ["dashboard", "Dashboard", LayoutDashboard],
  ["cloud", "My Cloud", Cloud],
  ["ai", "AI Assistant", Sparkles],
  ["chat", "Team Chat", MessagesSquare],
  ["catch", "Catch-Up", History],
  ["tasks", "Task Manager", ListChecks],
  ["knowledge", "Knowledge Center", BookOpen],
  ["devops", "DevOps Center", GitBranch],
  ["analytics", "Analytics", ChartColumn],
  ["bin", "Recycle Bin", Trash2],
  ["settings", "Settings", Gear],
];
export default function App() {
  return (
    <Provider store={store}>
      <MotionConfig reducedMotion="user">
        <Shell />
      </MotionConfig>
    </Provider>
  );
}
function Shell() {
  const { pathname, search } = useLocation(),
    path = pathname.slice(1),
    go = useNavigate(),
    dispatch = useDispatch(),
    { light, collapsed } = useSelector((s) => s);
  const [me, set] = useState(),
    [w, select] = useState(localStorage.workspace),
    [data, put] = useState(),
    [open, drawer] = useState(false),
    [panel, show] = useState(""),
    [q, query] = useState(""),
    [online, status] = useState(navigator.onLine),
    [error, fail] = useState(""),
    [socket, setSocket] = useState();
  const [matches, resultsFor] = useState([]);
  useEffect(() => {
    resultsFor([]);
    if (!w || panel !== "Search" || !q.trim()) return;
    let valid = true;
    const timer = setTimeout(
      () =>
        api
          .get("/search", { params: { q } })
          .then((items) => {
            if (valid) resultsFor(items);
          })
          .catch(report),
      220,
    );
    return () => {
      valid = false;
      clearTimeout(timer);
    };
  }, [w, panel, q]);
  const dialog = useRef(),
    current = useRef();
  current.current = w;
  const theme = (
    <button
      aria-label="Toggle theme"
      onClick={() => dispatch(ui.actions.toggle("light"))}
    >
      {light ? <Moon size={18} /> : <Sun size={18} />}
    </button>
  );
  useEffect(() => {
    document.documentElement.classList.toggle("light", light);
    localStorage.theme = light ? "light" : "dark";
  }, [light]);
  function switchTo(id) {
    if (id) localStorage.workspace = id;
    else delete localStorage.workspace;
    select(id);
    put(null);
    fail("");
  }
  async function refresh() {
    try {
      const state = await api.get("/users");
      if (!me || me.user._id !== state.user._id) put(null);
      set(state);
      if (!state.spaces.some((s) => s._id === localStorage.workspace))
        switchTo(state.spaces[0]?._id);
    } catch (e) {
      put(null);
      set(null);
      if (e.message !== "Sign in again") report(e);
    }
  }
  async function load() {
    if (!w) return;
    try {
      const result = await api.get("/workspaces", {
        headers: { "x-workspace": w },
      });
      if (current.current === w) {
        put((old) => ({ ...result, online: old?.online || [] }));
        fail("");
      }
    } catch (e) {
      if (current.current === w) fail(e.message);
    }
  }
  const action = (fn) =>
    run(async () => {
      const result = await fn();
      await load();
      return result;
    });
  useEffect(() => {
    if (path && !forms[path]) refresh();
    const key = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show("Search");
      }
    };
    const expired = () => {
        put(null);
        set(null);
      },
      net = () => status(navigator.onLine);
    const events = { expired, keydown: key, online: net, offline: net };
    for (const [k, v] of Object.entries(events)) window.addEventListener(k, v);
    return () => {
      for (const [k, v] of Object.entries(events))
        window.removeEventListener(k, v);
    };
  }, []);
  useEffect(() => {
    if (!me || !w) return;
    api.defaults.headers.common["x-workspace"] = w;
    load();
    let active = true,
      client;
    import("socket.io-client").then(({ io }) => {
      if (!active) return;
      client = io(localEndpoint(import.meta.env.VITE_SOCKET_URL), {
        withCredentials: true,
        ...(vercelProxy ? { transports: ["polling"], addTrailingSlash: false } : {}),
      });
      client.on("connect", () => {
        client.emit("workspace:join", { w }, (result) => {
          if (!active || !result?.ok) return;
          status(true);
          setSocket(client);
          load();
        });
      });
      client.on("notification:created", load);
      client.on("presence:changed", (ids) =>
        put((old) => old && { ...old, online: ids }),
      );
      client.on("disconnect", (reason) => {
        if (!active) return;
        setSocket(null);
        put((old) => old && { ...old, online: [] });
        status(false);
        if (
          reason === "io server disconnect" &&
          !forms[location.pathname.slice(1)]
        )
          refresh();
      });
      client.on("connect_error", () => status(false));
    });
    return () => {
      active = false;
      setSocket(null);
      client?.disconnect();
    };
  }, [me, w]);
  useEffect(() => {
    drawer(false);
    show("");
    query("");
  }, [pathname, search]);
  useEffect(() => {
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);
  const busy = (
    <div role="status" className="p-12 animate-pulse">
      Loading workspace…
    </div>
  );
  if (!path) return <Landing theme={theme} preview={<Preview />} />;
  if (forms[path])
    return (
      <>
        <div className="absolute top-3 right-3">{theme}</div>
        <Auth key={path} mode={path} refresh={refresh} />
      </>
    );
  if (me === undefined) return busy;
  if (!me) return <Auth mode="login" refresh={refresh} />;
  const create = () => {
    const name = prompt("Workspace name");
    if (name)
      run(async () => {
        const space = await api.post("/workspaces", { name });
        switchTo(space._id);
        await refresh();
        go("/dashboard");
      });
  };
  if (path === "join")
    return (
      <main className="card max-w-md mx-auto mt-24 space-y-4">
      <h1>Join team chat</h1>
      <p>Signed in as {me.user.name}</p>
      {pendingInvite() ? <button className="primary"
        onClick={() =>
          run(async () => {
            const token = pendingInvite();
            switchTo(await api.post("/invitations/join", { token }));
            clearInvite();
            await refresh();
            go("/chat", { replace: true });
          })
        }
      >
        Accept workspace invitation
      </button> : <p>Open the invitation link shared by your team.</p>}
      <button onClick={() => { clearInvite(); go("/dashboard", { replace: true }); }}>Cancel</button>
      </main>
    );
  const logout = () =>
    run(async () => {
      await api.post("/auth/logout");
      put(null);
      set(null);
      go("/");
    });
  if (!w)
    return (
      <main className="card max-w-md mx-auto mt-24 space-y-4">
        <Brand />
        <h1>Welcome, {me.user.name}</h1>
        <button className="primary" onClick={create}>
          Create workspace
        </button>
        <button onClick={logout}>Log out</button>
      </main>
    );
  if (error)
    return (
      <div className="card">
        {error}{" "}
        <button
          onClick={() => {
            refresh();
            load();
          }}
        >
          Retry access
        </button>
      </div>
    );
  if (!data || data.space._id !== w) return busy;
  const Page = pages[path],
    label = nav.find((x) => x[0] === path)?.[1],
    compact = collapsed && !open;
  const selector = (
    <select
      aria-label="Workspace"
      className="max-w-44"
      value={w}
      onChange={(e) =>
        e.target.value === "+" ? create() : switchTo(e.target.value)
      }
    >
      {me.spaces.map((x) => (
        <option key={x._id} value={x._id}>
          {x.name}
        </option>
      ))}
      <option value="+">+ New workspace</option>
    </select>
  );
  const results =
    panel === "Notifications"
      ? data.notifications
      : [
          ...nav.map(([p, text]) => ({ type: "Go to", text, path: "/" + p })),
          ...matches,
          ...[
            ["Upload file", "cloud"],
            ["New task", "tasks?new=task"],
            ["Ask AI", "ai"],
          ].map(([text, path]) => ({ type: "Action", text, path: "/" + path })),
        ];
  return (
    <div className="flex min-h-screen">
      <aside
        className={
          (open ? "fixed inset-y-0 z-30 flex" : "hidden lg:flex") +
          " " +
          (compact ? "w-20" : "w-60") +
          " shrink-0 flex-col gap-2 p-3 transition-all bg-[var(--panel)] border-r border-[var(--line)] overflow-auto"
        }
      >
        <div className="p-2">{compact ? <Cloud /> : <Brand />}</div>
        {open && (
          <button onClick={() => drawer(false)}>
            <X />
          </button>
        )}
        {!compact && selector}
        {nav.map(([p, text, Icon]) => (
          <Link
            title={text}
            key={p}
            to={"/" + p}
            className={
              "flex gap-3 p-2.5 rounded-xl transition hover:bg-violet-500/15 " +
              (path === p ? "bg-violet-500/20 accent font-semibold" : "")
            }
          >
            <Icon size={19} />
            {!compact && text}
          </Link>
        ))}
        <div className="grow" />
        {!compact && (
          <>
            <div className="px-2">
              <small>{size(data.usage || 0)} stored</small>
              <progress
                className="block w-full h-2 accent-violet-500"
                aria-label="Storage relative to warning level"
                max={data.warningBytes || 1073741824}
                value={data.usage || 0}
              />
            </div>
            <Link to="/settings">{me.user.name}</Link>
          </>
        )}
        <button title="Log out" onClick={logout}>
          <LogOut size={18} />
          {!compact && "Log out"}
        </button>
      </aside>
      <div className="flex-1 min-w-0">
        <header className="flex gap-2 items-center p-3 border-b border-[var(--line)]">
          <button
            aria-label="Menu"
            onClick={() =>
              innerWidth < 1024
                ? drawer(!open)
                : dispatch(ui.actions.toggle("collapsed"))
            }
          >
            <Menu size={18} />
          </button>
          <Link className="hidden md:block" to="/dashboard">
            Home / {label}
          </Link>
          <div className="grow" />
          <div className="hidden xl:block">{selector}</div>
          <button aria-label="Search" onClick={() => show("Search")}>
            <Search size={17} />
            <span className="hidden md:block">Search Ctrl K</span>
          </button>
          <button
            aria-label="Notifications"
            onClick={() => show("Notifications")}
          >
            <Bell size={17} />
            {data.notifications.filter((n) => !n.read).length}
          </button>
          {theme}
          <details className="relative">
            <summary className="cursor-pointer accent">
              {me.user.avatar ? (
                <img className="size-8 rounded-full" src={me.user.avatar} />
              ) : (
                me.user.name[0]
              )}
            </summary>
            <div className="card absolute right-0 z-10">
              <Link to="/settings">Settings</Link>
              <button onClick={logout}>Logout</button>
            </div>
          </details>
        </header>
        {!online && <p role="alert">Offline · reconnecting</p>}
        <main className="p-4 md:p-7 max-w-[1480px] mx-auto break-words">
          <Suspense fallback={busy}>
            <motion.section
              key={path + w}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              {path !== "dashboard" && <h1 className="mb-6">{label}</h1>}
              {Page ? (
                <Page
                  {...{
                    user: me.user,
                    data,
                    load,
                    refresh,
                    action,
                    theme,
                    socket,
                    search,
                    go,
                    w,
                    write: data.role !== "Viewer",
                  }}
                />
              ) : (
                <Link to="/dashboard">404 · Return to dashboard</Link>
              )}
            </motion.section>
          </Suspense>
        </main>
      </div>
      <dialog
        className="card m-auto w-[92vw] max-w-lg max-h-[80vh] text-[var(--ink)] backdrop:bg-black/60"
        ref={dialog}
        onClose={() => show("")}
        onKeyDown={(e) => {
          if (["ArrowDown", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            const nodes = [...dialog.current.querySelectorAll("input,a")];
            nodes[
              (nodes.indexOf(document.activeElement) +
                (e.key === "ArrowDown" ? 1 : -1) +
                nodes.length) %
                nodes.length
            ]?.focus();
          }
        }}
      >
        <button className="float-right" onClick={() => show("")}>
          <X />
        </button>
        <h2>{panel}</h2>
        <input
          autoFocus
          placeholder="Filter results"
          value={q}
          onChange={(e) => query(e.target.value)}
        />
        {panel === "Notifications" && (
          <button onClick={() => action(() => api.post("/notifications", {}))}>
            Mark all read
          </button>
        )}
        {results
          .filter(
            (x) =>
              matches.includes(x) ||
              (x.type + " " + x.text).toLowerCase().includes(q.toLowerCase()),
          )
          .map((x, i) => (
            <Link
              className="block py-2 hover:underline"
              key={i}
              to={x.path}
              onClick={() => {
                show("");
                if (panel === "Notifications")
                  action(() => api.post("/notifications", { id: x._id }));
              }}
            >
              <small>{x.type} · </small>
              {x.read === false ? "● " : ""}
              {x.text}
            </Link>
          ))}
      </dialog>
    </div>
  );
}
