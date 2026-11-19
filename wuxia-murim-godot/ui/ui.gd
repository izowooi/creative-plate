class_name UI
extends RefCounted
## 화면 공통 재료: 색, 글꼴, 자주 쓰는 컨트롤 조립

const INK := Color("0b0d14")
const NIGHT := Color("121624")
const PAPER := Color("efe4cc")
const PAPER_DIM := Color("b9ab8e")
const GOLD := Color("e8c27a")
const BLOOD := Color("d8343a")
const QI := Color("5cc8ff")
const QI_DEEP := Color("0e2a44")
const JADE := Color("7dffb0")
const PLUM := Color("ff7fa8")
const MUTED := Color("8a90a3")

static var _brush: Font
static var _hanja: Font
static var _body: Font
static var _bold: Font
static var _glow: Texture2D


static func _system(names: Array, weight: int) -> SystemFont:
	var f := SystemFont.new()
	f.font_names = PackedStringArray(names)
	f.font_weight = weight
	f.allow_system_fallback = true
	return f


## 본문. 기기에 깔린 한글 글꼴을 쓴다
static func body() -> Font:
	if _body == null:
		_body = _system(["Apple SD Gothic Neo", "Noto Sans CJK KR", "Noto Sans KR", "sans-serif"], 500)
	return _body


static func bold() -> Font:
	if _bold == null:
		_bold = _system(["Apple SD Gothic Neo", "Noto Sans CJK KR", "Noto Sans KR", "sans-serif"], 800)
	return _bold


## 붓글씨 한글 (제목, 외침)
static func brush() -> Font:
	if _brush == null:
		var f: FontFile = load("res://assets/fonts/EastSeaDokdo-Regular.ttf")
		f.fallbacks = [hanja()]
		_brush = f
	return _brush


## 붓글씨 한자
static func hanja() -> Font:
	if _hanja == null:
		var f: FontFile = load("res://assets/fonts/YujiBoku-Regular.ttf")
		f.fallbacks = [bold()]
		_hanja = f
	return _hanja


static func label(text: String, size: int, color := PAPER, font: Font = null) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	if font:
		l.add_theme_font_override("font", font)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


static func wrap(l: Label) -> Label:
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return l


static func outline(l: Label, size := 8, color := Color(0, 0, 0, 0.85)) -> Label:
	l.add_theme_constant_override("outline_size", size)
	l.add_theme_color_override("font_outline_color", color)
	return l


static func box(bg: Color, radius := 18, border := Color.TRANSPARENT, border_width := 0, pad := 0) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.set_corner_radius_all(radius)
	s.border_color = border
	s.set_border_width_all(border_width)
	s.set_content_margin_all(pad)
	s.anti_aliasing_size = 1.2
	return s


static func panel(style: StyleBox) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", style)
	return p


## kind: primary(금빛) | danger(붉은) | ghost(테두리만) | qi(푸른)
static func button(text: String, kind := "primary", size := 40) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_override("font", bold())
	b.add_theme_font_size_override("font_size", size)
	var base := GOLD
	var fg := INK
	match kind:
		"danger":
			base = Color("7a1c22")
			fg = PAPER
		"ghost":
			base = Color(1, 1, 1, 0.06)
			fg = PAPER
		"qi":
			base = Color("1d5f8f")
			fg = Color.WHITE
	for state in ["normal", "hover", "pressed", "disabled"]:
		var s := box(base, 16, Color(1, 1, 1, 0.22) if kind == "ghost" else base.lightened(0.25), 2, 22)
		if state == "pressed":
			s.bg_color = base.darkened(0.25)
		elif state == "disabled":
			s.bg_color = Color(base.r, base.g, base.b, base.a * 0.28)
			s.border_color = Color(1, 1, 1, 0.08)
		b.add_theme_stylebox_override(state, s)
	for c in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		b.add_theme_color_override(c, fg)
	b.add_theme_color_override("font_disabled_color", Color(fg.r, fg.g, fg.b, 0.4))
	b.pressed.connect(func(): Sound.play("click"))
	return b


## 화면을 꽉 채우는 그림 (넘치는 쪽은 잘린다)
static func cover(tex: Texture2D) -> TextureRect:
	var t := TextureRect.new()
	t.texture = tex
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return t


