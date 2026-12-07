extends Node3D
## Animasyonlu karakter + sırt yığını + (isteğe bağlı) balta. Oyuncu, işçi ve müşteri kullanır.

const Stack = preload("res://scripts/entities/carry_stack.gd")
var model: Node3D
var ap: AnimationPlayer
var stack
var axe: Node3D
var cur: String = ""
var face_yaw: float = 0.0

func setup(model_id: String, with_axe: bool = false) -> void:
	model = Models.make_character(model_id)
	add_child(model)
	ap = Models.find_anim_player(model)
	Models.setup_loops(ap, ["idle", "walk", "sprint", "static"])
	stack = Stack.new()
	stack.position = Vector3(0.0, 0.5, -0.42)
	add_child(stack)
	if with_axe:
		_attach_axe()
	play("idle")

func play(anim: String, speed: float = 1.0, blend: float = 0.15) -> void:
	if ap == null or not ap.has_animation(anim):
		return
	if anim == cur and absf(ap.speed_scale - speed) < 0.01 and ap.is_playing():
		return
	cur = anim
	ap.play(anim, blend, speed)

func face_dir(dir: Vector3, dt: float, rate: float = 14.0) -> void:
	if Vector2(dir.x, dir.z).length() < 0.01:
		return
	var target: float = atan2(dir.x, dir.z)
	face_yaw = lerp_angle(face_yaw, target, clampf(rate * dt, 0.0, 1.0))
	rotation.y = face_yaw

func _attach_axe() -> void:
	var sk: Skeleton3D = Models.find_skeleton(model)
	if sk == null or sk.find_bone("arm-right") < 0:
		return
	var att: BoneAttachment3D = BoneAttachment3D.new()
	att.bone_name = "arm-right"
	sk.add_child(att)
	axe = Models.make("axe", 0.0, 0.3, false)
	axe.position = Vector3(0.0, -0.15, 0.03)
	axe.rotation_degrees = Vector3(-90.0, 0.0, 0.0)
	att.add_child(axe)

func set_axe_visible(v: bool) -> void:
	if axe != null:
		axe.visible = v
