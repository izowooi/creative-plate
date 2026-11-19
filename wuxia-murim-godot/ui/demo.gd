class_name Demo
extends RefCounted
## 개발용. 판의 중간 상태를 바로 띄우거나(화면 확인), 사람 자리까지 봇이 두게 해 끝까지 돌려 본다.
##   godot -- --demo=inn|pending|raid|boss|tutorial|auto [--shot=파일 --at=초] [--pace=배율] [--seats=2~4]

const CAST := ["harin", "hwi", "chaeryeon"]


static func _seats(n: int) -> Array:
	var seats := [{"name": "나", "charId": null}]
	for i in n - 1:
		seats.append({"name": Cast.by_id(CAST[i]).name, "charId": CAST[i]})
	return seats


static func run(main: Main, args: Dictionary) -> void:
	var kind: String = args.demo
	var pace := float(args.get("pace", "1"))
	var n := int(args.get("seats", "4"))
	if kind == "tutorial" or kind == "tutorial-auto":
		main.start_tutorial("나")
		if kind == "tutorial-auto":
			_auto_tutorial(main)
		return
	var ctrl: GameController = main.start_game(_seats(n), false, {"hold": true, "pace": pace, "rng": Rng.new(int(args.get("seed", "7"))), "offline": true})
	var g: Dictionary = ctrl.game
	match kind:
		"auto":
			ctrl.start()
			_autoplay(main, ctrl)
		"inn", "pending":
			g.pile = ["ronin", "cultist", "assassin", "elder", "guard"]
			g.pileBy = [0, 1, 2, 0, 3 % n]
			g.players[0].placed = ["ronin", "elder"]
			g.arts = ["vajra", "antidote", "staff", "silk", "sword"]
			g.removed = [{"art": "aegis", "by": 1}]
			g.turn = 0
			if kind == "pending":
				g.pending = "bloodsword"
			ctrl.odds = 0.58
			ctrl.thinking = -1
			ctrl._say(1, "살생부에 올렸어요. 별거 아니라구요, 헤헤.", "smug")
			ctrl._say(2, "흥, 그 정도로 본 공자가 물러설 것 같으냐.", "calm")
			ctrl._system("서하린이 밀서 한 장을 살생부에 올렸습니다.")
			ctrl.changed.emit()
		"raid", "boss":
			g.pile = ["ronin", "guard", "assassin", "cheonma"] if kind == "boss" else ["ronin", "cultist", "guard", "elder", "assassin", "guardian"]
			g.pileBy = [0, 1, 2, 1, 0, 2].slice(0, g.pile.size())
			g.arts = ["vajra", "staff", "silk", "sword"] if kind == "boss" else ["vajra", "aegis", "staff", "sword"]
			g.turn = int(args.get("raider", "1"))
			for i in g.players.size():
				g.players[i].folded = i != g.turn
			Murim._start_raid(g, g.turn)
			ctrl._started = true
			ctrl._pump()
			if int(args.get("raider", "1")) == 0:
				_autoplay(main, ctrl)


## 사람 자리도 봇이 둔다. 게임이 끝나면 결과를 찍고 나간다
static func _autoplay(main: Main, ctrl: GameController) -> void:
	var rng := Rng.new(99)
	var timer := Timer.new()
	timer.wait_time = 0.05
	main.add_child(timer)
	var started := Time.get_ticks_msec()
	timer.timeout.connect(func():
		var g: Dictionary = ctrl.game
		if g.phase == "gameOver":
			timer.stop()
			print("AUTO OK winner=%s rounds=%d chat=%d ms=%d" % [g.players[g.winner].name, g.round, ctrl.chat.size(), Time.get_ticks_msec() - started])
			if not OS.get_cmdline_user_args().has("--stay"):
				main.get_tree().create_timer(1.0).timeout.connect(main.get_tree().quit)
			return
		if ctrl.raid != null and (ctrl.raid.waiting or ctrl.awaiting_continue):
			ctrl.advance()
			return
		if not ctrl.can_act():
			return
		if g.pending == null:
			if Bot.bid(g, ctrl.human, 0.6, rng) == "fold":
				ctrl.human_fold()
			else:
				ctrl.human_draw()
		else:
			var plan := Bot.card(g, ctrl.human, 0.6, rng, 0.5)
			if plan.choice.action == "add":
				ctrl.human_add()
			else:
				ctrl.human_drop(plan.choice.art))
	timer.start()


## 연습 판을 길잡이가 시키는 대로 끝까지 따라가 본다
static func _auto_tutorial(main: Main) -> void:
	var ctrl: GameController = main._controller
	var timer := Timer.new()
	timer.wait_time = 0.3
	main.add_child(timer)
	timer.timeout.connect(func():
		if ctrl.tutorial_done:
			timer.stop()
			print("TUTORIAL OK step=%d success=%s" % [ctrl.tutorial_step, ctrl.game.raid.success])
			main.get_tree().create_timer(0.5).timeout.connect(main.get_tree().quit)
			return
		if ctrl.raid != null:
			if ctrl.raid.waiting or ctrl.awaiting_continue:
				ctrl.advance()
			return
		var step: Dictionary = Tutorial.STEPS[ctrl.tutorial_step]
		if step.expect == "next":
			ctrl.coach_next()
		elif step.expect == "draw":
			ctrl.human_draw()
		elif step.expect == "add":
			ctrl.human_add()
		elif step.expect == "drop":
			ctrl.human_drop(step.art))
	timer.start()
