class_name Fx
extends Control
## 화면 전체에 걸치는 연출: 흔들림, 번쩍임, 타격 정지, 입자, 글자 배너, 장면 전환.
## 어디서든 Fx.inst로 부른다.

static var inst: Fx

## 흔들 대상 (화면들이 들어 있는 컨트롤)
var target: Control

var _shake: Tween
var _ambient: CPUParticles2D
var _ambient_kind := ""
var _spark_tex: Texture2D
var _petal_tex: Texture2D
var _wiping := false


func _init() -> void:
	inst = self
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)


static func center_of(c: Control) -> Vector2:
	return c.get_global_rect().get_center()


func shake(amp: float, seconds: float) -> void:
	if target == null:
		return
	if _shake:
		_shake.kill()
	_shake = create_tween()
	var steps := maxi(2, int(seconds / 0.035))
	for i in steps:
		var k := 1.0 - float(i) / steps
		_shake.tween_property(target, "position", Vector2(randf_range(-1, 1), randf_range(-1, 1)) * amp * k, 0.035)
	_shake.tween_property(target, "position", Vector2.ZERO, 0.04)


func flash(color: Color, seconds := 0.3, alpha := 0.5) -> void:
	var r := ColorRect.new()
	r.color = Color(color.r, color.g, color.b, alpha)
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	r.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(r)
	var tw := r.create_tween()
	tw.tween_property(r, "color:a", 0.0, seconds).set_ease(Tween.EASE_OUT)
	tw.tween_callback(r.queue_free)


## 맞는 순간 시간을 잠깐 멈춘다
func hit_stop(seconds: float) -> void:
	Engine.time_scale = 0.05
	get_tree().create_timer(seconds, true, false, true).timeout.connect(func(): Engine.time_scale = 1.0)


func _spark() -> Texture2D:
	if _spark_tex == null:
		var img := Image.create(6, 28, false, Image.FORMAT_RGBA8)
		for y in 28:
			for x in 6:
				img.set_pixel(x, y, Color(1, 1, 1, (1.0 - absf(x - 2.5) / 3.0) * (1.0 - absf(y - 13.5) / 14.0)))
		_spark_tex = ImageTexture.create_from_image(img)
	return _spark_tex


func _petal() -> Texture2D:
	if _petal_tex == null:
		var img := Image.create(20, 14, false, Image.FORMAT_RGBA8)
		for y in 14:
			for x in 20:
				var d := pow((x - 9.5) / 10.0, 2) + pow((y - 6.5) / 7.0, 2)
				img.set_pixel(x, y, Color(1, 1, 1, clampf((1.0 - d) * 3.0, 0.0, 1.0)))
		_petal_tex = ImageTexture.create_from_image(img)
	return _petal_tex


func _particles(o: Dictionary) -> CPUParticles2D:
	var p := CPUParticles2D.new()
	p.amount = o.get("count", 24)
	p.lifetime = o.get("life", 0.9)
	p.lifetime_randomness = o.get("life_random", 0.5)
	p.direction = Vector2.from_angle(deg_to_rad(o.get("angle", -90.0)))
	p.spread = o.get("spread", 180.0)
	var speed: Array = o.get("speed", [200, 600])
	p.initial_velocity_min = speed[0]
	p.initial_velocity_max = speed[1]
	p.gravity = Vector2(o.get("wind", 0.0), o.get("gravity", 600.0))
	p.damping_min = o.get("drag", 0.0)
	p.damping_max = o.get("drag", 0.0)
	var size: Array = o.get("size", [6, 14])
	var shape: String = o.get("shape", "glow")
	var unit := 1.0
	match shape:
		"glow":
			p.texture = UI.glow()
			unit = 64.0
		"spark":
			p.texture = _spark()
			p.particle_flag_align_y = true
			unit = 14.0
		"petal":
			p.texture = _petal()
			unit = 20.0
			p.angle_min = 0.0
			p.angle_max = 360.0
			p.angular_velocity_min = -220.0
			p.angular_velocity_max = 220.0
		"rect":
			p.angle_min = 0.0
			p.angle_max = 360.0
			p.angular_velocity_min = -400.0
			p.angular_velocity_max = 400.0
	p.scale_amount_min = size[0] / unit
	p.scale_amount_max = size[1] / unit
	var colors: Array = o.get("colors", [Color.WHITE])
	var ramp := Gradient.new()
	ramp.interpolation_mode = Gradient.GRADIENT_INTERPOLATE_CONSTANT
	ramp.offsets = PackedFloat32Array(range(colors.size()).map(func(i): return float(i) / colors.size()))
	ramp.colors = PackedColorArray(colors)
	p.color_initial_ramp = ramp
	var fade := Gradient.new()
	fade.offsets = PackedFloat32Array([0.0, 0.65, 1.0])
	fade.colors = PackedColorArray([Color.WHITE, Color.WHITE, Color(1, 1, 1, 0)])
	p.color_ramp = fade
	if o.has("scatter"):
		p.emission_shape = CPUParticles2D.EMISSION_SHAPE_SPHERE
		p.emission_sphere_radius = o.scatter
	if o.has("box"):
		p.emission_shape = CPUParticles2D.EMISSION_SHAPE_RECTANGLE
		p.emission_rect_extents = o.box
	return p


