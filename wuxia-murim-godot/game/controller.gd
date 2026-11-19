class_name GameController
extends Node
## 한 게임의 진행자. 규칙(Murim)에 수를 넣고, 봇의 차례를 돌리고, 잠입 연출의 박자를 센다.
## 화면은 changed를 듣고 아래 공개 변수들을 읽어 다시 그린다.

signal changed
## 탁자 위에서 방금 일어난 일: round | draw | add | drop | fold
signal table_fx(kind: String, seat: int, art: String)
signal chat_added(msg: Dictionary)
## 잠입 연출의 박자: intro → stage → omen(천마 강림) → enter(적 등장) → tick(중독) → resolve(격돌) → plum(매화검법) → finish
signal raid_beat(index: int, beat: String)
signal _advance_clicked

const ROUND_NAMES := ["첫째", "둘째", "셋째", "넷째", "다섯째", "여섯째", "일곱째", "여덟째", "아홉째", "열째"]

var game: Dictionary
var human := 0
## {id, seat(-1이면 진행 알림), name, text, emotion}
var chat: Array = []
## 자리별 지금 표정
var faces := {}
## 자리별 지금 떠 있는 말풍선
var bubbles := {}
var thinking := -1
var peeking := -1
## null 또는 {index, beat, finished, manual(사람이 직접 넘기는 중), waiting(누르기를 기다리는 중)}
var raid = null
var awaiting_continue := false
var odds := 1.0
var tutorial_step := -1
var tutorial_done := false
var tutorial := false

var _pace := 1.0
var _rng: Rng
var _ai: AiClient
var _next_id := 1
var _pumping := false
var _disposed := false
var _chat_busy := false
var _guide_turn := 0
var _started := false


class Join:
	extends RefCounted
	## 동시에 돌린 일들이 모두 끝나기를 기다린다
	signal all_done
	var _open := 0

	func begin() -> void:
		_open += 1

	func end() -> void:
		_open -= 1
		if _open == 0:
			all_done.emit()

	func wait() -> void:
		if _open > 0:
			await all_done


## seats: [{name, charId}] / opts: pace, rng, tutorial
func setup(seats: Array, opts := {}) -> void:
	_pace = opts.get("pace", 1.0)
	_rng = opts.get("rng", Rng.time_seeded())
	tutorial = opts.get("tutorial", false)
	_ai = AiClient.new()
	_ai.offline = opts.get("offline", false)
	add_child(_ai)
	game = Murim.create_game(seats, _rng)
	for i in seats.size():
		if seats[i].charId == null:
			human = i
	if tutorial:
		# 안내 문구와 맞도록 뽑히는 밀서와 시작 순서를 고정한다
		game.deck = Tutorial.deck()
		game.turn = human
		tutorial_step = 0


func ai_offline() -> bool:
	return _ai.offline


func dispose() -> void:
	_disposed = true
	_advance_clicked.emit()
	# 아직 돌고 있는 대기·요청이 끝난 뒤에 지운다
	get_tree().create_timer(40.0).timeout.connect(queue_free)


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


func start() -> void:
	if _started:
		return
	_started = true
	Sound.set_bgm("inn")
	table_fx.emit("round", game.turn, "")
	Sound.play("drum")
	if tutorial:
		_system("연습 판을 시작합니다. 객잔 매화루, 술시(戌時).")
		var guide := _guide_seat()
		_later(500, func(): _say(guide, "연습 판이니까 편하게 하세요! 화산의 서하린이 옆에서 알려 드릴게요!", "happy"))
		changed.emit()
		return
	_system("%s. %s 먼저 밀서를 뽑습니다." % [round_name(game.round), subj(game.players[game.turn].name)])
	for seat in game.players.size():
		if game.players[seat].charId != null:
			_later(700 + seat * 900, func(): _say_canned(seat, "greet"))
	_pump()


func _guide_seat() -> int:
	for i in game.players.size():
		if game.players[i].charId == Cast.TUTORIAL_GUIDE:
			return i
	return -1


# ───────────── 사람의 행동 ─────────────

func can_act() -> bool:
	return game.phase == "inn" and game.turn == human and not _pumping


func _coach_allows(kind: String, art := "") -> bool:
	if not tutorial:
		return true
	if tutorial_step >= Tutorial.STEPS.size():
		return false
	var step: Dictionary = Tutorial.STEPS[tutorial_step]
	return step.expect == kind and (kind != "drop" or step.get("art") == art)


