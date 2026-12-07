extends Control
## Dinamik sanal joystick: ekrana dokunulan yerde belirir, tek parmakla kullanılır.

var value: Vector2 = Vector2.ZERO
var active: bool = false
var base_pos: Vector2 = Vector2.ZERO
var knob_pos: Vector2 = Vector2.ZERO
const RADIUS: float = 120.0
const DEADZONE: float = 0.12

func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP

func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and (e as InputEventMouseButton).button_index == MOUSE_BUTTON_LEFT:
		var mb: InputEventMouseButton = e as InputEventMouseButton
		if mb.pressed:
			active = true
			base_pos = mb.position
			knob_pos = mb.position
			value = Vector2.ZERO
		else:
			active = false
			value = Vector2.ZERO
		queue_redraw()
	elif e is InputEventMouseMotion and active:
		var mm: InputEventMouseMotion = e as InputEventMouseMotion
		var d: Vector2 = mm.position - base_pos
		if d.length() > RADIUS:
			# taban parmağı takip eder (dinamik joystick)
			base_pos += d - d.normalized() * RADIUS
			d = d.normalized() * RADIUS
		knob_pos = base_pos + d
		var v: Vector2 = d / RADIUS
		value = Vector2.ZERO if v.length() < DEADZONE else v
		queue_redraw()

func _draw() -> void:
	if not active:
		return
	draw_circle(base_pos, RADIUS, Color(1, 1, 1, 0.14))
	draw_arc(base_pos, RADIUS, 0.0, TAU, 56, Color(1, 1, 1, 0.55), 5.0, true)
	draw_circle(knob_pos, 50.0, Color(1, 1, 1, 0.6))
