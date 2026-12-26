import { env, number } from "./config.js";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { fileTypeFromBuffer } from "file-type";
import { check } from "./app.js";
import multer from "multer";
import { extname } from "node:path";
import mammoth from "mammoth";

const s3 =
  env.STORAGE_DRIVER === "s3"
    ? new S3Client({ region: env.AWS_REGION, maxAttempts: 3 })
    : null;
const local = env.NODE_ENV === "test" ? ".local/test/" + randomUUID() + "/" : ".local/uploads/";
const params = (Key) => ({ Key, Bucket: env.AWS_S3_BUCKET });
export const upload = multer({
  limits: {
    fileSize: number("MAX_UPLOAD_SIZE_MB", 20) * 1048576,
    files: 1,
    fields: 5,
  },
}).single("file");
export const ext = (name) => extname(name).slice(1).toLowerCase();
export const image = (t) => ["png", "jpg", "jpeg", "webp", "gif"].includes(t);
export async function validate({ originalname, mimetype, buffer }) {
  const type = ext(originalname);
  check(
    buffer.length &&
      originalname.length <= 150 &&
      !/[\x00-\x1f/\\]/.test(originalname),
    400,
    "Invalid filename or empty file",
  );
  if (image(type) || ["pdf", "docx"].includes(type)) {
    const found = await fileTypeFromBuffer(buffer).catch(() => null);
    check(
      found &&
        found.ext === (type === "jpeg" ? "jpg" : type) &&
        [found.mime, "application/octet-stream"].includes(mimetype),
      400,
      "Invalid file signature",
    );
  } else {
    check(
      [
        "txt",
        "csv",
        "json",
        "md",
        "markdown",
        "js",
        "java",
        "py",
        "html",
        "css",
      ].includes(type) &&
        /^(text\/|application\/(octet-stream|json|javascript|x-python|vnd.ms-excel)$)/.test(
          mimetype,
        ) &&
        !buffer.includes(0),
      400,
      "Invalid file type",
    );
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch {
      check(false, 400, "Expected UTF-8 text");
    }
  }
  return type;
}
export async function put(buffer, key = randomUUID()) {
  if (s3)
    await s3.send(
      new PutObjectCommand({
        ...params(key),
        Body: buffer,
        ContentType: "application/octet-stream",
        ServerSideEncryption: "AES256",
      }),
    );
  else {
    await mkdir(local, { recursive: true });
    await writeFile(local + key, buffer);
  }
  return key;
}
export const read = async (key) =>
  s3
    ? Buffer.from(
        await (
          await s3.send(new GetObjectCommand(params(key)))
        ).Body.transformToByteArray(),
      )
    : readFile(local + key);
export const remove = (key) =>
  s3
    ? s3.send(new DeleteObjectCommand(params(key)))
    : unlink(local + key).catch((e) => {
        if (e.code !== "ENOENT") throw e;
      });
export async function download(res, key, name, seconds = 60) {
  const header = "attachment; filename*=UTF-8''" + encodeURIComponent(name);
  res.set("Cache-Control", "private,no-store");
  if (s3)
    return res.redirect(
      await getSignedUrl(
        s3,
        new GetObjectCommand({
          ...params(key),
          ResponseContentDisposition: header,
        }),
        { expiresIn: seconds },
      ),
    );
  res
    .set("Content-Disposition", header)
    .type("application/octet-stream")
    .send(await read(key));
}
export async function extract(type, buffer) {
  if (image(type)) return "";
  if (type === "docx") return (await mammoth.extractRawText({ buffer })).value;
  if (type === "pdf") {
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    try {
      return (await parser.getText()).text;
    } finally {
      await parser.destroy();
    }
  }
  return buffer.toString("utf8");
}
