class_name HelloSheet
extends Sheet
## Say hello to someone new (action hello): a hello on its own, or with some of your coins (5, 10, 25 or 50, never
## more than you have or than the office allows). Once a person: the office refuses a second hello.

const NEW_DAYS := 7
const AMOUNTS := [5, 10, 25, 50]

var person := ""
var _sending := false


func _init() -> void:
	place = Place.CENTER
	phone_style = PhoneStyle.BOTTOM
	width = 460.0
	watch = PackedStringArray(["scores"])


func setup(arg: String) -> void:
	person = arg


## Someone is new until their new_until, or for a week after they joined.
static func is_new(p: Dictionary) -> bool:
	var now := Feed.now()
	var until := Feed.parse_time(String(p.get("new_until", "")))
	if until > 0.0:
		return now < until
	var joined := Feed.parse_time(String(p.get("joined_at", "")))
	return joined > 0.0 and now - joined < NEW_DAYS * 86400.0


## The viewer's history already has a hello to this person (the server writes "Said hello to <first name>", the
## name isolated as in every sentence, WorldWords.name_in; a line from before that, without).
static func greeted_in_history(me: String, p: Dictionary) -> bool:
	var said := ["Said hello to " + Ui.first_name(p), "Said hello to " + WorldWords.name_in(Ui.first_name(p))]
	for h: Dictionary in Feed.score(me).get("history", []):
		if String(h.get("rule", "")) == "hello_given" and String(h.get("text", "")) in said:
			return true
	return false


func build() -> void:
	var p := Feed.person(person)
	var name := Ui.first_name(p)
	set_titles(WorldWords.sentence(Hebrew.say("👋  Welcome %s") % WorldWords.name_in(name)), "")
	var joined := Feed.parse_time(String(p.get("joined_at", "")))
	var when := (Hebrew.say("%s joined %s.") % [WorldWords.name_in(name), Ui.ago_text(Feed.now() - joined)]) if joined > 0.0 else Hebrew.say("%s is new here.") % WorldWords.name_in(name)
	body.add_child(Ui.label(WorldWords.sentence(when + Hebrew.say(" Say hello, and give some of your coins if you like.")), "", true))
	var mine := int(Feed.score(OfficeActions.me()).get("coins", 0))
	var hug := Ui.button("🤗  Just a hello", "Pink", func() -> void: _send(0))
	hug.custom_minimum_size.y = 46
	body.add_child(hug)
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 8)
	grid.add_theme_constant_override("v_separation", 8)
	for a: int in amounts():
		var b := Ui.button("🤗 + %d %s" % [a, Ui.coin_symbol()], "", func() -> void: _send(a))
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.custom_minimum_size.y = 42
		b.disabled = a > mine
		if a > mine:
			b.tooltip_text = Hebrew.say("You have %s.") % Ui.coins(mine)
		grid.add_child(b)
	body.add_child(grid)
	body.add_child(Ui.label(Hebrew.say("You have %s.") % Ui.coins(mine), "Muted"))


## The coin buttons: 5, 10, 25 and 50, up to the most one hello may give here (office.rules.gifts.hello_max).
static func amounts() -> Array:
	var top := max_coins()
	var out := AMOUNTS.filter(func(a: int) -> bool: return a <= top)
	if out.is_empty() or (top < 50 and int(out.back()) < top):
		out.append(top)
	return out.filter(func(a: int) -> bool: return a > 0)


static func max_coins() -> int:
	var r: Variant = Feed.office().get("rules")
	var g: Variant = (r as Dictionary).get("gifts") if typeof(r) == TYPE_DICTIONARY else null
	return int((g as Dictionary).get("hello_max", 50)) if typeof(g) == TYPE_DICTIONARY else 50


func _send(coins: int) -> void:
	if _sending:
		return
	_sending = true
	var res: Dictionary = await OfficeActions.send("hello", {"person": person, "coins": coins})
	_sending = false
	if not is_inside_tree():
		return
	var name := Words.name_of(person)
	if res.get("ok", false) or String(res.get("message", "")).begins_with("You already said hello"):
		var greeted: Array = AppSettings.get_value("hud", "greeted", [])
		if person not in greeted:
			greeted.append(person)
			AppSettings.set_value("hud", "greeted", greeted)
		FirstSteps.did("hello")
	hud.answer(res, WorldWords.sentence((Hebrew.say("You said hello to %s") % WorldWords.name_in(name)) + (Hebrew.say(" with %s.") % Ui.coins(coins) if coins > 0 else ".")))
	if res.get("ok", false):
		close()
	hud.refresh()
