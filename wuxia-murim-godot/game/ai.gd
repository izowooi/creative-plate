class_name AiClient
extends Node
## 좌중의 대사를 서버(Claude)에 묻는다. 키는 서버에만 있고 앱에는 없다.
## 실패하면 null을 돌려주고, 호출부는 미리 써 둔 대사로 대체한다.

const ENDPOINT := "https://wuxia.zowoo.uk/api/ai"
const TIMEOUT_SEC := 28.0
const EMOTIONS := ["calm", "smug", "nervous", "happy", "angry", "shock"]

## 서버에 키가 없거나 서버가 없으면 그 뒤로는 묻지 않는다
var offline := false


func ask(request: Dictionary):
	if offline:
		return null
	var http := HTTPRequest.new()
	http.timeout = TIMEOUT_SEC
	add_child(http)
	var err := http.request(ENDPOINT, ["Content-Type: application/json"], HTTPClient.METHOD_POST, JSON.stringify(request))
	if err != OK:
		http.queue_free()
		return null
	var done: Array = await http.request_completed
	http.queue_free()
	var result: int = done[0]
	var status: int = done[1]
	if result != HTTPRequest.RESULT_SUCCESS:
		return null
	if status == 503 or status == 404:
		offline = true
		return null
	if status < 200 or status >= 300:
		return null
	var body = JSON.parse_string((done[3] as PackedByteArray).get_string_from_utf8())
	if typeof(body) != TYPE_DICTIONARY or typeof(body.get("reply")) != TYPE_DICTIONARY:
		return null
	var reply: Dictionary = body.reply
	if typeof(reply.get("say")) != TYPE_STRING or reply.say.strip_edges() == "":
		return null
	if not EMOTIONS.has(reply.get("emotion")):
		reply.emotion = "calm"
	return reply
