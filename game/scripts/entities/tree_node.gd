extends StaticBody3D
## Kesilebilir ağaç. Her vuruş 1 odun verir; son vuruşta ağaç devrilir ve süre sonunda yeniden büyür.

const Fx = preload("res://scripts/core/fx.gd")
signal felled(tree: Node3D)
var variant: String = "tree_oak"
var tree_height: float = 3.0
var hp: int = 3
var max_hp: int = 3
var alive: bool = true
var claimed_by: Object = null
var model: Node3D
var stump: Node3D
var col: CollisionShape3D
var respawn_left: float = 0.0
var base_scale: float = 1.0
var _grow_tween: Tween

func setup(variant_id: String, height: float) -> void:
	variant = variant_id
	tree_height = height
	max_hp = int(Config.num("tree_hp", 3))
	hp = max_hp
	add_to_group("trees")
	collision_layer = 1
	collision_mask = 0
	col = CollisionShape3D.new()
	var sh: CylinderShape3D = CylinderShape3D.new()
	sh.radius = 0.5
	sh.height = 2.0
	col.shape = sh
	col.position.y = 1.0
	add_child(col)
	model = Models.make(variant, height)
	add_child(model)
	stump = Models.make("stump", 0.55)
	stump.visible = false
	add_child(stump)

func hit(from_pos: Vector3) -> bool:
	if not alive:
		return false
	hp -= 1
	Sfx.play("chop", randf_range(0.9, 1.1))
	Fx.burst(get_parent(), global_position + Vector3(0, 1.1, 0), Color(0.62, 0.42, 0.22), 6, 2.5, 0.07, 0.5)
	var tw: Tween = create_tween()
	model.scale = Vector3(1.1, 0.93, 1.1)
	tw.tween_property(model, "scale", Vector3.ONE, 0.18).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	if hp <= 0:
		_fell(from_pos)
		return true
	return false

func _fell(from_pos: Vector3) -> void:
	alive = false
	claimed_by = null
	col.set_deferred("disabled", true)
	Sfx.play("fall")
	respawn_left = Config.num("tree_respawn_seconds", 28.0)
	var away: Vector3 = global_position - from_pos
	away.y = 0.0
	if away.length() < 0.01:
		away = Vector3.FORWARD
	away = away.normalized()
	var axis: Vector3 = Vector3.UP.cross(away).normalized()
	var tw: Tween = create_tween()
	tw.tween_method(_fall_step.bind(axis), 0.0, 1.5, 0.5).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	tw.tween_property(model, "scale", Vector3.ONE * 0.01, 0.25)
	tw.tween_callback(func() -> void:
		model.visible = false
		stump.visible = true
		Fx.burst(get_parent(), global_position + Vector3(0, 0.3, 0), Color(0.35, 0.65, 0.3), 8, 2.0, 0.08, 0.6))
	felled.emit(self)

func _fall_step(a: float, axis: Vector3) -> void:
	model.basis = Basis(axis, a)

func _process(delta: float) -> void:
	if alive:
		return
	respawn_left -= delta
	if respawn_left <= 0.0:
		_regrow()

func _regrow() -> void:
	alive = true
	hp = max_hp
	stump.visible = false
	model.visible = true
	model.basis = Basis.IDENTITY
	model.scale = Vector3.ONE * 0.05
	col.set_deferred("disabled", false)
	var tw: Tween = create_tween()
	tw.tween_property(model, "scale", Vector3.ONE, 0.8).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
