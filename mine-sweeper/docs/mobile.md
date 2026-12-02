# 모바일 앱 (iOS · Android)

웹 게임을 Capacitor 9 로 감싼 앱이다. 게임 코드와 그림은 웹과 같은 것을 쓴다. 앱 전용 코드는 없다.

## 한 곳을 고치면 둘 다 바뀐다

| 고치는 곳 | 웹 | 앱 |
|---|---|---|
| `web/src`, `engine` (게임 코드) | `npm run deploy` | `npm run app` 뒤 앱 빌드 |
| `web/public/art`, `web/public/audio` (그림·음악) | `npm run deploy` | `npm run app` 뒤 앱 빌드 |
| `worker` (협동 방 서버) | `npm run deploy` | 앱도 같은 서버(kmine.zowoo.uk)를 쓴다 |

- `npm run app`: 같은 코드를 앱용으로 묶어 `mobile/www` 에 두고 iOS·Android 프로젝트에 넣는다.
- 앱용 묶음에서 빠지는 것: 고르기 화면(`/pick`, `/decide`)과 후보 그림, Cloudflare 방문 집계. `vite.config.ts` 의 `appOnly`.
- 웹과 앱이 다른 곳은 `vite.config.ts` 의 `__SERVER__`(협동 방 서버 주소)와 `__RELEASE__`(판 이름) 둘뿐이다.
- 게임 서비스(Game Center, Play Games)만 네이티브 코드다. `mobile/plugins/games` 에 있고 화면 쪽은 `web/src/games.ts` 가 부른다. 스토어 설정은 `docs/games.md`.
- 지표는 웹과 같은 이벤트가 나가고 맞춤 구분 01 로 `web`/`ios`/`android` 를 가른다. `docs/analytics.md`.
- Android 뒤로 버튼은 `web/src/main.ts` 의 `backbutton` 에서 받는다. 화면의 ← 와 같은 일을 한다.

## 빌드

처음 한 번: `npm --prefix mobile install`

```sh
npm run app                                   # 웹 코드·그림을 앱 프로젝트에 넣기
# Android (JDK 21 필요. Android Studio 에 든 것을 쓴다)
cd mobile/android
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew assembleDebug   # 시험용 APK
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" ./gradlew bundleRelease   # 스토어용 AAB (서명 전)
# iOS
npm --prefix mobile run ios                   # Xcode 로 열기. 스토어용은 Archive
```

## 스토어에 올리기 전에 남은 일

- 앱 ID 는 `uk.zowoo.kmine` 이다. 스토어에 한 번 올리면 못 바꾼다.
- 아이콘과 시작 화면은 Capacitor 기본 그림이다.
- Android 서명 키(keystore), iOS 서명 팀이 아직 없다.
- 글꼴은 Google Fonts 에서 받는다. 인터넷 없이 처음 켜면 기기 기본 글꼴로 보인다.
- 초대 링크(`kmine.zowoo.uk/?room=…`)는 웹으로 열린다. 앱으로 열리게 하려면 링크 연결 설정이 따로 필요하다.
