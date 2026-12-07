extends Node3D
## Müşteri: tezgaha yürür, odun satın alır (parayı öder) ve odunu sırtında götürür.

const Rig = preload("res://scripts/entities/actor_rig.gd")
var rig
var path: Array = []
var speed: float = 2.6
var buy_count: int = 1
var sell_point
var state: String = "walk_in"
var wait_t: float = 0.0

func setup(model_id: String, sp, waypoints: Array, count: int) -> void:
	sell_point = sp
	path = waypoints
	buy_count = count
	rig = Rig.new()
	add_child(rig)
	rig.setup(model_id, false)
	rig.play("walk", 1.0)

func _process(delta: float) -> void:
	if path.is_empty():
		if state == "walk_in":
			state = "buying"
			wait_t = 0.7
			rig.play("interact-right", 1.0)
		elif state == "buying":
			wait_t -= delta
			if wait_t <= 0.0:
				sell_point.complete_sale(self, buy_count)
				rig.stack.sync_to(buy_count)
				state = "leaving"
				path = sell_point.exit_path()
				rig.play("walk", 1.0)
		elif state == "leaving":
			queue_free()
		return
	var target: Vector3 = path[0]
	var d: Vector3 = target - global_position
	d.y = 0.0
	if d.length() < 0.2:
		path.pop_front()
		return
	global_position += d.normalized() * speed * delta
	rig.face_dir(d, delta, 10.0)
