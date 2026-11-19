class_name RaidStage
extends Control
## 잠입 장면. 컨트롤러가 세는 박자(raid_beat)마다 한 컷씩 터뜨린다

const STAGE_BG := {1: "outer", 2: "inner", 3: "throne"}

var _ctrl: GameController
var _events: Array
var _result: Dictionary
var _raider: Dictionary

var _bg: TextureRect
var _bg_zoom: Tween
var _hp_num: Label
var _hearts: HBoxContainer
var _poison_chip: Control
var _poison_label: Label
var _momentum: HBoxContainer
var _art_icons := {}
var _ledger: HBoxContainer
var _slots := {}
var _center: Control
var _card: Control
var _caption: Label
var _advance: Button
var _layer: Control
var _finish: Control
var _continue: Button
var _shown_hp := -1


func bind(ctrl: GameController) -> void:
	_ctrl = ctrl
	_result = ctrl.game.raid
	_events = _result.events
	_raider = ctrl.game.players[ctrl.game.raider]
	_build()
	ctrl.raid_beat.connect(_on_beat)
	ctrl.changed.connect(_render)
	_render()
	_on_beat(ctrl.raid.index, ctrl.raid.beat)


func _build() -> void:
	var black := ColorRect.new()
	black.color = Color.BLACK
	add_child(UI.full(black))
	_bg = UI.cover(UI.bg_tex("map"))
	_bg.pivot_offset = Vector2(540, 960)
	add_child(UI.full(_bg))
	var shade := TextureRect.new()
	var g := Gradient.new()
	g.offsets = PackedFloat32Array([0.0, 0.22, 0.6, 1.0])
	g.colors = PackedColorArray([Color(0, 0, 0.02, 0.9), Color(0, 0, 0.02, 0.35), Color(0, 0, 0.02, 0.45), Color(0, 0, 0.02, 0.95)])
	var gt := GradientTexture2D.new()
	gt.gradient = g
	gt.fill_to = Vector2(0, 1)
	shade.texture = gt
	shade.stretch_mode = TextureRect.STRETCH_SCALE
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(UI.full(shade))

	var col := UI.vbox(14)
	add_child(UI.full(UI.margin(col, 30, 26 + int(Main.safe_top), 30, 30 + int(Main.safe_bottom))))

	# 푸른 상태창
	var hud := UI.panel(UI.box(Color(0.04, 0.13, 0.22, 0.9), 22, UI.QI, 3, 20))
	col.add_child(hud)
	var hud_row := UI.hbox(18)
	hud.add_child(hud_row)
	var cid = _raider.charId
	var face: Texture2D = Cast.portrait(cid) if cid != null else UI.foe_tex("hero")
	var face_pic := UI.framed(face, Vector2(150, 150), 75, Color(Cast.by_id(cid).color) if cid != null else UI.GOLD, 5)
	face_pic.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	hud_row.add_child(face_pic)
	var info := UI.expand_h(UI.vbox(8))
	hud_row.add_child(info)
	var line1 := UI.hbox(14)
	info.add_child(line1)
	line1.add_child(UI.label(_raider.name, 54, UI.PAPER, UI.brush()))
	line1.add_child(UI.label("잠입객", 24, UI.QI, UI.bold()))
	line1.add_child(UI.expand_h(UI.spacer()))
	_poison_chip = UI.chip("중독 0", UI.JADE, 26)
	_poison_label = _poison_chip.get_child(0)
	line1.add_child(_poison_chip)
	var line2 := UI.hbox(12)
	info.add_child(line2)
	line2.add_child(UI.label("기혈", 28, UI.PAPER_DIM, UI.bold()))
	_hp_num = UI.label("", 64, UI.PAPER, UI.brush())
	line2.add_child(_hp_num)
	_hearts = UI.hbox(4)
	_hearts.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	line2.add_child(UI.expand_h(_hearts))
	line2.add_child(UI.label("기세", 28, UI.PAPER_DIM, UI.bold()))
	_momentum = UI.hbox(6)
	_momentum.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	line2.add_child(_momentum)
	var arts := UI.hbox(8)
	info.add_child(arts)
	for id in Rules.ART_ORDER:
		var icon := UI.framed(UI.art_tex(id), Vector2(74, 74), 12, UI.QI, 2)
		arts.add_child(icon)
		_art_icons[id] = icon

	# 살생부: 지나온 자리와 남은 자리
	_ledger = UI.hbox(6)
	_ledger.alignment = BoxContainer.ALIGNMENT_CENTER
	col.add_child(_ledger)
	var n: int = _ctrl.game.pile.size()
	var slot_w := clampf((1020.0 - 6.0 * (n - 1)) / maxi(n, 1), 40.0, 84.0)
	for slot in n:
		var p := Panel.new()
		p.custom_minimum_size = Vector2(slot_w, slot_w * 1.25)
		p.mouse_filter = Control.MOUSE_FILTER_IGNORE
		p.clip_children = CanvasItem.CLIP_CHILDREN_AND_DRAW
		p.add_theme_stylebox_override("panel", UI.box(Color("3a1418"), 8, UI.GOLD.darkened(0.3), 2))
		var q := UI.label("?", int(slot_w * 0.6), UI.GOLD.darkened(0.1), UI.brush())
		q.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		q.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		p.add_child(UI.full(q))
		_ledger.add_child(p)
		_slots[slot] = p

	_center = Control.new()
	_center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	UI.expand_v(_center)
	col.add_child(_center)

	_caption = UI.outline(UI.wrap(UI.label("", 58, UI.PAPER, UI.brush())), 12)
	_caption.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_caption.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_caption.custom_minimum_size.y = 150
	col.add_child(_caption)

	_advance = UI.button("나아간다", "primary", 46)
	_advance.custom_minimum_size.y = 130
	_advance.pressed.connect(func(): _ctrl.advance())
	col.add_child(_advance)

	_layer = Control.new()
	_layer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(UI.full(_layer))


