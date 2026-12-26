import { scoped } from "./core.js";
export const Activity = scoped("ActivityLog", {
  type: String,
  text: String,
  path: String,
  bytes: Number,
});
export const Notice = scoped(
  "Notification",
  { type: String, text: String, path: String, read: Boolean },
  [[{ workspace: 1, user: 1, read: 1 }]],
);
