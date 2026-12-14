class_name OpeningCard
extends PanelContainer
## What an app says while a world comes in (Office.opening): "Getting the club ready. The first time can take a minute."
## on a small card in the middle of what the HUD leaves free, over a bar that moves. A phone's first start of a world
## can take that long, and there is only a sky until then. (In a browser the page's own loading screen says it:
## WebPage.opening.)
##   The first time the card comes at once (after SOON_S, when the HUD's parts have their places) and says both
##   sentences. A world that was here before: the first one only, and at once too where its last start took longer than
##   LATER_S; where it took less, the world has that long to come in without a word. So the card is there before the
##   first picture of the ground, which can take seconds in one piece, with nothing new drawn meanwhile: the ground even
##   waits for it (Office.opening_said). Once there is a ground to look at, it comes no more.
##   The bar shows how much of the opening is done (Office.opening_done), and never less than before. One step can take
##   half a minute: meanwhile the bar goes on towards the next one, slower and slower, and a light runs along it. Both go
##   by the clock and not by the frames, which are few while a world's models load.
##   The card goes when the opening ends, or once no step came for STUCK_S; and with its HUD, when the person leaves. It
##   lies under everything else of the HUD, and touches go through it.

## AppSettings, hud: the worlds that came in on this device ({a world (_world): {"long": whether its last start took
## longer than LATER_S, "build": what its programs were built by (_build)}}; before that: {a world: true})
const KEPT := "opened"
const SOON_S := 0.1
const LATER_S := 1.5
const COMES_S := 0.2
const GOES_S := 0.4
const STUCK_S := 240.0    ## nothing moved for this long: the card says no more that it will
const PACE_S := {true: 20.0, false: 2.5}   ## how slowly the bar goes on by itself, the first time or not (_go_on)
const PLACE_S := 0.25     ## how often it looks whether its place is still free
const WIDE := 288.0       ## the card, on a phone (points), or
const WIDE_DESK := 360.0  ## on a computer

var hud: Hud
var first := false          ## this world was not here before, or with another build of the app: both sentences
var long := false           ## its last start took longer than LATER_S
var _built := ""            ## which build of the app that was (_build)
var share := 0.0            ## how much of the bar is full
var _t := 0.0               ## the card's own clock (s): the time that passed while the app ran
var _ms := -1               ## the last tick's time
var _came := -1.0           ## when it showed (_t), -1: not yet
var _goes := -1.0           ## when it began to go, -1: not yet
var _step := -1.0           ## the opening's last step (Office.opening_done), and
var _step_at := 0.0         ## when that was
var _placed := 0.0
var _rest: Label            ## the second sentence
var _labels: Array[Label] = []
var _bar: _Bar


## Over `on` while its world comes in: `words` are the two sentences. Nothing for a world that is there already.
static func over(on: Hud, words: String) -> OpeningCard:
	if not on.opening():
		return null
	_note(_world(), on.office)
	var card := OpeningCard.new(on, words)
	on.office.opening_said = card.said
	on.root.add_child(card)
	on.root.move_child(card, 0)
	return card


func _init(on: Hud = null, words := "") -> void:
	hud = on
	name = "OpeningCard"
	var last := _last(_world())
	first = last.is_empty()
	long = last.get("long", true) == true
	_built = str(last.get("build", ""))
	visible = false
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_theme_stylebox_override("panel", Ui.box(Color(Ui.GLASS, 0.92), 18, Color(Ui.MINT, 0.3), 1, Vector4(20, 16, 20, 20), 18))
	var v := Ui.vbox(4)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(v)
	var end := words.rfind(". ") + 1   # the last one: an office's own place may have a full stop in its name
	var says := [words.left(end), words.substr(end).strip_edges()] if end > 0 else [words, ""]
	for s: String in says:
		var l := Ui.label(s, "", true)
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		_labels.append(l)
		v.add_child(l)
	_labels[0].add_theme_font_override("font", Ui.font(800, true))
	_labels[0].add_theme_color_override("font_color", Color.WHITE)
	_labels[1].add_theme_color_override("font_color", Ui.BODY)
	_rest = _labels[1]
	var gap := Control.new()
	gap.custom_minimum_size.y = 6.0
	gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(gap)
	_bar = _Bar.new()
	v.add_child(_bar)


