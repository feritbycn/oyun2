extends Node3D
## Para yatırarak açılan kilitli alan. Oyuncu üzerinde durdukça cüzdandan akış olur,
## ilerleme kalıcıdır, tamamlanınca bina animasyonla belirir.

const Fx = preload("res://scripts/core/fx.gd")
signal completed(zone_id: String)
var zone_id: String = ""
var kind: String = ""
var cost: int = 0
var radius: float = 1.9
var fill: MeshInstance3D
var base: MeshInstance3D
var label: Label3D
var preview: Node3D
var acc: float = 0.0
var coin_t: float = 0.0
var finished: bool = false
var name_text: String = ""

func setup(z: Dictionary, preview_node: Node3D) -> void:
	zone_id = str(z["id"])
	kind = str(z["kind"])
	cost = int(z["cost"])
	name_text = Loc.t("zone." + zone_id)
	base = MeshInstance3D.new()
	var cm: CylinderMesh = CylinderMesh.new()
	cm.top_radius = radius
	cm.bottom_radius = radius
	cm.height = 0.05
	cm.radial_segments = 40
	base.mesh = cm
	base.material_override = Fx.flat_mat(Color(0.18, 0.2, 0.22, 0.55))
	add_child(base)
	fill = MeshInstance3D.new()
	var fm: CylinderMesh = CylinderMesh.new()
	fm.top_radius = radius
	fm.bottom_radius = radius
	fm.height = 0.07
	fm.radial_segments = 40
	fill.mesh = fm
	fill.material_override = Fx.flat_mat(Color(0.3, 0.85, 0.35, 0.8))
	add_child(fill)
	label = Label3D.new()
	label.font = Fx.FONT
	label.font_size = 56
	label.pixel_size = 0.0085
	label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	label.no_depth_test = true
	label.outline_size = 14
	label.position = Vector3(0, 3.0, 0)
	add_child(label)
	preview = preview_node
	if preview != null:
		preview.position.y += 0.02
		Models.ghostify(preview)
		add_child(preview)
	if Game.is_done(zone_id):
		finished = true
		visible = false
		return
	Game.zone_progress.connect(_on_progress)
	_refresh()

func _on_progress(id: String) -> void:
	if id == zone_id:
		_refresh()

func _refresh() -> void:
	var st: Dictionary = Game.zone_state(zone_id)
	var paid: int = int(st["paid"])
	var frac: float = clampf(float(paid) / float(maxi(1, cost)), 0.0, 1.0)
	fill.scale = Vector3(maxf(0.001, sqrt(frac)), 1.0, maxf(0.001, sqrt(frac)))
	label.text = "%s\n%s %s ₺\n%s %s ₺" % [name_text, Loc.t("zone.needed"), Game.fmt(cost), Loc.t("zone.remaining"), Game.fmt(cost - paid)]

func tick(delta: float, player: Node3D) -> void:
	if finished or player == null:
		return
	var d: float = Vector2(player.global_position.x - global_position.x, player.global_position.z - global_position.z).length()
	if d > radius:
		return
	if Game.money <= 0:
		return
	var rate: float = maxf(60.0, float(cost) / 2.5)
	acc += rate * delta
	var whole: int = int(acc)
	if whole < 1:
		return
	acc -= float(whole)
	var paid: int = Game.pay_zone(zone_id, whole)
	if paid > 0:
		coin_t -= delta
		if coin_t <= 0.0:
			coin_t = 0.07
			_spawn_coin(player)
		if Game.is_done(zone_id):
			_finish()

func _spawn_coin(player: Node3D) -> void:
	var coin: Node3D = Models.make("coin", 0.0, 0.35)
	get_parent().add_child(coin)
	var start: Vector3 = player.global_position + Vector3(0, 1.1, 0)
	coin.global_position = start
	Fx.fly(coin, start, _pad_pos, 0.3, 0.9, _coin_hit, 0.35)

func _pad_pos() -> Vector3:
	return global_position + Vector3(0, 0.3, 0)

func _coin_hit() -> void:
	Sfx.play("coin", randf_range(0.8, 1.0), -8.0)

func _finish() -> void:
	finished = true
	Sfx.play("unlock")
	Fx.burst(get_parent(), global_position + Vector3(0, 0.5, 0), Color(1.0, 0.85, 0.25), 24, 5.0, 0.1, 0.9)
	var tw: Tween = create_tween()
	tw.tween_property(self, "scale", Vector3.ONE * 0.01, 0.35).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_IN)
	tw.tween_callback(_hide_self)
	completed.emit(zone_id)

func _hide_self() -> void:
	visible = false
