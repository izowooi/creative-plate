# 애니팡 서바이버 소프트웨어 팩토리

이 프로젝트의 두 번째 목적은 **자동화된 게임 제작 공정**을 체험하는 것입니다. 예전에는 사람이 직접 실을 짜서 옷을 만들었다면, 이제는 공정마다 기계(역할 에이전트)가 있고 사람은 **시설 관리자**가 됩니다. 사람은 중간중간 결정하고, 필요한 지원만 합니다.

## 시설 구조

```mermaid
flowchart LR
  H([사람<br/>시설 관리자]) <-->|결정·지원| ATT[[Attention.md<br/>제어판]]
  ATT <--> PD{{PD<br/>Claude Opus 5.5}}
  PD --> T[테크니컬<br/>sol + REA]
  PD --> P[기획<br/>sol]
  PD --> D[디자이너<br/>sol + GPT Image 2.5 + Higgsfield]
  PD --> G[프로그래머<br/>sol]
  PD --> Q[QA<br/>sonnet + Playwright]
  PD --> R[리뷰어<br/>gemini]
  T -->|docs/tech| P
  P -->|gdd · data · 에셋 요청서| D
  P -->|gdd · data| G
  D -->|public/assets · manifest| G
  G -->|빌드| Q
  Q -->|버그 리포트| G
  R -.->|독립 검토| P
  PD -->|검수 통과| SHIP[(gh 커밋 → cf 배포<br/>as.zowoo.uk)]
```

## 기계(엔진) 배치

계정 용량에 맞춰 일을 나눕니다. sol 20배, sonnet 5배, gemini 1배 계정입니다.

| 엔진 | 실행 방법 | 맡는 일 | 비중 |
|---|---|---|---|
| **sol** (Codex `gpt-6.1-sol`) | `codex exec` | 주 작업자. 분석, 기획, 아트 파이프라인, 구현, 버그 수정 | 가장 많음 |
| **Opus 5.5** (Claude) | 이 세션 = PD | 총감독. 작업 지시, 검수 판정, 커밋·배포, sol·sonnet이 못 푼 문제 판단 | 적게, 중요한 곳만 |
| **Sonnet 5.5** (Claude) | `claude -p --model sonnet` | QA. 실제 브라우저로 플레이하며 화면을 보고 판단, 코드 리뷰 | 중간 |
| **Gemini 4** (agy) | `agy -p --model gemini-4-argon-*` | 독립 검토. 기획 재미·밸런스, 아트 일관성에 다른 회사 모델의 시각 | 적게 |

## 도구

| 도구 | 쓰는 공정 |
|---|---|
| REA MCP | 테크니컬: 장르 원작 설치본의 정적 분석 |
| OpenAI GPT Image 2.5 API | 디자이너: 캐릭터·적·아이콘·UI·타일 이미지 |
| Higgsfield CLI·MCP | 디자이너: BGM·효과음(Seed Audio, Sonilo Music) |
| Playwright | 프로그래머·QA: 자동 플레이 테스트, 화면 캡처 |
| gh CLI | PD: 커밋·푸시, 저장소 관리(비공개 전환) |
| Cloudflare CLI (`cf`, `wrangler`) | PD: Workers 배포, 커스텀 도메인, Access(접근 정책, 현재 전체 공개) |

## 공정 순서와 검문소

| 단계 | 공정 | 엔진 | 검문소(PD가 통과시키는 조건) |
|---|---|---|---|
| 1 | 장르 분석 / 캐릭터 기준 이미지 / 엔진 골격 (병렬) | sol ×3 | 근거가 붙은 분석 문서, 7종 기준 이미지, 빌드와 e2e 통과 |
| 2 | 기획(GDD, 데이터, 에셋 요청서) → 독립 검토 | sol → gemini | 비전 문서와 일치, 독창성 규칙 준수, JSON 유효 |
| 3 | 에셋 제작 / 기획 구현·통합 (병렬) | sol ×2 | manifest 완성, 빌드와 e2e 통과 |
| 4 | QA 플레이 → 버그 수정 반복 | sonnet → sol | 막히는 버그 0, 15분 클리어 가능, 콘솔 에러 0 |
| 5 | 배포 | PD | Access 정책 의도대로 동작 확인, 실제 도메인에서 플레이 |

## 사람과의 접점

- **`Attention.md`가 유일한 제어판입니다.** 결정·지원·경고가 필요하면 각 공정이 여기에 적고, 30초 안에 자동으로 커밋·푸시됩니다.
- 막히면 공정은 멈추지 않고 합리적인 기본값으로 진행하며, 그 기본값을 Attention.md에 남깁니다.
- 공정 가동 기록은 `docs/pd/factory-log.tsv`, 공정별 결과 보고는 `docs/pd/reports/`, 지시서는 `docs/pd/briefs/`에 있습니다.

## 실행 방법

```bash
tools/run-agent.sh <공정태그> docs/pd/briefs/<브리프>.md [sol|sonnet|gemini|opus] [low|medium|high]
```
