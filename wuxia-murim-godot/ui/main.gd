class_name Main
extends Control
## 앱의 뿌리. 로비와 게임 화면을 갈아 끼우고, 저장된 설정과 화면 여백(노치)을 관리한다.

const SETTINGS_PATH := "user://settings.cfg"

static var safe_top := 0.0
static var safe_bottom := 0.0

var _stage: Control
var _fx: Fx
var _screen: Control
var _controller: GameController
var _settings := ConfigFile.new()
## 화면 확인용 실행 인자 (-- --demo=이름 --shot=저장경로 --at=초)
var _args := {}


func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		var kv := a.trim_prefix("--").split("=", true, 1)
		_args[kv[0]] = kv[1] if kv.size() > 1 else "1"
	_settings.load(SETTINGS_PATH)
	Sound.muted = _settings.get_value("app", "muted", false)
	if _args.has("shot") or _args.has("silent"):
		Sound.disabled = true

	var th := Theme.new()
	th.default_font = UI.body()
	th.default_font_size = 34
	theme = th

	var bg := ColorRect.new()
	bg.color = UI.INK
	add_child(UI.full(bg))
	_stage = Control.new()
	_stage.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(UI.full(_stage))
	_fx = Fx.new()
	add_child(_fx)
	_fx.target = _stage
	_measure_safe_area()

	if _args.has("demo"):
		Demo.run(self, _args)
	else:
		_show_lobby()
	if _args.has("shot"):
		_shoot.call_deferred()


## 노치·홈 막대만큼 위아래를 비운다. 데스크톱에서는 0
func _measure_safe_area() -> void:
	if not (OS.has_feature("mobile") or OS.has_feature("web_android") or OS.has_feature("web_ios")):
		return
	var safe := DisplayServer.get_display_safe_area()
	var win := DisplayServer.window_get_size()
	if win.y <= 0:
		return
	var k := get_viewport_rect().size.y / float(win.y)
	safe_top = maxf(0.0, safe.position.y * k)
	safe_bottom = maxf(0.0, (win.y - safe.end.y) * k)


func setting(key: String, fallback):
	return _settings.get_value("app", key, fallback)


func save_setting(key: String, value) -> void:
	_settings.set_value("app", key, value)
	_settings.save(SETTINGS_PATH)


func _swap(next: Control) -> void:
	if _screen:
		_screen.queue_free()
	if _controller:
		_controller.dispose()
		_controller = null
	_screen = next
	_stage.add_child(UI.full(next))


func _show_lobby() -> void:
	var lobby := Lobby.new()
	lobby.app = self
	lobby.start_requested.connect(func(seats): _fx.wipe(func(): start_game(seats, false)))
	lobby.tutorial_requested.connect(func(name): _fx.wipe(func(): start_tutorial(name)))
	_swap(lobby)
	Sound.set_bgm("inn")
	_fx.ambient("petals")


func to_lobby() -> void:
	_fx.wipe(_show_lobby)


func start_tutorial(player_name: String) -> void:
	save_setting("tutorial_seen", true)
	var guide := Cast.by_id(Cast.TUTORIAL_GUIDE)
	start_game([{"name": player_name, "charId": null}, {"name": guide.name, "charId": guide.id}], true)


func start_game(seats: Array, tutorial: bool, opts := {}) -> GameController:
	var screen := GameScreen.new()
	_swap(screen)
	_controller = GameController.new()
	add_child(_controller)
	opts.tutorial = tutorial
	_controller.setup(seats, opts)
	screen.app = self
	screen.last_seats = seats
	screen.bind(_controller)
	_fx.ambient("embers")
	if not opts.get("hold", false):
		_controller.start()
	return _controller


func _shoot() -> void:
	await get_tree().create_timer(float(_args.get("at", "1.5"))).timeout
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_args.shot)
	get_tree().quit()
