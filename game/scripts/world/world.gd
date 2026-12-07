extends Node3D
## Dünya: arazi, ışık, gün/gece, hava durumu, ağaçlar, dekor, sınırlar, ortam aracı.

const Fx = preload("res://scripts/core/fx.gd")
const TreeScript = preload("res://scripts/entities/tree_node.gd")

const AREA_X: float = 17.5
const AREA_Z_SOUTH: float = 21.0
const FENCE_Z: float = -15.0

var sun: DirectionalLight3D
var env: Environment
var sky_mat: ProceduralSkyMaterial
var rain: CPUParticles3D
var raining: bool = false
var weather_timer: float = 90.0
var rain_allowed: bool = true
var north_wall: StaticBody3D
var fence_pieces: Array = []
var forest_b: Array = []
var van: Node3D
var van_wheels: Array = []
var van_path: Array = []
var van_i: int = 0
var van_yaw: float = 0.0
var van_spin: float = 0.0
var van_steer: float = 0.0
var rng: RandomNumberGenerator = RandomNumberGenerator.new()

func build() -> void:
	rng.seed = 4242
	_build_environment()
	_build_ground()
	_build_walls()
	_build_fence()
	_build_forest_a()
	_build_decor()
	_build_rain()
	_build_van()

# ---------------- ortam ----------------
func _build_environment() -> void:
	sky_mat = ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color(0.32, 0.58, 0.92)
	sky_mat.sky_horizon_color = Color(0.72, 0.86, 0.96)
	sky_mat.ground_bottom_color = Color(0.3, 0.45, 0.3)
	sky_mat.ground_horizon_color = Color(0.72, 0.86, 0.96)
	var sky: Sky = Sky.new()
	sky.sky_material = sky_mat
	env = Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.85, 0.9, 1.0)
	env.ambient_light_energy = 0.75
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 1.0
	var we: WorldEnvironment = WorldEnvironment.new()
	we.environment = env
	add_child(we)
	sun = DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-55.0, -35.0, 0.0)
	sun.light_energy = 1.15
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 42.0
	sun.shadow_bias = 0.04
	sun.shadow_normal_bias = 1.0
	add_child(sun)

func _build_ground() -> void:
	var sh: Shader = Shader.new()
	sh.code = """
shader_type spatial;
uniform vec3 grass_a : source_color = vec3(0.40, 0.72, 0.28);
uniform vec3 grass_b : source_color = vec3(0.30, 0.60, 0.22);
varying vec3 wpos;
float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	float a = hash21(i);
	float b = hash21(i + vec2(1.0, 0.0));
	float c = hash21(i + vec2(0.0, 1.0));
	float d = hash21(i + vec2(1.0, 1.0));
	return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}
void fragment() {
	float n = vnoise(wpos.xz * 0.33) * 0.6 + vnoise(wpos.xz * 1.9) * 0.4;
	vec2 g = floor(wpos.xz * 0.5);
	float chk = mod(g.x + g.y, 2.0);
	vec3 c = mix(grass_a, grass_b, n);
	c *= 0.96 + 0.07 * chk;
	ALBEDO = c;
	ROUGHNESS = 1.0;
}
"""
	var mat: ShaderMaterial = ShaderMaterial.new()
	mat.shader = sh
	var plane: PlaneMesh = PlaneMesh.new()
	plane.size = Vector2(220.0, 220.0)
	var mi: MeshInstance3D = MeshInstance3D.new()
	mi.mesh = plane
	mi.material_override = mat
	mi.position = Vector3(0, 0, -5)
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	# toprak yollar
	var dirt: StandardMaterial3D = Fx.flat_mat(Color(0.74, 0.62, 0.44))
	_strip(Vector3(0, 0.01, 6), Vector2(30, 3.2), dirt)
	_strip(Vector3(0, 0.01, -2), Vector2(3.2, 28), dirt)
	_strip(Vector3(9, 0.01, 11), Vector2(3.2, 14), dirt)
	_strip(Vector3(0, 0.01, 12), Vector2(32, 3.0), dirt)
	_strip(Vector3(-9, 0.01, 7), Vector2(3.0, 12), dirt)

func _strip(pos: Vector3, size: Vector2, mat: Material) -> void:
	var m: PlaneMesh = PlaneMesh.new()
	m.size = size
	var mi: MeshInstance3D = MeshInstance3D.new()
	mi.mesh = m
	mi.material_override = mat
	mi.position = pos
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)

