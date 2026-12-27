import assert from "node:assert/strict";
import request from "supertest";
import { app } from "../src/app.js";
import { origin } from "../src/config.js";
import { connect, close, User } from "../database/db.js";
import { drain, mailbox } from "../src/mail.js";
import http from "node:http";
import { once } from "node:events";
assert.equal(process.env.NODE_ENV, "test");
assert.equal(process.env.EMAIL_DRIVER, "test");
assert.equal(process.env.STORAGE_DRIVER, "local");
process.chdir("..");
const server = http.createServer(app);
import { mount } from "../src/mount.js";
mount(server);
await connect();
server.listen(0, "127.0.0.1");
await once(server, "listening");
const agent = request.agent(server);
const call = (path, body, client = agent) =>
  client
    .post("/api/v1/" + path)
    .set("x-cloudnest", "1")
    .send(body);
const auth = (p, b, c) => call("auth/" + p, b, c);
const password = "Example@1234";
const first = {
  name: "दीप",
  email: "developer@example.org",
  password,
  confirmPassword: password,
};
async function register(data, client) {
  const count = mailbox.length;
  const response = await auth("register", data, client).expect(200);
  await drain();
  assert.equal(mailbox.length, count);
  await client.get("/api/v1/users").expect(200);
  return response;
}
try {
  await agent.get("/api/v1/users").expect(401);
  await auth("login", first).set("Origin", "https://unrelated.vercel.app").expect(403);
  await agent.post("/api/v1/auth/login").set("Origin", origin).send(first).expect(403);
  await auth("login", first).set("Origin", origin).expect("Access-Control-Allow-Origin", origin).expect(401);
  await auth("register", { ...first, password: "bad" }).expect(400);
  await register(first, agent);
  await Promise.all(
    [first, { ...first, email: first.email.toUpperCase() }].map((d) =>
      auth("register", d).expect(409),
    ),
  );
  assert.equal(await User.countDocuments(), 1);
  const recover = await auth("forgot-password", first).expect(202);
  assert.deepEqual(
    recover.body,
    (
      await auth("forgot-password", { email: "unknown@example.org" }).expect(
        202,
      )
    ).body,
  );
  await new Promise((r) => setTimeout(r, 100));
  await drain();
  const otp = mailbox.at(-1).otp;
  assert.match(otp, /^\d{6}$/);
  const verify = (email, otp) => auth("verify-reset-otp", { email, otp });
  await verify(first.email, otp === "111111" ? "222222" : "111111").expect(400);
  const { token } = (await verify(first.email, otp).expect(200)).body.data;
  await verify(first.email, otp).expect(400);
  const next = {
    ...first,
    password: "NewExample@1234",
    confirmPassword: "NewExample@1234",
  };
  assert.deepEqual(
    (
      await Promise.all(
        [1, 2].map(() => auth("reset-password", { ...next, token })),
      )
    )
      .map((r) => r.status)
      .sort(),
    [200, 400],
  );
  await agent.get("/api/v1/users").expect(401);
  await auth("login", first).expect(401);
  const login = await auth("login", next).expect(200);
  const w = (await call("workspaces", { name: "Team" }).expect(201)).body.data
    ._id;
  const other = request.agent(server);
  const login2 = await register(
    { ...first, email: "other@example.org" },
    other,
  );
  const post = (path, body, client) =>
    call(path, body, client).set("x-workspace", w);
  await post("invitations", { role: "Member" }, other).expect(403);
  const link = (await post("invitations", { role: "Member" }).expect(200)).body
    .data;
  await call("invitations/join", { token: link.split("=")[1] }, other).expect(
    200,
  );
  await post("invitations", { role: "Member" }, other).expect(403);
  const get = (path, client = agent) =>
    client.get("/api/v1/" + path).set("x-workspace", w);
  assert.equal((await get("workspaces")).body.data.members.length, 2);
  const sendFile = (name, text) =>
    agent
      .post("/api/v1/files")
      .set("x-cloudnest", "1")
      .set("x-workspace", w)
      .attach("file", Buffer.from(text), name);
  await sendFile("bad.exe", "bad").expect(400);
  const doc = (
    await sendFile(
      "Guide.md",
      "Node.js 22 is required.\nThe service port is 8012.",
    ).expect(201)
  ).body.data;
  assert.equal(doc.status, "Pending");
  const { indexOne } = await import("../src/ai.js");
  const { worker } = await import("../src/jobs.js");
  const { File, Version, reconcileOne, saveFile } = await import("../src/files.js");
  const { put, read, remove } = await import("../src/storage.js");
  const { cleanupOne } = await import("../src/workspace.js");
  const requestId = crypto.randomUUID();
  const uploadAgain = () => agent.post("/api/v1/files").set("x-cloudnest", "1")
    .set("x-workspace", w).field("requestId", requestId)
    .attach("file", Buffer.from("Retry text"), "Retry.txt").expect(201);
  const retryFile = (await uploadAgain()).body.data;
  assert.equal((await uploadAgain()).body.data.current, retryFile.current);
  assert.equal(await Version.countDocuments({ requestId }), 1);
  let orphan;
  await assert.rejects(saveFile(w, doc.user, "bad.txt", "txt", null,
    Buffer.from("bad"), null, undefined, async (buffer, key) => {
      orphan = await put(buffer, key);
      throw Error("write interrupted");
    }), /write interrupted/);
  await assert.rejects(read(orphan), { code: "ENOENT" });
  const stranded = await put(Buffer.from("aborted"));
  await Version.create({ workspace: w, file: doc._id, key: stranded, pendingUntil: new Date(0) });
  await reconcileOne();
  await assert.rejects(read(stranded), { code: "ENOENT" });
  assert.ok(await read((await Version.findById(doc.current)).key));
  assert.match(
    (await get("files/" + doc._id + "?preview=1")).body.data,
    /8012/,
  );
  await get("files/" + doc._id).expect(200);
  await post("shared-links/" + doc._id, {
    expires: new Date(Date.now() + 60000),
  }).expect(200);
  const { io } = await import("socket.io-client");
  const socket = (login) =>
    io("http://127.0.0.1:" + server.address().port, {
      extraHeaders: { cookie: login.headers["set-cookie"][0].split(";")[0] },
      reconnection: false,
    });
  const a = socket(login),
    b = socket(login2);
  await Promise.all([once(a, "connect"), once(b, "connect")]);
  const emit = (s, event, d) => s.timeout(3000).emitWithAck(event, d);
  await Promise.all([a, b].map((s) => emit(s, "workspace:join", { w })));
  const indexed = once(b, "file:indexed");
  const stopIndex = worker(indexOne);
  await stopIndex();
  assert.equal((await indexed)[0].status, "Indexed");
  await indexOne();
  assert.equal((await File.findById(doc._id)).status, "Indexed");
  const delivered = once(b, "message:created");
  const payload = {
    clientId: crypto.randomUUID(),
    channel: "general",
    text: "Please complete the review",
  };
  const sent = await emit(a, "message:send", payload);
  assert.ok(sent.id);
  await delivered;
  assert.equal((await emit(a, "message:send", payload)).id, sent.id);
  assert.equal(
    (await get("messages?channel=general", other)).body.data.length,
    1,
  );
  a.disconnect();
  b.disconnect();
  const team = (await get("workspaces")).body.data.members;
  const owner = team.find((member) => member.role === "Owner");
  const teammate = team.find((member) => member.role === "Member");
  const [sender, recipient] = await Promise.all([
    post("channels", { peer: teammate.id }).expect(200),
    post("channels", { peer: owner.id }, other).expect(200),
  ]);
  assert.equal(sender.body.data._id, recipient.body.data._id);
  const ask = (question) => post("ai", { question, files: [doc._id] });
  const answer = (await ask("What is the service port?").expect(200)).body.data;
  assert.equal(answer.sources[0].file, doc._id);
  assert.match(answer.text, /8012/);
  assert.equal((await ask("zebra")).body.data.sources.length, 0);
  const task = (
    await post("tasks", { title: "Review", message: sent.id }).expect(201)
  ).body.data;
  await agent
    .patch("/api/v1/tasks/" + task._id)
    .set("x-cloudnest", "1")
    .set("x-workspace", w)
    .send({ status: "Completed" })
    .expect(200);
  assert.equal(
    (await get("workspaces", other)).body.data.tasks[0].status,
    "Completed",
  );
  await sendFile("Setup.md", "Node.js 18 is required.").expect(201);
  await indexOne();
  assert.equal((await post("conflicts", {}).expect(200)).body.data, 1);
  assert.equal((await get("workspaces")).body.data.conflicts.length, 1);
  const { health } = await import("../src/devops.js");
  const empty = {
    tasks: [],
    conflicts: [],
    usage: 0,
    optimizer: { reclaim: 0 },
    builds: [],
  };
  assert.equal(health(empty).score, null);
  assert.equal(
    health({ ...empty, builds: [{ status: "success" }, { status: "failure" }] })
      .score,
    50,
  );
  await post("github", { repo: "example/project" }, other).expect(403);
  const change = (path, data, method = "patch") =>
    agent[method]("/api/v1/" + path)
      .set("x-cloudnest", "1")
      .set("x-workspace", w)
      .send(data);
  const v2 = await agent
    .post("/api/v1/files")
    .set("x-cloudnest", "1")
    .set("x-workspace", w)
    .field("fileId", doc._id)
    .attach(
      "file",
      Buffer.from("Node.js 22 is required.\nPort 8013."),
      "Guide.md",
    )
    .expect(201);
  const diff = await post("file-versions/" + doc._id + "/compare", {
    a: doc.current,
    b: v2.body.data.current,
  }).expect(200);
  assert.ok(
    diff.body.data.diff.some((x) => x.added && x.value.includes("8013")),
  );
  let resume;
  const slow = new Promise((resolve) => { resume = resolve; });
  let started;
  const ready = new Promise((resolve) => { started = resolve; });
  const oldJob = indexOne(async () => { started(); return slow; });
  await ready;
  await post("file-versions/" + doc._id, { version: doc.current }).expect(200);
  resume("obsolete");
  await oldJob;
  assert.equal((await File.findById(doc._id)).status, "Pending");
  await indexOne();
  assert.match((await ask("port")).body.data.text, /8012/);
  const { sweep } = await import("../src/knowledge.js");
  await File.updateOne({ _id: doc._id }, { expires: new Date(Date.now() - 1) });
  await get("files/" + doc._id).expect(404);
  await sweep();
  assert.equal((await get("workspaces")).body.data.bin.length, 1);
  assert.deepEqual((await ask("service port")).body.data.sources, []);
  await change("files/" + doc._id, { deleted: false }).expect(200);
  await indexOne();
  assert.equal((await File.findById(doc._id)).status, "Indexed");
  const one = socket(login),
    two = socket(login2);
  await Promise.all([once(one, "connect"), once(two, "connect")]);
  await Promise.all([one, two].map((s) => emit(s, "workspace:join", { w })));
  const sync = once(two, "task:updated");
  await change("tasks/" + task._id, {}, "delete").expect(200);
  await sync;
  const disconnected = once(one, "disconnect");
  await auth("change-password", {
    currentPassword: next.password,
    password,
    confirmPassword: password,
  }).expect(200);
  await disconnected;
  two.disconnect();
  await get("workspaces").expect(401);
  const isolated = (await call("workspaces", { name: "Isolated" }, other)).body
    .data._id;
  const { Space } = await import("../database/db.js");
  const target = (await call("workspaces", { name: "Disposable" }, other)).body.data._id;
  for (const name of ["first.txt", "second.txt"])
    await other.post("/api/v1/files").set("x-workspace", target)
      .set("x-cloudnest", "1").attach("file", Buffer.from(name), name).expect(201);
  const versions = await Version.find({ workspace: target });
  assert.equal(versions.length, 2);
  const destroy = (name) => other.delete("/api/v1/workspaces")
    .set("x-workspace", target).set("x-cloudnest", "1").send({ name });
  await destroy("Wrong").expect(403);
  await destroy("Disposable").expect(202);
  await other.get("/api/v1/workspaces").set("x-workspace", target).expect(403);
  let calls = 0;
  const stopFirst = worker(() => cleanupOne(async (object) => {
    if (++calls === 2) throw Error("interrupted");
    await remove(object);
  }));
  await stopFirst();
  assert.equal(calls, 2);
  assert.equal((await Space.findById(target)).cleanup.state, "failed");
  assert.equal(await Version.countDocuments({ workspace: target }), 2);
  await Space.updateOne({ _id: target }, { "cleanup.next": new Date(0) });
  const stopSecond = worker(cleanupOne);
  await stopSecond();
  assert.equal(await Space.exists({ _id: target }), null);
  assert.equal(await Version.countDocuments({ workspace: target }), 0);
  for (const version of versions) await assert.rejects(read(version.key), { code: "ENOENT" });
  assert.ok(await Space.exists({ _id: isolated }));
  assert.ok(await File.exists({ _id: doc._id, workspace: w }));
  await other
    .get("/api/v1/files/" + doc._id)
    .set("x-workspace", isolated)
    .expect(404);
  await other
    .post("/api/v1/ai")
    .set("x-workspace", isolated)
    .set("x-cloudnest", "1")
    .send({ question: "service port", files: [doc._id] })
    .expect(200)
    .expect((res) => assert.deepEqual(res.body.data.sources, []));
  await auth("forgot-password", { email: "other@example.org" }).expect(202);
  await new Promise((r) => setTimeout(r, 100));
  await drain();
  const key = mailbox.at(-1).otp;
  await User.updateOne(
    { email: "other@example.org" },
    { resetUntil: new Date(0) },
  );
  await verify("other@example.org", key).expect(400);
  const u = await User.findOne({ email: "other@example.org" });
  await User.updateOne({ _id: u.id }, { resetSent: new Date(0) });
  await auth("forgot-password", { email: u.email }).expect(202);
  await new Promise((r) => setTimeout(r, 100));
  await drain();
  const latest = mailbox.at(-1).otp;
  for (let i = 0; i < 5; i++)
    await verify(u.email, latest === "000000" ? "111111" : "000000").expect(400);
  await verify(u.email, latest).expect(400);
  const emailjs = (await import("@emailjs/nodejs")).default;
  const { enqueue } = await import("../src/mail.js");
  const sentMail = [];
  Object.assign(process.env, {
    EMAIL_DRIVER: "emailjs",
    EMAILJS_PASSWORD_CHANGED_TEMPLATE_ID: "notify",
    EMAILJS_RESET_TEMPLATE_ID: "recovery",
  });
  emailjs.send = async (service, template, params) => {
    sentMail.push({ template, params });
    if (sentMail.length === 1) throw { status: 429 };
  };
  enqueue(u.id, "changed");
  await drain();
  assert.deepEqual(
    sentMail.map((m) => m.template),
    ["notify", "notify"],
  );
  assert.equal(sentMail[0].params.to_email, u.email);
  assert.ok(!JSON.stringify(sentMail).includes(password));
  await User.updateOne({ _id: u.id }, { resetSent: new Date(0) });
  enqueue(u.id, "reset");
  await drain();
  assert.equal(sentMail.at(-1).template, "recovery");
  assert.match(sentMail.at(-1).params.otp, /^\d{6}$/);
  console.log("MongoDB integration assertions passed");
} finally {
  await drain();
  server.close();
  await close();
}
