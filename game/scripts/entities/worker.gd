extends CharacterBody3D
## Oduncu işçi: ağaca yürür, keser, odunları sırtına alır, satış noktasına taşır ve bırakır.
## Gerçekten yürür (ışınlanma yok), engellere takılırsa yön değiştirir.

const Fx = preload("res://scripts/core/fx.gd")
const Rig = preload("res://scripts/entities/actor_rig.gd")
var rig
var state: String = "find"
var tree = null
var sell_point = null
var carry_n: int = 0
var capacity: int = 4
var speed: float = 3.4
var chop_interval: float = 1.0
var chop_t: float = 0.0
var swing_t: float = 99.0
var swing_pending: bool = false
var drop_t: float = 0.0
var stuck_t: float = 0.0
var last_pos: Vector3 = Vector3.ZERO
var detour_t: float = 0.0
var detour_dir: Vector3 = Vector3.ZERO
var idle_t: float = 0.0
var flying: int = 0

func setup(model_id: String) -> void:
	collision_layer = 2
	collision_mask = 1 | 2
	motion_mode = CharacterBody3D.MOTION_MODE_FLOATING
	var cs: CollisionShape3D = CollisionShape3D.new()
	var cap: CapsuleShape3D = CapsuleShape3D.new()
	cap.radius = 0.38
	cap.height = 1.2
	cs.shape = cap
	cs.position.y = 0.7
	add_child(cs)
	rig = Rig.new()
	add_child(rig)
	rig.setup(model_id, true)
	capacity = int(Config.sub("worker", "capacity", 4))
	speed = Config.sub("worker", "speed", 3.4)
	chop_interval = Config.sub("worker", "chop_interval", 1.0)
	last_pos = global_position
	add_to_group("workers")

func _physics_process(delta: float) -> void:
	swing_t += delta
	match state:
		"find":
			tree = _pick_tree()
			if tree != null:
				tree.claimed_by = self
				state = "to_tree"
			elif carry_n > 0:
				state = "to_sell"
			else:
				idle_t += delta
				rig.play("idle")
				if idle_t > 1.5:
					idle_t = 0.0
		"to_tree":
			if tree == null or not tree.alive:
				state = "find"
			else:
				var arrived: bool = _walk_to(tree.global_position, 1.7, delta)
				if arrived:
					state = "chop"
					chop_t = chop_interval * 0.5
		"chop":
			_do_chop(delta)
		"to_sell":
			sell_point = _nearest_sell()
			if sell_point == null:
				state = "find"
			elif _walk_to(sell_point.drop_world(), 1.3, delta):
				state = "drop"
				drop_t = 0.0
		"drop":
			_do_drop(delta)
	if state != "chop" and state != "drop" and swing_t > 0.5 and state != "find":
		pass

func _pick_tree():
	var best = null
	var best_d: float = 1.0e9
	for t in get_tree().get_nodes_in_group("trees"):
		if not t.alive:
			continue
		if t.claimed_by != null and is_instance_valid(t.claimed_by) and t.claimed_by != self:
			continue
		var d: float = global_position.distance_to(t.global_position)
		if d < best_d:
			best_d = d
			best = t
	return best

func _nearest_sell():
	var best = null
	var best_d: float = 1.0e9
	for s in get_tree().get_nodes_in_group("sellpoints"):
		var d: float = global_position.distance_to(s.drop_world())
		if d < best_d:
			best_d = d
			best = s
	return best

## Hedefe yürür. Takılırsa kısa bir yan yön dener. Vardıysa true.
func _walk_to(target: Vector3, stop_dist: float, delta: float) -> bool:
	var to: Vector3 = target - global_position
	to.y = 0.0
	if to.length() <= stop_dist:
		velocity = Vector3.ZERO
		rig.play("idle")
		return true
	var dir: Vector3 = to.normalized()
	if detour_t > 0.0:
		detour_t -= delta
		dir = (dir + detour_dir).normalized()
	velocity = dir * speed
	move_and_slide()
	position.y = 0.0
	rig.face_dir(dir, delta, 10.0)
	rig.play("walk", 1.1)
	stuck_t += delta
	if stuck_t > 0.8:
		if global_position.distance_to(last_pos) < speed * 0.8 * 0.35:
			var side: float = 1.0 if randf() < 0.5 else -1.0
			detour_dir = dir.cross(Vector3.UP) * side * 1.3
			detour_t = 0.9
		last_pos = global_position
		stuck_t = 0.0
	return false

func _do_chop(delta: float) -> void:
	if tree == null or not tree.alive:
		state = "find"
		return
	if carry_n + flying >= capacity:
		tree.claimed_by = null
		tree = null
		state = "to_sell"
		return
	rig.face_dir(tree.global_position - global_position, delta, 12.0)
	chop_t += delta
	if chop_t >= chop_interval and swing_t > 0.4:
		chop_t = 0.0
		swing_t = 0.0
		swing_pending = true
		rig.play("attack-melee-right", 1.3, 0.05)
	if swing_pending and swing_t >= 0.16:
		swing_pending = false
		var from_world: Vector3 = tree.global_position + Vector3(0, 1.2, 0)
		var done: bool = tree.hit(global_position)
		_receive_log(from_world)
		if done:
			tree.claimed_by = null
			tree = null
			state = "find"
	if swing_t > 0.5:
		rig.play("idle")

func _receive_log(from_world: Vector3) -> void:
	flying += 1
	var fly_node: Node3D = Models.make("log", 0.0, 0.7)
	get_parent().add_child(fly_node)
	fly_node.global_position = from_world
	var slot_idx: int = mini(carry_n + flying - 1, rig.stack.MAX_VISUAL - 1)
	Fx.fly(fly_node, from_world, _slot_pos.bind(slot_idx), 0.4, 1.0, _log_landed, 0.2)

func _slot_pos(i: int) -> Vector3:
	return rig.stack.slot_world(i)

func _log_landed() -> void:
	flying = maxi(0, flying - 1)
	carry_n += 1
	rig.stack.sync_to(carry_n)

func _do_drop(delta: float) -> void:
	rig.play("idle")
	if carry_n <= 0:
		state = "find"
		return
	if sell_point == null or not sell_point.accepts():
		return
	drop_t -= delta
	if drop_t > 0.0:
		return
	drop_t = 0.18
	var from_pos: Vector3 = rig.stack.slot_world(maxi(0, rig.stack.count() - 1))
	carry_n -= 1
	rig.stack.sync_to(carry_n)
	sell_point.reserve_incoming()
	var fly_node: Node3D = Models.make("log", 0.0, 0.7)
	get_parent().add_child(fly_node)
	fly_node.global_position = from_pos
	Fx.fly(fly_node, from_pos, _const.bind(sell_point.stock_world()), 0.32, 1.2, sell_point.add_stock_one, 0.3)

func _const(p: Vector3) -> Vector3:
	return p
