class_name Sheets
extends RefCounted
## 화면 위에 뜨는 창: 규칙 설명, 대화 기록, 확인


## 어두운 바탕 위의 창. 바깥이나 닫기를 누르면 사라진다
static func modal(title: String, body: Control, host: Control) -> Control:
	var root := Control.new()
	host.add_child(UI.full(root))
	var dim := ColorRect.new()
	dim.color = Color(0, 0, 0, 0.72)
	root.add_child(UI.full(dim))
	var close := func():
		var tw := root.create_tween()
		tw.tween_property(root, "modulate:a", 0.0, 0.16)
		tw.tween_callback(root.queue_free)
	dim.gui_input.connect(func(e):
		if e is InputEventMouseButton and e.pressed:
			close.call())

	var frame := UI.panel(UI.box(Color("141a2a"), 28, UI.GOLD.darkened(0.3), 3, 36))
	root.add_child(frame)
	frame.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	frame.offset_left = 44
	frame.offset_right = -44
	frame.offset_top = 150 + Main.safe_top
	frame.offset_bottom = -150 - Main.safe_bottom
	var col := UI.vbox(20)
	frame.add_child(col)
	var head := UI.hbox()
	col.add_child(head)
	head.add_child(UI.expand_h(UI.label(title, 84, UI.GOLD, UI.brush())))
	var x := UI.button("닫기", "ghost", 32)
	x.pressed.connect(close)
	head.add_child(x)
	var scroll := ScrollContainer.new()
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	UI.expand_v(scroll)
	col.add_child(scroll)
	UI.expand_h(body)
	scroll.add_child(body)

	root.modulate.a = 0.0
	root.create_tween().tween_property(root, "modulate:a", 1.0, 0.18)
	UI.rise_in.call_deferred(frame, 80.0, 0.4)
	return root


static func _para(text: String, size := 32, color := UI.PAPER) -> Label:
	var l := UI.wrap(UI.label(text, size, color))
	l.add_theme_constant_override("line_spacing", 8)
	return l


static func _entry(tex: Texture2D, title: String, chips: Array, desc: String) -> Control:
	var row := UI.hbox(22)
	row.add_child(UI.framed(tex, Vector2(132, 132), 18, UI.GOLD.darkened(0.4), 2))
	var col := UI.expand_h(UI.vbox(6))
	row.add_child(col)
	var head := UI.hbox(10)
	col.add_child(head)
	head.add_child(UI.label(title, 36, UI.GOLD, UI.bold()))
	for c in chips:
		head.add_child(c)
	col.add_child(_para(desc, 28, UI.PAPER_DIM))
	return row