# ───────────── 수치 ─────────────

func _render() -> void:
	if _ctrl.raid == null or not is_inside_tree():
		return
	var view: Dictionary = _ctrl.raid
	var hud := GameController.raid_hud(_events, view.index, view.beat, _result.startHp)
	var hp: int = maxi(hud.hp, 0)
	if hp != _shown_hp:
		var up := hp > _shown_hp
		_hp_num.text = str(hp)
		_hp_num.add_theme_color_override("font_color", UI.BLOOD.lightened(0.2) if hp <= 2 else UI.PAPER)
		for c in _hearts.get_children():
			c.queue_free()
		for i in hp:
			var pip := Panel.new()
			pip.custom_minimum_size = Vector2(26, 26)
			pip.add_theme_stylebox_override("panel", UI.box(UI.BLOOD.lightened(0.15), 13))
			_hearts.add_child(pip)
		if _shown_hp >= 0:
			UI.pop(_hp_num, 1.6 if up else 0.6, 0.45)
		_shown_hp = hp
	_poison_chip.visible = hud.poison > 0
	_poison_label.text = "중독 %d" % hud.poison
	for c in _momentum.get_children():
		c.queue_free()
	for i in Rules.MOMENTUM_MAX:
		var dot := Panel.new()
		dot.custom_minimum_size = Vector2(26, 26)
		dot.add_theme_stylebox_override("panel", UI.box(UI.PLUM if i < hud.momentum else Color(0, 0, 0, 0.5), 13, UI.PLUM, 2))
		_momentum.add_child(dot)
	for id in _art_icons:
		var has: bool = _ctrl.game.arts.has(id) and not (id == "sword" and hud.swordUsed)
		_art_icons[id].modulate = Color.WHITE if has else Color(0.25, 0.25, 0.3, 0.7)
	for slot in hud.cleared:
		_mark_slot(slot, hud.cleared[slot])

	_advance.visible = view.waiting and not view.finished
	if view.waiting:
		var ev = _events[view.index] if view.index >= 0 else null
		if view.beat == "intro":
			_advance.text = "총단의 담을 넘는다"
		elif ev != null and ev.type == "stage" and ev.stage == 3 and ev.empty:
			_advance.text = "옥좌를 지나간다"
		else:
			_advance.text = "나아간다"
	if _continue:
		_continue.visible = _ctrl.awaiting_continue


