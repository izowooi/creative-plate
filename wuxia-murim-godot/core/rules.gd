class_name Rules
extends RefCounted
## 「마교 총단 잠입」의 수치와 잠입 판정. 화면과 무관하다

## 잠입객의 기본 기혈
const BASE_HP := 3
## 금강불괴가 더해 주는 기혈
const VAJRA_HP := 3
## 이기어검이 반응하는 최소 강도
const SWORD_MIN := 6
## 매화검법이 터지는 기세
const MOMENTUM_MAX := 3
## 매화검법 발동 시 회복하는 기혈
const PLUM_HEAL := 2
## 관문을 넘을 때 운기조식으로 회복하는 기혈
const GATE_REST := 1
const WINS_TO_WIN := 2
const FAILS_TO_OUT := 2
## 매 판 밀서 더미에 섞는 기연·변수 수
const SPECIALS_PER_ROUND := 2

const TAG_LABEL := {
	"grunt": "잡졸",
	"poison": "독",
	"hidden": "암기",
	"master": "고수",
	"boss": "보스",
	"special": "변수",
}

## power: 강도. 함정은 잠입 중에 정해지므로 -1, 기연은 0
const FOES := {
	"ronin": {"id": "ronin", "name": "흑도 낭인", "hanja": "黑道浪人", "power": 2, "tags": ["grunt"], "count": 2, "desc": "돈에 팔려 온 칼잡이. 하나는 우습지만 여럿이면 귀찮다."},
	"guard": {"id": "guard", "name": "마교 수문위사", "hanja": "守門衛士", "power": 3, "tags": ["grunt"], "count": 2, "desc": "총단 문을 지키는 창잡이. 눈은 흐려도 창끝은 맵다."},
	"cultist": {"id": "cultist", "name": "오독교 교도", "hanja": "五毒敎徒", "power": 2, "tags": ["poison"], "count": 3, "desc": "다섯 독물을 부린다. 스치기만 해도 독이 몸에 남는다."},
	"assassin": {"id": "assassin", "name": "살막 자객", "hanja": "殺幕刺客", "power": 3, "tags": ["hidden"], "count": 2, "desc": "어둠 속에서 비수가 먼저 날아온다."},
	"tangmun": {"id": "tangmun", "name": "당문 독수", "hanja": "唐門毒手", "power": 4, "tags": ["poison", "hidden"], "count": 1, "desc": "독 바른 암기를 비처럼 뿌린다. 독이자 암기다."},
	"elder": {"id": "elder", "name": "혈교 장로", "hanja": "血敎長老", "power": 4, "tags": ["master"], "count": 1, "desc": "핏빛 장력을 쓰는 노괴. 한 대만 맞아도 뼈가 운다."},
	"villain": {"id": "villain", "name": "사대악인", "hanja": "四大惡人", "power": 5, "tags": ["master"], "count": 1, "desc": "강호에 악명 높은 네 흉수 가운데 하나. 이기어검이 반응하기엔 한 끗 모자라 더 골치다."},
	"guardian": {"id": "guardian", "name": "마교 호법", "hanja": "魔敎護法", "power": 6, "tags": ["master"], "count": 1, "desc": "교주의 옥좌를 지키는 네 호법 중 하나."},
	"bloodsword": {"id": "bloodsword", "name": "혈마검", "hanja": "血魔劍", "power": 7, "tags": ["master"], "count": 1, "desc": "주인을 삼킨 마검. 검이 사람을 휘두른다."},
	"cheonma": {"id": "cheonma", "name": "천마", "hanja": "天魔", "power": 8, "tags": ["boss"], "count": 1, "desc": "이 밀서는 불에 타지 않는다(반드시 살생부에 올린다). 어디에 적혔든 맨 마지막 천마전에서 기다린다."},
	"hermit": {"id": "hermit", "name": "은거 기인의 조언", "hanja": "隱居奇人", "power": 0, "tags": ["special"], "count": 1, "desc": "피해 없음. 혈도를 짚어 주어 기혈 +2."},
	"trap": {"id": "trap", "name": "기관 함정", "hanja": "機關陷穽", "power": -1, "tags": ["special", "hidden"], "count": 1, "desc": "강도 = 그때까지 쓰러뜨린 적의 수. 암기로 친다."},
	"beacon": {"id": "beacon", "name": "봉화", "hanja": "烽火", "power": 0, "tags": ["special"], "count": 1, "desc": "경보가 울린다. 이후 나오는 모든 적의 강도 +1."},
}

