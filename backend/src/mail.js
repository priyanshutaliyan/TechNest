import emailjs from "@emailjs/nodejs";
import { randomBytes, createHash, createHmac, randomInt } from "node:crypto";
import { env, origin, number, test, secret } from "./config.js";
import { User } from "../database/db.js";
import { log } from "./app.js";
import { setTimeout as sleep } from "node:timers/promises";
export const digest = (s) => createHash("sha256").update(s).digest("hex");
export const opaque = () => randomBytes(32).toString("base64url");
export const mailbox = [];
export const otpHash = (email, code) =>
  createHmac("sha256", secret)
    .update(JSON.stringify(["reset", email, code]))
    .digest("hex");
const delay = number("EMAIL_RESEND_COOLDOWN_SECONDS", 60) * 1000;
const templates = {
  reset: "RESET",
  changed: "PASSWORD_CHANGED",
};
export function mailTemplate(purpose) {
  const id = env["EMAILJS_" + templates[purpose] + "_TEMPLATE_ID"];
  if (
    !id ||
    [
      env.EMAILJS_PRIVATE_KEY,
      env.EMAILJS_PUBLIC_KEY,
      env.EMAILJS_SERVICE_ID,
    ].includes(id)
  )
    return null;
  return id;
}
let queue = Promise.resolve(),
  nextSend = 0;
export function enqueue(user, purpose) {
  const stamp = Date.now();
  queue = queue
    .then(async () => {
      const template = mailTemplate(purpose);
      if (env.EMAIL_DRIVER === "emailjs" && !template) {
        log.warn({ purpose }, "Configure the EmailJS template ID");
        return;
      }
      const code =
        purpose === "reset"
          ? String(randomInt(1000000)).padStart(6, "0")
          : null;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (!test) await sleep(Math.max(0, nextSend - Date.now()));
        if (Date.now() - stamp > 300000) return;
        const account = await User.findById(user);
        if (!account) return;
        const params = {
          to_email: account.email,
          email: account.email,
          to_name: account.name,
        };
        if (purpose === "changed")
          Object.assign(params, {
            changed_at: new Date(stamp).toISOString(),
            support_email: env.SUPPORT_EMAIL,
          });
        else {
          const sent = "resetSent";
          const ttl = number("RESET_TTL_MINUTES", 15);
          const query = {
            _id: user,
            version: account.version,
            updatedAt: { $lte: new Date(stamp) },
          };
          if (attempt) {
            if (
              !(await User.exists({
                ...query,
                resetOtp: otpHash(account.email, code),
                resetAttempts: { $lt: 5 },
              }))
            )
              return;
          } else {
            query.$or = [
              { [sent]: null },
              { [sent]: { $lte: new Date(Date.now() - delay) } },
            ];
            const result = await User.updateOne(
              query,
              {
                $set: {
                  resetOtp: otpHash(account.email, code),
                  resetAttempts: 0,
                  [purpose + "Until"]: new Date(Date.now() + ttl * 60000),
                  [sent]: new Date(),
                },
                $unset: { reset: 1 },
              },
              { timestamps: false },
            );
            if (!result.modifiedCount) return;
          }
          params.expires_minutes = ttl;
          params.time = new Date(Date.now() + ttl * 60000).toUTCString();
          params.otp = params.code = params.passcode = code;
          params.reset_url = origin + "/forgot-password#otp=" + code;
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
          await emailjs.send(env.EMAILJS_SERVICE_ID, template, params, {
            publicKey: env.EMAILJS_PUBLIC_KEY,
            privateKey: env.EMAILJS_PRIVATE_KEY,
          });
          log.info({ purpose }, "EmailJS accepted delivery request");
          return;
        } catch (e) {
          const reason = /non.browser|server.side|browser.only/i.test(e.text)
            ? "Check EmailJS Account Security API access"
            : /private key|access token/i.test(e.text)
              ? "Check EmailJS private key"
              : /recipient/i.test(e.text)
                ? "Check template To Email field"
                : /template|service id|public key/i.test(e.text)
                  ? "Check template, service and public key"
                  : "Check EmailJS history";
          log.warn(
            { purpose, attempt, status: e.status, reason },
            "Email delivery failed",
          );
          if (attempt === 2 || (e.status < 500 && e.status !== 429)) {
            if (code)
              await User.updateOne(
                { _id: user, resetOtp: otpHash(account.email, code) },
                { $unset: { resetOtp: 1, resetSent: 1, resetUntil: 1 } },
                { timestamps: false },
              );
            return;
          }
        }
      }
    })
    .catch(() => log.error("Mail dispatch unavailable"));
}
export const drain = () => queue;
