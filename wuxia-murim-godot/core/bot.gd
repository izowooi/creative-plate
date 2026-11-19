class_name Bot
extends RefCounted
## 봇의 판단. 대사는 서버가 짓지만 수는 여기서 정한다


## viewer 시점에서 지금 남은 무공으로 잠입하면 살아 나올 확률.
## 내가 올린 패는 알고, 남이 올린 패는 모르는 풀에서 표본을 뽑는다.
## opts: arts, extra(살생부에 더 올린다고 칠 패), seen(풀에서 뺄 패), samples
static func estimate_success(state: Dictionary, viewer: int, rng: Rng, opts := {}) -> float:
	var arts: Array = opts.get("arts", state.arts)
	var samples: int = opts.get("samples", 200)
	var pool := Murim.unknown_pool(state, viewer)
	var seen = opts.get("seen")
	if seen != null:
		var at := pool.find(seen)
		if at >= 0:
			pool.remove_at(at)
	var extra = opts.get("extra")
	var wins := 0
	for i in samples:
		var bag := Murim.shuffle(pool, rng)
		var pile := []
		for at in state.pile.size():
			pile.append(state.pile[at] if state.pileBy[at] == viewer else bag.pop_back())
		if extra != null:
			pile.append(extra)
		if Rules.simulate_raid(pile, arts).success:
			wins += 1
	return float(wins) / samples


## 배짱이 클수록 낮은 승산에도 버틴다
static func stay_threshold(courage: float) -> float:
	return 0.78 - courage * 0.36


## "fold" 또는 "draw"
static func bid(state: Dictionary, viewer: int, courage: float, rng: Rng) -> String:
	# 빈 살생부에서 빠지면 다음 사람이 공짜로 성공하므로 첫 장은 버틴다
	if state.pile.is_empty():
		return "draw"
	var odds := estimate_success(state, viewer, rng)
	var nerve := stay_threshold(courage) + (rng.next() - 0.5) * 0.14
	return "fold" if odds < nerve else "draw"


## [{choice: {action: "add"} | {action: "drop", art}, odds}]. 첫 항목은 항상 "올린다"
static func card_options(state: Dictionary, viewer: int, card: String, rng: Rng, samples := 150) -> Array:
	var in_hand: bool = state.pending == card and state.turn == viewer
	var seen = null if in_hand else card
	var options := [
		{"choice": {"action": "add"}, "odds": estimate_success(state, viewer, rng, {"extra": card, "seen": seen, "samples": samples})},
	]
	if not Murim.can_burn(card):
		return options
	for art in state.arts:
		var left: Array = state.arts.filter(func(g): return g != art)
		options.append({
			"choice": {"action": "drop", "art": art},
			"odds": estimate_success(state, viewer, rng, {"arts": left, "seen": seen, "samples": samples}),
		})
	return options


## 버틸 생각이면 내 승산이 높은 쪽, 곧 빠질 생각이면 남의 승산이 낮은 쪽을 고른다.
## 돌려주는 값: {choice, staying(끝까지 버텨 직접 잠입할 속셈인가)}
static func card(state: Dictionary, viewer: int, courage: float, rng: Rng, mischief := 1.0) -> Dictionary:
	var options := card_options(state, viewer, state.pending, rng, 200)
	var best: float = options[0].odds
	var worst: float = options[0].odds
	for o in options:
		best = maxf(best, o.odds)
		worst = minf(worst, o.odds)
	var staying := best >= stay_threshold(courage)
	var add: Dictionary = options[0]
	if staying and add.odds >= best - 0.04:
		return {"choice": add.choice, "staying": staying}
	if not staying and rng.next() > mischief:
		return {"choice": add.choice, "staying": staying}
	var close := options.filter(func(o): return (o.odds >= best - 0.05) if staying else (o.odds <= worst + 0.05))
	return {"choice": close[rng.pick(close.size())].choice, "staying": staying}
