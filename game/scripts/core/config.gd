extends Node
## Oyun dengesi ve sunucu adresi. Değerler data/balance.json dosyasından okunur,
## sunucu bağlıysa Net.fetch_balance() ile uzaktan güncellenir (yönetim paneli).

var B: Dictionary = {}
var server_url: String = ""

func _init() -> void:
	B = _load_json("res://data/balance.json")
	var s: Dictionary = _load_json("res://data/server.json")
	server_url = str(s.get("server_url", ""))
	var u: Dictionary = _load_json("user://server.json")
	if u.has("server_url"):
		server_url = str(u["server_url"])
	server_url = server_url.strip_edges().rstrip("/")

func _load_json(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		return {}
	var f: FileAccess = FileAccess.open(path, FileAccess.READ)
	if f == null:
		return {}
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	if typeof(parsed) == TYPE_DICTIONARY:
		return parsed
	return {}

func num(key: String, default_value: float = 0.0) -> float:
	return float(B.get(key, default_value))

func sub(group: String, key: String, default_value: float = 0.0) -> float:
	var g: Variant = B.get(group, {})
	if typeof(g) == TYPE_DICTIONARY:
		return float((g as Dictionary).get(key, default_value))
	return default_value

func sub_u(id: String, key: String, default_value: float = 0.0) -> float:
	var u: Variant = B.get("upgrades", {})
	if typeof(u) == TYPE_DICTIONARY and (u as Dictionary).has(id):
		return float((u as Dictionary)[id].get(key, default_value))
	return default_value

## Sunucudan gelen değerleri birleştirir (yalnızca bilinen anahtarlar).
func apply_remote(remote: Dictionary) -> void:
	for k in remote.keys():
		if B.has(k):
			B[k] = remote[k]
