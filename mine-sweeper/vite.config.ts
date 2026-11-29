import { defineConfig } from "vite";

// 배포마다 달라지는 판 이름. Sentry 와 GameAnalytics 에서 배포별로 나눠 보는 데 쓴다
const release = `kmine@${new Date().toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-")}`;

export default defineConfig({
  root: "web",
  // .env.local 은 프로젝트 루트에 있다. VITE_ 로 시작하는 값만 화면 코드에 들어간다
  envDir: "..",
  define: { __RELEASE__: JSON.stringify(release) },
  // 지도 파일은 Sentry 에만 올리고 배포 전에 지운다(package.json 의 sourcemaps)
  build: { outDir: "dist", emptyOutDir: true, sourcemap: "hidden" },
  server: { proxy: { "/api": { target: "http://127.0.0.1:8787", ws: true } } },
  test: { root: ".", include: ["engine/**/*.test.ts"] },
} as never);
