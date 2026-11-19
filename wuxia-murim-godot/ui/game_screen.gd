class_name GameScreen
extends Control
## 객잔 탁자. 위에는 좌중, 가운데는 총단 지도(밀서 더미와 살생부), 아래는 잠입객 상태창과 내 손.

var app: Node
var last_seats: Array = []

var _ctrl: GameController
var _seat_views := {}
var _bubbles := {}
var _round_label: Label
var _deck_stack: Control
var _deck_count: Label
var _pile_flow: HFlowContainer
var _pile_title: Label
var _pile_empty: Label
var _hp_label: Label
var _hearts: HBoxContainer
var _odds_label: Label
var _odds_bar: ProgressBar
var _art_tiles := {}
var _art_info: Label
var _ticker: Label
var _me_plate: Label
var _me_pips: HBoxContainer
var _draw_btn: Button
var _fold_btn: Button
var _chat_edit: LineEdit
var _hud: Control
var _table: Control
var _sheet: Control
var _sheet_card := ""
var _coach: PanelContainer
var _coach_text: Label
var _coach_step: Label
var _coach_next: Button
var _raid_stage: RaidStage
var _overlay: Control
var _overlay_kind := ""
var _col: Control
var _shown_pile := 0


func bind(ctrl: GameController) -> void:
	_ctrl = ctrl
	_build()
	ctrl.changed.connect(_render)
	ctrl.table_fx.connect(_on_table_fx)
	ctrl.chat_added.connect(_on_chat)
	_render()


# ───────────── 조립 ─────────────

