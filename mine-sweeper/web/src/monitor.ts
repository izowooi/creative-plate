// 안정성 집계(Sentry). 처리 안 된 오류와 세션은 SDK 가 알아서 보내고, 웹에는 "크래시"가 따로 없어 깨진 상황을 여기서 정해 보낸다.
import * as Sentry from "@sentry/browser";

declare const __RELEASE__: string;
// DSN 은 보내기 전용 공개 값이다
const DSN = "https://719341b79a0279b28d45513da94e0d61@o4512515485466624.ingest.us.sentry.io/4512515546284032";
const on = import.meta.env.PROD;

if (on)
  Sentry.init({
    dsn: DSN,
    release: __RELEASE__,
    environment: __RELEASE__.startsWith("kmine-app") ? "app" : location.hostname === "kmine.zowoo.uk" ? "production" : "preview",
    // SDK 11 은 따로 끄지 않으면 IP·쿠키·요청 본문까지 모은다. 무작위 ID 말고는 사람을 가리키는 값을 보내지 않는다
    dataCollection: { userInfo: false, cookies: false, httpBodies: [] },
  });

/** 크래시 프리 "유저" 비율을 세는 데 쓰는, 브라우저마다 무작위로 만든 ID */
export function identify(uid: string): void {
  if (on) Sentry.setUser({ id: uid });
}

/** 게임을 못 하게 되는 문제. 크래시 프리율에 잡힌다. */
export function crash(kind: string, detail = ""): void {
  if (on) Sentry.captureException(new Error(detail ? `${kind}: ${detail}` : kind), { tags: { kind } });
}

/** 게임은 이어지지만 알아야 하는 문제 */
export function warn(kind: string, extra: { [key: string]: string | number } = {}): void {
  if (on) Sentry.captureMessage(kind, { level: "warning", tags: { kind }, extra });
}

/** 오류가 났을 때 어느 화면이었는지 알 수 있게 남겨 둔다 */
export function screenTag(name: string): void {
  if (on) Sentry.setTag("screen", name);
}

// 그림이 안 뜨면 실루엣도 판도 비어 보인다. 같은 그림은 한 번만 알린다
const failed = new Set<string>();
addEventListener(
  "error",
  (e) => {
    const el = e.target;
    if (!(el instanceof HTMLImageElement) || failed.has(el.src)) return;
    failed.add(el.src);
    warn("image-load-failed", { src: el.src.replace(location.origin, ""), online: Number(navigator.onLine) });
  },
  true,
);
