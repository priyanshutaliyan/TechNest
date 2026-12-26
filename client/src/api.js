import axios from "axios";
import { toast } from "react-hot-toast";
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api/v1",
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
export const token = new URLSearchParams(location.hash.slice(1)).get("token");
if (token) history.replaceState(null, "", location.pathname);
export const date = (value) => new Date(value).toLocaleString();
