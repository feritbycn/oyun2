extends CanvasLayer
## Oyun arayüzü (kod ile kurulur): üst bar, görev, taşıma çubuğu, alt menü, paneller.

const FONT: Font = preload("res://assets/fonts/Baloo2_700Bold.ttf")
const JoystickScript = preload("res://scripts/ui/joystick.gd")
signal quality_changed

var joystick
var money_lbl: Label
var money_box: Control
var league_lbl: Label
var worth_lbl: Label
var league_bar: ColorRect
var league_fill: ColorRect
var carry_lbl: Label
var carry_fill: ColorRect
var carry_box: Control
var quest_lbl: Label
var panel_host: Control
var toast_lbl: Label
var active_panel: String = ""
var upgrade_list: VBoxContainer
var theme_res: Theme

func _ready() -> void:
	layer = 5
	theme_res = Theme.new()
	theme_res.default_font = FONT
	theme_res.default_font_size = 34
	var root: Control = Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.theme = theme_res
	add_child(root)
	joystick = JoystickScript.new()
	root.add_child(joystick)
	_build_top(root)
	_build_bottom(root)
	panel_host = Control.new()
	panel_host.set_anchors_preset(Control.PRESET_FULL_RECT)
	panel_host.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(panel_host)
	toast_lbl = Label.new()
	toast_lbl.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	toast_lbl.offset_left = -400
	toast_lbl.offset_right = 400
	toast_lbl.offset_top = 330
	toast_lbl.offset_bottom = 400
	toast_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	toast_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	toast_lbl.add_theme_font_size_override("font_size", 38)
	toast_lbl.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.8))
	toast_lbl.add_theme_constant_override("outline_size", 10)
	toast_lbl.modulate.a = 0.0
	root.add_child(toast_lbl)
	Game.money_changed.connect(_on_money)
	Game.carry_changed.connect(_refresh_carry)
	Game.upgrades_changed.connect(_refresh_upgrades)
	Game.stats_changed.connect(_refresh_league)
	Loc.language_changed.connect(_relabel)
	_on_money(Game.money)
	_refresh_carry()
	await get_tree().process_frame
	_refresh_league()

func _style(color: Color, radius: int = 28, border: Color = Color(0, 0, 0, 0), bw: int = 0) -> StyleBoxFlat:
	var s: StyleBoxFlat = StyleBoxFlat.new()
	s.bg_color = color
	s.set_corner_radius_all(radius)
	s.border_color = border
	s.set_border_width_all(bw)
	s.content_margin_left = 22
	s.content_margin_right = 22
	s.content_margin_top = 10
	s.content_margin_bottom = 10
	return s

func _button(text: String, color: Color = Color(0.2, 0.55, 0.9)) -> Button:
	var b: Button = Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_stylebox_override("normal", _style(color, 26))
	b.add_theme_stylebox_override("hover", _style(color.lightened(0.12), 26))
	b.add_theme_stylebox_override("pressed", _style(color.darkened(0.18), 26))
	b.add_theme_stylebox_override("disabled", _style(Color(0.35, 0.38, 0.42), 26))
	b.add_theme_color_override("font_color", Color.WHITE)
	b.add_theme_color_override("font_disabled_color", Color(0.7, 0.72, 0.75))
	b.add_theme_font_size_override("font_size", 34)
	b.custom_minimum_size = Vector2(0, 84)
	b.pressed.connect(func() -> void: Sfx.play("click"))
	return b

func _label(text: String, size: int = 34, color: Color = Color.WHITE) -> Label:
	var l: Label = Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.55))
	l.add_theme_constant_override("outline_size", 6)
	return l

