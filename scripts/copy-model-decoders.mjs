import { createRequire } from "node:module";
import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(require.resolve("three")), "..");
const out = path.resolve("public/model-decoders");
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const name of ["draco"]) {
  await cp(path.join(root, "examples/jsm/libs", name), path.join(out, name), {
    recursive: true,
  });
}
await cp(
  path.join(root, "examples/jsm/libs/meshopt_decoder.module.js"),
  path.join(out, "meshopt_decoder.module.js"),
);
await cp(path.join(root, "LICENSE"), path.join(out, "LICENSE-three.txt"));
await cp(
  path.resolve("docs/licenses/Draco-APACHE-2.0.txt"),
  path.join(out, "draco/LICENSE.txt"),
);
await cp(
  path.resolve("docs/licenses/Meshoptimizer-MIT.txt"),
  path.join(out, "LICENSE-meshoptimizer.txt"),
);
await cp(
  path.resolve("docs/licenses/Three-Mesh-BVH-MIT.txt"),
  path.join(out, "LICENSE-three-mesh-bvh.txt"),
);