# ---------------- sınırlar ----------------
func _wall(center: Vector3, size: Vector3) -> StaticBody3D:
	var b: StaticBody3D = StaticBody3D.new()
	b.collision_layer = 1
	b.collision_mask = 0
	var cs: CollisionShape3D = CollisionShape3D.new()
	var bs: BoxShape3D = BoxShape3D.new()
	bs.size = size
	cs.shape = bs
	b.add_child(cs)
	b.position = center
	add_child(b)
	return b

func _build_walls() -> void:
	_wall(Vector3(-AREA_X - 1.0, 1.5, 3), Vector3(2, 3, 80))
	_wall(Vector3(AREA_X + 1.0, 1.5, 3), Vector3(2, 3, 80))
	_wall(Vector3(0, 1.5, AREA_Z_SOUTH + 1.0), Vector3(40, 3, 2))
	north_wall = _wall(Vector3(0, 1.5, FENCE_Z - 0.6), Vector3(40, 3, 1.2))

func _build_fence() -> void:
	var n: int = 18
	for i in n:
		var f: Node3D = Models.make("fence", 0.0, 2.0)
		f.position = Vector3(-AREA_X + 1.0 + float(i) * 2.0, 0, FENCE_Z)
		add_child(f)
		fence_pieces.append(f)

func open_north() -> void:
	for f in fence_pieces:
		var tw: Tween = f.create_tween()
		tw.tween_property(f, "scale", Vector3.ONE * 0.01, 0.5).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_IN)
		tw.tween_callback(f.queue_free)
	fence_pieces.clear()
	north_wall.queue_free()
	_wall(Vector3(0, 1.5, -36.0), Vector3(40, 3, 1.2))
	_build_forest_b()

# ---------------- ağaçlar ----------------
func _place_trees(count: int, x0: float, x1: float, z0: float, z1: float, avoid: Array, out: Array) -> void:
	var variants: Array = ["tree_oak", "tree_pine", "tree_fat", "tree_pine_tall", "tree_oak", "tree_autumn"]
	var pts: Array = []
	var tries: int = 0
	while pts.size() < count and tries < 800:
		tries += 1
		var p: Vector2 = Vector2(rng.randf_range(x0, x1), rng.randf_range(z0, z1))
		var ok: bool = true
		for q in pts:
			if (q as Vector2).distance_to(p) < 2.7:
				ok = false
				break
		if ok:
			for a in avoid:
				if p.distance_to(Vector2((a as Vector3).x, (a as Vector3).z)) < 3.4:
					ok = false
					break
		if ok:
			pts.append(p)
	for p in pts:
		var t = TreeScript.new()
		add_child(t)
		t.position = Vector3((p as Vector2).x, 0, (p as Vector2).y)
		var v: String = variants[rng.randi() % variants.size()]
		t.setup(v, rng.randf_range(3.0, 3.9))
		t.rotation.y = rng.randf_range(0.0, TAU)
		out.append(t)

func _zone_positions() -> Array:
	var arr: Array = []
	for z in Config.B.get("zones", []):
		arr.append(Vector3(float(z["pos"][0]), 0, float(z["pos"][2])))
	return arr

func _build_forest_a() -> void:
	var out: Array = []
	var avoid: Array = _zone_positions()
	avoid.append(Vector3(0, 0, 1))
	_place_trees(2, -4.5, 4.5, -5.5, -2.5, [Vector3(0, 0, 1)], out)
	_place_trees(16, -14.5, 14.5, -11.0, -2.5, avoid, out)

func _build_forest_b() -> void:
	var avoid: Array = _zone_positions()
	_place_trees(22, -15.0, 15.0, -33.0, -17.5, avoid, forest_b)
	for t in forest_b:
		var s: Vector3 = t.scale
		t.scale = Vector3.ONE * 0.05
		var tw: Tween = t.create_tween()
		tw.tween_property(t, "scale", s, 0.7).set_delay(rng.randf_range(0.0, 0.8)).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)

# ---------------- dekor (MultiMesh: az çizim çağrısı) ----------------
func _mesh_parts(id: String) -> Array:
	var inst: Node3D = Models.scene(id).instantiate()
	var parts: Array = []
	_gather(inst, Transform3D.IDENTITY, parts)
	inst.queue_free()
	return parts

func _gather(n: Node, xf: Transform3D, out: Array) -> void:
	var cur: Transform3D = xf
	if n is Node3D:
		cur = xf * (n as Node3D).transform
	if n is MeshInstance3D and (n as MeshInstance3D).mesh != null:
		out.append({"mesh": (n as MeshInstance3D).mesh, "xf": cur})
	for c in n.get_children():
		_gather(c, cur, out)