# ---------------- üst bölüm ----------------
func _build_top(root: Control) -> void:
	var top: PanelContainer = PanelContainer.new()
	top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top.add_theme_stylebox_override("panel", _style(Color(0.08, 0.1, 0.14, 0.62), 30))
	top.set_anchors_preset(Control.PRESET_TOP_WIDE)
	top.offset_left = 24
	top.offset_right = -24
	top.offset_top = 28
	top.offset_bottom = 140
	root.add_child(top)
	var hb: HBoxContainer = HBoxContainer.new()
	hb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hb.add_theme_constant_override("separation", 20)
	top.add_child(hb)
	var left: VBoxContainer = VBoxContainer.new()
	left.mouse_filter = Control.MOUSE_FILTER_IGNORE
	left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	left.add_theme_constant_override("separation", 0)
	hb.add_child(left)
	league_lbl = _label("", 34, Color.WHITE)
	left.add_child(league_lbl)
	worth_lbl = _label("", 26, Color(0.8, 0.88, 1.0))
	left.add_child(worth_lbl)
	league_bar = ColorRect.new()
	league_bar.color = Color(1, 1, 1, 0.18)
	league_bar.custom_minimum_size = Vector2(0, 10)
	league_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	left.add_child(league_bar)
	league_fill = ColorRect.new()
	league_fill.color = Color(0.4, 0.9, 0.5)
	league_fill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	league_bar.add_child(league_fill)
	money_box = PanelContainer.new()
	money_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	money_box.add_theme_stylebox_override("panel", _style(Color(0.1, 0.45, 0.2, 0.9), 26, Color(0.5, 1, 0.6, 0.8), 3))
	hb.add_child(money_box)
	money_lbl = _label("0 ₺", 44, Color(0.85, 1.0, 0.85))
	money_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	money_lbl.custom_minimum_size = Vector2(230, 0)
	money_box.add_child(money_lbl)
	# taşıma çubuğu
	carry_box = Control.new()
	carry_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	carry_box.set_anchors_preset(Control.PRESET_TOP_LEFT)
	carry_box.position = Vector2(24, 156)
	carry_box.size = Vector2(380, 54)
	root.add_child(carry_box)
	var bg: Panel = Panel.new()
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bg.add_theme_stylebox_override("panel", _style(Color(0.08, 0.1, 0.14, 0.62), 22))
	bg.size = carry_box.size
	carry_box.add_child(bg)
	carry_fill = ColorRect.new()
	carry_fill.color = Color(0.9, 0.65, 0.25)
	carry_fill.position = Vector2(8, 8)
	carry_fill.size = Vector2(0, 38)
	carry_fill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	carry_box.add_child(carry_fill)
	carry_lbl = _label("", 30)
	carry_lbl.position = Vector2(20, 2)
	carry_lbl.size = Vector2(340, 50)
	carry_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	carry_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	carry_box.add_child(carry_lbl)
	# görev
	var qp: PanelContainer = PanelContainer.new()
	qp.mouse_filter = Control.MOUSE_FILTER_IGNORE
	qp.add_theme_stylebox_override("panel", _style(Color(0.95, 0.75, 0.2, 0.92), 24))
	qp.set_anchors_preset(Control.PRESET_TOP_WIDE)
	qp.offset_left = 120
	qp.offset_right = -120
	qp.offset_top = 222
	qp.offset_bottom = 290
	root.add_child(qp)
	quest_lbl = _label("", 32, Color(0.2, 0.12, 0.0))
	quest_lbl.add_theme_constant_override("outline_size", 0)
	quest_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	quest_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	qp.add_child(quest_lbl)

# ---------------- alt menü ----------------
func _build_bottom(root: Control) -> void:
	var bar: HBoxContainer = HBoxContainer.new()
	bar.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	bar.offset_left = 24
	bar.offset_right = -24
	bar.offset_top = -150
	bar.offset_bottom = -32
	bar.add_theme_constant_override("separation", 16)
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(bar)
	var b1: Button = _button(Loc.t("menu.world"), Color(0.2, 0.6, 0.35))
	b1.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b1.pressed.connect(close_panel)
	bar.add_child(b1)
	var b2: Button = _button(Loc.t("menu.business"), Color(0.25, 0.45, 0.85))
	b2.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b2.pressed.connect(open_business)
	bar.add_child(b2)
	var b3: Button = _button(Loc.t("menu.settings"), Color(0.5, 0.4, 0.7))
	b3.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b3.pressed.connect(open_settings)
	bar.add_child(b3)

func _relabel() -> void:
	_refresh_league()
	_refresh_carry()

# ---------------- güncellemeler ----------------
func _on_money(v: int) -> void:
	money_lbl.text = "%s ₺" % Game.fmt(v)
	var tw: Tween = create_tween()
	money_box.pivot_offset = money_box.size * 0.5
	money_box.scale = Vector2(1.08, 1.08)
	tw.tween_property(money_box, "scale", Vector2.ONE, 0.18)
	_refresh_league()
	if active_panel == "upgrades":
		_refresh_upgrades()

func _refresh_carry() -> void:
	var cap: int = Game.capacity()
	carry_lbl.text = "%s %d / %d" % [Loc.t("hud.wood"), Game.carry_wood, cap]
	carry_fill.size.x = 364.0 * float(Game.carry_wood) / float(maxi(1, cap))
	carry_fill.color = Color(0.9, 0.3, 0.25) if Game.carry_wood >= cap else Color(0.9, 0.65, 0.25)

func _refresh_league() -> void:
	var lg: Dictionary = Game.league()
	league_lbl.text = str(lg["cur"]["name"])
	league_lbl.add_theme_color_override("font_color", Color(str(lg["cur"]["color"])).lightened(0.35))
	var s: String = "%s: %s ₺" % [Loc.t("hud.networth"), Game.fmt(int(lg["net_worth"]))]
	if not (lg["next"] as Dictionary).is_empty():
		s += "  ·  %s: %s ₺" % [Loc.t("hud.next"), Game.fmt(maxi(0, int(lg["next"]["min"]) - int(lg["net_worth"])))]
	worth_lbl.text = s
	league_fill.size = Vector2(league_bar.size.x * float(lg["progress"]), 10.0)

