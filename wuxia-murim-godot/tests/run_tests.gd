extends SceneTree
## 규칙 엔진 테스트: godot --headless -s tests/run_tests.gd
## 웹판 tests/engine.test.ts를 옮긴 것과, 웹판 기준값(golden.json) 대조로 이루어진다.

var _failed := 0
var _passed := 0
var _current := ""
var _current_ok := true


func _initialize() -> void:
	_run("시작 기혈: 기본 3, 금강불괴 +3", _t_start_hp)
	_run("밀서 더미는 적 15장 + 변수 2장", _t_deck)
	_run("천마는 어디에 적혔든 맨 마지막 천마전에서 나온다", _t_boss_last)
	_run("천마가 없으면 천마전은 비어 있고, 관문마다 운기조식 +1", _t_stages)
	_run("중독: 독 계열에게 맞으면 쌓이고, 이후 적을 만날 때마다 깎인다", _t_poison)
	_run("해독환: 중독되지 않고 독 피해는 절반(내림)", _t_antidote)
	_run("호신강기는 피해를 1 줄이지만 중독 피해는 못 줄인다", _t_aegis)
	_run("타구봉법은 잡졸을, 천잠보의는 암기·함정을 피해 없이 처치한다", _t_staff_silk)
	_run("이기어검은 강도 6 이상인 첫 적에게 한 번만 저절로 발동한다", _t_sword)
	_run("봉화는 이후 적의 강도를 1 올리고, 그래서 사대악인도 이기어검에 걸린다", _t_beacon)
	_run("기관 함정의 강도는 그때까지 쓰러뜨린 적의 수, 은거 기인은 기혈 +2", _t_trap_hermit)
	_run("내공만으로 천마를 버티려면 한 대도 맞지 않아야 한다", _t_cheonma_hp)
	_run("천마의 밀서는 태울 수 없다", _t_cannot_burn)
	_run("한 명만 남으면 그 사람이 잠입하고, 성공 2번이면 우승한다", _t_last_one)
	_run("실패 2번이면 탈락하고, 혼자 남으면 우승", _t_out)
	_run("모르는 풀: 내가 올리거나 태운 밀서는 빠진다", _t_unknown_pool)
	_run("봇: 빈 살생부에서는 버티고, 승산 추정은 0~1", _t_bot_basic)
	_run("봇끼리 서버 없이 30판을 끝까지 돈다", _t_bot_games)
	_run("조사는 받침 유무를 따른다", _t_josa)
	_run("상태창 수치는 박자를 따라간다: 중독 → 격돌 → 매화검법", _t_raid_hud)
	_run("웹판 대조: 난수열", _t_golden_rng)
	_run("웹판 대조: 잠입 판정 400건", _t_golden_raids)
	_run("웹판 대조: 봇 게임 12판의 모든 수", _t_golden_games)
	print("\n%d 통과, %d 실패" % [_passed, _failed])
	quit(1 if _failed > 0 else 0)


func _run(name: String, fn: Callable) -> void:
	_current = name
	_current_ok = true
	var finished = fn.call()
	if finished != true and _current_ok:
		_fail("스크립트 오류로 끝까지 돌지 못함")
	if _current_ok:
		_passed += 1
		print("  ok   ", name)
	else:
		_failed += 1


func _fail(message: String) -> void:
	if _current_ok:
		print("  FAIL ", _current)
	_current_ok = false
	print("       ", message)


func ok(cond: bool, what := "조건") -> void:
	if not cond:
		_fail("%s 이(가) 거짓" % what)


## JSON에서 읽은 수는 실수라, 정수와 실수를 같은 수로 본다
func same(a, b) -> bool:
	var ta := typeof(a)
	var tb := typeof(b)
	if (ta == TYPE_INT or ta == TYPE_FLOAT) and (tb == TYPE_INT or tb == TYPE_FLOAT):
		return float(a) == float(b)
	if ta != tb:
		return false
	if ta == TYPE_ARRAY:
		if a.size() != b.size():
			return false
		for i in a.size():
			if not same(a[i], b[i]):
				return false
		return true
	if ta == TYPE_DICTIONARY:
		if a.size() != b.size():
			return false
		for k in a:
			if not b.has(k) or not same(a[k], b[k]):
				return false
		return true
	return a == b


func eq(actual, expected, what := "") -> void:
	if not same(actual, expected):
		_fail("%s 기대 %s / 실제 %s" % [what, JSON.stringify(expected), JSON.stringify(actual)])


func foes(result: Dictionary) -> Array:
	return result.events.filter(func(e): return e.type == "foe")