func _coach_advance() -> void:
	if tutorial:
		tutorial_step += 1


func coach_next() -> void:
	if tutorial and tutorial_step < Tutorial.STEPS.size() and Tutorial.STEPS[tutorial_step].expect == "next":
		Sound.play("click")
		tutorial_step += 1
		changed.emit()


func human_fold() -> void:
	if tutorial or not can_act() or game.pending != null:
		return
	var name: String = game.players[human].name
	_apply(Murim.fold(game))
	table_fx.emit("fold", human, "")
	Sound.play("fold")
	_system("%s \"이만 빠지겠소\" 하고 물러났습니다." % subj(name))
	_after_human("%s \"이만 빠지겠소\" 하고 이번 판에서 빠졌다." % subj(name))


func human_draw() -> void:
	if not can_act() or game.pending != null or not _coach_allows("draw"):
		return
	_coach_advance()
	_apply(Murim.draw(game))
	table_fx.emit("draw", human, "")
	Sound.play("draw")


func human_add() -> void:
	if not can_act() or game.pending == null or not _coach_allows("add"):
		return
	_coach_advance()
	var name: String = game.players[human].name
	_apply(Murim.add_to_pile(game))
	table_fx.emit("add", human, "")
	Sound.play("add")
	_system("%s 밀서 한 장을 살생부에 올렸습니다." % subj(name))
	_after_human("%s 밀서를 한 장 뽑아 보고는 살생부에 올렸다. 무슨 밀서인지는 %s만 안다." % [subj(name), name])


func human_drop(art: String) -> void:
	if not can_act() or game.pending == null or not Murim.can_burn(game.pending) or not game.arts.has(art) or not _coach_allows("drop", art):
		return
	_coach_advance()
	var name: String = game.players[human].name
	_apply(Murim.drop_art(game, art))
	table_fx.emit("drop", human, art)
	Sound.play("drop")
	_later(260, func(): Sound.play("burn"))
	_system("%s 밀서를 태우며 [%s]%s 내려놓았습니다." % [subj(name), Rules.ARTS[art].short, _eul(Rules.ARTS[art].short)])
	_after_human("%s 밀서를 한 장 뽑아 보고는 촛불에 태우면서 %s을(를) 내려놓았다. 이제 잠입객은 그 무공 없이 총단에 들어간다." % [subj(name), Rules.ARTS[art].name])


## 잠입에서 다음으로 넘기거나 결과 화면을 닫는다
func advance() -> void:
	_advance_clicked.emit()


func send_chat(text: String) -> void:
	var clean := text.strip_edges().left(200)
	if clean.is_empty():
		return
	var name: String = game.players[human].name
	_push_chat({"seat": human, "name": name, "text": clean})
	Sound.play("chat")
	_reply_to_chat(name, clean)


# ───────────── 진행 ─────────────

func _wait(ms: float) -> void:
	await get_tree().create_timer(ms / 1000.0 * _pace).timeout


func _later(ms: float, fn: Callable) -> void:
	get_tree().create_timer(ms / 1000.0 * _pace).timeout.connect(func():
		if not _disposed:
			fn.call())


func _after_human(event: String) -> void:
	_pumping = true
	changed.emit()
	await _wait(500)
	if not _disposed:
		await _maybe_react(human, event, 0.55)
	_pumping = false
	await _pump()


func _pump() -> void:
	if _pumping:
		return
	_pumping = true
	while not _disposed:
		if game.phase == "gameOver" or tutorial_done:
			break
		if game.phase == "raid":
			await _play_raid()
			continue
		if game.players[game.turn].charId == null:
			break
		await _ai_turn()
	_pumping = false
	changed.emit()


func _ask_job(join: Join, box: Dictionary, seat: int, what: Dictionary) -> void:
	box.reply = await _ask(seat, what)
	join.end()


