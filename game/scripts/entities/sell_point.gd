extends Node3D
## Satış noktası (tezgâh): oyuncu/işçiler odun bırakır, müşteriler satın alır, para destesi oluşur.

const Fx = preload("res://scripts/core/fx.gd")
const CashPile = preload("res://scripts/entities/cash_pile.gd")
const Customer = preload("res://scripts/entities/customer.gd")
const Stack = preload("res://scripts/entities/carry_stack.gd")

var sp_id: String = "stall1"
var stock: int = 0
var tent: Node3D
var stock_view
var cash_pile
var drop_marker: MeshInstance3D
var customer_timer: float = 3.0
var drop_timer: float = 0.0
var world_root: Node3D
var in_flight: int = 0

const DROP_LOCAL: Vector3 = Vector3(-1.8, 0, 3.0)
const CASH_LOCAL: Vector3 = Vector3(-4.8, 0, 3.0)
const STOCK_LOCAL: Vector3 = Vector3(-2.9, 0, -0.3)
const COUNTER_LOCAL: Vector3 = Vector3(0.9, 0, 2.7)

func setup(id: String, root: Node3D) -> void:
	sp_id = id
	world_root = root
	add_to_group("sellpoints")
	tent = Models.make("tent", 0.0, 3.4)
	add_child(tent)
	var crate: Node3D = Models.make("crate", 0.0, 0.9)
	crate.position = Vector3(1.9, 0, 1.6)
	add_child(crate)
	var barrel: Node3D = Models.make("barrel", 0.0, 0.8)
	barrel.position = Vector3(2.2, 0, 0.2)
	add_child(barrel)
	stock_view = Stack.new()
	stock_view.position = STOCK_LOCAL
	add_child(stock_view)
	drop_marker = MeshInstance3D.new()
	var cm: CylinderMesh = CylinderMesh.new()
	cm.top_radius = 1.4
	cm.bottom_radius = 1.4
	cm.height = 0.04
	cm.radial_segments = 32
	drop_marker.mesh = cm
	drop_marker.material_override = Fx.flat_mat(Color(0.95, 0.75, 0.2, 0.45))
	drop_marker.position = DROP_LOCAL
	add_child(drop_marker)
	var lbl: Label3D = Label3D.new()
	lbl.text = Loc.t("sell.drop")
	lbl.font = Fx.FONT
	lbl.font_size = 48
	lbl.pixel_size = 0.008
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.no_depth_test = true
	lbl.outline_size = 10
	lbl.position = DROP_LOCAL + Vector3(0, 1.6, 0)
	add_child(lbl)
	cash_pile = CashPile.new()
	cash_pile.position = CASH_LOCAL
	add_child(cash_pile)
	var saved: Dictionary = Game.piles.get(sp_id, {"cash": 0, "stock": 0})
	stock = int(saved["stock"])
	cash_pile.setup(int(saved["cash"]))
	cash_pile.amount_changed.connect(_persist)
	var cl: Label3D = Label3D.new()
	cl.text = Loc.t("sell.cash")
	cl.font = Fx.FONT
	cl.font_size = 48
	cl.pixel_size = 0.008
	cl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	cl.no_depth_test = true
	cl.outline_size = 10
	cl.modulate = Color(0.6, 1.0, 0.6)
	cl.position = CASH_LOCAL + Vector3(0, 1.7, 0)
	add_child(cl)
	stock_view.sync_to(stock)

func _persist(_a: int = 0) -> void:
	Game.piles[sp_id] = {"cash": cash_pile.amount, "stock": stock}
	Game.dirty = true

func drop_world() -> Vector3:
	return to_global(DROP_LOCAL)

func stock_world() -> Vector3:
	return stock_view.to_global(stock_view.slot_local(mini(stock, 29))) + Vector3(0, 0.2, 0)

func accepts() -> bool:
	return stock + in_flight < int(Config.sub("customer", "stock_limit", 60))

## Bir odun tezgaha ulaştığında çağrılır.
func add_stock_one() -> void:
	in_flight = maxi(0, in_flight - 1)
	stock += 1
	stock_view.sync_to(stock)
	_persist()

func reserve_incoming() -> void:
	in_flight += 1

func exit_path() -> Array:
	return [to_global(Vector3(12, 0, 5.5))]

func complete_sale(c, count: int) -> void:
	var price: int = int(Config.num("log_price", 12))
	var total: int = price * count
	cash_pile.add_cash(total)
	Game.stats["logs_sold"] = int(Game.stats["logs_sold"]) + count
	Game.stats_changed.emit()
	Sfx.play("cash", randf_range(0.95, 1.1))
	Fx.float_text(world_root, cash_pile.global_position + Vector3(0, 1.8, 0), "+%d ₺" % total, Color(0.7, 1.0, 0.6), 0.5)
	Fx.burst(world_root, cash_pile.global_position + Vector3(0, 0.6, 0), Color(1.0, 0.85, 0.2), 8, 2.5, 0.07, 0.5)
	_persist()

func _process(delta: float) -> void:
	customer_timer -= delta
	if customer_timer <= 0.0:
		customer_timer = Config.sub("customer", "interval", 2.4) * randf_range(0.8, 1.25)
		if stock > 0:
			_spawn_customer()
	var player: Node = get_tree().get_first_node_in_group("player")
	if player != null:
		cash_pile.tick(delta, player)
		_player_drop(delta, player)

func _spawn_customer() -> void:
	var n: int = mini(stock, randi_range(1, int(Config.sub("customer", "max_buy", 3))))
	if n <= 0:
		return
	stock -= n
	stock_view.sync_to(stock)
	_persist()
	var models: Array = ["mini_female_a", "mini_male_d", "mini_female_c", "mini_male_e", "mini_female_e", "mini_male_f", "mini_female_d"]
	var c = Customer.new()
	world_root.add_child(c)
	c.global_position = to_global(Vector3(12, 0, 3.6))
	c.setup(models[randi() % models.size()], self, [to_global(COUNTER_LOCAL)], n)

func _player_drop(delta: float, player: Node) -> void:
	if Game.carry_wood <= 0 or not accepts():
		return
	var d: float = Vector2(player.global_position.x - drop_world().x, player.global_position.z - drop_world().z).length()
	if d > 1.9:
		return
	drop_timer -= delta
	if drop_timer > 0.0:
		return
	drop_timer = 0.11
	reserve_incoming()
	if not player.give_log(stock_world(), add_stock_one):
		in_flight = maxi(0, in_flight - 1)
