import axios from "axios";
import { toast } from "react-hot-toast";
// Vercel rewrites keep the HTTP-only session on the frontend host.
export const vercelProxy = location.hostname.endsWith(".vercel.app");
export function localEndpoint(url, fallback) {
  if (vercelProxy || !url) return fallback;
  if (import.meta.env.DEV) {
    const target = new URL(url, location.href);
    const loopback = ["localhost", "127.0.0.1", "[::1]"];
    if (
      loopback.includes(location.hostname) &&
      loopback.includes(target.hostname) &&
      target.port === "5000"
    )
      return fallback;
  }
  return url;
}
export const api = axios.create({
  baseURL: localEndpoint(import.meta.env.VITE_API_URL, "/api/v1"),
  withCredentials: true,
  timeout: 45000,
  headers: { "X-CloudNest": "1" },
});
api.interceptors.response.use(
  (r) => r.data.data,
  (e) => {
    if (e.response?.status === 401 && !e.config.url.includes("/auth/"))
      window.dispatchEvent(new Event("expired"));
    return Promise.reject(new Error(e.response?.data?.message || e.message));
  },
);
export const report = (e) => toast.error(e.message);
export const run = async (fn, message) => {
  try {
    const result = await fn();
    if (message) toast.success(message);
    return result;
  } catch (e) {
    report(e);
  }
};
export const copy = (text) =>
  run(() => navigator.clipboard.writeText(text), "Copied");
const invitation = new URLSearchParams(location.hash.slice(1)).get("token");
if (location.pathname === "/join" && invitation) {
  sessionStorage.setItem("workspaceInvite", invitation);
  history.replaceState(history.state, "", location.pathname);
}
export const pendingInvite = () => sessionStorage.getItem("workspaceInvite");
export const clearInvite = () => sessionStorage.removeItem("workspaceInvite");
export const date = (value) => new Date(value).toLocaleString();
