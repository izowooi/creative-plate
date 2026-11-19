class_name Rng
extends RefCounted
## 웹판과 같은 난수열을 내는 mulberry32. 같은 시드면 두 판의 봇이 똑같이 움직인다

const MASK := 0xffffffff

var _a: int


func _init(seed_value: int) -> void:
	_a = seed_value & MASK


## 32비트 곱의 하위 32비트. 64비트 정수가 넘치지 않게 나눠 곱한다
static func _imul(a: int, b: int) -> int:
	var lo := (a & 0xffff) * b
	var hi := (((a >> 16) & 0xffff) * b) & 0xffff
	return (lo + (hi << 16)) & MASK


func next() -> float:
	_a = (_a + 0x6d2b79f5) & MASK
	var t := _a
	t = _imul(t ^ (t >> 15), t | 1)
	t = (t ^ ((t + _imul(t ^ (t >> 7), t | 61)) & MASK)) & MASK
	return float((t ^ (t >> 14)) & MASK) / 4294967296.0


func pick(n: int) -> int:
	return int(floor(next() * n))


static func time_seeded() -> Rng:
	return Rng.new(int(Time.get_unix_time_from_system() * 1000.0) ^ randi())