func _build() -> void:
	var bg := UI.cover(UI.bg_tex("inn"))
	add_child(UI.full(bg))
	var shade := ColorRect.new()
	shade.color = Color(0.03, 0.03, 0.07, 0.72)
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(UI.full(shade))

	var col := UI.vbox(14)
	_col = UI.full(UI.margin(col, 28, 24 + int(Main.safe_top), 28, 20 + int(Main.safe_bottom)))
	add_child(_col)

	# 맨 위: 몇째 판인지와 메뉴
	var top := UI.hbox(12)
	col.add_child(top)
	_round_label = UI.outline(UI.label("", 70, UI.GOLD, UI.brush()), 8)
	top.add_child(_round_label)
	var venue := UI.expand_h(UI.label("객잔 매화루 · 술시", 26, UI.PAPER_DIM))
	venue.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM
	venue.size_flags_vertical = Control.SIZE_FILL
	top.add_child(venue)
	for item in [["법도", func(): Sheets.rules(self)], ["기록", func(): Sheets.chat_log(self, _ctrl.chat, _ctrl.game.players)], ["나가기", _ask_leave]]:
		var b := UI.button(item[0], "ghost", 28)
		b.pressed.connect(item[1])
		top.add_child(b)

	# 좌중
	var seats := UI.hbox(14)
	seats.alignment = BoxContainer.ALIGNMENT_CENTER
	col.add_child(seats)
	var bubbles := UI.hbox(14)
	bubbles.alignment = BoxContainer.ALIGNMENT_CENTER
	bubbles.custom_minimum_size.y = 170
	col.add_child(bubbles)
	var others: int = _ctrl.game.players.size() - 1
	for seat in _ctrl.game.players.size():
		if seat == _ctrl.human:
			continue
		var view := _make_seat(seat)
		seats.add_child(view)
		_seat_views[seat] = view
		var bubble := _make_bubble(seat, 1000.0 / others - 14)
		bubbles.add_child(bubble)
		_bubbles[seat] = bubble

	# 총단 지도: 밀서 더미와 살생부
	_table = Control.new()
	_table.custom_minimum_size.y = 400
	UI.expand_v(_table)
	col.add_child(_table)
	# 지도만 둥글게 자른다. 잘린 판 안에 또 잘린 그림을 넣으면 그려지지 않는다
	var map := UI.framed(UI.bg_tex("map"), Vector2.ZERO, 26, UI.GOLD.darkened(0.45), 3)
	map.get_node("Tex").modulate = Color(0.62, 0.62, 0.7)
	_table.add_child(UI.full(map))
	var table_row := UI.hbox(24)
	_table.add_child(UI.full(UI.margin(table_row, 26, 22, 26, 22)))

	var deck_col := UI.vbox(10)
	deck_col.alignment = BoxContainer.ALIGNMENT_CENTER
	deck_col.custom_minimum_size.x = 250
	table_row.add_child(deck_col)
	_deck_stack = _make_deck()
	deck_col.add_child(_deck_stack)
	_deck_count = UI.outline(UI.label("", 30, UI.PAPER, UI.bold()), 8)
	_deck_count.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	deck_col.add_child(_deck_count)

	var pile_col := UI.expand_h(UI.vbox(10))
	table_row.add_child(pile_col)
	_pile_title = UI.outline(UI.label("살생부", 60, UI.BLOOD.lightened(0.25), UI.brush()), 10)
	pile_col.add_child(_pile_title)
	_pile_flow = HFlowContainer.new()
	_pile_flow.add_theme_constant_override("h_separation", 10)
	_pile_flow.add_theme_constant_override("v_separation", 10)
	UI.expand_v(_pile_flow)
	pile_col.add_child(_pile_flow)
	_pile_empty = UI.outline(UI.label("아직 아무도 적히지 않았다", 30, UI.PAPER_DIM), 8)
	pile_col.add_child(_pile_empty)

	# 푸른 상태창
	_hud = UI.panel(UI.box(Color(0.04, 0.13, 0.22, 0.92), 22, UI.QI, 3, 22))
	col.add_child(_hud)
	var hud_col := UI.vbox(12)
	_hud.add_child(hud_col)
	var hud_top := UI.hbox(16)
	hud_col.add_child(hud_top)
	hud_top.add_child(UI.label("잠입객 상태창", 40, UI.QI, UI.brush()))
	_hp_label = UI.label("", 30, UI.PAPER, UI.bold())
	hud_top.add_child(_hp_label)
	_hearts = UI.hbox(4)
	hud_top.add_child(_hearts)
	hud_top.add_child(UI.expand_h(UI.spacer()))
	_odds_label = UI.label("", 30, UI.PAPER, UI.bold())
	hud_top.add_child(_odds_label)
	_odds_bar = ProgressBar.new()
	_odds_bar.show_percentage = false
	_odds_bar.custom_minimum_size = Vector2(0, 14)
	_odds_bar.max_value = 1.0
	_odds_bar.add_theme_stylebox_override("background", UI.box(Color(0, 0, 0, 0.5), 7))
	_odds_bar.add_theme_stylebox_override("fill", UI.box(UI.QI, 7))
	hud_col.add_child(_odds_bar)
	var arts := UI.hbox(10)
	hud_col.add_child(arts)
	for id in Rules.ART_ORDER:
		var tile := _make_art_tile(id)
		arts.add_child(tile)
		_art_tiles[id] = tile
	_art_info = UI.wrap(UI.label("끝까지 버틴 자가 이 몸으로 들어간다. 무공을 누르면 효과가 보인다.", 25, UI.PAPER_DIM))
	_art_info.custom_minimum_size.y = 66
	hud_col.add_child(_art_info)

	_ticker = UI.wrap(UI.label("", 26, UI.PAPER_DIM))
	_ticker.custom_minimum_size.y = 70
	_ticker.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_ticker.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(_ticker)

	# 내 자리와 행동
	var me := UI.hbox(14)
	col.add_child(me)
	var me_col := UI.vbox(2)
	me_col.custom_minimum_size.x = 210
	me_col.alignment = BoxContainer.ALIGNMENT_CENTER
	me.add_child(me_col)
	_me_plate = UI.label("", 44, UI.PAPER, UI.brush())
	me_col.add_child(_me_plate)
	_me_pips = UI.hbox(6)
	me_col.add_child(_me_pips)
	_draw_btn = UI.expand_h(UI.button("밀서 뽑기", "primary", 44))
	_draw_btn.custom_minimum_size.y = 124
	_draw_btn.pressed.connect(func(): _ctrl.human_draw())
	me.add_child(_draw_btn)
	_fold_btn = UI.button("이만 빠지겠소", "danger", 36)
	_fold_btn.custom_minimum_size = Vector2(300, 124)
	_fold_btn.pressed.connect(func(): _ctrl.human_fold())
	me.add_child(_fold_btn)

	# 전서구 쪽지
	var chat := UI.hbox(12)
	col.add_child(chat)
	_chat_edit = LineEdit.new()
	_chat_edit.placeholder_text = "전서구 쪽지 — 떠보거나 허세를 부려 보시오"
	_chat_edit.max_length = 200
	_chat_edit.add_theme_font_size_override("font_size", 30)
	_chat_edit.add_theme_stylebox_override("normal", UI.box(Color(0, 0, 0, 0.55), 14, Color(1, 1, 1, 0.18), 2, 18))
	_chat_edit.add_theme_stylebox_override("focus", UI.box(Color(0, 0, 0, 0.7), 14, UI.GOLD, 2, 18))
	_chat_edit.add_theme_color_override("font_color", UI.PAPER)
	_chat_edit.add_theme_color_override("font_placeholder_color", UI.MUTED)
	_chat_edit.text_submitted.connect(func(_t): _send_chat())
	chat.add_child(UI.expand_h(_chat_edit))
	var send := UI.button("보내기", "ghost", 30)
	send.pressed.connect(_send_chat)
	chat.add_child(send)

	_build_coach()