func _ai_turn() -> void:
	var seat: int = game.turn
	var player: Dictionary = game.players[seat]
	var character := Cast.by_id(player.charId)
	thinking = seat
	changed.emit()
	if tutorial:
		await _guide_turn_step(seat)
		return

	await _wait(800)
	if _disposed:
		return

	if Bot.bid(game, seat, character.courage, _rng) == "fold":
		var join := Join.new()
		var box := {"reply": null}
		join.begin()
		_ask_job(join, box, seat, {"task": "fold"})
		_apply(Murim.fold(game))
		table_fx.emit("fold", seat, "")
		Sound.play("fold")
		_system("%s \"이만 빠지겠소\" 하고 물러났습니다." % subj(player.name))
		await join.wait()
		if _disposed:
			return
		thinking = -1
		_say_or_canned(seat, box.reply, "fold")
		await _wait(1000)
		await _maybe_react(seat, "%s \"이만 빠지겠소\" 하고 이번 판에서 빠졌다." % subj(player.name), 0.3)
		return

	_apply(Murim.draw(game))
	peeking = seat
	table_fx.emit("draw", seat, "")
	Sound.play("draw")
	changed.emit()
	var card: String = game.pending
	var plan := Bot.card(game, seat, character.courage, _rng, 0.25 + 0.5 * character.bluff)
	var choice: Dictionary = plan.choice
	var join := Join.new()
	var box := {"reply": null}
	join.begin()
	_ask_job(join, box, seat, {
		"task": "card",
		"decision": {"card": card, "dropped": choice.art if choice.action == "drop" else null, "staying": plan.staying},
	})
	await _wait(1400)
	await join.wait()
	if _disposed:
		return

	var event: String
	if choice.action == "add":
		_apply(Murim.add_to_pile(game))
		table_fx.emit("add", seat, "")
		Sound.play("add")
		_system("%s 밀서 한 장을 살생부에 올렸습니다." % subj(player.name))
		event = "%s 밀서를 뽑아 보고는 살생부에 올렸다. 무슨 밀서인지는 %s만 안다." % [subj(player.name), player.name]
	else:
		var art: String = choice.art
		_apply(Murim.drop_art(game, art))
		table_fx.emit("drop", seat, art)
		Sound.play("drop")
		_later(260, func(): Sound.play("burn"))
		_system("%s 밀서를 태우며 [%s]%s 내려놓았습니다." % [subj(player.name), Rules.ARTS[art].short, _eul(Rules.ARTS[art].short)])
		event = "%s 밀서를 뽑아 보고는 촛불에 태우면서 %s을(를) 내려놓았다." % [subj(player.name), Rules.ARTS[art].name]
	thinking = -1
	peeking = -1
	var said := _say_or_canned(seat, box.reply, "add" if choice.action == "add" else "drop")
	await _wait(1200)
	await _maybe_react(seat, "%s 그러면서 좌중에 이렇게 말했다: \"%s\"" % [event, said], 0.3)


## 튜토리얼 안내 캐릭터는 정해진 대로 행동하고 말한다 (AI 호출 없음)
func _guide_turn_step(seat: int) -> void:
	var name: String = game.players[seat].name
	var turn: Dictionary = Tutorial.GUIDE_TURNS[mini(_guide_turn, Tutorial.GUIDE_TURNS.size() - 1)]
	_guide_turn += 1
	await _wait(900)
	if _disposed:
		return
	if turn.action == "fold":
		_apply(Murim.fold(game))
		table_fx.emit("fold", seat, "")
		Sound.play("fold")
		_system("%s \"이만 빠지겠소\" 하고 물러났습니다." % subj(name))
	else:
		_apply(Murim.draw(game))
		peeking = seat
		table_fx.emit("draw", seat, "")
		Sound.play("draw")
		changed.emit()
		await _wait(1400)
		if _disposed:
			return
		_apply(Murim.add_to_pile(game))
		table_fx.emit("add", seat, "")
		Sound.play("add")
		_system("%s 밀서 한 장을 살생부에 올렸습니다." % subj(name))
	thinking = -1
	peeking = -1
	_say(seat, turn.say, "happy" if turn.action == "fold" else "smug")
	await _wait(1200)


func _set_raid(patch: Dictionary) -> void:
	if raid == null:
		raid = {"index": -1, "beat": "intro", "finished": false, "manual": false, "waiting": false}
	raid.merge(patch, true)
	changed.emit()
	if patch.has("beat") or patch.has("index"):
		raid_beat.emit(raid.index, raid.beat)


func _step(manual: bool) -> void:
	if manual:
		_set_raid({"waiting": true})
		await _advance_clicked
		if _disposed:
			return
		_set_raid({"waiting": false})


func _last_foe(events: Array):
	for i in range(events.size() - 1, -1, -1):
		if events[i].type == "foe":
			return events[i]
	return null


