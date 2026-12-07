extends Node3D
## Sırtta taşınan / sergilenen odun yığını (görsel). Kapasite sayacı Game'de tutulur.

const MAX_VISUAL: int = 30
const LOG_LEN: float = 0.78
var logs: Array = []

func slot_local(i: int) -> Vector3:
	var layer: int = floori(i / 2.0)
	var col: int = i % 2
	return Vector3(0.0, 0.17 + float(layer) * 0.3, (float(col) - 0.5) * 0.46)

func slot_world(i: int) -> Vector3:
	return to_global(slot_local(i))

func next_slot_world() -> Vector3:
	return slot_world(mini(logs.size(), MAX_VISUAL - 1))

func count() -> int:
	return logs.size()

func add_visual() -> Node3D:
	var n: Node3D = Models.make("log", 0.0, LOG_LEN)
	add_child(n)
	n.position = slot_local(mini(logs.size(), MAX_VISUAL - 1))
	logs.append(n)
	return n

## Son kütüğü yığından ayırır (sahneden çıkarılmış olarak döner). Çağıran sorumludur.
func take_visual() -> Node3D:
	if logs.is_empty():
		return null
	var n: Node3D = logs.pop_back()
	remove_child(n)
	return n

func sync_to(n: int) -> void:
	var target: int = mini(n, MAX_VISUAL)
	while logs.size() > target:
		var t: Node3D = take_visual()
		if t != null:
			t.queue_free()
	while logs.size() < target:
		add_visual()
