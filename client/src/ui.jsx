import { Cloud, LoaderCircle } from "lucide-react";
export function Brand() {
  return (
    <a
      href="/"
      className="inline-flex items-center gap-2 font-bold text-xl tracking-tight whitespace-nowrap"
    >
      <span className="bg-violet-600 p-2 rounded-xl text-white">
        <Cloud size={23} />
      </span>
      CloudNest <span className="accent">AI</span>
    </a>
  );
}
export function Button({ busy, children, ...rest }) {
  return (
    <button className="primary" disabled={busy} {...rest}>
      {busy && <LoaderCircle className="animate-spin" />}
      {children}
    </button>
  );
}
