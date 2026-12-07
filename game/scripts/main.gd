extends Node3D
## Ana sahne: dünyayı, oyuncuyu, bölgeleri, arayüzü ve görev yönlendirmesini bir araya getirir.

const World = preload("res://scripts/world/world.gd")
const Player = preload("res://scripts/entities/player.gd")
const Worker = preload("res://scripts/entities/worker.gd")
const SellPoint = preload("res://scripts/entities/sell_point.gd")
const UnlockZone = preload("res://scripts/entities/unlock_zone.gd")
const Hud = preload("res://scripts/ui/hud.gd")
const Fx = preload("res://scripts/core/fx.gd")

const CAM_OFFSET: Vector3 = Vector3(0.0, 15.0, 11.0)
const WORKER_MODELS: Array = ["mini_male_b", "mini_female_b", "mini_male_d", "mini_female_e"]

var world
var player
var cam: Camera3D
var hud
var zones: Dictionary = {}
var sellpoints: Array = []
var worker_count: int = 0
var has_station: bool = false
var station_pos: Vector3 = Vector3.ZERO
var station_dismissed: bool = false
var prev_panel: String = ""
var arrow: Node3D
var ground_arrow: Node3D
var quest_timer: float = 0.0
var objective_pos: Variant = null
var save_tod_timer: float = 0.0

func _ready() -> void:
	randomize()
	DisplayServer.screen_set_keep_on(true)
	world = World.new()
	add_child(world)
	world.build()
	cam = Camera3D.new()
	cam.fov = 52.0
	cam.keep_aspect = Camera3D.KEEP_WIDTH
	cam.near = 0.5
	cam.far = 260.0
	cam.rotation_degrees = Vector3(-55.0, 0.0, 0.0)
	add_child(cam)
	cam.current = true
	player = Player.new()
	add_child(player)
	player.position = Vector3(0.0, 0.0, 1.5)
	player.chopped_log.connect(_on_chopped_log)
	cam.position = player.position + CAM_OFFSET
	_make_stall("stall1", Vector3(9.0, 0.0, 5.0))
	_build_zones()
	_build_arrows()
	hud = Hud.new()
	add_child(hud)
	hud.quality_changed.connect(apply_quality)
	apply_quality()
	Game.zone_completed.connect(_on_zone_completed)
	Game.money_changed.connect(_on_money_changed)

# ---------------- kurulum ----------------
func _make_stall(id: String, pos: Vector3) -> Node3D:
	var sp = SellPoint.new()
	add_child(sp)
	sp.position = pos
	sp.setup(id, self)
	sellpoints.append(sp)
	return sp

func _build_zones() -> void:
	for z in Config.B.get("zones", []):
		var zone = UnlockZone.new()
		add_child(zone)
		var arr: Array = z["pos"]
		zone.position = Vector3(float(arr[0]), 0.0, float(arr[2]))
		zone.setup(z, _make_preview(str(z["kind"])))
		zone.completed.connect(_on_zone_done)
		zones[str(z["id"])] = zone
		if Game.is_done(str(z["id"])):
			_apply_zone(str(z["id"]), true)

func _make_preview(kind: String) -> Node3D:
	match kind:
		"worker":
			var c: Node3D = Models.make_character("mini_male_b")
			c.position = Vector3(0, 0, 0)
			return c
		"station":
			var b: Node3D = Models.make("building_c", 0.0, 4.6)
			b.position = Vector3(0, 0, -3.2)
			return b
		"land":
			var g: Node3D = Node3D.new()
			for i in 3:
				var t: Node3D = Models.make("tree_pine_tall", 3.4)
				t.position = Vector3(-2.2 + float(i) * 2.2, 0, -3.5)
				g.add_child(t)
			return g
		"stall":
			return Models.make("tent", 0.0, 3.4)
	return null

func _build_arrows() -> void:
	var cone: CylinderMesh = CylinderMesh.new()
	cone.top_radius = 0.0
	cone.bottom_radius = 0.45
	cone.height = 0.9
	cone.radial_segments = 16
	var mat: StandardMaterial3D = Fx.flat_mat(Color(1.0, 0.62, 0.1), true)
	arrow = Node3D.new()
	var am: MeshInstance3D = MeshInstance3D.new()
	am.mesh = cone
	am.material_override = mat
	am.rotation.x = PI
	am.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	arrow.add_child(am)
	add_child(arrow)
	arrow.visible = false
	ground_arrow = Node3D.new()
	var gm: MeshInstance3D = MeshInstance3D.new()
	var flat: CylinderMesh = CylinderMesh.new()
	flat.top_radius = 0.0
	flat.bottom_radius = 0.38
	flat.height = 0.8
	flat.radial_segments = 12
	gm.mesh = flat
	gm.material_override = mat
	gm.rotation.x = -PI * 0.5
	gm.scale = Vector3(1.0, 1.0, 0.35)
	gm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	ground_arrow.add_child(gm)
	add_child(ground_arrow)
	ground_arrow.visible = false