func _process(_delta: float) -> void:
	tick(Time.get_ticks_msec())


## The card at this time (Time.get_ticks_msec). A frame that took long moves it as far as the time that passed; a longer
## stop (the app was away) is no time.
func tick(ms: int) -> void:
	var passed := clampf((ms - _ms) / 1000.0, 0.0, 2.0) if _ms >= 0 else 0.0
	_ms = ms
	_t += passed
	var world := hud.office
	if world.opening_done > _step:
		_step = world.opening_done
		_step_at = _t
	if _goes < 0.0 and (not hud.opening() or _t - _step_at > STUCK_S):
		_goes = _t
	if _goes >= 0.0 and (_came < 0.0 or _t - _goes >= GOES_S):
		queue_free()
		visible = false
		return
	first = first or world._warm_up or _builds(world)   # known once the layout is read
	if _came < 0.0:
		if _t < (SOON_S if first or long else LATER_S) or world.opening_done >= Office.GROUND_IN:
			return
		_came = _t
		visible = true
	_rest.visible = first and not _rest.text.is_empty()
	_go_on(world, passed)
	if _t - _placed >= PLACE_S or _t - _came < PLACE_S:   # at first in each frame: its text takes its width in one or two
		_placed = _t
		_place()
	var seen := clampf((_t - _came) / COMES_S, 0.0, 1.0)
	if _goes >= 0.0:
		seen *= 1.0 - (_t - _goes) / GOES_S
	modulate.a = smoothstep(0.0, 1.0, seen)


## Whether it can be read, or need not be (it gives the world its time first): the ground waits for that.
func said() -> bool:
	return modulate.a >= 1.0 if _came >= 0.0 else not (first or long)


## The bar goes to what is done, and from there on towards the next step, which it does not reach before that is done.
func _go_on(world: Office, passed: float) -> void:
	var room := world.opening_next - world.opening_done if _goes < 0.0 else 0.0
	var pace: float = PACE_S[first] * 2.0 * room   # at the beginning of each step it goes as fast
	var on := room * 0.9 * (1.0 - exp(-(_t - _step_at) / pace)) if room > 0.0 else 0.0
	share = maxf(share, lerpf(share, world.opening_done + on, 1.0 - exp(-passed / 0.2)))
	_bar.share = share
	_bar.light = fposmod(_t / 1.8, 1.0)
	_bar.queue_redraw()


## In the middle of what the HUD leaves free (spot).
func _place() -> void:
	var phone := Layout.phone
	_labels[0].add_theme_font_size_override("font_size", 17 if phone else 18)
	_labels[1].add_theme_font_size_override("font_size", 14)
	var area := HudRoom.free_area(hud)
	custom_minimum_size.x = minf(WIDE if phone else WIDE_DESK, area.size.x)
	reset_size()
	var parts: Array[Rect2] = []
	parts.assign(HudRoom.parts(hud))
	position = spot(size, area, parts).round()


## Where a card of this size stands in `area`: in its middle across, as near its middle down as `taken` lets it (as the
## start, Hud.start_spot); where there is no such place (a phone held sideways, whose cards reach far in from the left),
## half way down beside them, as near the middle as it can be; and with no room there either in the middle.
static func spot(size: Vector2, area: Rect2, taken: Array[Rect2]) -> Vector2:
	var at: Variant = Hud.start_spot(size, area, taken)
	if at != null:
		return at
	var mid := area.get_center() - size / 2.0
	var left := area.position.x
	var right := area.end.x
	for r: Rect2 in taken:
		if r.position.y < mid.y + size.y and r.end.y > mid.y:
			if r.get_center().x < area.get_center().x:
				left = maxf(left, r.end.x + 8.0)
			else:
				right = minf(right, r.position.x - 8.0)
	return Vector2(clampf(mid.x, left, right - size.x), mid.y) if right - left >= size.x else mid