func _scatter(id: String, count: int, height: float, area_check: Callable, shadows: bool) -> void:
	var tmp: Node3D = Models.make(id, height)
	var parts: Array = _mesh_parts(id)
	var holder_scale: float = tmp.get_child(0).scale.x
	var holder_pos: Vector3 = tmp.get_child(0).position
	tmp.free()
	var xfs: Array = []
	var tries: int = 0
	while xfs.size() < count and tries < count * 20:
		tries += 1
		var p: Vector3 = Vector3(rng.randf_range(-60, 60), 0, rng.randf_range(-62, 50))
		if area_check.call(p):
			var b: Basis = Basis(Vector3.UP, rng.randf_range(0, TAU)) * Basis.from_scale(Vector3.ONE * rng.randf_range(0.8, 1.25))
			xfs.append(Transform3D(b, p))
	for part in parts:
		var mm: MultiMesh = MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = part["mesh"]
		mm.instance_count = xfs.size()
		for i in xfs.size():
			var base: Transform3D = Transform3D(Basis.from_scale(Vector3.ONE * holder_scale), holder_pos)
			mm.set_instance_transform(i, (xfs[i] as Transform3D) * base * (part["xf"] as Transform3D))
		var mmi: MultiMeshInstance3D = MultiMeshInstance3D.new()
		mmi.multimesh = mm
		mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadows else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mmi)

func _outside_play(p: Vector3) -> bool:
	return absf(p.x) > AREA_X + 3.0 or p.z > AREA_Z_SOUTH + 3.0 or p.z < -38.0

func _outside_play_far(p: Vector3) -> bool:
	return _outside_play(p) and not (absf(p.x) < 30.0 and p.z > -38.0 and p.z < 12.0 and absf(p.x) < AREA_X + 6.0)

func _flower_area(p: Vector3) -> bool:
	return absf(p.x) <= AREA_X and p.z <= AREA_Z_SOUTH and p.z >= -14.5 and rng.randf() < 0.3

func _bush_area(p: Vector3) -> bool:
	return absf(p.x) > AREA_X - 3.0 and absf(p.x) < AREA_X and p.z < AREA_Z_SOUTH and p.z > -14.0

func _build_decor() -> void:
	var f: Callable = _outside_play
	_scatter("tree_pine", 70, 4.0, f, false)
	_scatter("tree_oak", 60, 3.6, f, false)
	_scatter("tree_fat", 40, 3.4, f, false)
	_scatter("bush_large", 60, 1.0, f, false)
	_scatter("rock_large", 25, 0.9, f, false)
	_scatter("flower_red", 50, 0.5, _flower_area, false)
	_scatter("bush", 40, 0.8, _bush_area, false)
	# binalar (manzara)
	var layout: Array = [["building_a", -27, 8], ["building_b", -29, 18], ["building_d", 27, -4], ["building_e", 28, 24], ["building_g", -26, -8], ["building_f", 26, 12], ["building_h", -30, 30]]
	for e in layout:
		var b: Node3D = Models.make(str(e[0]), 0.0, 6.5)
		b.position = Vector3(float(e[1]), 0, float(e[2]))
		b.rotation.y = 0.5 * PI if float(e[1]) < 0.0 else -0.5 * PI
		add_child(b)
	var truck: Node3D = Models.make("tractor", 0.0, 2.8)
	truck.position = Vector3(-14.5, 0, 17.0)
	truck.rotation.y = 0.6
	add_child(truck)
	var pile: Node3D = Models.make("barrels", 0.0, 1.6)
	pile.position = Vector3(14.0, 0, -1.0)
	add_child(pile)
	var camp: Node3D = Models.make("campfire", 0.0, 1.2)
	camp.position = Vector3(-14.0, 0, 3.0)
	add_child(camp)

# ---------------- yağmur ----------------
func _build_rain() -> void:
	rain = CPUParticles3D.new()
	rain.amount = 350
	rain.lifetime = 1.0
	rain.emitting = false
	rain.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	rain.emission_box_extents = Vector3(14, 0.1, 14)
	rain.direction = Vector3(0.1, -1, 0)
	rain.spread = 2.0
	rain.initial_velocity_min = 16.0
	rain.initial_velocity_max = 20.0
	rain.gravity = Vector3(0, -4, 0)
	var q: QuadMesh = QuadMesh.new()
	q.size = Vector2(0.03, 0.55)
	q.material = Fx.flat_mat(Color(0.75, 0.85, 1.0, 0.55), true)
	rain.mesh = q
	rain.position = Vector3(0, 14, 0)
	rain.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(rain)