func _make_seat(seat: int) -> Control:
	var p: Dictionary = _ctrl.game.players[seat]
	var c := Cast.by_id(p.charId)
	var root := UI.vbox(4)
	root.custom_minimum_size.x = 316
	root.alignment = BoxContainer.ALIGNMENT_CENTER
	var holder := CenterContainer.new()
	root.add_child(holder)
	var pic := UI.framed(Cast.portrait(c.id), Vector2(200, 200), 100, Color(c.color), 6)
	pic.name = "Pic"
	holder.add_child(pic)
	var name_label := UI.outline(UI.label(p.name, 46, UI.PAPER, UI.brush()), 8)
	name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	root.add_child(name_label)
	var pips := UI.hbox(6)
	pips.name = "Pips"
	pips.alignment = BoxContainer.ALIGNMENT_CENTER
	root.add_child(pips)
	var status := UI.label("", 24, Color(c.color), UI.bold())
	status.name = "Status"
	status.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	root.add_child(status)
	root.set_meta("pic", pic)
	root.set_meta("pips", pips)
	root.set_meta("status", status)
	root.set_meta("face", "")
	return root


func _make_bubble(seat: int, width: float) -> Control:
	var c := Cast.by_id(_ctrl.game.players[seat].charId)
	var holder := Control.new()
	holder.custom_minimum_size = Vector2(width, 170)
	holder.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var panel := UI.panel(UI.box(Color(0.96, 0.92, 0.82), 18, Color(c.color), 4, 14))
	panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	panel.visible = false
	holder.add_child(panel)
	panel.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	var text := UI.wrap(UI.label("", 26, UI.INK, UI.bold()))
	text.max_lines_visible = 5
	text.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	panel.add_child(text)
	holder.set_meta("panel", panel)
	holder.set_meta("text", text)
	holder.set_meta("id", -1)
	return holder


func _card_back(size: Vector2) -> Panel:
	var p := Panel.new()
	p.custom_minimum_size = size
	p.size = size
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.add_theme_stylebox_override("panel", UI.box(Color("3a1418"), int(size.x * 0.1), UI.GOLD.darkened(0.2), maxi(2, int(size.x * 0.03))))
	var mark := UI.label("密", int(size.x * 0.55), UI.GOLD, UI.hanja())
	mark.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	mark.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	p.add_child(UI.full(mark))
	return p


func _make_deck() -> Control:
	var holder := Control.new()
	holder.custom_minimum_size = Vector2(220, 280)
	holder.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	holder.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for i in 3:
		var back := _card_back(Vector2(190, 260))
		back.position = Vector2(4 + i * 10, 14 - i * 7)
		back.rotation_degrees = -4 + i * 3
		holder.add_child(back)
	return holder


func _make_art_tile(id: String) -> Button:
	var b := Button.new()
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size = Vector2(0, 186)
	UI.expand_h(b)
	for state in ["normal", "hover", "pressed", "focus"]:
		b.add_theme_stylebox_override(state, UI.box(Color(0, 0, 0, 0.35), 14, Color(UI.QI.r, UI.QI.g, UI.QI.b, 0.4), 2))
	var col := UI.vbox(4)
	col.alignment = BoxContainer.ALIGNMENT_CENTER
	col.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(UI.full(col))
	var holder := CenterContainer.new()
	holder.mouse_filter = Control.MOUSE_FILTER_IGNORE
	col.add_child(holder)
	var pic := UI.framed(UI.art_tex(id), Vector2(112, 112), 14)
	holder.add_child(pic)
	var name_label := UI.label(Rules.ARTS[id].short, 24, UI.PAPER, UI.bold())
	name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(name_label)
	var gone := UI.outline(UI.label("✕", 110, UI.BLOOD, UI.bold()), 10)
	gone.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	gone.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	gone.visible = false
	b.add_child(UI.full(gone))
	b.set_meta("pic", pic)
	b.set_meta("name", name_label)
	b.set_meta("gone", gone)
	b.pressed.connect(func():
		var a: Dictionary = Rules.ARTS[id]
		var by := ""
		for r in _ctrl.game.removed:
			if r.art == id:
				by = " — %s 내려놓음" % GameController.subj(_ctrl.game.players[r.by].name)
		_art_info.text = "「%s %s」 %s%s" % [a.name, a.hanja, a.desc, by]
		UI.pop(b, 1.08))
	return b


func _build_coach() -> void:
	_coach = UI.panel(UI.box(Color(0.1, 0.04, 0.08, 0.96), 22, UI.PLUM, 4, 26))
	_coach.visible = false
	add_child(_coach)
	var col := UI.vbox(12)
	_coach.add_child(col)
	var head := UI.hbox(14)
	col.add_child(head)
	head.add_child(UI.framed(Cast.portrait("harin", "happy"), Vector2(84, 84), 42, UI.PLUM, 3))
	head.add_child(UI.expand_h(UI.label("서하린의 길잡이", 46, UI.PLUM, UI.brush())))
	_coach_step = UI.label("", 26, UI.MUTED, UI.bold())
	head.add_child(_coach_step)
	_coach_text = UI.wrap(UI.label("", 31, UI.PAPER))
	_coach_text.add_theme_constant_override("line_spacing", 6)
	_coach_text.custom_minimum_size.x = 900
	col.add_child(_coach_text)
	_coach_next = UI.button("다음", "primary", 34)
	_coach_next.pressed.connect(func(): _ctrl.coach_next())
	col.add_child(_coach_next)


