import { resolve } from "node:path";
import dotenv from "dotenv";
import { randomBytes } from "node:crypto";
import { z } from "zod";
dotenv.config({ path: resolve(import.meta.dirname, "../.env"), quiet: true });
export const env = process.env,
  prod = env.NODE_ENV === "production",
  test = env.NODE_ENV === "test";
const clientUrl = new URL(z.url().parse(env.CLIENT_URL || "http://localhost:5173"));
if (clientUrl.href !== clientUrl.origin + "/" || !["http:", "https:"].includes(clientUrl.protocol))
  throw Error("Use a bare CLIENT_URL origin");
export const origin = clientUrl.origin;
const allowed = new Set([origin]);
if (!prod && ["localhost", "127.0.0.1"].includes(clientUrl.hostname)) {
  for (const host of ["localhost", "127.0.0.1"])
    for (const port of [5173, 5188]) allowed.add("http://" + host + ":" + port);
}
export const trustedOrigin = (value) => !value || allowed.has(value);
export const corsOrigin = (value, callback) => callback(null, trustedOrigin(value));
export const secret = env.JWT_ACCESS_SECRET || randomBytes(48).toString("hex");
export function requireKeys(...keys) {
  for (const key of keys) if (!env[key]) throw Error("Configure " + key);
}
if (prod) {
  requireKeys("JWT_ACCESS_SECRET", "MONGODB_URI", "CLIENT_URL", "EMAIL_DRIVER");
  if (
    secret.length < 32 ||
    !origin.startsWith("https://") ||
    env.EMAIL_DRIVER !== "emailjs"
  )
    throw Error("Unsafe production configuration");
}
if (env.EMAIL_DRIVER === "emailjs")
  requireKeys(
    ...[
      "SERVICE_ID",
      "PUBLIC_KEY",
      "PRIVATE_KEY",
      "RESET_TEMPLATE_ID",
      ...(prod ? ["PASSWORD_CHANGED_TEMPLATE_ID"] : []),
    ].map((k) => "EMAILJS_" + k),
    "SUPPORT_EMAIL",
  );
if (env.STORAGE_DRIVER === "s3") requireKeys("AWS_REGION", "AWS_S3_BUCKET");
if (!["local", "s3"].includes(env.STORAGE_DRIVER || "local"))
  throw Error("Unknown storage driver");
export const number = (k, f) =>
  z.coerce
    .number()
    .int()
    .positive()
    .parse(env[k] || f);
