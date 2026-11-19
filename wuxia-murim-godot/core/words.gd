class_name Words
extends RefCounted
## 한국어 문장 조립과 잠입 상태창 계산. 화면·소리와 무관하다

const ROUND_NAMES := ["첫째", "둘째", "셋째", "넷째", "다섯째", "여섯째", "일곱째", "여덟째", "아홉째", "열째"]


## 받침 유무에 맞춰 조사를 붙인다
static func josa(word: String, with_batchim: String, without: String) -> String:
	if word.is_empty():
		return word
	var code := word.unicode_at(word.length() - 1) - 0xac00
	var has := code >= 0 and code <= 11171 and code % 28 != 0
	return word + (with_batchim if has else without)


## 주격 조사. 사람 이름이 '나'면 '내가'로 쓴다
static func subj(name: String) -> String:
	return "내가" if name == "나" else josa(name, "이", "가")


## 목적격 조사만 돌려준다
static func eul(word: String) -> String:
	return josa(word, "을", "를").substr(word.length())


static func round_name(n: int) -> String:
	return "%s 판" % (ROUND_NAMES[n - 1] if n <= ROUND_NAMES.size() else "%d번째" % n)


## 지금 박자까지 반영한 상태창 수치. 피해는 격돌(resolve) 박자에, 매화검법 회복은 plum 박자에 들어간다.
## cleared: 지금까지 지나온 살생부 자리 → slain | passed | down
static func raid_hud(events: Array, index: int, beat: String, start_hp: int) -> Dictionary:
	var hud := {"hp": start_hp, "poison": 0, "momentum": 0, "swordUsed": false, "cleared": {}}
	for i in range(0, mini(index, events.size() - 1) + 1):
		var ev: Dictionary = events[i]
		var current := i == index
		if ev.type == "stage":
			hud.hp = ev.hp
			continue
		if current and (beat == "enter" or beat == "omen"):
			break
		if current and beat == "tick":
			hud.hp -= ev.poisonTick
			break
		hud.poison = ev.poison
		if ev.get("art") == "sword":
			hud.swordUsed = true
		hud.cleared[ev.slot] = "down" if ev.outcome == "down" else ("slain" if ev.outcome == "slain" else "passed")
		if current and beat == "resolve" and ev.plum:
			hud.hp = ev.hp - Rules.PLUM_HEAL
			hud.momentum = 3
		else:
			hud.hp = ev.hp
			hud.momentum = ev.momentum
	return hud