# ───────────── 다시 그리기 ─────────────

func _pip(on: bool, color: Color, size := 24) -> Panel:
	var p := Panel.new()
	p.custom_minimum_size = Vector2(size, size)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.add_theme_stylebox_override("panel", UI.box(color if on else Color(0, 0, 0, 0.5), size / 2, color, 2))
	return p


func _fill_pips(box: HBoxContainer, player: Dictionary) -> void:
	for c in box.get_children():
		c.queue_free()
	for i in Rules.WINS_TO_WIN:
		box.add_child(_pip(i < player.wins, UI.GOLD))
	box.add_child(UI.spacer(0, 10))
	for i in Rules.FAILS_TO_OUT:
		box.add_child(_pip(i < player.fails, UI.BLOOD))


func _render() -> void:
	if not is_inside_tree() or _ctrl == null:
		return
	var g: Dictionary = _ctrl.game
	_round_label.text = "연습 판" if _ctrl.tutorial else GameController.round_name(g.round)

	for seat in _seat_views:
		_render_seat(seat)
	_render_bubbles()

	_deck_count.text = "정탐 밀서 %d장" % g.deck.size()
	_deck_stack.modulate.a = 1.0 if g.deck.size() > 0 else 0.25
	_render_pile()

	var hp := Rules.starting_hp(g.arts)
	_hp_label.text = "기혈 %d" % hp
	for c in _hearts.get_children():
		c.queue_free()
	for i in hp:
		_hearts.add_child(_pip(true, UI.BLOOD.lightened(0.15), 22))
	_odds_label.text = "승산 %d%%" % roundi(_ctrl.odds * 100)
	_odds_label.add_theme_color_override("font_color", UI.JADE if _ctrl.odds >= 0.6 else (UI.GOLD if _ctrl.odds >= 0.35 else UI.BLOOD.lightened(0.2)))
	_odds_bar.value = _ctrl.odds
	_odds_bar.add_theme_stylebox_override("fill", UI.box(UI.JADE if _ctrl.odds >= 0.6 else (UI.GOLD if _ctrl.odds >= 0.35 else UI.BLOOD), 7))
	for id in _art_tiles:
		var tile: Button = _art_tiles[id]
		var has: bool = g.arts.has(id)
		tile.get_meta("pic").modulate = Color.WHITE if has else Color(0.3, 0.3, 0.35)
		tile.get_meta("name").modulate.a = 1.0 if has else 0.4
		tile.get_meta("gone").visible = not has

	var me: Dictionary = g.players[_ctrl.human]
	_me_plate.text = me.name
	_fill_pips(_me_pips, me)
	var my_turn := _ctrl.can_act()
	var waiting_card: bool = my_turn and g.pending != null
	_draw_btn.disabled = not my_turn or g.pending != null
	_fold_btn.disabled = not my_turn or g.pending != null or _ctrl.tutorial
	if me.out:
		_draw_btn.text = "폐관 요양 중"
	elif me.folded and g.phase == "inn":
		_draw_btn.text = "이번 판은 빠졌다"
	elif my_turn:
		_draw_btn.text = "밀서 뽑기"
	else:
		_draw_btn.text = "좌중의 차례…"

	if waiting_card:
		if _sheet == null or _sheet_card != g.pending:
			_open_sheet(g.pending)
	elif _sheet:
		_close_sheet()

	_render_coach(my_turn)
	_render_raid()
	_render_overlay()


func _render_seat(seat: int) -> void:
	var g: Dictionary = _ctrl.game
	var p: Dictionary = g.players[seat]
	var view: Control = _seat_views[seat]
	var c := Cast.by_id(p.charId)
	var emotion: String = _ctrl.faces.get(seat, "")
	var face := Cast.face_of(emotion)
	var pic: Panel = view.get_meta("pic")
	if view.get_meta("face") != face:
		view.set_meta("face", face)
		pic.get_node("Tex").texture = Cast.portrait(c.id, emotion)
		UI.pop(pic, 1.12)
	_fill_pips(view.get_meta("pips"), p)
	var status: Label = view.get_meta("status")
	var turn: bool = g.phase == "inn" and g.turn == seat
	if p.out:
		status.text = "폐관 요양"
	elif p.folded and g.phase == "inn":
		status.text = "이만 빠지겠소"
	elif _ctrl.peeking == seat:
		status.text = "밀서를 읽는 중…"
	elif _ctrl.thinking == seat:
		status.text = "생각 중…"
	elif turn:
		status.text = "차례"
	else:
		status.text = c.title
	var dim: bool = p.out or (p.folded and g.phase == "inn")
	view.modulate = Color(0.45, 0.45, 0.5) if dim else Color.WHITE
	var ring: Panel = pic.get_node("Ring")
	ring.add_theme_stylebox_override("panel", UI.box(Color.TRANSPARENT, 100, UI.GOLD if turn else Color(c.color), 10 if turn else 6))


