import { env, requireKeys } from "../src/config.js";
import assert from "node:assert/strict";
import { GoogleGenAI } from "@google/genai";
import { HeadBucketCommand, S3Client } from "@aws-sdk/client-s3";
import mongoose from "mongoose";
if (env.LIVE_CHECK !== "yes")
  throw Error("Set LIVE_CHECK=yes explicitly for external requests");
requireKeys("AWS_REGION", "AWS_S3_BUCKET", "MONGODB_URI", "GEMINI_API_KEY");
await new S3Client({ region: env.AWS_REGION }).send(
  new HeadBucketCommand({ Bucket: env.AWS_S3_BUCKET }),
);
const db = await mongoose
  .createConnection(env.MONGODB_URI, { autoIndex: false, autoCreate: false })
  .asPromise();
try {
  assert.equal((await db.db.command({ ping: 1 })).ok, 1);
} finally {
  await db.close();
}
const client = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
assert.ok(
  (
    await client.models.embedContent({
      model: env.EMBEDDING_MODEL || "gemini-embedding-001",
      contents: "Connectivity check",
    })
  ).embeddings.length,
);
console.log("Bucket, MongoDB and embedding requests succeeded");
