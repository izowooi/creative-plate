import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./worker/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "dungeon-of-island",
    compatibilityDate: "2026-10-09",
    entrypoint,
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    env: {
      ASSETS: { type: "assets" },
      CLAUDE_API_KEY: bindings.secret(),
      API_LIMITER: bindings.rateLimit({
        namespace: "3301",
        simple: { limit: 60, period: 60 },
      }),
    },
  },
});