func _mark_slot(slot: int, how: String) -> void:
	var p: Panel = _slots[slot]
	if p.has_meta("done"):
		return
	p.set_meta("done", true)
	for c in p.get_children():
		c.queue_free()
	var card: String = _ctrl.game.pile[slot]
	var tex := UI.cover(UI.foe_tex(card))
	tex.modulate = Color(0.45, 0.45, 0.5) if how == "slain" else Color.WHITE
	p.add_child(UI.full(tex))
	var color := UI.JADE if how == "passed" else (UI.GOLD if how == "slain" else UI.BLOOD)
	p.add_theme_stylebox_override("panel", UI.box(Color.BLACK, 8, color, 3))
	if how != "passed":
		var mark := UI.outline(UI.label("斬" if how == "slain" else "亡", int(p.custom_minimum_size.x * 0.62), color, UI.hanja()), 6)
		mark.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		mark.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		p.add_child(UI.full(mark))
	UI.pop(p, 1.5)


# ───────────── 박자마다의 컷 ─────────────

func _hp_point() -> Vector2:
	return Fx.center_of(_hp_num)


func _card_point() -> Vector2:
	return Fx.center_of(_center)


func _say(text: String, color := UI.PAPER) -> void:
	_caption.text = text
	_caption.add_theme_color_override("font_color", color)
	UI.pop(_caption, 1.25, 0.35)


func _set_bg(id: String, tint := Color.WHITE) -> void:
	_bg.texture = UI.bg_tex(id)
	_bg.modulate = tint
	if _bg_zoom:
		_bg_zoom.kill()
	_bg.scale = Vector2(1.18, 1.18)
	_bg_zoom = _bg.create_tween()
	_bg_zoom.tween_property(_bg, "scale", Vector2(1.04, 1.04), 6.0).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_OUT)


func _clear_layer() -> void:
	for c in _layer.get_children():
		c.queue_free()


func _clear_card() -> void:
	if _card:
		var old := _card
		_card = null
		var tw := old.create_tween().set_parallel()
		tw.tween_property(old, "modulate:a", 0.0, 0.2)
		tw.tween_property(old, "position:x", old.position.x - 300, 0.2)
		tw.chain().tween_callback(old.queue_free)


func _on_beat(index: int, beat: String) -> void:
	if not is_inside_tree():
		return
	var ev = _events[index] if index >= 0 and index < _events.size() else null
	match beat:
		"intro":
			_beat_intro()
		"stage":
			_beat_stage(ev)
		"omen":
			_beat_omen()
		"enter":
			_beat_enter(ev)
		"tick":
			Fx.inst.flash(UI.JADE, 0.5, 0.35)
			Fx.inst.shake(6, 0.3)
			Fx.inst.floater(_hp_point() + Vector2(60, 0), "-%d" % ev.poisonTick, UI.JADE, 110)
			_say("몸에 퍼진 독이 끓는다… 기혈 -%d" % ev.poisonTick, UI.JADE)
		"resolve":
			_beat_resolve(ev)
		"plum":
			_beat_plum()
		"finish":
			_beat_finish()


func _big_title(hanja: String, name: String, color: Color, hold := 1.6) -> void:
	var box := UI.vbox(0)
	box.alignment = BoxContainer.ALIGNMENT_CENTER
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_layer.add_child(UI.full(box))
	box.add_child(Fx.kinetic(hanja, 300, color, UI.hanja(), 0.22, 0.1, 3.4))
	box.add_child(Fx.kinetic(name, 120, UI.PAPER, UI.brush(), 0.06, 0.7))
	var tw := box.create_tween()
	tw.tween_interval(hold)
	tw.tween_property(box, "modulate:a", 0.0, 0.35)
	tw.tween_callback(box.queue_free)


