import { env, test } from "../src/config.js";
import mongoose from "mongoose";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
let daemon;
export async function connect() {
  let uri = test ? "" : env.MONGODB_URI;
  if (!uri) {
    const { MongoMemoryServer } = await import("mongodb-memory-server-core");
    const systemBinary = resolve(
      import.meta.dirname,
      "../../.local/mongod.exe",
    );
    const dbPath = resolve(import.meta.dirname, "../../.local/data");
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
export * from "./models/core.js";

export async function deleteWorkspaceRecords(workspace) {
  await Promise.all(
    Object.values(mongoose.models)
      .filter((m) => m.schema.path("workspace"))
      .map((m) => m.deleteMany({ workspace })),
  );
}
