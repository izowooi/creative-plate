완료했습니다. 신규 생성은 **아리 3장 / 한도 20장**입니다.

- [생성 도구](/Users/izowooi/git/creative-plate/jura-world/tools/gen_image.py) · [공통 스타일](/Users/izowooi/git/creative-plate/jura-world/tools/style.py) · [후처리 도구](/Users/izowooi/git/creative-plate/jura-world/tools/postprocess.py)
- 7종의 `base_full.png`, 최대512px `base.png`, 게임용 `sprite.png` 저장 완료
- [스타일 가이드](/Users/izowooi/git/creative-plate/jura-world/docs/art/style-guide.md) · [에셋 목록·선택 근거](/Users/izowooi/git/creative-plate/jura-world/docs/art/asset-registry.md) · [전체 비교 이미지](/Users/izowooi/git/creative-plate/jura-world/docs/art/character-lineup.png)

| 캐릭터 | 선택 | 이유 |
|---|---|---|
| 애니 | sunburst | 원본과 가까운 양눈·미소 |
| 몽이 | flare | 정면·내린 팔이 안정적 |
| 블루 | flare | 양눈과 중립 자세 |
| 믹키 | flare | 대칭적인 얼굴·자세 |
| 아리 | 신규 sunburst 03 | 다리·두건 없음, 균형 잡힌 날개·w 볼터치 |
| 루시 | flare | 모자 없이 이마 줄무늬가 보임 |
| 마오 | flare | 안정적인 전신·망토 실루엣 |

테스트 **15개 통과**, 최종 PNG 21개와 atlas 좌표를 검증했습니다.

문제점: 기존 아리 sunburst에도 두건·발이 있어 신규 생성으로 해결했습니다. 기존 6종 원본은 1024×1536 그대로 보존했습니다. Phaser 런타임 검증은 미실시이며, 관련 사항은 `Attention.md`에 기록했습니다. Git 명령과 `package.json` 수정은 하지 않았습니다.