func _beat_intro() -> void:
	_set_bg("map", Color(0.7, 0.7, 0.8))
	Fx.inst.flash(Color.BLACK, 0.9, 1.0)
	Fx.inst.slash(size / 2.0, -28.0, Color.WHITE, 2400.0, 16.0)
	_big_title("潛入", "잠입 개시", UI.GOLD, 2.0)
	_say("살생부 %d장. 무공 %d가지." % [_ctrl.game.pile.size(), _ctrl.game.arts.size()], UI.PAPER_DIM)


func _beat_stage(ev: Dictionary) -> void:
	_clear_card()
	_clear_layer()
	var st: Dictionary = Rules.STAGES[ev.stage - 1]
	_set_bg(STAGE_BG[ev.stage], Color(1.0, 0.75, 0.75) if ev.stage == 3 else Color.WHITE)
	Fx.inst.flash(Color.BLACK, 0.7, 1.0)
	Fx.inst.shake(8, 0.4)
	var empty_throne: bool = ev.stage == 3 and ev.empty
	_big_title(st.hanja, "옥좌는 비어 있었다" if empty_throne else st.name, UI.BLOOD.lightened(0.15) if ev.stage == 3 else UI.GOLD, 1.5)
	if ev.rest > 0:
		_say("운기조식. 기혈 +%d" % ev.rest, UI.JADE)
		get_tree().create_timer(0.5).timeout.connect(func():
			Fx.inst.floater(_hp_point() + Vector2(60, 0), "+%d" % ev.rest, UI.JADE, 110)
			Fx.inst.burst(_hp_point(), {"count": 18, "shape": "glow", "colors": [UI.JADE, Color.WHITE], "speed": [60, 260], "gravity": -240.0, "life": 1.0, "size": [10, 22]}))
	else:
		_say("%s에 발을 들인다" % st.name, UI.PAPER_DIM)


## 천마 강림: 화면 전체가 두 글자로 덮인다
func _beat_omen() -> void:
	_clear_card()
	_clear_layer()
	_caption.text = ""
	var dark := ColorRect.new()
	dark.color = Color(0.03, 0.0, 0.0, 0.0)
	dark.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_layer.add_child(UI.full(dark))
	dark.create_tween().tween_property(dark, "color:a", 0.96, 0.9)
	Fx.inst.shake(5, 1.2)
	var stamps := ["天", "魔"]
	for i in 2:
		get_tree().create_timer(1.2 + i * 1.2).timeout.connect(func():
			if not is_instance_valid(dark):
				return
			var l := UI.outline(UI.label(stamps[i], 620, UI.BLOOD, UI.hanja()), 26, Color(0.25, 0, 0))
			_layer.add_child(l)
			l.position = Vector2(size.x / 2.0 - 310, size.y * (0.14 + i * 0.36))
			l.pivot_offset = l.get_minimum_size() / 2.0
			l.scale = Vector2(4, 4)
			l.modulate.a = 0.0
			var tw := l.create_tween().set_parallel()
			tw.tween_property(l, "scale", Vector2.ONE, 0.2).set_ease(Tween.EASE_IN)
			tw.tween_property(l, "modulate:a", 1.0, 0.1)
			get_tree().create_timer(0.2).timeout.connect(func():
				Fx.inst.shake(34, 0.7)
				Fx.inst.flash(UI.BLOOD, 0.5, 0.6)
				Fx.inst.hit_stop(0.12)
				Fx.inst.burst(Fx.center_of(l), {"count": 50, "shape": "spark", "colors": [UI.BLOOD, Color("ff8a6a"), Color.BLACK], "speed": [400, 1500], "gravity": 500.0, "life": 1.1, "size": [14, 34]})))
	get_tree().create_timer(4.2).timeout.connect(func():
		if is_instance_valid(dark):
			var sub := UI.outline(UI.wrap(UI.label("「감히… 본좌의 옥좌를 넘보느냐.」", 60, UI.PAPER, UI.brush())), 12)
			sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			_layer.add_child(sub)
			sub.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
			sub.offset_top = -420
			sub.offset_bottom = -300
			sub.modulate.a = 0.0
			sub.create_tween().tween_property(sub, "modulate:a", 1.0, 0.6))


