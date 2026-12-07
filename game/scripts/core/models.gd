extends Node
## 3B model yükleyici. Tüm modeller CC0 (Kenney / Quaternius), bkz. ASSETS.md.
## Modeller yere oturacak ve verilen yüksekliğe/uzunluğa ölçeklenecek şekilde sarılır.

const CHAR_SCALE: float = 2.1
# glTF modelleri +Z yönüne bakar. Karakter ters dönüyorsa PI yapın.
const FORWARD_YAW: float = 0.0

var _cache: Dictionary = {}
var _aabb_cache: Dictionary = {}

func scene(id: String) -> PackedScene:
	if not _cache.has(id):
		_cache[id] = load("res://assets/models/%s.glb" % id)
	return _cache[id]

## Karakter: iskeletli modeller, ayakları y=0'da ve x/z merkezli gelir.
func make_character(id: String, scale_factor: float = CHAR_SCALE) -> Node3D:
	var holder: Node3D = Node3D.new()
	holder.name = id
	var inst: Node3D = scene(id).instantiate()
	inst.scale = Vector3.ONE * scale_factor
	inst.rotation.y = FORWARD_YAW
	holder.add_child(inst)
	return holder

## Cansız modeller: yere oturtur, x/z merkezler. height veya longest ile ölçeklenir.
func make(id: String, height: float = 0.0, longest: float = 0.0, ground: bool = true) -> Node3D:
	var holder: Node3D = Node3D.new()
	holder.name = id
	var inst: Node3D = scene(id).instantiate()
	var box: AABB = _aabb_of(id, inst)
	var s: float = 1.0
	if height > 0.0 and box.size.y > 0.0001:
		s = height / box.size.y
	elif longest > 0.0:
		var m: float = maxf(box.size.x, maxf(box.size.y, box.size.z))
		if m > 0.0001:
			s = longest / m
	inst.scale = Vector3.ONE * s
	var c: Vector3 = box.get_center()
	var oy: float = -box.position.y * s if ground else -c.y * s
	inst.position = Vector3(-c.x * s, oy, -c.z * s)
	holder.add_child(inst)
	return holder

func _aabb_of(id: String, inst: Node) -> AABB:
	if _aabb_cache.has(id):
		return _aabb_cache[id]
	var boxes: Array = []
	_collect(inst, Transform3D.IDENTITY, boxes)
	var result: AABB = AABB(Vector3.ZERO, Vector3.ONE)
	var first: bool = true
	for b in boxes:
		if first:
			result = b
			first = false
		else:
			result = result.merge(b)
	_aabb_cache[id] = result
	return result

func _collect(n: Node, xf: Transform3D, out: Array) -> void:
	var cur: Transform3D = xf
	if n is Node3D:
		cur = xf * (n as Node3D).transform
	if n is MeshInstance3D:
		var mi: MeshInstance3D = n as MeshInstance3D
		if mi.mesh != null:
			out.append(cur * mi.mesh.get_aabb())
	for c in n.get_children():
		_collect(c, cur, out)

func find_anim_player(root: Node) -> AnimationPlayer:
	var found: Array = root.find_children("*", "AnimationPlayer", true, false)
	if found.is_empty():
		return null
	return found[0] as AnimationPlayer

func setup_loops(ap: AnimationPlayer, looping: Array) -> void:
	if ap == null:
		return
	for n in looping:
		if ap.has_animation(n):
			ap.get_animation(n).loop_mode = Animation.LOOP_LINEAR

func find_skeleton(root: Node) -> Skeleton3D:
	var found: Array = root.find_children("*", "Skeleton3D", true, false)
	if found.is_empty():
		return null
	return found[0] as Skeleton3D

## Yarı saydam "önizleme" görünümü (kilitli alanlarda gelecekteki bina).
func ghostify(root: Node, alpha: float = 0.38, tint: Color = Color(0.75, 0.85, 1.0)) -> void:
	var mat: StandardMaterial3D = StandardMaterial3D.new()
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color = Color(tint.r, tint.g, tint.b, alpha)
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	for m in root.find_children("*", "MeshInstance3D", true, false):
		(m as MeshInstance3D).material_override = mat
		(m as MeshInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

func set_shadows(root: Node, on: bool) -> void:
	var mode: int = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if on else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	for m in root.find_children("*", "MeshInstance3D", true, false):
		(m as MeshInstance3D).cast_shadow = mode
