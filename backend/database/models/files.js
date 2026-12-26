import { scoped, id } from "./core.js";
export const Folder = scoped("Folder", { name: String, parent: id });
export const File = scoped("File", {
  name: String,
  type: String,
  parent: id,
  current: id,
  size: Number,
  hash: String,
  deleted: Date,
  expires: Date,
  expired: Date,
  reminded: Boolean,
  lastUsed: Date,
  favourites: [id],
  status: String,
  indexNext: { type: Date, index: true },
  indexAttempts: Number,
  indexClaim: String,
  error: String,
});
export const Version = scoped("FileVersion", {
  pendingUntil: { type: Date, index: true },
  requestId: String,
  fingerprint: String,
  file: { type: id, index: true },
  key: { type: String, unique: true },
  size: Number,
  hash: String,
}, [[{ workspace: 1, user: 1, requestId: 1 },
  { unique: true, partialFilterExpression: { requestId: { $type: "string" } } }]]);
export const Link = scoped("SharedLink", {
  file: id,
  digest: { type: String, unique: true },
  expires: { type: Date, expires: 0 },
});