## 모서리가 둥근 그림. radius가 크면 원이 된다
static func framed(tex: Texture2D, size: Vector2, radius: int, ring := Color.TRANSPARENT, ring_width := 0) -> Panel:
	var p := Panel.new()
	p.custom_minimum_size = size
	p.size = size
	p.clip_children = CanvasItem.CLIP_CHILDREN_AND_DRAW
	p.add_theme_stylebox_override("panel", box(Color.BLACK, radius))
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var t := cover(tex)
	t.name = "Tex"
	t.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	p.add_child(t)
	if ring_width > 0:
		var r := Panel.new()
		r.name = "Ring"
		r.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		r.add_theme_stylebox_override("panel", box(Color.TRANSPARENT, radius, ring, ring_width))
		r.mouse_filter = Control.MOUSE_FILTER_IGNORE
		p.add_child(r)
	return p


static func full(c: Control) -> Control:
	c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	return c


static func spacer(h := 0, w := 0) -> Control:
	var c := Control.new()
	c.custom_minimum_size = Vector2(w, h)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c


static func expand_h(c: Control) -> Control:
	c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return c


static func expand_v(c: Control) -> Control:
	c.size_flags_vertical = Control.SIZE_EXPAND_FILL
	return c


static func vbox(sep := 12) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", sep)
	return v


static func hbox(sep := 12) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", sep)
	return h


static func margin(child: Control, l: int, t: int, r: int, b: int) -> MarginContainer:
	var m := MarginContainer.new()
	m.add_theme_constant_override("margin_left", l)
	m.add_theme_constant_override("margin_top", t)
	m.add_theme_constant_override("margin_right", r)
	m.add_theme_constant_override("margin_bottom", b)
	m.add_child(child)
	return m


static func center_pivot(c: Control) -> void:
	c.pivot_offset = c.size / 2.0


## 작게 튀어 올랐다 제자리로 (스프링)
static func pop(c: Control, from := 1.18, seconds := 0.38) -> void:
	if not c.is_inside_tree():
		return
	center_pivot(c)
	c.scale = Vector2(from, from)
	var tw := c.create_tween().set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(c, "scale", Vector2.ONE, seconds)


static func rise_in(c: Control, dy := 60.0, seconds := 0.42, delay := 0.0) -> void:
	c.modulate.a = 0.0
	var tw := c.create_tween().set_parallel()
	tw.tween_property(c, "modulate:a", 1.0, seconds * 0.7).set_delay(delay)
	tw.tween_property(c, "position:y", c.position.y, seconds).from(c.position.y + dy).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT).set_delay(delay)


## 부드러운 빛 덩어리 (입자, 후광)
static func glow() -> Texture2D:
	if _glow == null:
		var g := Gradient.new()
		g.set_color(0, Color(1, 1, 1, 1))
		g.set_color(1, Color(1, 1, 1, 0))
		var t := GradientTexture2D.new()
		t.gradient = g
		t.fill = GradientTexture2D.FILL_RADIAL
		t.fill_from = Vector2(0.5, 0.5)
		t.fill_to = Vector2(1.0, 0.5)
		t.width = 64
		t.height = 64
		_glow = t
	return _glow


static func foe_tex(id: String) -> Texture2D:
	return load("res://assets/images/foe/%s.webp" % id)


static func art_tex(id: String) -> Texture2D:
	return load("res://assets/images/art/%s.webp" % id)


static func bg_tex(id: String) -> Texture2D:
	return load("res://assets/images/bg/%s.webp" % id)


static func power_label(id: String) -> String:
	var p: int = Rules.FOES[id].power
	return "?" if p < 0 else ("—" if p == 0 else str(p))


static func tag_color(tag: String) -> Color:
	match tag:
		"grunt":
			return Color("9aa3b5")
		"poison":
			return Color("6fdc8c")
		"hidden":
			return Color("b79cff")
		"master":
			return Color("ff9a5c")
		"boss":
			return BLOOD
	return GOLD


static func chip(text: String, color: Color, size := 24) -> PanelContainer:
	var p := panel(box(Color(color.r, color.g, color.b, 0.18), 10, color, 2, 6))
	p.get_theme_stylebox("panel").content_margin_left = 12
	p.get_theme_stylebox("panel").content_margin_right = 12
	p.add_child(label(text, size, color, bold()))
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return p
