import { env } from "./config.js";
import { app, log } from "./app.js";
import { connect, close } from "./db.js";
import express from "express";
import http from "node:http";
import { resolve } from "node:path";
export const server = http.createServer(app);
import { mount } from "./mount.js";
const sockets = mount(server);
app.use(express.static("client/dist"));
app.get("/{*path}", (r, s) => s.sendFile(resolve("client/dist/index.html")));
await connect();
server.listen(env.PORT || 5000, () =>
  log.info({
    port: server.address().port,
    email: env.EMAIL_DRIVER || "disabled",
  }),
);
export async function shutdown() {
  await sockets.close();
  await close();
}
async function stop() {
  await shutdown();
  process.exit();
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