static func rules(host: Control) -> void:
	var body := UI.vbox(22)
	body.add_child(_para("객잔에 모인 강호인들이 정탐 밀서를 뽑아 마교 총단의 살생부를 함께 쌓습니다. 마지막까지 빠지지 않은 한 사람이 남은 무공만 지니고 그 살생부대로 잠입합니다."))
	var steps := [
		"차례가 오면 밀서를 뽑거나 \"이만 빠지겠소\"(그 판에서 빠짐) 합니다.",
		"뽑은 밀서는 나만 봅니다. 살생부에 올리거나, 무공 하나를 내려놓으며 밀서를 태웁니다.",
		"천마의 밀서는 타지 않습니다. 뽑으면 반드시 살생부에 올려야 합니다.",
		"잠입은 적힌 순서대로 외원 → 내원 → 천마전. 천마는 어디 적혔든 맨 마지막에 나옵니다. 관문을 넘을 때마다 기혈 +%d." % Rules.GATE_REST,
		"막아 줄 무공이 없으면 적의 강도만큼 기혈이 깎입니다(기본 %d). 0 이하가 되면 실패." % Rules.BASE_HP,
		"중독: 독 계열에게 피해를 입으면 1 쌓이고, 이후 적을 만날 때마다 그만큼 기혈이 더 깎입니다.",
		"기세: 무공으로 적을 피해 없이 처치할 때마다 1. %d이 되면 매화검법이 터져 기혈 +%d." % [Rules.MOMENTUM_MAX, Rules.PLUM_HEAL],
		"성공하면 공적, 실패하면 내상. 공적 2개면 「강호제일」 우승, 내상 2개면 「폐관 요양」 탈락.",
	]
	for i in steps.size():
		var row := UI.hbox(16)
		var n := UI.label(str(i + 1), 44, UI.GOLD, UI.brush())
		n.custom_minimum_size.x = 44
		n.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
		row.add_child(n)
		row.add_child(UI.expand_h(_para(steps[i], 30)))
		body.add_child(row)
	body.add_child(UI.label("무공 · 보물", 64, UI.QI, UI.brush()))
	for id in Rules.ART_ORDER:
		var a: Dictionary = Rules.ARTS[id]
		body.add_child(_entry(UI.art_tex(id), a.name, [UI.label(a.hanja, 28, UI.MUTED, UI.hanja())], a.desc))
	body.add_child(UI.label("밀서", 64, UI.BLOOD.lightened(0.2), UI.brush()))
	for id in Rules.FOE_ORDER:
		var f: Dictionary = Rules.FOES[id]
		var chips := []
		for t in f.tags:
			chips.append(UI.chip(Rules.TAG_LABEL[t], UI.tag_color(t), 22))
		chips.append(UI.label("강도 %s" % UI.power_label(id), 26, UI.PAPER, UI.bold()))
		body.add_child(_entry(UI.foe_tex(id), f.name + (" ×%d" % f.count if f.count > 1 else ""), chips, f.desc))
	body.add_child(_para("기연·변수 3종(은거 기인·기관 함정·봉화)은 매 판 2장만 섞입니다.", 26, UI.MUTED))
	modal("강호의 법도", body, host)


## chat: 컨트롤러의 대화 기록
static func chat_log(host: Control, chat: Array, players: Array) -> void:
	var body := UI.vbox(14)
	for m in chat:
		if m.seat < 0:
			body.add_child(_para("· " + m.text, 26, UI.MUTED))
			continue
		var color := UI.GOLD
		var cid = players[m.seat].charId
		if cid != null:
			color = Color(Cast.by_id(cid).color)
		var row := UI.vbox(2)
		row.add_child(UI.label(m.name, 28, color, UI.bold()))
		row.add_child(_para(m.text, 30))
		body.add_child(row)
	if chat.is_empty():
		body.add_child(_para("아직 아무 말도 오가지 않았다.", 28, UI.MUTED))
	var root := modal("객잔의 말들", body, host)
	# 가장 최근 말이 보이게 끝까지 내린다
	var scroll: ScrollContainer = root.find_children("", "ScrollContainer", true, false)[0]
	scroll.get_tree().create_timer(0.05).timeout.connect(func():
		if is_instance_valid(scroll):
			scroll.scroll_vertical = 1000000)


static func confirm(host: Control, question: String, yes_text: String, on_yes: Callable) -> void:
	var root := Control.new()
	host.add_child(UI.full(root))
	var dim := ColorRect.new()
	dim.color = Color(0, 0, 0, 0.72)
	root.add_child(UI.full(dim))
	var frame := UI.panel(UI.box(Color("141a2a"), 28, UI.GOLD.darkened(0.3), 3, 44))
	frame.custom_minimum_size = Vector2(820, 0)
	var holder := CenterContainer.new()
	holder.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(UI.full(holder))
	holder.add_child(frame)
	var col := UI.vbox(36)
	frame.add_child(col)
	var q := _para(question, 38)
	q.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(q)
	var row := UI.hbox(20)
	col.add_child(row)
	var no := UI.expand_h(UI.button("아니오", "ghost"))
	var yes := UI.expand_h(UI.button(yes_text, "danger"))
	row.add_child(no)
	row.add_child(yes)
	no.pressed.connect(root.queue_free)
	yes.pressed.connect(func():
		root.queue_free()
		on_yes.call())
