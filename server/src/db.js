import { env, test } from "./config.js";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
let daemon;
export async function connect() {
  let uri = test ? "" : env.MONGODB_URI;
  if (!uri) {
    const systemBinary = resolve(".local/mongod.exe");
    const dbPath = resolve(".local/data");
    mkdirSync(dbPath, { recursive: true });
    daemon = await MongoMemoryServer.create({
      binary: existsSync(systemBinary)
        ? { systemBinary, version: "8.0.12" }
        : {},
      instance: test ? {} : { dbPath, storageEngine: "wiredTiger" },
    });
    uri = daemon.getUri("cloudnest");
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}
export async function close() {
  await mongoose.disconnect();
  await daemon?.stop({ doCleanup: test });
}
export const id = mongoose.Schema.Types.ObjectId;
export const model = (name, shape, indexes = []) => {
  const schema = new mongoose.Schema(shape, {
    timestamps: true,
    optimisticConcurrency: true,
  });
  for (const [keys, opts] of indexes) schema.index(keys, opts);
  return mongoose.model(name, schema);
};
const hidden = (type) => ({ type, select: false });
const tokenDigest = () => ({ ...hidden(String), index: true, sparse: true });
export const User = model("User", {
  name: { type: String, required: true },
  email: { type: String, unique: true, required: true },
  password: hidden(String),
  version: { type: Number, default: 0 },
  emailVerifiedAt: Date,
  verify: tokenDigest(),
  reset: tokenDigest(),
  verifyUntil: hidden(Date),
  resetUntil: hidden(Date),
  verifySent: Date,
  resetSent: Date,
  avatar: String,
  muted: [String],
  language: String,
});
export const Session = model("Session", {
  user: { type: id, index: true, ref: "User" },
  device: String,
  expires: { type: Date, expires: 0 },
  active: Date,
  revoked: Date,
});
export const Event = model("SecurityEvent", {
  user: { type: id, index: true },
  action: String,
});
export const Space = model("Workspace", {
  name: { type: String, required: true },
  owner: id,
  repo: String,
});
export const Member = model(
  "WorkspaceMember",
  {
    workspace: { type: id, ref: "Workspace" },
    user: { type: id, ref: "User", index: true },
    role: { type: String, enum: ["Admin", "Member", "Viewer"] },
    seen: Date,
  },
  [[{ workspace: 1, user: 1 }, { unique: true }]],
);
export const Invite = model("Invitation", {
  workspace: id,
  digest: { type: String, unique: true },
  expires: { type: Date, expires: 0 },
  role: String,
});