func _play_raid() -> void:
	var who: int = game.raider
	var raider: Dictionary = game.players[who]
	var result: Dictionary = game.raid
	var manual := who == human
	var has_boss: bool = game.pile.has("cheonma")

	_system("%s 끝까지 버텼습니다. 살생부(%d장)를 품고 마교 총단에 잠입합니다!" % [subj(raider.name), game.pile.size()])
	if raider.charId != null:
		_say_canned(who, "enter")
	await _wait(1600)
	if _disposed:
		return

	# 잠입 개시: 검을 뽑고, 먹물이 화면을 덮는다
	Sound.set_bgm("raid")
	Sound.play("unsheathe")
	thinking = -1
	peeking = -1
	bubbles = {}
	raid = null
	_set_raid({"index": -1, "beat": "intro", "manual": manual})
	_later(500, func(): Sound.announce("start"))
	await _wait(2600)
	await _step(manual)

	for i in result.events.size():
		if _disposed:
			return
		var ev: Dictionary = result.events[i]
		if ev.type == "stage":
			Sound.play("drum")
			_set_raid({"index": i, "beat": "stage"})
			if ev.stage == 2:
				_later(500, func(): Sound.announce("inner"))
			if ev.stage == 3:
				if ev.empty:
					_later(700, func(): Sound.announce("empty"))
					_later(2400, func(): Sound.play("boon"))
				else:
					Sound.set_bgm("boss")
			await _wait(3400 if (ev.stage == 3 and ev.empty) else (3000 if ev.stage == 2 else 2200))
			continue

		if manual:
			await _step(true)
			if _disposed:
				return
		else:
			await _wait(700)

		if ev.card == "cheonma":
			# 천마 강림: 화면 전체가 두 글자로 덮인다
			Sound.play("omen")
			_set_raid({"index": i, "beat": "omen"})
			_later(1200, func(): Sound.play("stamp"))
			_later(2400, func(): Sound.play("stamp"))
			_later(900, func(): Sound.announce("cheonma"))
			await _wait(6800)

		Sound.play("whoosh")
		_set_raid({"index": i, "beat": "enter"})
		await _wait(950)

		if ev.poisonTick > 0:
			Sound.play("poison")
			_set_raid({"beat": "tick"})
			await _wait(800)

		_set_raid({"beat": "resolve"})
		_resolve_sound(ev)
		if ev.outcome == "hit" and ev.hp <= 2:
			_later(500, func(): Sound.play("heart"))
		await _wait(2400 if ev.get("art") == "sword" else (1700 if ev.outcome == "down" else 1150))

		if ev.plum:
			Sound.play("plum")
			Sound.announce("plum")
			_set_raid({"beat": "plum"})
			await _wait(1900)
		if ev.card == "cheonma" and ev.outcome != "down":
			Sound.announce("cheonmaLose")
			await _wait(1500)

	await _wait(500)
	if _disposed:
		return
	_set_raid({"finished": true, "beat": "finish"})
	var last = _last_foe(result.events)
	var fell_to_boss: bool = not result.success and last != null and last.card == "cheonma"
	# 成·功 두 글자가 내려앉는 순간마다 도장 소리
	Sound.play("gong")
	_later(430, func(): Sound.play("stamp"))
	_later(690, func(): Sound.play("stamp"))
	_later(900, func(): Sound.play("success" if result.success else "fail"))
	_later(1500, func(): Sound.announce("success" if result.success else ("cheonmaWin" if fell_to_boss else "fail")))
	var down_by := "총단의 어둠"
	if last != null:
		down_by = "몸에 퍼진 독" if last.byPoison else Rules.FOES[last.card].name
	var summary: String
	if result.success:
		summary = "%s 마교 총단을 뚫고 살아 돌아와 공적을 세웠다! 남은 기혈 %d.%s" % [subj(raider.name), result.finalHp, " 천마까지 넘었다." if has_boss else ""]
	else:
		summary = "%s %s에 쓰러져 잠입에 실패했다. 내상 하나." % [subj(raider.name), down_by]
	_system("%s 잠입 성공! 공적 +1" % raider.name if result.success else "%s 잠입 실패… 내상 +1" % raider.name)

	if tutorial:
		_say_canned(_guide_seat(), "otherSuccess" if result.success else "otherFail")
	else:
		var placed_by := -1
		if not result.success and last != null and last.slot < game.pileBy.size():
			placed_by = game.pileBy[last.slot]
		await _raid_reactions(who, summary, result.success, placed_by)
		if _disposed:
			return

	awaiting_continue = true
	changed.emit()
	await _advance_clicked
	if _disposed:
		return

	if tutorial:
		Sound.set_bgm("inn")
		awaiting_continue = false
		tutorial_done = true
		changed.emit()
		return

	var next: Dictionary = Murim.settle_raid(game, _rng)
	game = next
	raid = null
	awaiting_continue = false
	odds = 1.0
	bubbles = {}
	if next.phase == "gameOver":
		Sound.set_bgm("victory")
		Sound.play("success")
		var winner: Dictionary = next.players[next.winner]
		_system("%s 「강호제일」! 최종 우승입니다." % subj(winner.name))
		if winner.charId != null:
			_say_canned(next.winner, "win")
		changed.emit()
		return
	Sound.set_bgm("inn")
	odds = Bot.estimate_success(next, human, _rng, {"samples": 200})
	changed.emit()
	table_fx.emit("round", next.turn, "")
	Sound.play("drum")
	if next.players[who].out:
		_system("%s 내상 둘로 「폐관 요양」, 탈락했습니다." % josa(raider.name, "은", "는"))
		if raider.charId != null:
			_say_canned(who, "out")
	_system("%s. 객잔에 다시 술이 돕니다. %s 먼저 밀서를 뽑습니다." % [round_name(next.round), subj(next.players[next.turn].name)])