func _make_card(ev: Dictionary) -> Control:
	var f: Dictionary = Rules.FOES[ev.card]
	var boss: bool = ev.card == "cheonma"
	var side := minf(_center.size.x - 80.0, _center.size.y - 150.0)
	side = clampf(side, 420.0, 860.0)
	var root := Control.new()
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.size = Vector2(side, side + 130)
	root.pivot_offset = root.size / 2.0
	var special: bool = f.tags.has("special")
	var color := UI.GOLD if special else (UI.BLOOD if boss else Color("d9d2c4"))
	var pic := UI.framed(UI.foe_tex(ev.card), Vector2(side, side), 26, color, 8)
	pic.name = "Pic"
	root.add_child(pic)
	var power := UI.panel(UI.box(Color(0.5, 0.05, 0.08, 0.95) if not special else Color(0.4, 0.3, 0.05, 0.95), 20, color, 4, 14))
	power.position = Vector2(20, 20)
	root.add_child(power)
	var power_text := "기연" if ev.outcome == "boon" else ("경보" if ev.outcome == "alarm" else "강도 %d" % ev.power)
	power.add_child(UI.label(power_text, 46, UI.PAPER, UI.brush()))
	var hanja := UI.outline(UI.label(f.hanja, 54, color, UI.hanja()), 10)
	hanja.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	hanja.position = Vector2(20, 22)
	hanja.size = Vector2(side - 44, 70)
	root.add_child(hanja)
	var plate := UI.vbox(2)
	plate.position = Vector2(0, side + 6)
	plate.size = Vector2(side, 120)
	root.add_child(plate)
	var name_label := UI.outline(UI.label(f.name, 92, UI.PAPER, UI.brush()), 12)
	name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	plate.add_child(name_label)
	var chips := UI.hbox(8)
	chips.alignment = BoxContainer.ALIGNMENT_CENTER
	plate.add_child(chips)
	for t in f.tags:
		chips.add_child(UI.chip(Rules.TAG_LABEL[t], UI.tag_color(t), 26))
	return root


func _beat_enter(ev: Dictionary) -> void:
	_clear_layer()
	_clear_card()
	var f: Dictionary = Rules.FOES[ev.card]
	_card = _make_card(ev)
	_center.add_child(_card)
	var rest: Vector2 = (_center.size - _card.size) / 2.0
	_card.position = rest + Vector2(900, 0)
	_card.rotation_degrees = 14
	var tw := _card.create_tween().set_parallel()
	tw.tween_property(_card, "position", rest, 0.42).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(_card, "rotation_degrees", -1.5, 0.5).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	var boss: bool = ev.card == "cheonma"
	get_tree().create_timer(0.3).timeout.connect(func(): Fx.inst.shake(22 if boss else 9, 0.5 if boss else 0.3))
	if boss:
		Fx.inst.flash(UI.BLOOD, 0.6, 0.5)
		_say("천마가 옥좌에서 일어선다", UI.BLOOD.lightened(0.25))
	elif ev.outcome == "boon" or ev.outcome == "alarm" or ev.card == "trap":
		_say("%s!" % f.name, UI.GOLD)
	else:
		_say("%s 출현!" % f.name)
	# 살생부에서 지금 자리를 밝힌다
	var slot: Panel = _slots[ev.slot]
	slot.add_theme_stylebox_override("panel", UI.box(Color("5a1c22"), 8, Color.WHITE, 4))
	UI.pop(slot, 1.4)


