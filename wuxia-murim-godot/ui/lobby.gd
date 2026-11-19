class_name Lobby
extends Control
## 객잔 문 앞. 이름을 적고 함께 앉을 강호인을 고른다

signal start_requested(seats: Array)
signal tutorial_requested(player_name: String)

const MAX_AI := 3

var app: Node

var _picked: Array[String] = []
var _cards := {}
var _name_edit: LineEdit
var _start: Button
var _quote: Label
var _bg: TextureRect


func _ready() -> void:
	_bg = UI.cover(UI.bg_tex("lobby"))
	add_child(UI.full(_bg))
	# 그림이 숨 쉬듯 천천히 밀려난다
	_bg.pivot_offset = Vector2(540, 960)
	var drift := _bg.create_tween().set_loops()
	drift.tween_property(_bg, "scale", Vector2(1.08, 1.08), 9.0).set_trans(Tween.TRANS_SINE)
	drift.tween_property(_bg, "scale", Vector2.ONE, 9.0).set_trans(Tween.TRANS_SINE)

	var shade := TextureRect.new()
	var g := Gradient.new()
	g.offsets = PackedFloat32Array([0.0, 0.3, 0.62, 1.0])
	g.colors = PackedColorArray([Color(0.02, 0.02, 0.05, 0.55), Color(0.02, 0.02, 0.05, 0.25), Color(0.02, 0.02, 0.05, 0.86), Color(0.02, 0.02, 0.05, 0.97)])
	var gt := GradientTexture2D.new()
	gt.gradient = g
	gt.fill_from = Vector2(0, 0)
	gt.fill_to = Vector2(0, 1)
	shade.texture = gt
	shade.stretch_mode = TextureRect.STRETCH_SCALE
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(UI.full(shade))

	var col := UI.vbox(18)
	col.alignment = BoxContainer.ALIGNMENT_END
	add_child(UI.full(UI.margin(col, 48, 60 + int(Main.safe_top), 48, 56 + int(Main.safe_bottom))))

	var top := UI.expand_v(UI.vbox(-46))
	top.alignment = BoxContainer.ALIGNMENT_CENTER
	col.add_child(top)
	var hanja := UI.label("魔 敎 總 壇 潛 入", 44, UI.GOLD, UI.hanja())
	hanja.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	top.add_child(hanja)
	top.add_child(Fx.kinetic("마교 총단", 190, UI.PAPER, UI.brush(), 0.09, 0.25, 2.8))
	top.add_child(Fx.kinetic("잠입", 240, UI.BLOOD, UI.brush(), 0.14, 0.75, 3.2))
	var tag := UI.wrap(UI.label("객잔 매화루의 밤. 허세는 술보다 빨리 돈다 —\n끝까지 버틴 한 사람이 총단의 담을 넘는다.", 32, UI.PAPER_DIM))
	tag.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	top.add_child(UI.spacer(16))
	top.add_child(tag)

	_name_edit = LineEdit.new()
	_name_edit.placeholder_text = "그대의 이름 (비우면 '나')"
	_name_edit.max_length = 8
	_name_edit.text = app.setting("name", "")
	_name_edit.alignment = HORIZONTAL_ALIGNMENT_CENTER
	_name_edit.add_theme_font_size_override("font_size", 38)
	_name_edit.add_theme_stylebox_override("normal", UI.box(Color(0, 0, 0, 0.5), 16, Color(1, 1, 1, 0.2), 2, 20))
	_name_edit.add_theme_stylebox_override("focus", UI.box(Color(0, 0, 0, 0.6), 16, UI.GOLD, 2, 20))
	_name_edit.add_theme_color_override("font_color", UI.PAPER)
	_name_edit.add_theme_color_override("font_placeholder_color", UI.MUTED)
	col.add_child(_name_edit)

	col.add_child(UI.label("함께 앉을 강호인 (1~3명)", 30, UI.GOLD, UI.bold()))
	var grid := GridContainer.new()
	grid.columns = 3
	grid.add_theme_constant_override("h_separation", 18)
	grid.add_theme_constant_override("v_separation", 18)
	col.add_child(grid)
	for c in Cast.LIST:
		var card := _make_card(c)
		grid.add_child(card)
		_cards[c.id] = card

	_quote = UI.wrap(UI.label("", 30, UI.PAPER))
	_quote.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_quote.custom_minimum_size.y = 76
	_quote.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	col.add_child(_quote)

	_start = UI.button("객잔에 들어선다", "primary", 48)
	_start.custom_minimum_size.y = 118
	_start.pressed.connect(_on_start)
	col.add_child(_start)

	var row := UI.hbox(16)
	col.add_child(row)
	var first_visit: bool = not app.setting("tutorial_seen", false)
	var tut := UI.expand_h(UI.button("연습 판" + (" (처음이라면)" if first_visit else ""), "qi" if first_visit else "ghost", 34))
	tut.pressed.connect(func():
		_save_name()
		tutorial_requested.emit(_my_name()))
	row.add_child(tut)
	var law := UI.expand_h(UI.button("강호의 법도", "ghost", 34))
	law.pressed.connect(func(): Sheets.rules(self))
	row.add_child(law)
	var mute := UI.button("", "ghost", 34)
	mute.custom_minimum_size.x = 190
	var label_mute := func(): mute.text = "소리 끔" if Sound.muted else "소리 켬"
	label_mute.call()
	mute.pressed.connect(func():
		Sound.set_muted(not Sound.muted)
		app.save_setting("muted", Sound.muted)
		label_mute.call())
	row.add_child(mute)

	_refresh()


