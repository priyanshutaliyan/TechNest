import { env, origin, secret, prod } from "./config.js";
import { api, ok, check } from "./app.js";
import { User, Session, Event, Space, Member, Invite } from "../database/db.js";
import { acquire } from "./jobs.js";

export async function holdWorkspace(w, response) {
  const release = await acquire(w);
  if (response.destroyed) {
    await release();
    check(false, 409);
  }
  response.once("finish", release);
  response.once("close", () => {
    if (!response.writableFinished) release();
  });
}
import { digest, enqueue, opaque, otpHash, mailTemplate } from "./mail.js";
import { forms, name } from "../shared/validation/account.js";
import { z } from "zod";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { rateLimit } from "express-rate-limit";
import { EventEmitter } from "node:events";
export const bus = new EventEmitter();
const cookie = {
  httpOnly: true,
  secure: prod,
  sameSite: prod ? "none" : "lax",
  path: "/",
};
const record = (user, action) => Event.create({ user, action });
const invalid = "This link is invalid or has expired";
export const oid = z.string().regex(/^[a-f0-9]{24}$/);
export const title = z.string().trim().min(1).max(150);
export function mountAuth() {
  api.use((r, s, next) => {
    if (!["GET", "HEAD"].includes(r.method))
      check(
        r.get("x-cloudnest") === "1" &&
          (!r.get("origin") || r.get("origin") === origin),
        403,
        "Untrusted request",
      );
    next();
  });
  api.use("/auth", rateLimit({ limit: 50, windowMs: 60000 }));
  const throttle = rateLimit({
    limit: 6,
    windowMs: 60000,
    keyGenerator: (r) => digest(String(r.body?.email).trim().toLowerCase()),
  });
  api.post("/auth/forgot-password", throttle, async (r, s) => {
    const { email } = forms["forgot-password"].parse(r.body);
    check(["emailjs", "test"].includes(env.EMAIL_DRIVER), 400, "Email delivery is disabled.");
    check(env.EMAIL_DRIVER !== "emailjs" || mailTemplate("reset"), 400, "Password reset email template is not configured.");
    ok(s, "If this email is registered, check your inbox and spam folder for a 6-digit OTP.", 202);
    setImmediate(() =>
      User.findOne({ email })
        .then((u) => { if (u) enqueue(u.id, "reset"); })
        .catch(() => {}),
    );
  });
  api.post("/auth/verify-reset-otp", async (r, s) => {
    const { email, otp } = forms["verify-reset-otp"].parse(r.body);
    const query = {
      email,
      resetUntil: { $gt: new Date() },
      resetAttempts: { $lt: 5 },
    };
    const token = opaque();
    const hash = otpHash(email, otp);
    const user = await User.findOneAndUpdate(
      { ...query, resetOtp: hash },
      {
        $set: { reset: digest("verified:" + token), resetUntil: new Date(Date.now() + 600000) },
        $unset: { resetOtp: 1, resetAttempts: 1 },
      },
    );
    if (!user) {
      await User.updateOne(
        { ...query, resetOtp: { $exists: true, $ne: hash } },
        { $inc: { resetAttempts: 1 } },
        { timestamps: false },
      );
      check(false, 400, "Invalid or expired OTP. Request another after 5 failed attempts.");
    }
    s.set("Cache-Control", "no-store");
    ok(s, { token });
  });
  api.post("/auth/register", throttle, async (r, s) => {
    const { name, email, password } = forms.register.parse(r.body);
    let u;
    try {
      u = await User.create({ name, email, password: await bcrypt.hash(password, 11) });
    } catch (e) {
      if (e.code !== 11000) throw e;
      check(false, 409, "Account already exists. Please log in.");
    }
    await startSession(u, r, s);
  });
  api.post("/auth/login", async (r, s) => {
    const { email, password } = forms.login.parse(r.body);
    const u = await User.findOne({ email }).select("+password");
    check(
      u && (await bcrypt.compare(password, u.password)),
      401,
      "Invalid email or password",
    );
    await startSession(u, r, s);
  });
  async function startSession(u, r, s) {
    const session = new Session({
      user: u.id,
      active: new Date(),
      device: r.get("user-agent")?.slice(0, 160),
    });
    const token = jwt.sign({ sid: session.id, v: u.version }, secret, {
      expiresIn: env.ACCESS_TOKEN_TTL || "7d",
    });
    session.expires = new Date(jwt.decode(token).exp * 1000);
    await session.save();
    s.cookie("nest", token, { ...cookie, expires: session.expires });
    ok(s);
  }
  api.post("/auth/reset-password", change);
  api.use(async (r, s, next) => {
    Object.assign(r, await authenticate(r.cookies.nest));
    next();
  });
  api.post("/auth/change-password", change);
  api.post("/auth/logout", async (r, s) => {
    await Session.updateOne({ _id: r.session.id }, { revoked: new Date() });
    bus.emit("disconnect", r.session.id);
    s.clearCookie("nest", cookie);
    ok(s);
  });
  api.get("/auth/sessions", async (r, s) =>
    ok(s, {
      current: r.session.id,
      sessions: await Session.find({ user: r.user.id })
        .sort("-active")
        .limit(20),
      events: await Event.find({ user: r.user.id })
        .sort("-createdAt")
        .limit(15),
    }),
  );
  api.post("/auth/sessions/revoke-others", async (r, s) => {
    const id = z.object({ id: oid.optional() }).parse(r.body || {}).id;
    check(id !== r.session.id);
    const q = {
      user: r.user.id,
      _id: id || { $ne: r.session.id },
      revoked: null,
    };
    await Session.updateMany(q, { revoked: new Date() });
    bus.emit("others", r.user.id, r.session.id, id);
    await record(r.user.id, "Session revocation");
    ok(s);
  });
  api.get("/users", async (r, s) => {
    const memberships = await Member.find({ user: r.user.id }).populate(
      "workspace",
    );
    ok(s, {
      user: r.user,
      spaces: memberships
        .filter((m) => m.workspace && !m.workspace.cleanup?.state)
        .map((m) => ({
          ...m.workspace.toObject(),
          role: m.workspace.owner.equals(r.user._id) ? "Owner" : m.role,
        })),
    });
  });
  api.patch("/users", async (r, s) => {
    Object.assign(
      r.user,
      z
        .object({
          name,
          language: z.enum(["Hindi", "English"]).optional(),
          muted: z.array(title).max(30).optional(),
          avatar: z
            .string()
            .max(180000)
            .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/)
            .optional(),
        })
        .parse(r.body),
    );
    await r.user.save();
    ok(s);
  });
  api.delete("/users", async (r, s) => {
    check(
      !(await Space.exists({ owner: r.user.id })),
      400,
      "Transfer or delete your workspaces first",
    );
    check(
      await bcrypt.compare(
        z.string().parse(r.body.password),
        (await User.findById(r.user.id).select("+password")).password,
      ),
      403,
    );
    await User.deleteOne({ _id: r.user.id });
    await Member.deleteMany({ user: r.user.id });
    await Session.deleteMany({ user: r.user.id });
    bus.emit("disconnect", r.user.id);
    s.clearCookie("nest", cookie);
    ok(s);
  });
  api.post("/workspaces", async (r, s) => {
    const space = await Space.create({
      name: title.parse(r.body.name),
      owner: r.user.id,
    });
    await Member.create({
      workspace: space.id,
      user: r.user.id,
      role: "Admin",
    });
    ok(s, space, 201);
  });
  api.get("/workspaces/:id/cleanup", async (r, s) => {
    const space = await Space.findById(oid.parse(r.params.id));
    check(!space || space.owner.equals(r.user.id), 403);
    ok(s, { state: !space ? "complete" : space.cleanup.state === "failed" ? "failed" : "pending" });
  });
  api.post("/invitations/join", async (r, s) => {
    const invite = await Invite.findOne({
      digest: digest(z.string().parse(r.body.token)),
      expires: { $gt: new Date() },
    });
    check(
      invite && (await Space.exists({ _id: invite.workspace })),
      404,
      "Invalid invitation",
    );
    await holdWorkspace(invite.workspace, s);
    await Member.updateOne(
      { workspace: invite.workspace, user: r.user.id },
      { $setOnInsert: { role: invite.role } },
      { upsert: true },
    );
    const { announce } = await import("./workspace.js");
    await announce(
      invite.workspace,
      r.user.id,
      "invitation",
      r.user.name + " joined the workspace",
      "/settings",
    );
    ok(s, invite.workspace);
  });
  api.use(async (r, s, next) => {
    Object.assign(r, await access(r.user.id, r.get("x-workspace")));
    await holdWorkspace(r.w, s);
    if (
      !["HEAD", "GET"].includes(r.method) &&
      ![
        "/notifications",
        "/messages/read",
        "/activity/seen",
        "/search",
        "/ai",
        "/catch-up",
      ].includes(r.path)
    )
      check(
        r.role !== "Viewer" ||
          /^\/(ai|conversations)\/[a-f0-9]{24}$/.test(r.path),
        403,
        "Read-only workspace",
      );
    next();
  });
  api.post("/invitations", async (r, s) => {
    check(r.admin, 403);
    const token = opaque(),
      role = z.enum(["Member", "Viewer", "Admin"]).parse(r.body.role);
    check(role !== "Admin" || r.role === "Owner", 403);
    await Invite.create({
      workspace: r.w,
      digest: digest(token),
      role,
      expires: new Date(Date.now() + 86400000),
    });
    ok(s, origin + "/join#token=" + token);
  });
  api.patch("/workspaces", async (r, s) => {
    check(r.role === "Owner", 403);
    if (r.body.owner) {
      const m = await Member.findOne({
        workspace: r.w,
        user: oid.parse(r.body.owner),
      });
      check(m);
      r.space.owner = m.user;
    } else r.space.name = title.parse(r.body.name);
    await r.space.save();
    ok(s);
  });
  api.route("/members/:user").all(async (r, s, next) => {
    check(r.role === "Owner" && !r.space.owner.equals(r.params.user), 403);
    const query = { workspace: r.w, user: oid.parse(r.params.user) };
    if (r.method === "DELETE") await Member.deleteOne(query);
    else if (r.method === "PATCH")
      await Member.updateOne(query, {
        role: z.enum(["Admin", "Member", "Viewer"]).parse(r.body.role),
      });
    else return next();
    bus.emit("disconnect", r.params.user);
    ok(s);
  });
}
export async function authenticate(token) {
  let payload;
  try {
    payload = jwt.verify(token, secret);
  } catch {
    check(false, 401, "Sign in again");
  }
  const session = await Session.findOneAndUpdate(
    { _id: payload.sid, revoked: null, expires: { $gt: new Date() } },
    { active: new Date() },
  );
  const user =
    session &&
    (await User.findOne({
      _id: session.user,
      version: payload.v,
    }));
  check(user, 401, "Session expired");
  return { user, session };
}
export async function access(user, w) {
  const space = await Space.findOne({ _id: oid.parse(w), "cleanup.state": null });
  const member = await Member.findOne({ workspace: w, user });
  check(space && member, 403, "Workspace unavailable");
  const role = space.owner.equals(user) ? "Owner" : member.role;
  return { space, member, w, role, admin: ["Owner", "Admin"].includes(role) };
}
async function change(r, s) {
  const { token, password, currentPassword } = forms[
    r.user ? "change-password" : "reset-password"
  ].parse(r.body);
  if (r.user)
    check(
      await bcrypt.compare(
        currentPassword,
        (await User.findById(r.user.id).select("+password")).password,
      ),
      403,
      "Incorrect current password",
    );
  const q = r.user
    ? { _id: r.user.id, version: r.user.version }
    : {
        reset: digest("verified:" + token),
        resetUntil: { $gt: new Date() },
      };
  const u = await User.findOneAndUpdate(q, {
    password: await bcrypt.hash(password, 11),
    $inc: { version: 1 },
    $unset: { reset: 1, resetUntil: 1, resetOtp: 1, resetAttempts: 1 },
  });
  check(u, 400, invalid);
  bus.emit("disconnect", u.id);
  s.clearCookie("nest", cookie);
  await Session.updateMany(
    { user: u.id, createdAt: { $lte: new Date() } },
    { revoked: new Date() },
  );
  enqueue(u.id, "changed");
  await record(u.id, "Password changed");
  ok(s);
}