func _cut_in(tex_id: String, color: Color, seconds: float) -> void:
	var strip := Panel.new()
	strip.clip_children = CanvasItem.CLIP_CHILDREN_AND_DRAW
	strip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	strip.add_theme_stylebox_override("panel", UI.box(Color.BLACK, 0))
	strip.size = Vector2(size.x + 200, 520)
	strip.position = Vector2(-100, size.y * 0.3)
	strip.rotation_degrees = -5
	strip.pivot_offset = strip.size / 2.0
	_layer.add_child(strip)
	var art := UI.cover(UI.bg_tex(tex_id))
	strip.add_child(UI.full(art))
	art.pivot_offset = Vector2(600, 260)
	art.scale = Vector2(1.2, 1.2)
	art.create_tween().tween_property(art, "scale", Vector2(1.05, 1.05), seconds)
	for y in [0.0, 508.0]:
		var edge := ColorRect.new()
		edge.color = color
		edge.size = Vector2(strip.size.x, 12)
		edge.position = Vector2(0, y)
		strip.add_child(edge)
	strip.scale = Vector2(1, 0)
	var tw := strip.create_tween()
	tw.tween_property(strip, "scale:y", 1.0, 0.16).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_interval(seconds - 0.3)
	tw.tween_property(strip, "scale:y", 0.0, 0.12)
	tw.tween_callback(strip.queue_free)


