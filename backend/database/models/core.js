import mongoose from "mongoose";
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
  resetOtp: hidden(String),
  resetAttempts: hidden(Number),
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
  cleanup: {
    state: { type: String, index: true },
    next: Date,
    claim: String,
    attempts: Number,
    error: String,
  },
  operations: { type: [{ _id: String, until: Date }], select: false },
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
export const scoped = (name, fields, indexes = []) =>
  model(
    name,
    {
      workspace: { type: id, required: true, ref: "Workspace" },
      user: { type: id, ref: "User" },
      ...fields,
    },
    [[{ workspace: 1, createdAt: -1 }], ...indexes],
  );
