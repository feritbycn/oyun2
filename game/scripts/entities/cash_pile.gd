extends Node3D
## Fiziksel para destesi. MultiMesh ile çizilir (yüzlerce nesne yaratılmaz).
## Oyuncu yaklaştığında paralar animasyonla karaktere uçar.

const Fx = preload("res://scripts/core/fx.gd")
var mmi: MultiMeshInstance3D
var mm: MultiMesh
var amount: int = 0
var max_vis: int = 72
var bundle_value: int = 10
var ring: MeshInstance3D
var _take_timer: float = 0.0
var _pending_total: int = 0
var _text_timer: float = 0.0
var _pool_mesh: ArrayMesh
signal amount_changed(a: int)

func setup(initial: int) -> void:
	max_vis = int(Config.num("max_cash_visuals", 72))
	bundle_value = maxi(1, int(Config.num("cash_bundle_value", 10)))
	_pool_mesh = Fx.cash_mesh()
	mm = MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = _pool_mesh
	mm.instance_count = max_vis
	var rng: RandomNumberGenerator = RandomNumberGenerator.new()
	rng.seed = 77
	for i in max_vis:
		var layer: int = floori(i / 12.0)
		var r: int = floori((i % 12) / 4.0)
		var c: int = i % 4
		var pos: Vector3 = Vector3((float(c) - 1.5) * 0.58, 0.02 + float(layer) * 0.15, (float(r) - 1.0) * 0.36)
		var b: Basis = Basis(Vector3.UP, rng.randf_range(-0.12, 0.12))
		mm.set_instance_transform(i, Transform3D(b, pos))
	mmi = MultiMeshInstance3D.new()
	mmi.multimesh = mm
	add_child(mmi)
	ring = MeshInstance3D.new()
	var cm: CylinderMesh = CylinderMesh.new()
	cm.top_radius = 1.5
	cm.bottom_radius = 1.5
	cm.height = 0.04
	cm.radial_segments = 32
	ring.mesh = cm
	ring.material_override = Fx.flat_mat(Color(0.2, 0.75, 0.3, 0.45))
	ring.position.y = 0.0
	ring.position.z = 0.0
	ring.position.x = 0.0
	add_child(ring)
	ring.move_child(ring, 0)
	set_amount(initial, false)

func set_amount(a: int, pop: bool = true) -> void:
	amount = maxi(0, a)
	var per: int = maxi(bundle_value, int(ceil(float(amount) / float(max_vis))))
	mm.visible_instance_count = mini(max_vis, int(ceil(float(amount) / float(per))))
	if amount == 0:
		mm.visible_instance_count = 0
	if pop and amount > 0:
		var tw: Tween = create_tween()
		mmi.scale = Vector3(1.06, 1.12, 1.06)
		tw.tween_property(mmi, "scale", Vector3.ONE, 0.15)
	amount_changed.emit(amount)

func add_cash(v: int) -> void:
	set_amount(amount + v)

func tick(delta: float, player: Node3D) -> void:
	_text_timer += delta
	if _text_timer > 0.45 and _pending_total > 0:
		_text_timer = 0.0
		Fx.float_text(get_parent(), player.global_position + Vector3(0, 2.3, 0), "+%s ₺" % Game.fmt(_pending_total), Color(0.55, 1.0, 0.5), 0.6)
		_pending_total = 0
	if amount <= 0 or player == null:
		return
	var d: float = Vector2(player.global_position.x - global_position.x, player.global_position.z - global_position.z).length()
	if d > Game.collect_radius() + 0.8:
		return
	_take_timer += delta
	if _take_timer < 0.05:
		return
	_take_timer = 0.0
	var chunk: int = maxi(bundle_value, int(ceil(float(amount) * 0.08)))
	chunk = mini(chunk, amount)
	set_amount(amount - chunk, false)
	var node: MeshInstance3D = MeshInstance3D.new()
	node.mesh = _pool_mesh
	get_parent().add_child(node)
	var start: Vector3 = global_position + Vector3(randf_range(-0.8, 0.8), 0.9, randf_range(-0.5, 0.5))
	node.global_position = start
	Fx.fly(node, start, _target.bind(player), 0.32, 1.0, _arrived.bind(chunk), 0.0)

func _target(player: Node3D) -> Vector3:
	return player.global_position + Vector3(0, 1.0, 0)

func _arrived(chunk: int) -> void:
	Game.add_money(chunk, "sales_collect")
	_pending_total += chunk
	Sfx.play("coin", randf_range(0.95, 1.35), -6.0)