func _render_bubbles() -> void:
	for seat in _bubbles:
		var holder: Control = _bubbles[seat]
		var panel: PanelContainer = holder.get_meta("panel")
		var msg = _ctrl.bubbles.get(seat)
		if msg == null:
			panel.visible = false
			holder.set_meta("id", -1)
			continue
		if holder.get_meta("id") == msg.id:
			continue
		holder.set_meta("id", msg.id)
		holder.get_meta("text").text = msg.text
		panel.visible = true
		panel.offset_bottom = 0
		panel.pivot_offset = Vector2(panel.size.x / 2.0, 0)
		panel.scale = Vector2(0.6, 0.6)
		panel.create_tween().tween_property(panel, "scale", Vector2.ONE, 0.32).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func _make_slip(index: int) -> Control:
	var g: Dictionary = _ctrl.game
	var by: int = g.pileBy[index]
	var mine := by == _ctrl.human
	var size := Vector2(104, 138)
	var slip: Panel
	if mine:
		slip = UI.framed(UI.foe_tex(g.pile[index]), size, 12, UI.GOLD, 3)
		var plate := UI.outline(UI.label(Rules.FOES[g.pile[index]].name, 18, UI.PAPER, UI.bold()), 6)
		plate.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		plate.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		slip.add_child(plate)
		plate.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
		plate.offset_top = -52
	else:
		slip = _card_back(size)
		var cid = g.players[by].charId
		var dot := _pip(true, Color(Cast.by_id(cid).color) if cid != null else UI.GOLD, 26)
		dot.position = Vector2(size.x - 34, 8)
		slip.add_child(dot)
	var no := UI.outline(UI.label(str(index + 1), 26, UI.PAPER, UI.bold()), 6)
	no.position = Vector2(8, 2)
	slip.add_child(no)
	return slip


func _render_pile() -> void:
	var g: Dictionary = _ctrl.game
	_pile_title.text = "살생부" if g.pile.is_empty() else "살생부 %d" % g.pile.size()
	_pile_empty.visible = g.pile.is_empty()
	if g.pile.size() < _shown_pile:
		for c in _pile_flow.get_children():
			c.queue_free()
		_shown_pile = 0
	while _shown_pile < g.pile.size():
		var slip := _make_slip(_shown_pile)
		_pile_flow.add_child(slip)
		_shown_pile += 1
		# 날아오는 패가 닿을 때 나타난다
		slip.modulate.a = 0.0
		slip.create_tween().tween_property(slip, "modulate:a", 1.0, 0.15).set_delay(0.42)


func _render_coach(my_turn: bool) -> void:
	if not _ctrl.tutorial or _ctrl.tutorial_done:
		_coach.visible = false
		return
	var raid = null
	if _ctrl.raid != null:
		raid = {"index": _ctrl.raid.index, "finished": _ctrl.raid.finished, "events": _ctrl.game.raid.events, "success": _ctrl.game.raid.success}
	var coach := Tutorial.coach_for(_ctrl.tutorial_step, raid, my_turn)
	# 적이 등장하는 동안에는 결과를 먼저 말하지 않는다
	var spoiling: bool = _ctrl.raid != null and not _ctrl.raid.finished and _ctrl.raid.beat in ["omen", "enter", "tick"]
	if coach.is_empty() or coach.text == "" or spoiling:
		_coach.visible = false
		return
	var changed: bool = _coach_text.text != coach.text
	_coach.visible = true
	_coach_text.text = coach.text
	_coach_step.text = "%d / %d" % [coach.index + 1, coach.total]
	_coach_next.visible = coach.expect == "next"
	# 잠입 중에는 아래쪽(위로 자란다), 객잔에서는 지도 위에 띄운다
	var low: bool = _ctrl.raid != null
	_coach.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE if low else Control.PRESET_TOP_WIDE)
	_coach.grow_vertical = Control.GROW_DIRECTION_BEGIN if low else Control.GROW_DIRECTION_END
	_coach.offset_left = 50
	_coach.offset_right = -50
	if low:
		_coach.offset_bottom = -330.0 - Main.safe_bottom
		_coach.offset_top = _coach.offset_bottom
	else:
		_coach.offset_top = 610.0 + Main.safe_top
		_coach.offset_bottom = _coach.offset_top
	move_child(_coach, get_child_count() - 1)
	if changed:
		UI.pop(_coach, 1.04, 0.3)
		Sound.play("pick")


func _render_raid() -> void:
	if _ctrl.raid != null and _raid_stage == null:
		_raid_stage = RaidStage.new()
		add_child(UI.full(_raid_stage))
		_raid_stage.bind(_ctrl)
		_col.visible = false
		Fx.inst.ambient("mist")
	elif _ctrl.raid == null and _raid_stage != null:
		_raid_stage.queue_free()
		_raid_stage = null
		_col.visible = true
		Fx.inst.ambient("embers")