const ENEMY_ORDER := ["ronin", "guard", "cultist", "assassin", "tangmun", "elder", "villain", "guardian", "bloodsword", "cheonma"]
const SPECIAL_ORDER := ["hermit", "trap", "beacon"]
const FOE_ORDER := ["ronin", "guard", "cultist", "assassin", "tangmun", "elder", "villain", "guardian", "bloodsword", "cheonma", "hermit", "trap", "beacon"]

const ARTS := {
	"vajra": {"id": "vajra", "name": "금강불괴 내공", "hanja": "金剛不壞", "short": "금강불괴", "desc": "기혈 +3"},
	"aegis": {"id": "aegis", "name": "호신강기", "hanja": "護身罡氣", "short": "호신강기", "desc": "받는 피해를 매번 1씩 줄인다 (중독 피해는 못 줄인다)"},
	"antidote": {"id": "antidote", "name": "독경 해독환", "hanja": "毒經解毒丸", "short": "해독환", "desc": "중독되지 않는다. 독 계열 적의 피해도 절반(내림)"},
	"staff": {"id": "staff", "name": "타구봉법", "hanja": "打狗棒法", "short": "타구봉법", "desc": "잡졸(낭인·수문위사)을 모두 피해 없이 쓸어버린다"},
	"silk": {"id": "silk", "name": "천잠보의", "hanja": "天蠶寶衣", "short": "천잠보의", "desc": "암기 계열(자객·당문 독수·기관 함정)을 모두 튕겨 낸다"},
	"sword": {"id": "sword", "name": "이기어검", "hanja": "以氣馭劍", "short": "이기어검", "desc": "처음 만나는 강도 6 이상의 적 하나를 일검에 벤다 (한 번뿐, 저절로 발동)"},
}

const ART_ORDER := ["vajra", "aegis", "antidote", "staff", "silk", "sword"]

const STAGES := [
	{"n": 1, "name": "외원", "hanja": "外院"},
	{"n": 2, "name": "내원", "hanja": "內院"},
	{"n": 3, "name": "천마전", "hanja": "天魔殿"},
]


static func starting_hp(arts: Array) -> int:
	return BASE_HP + (VAJRA_HP if arts.has("vajra") else 0)


## 적 15장
static func enemy_cards() -> Array:
	var out := []
	for id in ENEMY_ORDER:
		for i in FOES[id].count:
			out.append(id)
	return out


## 밀서 더미에 들어갈 수 있는 모든 패 (변수 3종 포함). 남이 올린 패를 추정할 때 쓴다
static func full_pool() -> Array:
	return enemy_cards() + SPECIAL_ORDER


static func _foe_event(base: Dictionary, over: Dictionary) -> Dictionary:
	var ev := {
		"type": "foe",
		"poisonTick": 0,
		"damage": 0,
		"poisoned": false,
		"plum": false,
		"byPoison": false,
	}
	ev.merge(base, true)
	ev.merge(over, true)
	return ev