func rows(events: Array, keys: Array) -> Array:
	return events.map(func(e): return keys.map(func(k): return e.get(k)))


func seats(n: int) -> Array:
	var out := []
	for i in n:
		out.append({"name": "p%d" % i, "charId": null if i == 0 else "harin"})
	return out


func _t_start_hp() -> bool:
	eq(Rules.starting_hp([]), 3)
	eq(Rules.starting_hp(Rules.ART_ORDER), 6)
	return true


func _t_deck() -> bool:
	var deck := Murim.round_deck(Rng.new(1))
	eq(deck.size(), 17)
	eq(Rules.full_pool().size(), 18)
	eq(deck.count("cheonma"), 1)
	return true


func _t_boss_last() -> bool:
	var fs := foes(Rules.simulate_raid(["cheonma", "ronin", "guard", "ronin"], Rules.ART_ORDER))
	eq(rows(fs, ["card", "stage", "slot"]), [["ronin", 1, 1], ["guard", 1, 2], ["ronin", 2, 3], ["cheonma", 3, 0]])
	eq(fs[3].art, "sword")
	return true


func _t_stages() -> bool:
	eq(Rules.simulate_raid(["elder"], []).success, false)
	var r := Rules.simulate_raid(["ronin"], [])
	var stages: Array = r.events.filter(func(e): return e.type == "stage")
	eq(rows(stages, ["stage", "rest", "empty"]), [[1, 0, false], [2, 1, true], [3, 1, true]])
	eq(r.finalHp, 3)
	return true


func _t_poison() -> bool:
	var fs := foes(Rules.simulate_raid(["cultist", "cultist", "elder"], ["vajra"]))
	eq(rows(fs, ["poisonTick", "damage", "poison", "hp", "outcome"]), [[0, 2, 1, 4, "hit"], [1, 2, 2, 1, "hit"], [2, 0, 2, 0, "down"]])
	eq(fs[2].byPoison, true)
	return true


func _t_antidote() -> bool:
	var fs := foes(Rules.simulate_raid(["cultist", "tangmun", "ronin"], ["vajra", "antidote"]))
	eq(rows(fs, ["damage", "poison"]), [[1, 0], [2, 0], [2, 0]])
	return true


func _t_aegis() -> bool:
	var fs := foes(Rules.simulate_raid(["cultist", "ronin"], ["vajra", "aegis"]))
	eq([fs[0].damage, fs[0].poisoned], [1, true])
	eq([fs[1].poisonTick, fs[1].damage], [1, 1])
	return true


func _t_staff_silk() -> bool:
	var r := Rules.simulate_raid(["ronin", "guard", "assassin", "tangmun", "trap"], ["staff", "silk"])
	var fs := foes(r)
	eq(rows(fs, ["outcome", "art"]), [["slain", "staff"], ["slain", "staff"], ["slain", "silk"], ["slain", "silk"], ["slain", "silk"]])
	eq(rows(fs, ["plum", "momentum"]), [[false, 1], [false, 2], [true, 0], [false, 1], [false, 2]])
	eq(r.finalHp, 3 + 2 + 1 + 1)
	return true


func _t_sword() -> bool:
	var fs := foes(Rules.simulate_raid(["villain", "guardian", "bloodsword"], ["vajra", "sword"]))
	eq(rows(fs, ["card", "outcome", "art"]), [["villain", "hit", null], ["guardian", "slain", "sword"], ["bloodsword", "down", null]])
	return true


func _t_beacon() -> bool:
	var fs := foes(Rules.simulate_raid(["beacon", "villain", "ronin"], ["vajra", "sword"]))
	eq([fs[1].power, fs[1].outcome, fs[1].art], [6, "slain", "sword"])
	eq([fs[2].power, fs[2].damage], [3, 3])
	return true


func _t_trap_hermit() -> bool:
	var r := Rules.simulate_raid(["ronin", "hermit", "ronin", "trap"], ["vajra"])
	eq(rows(foes(r), ["card", "power", "hp"]), [["ronin", 2, 4], ["hermit", 0, 6], ["ronin", 2, 5], ["trap", 2, 3]])
	eq(r.success, true)
	return true


func _t_cheonma_hp() -> bool:
	eq(Rules.simulate_raid(["cheonma"], ["vajra", "aegis"]).finalHp, 1)
	eq(Rules.simulate_raid(["cheonma"], ["vajra"]).success, false)
	eq(Rules.simulate_raid(["ronin", "cheonma"], ["vajra", "aegis"]).success, false)
	return true


