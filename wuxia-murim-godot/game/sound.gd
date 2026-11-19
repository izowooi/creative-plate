extends Node
## 자동 로드 "Sound". 효과음은 구워 둔 WAV, 배경음·음성은 ogg.
## 효과음을 낼 때마다 played를 알려, 화면 연출이 소리와 같은 박자에 터지게 한다.

signal played(name: String)

const SFX := ["click", "pick", "draw", "add", "burn", "drop", "fold", "chat", "drum", "gong", "whoosh", "unsheathe", "slash", "swordqi", "staff", "deflect", "hit", "block", "poison", "boon", "alarm", "heart", "plum", "omen", "stamp", "tick", "fail", "success"]
const POOL_SIZE := 10
const SFX_DB := -5.0

var muted := false
## 화면 확인용 실행에서는 소리를 내지 않는다
var disabled := false

var _streams := {}
var _pool: Array[AudioStreamPlayer] = []
var _next := 0
var _bgm: AudioStreamPlayer
var _bgm_name := ""
var _voice: AudioStreamPlayer
var _duck: Tween


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	for name in SFX:
		_streams[name] = load("res://assets/audio/sfx/%s.wav" % name)
	for i in POOL_SIZE:
		var p := AudioStreamPlayer.new()
		p.volume_db = SFX_DB
		add_child(p)
		_pool.append(p)
	_voice = AudioStreamPlayer.new()
	add_child(_voice)
	_voice.finished.connect(func(): _fade_bgm_to(_bgm_db(_bgm_name), 0.4))


func play(name: String) -> void:
	played.emit(name)
	if muted or disabled or not _streams.has(name):
		return
	var p := _pool[_next]
	_next = (_next + 1) % POOL_SIZE
	p.stream = _streams[name]
	p.play()


func after(seconds: float, name: String) -> void:
	get_tree().create_timer(seconds).timeout.connect(func(): play(name))


func _bgm_db(name: String) -> float:
	return -15.0 if name == "inn" else -13.0


func _fade_bgm_to(db: float, seconds: float) -> void:
	if _bgm == null:
		return
	if _duck:
		_duck.kill()
	_duck = create_tween()
	_duck.tween_property(_bgm, "volume_db", db, seconds)


## 내레이션·천마·기합. 배경음을 잠시 줄인다
func announce(name: String) -> void:
	if muted or disabled:
		return
	_voice.stream = load("res://assets/audio/voice/%s.ogg" % name)
	_voice.play()
	_fade_bgm_to(-26.0, 0.15)


func set_bgm(name: String) -> void:
	if disabled or name == _bgm_name:
		return
	_bgm_name = name
	if _bgm:
		# 장면이 끊기지 않게 이전 곡은 짧게 줄이며 내보낸다
		var old := _bgm
		_bgm = null
		if _duck:
			_duck.kill()
		var fade := create_tween()
		fade.tween_property(old, "volume_db", -60.0, 0.9)
		fade.tween_callback(old.queue_free)
	if name == "":
		return
	var stream: AudioStreamOggVorbis = load("res://assets/audio/%s.ogg" % name)
	stream.loop = name != "victory"
	_bgm = AudioStreamPlayer.new()
	_bgm.stream = stream
	_bgm.volume_db = _bgm_db(name)
	add_child(_bgm)
	if not muted:
		_bgm.play()


func set_muted(value: bool) -> void:
	muted = value
	if value:
		_voice.stop()
		if _bgm:
			_bgm.stop()
	elif _bgm and not _bgm.playing:
		_bgm.play()
