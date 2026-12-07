extends Node
## Oyun durumu: para, taşıma, geliştirmeler, bölge ilerlemesi, kayıt.
## NOT: Bu istemci tarafı durumdur. Çevrimiçi sürümde (Aşama 3) sunucu tek gerçek kaynaktır;
## buradaki işlem defteri (ledger) sunucuya gönderilip doğrulanacak şekilde tutulur.

signal money_changed(value: int)
signal carry_changed
signal upgrades_changed
signal zone_progress(id: String)
signal zone_completed(id: String)
signal stats_changed
signal settings_changed

const SAVE_PATH: String = "user://save.json"
const SAVE_VERSION: int = 1
const SALT: String = "patronlar-v1"

var money: int = 0
var carry_wood: int = 0
var upgrades: Dictionary = {"speed": 0, "capacity": 0, "chop": 0, "magnet": 0}
var upgrade_spent: int = 0
var zones: Dictionary = {}
var piles: Dictionary = {}
var stats: Dictionary = {"logs_chopped": 0, "logs_sold": 0, "money_earned": 0, "money_spent": 0, "play_seconds": 0.0}
var settings: Dictionary = {"quality": "auto", "fps": 60, "lang": "tr", "sound": true}
var ledger: Array = []
var ledger_seq: int = 0
var tod: float = 0.28
var device_id: String = ""
var created_unix: int = 0
var suspect: bool = false
var dirty: bool = false
var _timer: float = 0.0

func _ready() -> void:
	load_game()
	Sfx.enabled = bool(settings.get("sound", true))
	Loc.set_language(str(settings.get("lang", "tr")))
	if device_id == "":
		device_id = _make_id()
		created_unix = int(Time.get_unix_time_from_system())
		money = int(Config.num("start_money", 0))
		save_game()

func _process(delta: float) -> void:
	stats["play_seconds"] = float(stats["play_seconds"]) + delta
	_timer += delta
	if _timer >= 5.0:
		_timer = 0.0
		if dirty:
			save_game()

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_PAUSED or what == NOTIFICATION_WM_CLOSE_REQUEST or what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		save_game()

func _make_id() -> String:
	var c: Crypto = Crypto.new()
	return c.generate_random_bytes(12).hex_encode()

# ---------- para ----------
func add_money(amount: int, reason: String) -> void:
	if amount <= 0:
		return
	money += amount
	stats["money_earned"] = int(stats["money_earned"]) + amount
	_log(amount, reason)
	money_changed.emit(money)
	dirty = true

func spend(amount: int, reason: String) -> bool:
	if amount <= 0 or money < amount:
		return false
	money -= amount
	stats["money_spent"] = int(stats["money_spent"]) + amount
	_log(-amount, reason)
	money_changed.emit(money)
	dirty = true
	return true

func _log(delta_value: int, reason: String) -> void:
	ledger_seq += 1
	ledger.append({"id": "%s-%d" % [device_id, ledger_seq], "t": int(Time.get_unix_time_from_system()), "d": delta_value, "r": reason, "b": money})
	if ledger.size() > 400:
		ledger = ledger.slice(ledger.size() - 400)

# ---------- taşıma ----------
func capacity() -> int:
	return int(Config.num("start_capacity", 5)) + int(upgrades["capacity"]) * int(Config.sub_u("capacity", "per_level", 2))

func carry_free() -> int:
	return capacity() - carry_wood

func add_carry(n: int) -> void:
	carry_wood = clampi(carry_wood + n, 0, capacity())
	carry_changed.emit()
	dirty = true

func remove_carry(n: int) -> void:
	carry_wood = clampi(carry_wood - n, 0, capacity())
	carry_changed.emit()
	dirty = true

# ---------- geliştirmeler ----------
func player_speed() -> float:
	return Config.num("player_speed", 5.2) + float(upgrades["speed"]) * Config.sub_u("speed", "per_level", 0.35)

