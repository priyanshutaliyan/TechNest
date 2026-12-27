import "./config.js";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import pino from "pino";
export const log = pino(),
  app = express(),
  api = express.Router();

if (process.env.RENDER === "true") {
  app.set("trust proxy", 1);
}
export const ok = (res, data = null, status = 200) =>
  res.status(status).json({ success: true, message: "OK", data });
export function check(value, status = 400, message = "Invalid request") {
  if (!value)
    throw Object.assign(new Error(message), { status, publicMessage: message });
}
app.use(
  helmet(),
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  }),
  rateLimit({ limit: 600, windowMs: 60000 }),
  cookieParser(),
  express.json({ limit: "256kb", verify: (req, res, b) => (req.raw = b) }),
);
app.use("/api/v1", api);
api.get("/health", (req, res) => ok(res, { status: "up" }));
app.use("/api", (req, res) =>
  res.status(404).json({ success: false, message: "Route missing" }),
);
app.use((e, req, res, next) => {
  const status =
    e.code === 11000
      ? 409
      : e.name === "ZodError" || e.name === "CastError"
        ? 400
        : e.name === "MulterError"
          ? 413
          : e.status || 500;
  if (status >= 500) log.error({ type: e.name, status });
  res.status(status).json({
    success: false,
    code: "HTTP_" + status,
    message:
      e.issues?.[0]?.message ||
      (status === 409
        ? "Already exists"
        : status >= 500
          ? "Service unavailable"
          : e.publicMessage
            ? e.publicMessage
            : "Invalid input"),
    errors: (e.issues || []).map(({ path, code, message }) => ({
      path,
      code,
      message,
    })),
  });
});
