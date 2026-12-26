import { Folder, File, Version, Link } from "../database/models/files.js";
import { holdWorkspace } from "./auth.js";
export { Folder, File, Version, Link };
import { api, ok, check } from "./app.js";
import { providers, announce } from "./workspace.js";
import { oid, title } from "./auth.js";
import { z } from "zod";
import { digest, opaque } from "./mail.js";
import { origin, number } from "./config.js";
import {
  put,
  read,
  remove,
  upload,
  validate,
  image,
  extract,
  ext,
  download,
} from "./storage.js";
const warningBytes = number("STORAGE_WARNING_MB", 1024) * 1048576;
export const active = () => ({
  deleted: null,
  $or: [{ expires: null }, { expires: { $gt: new Date() } }],
});
import { randomUUID } from "node:crypto";
import { Chunk } from "../database/models/ai.js";
import { during } from "./jobs.js";

function queue(f) {
  f.status = image(f.type) ? "Image" : "Pending";
  f.indexNext = f.deleted || image(f.type) ? null : new Date();
  f.indexAttempts = 0;
  f.indexClaim = null;
  f.error = null;
}

export async function changed(f) {
  await Link.deleteMany({ workspace: f.workspace, file: f.id });
  if (f.deleted) await Chunk.deleteMany({ workspace: f.workspace, file: f.id });
}
export const versionOf = async (f, v) => {
  const version = await Version.findOne({
    workspace: f.workspace,
    file: f.id,
    _id: v || f.current,
  });
  check(version, 404, "Version unavailable");
  return version;
};
export const contents = async (f, v) => read((await versionOf(f, v)).key);
async function finalize(id) {
  await Version.updateOne({ _id: id, pendingUntil: { $ne: null } },
    { $unset: { pendingUntil: 1 } });
}

async function reconcile(version) {
  const current = await File.findOne({ _id: version.file, current: version.id });
  if (current) {
    await changed(current);
    await finalize(version.id);
  } else {
    await remove(version.key);
    await Version.deleteOne({ _id: version.id, pendingUntil: { $ne: null } });
  }
}

export async function reconcileOne() {
  const version = await Version.findOneAndUpdate(
    { pendingUntil: { $lte: new Date() } },
    { pendingUntil: new Date(Date.now() + 120000) },
    { sort: { pendingUntil: 1 } },
  );
  if (version) await during(version.workspace, () => reconcile(version));
}