# ---------------- bölge tamamlanınca ----------------
func _on_zone_done(id: String) -> void:
	_apply_zone(id, false)
	hud.toast(Loc.t("zone." + id) + " " + Loc.t("zone.opened"), Color(1.0, 0.92, 0.4))

func _on_zone_completed(_id: String) -> void:
	pass

func _pop_in(n: Node3D) -> void:
	var target: Vector3 = n.scale
	n.scale = Vector3.ONE * 0.02
	var tw: Tween = n.create_tween()
	tw.tween_property(n, "scale", target, 0.7).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)

func _apply_zone(id: String, instant: bool) -> void:
	var zone = zones[id]
	var kind: String = str(zone.kind)
	var pos: Vector3 = zone.position
	match kind:
		"worker":
			var w = Worker.new()
			add_child(w)
			w.position = pos + Vector3(0, 0, 1.4)
			w.setup(WORKER_MODELS[worker_count % WORKER_MODELS.size()])
			worker_count += 1
			if not instant:
				_pop_in(w)
				Fx.burst(self, w.position + Vector3(0, 1, 0), Color(1, 0.9, 0.4), 16, 4.0, 0.09, 0.8)
		"station":
			var b: Node3D = Models.make("building_c", 0.0, 4.6)
			b.position = pos + Vector3(0, 0, -3.2)
			add_child(b)
			if not instant:
				_pop_in(b)
			var ring: MeshInstance3D = MeshInstance3D.new()
			var cm: CylinderMesh = CylinderMesh.new()
			cm.top_radius = 1.9
			cm.bottom_radius = 1.9
			cm.height = 0.05
			cm.radial_segments = 40
			ring.mesh = cm
			ring.material_override = Fx.flat_mat(Color(0.35, 0.55, 1.0, 0.5))
			ring.position = pos
			add_child(ring)
			var lbl: Label3D = Label3D.new()
			lbl.text = Loc.t("upg.title")
			lbl.font = Fx.FONT
			lbl.font_size = 56
			lbl.pixel_size = 0.0085
			lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
			lbl.no_depth_test = true
			lbl.outline_size = 14
			lbl.position = pos + Vector3(0, 3.0, 0)
			add_child(lbl)
			has_station = true
			station_pos = pos
		"land":
			world.open_north()
		"stall":
			var sp: Node3D = _make_stall("stall2", pos)
			if not instant:
				_pop_in(sp)

func _on_chopped_log(from_pos: Vector3) -> void:
	Game.stats["logs_chopped"] = int(Game.stats["logs_chopped"]) + 1
	player.receive_log(from_pos)
	Game.stats_changed.emit()

func _on_money_changed(_v: int) -> void:
	pass

# ---------------- kalite ----------------
func apply_quality() -> void:
	var q: String = str(Game.settings.get("quality", "auto"))
	if q == "auto":
		q = "low" if OS.get_processor_count() <= 4 else "medium"
	Engine.max_fps = int(Game.settings.get("fps", 60))
	var vp: Viewport = get_viewport()
	match q:
		"low":
			world.sun.shadow_enabled = false
			vp.msaa_3d = Viewport.MSAA_DISABLED
			vp.scaling_3d_scale = 0.75
			world.set_rain_allowed(false)
		"medium":
			world.sun.shadow_enabled = true
			world.sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
			RenderingServer.directional_shadow_atlas_set_size(2048, true)
			vp.msaa_3d = Viewport.MSAA_DISABLED
			vp.scaling_3d_scale = 0.9
			world.set_rain_allowed(true)
		"high":
			world.sun.shadow_enabled = true
			world.sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
			RenderingServer.directional_shadow_atlas_set_size(4096, true)
			vp.msaa_3d = Viewport.MSAA_2X
			vp.scaling_3d_scale = 1.0
			world.set_rain_allowed(true)
		"ultra":
			world.sun.shadow_enabled = true
			world.sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
			RenderingServer.directional_shadow_atlas_set_size(4096, true)
			vp.msaa_3d = Viewport.MSAA_4X
			vp.scaling_3d_scale = 1.0
			world.set_rain_allowed(true)

