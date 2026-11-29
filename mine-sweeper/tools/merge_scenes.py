#!/usr/bin/env python3
"""art/scenes/part*.json(새 장면과 지도 배경의 글·프롬프트)을 게임 데이터와 그림 프롬프트로 옮긴다.

- web/src/data/more-scenes.json  장면 글 (id, person, name, years, riddle, summary, fact)
- web/src/data/backdrops.json    위인마다의 지도 배경 입자 효과 (person → fx)
- art/prompts.json               장면(kind=moment, ref=초상)과 배경(bg_<사람>, kind=scene) 프롬프트. 같은 id 는 덮어쓴다.
- web/public/pick-data.json      고르기 화면(/pick)의 목록. 후보 그림(web/public/art/pick)이 다 만들어진 것만 싣는다.
"""
import glob
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FX = {"petal", "leaf", "snow", "mote", "spray", "firefly"}


def main() -> None:
    scenes, backdrops, prompts = [], {}, {}
    for path in sorted(glob.glob(os.path.join(ROOT, "art", "scenes", "part*.json"))):
        for entry in json.load(open(path, encoding="utf-8")):
            person = entry["person"]
            for k, scene in enumerate(entry["scenes"]):
                name = f"{person}_s{k + 2}"
                scenes.append({"id": name, "person": person, **{key: scene[key].strip() for key in ("name", "years", "riddle", "summary", "fact")}})
                prompts[name] = {"id": name, "size": "1024x1536", "kind": "moment", "ref": person, "scene": scene["prompt"].strip()}
            fx = entry["bg"]["fx"]
            if fx not in FX:
                raise SystemExit(f"{person}: 모르는 fx {fx}")
            backdrops[person] = fx
            prompts["bg_" + person] = {"id": "bg_" + person, "size": "1024x1536", "kind": "scene", "quality": "medium", "scene": entry["bg"]["prompt"].strip()}
    out = os.path.join(ROOT, "web", "src", "data")
    os.makedirs(out, exist_ok=True)
    json.dump(scenes, open(os.path.join(out, "more-scenes.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(backdrops, open(os.path.join(out, "backdrops.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    spec_path = os.path.join(ROOT, "art", "prompts.json")
    spec = json.load(open(spec_path, encoding="utf-8"))
    spec["items"] = [item for item in spec["items"] if item["id"] not in prompts] + list(prompts.values())
    json.dump(spec, open(spec_path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(f"장면 {len(scenes)}개, 배경 {len(backdrops)}개, 프롬프트 {len(spec['items'])}개")
    pick_data(scenes)


def pick_data(scenes: list) -> None:
    """위인의 길 순서대로, 사람마다 [지도 배경, 장면들]을 묶는다."""
    stages = open(os.path.join(ROOT, "engine", "stages.ts"), encoding="utf-8").read()
    order = [name for group in ("SIX", "FOUR", "THREE") for name in re.findall(r'"(\w+)"', re.search(rf"const {group} = \[(.*?)\];", stages).group(1))]
    names = dict(re.findall(r'^  \["(\w+)", "([^"]+)",', open(os.path.join(ROOT, "web", "src", "people.ts"), encoding="utf-8").read(), re.M))
    # 처음 여덟 명의 장면 이름은 예전 고르기 화면에서 옮겨 둔 것
    first = json.load(open(os.path.join(ROOT, "art", "scenes", "first-eight.json"), encoding="utf-8"))
    for (title, items), person in zip(first, order):
        names[person] = title.split(" · ")[0]
    by_person = {person: [[name, label] for name, label in items] for (_, items), person in zip(first, order)}
    for scene in scenes:
        by_person.setdefault(scene["person"], [[scene["person"], "1. 초상"]]).append([scene["id"], f"{scene['id'].rsplit('_s', 1)[1]}. {scene['name']}"])
    ready = lambda name: all(os.path.exists(os.path.join(ROOT, "web", "public", "art", "pick", f"{name}_{n}.webp")) for n in range(1, 5))
    groups, waiting = [], 0
    for person in order:
        items = [["bg_" + person, "지도 배경"], *by_person.get(person, [])]
        waiting += sum(not ready(name) for name, _ in items)
        items = [[name, label, "wide" if name.startswith("bg_") else ""] for name, label in items if ready(name)]
        if items:
            groups.append({"person": person, "name": names[person], "items": items})
    json.dump({"groups": groups, "waiting": waiting}, open(os.path.join(ROOT, "web", "public", "pick-data.json"), "w", encoding="utf-8"), ensure_ascii=False)
    print(f"고르기 화면: {sum(len(g['items']) for g in groups)}개 준비됨, {waiting}개 그리는 중")


if __name__ == "__main__":
    main()