## 격돌 순간의 소리. 화면의 임팩트 프레임과 같은 박자에 난다
func _resolve_sound(ev: Dictionary) -> void:
	match ev.outcome:
		"boon":
			Sound.play("boon")
		"alarm":
			Sound.play("alarm")
		"down":
			Sound.play("hit")
			_later(350, func(): Sound.play("fail"))
		"slain":
			if ev.art == "sword":
				Sound.announce("sword")
				Sound.play("swordqi")
			elif ev.art == "staff":
				Sound.play("staff")
			else:
				Sound.play("deflect")
		"graze":
			Sound.play("block")
		_:
			Sound.play("slash")
			_later(120, func(): Sound.play("hit"))


func _react_job(join: Join, delay_ms: float, seat: int, event: String, fallback: String) -> void:
	if delay_ms > 0:
		await _wait(delay_ms)
	if not _disposed:
		await _react(seat, event, fallback)
	join.end()


func _raid_reactions(who: int, summary: String, success: bool, placed_by: int) -> void:
	var join := Join.new()
	if game.players[who].charId != null:
		join.begin()
		_react_job(join, 0, who, "네가 직접 잠입했다. 결과: %s" % summary, "success" if success else "fail")
	var others := _ai_seats().filter(func(s): return s != who)
	var gloater: int = placed_by if (placed_by >= 0 and others.has(placed_by)) else _pick_weighted(others)
	if gloater >= 0:
		var extra := " 마지막에 잠입객을 쓰러뜨린 그 적은 바로 네가 살생부에 올린 것이다." if gloater == placed_by else ""
		join.begin()
		_react_job(join, 1400, gloater, summary + extra, "otherSuccess" if success else "otherFail")
	await join.wait()


# ───────────── AI 대사 ─────────────

func _ai_seats() -> Array:
	var out := []
	for i in game.players.size():
		if game.players[i].charId != null and not game.players[i].out:
			out.append(i)
	return out


func _pick_weighted(seats: Array) -> int:
	if seats.is_empty():
		return -1
	var total := 0.0
	for s in seats:
		total += Cast.by_id(game.players[s].charId).chatty
	var roll := _rng.next() * total
	for s in seats:
		roll -= Cast.by_id(game.players[s].charId).chatty
		if roll <= 0:
			return s
	return seats[seats.size() - 1]


func _maybe_react(actor: int, event: String, chance: float) -> void:
	if tutorial or game.phase != "inn" or _ai.offline:
		return
	if _rng.next() > chance:
		return
	var seat := _pick_weighted(_ai_seats().filter(func(s): return s != actor))
	if seat < 0:
		return
	await _react(seat, event, "")
	await _wait(700)


func _react(seat: int, event: String, fallback: String) -> void:
	if thinking < 0:
		thinking = seat
		changed.emit()
	var reply = await _ask(seat, {"task": "react", "event": event})
	if _disposed:
		return
	if thinking == seat:
		thinking = -1
		changed.emit()
	if reply != null:
		_say(seat, reply.say, reply.emotion)
	elif fallback != "":
		_say_canned(seat, fallback)