# ---------------- döngü ----------------
func _physics_process(_delta: float) -> void:
	var v: Vector2 = hud.joystick.value
	if v == Vector2.ZERO:
		v = Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")
		if Input.is_key_pressed(KEY_A): v.x -= 1.0
		if Input.is_key_pressed(KEY_D): v.x += 1.0
		if Input.is_key_pressed(KEY_W): v.y -= 1.0
		if Input.is_key_pressed(KEY_S): v.y += 1.0
		if v.length() > 1.0:
			v = v.normalized()
	player.move_input = v if hud.active_panel == "" or hud.active_panel == "upgrades" else Vector2.ZERO

func _process(delta: float) -> void:
	# kamera
	var desired: Vector3 = player.position + CAM_OFFSET
	cam.position = cam.position.lerp(desired, clampf(1.0 - exp(-7.0 * delta), 0.0, 1.0))
	# zaman ve hava
	var day_len: float = maxf(60.0, Config.num("day_length_seconds", 480.0))
	Game.tod = fmod(Game.tod + delta / day_len, 1.0)
	world.update_world(delta, Game.tod, player.position)
	# kilitli alanlar
	for id in zones.keys():
		zones[id].tick(delta, player)
	_station_logic()
	# görev
	quest_timer -= delta
	if quest_timer <= 0.0:
		quest_timer = 0.25
		_update_objective()
	_update_arrows(delta)

func _station_logic() -> void:
	if not has_station:
		return
	var d: float = Vector2(player.position.x - station_pos.x, player.position.z - station_pos.z).length()
	var inside: bool = d < 2.0
	if prev_panel == "upgrades" and hud.active_panel == "" and inside:
		station_dismissed = true
	if not inside:
		station_dismissed = false
		if hud.active_panel == "upgrades":
			hud.close_panel()
	elif hud.active_panel == "" and not station_dismissed:
		hud.open_upgrades()
	prev_panel = hud.active_panel

# ---------------- görev yönlendirme ----------------
func _nearest_alive_tree():
	var best = null
	var bd: float = 1.0e9
	for t in get_tree().get_nodes_in_group("trees"):
		if not t.alive:
			continue
		var d: float = player.position.distance_to(t.global_position)
		if d < bd:
			bd = d
			best = t
	return best

func _next_zone() -> Variant:
	for z in Config.B.get("zones", []):
		if not Game.is_done(str(z["id"])):
			return z
	return null

func _nearest_sell():
	var best = null
	var bd: float = 1.0e9
	for s in sellpoints:
		var d: float = player.position.distance_to(s.drop_world())
		if d < bd:
			bd = d
			best = s
	return best

func _update_objective() -> void:
	objective_pos = null
	var text: String = ""
	for sp in sellpoints:
		if sp.cash_pile.amount > 0:
			text = Loc.t("q.collect")
			objective_pos = sp.cash_pile.global_position
			break
	if objective_pos == null:
		var tree = _nearest_alive_tree()
		var sell = _nearest_sell()
		var nz: Variant = _next_zone()
		if Game.carry_wood >= Game.capacity() or (Game.carry_wood > 0 and tree == null):
			text = Loc.t("q.deliver")
			objective_pos = sell.drop_world()
		elif nz != null and Game.money >= mini(int(nz["cost"]) - int(Game.zone_state(str(nz["id"]))["paid"]), 40) and Game.money > 0:
			text = "%s: %s" % [Loc.t("q.unlock"), Loc.t("zone." + str(nz["id"]))]
			objective_pos = zones[str(nz["id"])].global_position
		elif Game.carry_free() > 0 and tree != null:
			text = Loc.t("q.chop")
			objective_pos = tree.global_position
		elif Game.carry_wood > 0:
			text = Loc.t("q.deliver")
			objective_pos = sell.drop_world()
		elif nz == null:
			text = Loc.t("q.phase2")
		else:
			text = Loc.t("q.wait")
	hud.set_quest(text)

func _update_arrows(delta: float) -> void:
	if objective_pos == null:
		arrow.visible = false
		ground_arrow.visible = false
		return
	var tgt: Vector3 = objective_pos
	arrow.visible = true
	arrow.position = Vector3(tgt.x, 4.2 + sin(Time.get_ticks_msec() / 220.0) * 0.35, tgt.z)
	var to: Vector3 = tgt - player.position
	to.y = 0.0
	if to.length() > 4.5:
		var d: Vector3 = to.normalized()
		ground_arrow.visible = true
		ground_arrow.position = player.position + d * 2.1 + Vector3(0, 0.12, 0)
		ground_arrow.rotation.y = atan2(-d.x, -d.z)
	else:
		ground_arrow.visible = false