## 한 번 터지는 입자. o: count, colors, shape(glow|spark|petal|rect), speed[min,max], angle, spread, gravity, life, size[min,max], drag, scatter
func burst(pos: Vector2, o := {}) -> void:
	var p := _particles(o)
	p.position = pos
	p.one_shot = true
	p.explosiveness = o.get("explosive", 1.0)
	add_child(p)
	p.emitting = true
	get_tree().create_timer(p.lifetime + 0.3).timeout.connect(p.queue_free)


## 계속 흩날리는 배경 입자. kind: petals(매화 꽃잎) | embers(불티) | mist(살기) | ""(끔)
func ambient(kind: String) -> void:
	if kind == _ambient_kind:
		return
	_ambient_kind = kind
	if _ambient:
		_ambient.emitting = false
		get_tree().create_timer(8.0).timeout.connect(_ambient.queue_free)
		_ambient = null
	var w := size.x
	var h := size.y
	var o := {}
	match kind:
		"petals":
			o = {"count": 22, "life": 9.0, "life_random": 0.2, "shape": "petal", "colors": [Color("ffb7cf"), Color("ff8fb3"), Color("ffe3ec")], "speed": [40, 110], "angle": 100.0, "spread": 30.0, "gravity": 14.0, "wind": -26.0, "size": [14, 28], "box": Vector2(w * 0.7, 10)}
		"embers":
			o = {"count": 26, "life": 6.0, "life_random": 0.3, "shape": "glow", "colors": [Color(1, 0.72, 0.35, 0.8), Color(1, 0.45, 0.25, 0.7)], "speed": [30, 110], "angle": -90.0, "spread": 30.0, "gravity": -18.0, "size": [5, 12], "box": Vector2(w * 0.6, 10)}
		"mist":
			o = {"count": 14, "life": 7.0, "life_random": 0.2, "shape": "glow", "colors": [Color(0.8, 0.1, 0.15, 0.16), Color(0.4, 0.05, 0.3, 0.14)], "speed": [20, 70], "angle": -90.0, "spread": 60.0, "gravity": -8.0, "size": [220, 420], "box": Vector2(w * 0.6, 10)}
		_:
			return
	_ambient = _particles(o)
	_ambient.position = Vector2(w * 0.6, -30) if kind == "petals" else Vector2(w * 0.5, h + 30)
	_ambient.preprocess = 4.0
	add_child(_ambient)
	move_child(_ambient, 0)
	_ambient.emitting = true


## 위로 떠오르며 사라지는 글자 (피해 수치 등)
func floater(pos: Vector2, text: String, color: Color, font_size := 96) -> void:
	var l := UI.outline(UI.label(text, font_size, color, UI.brush()), 14)
	add_child(l)
	l.position = pos - l.get_minimum_size() / 2.0
	l.pivot_offset = l.get_minimum_size() / 2.0
	l.scale = Vector2(1.7, 1.7)
	var tw := l.create_tween().set_parallel()
	tw.tween_property(l, "scale", Vector2.ONE, 0.3).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(l, "position:y", l.position.y - 150, 1.1).set_ease(Tween.EASE_OUT)
	tw.tween_property(l, "modulate:a", 0.0, 0.4).set_delay(0.7)
	tw.chain().tween_callback(l.queue_free)


