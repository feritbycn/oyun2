extends CharacterBody3D
## Oyuncu karakteri: joystick hareketi, otomatik ağaç kesme, odun taşıma, para toplama.

const Fx = preload("res://scripts/core/fx.gd")
const Rig = preload("res://scripts/entities/actor_rig.gd")
signal chopped_log(from_pos: Vector3)

var rig
var move_input: Vector2 = Vector2.ZERO
var chop_timer: float = 0.0
var swing_t: float = 99.0
var swing_pending: bool = false
var swing_tree = null
var flying_logs: int = 0

func _ready() -> void:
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
	rig.setup("mini_male_a", true)
	add_to_group("player")
	Game.carry_changed.connect(_sync_stack)
	_sync_stack()

func _sync_stack() -> void:
	# yığın görseli: uçuşta olan odunlar hariç gerçek sayıya eşitlenir
	var visible_target: int = maxi(0, Game.carry_wood - flying_logs)
	rig.stack.sync_to(visible_target)

func _physics_process(delta: float) -> void:
	var spd: float = Game.player_speed()
	var dir: Vector3 = Vector3(move_input.x, 0.0, move_input.y)
	if dir.length() > 1.0:
		dir = dir.normalized()
	var target_v: Vector3 = dir * spd
	velocity = velocity.move_toward(target_v, 38.0 * delta)
	move_and_slide()
	position.y = 0.0
	var sp: float = Vector2(velocity.x, velocity.z).length()

	# ---- otomatik kesme ----
	var tree = _nearest_tree(2.1)
	var can_chop: bool = tree != null and Game.carry_free() > 0 and sp < 1.4
	swing_t += delta
	if can_chop:
		rig.face_dir(tree.global_position - global_position, delta, 16.0)
		chop_timer += delta
		if chop_timer >= Game.chop_interval() and swing_t > 0.3:
			chop_timer = 0.0
			swing_t = 0.0
			swing_pending = true
			swing_tree = tree
			rig.play("attack-melee-right", 1.6, 0.05)
	else:
		chop_timer = minf(chop_timer, Game.chop_interval() * 0.6)
	if swing_pending and swing_t >= 0.14:
		swing_pending = false
		if is_instance_valid(swing_tree) and swing_tree.alive and Game.carry_free() > 0:
			var from_pos: Vector3 = global_position
			swing_tree.hit(from_pos)
			chopped_log.emit(swing_tree.global_position + Vector3(0, 1.2, 0))
	# ---- animasyon ----
	if swing_t < 0.45:
		pass
	elif sp > 0.4:
		rig.face_dir(velocity, delta)
		rig.play("sprint" if sp > 4.2 else "walk", clampf(sp / 4.5, 0.8, 1.5))
	else:
		rig.play("idle")

func _nearest_tree(radius: float):
	var best = null
	var best_d: float = radius
	for t in get_tree().get_nodes_in_group("trees"):
		if not t.alive:
			continue
		var d: float = Vector2(t.global_position.x - global_position.x, t.global_position.z - global_position.z).length()
		if d < best_d:
			best_d = d
			best = t
	return best

## Uçan bir odunun sırta yerleşmesi (animasyonlu). Kapasite hemen rezerve edilir.
func receive_log(from_world: Vector3) -> void:
	Game.add_carry(1)
	flying_logs += 1
	_sync_stack()
	var fly_node: Node3D = Models.make("log", 0.0, 0.7)
	get_parent().add_child(fly_node)
	fly_node.global_position = from_world
	var slot_idx: int = mini(maxi(0, Game.carry_wood - 1), rig.stack.MAX_VISUAL - 1)
	Fx.fly(fly_node, from_world, _slot_pos.bind(slot_idx), 0.38, 1.1, _log_landed, 0.25)

func _slot_pos(slot_idx: int) -> Vector3:
	return rig.stack.slot_world(slot_idx)

func _log_landed() -> void:
	flying_logs = maxi(0, flying_logs - 1)
	Sfx.play("pickup", randf_range(0.95, 1.2))
	_sync_stack()

## Sırttan bir odunu verilen dünya noktasına uçurur; varınca on_arrive çağrılır.
func give_log(to_world: Vector3, on_arrive: Callable) -> bool:
	if Game.carry_wood <= 0:
		return false
	var from_pos: Vector3 = rig.stack.slot_world(maxi(0, rig.stack.count() - 1))
	Game.remove_carry(1)
	_sync_stack()
	var fly_node: Node3D = Models.make("log", 0.0, 0.7)
	get_parent().add_child(fly_node)
	fly_node.global_position = from_pos
	Fx.fly(fly_node, from_pos, _const_pos.bind(to_world), 0.32, 1.3, on_arrive, 0.3)
	return true

func _const_pos(p: Vector3) -> Vector3:
	return p
