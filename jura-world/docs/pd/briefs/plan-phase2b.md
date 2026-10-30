# 기획자 에이전트 브리프 — 2b단계: 밸런스 보정 (검토 반영)

너는 기획자 에이전트다. `AGENTS.md`, `docs/design/vision.md`를 다시 읽어라.

## 입력
1. **Gemini 독립 검토:** `docs/design/review-gemini.md` — 특히 "우선 수정 제안 Top 10". 다른 회사 모델이 네 기획을 검토한 결과다. 동의하는 항목은 반영하고, 동의하지 않는 항목은 이유를 적는다(맹목적으로 다 받지 말 것).
2. **정밀 밸런스 데이터:** `docs/tech/vs-balance-data.md`(특히 마지막 "15분 판 적용 제안" 절), `docs/tech/vs-numbers.md`. 원작의 곡선·공식(웨이브 밀도, 상점 가격 증가식, 행운과 4번째 선택지 확률, 상자 보상 개수 확률, 무기 레벨당 DPS 성장 배율, 레벨 진행 속도)을 참고해 우리 15분 판에 맞게 다시 맞춘다. 원작 수치를 그대로 복사하지 않는다.

## 할 일
- `src/data/*.json` 값 보정. 새 필드가 꼭 필요하면 선택 필드로 추가하고 `docs/design/schema-change-requests.md` 맨 아래 "2b 추가 요청" 절에 적는다(프로그래머가 지금 구현 중이니 기존 필드 이름·구조는 바꾸지 마라).
- 검증 가능한 목표 수치표를 `docs/design/balance-notes.md`에 추가: 분별 목표 레벨(느긋하게/보통), 첫 상자·첫 진화 예상 시점, 판당 금화(첫 판·숙련), 상점 전체 구매 총액과 판 수, 보스 처치 예상 시간(대표 빌드 3개).
- QA가 실측과 비교할 **텔레메트리 요구사항**을 `docs/design/telemetry.md`로 작성: 분당 스폰·처치·생성 XP·흡수 XP·레벨·금화(출처별)·무기별 피해량·피격 횟수. 프로그래머가 `window.__ANI_DEBUG__`로 노출한다.
- `docs/design/review-response.md`: Gemini Top 10 각각에 대한 반영/보류와 이유.
- JSON 파싱 검증과 `npm run build` 통과 확인.

## 규칙
- git 금지. `docs/design/`, `src/data/*.json`만 수정. 개인 정보 금지.
- 마지막 메시지에 반영 요약(무엇을 왜 바꿨는지 10줄)과 목표 수치표 요약.