## 살생부(적힌 순서)대로 총단을 돌파해 본다.
## 천마는 어디에 적혔든 맨 마지막 천마전에서 나온다. 나머지는 앞 절반이 외원, 뒤 절반이 내원.
## outcome: slain(무공으로 처치) hit(피해) graze(피해 0) boon(은거 기인) alarm(봉화) down(쓰러짐)
static func simulate_raid(pile: Array, arts: Array) -> Dictionary:
	var boss := []
	var rest := []
	for slot in pile.size():
		var placed := {"card": pile[slot], "slot": slot}
		if pile[slot] == "cheonma":
			boss.append(placed)
		else:
			rest.append(placed)
	var outer_count := int(ceil(rest.size() / 2.0))
	var by_stage := {1: rest.slice(0, outer_count), 2: rest.slice(outer_count), 3: boss}

	var start := starting_hp(arts)
	var hp := start
	var poison := 0
	var momentum := 0
	var sword_used := false
	var alert := 0
	var felled := 0
	var no := 0
	var events := []

	for st in STAGES:
		var stage: int = st.n
		var rest_heal := 0 if stage == 1 else GATE_REST
		hp += rest_heal
		events.append({"type": "stage", "stage": stage, "rest": rest_heal, "hp": hp, "empty": by_stage[stage].is_empty()})
		for placed in by_stage[stage]:
			var card: String = placed.card
			var foe: Dictionary = FOES[card]
			no += 1
			var base := {"no": no, "slot": placed.slot, "card": card, "stage": stage}

			if card == "hermit":
				hp += 2
				events.append(_foe_event(base, {"power": 0, "outcome": "boon", "hp": hp, "poison": poison, "momentum": momentum}))
				continue
			if card == "beacon":
				alert += 1
				events.append(_foe_event(base, {"power": 0, "outcome": "alarm", "hp": hp, "poison": poison, "momentum": momentum}))
				continue

			var is_enemy := card != "trap"
			var power: int = (foe.power + alert) if is_enemy else felled
			var poison_tick := 0
			if is_enemy and poison > 0:
				poison_tick = poison
				hp -= poison_tick
				if hp <= 0:
					events.append(_foe_event(base, {"power": power, "outcome": "down", "poisonTick": poison_tick, "byPoison": true, "hp": hp, "poison": poison, "momentum": momentum}))
					return {"events": events, "success": false, "startHp": start, "finalHp": hp}

			var blocker := ""
			if foe.tags.has("grunt") and arts.has("staff"):
				blocker = "staff"
			elif foe.tags.has("hidden") and arts.has("silk"):
				blocker = "silk"
			elif is_enemy and power >= SWORD_MIN and arts.has("sword") and not sword_used:
				blocker = "sword"

			if blocker != "":
				if blocker == "sword":
					sword_used = true
				if is_enemy:
					felled += 1
				momentum += 1
				var plum := false
				if momentum >= MOMENTUM_MAX:
					momentum = 0
					hp += PLUM_HEAL
					plum = true
				events.append(_foe_event(base, {"power": power, "outcome": "slain", "art": blocker, "poisonTick": poison_tick, "plum": plum, "hp": hp, "poison": poison, "momentum": momentum}))
				continue

			var toxic: bool = foe.tags.has("poison")
			var damage := power
			if toxic and arts.has("antidote"):
				damage = damage / 2
			if arts.has("aegis"):
				damage = maxi(0, damage - 1)
			hp -= damage
			var poisoned := toxic and damage > 0 and not arts.has("antidote")
			if poisoned:
				poison += 1
			if hp <= 0:
				events.append(_foe_event(base, {"power": power, "outcome": "down", "poisonTick": poison_tick, "damage": damage, "poisoned": poisoned, "hp": hp, "poison": poison, "momentum": momentum}))
				return {"events": events, "success": false, "startHp": start, "finalHp": hp}
			if is_enemy:
				felled += 1
			events.append(_foe_event(base, {"power": power, "outcome": "hit" if damage > 0 else "graze", "poisonTick": poison_tick, "damage": damage, "poisoned": poisoned, "hp": hp, "poison": poison, "momentum": momentum}))
	return {"events": events, "success": true, "startHp": start, "finalHp": hp}
