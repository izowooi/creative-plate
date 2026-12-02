import { rmSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

/** 앱에는 고르기 화면(/pick, /decide)과 그 후보 그림, 웹 방문 집계를 넣지 않는다 */
const appOnly = (): Plugin => ({
  name: "kmine-app-only",
  transformIndexHtml: (html) => html.replace(/\s*<!-- Cloudflare Web Analytics[\s\S]*?<\/script>/, ""),
  closeBundle() {
    for (const path of ["art/pick", "pick.html", "decide.html", "pick-data.json"]) rmSync(`mobile/www/${path}`, { recursive: true, force: true });
  },
});

// `vite build --mode app` 은 같은 코드를 앱(mobile/)용으로 묶는다
export default defineConfig(({ mode }) => {
  const app = mode === "app";
  // 배포마다 달라지는 판 이름. Sentry 와 GameAnalytics 에서 배포별로 나눠 보는 데 쓴다
  const release = `${app ? "kmine-app" : "kmine"}@${new Date().toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-")}`;
  return {
    root: "web",
    // .env.local 은 프로젝트 루트에 있다. VITE_ 로 시작하는 값만 화면 코드에 들어간다
    envDir: "..",
    define: {
      __RELEASE__: JSON.stringify(release),
      // 앱은 자기 안의 파일로 뜨므로 협동 방 서버 주소를 따로 알아야 한다. 웹은 같은 주소라 비워 둔다
      __SERVER__: JSON.stringify(app ? "https://kmine.zowoo.uk" : ""),
    },
    plugins: app ? [appOnly()] : [],
    // 지도 파일은 Sentry 에만 올리고 배포 전에 지운다(package.json 의 sourcemaps)
    build: { outDir: app ? "../mobile/www" : "dist", emptyOutDir: true, sourcemap: app ? false : "hidden" },
    server: { proxy: { "/api": { target: "http://127.0.0.1:8787", ws: true } } },
    test: { root: ".", include: ["engine/**/*.test.ts"] },
  } as never;
});