func set_quest(text: String) -> void:
	quest_lbl.text = text

func toast(text: String, color: Color = Color.WHITE) -> void:
	toast_lbl.text = text
	toast_lbl.add_theme_color_override("font_color", color)
	toast_lbl.modulate.a = 1.0
	var tw: Tween = create_tween()
	tw.tween_interval(1.4)
	tw.tween_property(toast_lbl, "modulate:a", 0.0, 0.5)

# ---------------- paneller ----------------
func close_panel() -> void:
	for c in panel_host.get_children():
		c.queue_free()
	active_panel = ""

func _open_modal(title: String, panel_id: String) -> VBoxContainer:
	close_panel()
	active_panel = panel_id
	var dim: ColorRect = ColorRect.new()
	dim.color = Color(0, 0, 0, 0.45)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dim.mouse_filter = Control.MOUSE_FILTER_IGNORE if panel_id == "upgrades" else Control.MOUSE_FILTER_STOP
	panel_host.add_child(dim)
	var p: PanelContainer = PanelContainer.new()
	p.add_theme_stylebox_override("panel", _style(Color(0.13, 0.16, 0.22, 0.97), 36, Color(1, 1, 1, 0.25), 3))
	p.set_anchors_preset(Control.PRESET_CENTER)
	p.anchor_left = 0.0
	p.anchor_right = 1.0
	p.anchor_top = 0.5
	p.anchor_bottom = 0.5
	p.offset_left = 40
	p.offset_right = -40
	p.offset_top = -560
	p.offset_bottom = 560
	p.grow_vertical = Control.GROW_DIRECTION_BOTH
	dim.add_child(p)
	var v: VBoxContainer = VBoxContainer.new()
	v.add_theme_constant_override("separation", 14)
	p.add_child(v)
	var head: HBoxContainer = HBoxContainer.new()
	v.add_child(head)
	var t: Label = _label(title, 46, Color(1, 0.9, 0.5))
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(t)
	var x: Button = _button("X", Color(0.8, 0.3, 0.3))
	x.custom_minimum_size = Vector2(84, 84)
	x.pressed.connect(close_panel)
	head.add_child(x)
	return v

func open_upgrades() -> void:
	if active_panel == "upgrades":
		return
	var v: VBoxContainer = _open_modal(Loc.t("upg.title"), "upgrades")
	upgrade_list = VBoxContainer.new()
	upgrade_list.add_theme_constant_override("separation", 14)
	v.add_child(upgrade_list)
	_refresh_upgrades()

func _refresh_upgrades() -> void:
	if active_panel != "upgrades" or upgrade_list == null or not is_instance_valid(upgrade_list):
		return
	for c in upgrade_list.get_children():
		c.queue_free()
	for id in ["speed", "capacity", "chop", "magnet"]:
		var row: PanelContainer = PanelContainer.new()
		row.add_theme_stylebox_override("panel", _style(Color(0.2, 0.24, 0.32), 24))
		upgrade_list.add_child(row)
		var hb: HBoxContainer = HBoxContainer.new()
		hb.add_theme_constant_override("separation", 14)
		row.add_child(hb)
		var info: VBoxContainer = VBoxContainer.new()
		info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		hb.add_child(info)
		var lvl: int = int(Game.upgrades[id])
		info.add_child(_label("%s  (%d/%d)" % [Loc.t("upg." + id), lvl, Game.upgrade_max(id)], 36))
		info.add_child(_label(_upgrade_effect(id), 27, Color(0.75, 0.85, 1.0)))
		var cost: int = Game.upgrade_cost(id)
		var b: Button
		if cost < 0:
			b = _button(Loc.t("upg.max"), Color(0.3, 0.5, 0.3))
			b.disabled = true
		else:
			b = _button("%s ₺" % Game.fmt(cost), Color(0.2, 0.65, 0.3))
			b.disabled = Game.money < cost
			b.pressed.connect(_buy.bind(id))
		b.custom_minimum_size = Vector2(250, 84)
		hb.add_child(b)

func _upgrade_effect(id: String) -> String:
	match id:
		"speed": return "%s: %.1f" % [Loc.t("upg.speed.fx"), Game.player_speed()]
		"capacity": return "%s: %d" % [Loc.t("upg.capacity.fx"), Game.capacity()]
		"chop": return "%s: %.2f s" % [Loc.t("upg.chop.fx"), Game.chop_interval()]
		"magnet": return "%s: %.1f m" % [Loc.t("upg.magnet.fx"), Game.collect_radius()]
	return ""