func _kill_card(mark: String, color: Color) -> void:
	if _card == null:
		return
	var card := _card
	var pic: Control = card.get_node("Pic")
	pic.create_tween().tween_property(pic, "modulate", Color(0.35, 0.35, 0.4), 0.3)
	var l := UI.outline(UI.label(mark, 420, color, UI.hanja()), 20)
	card.add_child(l)
	l.position = (pic.size - l.get_minimum_size()) / 2.0
	l.pivot_offset = l.get_minimum_size() / 2.0
	l.scale = Vector2(3, 3)
	l.rotation_degrees = -12
	l.create_tween().tween_property(l, "scale", Vector2.ONE, 0.16).set_ease(Tween.EASE_IN)
	card.create_tween().tween_property(card, "rotation_degrees", 5.0, 0.5).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func _beat_resolve(ev: Dictionary) -> void:
	var f: Dictionary = Rules.FOES[ev.card]
	var at := _card_point()
	match ev.outcome:
		"slain":
			if ev.art == "sword":
				# 1초 동안 검이 울다가 화면을 가른다 (소리와 같은 길이)
				_cut_in("cut-sword", UI.QI, 1.0)
				_say("이기어검 —", UI.QI)
				get_tree().create_timer(1.0).timeout.connect(func():
					Fx.inst.hit_stop(0.14)
					Fx.inst.flash(Color.WHITE, 0.5, 0.95)
					Fx.inst.slash(at, -22.0, Color.WHITE, 2600.0, 26.0)
					Fx.inst.slash(at, -22.0, UI.QI, 2600.0, 60.0)
					Fx.inst.shake(30, 0.7)
					Fx.inst.burst(at, {"count": 70, "shape": "spark", "colors": [UI.QI, Color.WHITE], "speed": [500, 1800], "gravity": 300.0, "life": 0.9, "size": [14, 36]})
					_kill_card("斬", UI.QI)
					_say("이기어검 — %s, 일검에 베었다" % f.name, UI.QI))
			elif ev.art == "staff":
				for i in 4:
					get_tree().create_timer(i * 0.08).timeout.connect(func():
						Fx.inst.slash(at + Vector2(randf_range(-160, 160), randf_range(-200, 200)), randf_range(-70, 70), Color("ffd98a"), 900.0, 18.0)
						Fx.inst.shake(10, 0.12))
				get_tree().create_timer(0.34).timeout.connect(func():
					Fx.inst.hit_stop(0.08)
					Fx.inst.flash(UI.GOLD, 0.3, 0.5)
					Fx.inst.burst(at, {"count": 40, "shape": "spark", "colors": [UI.GOLD, Color.WHITE], "speed": [400, 1300], "gravity": 600.0, "life": 0.8, "size": [12, 28]})
					_kill_card("斬", UI.GOLD))
				_say("타구봉법! %s, 봉 끝에 쓸려 나갔다" % f.name, UI.GOLD)
			else:
				for i in 3:
					get_tree().create_timer(i * 0.07).timeout.connect(func():
						Fx.inst.burst(at + Vector2(randf_range(-220, 220), randf_range(-220, 220)), {"count": 12, "shape": "spark", "colors": [Color("d9c8ff"), Color.WHITE], "speed": [400, 1100], "gravity": 400.0, "life": 0.6, "size": [12, 26]}))
				Fx.inst.flash(Color("b79cff"), 0.3, 0.4)
				Fx.inst.shake(8, 0.3)
				_kill_card("斬", Color("b79cff"))
				_say("천잠보의가 함정의 살을 모두 튕겨 냈다" if ev.card == "trap" else "천잠보의가 %s의 암기를 튕겨 냈다" % f.name, Color("d9c8ff"))
		"hit":
			_strike(at, false)
			Fx.inst.floater(_hp_point() + Vector2(60, 0), "-%d" % ev.damage, UI.BLOOD.lightened(0.2), 130)
			_say("%d의 피해를 입고 돌파%s" % [ev.damage, " · 중독!" if ev.poisoned else ""], UI.BLOOD.lightened(0.3))
			if ev.poisoned:
				get_tree().create_timer(0.45).timeout.connect(func():
					Fx.inst.flash(UI.JADE, 0.4, 0.25)
					UI.pop(_poison_chip, 1.8))
		"graze":
			Fx.inst.flash(UI.QI, 0.25, 0.3)
			Fx.inst.shake(5, 0.2)
			Fx.inst.burst(at, {"count": 24, "shape": "spark", "colors": [UI.QI, Color.WHITE], "speed": [300, 900], "gravity": 400.0, "life": 0.6, "size": [10, 24]})
			_say("함정은 헛돌았다. 피해 없음" if ev.card == "trap" else "%s의 일격을 흘려 냈다. 피해 없음" % f.name, UI.QI)
		"boon":
			Fx.inst.flash(UI.GOLD, 0.5, 0.35)
			Fx.inst.burst(at, {"count": 40, "shape": "glow", "colors": [UI.GOLD, Color.WHITE, UI.JADE], "speed": [80, 420], "gravity": -300.0, "life": 1.4, "size": [12, 30]})
			Fx.inst.floater(_hp_point() + Vector2(60, 0), "+2", UI.JADE, 130)
			_say("은거 기인이 혈도를 짚어 주었다. 기혈 +2", UI.GOLD)
		"alarm":
			for i in 3:
				get_tree().create_timer(i * 0.3).timeout.connect(func():
					Fx.inst.flash(Color("ff5a1f"), 0.28, 0.4)
					Fx.inst.shake(8, 0.2))
			Fx.inst.burst(at + Vector2(0, -200), {"count": 40, "shape": "glow", "colors": [Color("ff8a3d"), Color("ffcf6a"), Color("d8343a")], "speed": [100, 500], "angle": -90.0, "spread": 40.0, "gravity": -400.0, "life": 1.3, "size": [16, 40]})
			_say("봉화가 올랐다! 이후 모든 적의 강도 +1", Color("ff8a3d"))
		"down":
			_strike(at, true)
			if ev.damage > 0:
				Fx.inst.floater(_hp_point() + Vector2(60, 0), "-%d" % ev.damage, UI.BLOOD, 150)
			_say("독이 심장에 닿았다…" if ev.byPoison else "%s에게 쓰러졌다…" % f.name, UI.BLOOD)
			_bg.create_tween().tween_property(_bg, "modulate", Color(0.45, 0.1, 0.1), 1.0)