## 화면을 가르는 검광
func slash(pos: Vector2, degrees := -24.0, color := Color.WHITE, length := 1700.0, thickness := 14.0) -> void:
	var r := ColorRect.new()
	r.color = color
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	r.size = Vector2(length, thickness)
	r.pivot_offset = r.size / 2.0
	r.position = pos - r.size / 2.0
	r.rotation_degrees = degrees
	r.scale = Vector2(0.0, 1.0)
	add_child(r)
	var tw := r.create_tween()
	tw.tween_property(r, "scale:x", 1.0, 0.09).set_ease(Tween.EASE_OUT)
	tw.tween_property(r, "scale:y", 0.0, 0.32).set_ease(Tween.EASE_IN)
	tw.parallel().tween_property(r, "modulate:a", 0.0, 0.32)
	tw.tween_callback(r.queue_free)


## 글자가 하나씩 꽂히는 줄. 붙이는 즉시 움직이기 시작한다
static func kinetic(text: String, font_size: int, color: Color, font: Font, step := 0.06, delay := 0.0, from_scale := 2.4) -> HBoxContainer:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 0)
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var at := 0
	for ch in text:
		var l := UI.outline(UI.label(ch, font_size, color, font), maxi(6, font_size / 9))
		if ch == " ":
			l.custom_minimum_size.x = font_size * 0.3
		row.add_child(l)
		l.pivot_offset = l.get_minimum_size() / 2.0
		l.modulate.a = 0.0
		l.scale = Vector2(from_scale, from_scale)
		var wait := delay + at * step
		l.tree_entered.connect(func():
			var tw := l.create_tween().set_parallel()
			tw.tween_property(l, "modulate:a", 1.0, 0.12).set_delay(wait)
			tw.tween_property(l, "scale", Vector2.ONE, 0.34).set_delay(wait).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT), CONNECT_ONE_SHOT)
		at += 1
	return row


## 화면 가운데를 가로지르는 띠와 큰 글자. tone: gold | blood | qi | plum
func banner(text: String, sub := "", tone := "gold", hold := 1.3) -> void:
	var color: Color = {"gold": UI.GOLD, "blood": UI.BLOOD, "qi": UI.QI, "plum": UI.PLUM}.get(tone, UI.GOLD)
	var root := Control.new()
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(root)
	var band := ColorRect.new()
	band.color = Color(0.02, 0.02, 0.04, 0.84)
	band.mouse_filter = Control.MOUSE_FILTER_IGNORE
	band.size = Vector2(size.x, 330)
	band.position = Vector2(0, size.y * 0.36)
	band.pivot_offset = band.size / 2.0
	band.scale = Vector2(1, 0)
	root.add_child(band)
	for edge_y in [0.0, 324.0]:
		var edge := ColorRect.new()
		edge.color = color
		edge.size = Vector2(size.x, 6)
		edge.position = Vector2(0, edge_y)
		edge.mouse_filter = Control.MOUSE_FILTER_IGNORE
		band.add_child(edge)
	var col := UI.vbox(0)
	col.alignment = BoxContainer.ALIGNMENT_CENTER
	col.mouse_filter = Control.MOUSE_FILTER_IGNORE
	col.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	band.add_child(col)
	var font_size := 170 if text.length() <= 6 else 130
	col.add_child(kinetic(text, font_size, color, UI.brush(), 0.07, 0.12))
	if sub != "":
		var s := UI.label(sub, 34, UI.PAPER, UI.bold())
		s.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		s.modulate.a = 0.0
		col.add_child(s)
		s.create_tween().tween_property(s, "modulate:a", 0.9, 0.3).set_delay(0.45)
	var tw := root.create_tween()
	tw.tween_property(band, "scale:y", 1.0, 0.22).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_interval(hold)
	tw.tween_property(root, "modulate:a", 0.0, 0.3)
	tw.tween_callback(root.queue_free)


## 검광이 화면을 가르고 먹물이 덮인 사이에 장면을 바꾼다
func wipe(mid: Callable) -> void:
	if _wiping:
		return
	_wiping = true
	var ink := ColorRect.new()
	ink.color = Color(0.02, 0.02, 0.03, 0.0)
	ink.mouse_filter = Control.MOUSE_FILTER_STOP
	ink.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(ink)
	slash(size / 2.0, -32.0, Color.WHITE, size.length() * 1.2, 18.0)
	Sound.play("whoosh")
	var tw := ink.create_tween()
	tw.tween_property(ink, "color:a", 1.0, 0.24).set_delay(0.06)
	tw.tween_callback(mid)
	tw.tween_interval(0.12)
	tw.tween_property(ink, "color:a", 0.0, 0.4)
	tw.tween_callback(func():
		ink.queue_free()
		_wiping = false)
