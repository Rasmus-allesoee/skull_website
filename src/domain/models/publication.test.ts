import { describe, expect, it } from "vitest";
import { assertAssetOnly } from "../../../scripts/models/publication";

describe("free static publication boundary", () => {
  const config = {
    name: "skull-collection-models",
    workers_dev: true,
    compatibility_date: "2026-11-13",
    assets: { directory: "./asset-host", not_found_handling: "none" },
  };
  it("accepts static assets without a script", () => {
    expect(() => assertAssetOnly(config)).not.toThrow();
  });
  it.each([
    "main",
    "run_worker_first",
    "r2_buckets",
    "kv_namespaces",
    "durable_objects",
  ])("rejects added runtime/binding %s", (key) => {
    expect(() => assertAssetOnly({ ...config, [key]: "unreviewed" })).toThrow();
  });
  it("rejects asset-directory changes and worker-first asset routing", () => {
    expect(() =>
      assertAssetOnly({
        ...config,
        assets: { directory: "../../agent_context" },
      }),
    ).toThrow();
    expect(() =>
      assertAssetOnly({
        ...config,
        assets: { ...config.assets, run_worker_first: true },
      }),
    ).toThrow();
  });
});