func _t_cannot_burn() -> bool:
	var s := Murim.create_game(seats(2), Rng.new(3))
	s.deck.append("cheonma")
	s = Murim.draw(s)
	eq(s.pending, "cheonma")
	eq(Murim.drop_art(s, "vajra"), null, "천마 밀서 태우기")
	eq(Bot.card_options(s, s.turn, "cheonma", Rng.new(1), 20).size(), 1)
	s = Murim.add_to_pile(s)
	eq(s.pile, ["cheonma"])
	return true


func _t_last_one() -> bool:
	var rng := Rng.new(11)
	var s := Murim.create_game(seats(3), rng)
	var first: int = s.turn
	s = Murim.fold(s)
	s = Murim.fold(s)
	eq(s.phase, "raid")
	ok(s.raider != first, "남은 사람이 잠입")
	var raider: int = s.raider
	eq(s.raid.success, true)
	s = Murim.settle_raid(s, rng)
	eq(s.players[raider].wins, 1)
	eq(s.turn, raider)
	s = Murim.fold(s)
	s = Murim.fold(s)
	s = Murim.settle_raid(s, rng)
	ok(s.phase == "inn" or s.winner != null, "다음 판 또는 우승")
	return true


func _t_out() -> bool:
	var rng := Rng.new(2)
	var s := Murim.create_game(seats(2), rng)
	for round in 2:
		var loser: int = s.turn
		s.deck.append("bloodsword")
		s = Murim.draw(s)
		s = Murim.add_to_pile(s)
		for art in ["sword", "vajra"]:
			s.deck.append("ronin")
			s = Murim.draw(s)
			s = Murim.drop_art(s, art)
		var other: int = s.turn
		ok(other != loser, "차례가 상대에게")
		s = Murim.fold(s)
		eq(s.raider, loser)
		eq(s.raid.success, false)
		s = Murim.settle_raid(s, rng)
		if round == 0:
			eq(s.players[loser].fails, 1)
			eq(s.turn, loser)
		else:
			eq(s.players[loser].out, true)
			eq(s.phase, "gameOver")
			eq(s.winner, other)
	return true


func _t_unknown_pool() -> bool:
	var s := Murim.create_game(seats(2), Rng.new(4))
	var me: int = s.turn
	s.deck.append("elder")
	s = Murim.draw(s)
	eq(Murim.unknown_pool(s, me).count("elder"), 0)
	s = Murim.add_to_pile(s)
	eq(Murim.unknown_pool(s, me).size(), Rules.full_pool().size() - 1)
	eq(Murim.unknown_pool(s, s.turn).size(), Rules.full_pool().size())
	return true


func _t_bot_basic() -> bool:
	var rng := Rng.new(9)
	var s := Murim.create_game(seats(4), rng)
	eq(Bot.bid(s, s.turn, 0.0, rng), "draw")
	s = Murim.draw(s)
	var plan := Bot.card(s, s.turn, 0.5, rng)
	ok(plan.choice.action == "add" or Rules.ART_ORDER.has(plan.choice.art), "봇의 수")
	var odds := Bot.estimate_success(s, s.turn, rng, {"samples": 50})
	ok(odds >= 0.0 and odds <= 1.0, "승산 범위")
	return true


func _t_bot_games() -> bool:
	for g in 30:
		var rng := Rng.new(500 + g)
		var s := Murim.create_game(seats(2 + (g % 3)), rng)
		var guard := 0
		while s.phase != "gameOver":
			guard += 1
			if guard > 3000:
				_fail("게임 %d이 끝나지 않음" % g)
				return false
			if s.phase == "raid":
				s = Murim.settle_raid(s, rng)
				continue
			if Bot.bid(s, s.turn, 0.5, rng) == "fold":
				s = Murim.fold(s)
				continue
			s = Murim.draw(s)
			var plan := Bot.card(s, s.turn, 0.5, rng)
			s = Murim.add_to_pile(s) if plan.choice.action == "add" else Murim.drop_art(s, plan.choice.art)
		ok(s.winner != null, "우승자")
	return true


func _t_josa() -> bool:
	eq(Words.josa("서하린", "이", "가"), "서하린이")
	eq(Words.josa("남궁휘", "이", "가"), "남궁휘가")
	eq(Words.josa("마두팔", "은", "는"), "마두팔은")
	eq(Words.josa("해독환", "을", "를"), "해독환을")
	eq(Words.josa("호신강기", "을", "를"), "호신강기를")
	eq(Words.subj("나"), "내가")
	return true