func _buy(id: String) -> void:
	if Game.buy_upgrade(id):
		Sfx.play("upgrade")
		_refresh_upgrades()

func open_business() -> void:
	var v: VBoxContainer = _open_modal(Loc.t("biz.title"), "business")
	var lg: Dictionary = Game.league()
	var rows: Array = [
		[Loc.t("hud.networth"), "%s ₺" % Game.fmt(int(lg["net_worth"]))],
		[Loc.t("biz.league"), str(lg["cur"]["name"])],
		[Loc.t("biz.money"), "%s ₺" % Game.fmt(Game.money)],
		[Loc.t("biz.chopped"), Game.fmt(int(Game.stats["logs_chopped"]))],
		[Loc.t("biz.sold"), Game.fmt(int(Game.stats["logs_sold"]))],
		[Loc.t("biz.earned"), "%s ₺" % Game.fmt(int(Game.stats["money_earned"]))],
		[Loc.t("biz.workers"), str(Game.zones_done_count("worker"))],
		[Loc.t("biz.stalls"), str(1 + Game.zones_done_count("stall"))],
		[Loc.t("biz.time"), "%d %s" % [int(float(Game.stats["play_seconds"]) / 60.0), Loc.t("biz.min")]],
		[Loc.t("biz.server"), Loc.t("biz.online") if Net.online else Loc.t("biz.offline")]
	]
	for r in rows:
		var hb: HBoxContainer = HBoxContainer.new()
		var a: Label = _label(str(r[0]), 32, Color(0.8, 0.85, 0.95))
		a.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		hb.add_child(a)
		var b: Label = _label(str(r[1]), 34, Color(1, 0.95, 0.7))
		hb.add_child(b)
		v.add_child(hb)
	v.add_child(_label(Loc.t("biz.zones"), 36, Color(1, 0.9, 0.5)))
	for z in Config.B.get("zones", []):
		var id: String = str(z["id"])
		var st: Dictionary = Game.zone_state(id)
		var txt: String = Loc.t("biz.done") if bool(st["done"]) else "%s / %s ₺" % [Game.fmt(int(st["paid"])), Game.fmt(int(z["cost"]))]
		var hb2: HBoxContainer = HBoxContainer.new()
		var n: Label = _label(Loc.t("zone." + id), 28, Color(0.85, 0.9, 1.0))
		n.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		hb2.add_child(n)
		hb2.add_child(_label(txt, 28, Color(0.7, 1.0, 0.7) if bool(st["done"]) else Color(1, 0.85, 0.5)))
		v.add_child(hb2)
	v.add_child(_label(Loc.t("biz.note"), 24, Color(0.65, 0.7, 0.8)))

func open_settings() -> void:
	var v: VBoxContainer = _open_modal(Loc.t("set.title"), "settings")
	v.add_child(_label(Loc.t("set.quality"), 34, Color(1, 0.9, 0.5)))
	v.add_child(_segment("quality", [["auto", Loc.t("set.auto")], ["low", Loc.t("set.low")], ["medium", Loc.t("set.medium")], ["high", Loc.t("set.high")], ["ultra", Loc.t("set.ultra")]]))
	v.add_child(_label(Loc.t("set.fps"), 34, Color(1, 0.9, 0.5)))
	v.add_child(_segment("fps", [[30, "30 FPS"], [60, "60 FPS"]]))
	v.add_child(_label(Loc.t("set.sound"), 34, Color(1, 0.9, 0.5)))
	v.add_child(_segment("sound", [[true, Loc.t("set.on")], [false, Loc.t("set.off")]]))
	v.add_child(_label(Loc.t("set.lang"), 34, Color(1, 0.9, 0.5)))
	var langs: Array = []
	for code in Loc.available():
		langs.append([code, str(code).to_upper()])
	v.add_child(_segment("lang", langs))
	v.add_child(_label("%s: %s" % [Loc.t("set.device"), Game.device_id.substr(0, 8)], 24, Color(0.65, 0.7, 0.8)))
	if Game.suspect:
		v.add_child(_label(Loc.t("set.suspect"), 24, Color(1, 0.6, 0.5)))

func _segment(key: String, options: Array) -> HBoxContainer:
	var hb: HBoxContainer = HBoxContainer.new()
	hb.add_theme_constant_override("separation", 10)
	for o in options:
		var sel: bool = (Game.settings.get(key) == o[0])
		var b: Button = _button(str(o[1]), Color(0.2, 0.65, 0.3) if sel else Color(0.3, 0.34, 0.42))
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.add_theme_font_size_override("font_size", 28)
		b.pressed.connect(_set_option.bind(key, o[0]))
		hb.add_child(b)
	return hb

func _set_option(key: String, value: Variant) -> void:
	Game.set_setting(key, value)
	if key == "quality" or key == "fps":
		quality_changed.emit()
	open_settings()
