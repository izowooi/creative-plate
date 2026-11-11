import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./worker/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "dungeon-of-island",
    compatibilityDate: "2026-10-09",
    entrypoint,
    domains: ["island.zowoo.uk"],
    workersDev: true,
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    env: {
      ASSETS: { type: "assets" },
      CLAUDE_API_KEY: bindings.secret(),
      API_LIMITER: bindings.rateLimit({
        namespace: "3301",
        simple: { limit: 40, period: 60 },
      }),
    },
  },
});