func _render_overlay() -> void:
	var kind := ""
	if _ctrl.tutorial_done:
		kind = "tutorial"
	elif _ctrl.game.phase == "gameOver":
		kind = "over"
	if kind == _overlay_kind:
		return
	_overlay_kind = kind
	if _overlay:
		_overlay.queue_free()
		_overlay = null
	if kind == "":
		return
	_overlay = Control.new()
	add_child(UI.full(_overlay))
	var dim := ColorRect.new()
	dim.color = Color(0.01, 0.01, 0.03, 0.88)
	_overlay.add_child(UI.full(dim))
	var col := UI.vbox(26)
	col.alignment = BoxContainer.ALIGNMENT_CENTER
	_overlay.add_child(UI.full(UI.margin(col, 70, 80, 70, 80)))
	if kind == "tutorial":
		col.add_child(Fx.kinetic("연습 끝", 220, UI.PLUM, UI.brush(), 0.1, 0.1))
		var line := UI.wrap(UI.label("이제 진짜 강호로.\n실전에서는 좌중이 훨씬 능청스럽게 허세를 부립니다. 누가 진짜를 말하는지 가려 보세요.", 34, UI.PAPER))
		line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		col.add_child(line)
		var go := UI.button("객잔으로", "primary", 44)
		go.custom_minimum_size.y = 124
		go.pressed.connect(func(): app.to_lobby())
		col.add_child(go)
		Fx.inst.burst(Vector2(size.x / 2, size.y * 0.3), {"count": 60, "shape": "petal", "colors": [UI.PLUM, Color("ffd6e4"), Color.WHITE], "speed": [200, 800], "gravity": 380.0, "life": 2.4, "size": [16, 30]})
		return
	var g: Dictionary = _ctrl.game
	var winner: Dictionary = g.players[g.winner]
	var hanja := UI.label("江 湖 第 一", 60, UI.GOLD, UI.hanja())
	hanja.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(hanja)
	col.add_child(Fx.kinetic("강호제일", 250, UI.GOLD, UI.brush(), 0.12, 0.2, 3.0))
	var holder := CenterContainer.new()
	col.add_child(holder)
	var tex: Texture2D = Cast.portrait(winner.charId, "happy") if winner.charId != null else UI.foe_tex("hero")
	var color: Color = Color(Cast.by_id(winner.charId).color) if winner.charId != null else UI.GOLD
	holder.add_child(UI.framed(tex, Vector2(460, 460), 230, color, 10))
	var who := UI.outline(UI.label(winner.name, 110, UI.PAPER, UI.brush()), 10)
	who.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(who)
	var table := UI.vbox(6)
	col.add_child(table)
	for p in g.players:
		var row := UI.label("%s — 공적 %d · 내상 %d%s" % [p.name, p.wins, p.fails, " (폐관)" if p.out else ""], 30, UI.PAPER_DIM)
		row.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		table.add_child(row)
	var again := UI.button("같은 좌중과 한 판 더", "primary", 42)
	again.custom_minimum_size.y = 120
	again.pressed.connect(func(): Fx.inst.wipe(func(): app.start_game(last_seats, false)))
	col.add_child(again)
	var leave := UI.button("객잔 문 앞으로", "ghost", 36)
	leave.pressed.connect(func(): app.to_lobby())
	col.add_child(leave)
	Fx.inst.flash(UI.GOLD, 0.6, 0.5)
	for i in 4:
		get_tree().create_timer(0.3 * i).timeout.connect(func():
			for x in [0.1, 0.9]:
				Fx.inst.burst(Vector2(size.x * x, size.y + 10), {"count": 40, "shape": "rect", "colors": [UI.GOLD, Color("fff0c2"), UI.PLUM, UI.QI], "angle": -68.0 if x < 0.5 else -112.0, "spread": 22.0, "speed": [1100, 2000], "gravity": 1500.0, "life": 2.2, "size": [10, 22]}))


# ───────────── 내가 뽑은 밀서 ─────────────

