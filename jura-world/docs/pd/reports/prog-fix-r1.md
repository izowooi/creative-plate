PD P0 3개와 **B-01~B-13, B-15**를 처리했습니다. 텔레메트리·자동 조종과 재현 e2e도 추가했습니다.

- 진화 피해: 꽃수첩 `50→63`, 젤리 `42→76`. 보스·군집 DPS 모두 **+30% 이상** 확인.
- 검증: `npm run build` 통과, `npm run test:e2e` **40/40 통과**.
- 캡처: 두 해상도, 요청한 5개 화면씩 **10장** 저장.
- 미수정: **B-14**는 XP·선택 계약 변경이 필요해 유지. **PD P1-6 밀도**는 텔레메트리를 바탕으로 기획 판단하도록 유지했습니다.

[수정 보고서](/Users/izowooi/git/creative-plate/jura-world/docs/pd/reports/prog-fix-r1.md) · [캡처 폴더](/Users/izowooi/git/creative-plate/jura-world/docs/qa/shots/fix-r1/)

검증 서버는 cwd `creative-plate/jura-world`, `npm run preview -- --port 4173 --strictPort`로 실행 후 종료했습니다. git 작업은 하지 않았습니다.