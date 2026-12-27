import { z } from "zod";
export const bytes = (s) =>
  typeof window === "undefined"
    ? Buffer.byteLength(s)
    : new TextEncoder().encode(s).length;
export const rules = [
  ["At least 12 characters", (s) => Array.from(s).length >= 12],
  ["Add an uppercase letter", (s) => /\p{Lu}/u.test(s)],
  ["Add a lowercase letter", (s) => /\p{Ll}/u.test(s)],
  ["Add a digit", (s) => /\p{Nd}/u.test(s)],
  ["Add a special character such as @ or !", (s) => /[\p{P}\p{S}]/u.test(s)],
  ["Maximum 72 UTF-8 bytes", (s) => bytes(s) <= 72],
];
export const email = z.string().trim().toLowerCase().max(254).email();
export const name = z
  .string()
  .trim()
  .regex(/\p{L}/u, "Include at least one letter")
  .refine(
    (s) => Array.from(s).length <= 80 && !/\p{Cc}/u.test(s),
    "Use up to 80 characters without control characters",
  );
const old = z
  .string()
  .min(1, "Enter your password")
  .refine(rules.at(-1)[1], rules.at(-1)[0]);
const fresh = rules.reduce(
  (field, [msg, test]) => field.refine(test, msg),
  z.string(),
);
const pair = (extra) =>
  z
    .object({ ...extra, password: fresh, confirmPassword: z.string() })
    .refine((d) => d.password === d.confirmPassword, {
      path: ["confirmPassword"],
      message: "Passwords must match",
    });
const token = z
  .string()
  .regex(/^[\w-]{43}$/, "This link is invalid or has expired");
export const forms = {
  register: pair({ name, email }),
  login: z.object({ email, password: old }),
  "reset-password": pair({ token }),
  "change-password": pair({ currentPassword: old }),
  "forgot-password": z.object({ email }),
  "verify-reset-otp": z.object({
    email,
    otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit OTP"),
  }),
};