func _open_sheet(card: String) -> void:
	if _sheet:
		_sheet.queue_free()
	_sheet_card = card
	var f: Dictionary = Rules.FOES[card]
	_sheet = UI.panel(UI.box(Color(0.07, 0.05, 0.07, 0.985), 30, UI.GOLD, 4, 28))
	add_child(_sheet)
	_sheet.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	_sheet.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_sheet.offset_left = 18
	_sheet.offset_right = -18
	_sheet.offset_bottom = -14 - Main.safe_bottom
	_sheet.offset_top = _sheet.offset_bottom
	var col := UI.vbox(16)
	_sheet.add_child(col)
	var head := UI.hbox()
	col.add_child(head)
	head.add_child(UI.expand_h(UI.label("그대만 본 밀서", 50, UI.GOLD, UI.brush())))
	head.add_child(UI.label("지금 승산 %d%%" % roundi(_ctrl.odds * 100), 28, UI.PAPER_DIM, UI.bold()))

	var row := UI.hbox(24)
	col.add_child(row)
	var pic := UI.framed(UI.foe_tex(card), Vector2(300, 300), 20, UI.BLOOD if not f.tags.has("special") else UI.GOLD, 5)
	row.add_child(pic)
	var info := UI.expand_h(UI.vbox(8))
	row.add_child(info)
	info.add_child(UI.label(f.name, 76, UI.PAPER, UI.brush()))
	var chips := UI.hbox(8)
	info.add_child(chips)
	chips.add_child(UI.label(f.hanja, 30, UI.MUTED, UI.hanja()))
	for t in f.tags:
		chips.add_child(UI.chip(Rules.TAG_LABEL[t], UI.tag_color(t)))
	chips.add_child(UI.chip("강도 %s" % UI.power_label(card), UI.PAPER))
	var desc := UI.wrap(UI.label(f.desc, 28, UI.PAPER_DIM))
	# 폭을 미리 잡아 두지 않으면 첫 배치에서 한 글자씩 줄바꿈되어 창이 길어진다
	desc.custom_minimum_size.x = 620
	info.add_child(desc)

	var add := UI.button("살생부에 올린다", "primary", 44)
	add.custom_minimum_size.y = 116
	add.pressed.connect(func(): _ctrl.human_add())
	col.add_child(add)

	if Murim.can_burn(card):
		col.add_child(UI.label("또는 무공 하나를 내려놓고 이 밀서를 태운다", 28, UI.PAPER_DIM, UI.bold()))
		var grid := GridContainer.new()
		grid.columns = 3
		grid.add_theme_constant_override("h_separation", 12)
		grid.add_theme_constant_override("v_separation", 12)
		col.add_child(grid)
		for id in _ctrl.game.arts:
			var b := UI.expand_h(UI.button("", "ghost", 26))
			b.custom_minimum_size.y = 150
			var inner := UI.hbox(10)
			inner.mouse_filter = Control.MOUSE_FILTER_IGNORE
			inner.alignment = BoxContainer.ALIGNMENT_CENTER
			b.add_child(UI.full(UI.margin(inner, 10, 8, 10, 8)))
			inner.add_child(UI.framed(UI.art_tex(id), Vector2(96, 96), 12))
			var text := UI.vbox(0)
			text.alignment = BoxContainer.ALIGNMENT_CENTER
			text.mouse_filter = Control.MOUSE_FILTER_IGNORE
			inner.add_child(UI.expand_h(text))
			text.add_child(UI.label(Rules.ARTS[id].short, 28, UI.PAPER, UI.bold()))
			text.add_child(UI.label("내려놓기", 22, UI.BLOOD.lightened(0.3), UI.bold()))
			b.pressed.connect(func(): _ctrl.human_drop(id))
			grid.add_child(b)
	else:
		var note := UI.wrap(UI.label("천마의 밀서는 불에 타지 않는다. 반드시 살생부에 올려야 한다.", 30, UI.BLOOD.lightened(0.3), UI.bold()))
		note.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		note.custom_minimum_size.x = 900
		col.add_child(note)

	_sheet.modulate.a = 0.0
	_slide_sheet.call_deferred(pic, f)


func _slide_sheet(pic: Control, f: Dictionary) -> void:
	if _sheet == null:
		return
	var rest := _sheet.position.y
	_sheet.position.y = rest + 500
	var tw := _sheet.create_tween().set_parallel()
	tw.tween_property(_sheet, "modulate:a", 1.0, 0.16).set_delay(0.3)
	tw.tween_property(_sheet, "position:y", rest, 0.46).set_delay(0.3).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	# 밀서가 뒤집히며 정체가 드러난다
	pic.pivot_offset = Vector2(150, 150)
	pic.scale = Vector2(0.0, 1.0)
	pic.create_tween().tween_property(pic, "scale:x", 1.0, 0.3).set_delay(0.62).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	if f.tags.has("boss"):
		get_tree().create_timer(0.75).timeout.connect(func():
			Fx.inst.shake(14, 0.5)
			Fx.inst.flash(UI.BLOOD, 0.5, 0.45)
			Sound.play("stamp"))
	elif f.power >= 6:
		get_tree().create_timer(0.75).timeout.connect(func(): Fx.inst.shake(6, 0.3))
	if _ctrl.tutorial:
		move_child(_coach, get_child_count() - 1)


func _close_sheet() -> void:
	var s := _sheet
	_sheet = null
	_sheet_card = ""
	var tw := s.create_tween().set_parallel()
	tw.tween_property(s, "modulate:a", 0.0, 0.18)
	tw.tween_property(s, "position:y", s.position.y + 300, 0.2).set_ease(Tween.EASE_IN)
	tw.chain().tween_callback(s.queue_free)


# ───────────── 탁자 위의 연출 ─────────────

func _seat_point(seat: int) -> Vector2:
	if _seat_views.has(seat):
		return Fx.center_of(_seat_views[seat].get_meta("pic"))
	return Vector2(size.x / 2.0, size.y - 260.0)