func set_rain_allowed(v: bool) -> void:
	rain_allowed = v
	if not v:
		raining = false
		rain.emitting = false

func update_world(delta: float, tod: float, focus: Vector3) -> void:
	# gün/gece
	var elev: float = sin((tod - 0.25) * TAU)
	var day: float = clampf(elev * 1.6 + 0.35, 0.0, 1.0)
	sun.rotation_degrees.x = -lerpf(8.0, 62.0, clampf(elev, 0.0, 1.0)) if elev > 0.0 else -8.0
	var dusk: float = clampf(1.0 - absf(elev) * 3.0, 0.0, 1.0)
	var warm: Color = Color(1.0, 0.72, 0.5)
	var white: Color = Color(1.0, 0.97, 0.9)
	var moon: Color = Color(0.5, 0.6, 1.0)
	var sun_col: Color = white.lerp(warm, dusk)
	sun.light_color = sun_col.lerp(moon, 1.0 - day)
	var rain_dim: float = 0.65 if raining else 1.0
	sun.light_energy = lerpf(0.18, 1.2, day) * rain_dim
	env.ambient_light_energy = lerpf(0.38, 0.8, day)
	env.ambient_light_color = Color(0.55, 0.62, 0.9).lerp(Color(0.88, 0.92, 1.0), day)
	sky_mat.sky_top_color = Color(0.05, 0.08, 0.2).lerp(Color(0.32, 0.58, 0.92), day)
	sky_mat.sky_horizon_color = Color(0.12, 0.14, 0.3).lerp(Color(0.72, 0.86, 0.96).lerp(Color(1.0, 0.7, 0.5), dusk), day)
	sky_mat.ground_horizon_color = sky_mat.sky_horizon_color
	sky_mat.ground_bottom_color = Color(0.08, 0.12, 0.1).lerp(Color(0.3, 0.45, 0.3), day)
	if raining:
		sky_mat.sky_top_color = sky_mat.sky_top_color.lerp(Color(0.45, 0.5, 0.58), 0.6)
		sky_mat.sky_horizon_color = sky_mat.sky_horizon_color.lerp(Color(0.6, 0.64, 0.7), 0.6)
	# hava durumu
	weather_timer -= delta
	if weather_timer <= 0.0:
		weather_timer = rng.randf_range(90.0, 180.0)
		raining = rain_allowed and rng.randf() < 0.28
		rain.emitting = raining
	rain.global_position = Vector3(focus.x, 14.0, focus.z)
	_update_van(delta)

# ---------------- ortam aracı (tekerlekler gerçekten döner) ----------------
func _build_van() -> void:
	van = Models.make("delivery_van", 0.0, 3.6)
	add_child(van)
	var inst: Node = van.get_child(0)
	for n in ["wheel-front-left", "wheel-front-right", "wheel-back-left", "wheel-back-right"]:
		var w: Node3D = inst.find_child(n, true, false) as Node3D
		if w != null:
			van_wheels.append({"node": w, "rest": w.transform.basis, "front": n.begins_with("wheel-front")})
	van_path = [Vector3(-24, 0, 24), Vector3(24, 0, 24), Vector3(24, 0, -38), Vector3(-24, 0, -38)]
	van.position = van_path[0]

func _update_van(delta: float) -> void:
	if van == null:
		return
	var target: Vector3 = van_path[van_i]
	var to: Vector3 = target - van.position
	to.y = 0.0
	if to.length() < 1.5:
		van_i = (van_i + 1) % van_path.size()
		return
	var want: float = atan2(to.x, to.z)
	var diff: float = wrapf(want - van_yaw, -PI, PI)
	var turn: float = clampf(diff, -1.4 * delta, 1.4 * delta)
	van_yaw += turn
	van_steer = lerpf(van_steer, clampf(diff, -0.5, 0.5), 8.0 * delta)
	var speed: float = 4.5
	van.rotation.y = van_yaw
	van.position += Vector3(sin(van_yaw), 0, cos(van_yaw)) * speed * delta
	van_spin += speed * delta / 0.35
	for w in van_wheels:
		var b: Basis = (w["rest"] as Basis) * Basis(Vector3.RIGHT, van_spin)
		if w["front"]:
			b = Basis(Vector3.UP, van_steer) * b
		(w["node"] as Node3D).transform.basis = b
