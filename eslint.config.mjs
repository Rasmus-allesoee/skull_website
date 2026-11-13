import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  {
    linterOptions: {
      reportUnusedDisableDirectives: "error",
    },
  },
  globalIgnores([
    ".generated/**",
    ".staging/**",
    ".next/**",
    "coverage/**",
    "next-env.d.ts",
    "out/**",
    "public/maplibre/**",
    "public/model-decoders/**",
    "playwright-report/**",
    "test-results/**",
  ]),
]);
