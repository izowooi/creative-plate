이동 애니메이션 구현을 완료했습니다.

- 변경: `src/systems/{Assets,Atlas,Entities,MoveAnimations}.ts`, `src/scenes/{Boot,Game}.ts`, `tests/move-anim.spec.ts`, [QA 보고서](docs/qa/move-anim.md).
- 검증: 빌드 성공, **e2e 154/154 통과**(신규 23건). 적 240마리 평균 **58.1 FPS**.
- 캡처: [데스크톱](docs/qa/shots/move-anim/moving-1280x720.png), [휴대폰 세로](docs/qa/shots/move-anim/moving-390x844.png), [휴대폰 가로](docs/qa/shots/move-anim/moving-844x390.png). 기존 캡처는 보존했습니다.

미완료 항목은 없습니다. 지시대로 git 작업은 수행하지 않았습니다.

검증 서버는 `creative-plate/jura-world`에서 `npm run preview -- --port 4173 --strictPort`로 실행한 `http://127.0.0.1:4173`이며, 검증 후 종료했습니다.