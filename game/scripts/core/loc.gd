extends Node
## Çoklu dil altyapısı. Varsayılan dil Türkçe. Yeni dil eklemek için lang/<kod>.json ekleyin.

signal language_changed
var lang: String = "tr"
var table: Dictionary = {}
var fallback: Dictionary = {}

func _ready() -> void:
	fallback = _read("tr")
	set_language("tr")

func set_language(code: String) -> void:
	lang = code
	table = _read(code)
	if table.is_empty():
		table = fallback
	language_changed.emit()

func available() -> Array:
	var out: Array = []
	var d: DirAccess = DirAccess.open("res://lang")
	if d == null:
		return ["tr", "en"]
	for f in d.get_files():
		if f.ends_with(".json"):
			out.append(f.get_basename())
	out.sort()
	return out

func _read(code: String) -> Dictionary:
	var path: String = "res://lang/%s.json" % code
	if not FileAccess.file_exists(path):
		return {}
	var f: FileAccess = FileAccess.open(path, FileAccess.READ)
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	if typeof(parsed) == TYPE_DICTIONARY:
		return parsed
	return {}

func t(key: String, args: Array = []) -> String:
	var s: String = str(table.get(key, fallback.get(key, key)))
	if args.is_empty():
		return s
	return s % args
