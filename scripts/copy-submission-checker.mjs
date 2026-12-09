import { cp, mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";

// The submission form's checking model (ADR 0019), under a versioned name so
// browsers may cache it for good. The bundler emits onnxruntime-web's
// WebAssembly file itself. Rebuilt on every dev and build.
const checker = JSON.parse(
  await readFile(path.resolve("content/submissions/rules-config.json"), "utf8"),
).photos.checker;
const out = path.resolve("public/submission-checker");
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(
  path.resolve("content/submissions/checker", checker.file),
  path.join(
    out,
    `${checker.file.replace(/\.onnx$/, "")}-${checker.version}.onnx`,
  ),
);
for (const licence of [
  "ONNX-Runtime-MIT.txt",
  "U-2-Net-APACHE-2.0.txt",
  "Rembg-MIT.txt",
]) {
  await cp(path.resolve("licenses", licence), path.join(out, licence));
}