## 적의 일격이 들어온다
func _strike(at: Vector2, heavy: bool) -> void:
	Fx.inst.slash(at, 35.0, UI.BLOOD.lightened(0.2), 2200.0, 30.0 if heavy else 18.0)
	Fx.inst.hit_stop(0.16 if heavy else 0.09)
	Fx.inst.shake(34 if heavy else 18, 0.8 if heavy else 0.45)
	Fx.inst.flash(UI.BLOOD, 0.7 if heavy else 0.35, 0.65 if heavy else 0.45)
	Fx.inst.burst(_hp_point(), {"count": 60 if heavy else 28, "shape": "spark", "colors": [UI.BLOOD, Color("ff8a6a"), Color("7a0f14")], "speed": [300, 1300], "gravity": 900.0, "life": 0.9, "size": [10, 28]})
	if _card:
		var card := _card
		card.scale = Vector2(1.25, 1.25)
		card.create_tween().tween_property(card, "scale", Vector2.ONE, 0.4).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func _beat_plum() -> void:
	_cut_in("cut-plum", UI.PLUM, 1.5)
	Fx.inst.banner("매화검법", "기세 충만 · 기혈 +%d" % Rules.PLUM_HEAL, "plum", 1.1)
	Fx.inst.flash(UI.PLUM, 0.5, 0.4)
	for i in 5:
		get_tree().create_timer(i * 0.14).timeout.connect(func():
			Fx.inst.burst(Vector2(randf_range(120, size.x - 120), randf_range(size.y * 0.25, size.y * 0.65)), {"count": 22, "shape": "petal", "colors": [UI.PLUM, Color("ffd6e4"), Color.WHITE], "speed": [200, 800], "gravity": 320.0, "life": 1.8, "size": [16, 32]}))
	Fx.inst.floater(_hp_point() + Vector2(60, 0), "+%d" % Rules.PLUM_HEAL, UI.PLUM, 130)
	_say("기세 충만 — 매화검법! 기혈 +%d" % Rules.PLUM_HEAL, UI.PLUM)


func _beat_finish() -> void:
	var win: bool = _result.success
	_clear_card()
	_clear_layer()
	_finish = Control.new()
	add_child(UI.full(_finish))
	var ink := ColorRect.new()
	ink.color = Color(0.02, 0.01, 0.01, 0.0)
	_finish.add_child(UI.full(ink))
	ink.create_tween().tween_property(ink, "color:a", 0.9, 0.4)
	var col := UI.vbox(18)
	col.alignment = BoxContainer.ALIGNMENT_CENTER
	_finish.add_child(UI.full(UI.margin(col, 60, 60, 60, 60)))
	var color := UI.GOLD if win else UI.BLOOD
	col.add_child(Fx.kinetic("成功" if win else "失敗", 440, color, UI.hanja(), 0.26, 0.2, 4.0))
	col.add_child(Fx.kinetic("잠입 성공" if win else "잠입 실패", 150, UI.PAPER, UI.brush(), 0.07, 0.8))
	var last = null
	for e in _events:
		if e.type == "foe":
			last = e
	var line: String
	if win:
		line = "%s, 기혈 %d을 남기고 살아 돌아왔다. 공적 +1" % [_raider.name, _result.finalHp]
	else:
		var by := "총단의 어둠"
		if last != null:
			by = "몸에 퍼진 독" if last.byPoison else Rules.FOES[last.card].name
		line = "%s, %s에 쓰러졌다. 내상 +1" % [_raider.name, by]
	var summary := UI.wrap(UI.label(line, 36, UI.PAPER_DIM))
	summary.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(summary)
	col.add_child(UI.spacer(30))
	_continue = UI.button("계속", "primary", 48)
	_continue.custom_minimum_size.y = 130
	_continue.visible = _ctrl.awaiting_continue
	_continue.pressed.connect(func(): _ctrl.advance())
	col.add_child(_continue)
	# 두 글자가 내려앉는 순간마다 화면이 운다 (도장 소리와 같은 박자)
	for t in [0.43, 0.69]:
		get_tree().create_timer(t).timeout.connect(func():
			Fx.inst.shake(22, 0.35)
			Fx.inst.flash(color, 0.3, 0.4))
	if win:
		get_tree().create_timer(0.9).timeout.connect(func():
			for x in [0.12, 0.88]:
				Fx.inst.burst(Vector2(size.x * x, size.y + 10), {"count": 46, "shape": "rect", "colors": [UI.GOLD, Color("fff0c2"), UI.PLUM], "angle": -70.0 if x < 0.5 else -110.0, "spread": 20.0, "speed": [1100, 2000], "gravity": 1500.0, "life": 2.2, "size": [10, 22]}))
