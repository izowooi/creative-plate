class_name Tutorial
extends RefCounted
## 연습 판의 대본. expect: 사람이 이 단계에서 해야 하는 행동 (next는 읽고 넘기는 단계)

## 뽑히는 순서: 나 → 하린 → 나 → 하린 → 나
const DRAW_ORDER := ["ronin", "guard", "bloodsword", "cultist", "cheonma"]
const FILLER := ["ronin", "guard", "cultist", "cultist", "assassin", "assassin", "tangmun", "elder", "villain", "guardian", "hermit", "trap"]

const GUIDE_TURNS := [
	{"action": "add", "say": "저는 마교 수문위사를 뽑았어요. 잡졸이니까 타구봉법이 쓸어 줄 거예요. 살생부에 올릴게요!"},
	{"action": "add", "say": "이번엔 오독교 교도네요. 독이지만 해독환이 있으니 괜찮겠죠? 올립니다, 헤헤."},
	{"action": "fold", "say": "어… 방금 얼굴이 굳으셨는데요? 소매는 이만 빠지겠어요. 무운을 빌어요!"},
]

const STEPS := [
	{"expect": "next", "focus": "seats", "text": "화산 아래 객잔 매화루. 화산파 매화검수 서하린과 연습 한 판을 해 볼게요. 이 내기는 \"누가 끝까지 빠지지 않고 버텨 마교 총단에 잠입하느냐\"를 겨룹니다."},
	{"expect": "next", "focus": "hud", "text": "푸른 상태창이 잠입객입니다. 기혈과 무공 여섯 가지는 모두가 함께 써요. 마지막까지 버틴 한 사람이 이 무공들을 지니고 실제로 잠입합니다. 무공 패를 누르면 효과가 보여요."},
	{"expect": "next", "focus": "piles", "text": "총단 지도 위에 정탐 밀서 더미와 살생부가 있어요. 차례가 오면 밀서를 한 장 뽑거나 \"이만 빠지겠소\" 합니다. 살생부에 적이 쌓일수록 잠입이 험해져요."},
	{"expect": "draw", "focus": "actions", "text": "당신 차례입니다. [밀서 뽑기]를 눌러 보세요."},
	{"expect": "add", "focus": "actions", "text": "「흑도 낭인」(잡졸, 강도 2). 이 밀서는 당신만 봤습니다. 잡졸은 타구봉법이 피해 없이 쓸어버리니 [살생부에 올린다]를 누르세요."},
	{"expect": "next", "focus": "chat", "text": "하린도 밀서를 올리며 한마디 했죠? 좌중의 말은 진짜일 수도, 허풍일 수도 있습니다. 아래 전서구 쪽지로 당신도 떠보거나 허세를 부릴 수 있어요."},
	{"expect": "draw", "focus": "actions", "text": "다시 당신 차례입니다. 한 장 뽑으세요."},
	{"expect": "drop", "art": "aegis", "focus": "arts", "text": "「혈마검」(고수, 강도 7)! 살생부에 올리기엔 너무 셉니다. 이럴 땐 무공 하나를 내려놓으면서 이 밀서를 태울 수 있어요. 아래 무공 중 [호신강기]를 누르세요. 혈마검이 사라진 건 당신만 압니다."},
	{"expect": "next", "focus": "hud", "text": "상태창의 \"승산\"은 지금 잠입하면 살아 나올 가능성을 어림한 값입니다. 많이 낮아지면 빠질 때예요. 연습 판이니 이번엔 끝까지 가 봅시다."},
	{"expect": "draw", "focus": "actions", "text": "한 장 더 뽑아 보세요."},
	{"expect": "add", "focus": "actions", "text": "「천마」(보스, 강도 8)…! 천마의 밀서는 불에 타지 않습니다. 반드시 살생부에 올려야 해요. 다행히 [이기어검]이 강도 6 이상인 첫 적을 일검에 벱니다. 올리세요."},
	{"expect": "raid", "text": ""},
]

const WAITING_TEXT := "하린의 차례입니다. 뭐라고 하는지 지켜보세요."


## 더미는 뒤에서부터 뽑으므로 정해진 순서가 맨 뒤에 오게 쌓는다
static func deck() -> Array:
	var order := DRAW_ORDER.duplicate()
	order.reverse()
	return FILLER + order


## 잠입 중에는 방금 공개된 사건에 따라 설명이 바뀐다
static func _raid_text(event, finished: bool, success: bool) -> String:
	if finished:
		return "잠입 성공! 공적 1개를 얻었습니다. 공적 2개면 「강호제일」 우승, 실패해서 내상이 2개가 되면 「폐관 요양」 탈락이에요. [계속]을 눌러 주세요." if success else "잠입 실패."
	if event == null:
		return "하린이 빠져서 당신이 잠입객이 됐습니다! 살생부에 적힌 순서대로 외원 → 내원 → 천마전을 돌파합니다. 버튼을 눌러 총단으로 들어가세요."
	if event.type == "stage":
		if event.stage == 1:
			return "외원. 살생부의 앞 절반이 이곳에서 나옵니다."
		if event.stage == 2:
			return "내원. 관문을 넘을 때마다 운기조식으로 기혈이 1 회복됩니다."
		return "천마전. 천마는 살생부 어디에 적혔든 항상 맨 마지막, 이곳에서 나옵니다."
	match event.card:
		"ronin":
			return "낭인은 타구봉법이 쓸어버렸습니다. 무공으로 적을 처치하면 기세가 1 쌓여요."
		"guard":
			return "수문위사도 타구봉법 한 방. 기세 2! 기세가 3이 되면 매화검법이 터집니다."
		"cultist":
			return "오독교 교도(강도 2). 해독환 덕에 피해가 절반(1)이고 중독도 되지 않았어요. 해독환이 없었다면 중독이 쌓여, 이후 적을 만날 때마다 기혈이 깎입니다."
		"cheonma":
			return "이기어검이 천마를 일검에 벴습니다! 기세 3이 차서 매화검법 발동, 기혈 +2."
	return "다음 적에게 나아가세요."


## 지금 보여 줄 안내. 없으면 빈 Dictionary.
## raid: null 또는 {index, finished, events, success}
static func coach_for(step: int, raid, my_turn: bool) -> Dictionary:
	if step < 0 or step >= STEPS.size():
		return {}
	var coach: Dictionary = STEPS[step].duplicate()
	coach.index = step
	coach.total = STEPS.size()
	if coach.expect == "raid":
		if raid == null:
			coach.text = WAITING_TEXT
			coach.focus = "seats"
		else:
			var ev = raid.events[raid.index] if raid.index >= 0 and raid.index < raid.events.size() else null
			coach.text = _raid_text(ev, raid.finished, raid.success)
		return coach
	if coach.expect != "next" and not my_turn:
		coach.text = WAITING_TEXT
		coach.focus = "seats"
	return coach
