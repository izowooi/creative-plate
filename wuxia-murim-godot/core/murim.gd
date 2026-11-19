class_name Murim
extends RefCounted
## 객잔의 허세 겨루기부터 잠입 정산까지, 한 게임의 상태 전이.
## 상태는 Dictionary이고 모든 수는 새 상태를 돌려준다. 둘 수 없는 수면 null을 돌려준다.
##
## players[i]: name, charId(null이면 사람), wins, fails, out, folded,
##   placed(이번 판에 내가 살생부에 올린 패), discarded(무공을 내려놓으며 태운 패)
## phase: inn | raid | gameOver

static var last_error := ""


static func _illegal(message: String):
	last_error = message
	return null


## 천마의 이름이 적힌 밀서는 불에 타지 않는다. 뽑으면 반드시 살생부에 올려야 한다
static func can_burn(card: String) -> bool:
	return card != "cheonma"


static func shuffle(items: Array, rng: Rng) -> Array:
	var out := items.duplicate()
	for i in range(out.size() - 1, 0, -1):
		var j := rng.pick(i + 1)
		var tmp = out[i]
		out[i] = out[j]
		out[j] = tmp
	return out


## 적 15장 + 변수 3종 중 2장
static func round_deck(rng: Rng) -> Array:
	var specials := shuffle(Rules.SPECIAL_ORDER, rng).slice(0, Rules.SPECIALS_PER_ROUND)
	return shuffle(Rules.enemy_cards() + specials, rng)


static func _next_seated(state: Dictionary, from: int) -> int:
	var n: int = state.players.size()
	for step in range(1, n + 1):
		var idx := (from + step) % n
		if not state.players[idx].folded:
			return idx
	return from


static func _start_round(state: Dictionary, first: int, rng: Rng) -> void:
	state.deck = round_deck(rng)
	state.pile = []
	state.pileBy = []
	state.arts = Rules.ART_ORDER.duplicate()
	state.removed = []
	state.pending = null
	state.raider = null
	state.raid = null
	state.phase = "inn"
	for p in state.players:
		p.folded = p.out
		p.placed = []
		p.discarded = []
	state.turn = first
	if state.players[first].out:
		state.turn = _next_seated(state, first)


## seats: [{name, charId}]
static func create_game(seats: Array, rng: Rng) -> Dictionary:
	assert(seats.size() >= 2 and seats.size() <= 4, "2~4명만 플레이할 수 있습니다")
	var players := []
	for s in seats:
		players.append({"name": s.name, "charId": s.charId, "wins": 0, "fails": 0, "out": false, "folded": false, "placed": [], "discarded": []})
	var state := {
		"players": players,
		"round": 1,
		"phase": "inn",
		"deck": [],
		"pile": [],
		"pileBy": [],
		"arts": [],
		"removed": [],
		"turn": 0,
		"pending": null,
		"raider": null,
		"raid": null,
		"winner": null,
	}
	_start_round(state, rng.pick(seats.size()), rng)
	return state


static func seated_count(state: Dictionary) -> int:
	var n := 0
	for p in state.players:
		if not p.folded:
			n += 1
	return n


static func _start_raid(state: Dictionary, who: int) -> void:
	state.raider = who
	state.phase = "raid"
	state.pending = null
	state.raid = Rules.simulate_raid(state.pile, state.arts)


## 차례를 넘기고, 한 명만 남거나 밀서가 바닥나면 그 사람이 잠입한다
static func _advance(state: Dictionary) -> void:
	var next := _next_seated(state, state.turn)
	state.turn = next
	if seated_count(state) == 1 or state.deck.is_empty():
		_start_raid(state, next)


static func fold(state: Dictionary):
	if state.phase != "inn":
		return _illegal("지금은 준비 단계가 아닙니다")
	if state.pending != null:
		return _illegal("뽑은 밀서를 먼저 처리해야 합니다")
	var s := state.duplicate(true)
	s.players[s.turn].folded = true
	_advance(s)
	return s


static func draw(state: Dictionary):
	if state.phase != "inn":
		return _illegal("지금은 준비 단계가 아닙니다")
	if state.pending != null:
		return _illegal("이미 밀서를 뽑았습니다")
	if state.deck.is_empty():
		return _illegal("밀서가 바닥났습니다")
	var s := state.duplicate(true)
	s.pending = s.deck.pop_back()
	return s


static func add_to_pile(state: Dictionary):
	if state.phase != "inn":
		return _illegal("지금은 준비 단계가 아닙니다")
	if state.pending == null:
		return _illegal("뽑은 밀서가 없습니다")
	var s := state.duplicate(true)
	s.pile.append(s.pending)
	s.pileBy.append(s.turn)
	s.players[s.turn].placed.append(s.pending)
	s.pending = null
	_advance(s)
	return s


static func drop_art(state: Dictionary, art: String):
	if state.phase != "inn":
		return _illegal("지금은 준비 단계가 아닙니다")
	if state.pending == null:
		return _illegal("뽑은 밀서가 없습니다")
	if not can_burn(state.pending):
		return _illegal("천마의 밀서는 태울 수 없습니다")
	if not state.arts.has(art):
		return _illegal("이미 내려놓은 무공입니다")
	var s := state.duplicate(true)
	s.arts.erase(art)
	s.removed.append({"art": art, "by": s.turn})
	s.players[s.turn].discarded.append(s.pending)
	s.pending = null
	_advance(s)
	return s


## 잠입 결과를 반영하고 다음 판을 시작하거나 게임을 끝낸다
static func settle_raid(state: Dictionary, rng: Rng):
	if state.phase != "raid" or state.raid == null or state.raider == null:
		return _illegal("정산할 잠입 결과가 없습니다")
	var s := state.duplicate(true)
	var who: int = s.raider
	var p: Dictionary = s.players[who]
	if s.raid.success:
		p.wins += 1
	else:
		p.fails += 1
		if p.fails >= Rules.FAILS_TO_OUT:
			p.out = true
	var alive := []
	for i in s.players.size():
		if not s.players[i].out:
			alive.append(i)
	if p.wins >= Rules.WINS_TO_WIN:
		s.phase = "gameOver"
		s.winner = who
		return s
	if alive.size() == 1:
		s.phase = "gameOver"
		s.winner = alive[0]
		return s
	s.round += 1
	_start_round(s, who, rng)
	return s


## viewer 시점에서 정체를 모르는 카드 풀
static func unknown_pool(state: Dictionary, viewer: int) -> Array:
	var pool := Rules.full_pool()
	var me: Dictionary = state.players[viewer]
	var known: Array = me.placed + me.discarded
	if state.turn == viewer and state.pending != null:
		known.append(state.pending)
	for m in known:
		var at := pool.find(m)
		if at >= 0:
			pool.remove_at(at)
	return pool
