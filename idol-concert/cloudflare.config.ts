import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./worker/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "idol-concert",
    compatibilityDate: "2026-10-09",
    entrypoint,
    domains: ["idol.zowoo.uk"],
    workersDev: true,
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    env: {
      ASSETS: { type: "assets" },
      CLAUDE_API_KEY: bindings.secret(),
      API_LIMITER: bindings.rateLimit({
        namespace: "3303",
        simple: { limit: 40, period: 60 },
      }),
    },
  },
});