func _make_card(c: Dictionary) -> Button:
	var b := Button.new()
	b.focus_mode = Control.FOCUS_NONE
	b.custom_minimum_size = Vector2(316, 256)
	b.clip_contents = true
	for state in ["normal", "hover", "pressed", "focus"]:
		b.add_theme_stylebox_override(state, UI.box(Color(0, 0, 0, 0.5), 22))
	var pic := UI.framed(Cast.portrait(c.id), Vector2(316, 256), 22)
	pic.name = "Pic"
	b.add_child(UI.full(pic))
	var shade := ColorRect.new()
	shade.name = "Shade"
	shade.color = Color(0.02, 0.02, 0.05, 0.55)
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(UI.full(shade))
	var plate := UI.vbox(0)
	plate.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(plate)
	plate.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	plate.offset_top = -104
	plate.offset_bottom = -8
	var name_label := UI.outline(UI.label(c.name, 50, UI.PAPER, UI.brush()), 10)
	name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	plate.add_child(name_label)
	var title := UI.outline(UI.label("%s · %s" % [c.title, c.hanja], 22, Color(c.color), UI.bold()), 8)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	plate.add_child(title)
	var ring := Panel.new()
	ring.name = "Ring"
	ring.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ring.add_theme_stylebox_override("panel", UI.box(Color.TRANSPARENT, 22, Color(c.color), 6))
	b.add_child(UI.full(ring))
	b.pressed.connect(func(): _toggle(c.id))
	return b


func _toggle(id: String) -> void:
	if _picked.has(id):
		_picked.erase(id)
	elif _picked.size() >= MAX_AI:
		Fx.inst.shake(8, 0.2)
		_quote.text = "탁자에는 넷까지만 앉을 수 있소."
		return
	else:
		_picked.append(id)
		var c := Cast.by_id(id)
		_quote.text = "「%s」 %s" % [c.sect, c.tagline]
		Sound.play("pick")
		UI.pop(_cards[id], 1.1)
		Fx.inst.burst(Fx.center_of(_cards[id]), {"count": 16, "colors": [Color(c.color), Color.WHITE], "shape": "spark", "speed": [200, 520], "gravity": 300.0, "life": 0.6, "size": [10, 20]})
	_refresh()


func _refresh() -> void:
	for id in _cards:
		var on := _picked.has(id)
		var card: Button = _cards[id]
		card.get_node("Ring").visible = on
		card.get_node("Shade").visible = not on
	_start.disabled = _picked.is_empty()
	_start.text = "객잔에 들어선다" if not _picked.is_empty() else "함께 앉을 강호인을 고르시오"
	if _picked.is_empty() and _quote.text == "":
		_quote.text = "누구와 술잔을 기울이겠소?"


func _my_name() -> String:
	var n := _name_edit.text.strip_edges().left(8)
	return n if n != "" else "나"


func _save_name() -> void:
	app.save_setting("name", _name_edit.text.strip_edges().left(8))


func _on_start() -> void:
	if _picked.is_empty():
		return
	_save_name()
	var seats := [{"name": _my_name(), "charId": null}]
	for id in _picked:
		seats.append({"name": Cast.by_id(id).name, "charId": id})
	Sound.play("unsheathe")
	start_requested.emit(seats)