# --- the worlds that were here ----------------------------------------------------------------------------------------

static func _world() -> String:
	return "%s %s" % [WorldTheme.kind_of(Feed.office()), WorldTheme.layout_ref(Feed.office())]


## What this device knows of the world's last start ({}: it was not here).
static func _last(world: String) -> Dictionary:
	var kept: Variant = AppSettings.get_value("hud", KEPT, {})
	var last: Variant = (kept as Dictionary).get(world) if kept is Dictionary else null
	return last if last is Dictionary else ({"long": true} if last is bool else {})


## Once all of this world is in, the device keeps how its start was: the next one comes sooner.
static func _note(world: String, office: Office) -> void:
	var from := Time.get_ticks_msec()
	await office.opened
	var took := Time.get_ticks_msec() - from
	if not office.people_in():
		await office.people_ready
	var now := {"long": took > LATER_S * 1000.0, "build": _build(office)}
	if _last(world) == now:
		return
	var kept: Variant = AppSettings.get_value("hud", KEPT, {})
	var all: Dictionary = (kept as Dictionary).duplicate() if kept is Dictionary else {}
	all[world] = now
	AppSettings.set_value("hud", KEPT, all)


## Where the renderer builds its programs as it first draws with them (OpenGL), a start with another build of the app or
## of a pack is as long as the first one, and only this device's note can tell (elsewhere Office._warm_up does).
func _builds(world: Office) -> bool:
	return PipelineWarmer.off() and not world._warm_key.is_empty() and _build(world) != _built


static func _build(world: Office) -> String:
	return world._warm_key.md5_text()


# --- the bar ----------------------------------------------------------------------------------------------------------

## A full part and a light that runs over the whole bar, from the left to the right.
class _Bar:
	extends Control

	const HIGH := 6.0
	const LIGHT := 0.3   ## how wide the light is, of the bar

	var share := 0.0
	var light := 0.0     ## where the light is on its way (0 to 1)
	var _track := Ui.box(Color(1, 1, 1, 0.14), 3)
	var _full := Ui.box(Ui.MINT, 3)

	func _init() -> void:
		name = "Bar"
		custom_minimum_size.y = HIGH
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		var full := maxf(HIGH, size.x * share)
		draw_style_box(_track, Rect2(Vector2.ZERO, Vector2(size.x, HIGH)))
		draw_style_box(_full, Rect2(Vector2.ZERO, Vector2(full, HIGH)))
		var mid := lerpf(-LIGHT, 1.0 + LIGHT, light) * size.x
		_shine(mid, 2.0, full - 2.0, Color(1, 1, 1, 0.7))
		_shine(mid, full, size.x - 2.0, Color(Ui.MINT, 0.3))

	## The light around `mid`, where it is between `from` and `to`: brightest in its middle.
	func _shine(mid: float, from: float, to: float, colour: Color) -> void:
		var half := LIGHT * size.x * 0.5
		for side: float in [-1.0, 1.0]:
			var a := clampf(minf(mid, mid + side * half), from, to)
			var b := clampf(maxf(mid, mid + side * half), from, to)
			if b - a < 0.5:
				continue
			var at := func(x: float) -> Color: return Color(colour, colour.a * (1.0 - absf(x - mid) / half))
			var ca: Color = at.call(a)
			var cb: Color = at.call(b)
			draw_polygon(PackedVector2Array([Vector2(a, 0), Vector2(b, 0), Vector2(b, HIGH), Vector2(a, HIGH)]),
				PackedColorArray([ca, cb, cb, ca]))
