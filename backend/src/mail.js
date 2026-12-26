import emailjs from "@emailjs/nodejs";
import { randomBytes, createHash } from "node:crypto";
import { env, origin, number, test } from "./config.js";
import { User } from "../database/db.js";
import { log } from "./app.js";
import { setTimeout as sleep } from "node:timers/promises";
export const digest = (s) => createHash("sha256").update(s).digest("hex");
export const opaque = () => randomBytes(32).toString("base64url");
export const mailbox = [];
const delay = number("EMAIL_RESEND_COOLDOWN_SECONDS", 60) * 1000;
const templates = {
  verify: "VERIFY",
  reset: "RESET",
  changed: "PASSWORD_CHANGED",
};
let queue = Promise.resolve(),
  nextSend = 0;
export function enqueue(user, purpose) {
  const stamp = Date.now();
  queue = queue
    .then(async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        if (!test) await sleep(Math.max(0, nextSend - Date.now()));
        if (Date.now() - stamp > 300000) return;
        const account = await User.findById(user);
        if (!account) return;
        const params = { to_email: account.email };
        if (purpose === "changed")
          Object.assign(params, {
            changed_at: new Date(stamp).toISOString(),
            support_email: env.SUPPORT_EMAIL,
          });
        else {
          const verify = purpose === "verify",
            sent = purpose + "Sent",
            token = opaque();
          const ttl = number(
            verify ? "VERIFY_TTL_MINUTES" : "RESET_TTL_MINUTES",
            verify ? 1440 : 15,
          );
          const query = {
            _id: user,
            emailVerifiedAt: verify ? null : { $ne: null },
            version: account.version,
            updatedAt: { $lte: new Date(stamp) },
          };
          if (!attempt)
            query.$or = [
              { [sent]: null },
              { [sent]: { $lte: new Date(Date.now() - delay) } },
            ];
          const result = await User.updateOne(
            query,
            {
              $set: {
                [purpose]: digest(token),
                [purpose + "Until"]: new Date(Date.now() + ttl * 60000),
                [sent]: new Date(),
              },
            },
            { timestamps: false },
          );
          if (!result.modifiedCount) return;
          params.expires_minutes = ttl;
          params[verify ? "verification_url" : "reset_url"] =
            origin +
            (verify ? "/verify-email" : "/reset-password") +
            "#token=" +
            token;
        }
        if (env.EMAIL_DRIVER === "test") {
          mailbox.push({ purpose, ...params });
          return;
        }
        if (env.EMAIL_DRIVER !== "emailjs") {
          log.warn("Email disabled");
          return;
        }
        try {
          nextSend = Date.now() + 1100;
          await emailjs.send(
            env.EMAILJS_SERVICE_ID,
            env["EMAILJS_" + templates[purpose] + "_TEMPLATE_ID"],
            params,
            {
              publicKey: env.EMAILJS_PUBLIC_KEY,
              privateKey: env.EMAILJS_PRIVATE_KEY,
            },
          );
          return;
        } catch (e) {
          log.warn({ purpose, attempt }, "Email delivery failed");
          if (e.status < 500 && e.status !== 429) return;
        }
      }
    })
    .catch(() => log.error("Mail dispatch unavailable"));
}
export const drain = () => queue;