## 패 한 장이 포물선을 그리며 날아간다
func _fly(from: Vector2, to: Vector2, on_arrive := Callable()) -> void:
	var card := _card_back(Vector2(96, 130))
	card.pivot_offset = card.size / 2.0
	Fx.inst.add_child(card)
	var mid := (from + to) / 2.0 + Vector2(0, -160)
	var move := func(t: float):
		var p := from.lerp(mid, t).lerp(mid.lerp(to, t), t)
		card.position = p - card.size / 2.0
		card.rotation = lerpf(-0.5, 0.2, t)
	move.call(0.0)
	var tw := card.create_tween()
	tw.tween_method(move, 0.0, 1.0, 0.44).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN_OUT)
	tw.tween_callback(func():
		card.queue_free()
		if on_arrive.is_valid():
			on_arrive.call())


func _on_table_fx(kind: String, seat: int, art: String) -> void:
	if not is_inside_tree():
		return
	var who: String = _ctrl.game.players[seat].name
	var at := _seat_point(seat)
	match kind:
		"round":
			Fx.inst.banner("연습 판" if _ctrl.tutorial else GameController.round_name(_ctrl.game.round), "누가 끝까지 버텨 총단의 담을 넘는가", "gold", 1.1)
			_art_info.text = "끝까지 버틴 자가 이 몸으로 들어간다. 무공을 누르면 효과가 보인다."
		"draw":
			UI.pop(_deck_stack, 0.9)
			_fly(Fx.center_of(_deck_stack), at)
		"add":
			var to := Fx.center_of(_pile_flow)
			if _pile_flow.get_child_count() > 0:
				to = Fx.center_of(_pile_flow.get_child(_pile_flow.get_child_count() - 1))
			_fly(at, to, func():
				Fx.inst.shake(4, 0.2)
				UI.pop(_pile_title, 1.25)
				Fx.inst.burst(to, {"count": 14, "shape": "glow", "colors": [Color(0.75, 0.1, 0.12, 0.8), Color(0.1, 0.1, 0.1, 0.8)], "speed": [80, 300], "gravity": 200.0, "life": 0.7, "size": [14, 30]}))
		"drop":
			Fx.inst.shake(6, 0.3)
			# 밀서가 촛불에 탄다
			Fx.inst.burst(at, {"count": 30, "shape": "glow", "colors": [Color("ffb347"), Color("ff6a3d"), Color("ffe08a")], "speed": [80, 380], "angle": -90.0, "spread": 50.0, "gravity": -260.0, "life": 1.0, "size": [10, 26]})
			if _art_tiles.has(art):
				var tile: Button = _art_tiles[art]
				UI.pop(tile, 0.8, 0.5)
				var p := Fx.center_of(tile)
				Fx.inst.burst(p, {"count": 26, "shape": "spark", "colors": [UI.QI, Color.WHITE, UI.GOLD], "speed": [260, 720], "gravity": 900.0, "life": 0.8, "size": [10, 22]})
				Fx.inst.floater(p + Vector2(0, -60), "%s 내려놓음" % Rules.ARTS[art].short, UI.BLOOD.lightened(0.25), 64)
			_art_info.text = "%s 「%s」%s 내려놓았다. 잠입객은 이제 그 무공 없이 들어간다." % [GameController.subj(who), Rules.ARTS[art].short, GameController._eul(Rules.ARTS[art].short)]
		"fold":
			Fx.inst.floater(at + Vector2(0, -40), "이만 빠지겠소", UI.PAPER_DIM, 60)
			Fx.inst.burst(at, {"count": 16, "shape": "glow", "colors": [Color(0.8, 0.85, 1.0, 0.35)], "speed": [30, 160], "gravity": -60.0, "life": 1.2, "size": [40, 90]})


func _on_chat(msg: Dictionary) -> void:
	if msg.seat < 0:
		_ticker.text = msg.text
		_ticker.modulate.a = 0.0
		_ticker.create_tween().tween_property(_ticker, "modulate:a", 1.0, 0.25)
	elif msg.seat == _ctrl.human:
		_ticker.text = "%s: %s" % [msg.name, msg.text]


func _send_chat() -> void:
	var text := _chat_edit.text
	_chat_edit.text = ""
	_chat_edit.release_focus()
	_ctrl.send_chat(text)


func _ask_leave() -> void:
	Sheets.confirm(self, "판을 접고 객잔을 나서겠소?", "나간다", func(): app.to_lobby())


## 자판이 올라오면 화면을 그만큼 밀어 올려 쪽지 칸이 가려지지 않게 한다
func _process(_delta: float) -> void:
	if _col == null:
		return
	var kb := 0.0
	if _chat_edit.has_focus():
		var win := DisplayServer.window_get_size()
		if win.y > 0:
			kb = DisplayServer.virtual_keyboard_get_height() * size.y / float(win.y)
	_col.position.y = lerpf(_col.position.y, -kb, 0.3)
