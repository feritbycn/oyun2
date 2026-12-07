extends RefCounted
## Görsel efekt yardımcıları (statik): yüzen yazı, parçacık patlaması, para mesh'i.

const FONT: Font = preload("res://assets/fonts/Baloo2_800ExtraBold.ttf")

static func float_text(parent: Node, pos: Vector3, text: String, color: Color = Color.WHITE, size: float = 0.55, rise: float = 1.6) -> void:
	var l: Label3D = Label3D.new()
	l.text = text
	l.font = FONT
	l.font_size = 64
	l.pixel_size = 0.0085 * size / 0.5
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	l.no_depth_test = true
	l.shaded = false
	l.modulate = color
	l.outline_size = 14
	l.outline_modulate = Color(0.08, 0.1, 0.08, 0.95)
	parent.add_child(l)
	l.global_position = pos
	var tw: Tween = l.create_tween()
	tw.set_parallel(true)
	tw.tween_property(l, "position:y", l.position.y + rise, 0.9).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC)
	tw.tween_property(l, "modulate:a", 0.0, 0.45).set_delay(0.5)
	tw.chain().tween_callback(l.queue_free)

static func burst(parent: Node, pos: Vector3, color: Color, count: int = 10, speed: float = 3.0, size: float = 0.09, life: float = 0.6) -> void:
	var p: CPUParticles3D = CPUParticles3D.new()
	p.one_shot = true
	p.explosiveness = 1.0
	p.amount = count
	p.lifetime = life
	p.emitting = false
	var m: SphereMesh = SphereMesh.new()
	m.radius = size
	m.height = size * 2.0
	m.radial_segments = 6
	m.rings = 3
	var mat: StandardMaterial3D = StandardMaterial3D.new()
	mat.albedo_color = color
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.material = mat
	p.mesh = m
	p.direction = Vector3.UP
	p.spread = 75.0
	p.initial_velocity_min = speed * 0.5
	p.initial_velocity_max = speed
	p.gravity = Vector3(0.0, -9.0, 0.0)
	parent.add_child(p)
	p.global_position = pos
	p.emitting = true
	var t: SceneTreeTimer = parent.get_tree().create_timer(life + 0.4)
	t.timeout.connect(p.queue_free)

## Yeşil para destesi mesh'i (prosedürel): yeşil gövde + krem bant.
static func cash_mesh() -> ArrayMesh:
	var st: SurfaceTool = SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	_box(st, Vector3(0, 0.07, 0), Vector3(0.52, 0.14, 0.3), Color(0.25, 0.68, 0.32))
	_box(st, Vector3(0, 0.072, 0), Vector3(0.12, 0.146, 0.31), Color(0.93, 0.9, 0.7))
	st.generate_normals()
	var mesh: ArrayMesh = st.commit()
	var mat: StandardMaterial3D = StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	mat.roughness = 0.8
	mesh.surface_set_material(0, mat)
	return mesh

static func _box(st: SurfaceTool, c: Vector3, s: Vector3, col: Color) -> void:
	var h: Vector3 = s * 0.5
	var faces: Array = [
		[Vector3(0, 0, 1), Vector3(-1, -1, 1), Vector3(1, -1, 1), Vector3(1, 1, 1), Vector3(-1, 1, 1)],
		[Vector3(0, 0, -1), Vector3(1, -1, -1), Vector3(-1, -1, -1), Vector3(-1, 1, -1), Vector3(1, 1, -1)],
		[Vector3(1, 0, 0), Vector3(1, -1, 1), Vector3(1, -1, -1), Vector3(1, 1, -1), Vector3(1, 1, 1)],
		[Vector3(-1, 0, 0), Vector3(-1, -1, -1), Vector3(-1, -1, 1), Vector3(-1, 1, 1), Vector3(-1, 1, -1)],
		[Vector3(0, 1, 0), Vector3(-1, 1, 1), Vector3(1, 1, 1), Vector3(1, 1, -1), Vector3(-1, 1, -1)],
		[Vector3(0, -1, 0), Vector3(-1, -1, -1), Vector3(1, -1, -1), Vector3(1, -1, 1), Vector3(-1, -1, 1)]
	]
	for f in faces:
		var shade: float = 0.78 + 0.22 * maxf(0.0, (f[0] as Vector3).dot(Vector3(0.3, 0.9, 0.3).normalized()))
		var cc: Color = Color(col.r * shade, col.g * shade, col.b * shade, 1.0)
		var v: Array = []
		for i in range(1, 5):
			v.append(c + (f[i] as Vector3) * h)
		for idx in [0, 2, 1, 0, 3, 2]:  # Godot: saat yönü = ön yüz
			st.set_color(cc)
			st.add_vertex(v[idx])

static func flat_mat(color: Color, unshaded: bool = false) -> StandardMaterial3D:
	var m: StandardMaterial3D = StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = 0.9
	if unshaded:
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	if color.a < 0.99:
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	return m

## Bir düğümü başlangıç noktasından hedefe yay çizerek uçurur. target_fn() hareketli hedefin güncel dünya konumunu döner.
static func fly(node: Node3D, from_pos: Vector3, target_fn: Callable, duration: float, arc: float, on_done: Callable = Callable(), spin: float = 0.0) -> void:
	var tw: Tween = node.create_tween()
	tw.tween_method(_fly_step.bind(node, from_pos, target_fn, arc, spin), 0.0, 1.0, duration)
	tw.tween_callback(_fly_done.bind(node, on_done))

static func _fly_step(t: float, node: Node3D, from_pos: Vector3, target_fn: Callable, arc: float, spin: float) -> void:
	if not is_instance_valid(node):
		return
	var tgt: Vector3 = target_fn.call()
	node.global_position = from_pos.lerp(tgt, t) + Vector3.UP * sin(t * PI) * arc
	if spin != 0.0:
		node.rotation.y += spin

static func _fly_done(node: Node3D, on_done: Callable) -> void:
	if on_done.is_valid():
		on_done.call()
	if is_instance_valid(node):
		node.queue_free()