func chop_interval() -> float:
	var f: float = 1.0 - float(upgrades["chop"]) * Config.sub_u("chop", "per_level", 0.05) * 2.0
	return Config.num("chop_interval", 0.7) * maxf(0.35, f)

func collect_radius() -> float:
	return Config.num("collect_radius", 2.2) + float(upgrades["magnet"]) * Config.sub_u("magnet", "per_level", 0.5)

func upgrade_max(id: String) -> int:
	return int(Config.sub_u(id, "max", 1))

func upgrade_cost(id: String) -> int:
	var lvl: int = int(upgrades[id])
	if lvl >= upgrade_max(id):
		return -1
	return int(round(Config.sub_u(id, "base_cost", 100) * pow(Config.sub_u(id, "growth", 1.5), float(lvl))))

func buy_upgrade(id: String) -> bool:
	var cost: int = upgrade_cost(id)
	if cost < 0:
		return false
	if not spend(cost, "upgrade:%s:%d" % [id, int(upgrades[id]) + 1]):
		return false
	upgrades[id] = int(upgrades[id]) + 1
	upgrade_spent += cost
	upgrades_changed.emit()
	carry_changed.emit()
	dirty = true
	return true

# ---------- bölgeler ----------
func zone_state(id: String) -> Dictionary:
	if not zones.has(id):
		zones[id] = {"paid": 0, "done": false}
	return zones[id]

func zone_cost(id: String) -> int:
	for z in Config.B.get("zones", []):
		if str(z["id"]) == id:
			return int(z["cost"])
	return 0

## Oyuncunun cüzdanından bölgeye para yatırır. Aynı para iki kez harcanamaz (spend atomik).
func pay_zone(id: String, amount: int) -> int:
	var st: Dictionary = zone_state(id)
	if bool(st["done"]):
		return 0
	var remaining: int = zone_cost(id) - int(st["paid"])
	var pay: int = mini(mini(amount, remaining), money)
	if pay <= 0:
		return 0
	if not spend(pay, "zone:%s" % id):
		return 0
	st["paid"] = int(st["paid"]) + pay
	zone_progress.emit(id)
	if int(st["paid"]) >= zone_cost(id):
		st["done"] = true
		zone_completed.emit(id)
		save_game()
	dirty = true
	return pay

func is_done(id: String) -> bool:
	return bool(zone_state(id)["done"])

func zones_done_count(kind: String) -> int:
	var c: int = 0
	for z in Config.B.get("zones", []):
		if str(z["kind"]) == kind and is_done(str(z["id"])):
			c += 1
	return c

# ---------- servet ve lig ----------
func net_worth() -> int:
	var total: float = float(money)
	for k in piles.keys():
		total += float(piles[k].get("cash", 0))
		total += float(piles[k].get("stock", 0)) * Config.num("log_price", 12)
	total += float(carry_wood) * Config.num("log_price", 12)
	for z in Config.B.get("zones", []):
		if is_done(str(z["id"])):
			total += float(z["cost"]) * 0.8
	total += float(upgrade_spent) * 0.5
	return int(total)

func league() -> Dictionary:
	var nw: int = net_worth()
	var leagues: Array = Config.B.get("leagues", [])
	var cur: Dictionary = leagues[0]
	var nxt: Dictionary = {}
	for i in leagues.size():
		if nw >= int(leagues[i]["min"]):
			cur = leagues[i]
			nxt = leagues[i + 1] if i + 1 < leagues.size() else {}
	var prog: float = 1.0
	if not nxt.is_empty():
		var lo: float = float(cur["min"])
		var hi: float = float(nxt["min"])
		prog = clampf((float(nw) - lo) / (hi - lo), 0.0, 1.0)
	return {"cur": cur, "next": nxt, "progress": prog, "net_worth": nw}

func fmt(n: int) -> String:
	var neg: bool = n < 0
	var v: int = absi(n)
	var s: String
	if v >= 1000000000000:
		s = "%s Tr" % _dec(float(v) / 1.0e12)
	elif v >= 1000000000:
		s = "%s Mr" % _dec(float(v) / 1.0e9)
	elif v >= 10000000:
		s = "%s Mn" % _dec(float(v) / 1.0e6)
	else:
		s = _group(v)
	return ("-" if neg else "") + s