export async function saveFile(w, user, name, type, parent, buffer, f, requestId, write = put) {
  const info = { size: buffer.length, hash: digest(buffer) };
  const fingerprint = digest(JSON.stringify([name, type, parent, f?.id, info.hash]));
  if (requestId) {
    const prior = await Version.findOne({ workspace: w, user, requestId });
    if (prior) {
      check(prior.fingerprint === fingerprint, 409, "Upload request changed");
      const saved = await File.findOne({ _id: prior.file, workspace: w });
      check(saved && (!prior.pendingUntil || saved.current.equals(prior._id)), 409, "Upload pending");
      return saved;
    }
  }
  if (f) await finalize(f.current);
  f = f || new File({ workspace: w, user, name, type, parent });
  const version = await Version.create({
    workspace: w,
    user,
    file: f.id,
    key: randomUUID(),
    requestId, fingerprint,
    pendingUntil: new Date(Date.now() + 120000),
    ...info,
  });
  try {
    await write(buffer, version.key);
    const valid = await Version.updateOne(
      { _id: version.id, pendingUntil: version.pendingUntil },
      { pendingUntil: new Date(Date.now() + 120000) },
    );
    check(valid.matchedCount, 409, "Upload expired");
    Object.assign(f, { ...info, current: version.id, lastUsed: new Date() });
    queue(f);
    await f.save();
  } catch (error) {
    await reconcile(version);
    throw error;
  }
  await changed(f);
  await finalize(version.id);
  const [totals] = await Version.aggregate([
    { $match: { workspace: f.workspace } },
    { $group: { _id: null, bytes: { $sum: "$size" } } },
  ]);
  if (totals?.bytes >= warningBytes && totals.bytes - info.size < warningBytes)
    await announce(
      w,
      user,
      "storage",
      "Storage crossed the configured warning level",
      "/knowledge",
    );
  await announce(
    w,
    user,
    "file",
    "Uploaded " + f.name,
    "/cloud?id=" + f.id,
    info.size,
  );
  return f;
}
export function publicFiles() {
  api.get("/shared-links/:token", async (r, s) => {
    const link = await Link.findOne({
      digest: digest(r.params.token),
      expires: { $gt: new Date() },
    });
    const f =
      link &&
      (await File.findOne({
        workspace: link.workspace,
        _id: link.file,
        ...active(),
      }));
    check(f, 404, "Unavailable or expired");
    await holdWorkspace(link.workspace, s);
    const sec = Math.floor(
      (Math.min(+link.expires, +(f.expires || link.expires)) - Date.now()) /
        1000,
    );
    check(sec > 0, 410);
    await download(s, (await versionOf(f)).key, f.name, Math.min(60, sec));
  });
}
export function files() {
  providers.push(async (r) => {
    const q = { workspace: r.w },
      versions = await Version.find({ ...q, pendingUntil: null })
        .select("-key -requestId -fingerprint").sort("-createdAt");
    return {
      files: await File.find({ ...q, ...active() }).sort("-updatedAt"),
      bin: await File.find({ ...q, deleted: { $ne: null } }),
      folders: await Folder.find(q),
      versions,
      warningBytes,
      links: await Link.find({
        ...q,
        expires: { $gt: new Date() },
        ...(r.admin ? {} : { user: r.user.id }),
      }).select("-digest"),
      usage: versions.reduce((a, v) => a + v.size, 0),
    };
  });
  const folder = async (r, v) => {
    if (!v) return null;
    check(await Folder.exists({ workspace: r.w, _id: oid.parse(v) }));
    return v;
  };
  api.post("/folders", async (r, s) =>
    ok(
      s,
      await Folder.create({
        workspace: r.w,
        user: r.user.id,
        name: title.parse(r.body.name),
        parent: await folder(r, r.body.parent),
      }),
    ),
  );
  api.patch("/folders/:id", async (r, s) =>
    ok(
      s,
      await Folder.findOneAndUpdate(
        { workspace: r.w, _id: oid.parse(r.params.id) },
        { name: title.parse(r.body.name) },
      ),
    ),
  );
  api.post("/files", upload, async (r, s) => {
    check(r.file);
    const type = await validate(r.file);
    const f = r.body.fileId
      ? await File.findOne({
          _id: oid.parse(r.body.fileId),
          workspace: r.w,
          ...active(),
        })
      : null;
    check(
      !r.body.fileId || f?.type === type,
      400,
      "Version must match the original type",
    );
    ok(
      s,
      await saveFile(
        r.w,
        r.user.id,
        r.file.originalname,
        type,
        await folder(r, r.body.parent),
        r.file.buffer,
        f,
        z.uuid().optional().parse(r.body.requestId),
      ),
      201,
    );
  });
  const find = async (r, all = false) => {
    const f = await File.findOne({
      workspace: r.w,
      _id: oid.parse(r.params.id),
      ...(!all ? active() : {}),
    });
    check(f, 404, "File unavailable");
    return f;
  };
  api.get("/files/:id", async (r, s) => {
    const f = await find(r),
      v = await versionOf(
        f,
        r.query.version ? oid.parse(r.query.version) : null,
      );
    await File.updateOne({ _id: f.id }, { lastUsed: new Date() });
    if (r.query.preview) {
      const b = await read(v.key);
      return ok(
        s,
        image(f.type)
          ? "data:image/" + f.type + ";base64," + b.toString("base64")
          : await extract(f.type, b),
      );
    }
    await download(s, v.key, f.name);
  });
  api.patch("/shared-links/:id", async (r, s) => {
    const expires = z.coerce.date().min(new Date()).parse(r.body.expires);
    const updated = await Link.findOneAndUpdate(
      {
        _id: oid.parse(r.params.id),
        workspace: r.w,
        expires: { $gt: new Date() },
        ...(r.admin ? {} : { user: r.user.id }),
      },
      { expires },
    );
    check(updated, 404, "Link unavailable");
    ok(s);
  });
  api.delete("/shared-links/:id", async (r, s) => {
    const result = await Link.deleteOne({
      _id: oid.parse(r.params.id),
      workspace: r.w,
      ...(r.admin ? {} : { user: r.user.id }),
    });
    check(result.deletedCount, 404, "Link unavailable");
    ok(s);
  });
  api.post("/shared-links/:id", async (r, s) => {
    const f = await find(r),
      token = opaque(),
      expires = z.coerce.date().min(new Date()).parse(r.body.expires);
    await Link.create({
      workspace: r.w,
      user: r.user.id,
      file: f.id,
      expires,
      digest: digest(token),
    });
    ok(s, origin + "/api/v1/shared-links/" + token);
  });
  api.post("/file-versions/:id", async (r, s) => {
    const f = await find(r),
      b = await contents(f, oid.parse(r.body.version));
    ok(s, await saveFile(r.w, r.user.id, f.name, f.type, f.parent, b, f));
  });
  api.patch("/files/:id", async (r, s) => {
    const f = await find(r, true),
      d = z
        .object({
          name: title,
          parent: oid.nullable(),
          copy: z.boolean(),
          favourite: z.boolean(),
          deleted: z.boolean(),
          expires: z.coerce.date().min(new Date()).nullable(),
        })
        .partial()
        .strict()
        .parse(r.body);
    if (d.copy)
      return ok(
        s,
        await saveFile(
          r.w,
          r.user.id,
          "Copy " + f.name,
          f.type,
          f.parent,
          await contents(await find(r)),
        ),
      );
    if (d.name) {
      check(ext(d.name) === f.type, 400, "Keep extension");
      f.name = d.name;
    }
    if ("parent" in d) f.parent = await folder(r, d.parent);
    if ("favourite" in d)
      f.favourites[d.favourite ? "addToSet" : "pull"](r.user.id);
    if ("expires" in d) {
      f.expires = d.expires;
      f.reminded = false;
    }
    if ("deleted" in d) {
      f.deleted = d.deleted ? new Date() : null;
      if (!d.deleted) f.expires = null;
      queue(f);
    }
    await f.save();
    if ("deleted" in d) await changed(f);
    await announce(
      r.w,
      r.user.id,
      "file",
      "Updated " + f.name,
      f.deleted ? "/bin" : "/cloud?id=" + f.id,
    );
    ok(s, f);
  });
  api.delete("/files/:id", async (r, s) => {
    const f = await find(r, true);
    check(f.deleted && r.body.confirm === f.name, 400, "Confirm file name");
    const query = { workspace: r.w, file: f.id };
    for (const v of await Version.find(query)) await remove(v.key);
    await Version.deleteMany(query);
    await changed(f);
    await f.deleteOne();
    await announce(r.w, r.user.id, "file", "Removed " + f.name, "/bin");
    ok(s);
  });
}
