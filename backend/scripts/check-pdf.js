import assert from "node:assert/strict";
import { extract } from "../src/storage.js";
let pdf = "%PDF-1.4\n";
const text = "BT /F1 12 Tf 72 720 Td (CloudNest document check) Tj ET";
const parts = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  "<< /Length " + text.length + " >>\nstream\n" + text + "\nendstream",
];
let xref = "xref\n0 6\n0000000000 65535 f \n";
parts.forEach((x, i) => {
  xref += String(pdf.length).padStart(10, "0") + " 00000 n \n";
  pdf += i + 1 + " 0 obj\n" + x + "\nendobj\n";
});
pdf +=
  xref +
  "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
  pdf.length +
  "\n%%EOF";
assert.match(
  await extract("pdf", Buffer.from(pdf)),
  /CloudNest document check/,
);
console.log("PDF extraction passed");