func _t_raid_hud() -> bool:
	# 교도에게 중독(기혈 6→4), 낭인·수문위사는 타구봉법, 호법은 이기어검으로 기세 3
	var r := Rules.simulate_raid(["cultist", "ronin", "guard", "guardian"], ["vajra", "staff", "sword"])
	var ev: Array = r.events
	var at := func(index: int, beat: String) -> Dictionary: return Words.raid_hud(ev, index, beat, r.startHp)
	eq(at.call(1, "enter").hp, 6)
	eq([at.call(1, "resolve").hp, at.call(1, "resolve").poison], [4, 1])
	eq(at.call(2, "tick").hp, 3, "낭인을 만나며 중독 1")
	eq([at.call(2, "resolve").hp, at.call(2, "resolve").momentum], [3, 1])
	var last := -1
	for i in ev.size():
		if ev[i].type == "foe":
			last = i
	eq(ev[last].plum, true)
	eq(at.call(last, "resolve").momentum, 3)
	eq(at.call(last, "plum").hp, at.call(last, "resolve").hp + 2)
	eq(at.call(last, "plum").swordUsed, true)
	return true


var _golden := {}


func golden() -> Dictionary:
	if _golden.is_empty():
		_golden = JSON.parse_string(FileAccess.get_file_as_string("res://tests/golden/golden.json"))
	return _golden


func _t_golden_rng() -> bool:
	var rng := Rng.new(12345)
	# Godot의 JSON 읽기는 실수 끝자리가 조금 달라질 수 있어 오차를 둔다. 정확한 일치는 아래 게임 대조가 잡는다
	for want in golden().rngHead:
		var got := rng.next()
		ok(absf(got - want) < 1e-12, "난수 %s == %s" % [got, want])
	return true


func _t_golden_raids() -> bool:
	var rng := Rng.new(777)
	var at := 0
	for case in golden().raids:
		var size := rng.pick(14)
		var pile := Murim.shuffle(Rules.full_pool(), rng).slice(0, size)
		var arts := Rules.ART_ORDER.filter(func(_a): return rng.next() < 0.55)
		eq(pile, case.pile, "%d번 살생부" % at)
		eq(arts, case.arts, "%d번 무공" % at)
		eq(Rules.simulate_raid(pile, arts), case.result, "%d번 판정" % at)
		if not _current_ok:
			return false
		at += 1
	return true


const BOTS := [
	{"courage": 0.55, "bluff": 0.3},
	{"courage": 0.9, "bluff": 0.6},
	{"courage": 0.6, "bluff": 0.5},
	{"courage": 0.45, "bluff": 0.9},
	{"courage": 0.2, "bluff": 0.15},
	{"courage": 0.7, "bluff": 0.75},
]


func _t_golden_games() -> bool:
	for g in golden().games.size():
		var want: Dictionary = golden().games[g]
		var rng := Rng.new(int(want.seed))
		var n := int(want.seats)
		var picks := []
		var who := []
		for i in n:
			picks.append(BOTS[(g + i * 2) % BOTS.size()])
			who.append({"name": "b%d" % i, "charId": "x"})
		var s := Murim.create_game(who, rng)
		var log := []
		var guard := 0
		while s.phase != "gameOver" and guard < 2000:
			guard += 1
			if s.phase == "raid":
				log.append("raid:%d:%d:%d:%s" % [s.raider, 1 if s.raid.success else 0, s.raid.finalHp, ",".join(s.pile)])
				s = Murim.settle_raid(s, rng)
				continue
			var bot: Dictionary = picks[s.turn]
			if Bot.bid(s, s.turn, bot.courage, rng) == "fold":
				log.append("fold:%d" % s.turn)
				s = Murim.fold(s)
				continue
			s = Murim.draw(s)
			var plan := Bot.card(s, s.turn, bot.courage, rng, 0.25 + 0.5 * bot.bluff)
			if plan.choice.action == "add":
				log.append("add:%d:%s" % [s.turn, s.pending])
				s = Murim.add_to_pile(s)
			else:
				log.append("drop:%d:%s:%s" % [s.turn, s.pending, plan.choice.art])
				s = Murim.drop_art(s, plan.choice.art)
		for i in mini(log.size(), want.log.size()):
			if log[i] != want.log[i]:
				_fail("게임 %d의 %d번째 수: 기대 %s / 실제 %s" % [g, i, want.log[i], log[i]])
				return false
		eq(log.size(), want.log.size(), "게임 %d 수의 개수" % g)
		eq([s.winner, s.round], [want.winner, want.round], "게임 %d 결과" % g)
	return true