func _dec(x: float) -> String:
	return ("%.2f" % x).replace(".", ",")

func _group(v: int) -> String:
	var raw: String = str(v)
	var out: String = ""
	var cnt: int = 0
	for i in range(raw.length() - 1, -1, -1):
		out = raw[i] + out
		cnt += 1
		if cnt % 3 == 0 and i > 0:
			out = "." + out
	return out

# ---------- ayarlar ----------
func set_setting(key: String, value: Variant) -> void:
	settings[key] = value
	if key == "sound":
		Sfx.enabled = bool(value)
	if key == "lang":
		Loc.set_language(str(value))
	settings_changed.emit()
	dirty = true
	save_game()

# ---------- kayıt ----------
func _body() -> Dictionary:
	return {
		"v": SAVE_VERSION, "device_id": device_id, "created": created_unix,
		"money": money, "carry": carry_wood, "upgrades": upgrades, "upgrade_spent": upgrade_spent,
		"zones": zones, "piles": piles, "stats": stats, "settings": settings,
		"ledger": ledger, "ledger_seq": ledger_seq, "tod": tod,
		"saved_unix": int(Time.get_unix_time_from_system())
	}

func _hash(body_text: String) -> String:
	return (body_text + SALT + device_id).sha256_text()

func save_game() -> void:
	var body: Dictionary = _body()
	var text: String = JSON.stringify(body)
	var wrapper: Dictionary = {"body": text, "h": _hash(text)}
	var tmp: String = SAVE_PATH + ".tmp"
	var f: FileAccess = FileAccess.open(tmp, FileAccess.WRITE)
	if f == null:
		return
	f.store_string(JSON.stringify(wrapper))
	f.close()
	var d: DirAccess = DirAccess.open("user://")
	if d != null:
		if d.file_exists("save.json"):
			d.remove("save.json")
		d.rename("save.json.tmp", "save.json")
	dirty = false

func load_game() -> void:
	if not FileAccess.file_exists(SAVE_PATH):
		return
	var f: FileAccess = FileAccess.open(SAVE_PATH, FileAccess.READ)
	if f == null:
		return
	var wrapper: Variant = JSON.parse_string(f.get_as_text())
	if typeof(wrapper) != TYPE_DICTIONARY or not (wrapper as Dictionary).has("body"):
		return
	var text: String = str(wrapper["body"])
	var parsed: Variant = JSON.parse_string(text)
	if typeof(parsed) != TYPE_DICTIONARY:
		return
	var b: Dictionary = parsed
	device_id = str(b.get("device_id", ""))
	suspect = (_hash(text) != str(wrapper.get("h", "")))
	created_unix = int(b.get("created", 0))
	money = int(b.get("money", 0))
	carry_wood = int(b.get("carry", 0))
	for k in upgrades.keys():
		upgrades[k] = int(b.get("upgrades", {}).get(k, 0))
	upgrade_spent = int(b.get("upgrade_spent", 0))
	zones = {}
	var zs: Dictionary = b.get("zones", {})
	for k in zs.keys():
		zones[k] = {"paid": int(zs[k].get("paid", 0)), "done": bool(zs[k].get("done", false))}
	piles = {}
	var ps: Dictionary = b.get("piles", {})
	for k in ps.keys():
		piles[k] = {"cash": int(ps[k].get("cash", 0)), "stock": int(ps[k].get("stock", 0))}
	var st: Dictionary = b.get("stats", {})
	for k in stats.keys():
		if st.has(k):
			stats[k] = st[k]
	var se: Dictionary = b.get("settings", {})
	for k in se.keys():
		settings[k] = se[k]
	ledger = b.get("ledger", [])
	ledger_seq = int(b.get("ledger_seq", 0))
	tod = float(b.get("tod", 0.28))
	carry_wood = clampi(carry_wood, 0, capacity())
