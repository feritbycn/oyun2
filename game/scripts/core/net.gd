extends Node
## Sunucu istemcisi. server_url boşsa oyun tamamen çevrimdışı çalışır.
## Çevrimiçi özellikler (Aşama 3+) bu katman üzerinden eklenir.

signal status_changed(online: bool)

var online: bool = false
var token: String = ""
var busy: bool = false
var _http: HTTPRequest
var _sync_timer: float = 0.0

func _ready() -> void:
	_http = HTTPRequest.new()
	_http.timeout = 10.0
	add_child(_http)
	if Config.server_url != "":
		_boot()

func enabled() -> bool:
	return Config.server_url != ""

func _boot() -> void:
	await _login()
	if online:
		var bal: Dictionary = await request("GET", "/v1/balance")
		if bal.get("ok", false) and typeof(bal.get("data")) == TYPE_DICTIONARY:
			Config.apply_remote(bal["data"])

func _process(delta: float) -> void:
	if not online:
		return
	_sync_timer += delta
	if _sync_timer > 30.0 and not busy:
		_sync_timer = 0.0
		push_progress()

func _login() -> void:
	var res: Dictionary = await request("POST", "/v1/auth/guest", {"device_id": Game.device_id}, false)
	if res.get("ok", false) and typeof(res.get("data")) == TYPE_DICTIONARY and (res["data"] as Dictionary).has("token"):
		token = str(res["data"]["token"])
		online = true
	else:
		online = false
	status_changed.emit(online)

## Basit istek sarmalayıcı. Dönüş: {ok: bool, code: int, data: Variant}
func request(method: String, path: String, body: Dictionary = {}, auth: bool = true) -> Dictionary:
	if Config.server_url == "":
		return {"ok": false, "code": 0, "data": null}
	while busy:
		await get_tree().process_frame
	busy = true
	var headers: PackedStringArray = PackedStringArray(["Content-Type: application/json"])
	if auth and token != "":
		headers.append("Authorization: Bearer " + token)
	var m: int = HTTPClient.METHOD_GET
	match method:
		"POST": m = HTTPClient.METHOD_POST
		"PUT": m = HTTPClient.METHOD_PUT
	var payload: String = "" if body.is_empty() else JSON.stringify(body)
	var err: int = _http.request(Config.server_url + path, headers, m, payload)
	if err != OK:
		busy = false
		return {"ok": false, "code": 0, "data": null}
	var out: Array = await _http.request_completed
	busy = false
	var code: int = int(out[1])
	var parsed: Variant = JSON.parse_string((out[3] as PackedByteArray).get_string_from_utf8())
	return {"ok": int(out[0]) == HTTPRequest.RESULT_SUCCESS and code >= 200 and code < 300, "code": code, "data": parsed}

## İlerlemeyi ve işlem defterini sunucuya gönderir. Sunucu doğrular (bkz. server/).
func push_progress() -> void:
	if not online:
		return
	var res: Dictionary = await request("PUT", "/v1/progress", {
		"net_worth": Game.net_worth(), "money": Game.money,
		"stats": Game.stats, "ledger": Game.ledger.slice(maxi(0, Game.ledger.size() - 100))
	})
	if res.get("code", 0) == 401:
		online = false
		status_changed.emit(false)