func _reply_to_chat(name: String, text: String) -> void:
	if tutorial:
		await _wait(700)
		if not _disposed:
			_say(_guide_seat(), "오, 말씀 잘하시네요! 진짜 판에서는 다들 훨씬 능청스럽게 받아칠 거예요, 헤헤.", "happy")
		return
	if _chat_busy:
		return
	_chat_busy = true
	var seats := _ai_seats()
	var first := -1
	for s in seats:
		var p: Dictionary = game.players[s]
		var c := Cast.by_id(p.charId)
		if text.contains(p.name) or text.contains(c.nick) or text.contains(c.title):
			first = s
			break
	if first < 0:
		first = _pick_weighted(seats)
	if first >= 0:
		var event := "%s 좌중에 이렇게 말했다: \"%s\"" % [subj(name), text]
		await _react(first, event, "")
		var rest := seats.filter(func(s): return s != first)
		if not _disposed and not rest.is_empty() and _rng.next() < 0.35:
			await _wait(500)
			var second := _pick_weighted(rest)
			await _react(second, "%s (방금 %s도 대꾸했다)" % [event, game.players[first].name], "")
	_chat_busy = false


func _view_for(seat: int) -> Dictionary:
	var me: Dictionary = game.players[seat]
	return {
		"round": game.round,
		"me": seat,
		"seats": game.players.map(func(p): return {"name": p.name, "wins": p.wins, "fails": p.fails, "out": p.out, "folded": p.folded}),
		"pileCount": game.pile.size(),
		"deckCount": game.deck.size(),
		"arts": game.arts,
		"removed": game.removed.map(func(r): return {"art": r.art, "by": game.players[r.by].name}),
		"myPlaced": me.placed,
		"myDiscarded": me.discarded,
		"odds": Bot.estimate_success(game, seat, _rng, {"samples": 150}),
	}


func _recent_chat() -> Array:
	return chat.slice(-14).map(func(m): return {"name": "알림" if m.seat < 0 else m.name, "text": m.text})


func _ask(seat: int, what: Dictionary):
	var request := {"charId": game.players[seat].charId, "view": _view_for(seat), "chat": _recent_chat()}
	request.merge(what)
	return await _ai.ask(request)


func _say_or_canned(seat: int, reply, key: String) -> String:
	if reply != null:
		_say(seat, reply.say, reply.emotion)
		return reply.say
	return _say_canned(seat, key)


func _say_canned(seat: int, key: String) -> String:
	var character := Cast.by_id(game.players[seat].charId)
	var emotion := "calm"
	if key in ["success", "win", "otherSuccess"]:
		emotion = "happy"
	elif key in ["fail", "out"]:
		emotion = "shock"
	elif key in ["otherFail", "drop"]:
		emotion = "smug"
	var text := Cast.pick_line(character, key, _rng)
	_say(seat, text, emotion)
	return text


func _say(seat: int, text: String, emotion: String) -> void:
	if _disposed or seat < 0:
		return
	faces[seat] = emotion
	_push_chat({"seat": seat, "name": game.players[seat].name, "text": text, "emotion": emotion})
	Sound.play("chat")


# ───────────── 상태 ─────────────

func _system(text: String) -> void:
	_push_chat({"seat": -1, "name": "", "text": text})


func _push_chat(msg: Dictionary) -> void:
	msg.id = _next_id
	_next_id += 1
	chat.append(msg)
	if chat.size() > 120:
		chat.pop_front()
	if msg.seat >= 0:
		bubbles[msg.seat] = msg
		# 말풍선은 읽을 만큼 떠 있다가 사라진다
		var id: int = msg.id
		var seat: int = msg.seat
		get_tree().create_timer((4200 + msg.text.length() * 55) / 1000.0).timeout.connect(func():
			if not _disposed and bubbles.get(seat, {}).get("id") == id:
				bubbles.erase(seat)
				changed.emit())
	chat_added.emit(msg)
	changed.emit()


func _apply(next: Dictionary) -> void:
	game = next
	if next.phase == "inn":
		odds = Bot.estimate_success(next, human, _rng, {"samples": 200})
	changed.emit()


## 목적격 조사만 돌려준다
static func _eul(word: String) -> String:
	return josa(word, "을", "를").substr(word.length())
