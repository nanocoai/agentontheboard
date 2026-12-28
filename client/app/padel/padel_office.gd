class_name PadelOffice
extends Control
## Padel in the office (the reference game's padel module): a tap on the court opens the challenge panel (the
## clean-desk rule); the court's sign says how to play, or what to answer first (a click on a locked sign opens the
## waits); bubbles over the challenged people's desks (a match on, challenged you, a ghost match ready, challenged
## by …); the invite card on the challenged person's own screen (Accept & play, Not now), and in a club (hears_more) on
## the challenger's once they accepted, or on either's while the other waits in the game (Play live, Not now); the
## champion's crown for a
## day, with its tag; and in TV mode the newest padel line as a lower third. A mark goes over the person, above their
## name pill, while they are in the office, else over their desk; the crown floats over the champion, above their name
## pill (and what they are saying), else over their desk (as the reference game's). Marks that would lie on each other
## make way (keep_apart). The courtside TV is PadelTv, the panel PadelSheet, the game PadelGame.
## The state is the feed's matches section (the server settles every action); the actions are challenge, accept
## and decline (the game sends match_result).

const BETS := [5, 10, 20, 40, 80]
## The reference game's rules, for an office that sends none (feed matches.rules).
const RULES := {"stake_min": 1, "stake_max": 500, "clean_desk": true, "ghost_after_minutes": 3, "away_minutes": 30,
	"champion_hours": 24, "review_owed_hours": 2, "review_reward_coins": 4, "challenge_expires_hours": 24, "friendly": false}
const LIME := Color("d8f03c")
const NAVY := Color("1b2238")
const NIGHT := Color(0.067, 0.098, 0.18, 0.9)
const GHOST := Color("c9b8ff")
const ACCEPTED := Color("7cf0a7")
const CROWN := Color("ffd54a")
const LOCK := Color("ffb057")
const DEBT := Color("9fd2ff")
const BUBBLE_Y := 2.35                 ## metres over the desk (for someone not in the office)
const CROWN_Y := 2.0                   ## the floating crown, metres over the desk
const CROWN_DESK := 1.25               ## the floating crown's size
const CROWN_PX := 22.0                 ## the crown over a person: its height on screen, between their name pill and its tag
const CROWN_H := 0.355                 ## the crown's own height (metres at scale 1; its origin is 0.065 over its rim)
const MARK_FS := 13                    ## a mark's text, and its smaller part's
const MARK_FS_SMALL := 12
const MARK_POINT := 6.0                ## a mark's point under its pill (px)
const MARK_END := 14.0                 ## how near the pill's ends its point may go
const MARK_GAP := 4.0                  ## between two marks
const MARK_STEP := 12.0                ## a step up this small keeps a mark over its place
const SIGN_GAP := 6.0                  ## between the court's sign and a part of the HUD that it keeps off (off_parts)
const HEARD_MS := 5000                 ## who waits in a match's lobby says so every 1.3 s (PadelLive.HI_EVERY_MS)

var office: Office
var hud: Hud
var _sign: Button
var _sign_key := "-"
var _crown: Node3D
var _crown_light: OmniLight3D
var _invite: PanelContainer
var _invite_for := ""
var _low: Array = []                    ## what the court's sign keeps off now (_low_parts), and the HUD's parts it
var _hud_parts: Array = []              ## reads them from: kept, so that a frame makes no new array
var _invite_c: Dictionary = {}          ## the challenge the card is about now
var _invite_says: Label
var _invite_told := ""                  ## the card a toast told of already, while a panel covered its place
var _snoozed: Dictionary = {}
var _heard: Dictionary = {}             ## a match's id -> when the other player was last heard in its game (ms)
var _asked: Dictionary = {}             ## the viewer's own challenges: id -> the state it had
var _bubbles: Array[Dictionary] = []   ## {who, pos: Vector3 (their desk's), text, small, kind}
var _champ := ""                        ## the champion, when the office shows the crown
var _tag := ""                          ## the champion's tag ("" when nobody is champion)
var _tag_pos := Vector3.ZERO
var _invite_want := false               ## an invite is due (it shows while no panel is open, outside TV mode)
var _lifts: Dictionary = {}             ## person id -> [how far their marks sit over their head now (px, eased), frame]
var _ways: Dictionary = {}              ## a mark's id -> how far it has made way for the others now (px, eased)
var _crown_over := false                ## the crown floats over the champion (they are in the office)
var _lower: Dictionary = {}             ## TV mode: the newest line
var _t := 0.0
var _slow_t := 0.0
var _font: Font
var _px := 1.0                          ## the screen's pixels a unit while it draws (RoundShapes)
var _font_small: Font


# --- the rules and the state (static: the panel, the TV and the tests use them) -----------------------------------------

static func matches() -> Dictionary:
	var m: Variant = Feed.snapshot.get("matches")
	return m if typeof(m) == TYPE_DICTIONARY else {}


## Whether the office plays padel at all (its matches feature).
static func enabled() -> bool:
	return bool((Feed.office().get("features", {}) as Dictionary).get("matches", true)) and Feed.snapshot.has("matches")


## Whether padel's marks, the court's sign and the invite card go over this world: the office (its court) and the
## padel club, not another sport's world.
static func plays_in(o: Office) -> bool:
	return o is PadelWorld or not (o is SportWorld)


static func rules() -> Dictionary:
	var r: Dictionary = RULES.duplicate()
	var sent: Variant = matches().get("rules")
	if typeof(sent) == TYPE_DICTIONARY:
		r.merge(sent, true)
	return r


## Whether two people may play here without a bet (a friendly game: a challenge whose stake is 0): nobody needs a coin
## for it, and it pays, owes and crowns nobody (a club has them: matches.rules.friendly).
static func friendly() -> bool:
	return bool(rules().friendly)


## A challenge's stake, as its mark, its row and the TV say it: "20 ¢ each", or a game without a bet.
static func stake_text(stake: int) -> String:
	return Hebrew.say("%d %s each") % [stake, Ui.coin_symbol()] if stake > 0 else Hebrew.say("a friendly game")


## Challenges still in play (open or accepted), newest first.
static func challenges() -> Array:
	return (matches().get("challenges", []) as Array).filter(func(c: Variant) -> bool:
		return typeof(c) == TYPE_DICTIONARY and String((c as Dictionary).get("state", "")) in ["open", "accepted"])


static func challenge(id: String) -> Dictionary:
	for c: Variant in matches().get("challenges", []):
		if typeof(c) == TYPE_DICTIONARY and String((c as Dictionary).get("id", "")) == id:
			return c
	return {}


## In a challenge now (open or accepted): nobody plays two at once.
static func busy(p: String) -> bool:
	for c: Dictionary in challenges():
		if String(c.get("from", "")) == p or String(c.get("to", "")) == p:
			return true
	return false


static func away(p: String) -> bool:
	return String(Feed.presence(p).get("state", "around")) in ["away", "offline"]


## Open waits on a person: while there are any, they may not challenge or be challenged (the clean-desk rule).
static func waits_on(p: String) -> int:
	return Hud.waits_on(p).size() if bool(rules().get("clean_desk", true)) else 0


## Seconds until an open challenge's ghost match opens (0: open now, as the opponent is away or the wait is over).
static func ghost_left(c: Dictionary) -> float:
	if away(String(c.get("to", ""))):
		return 0.0
	var waited := Feed.now() - Feed.parse_time(String(c.get("at", "")))
	return maxf(0.0, float(rules().ghost_after_minutes) * 60.0 - waited)


static func ghost_ok(c: Dictionary) -> bool:
	return String(c.get("state", "")) == "open" and ghost_left(c) <= 0.0


## The champion for now: {id, until} (unix seconds), or {} when the title has run out or nobody won yet.
static func champion() -> Dictionary:
	var m := matches()
	var id := String(m.get("champion", ""))
	var until := Feed.parse_time(String(m.get("champion_until", "")))
	if id.is_empty() or until <= Feed.now():
		return {}
	return {"id": id, "until": until}


static func who(p: String) -> String:
	return Words.name_of(p)


## A person's agent's name (their avatar's), else their name.
static func agent_name(p: String) -> String:
	var av: Variant = Feed.person(p).get("avatar")
	var n := String((av as Dictionary).get("name", "")) if typeof(av) == TYPE_DICTIONARY else ""
	return n if not n.is_empty() else who(p)


## The reference game's short ages: "4 min", "3h".
static func ago(seconds: float) -> String:
	var m := maxi(0, roundi(seconds / 60.0))
	return Hebrew.say("%d min") % m if m < 60 else Hebrew.say("%dh") % roundi(m / 60.0)


## How long ago, in a sentence: "just now", "4 min ago", "3h ago".
static func when(seconds: float) -> String:
	return Hebrew.say("just now") if seconds < 30.0 else Hebrew.pick("%s ago", "לפני %s") % ago(seconds)


static func plural(n: int, word: String) -> String:
	if Hebrew.enabled and word == "wait":
		return "בקשה אחת" if n == 1 else "%d בקשות" % n
	return "%d %s%s" % [n, word, "" if n == 1 else "s"]


## The court's sign. A match that waits for the viewer comes before a new challenge: one who left it by mistake has its way
## back there, on a button (the mark over the other player's head is no button).
static func sign_text(me: String) -> String:
	if me.is_empty():
		return "🎾 Padel · tap the court"
	var n := waits_on(me)
	if n > 0:
		return Hebrew.say("🔒 Answer %s to unlock padel") % plural(n, "wait")
	var c := my_match(me)
	if c.is_empty():
		return WorldWords.of("🎾 Tap the court to challenge")
	if String(c.get("state", "")) == "accepted":
		return WorldWords.sentence(Hebrew.say("🎾 Your match vs %s is on · tap to play") % WorldWords.name_in(
			who(String(c.get("to", "")) if String(c.get("from", "")) == me else String(c.get("from", "")))))
	return WorldWords.sentence(Hebrew.say("👻 Your ghost match vs %s is ready · tap to play") % WorldWords.name_in(agent_name(String(c.get("to", "")))))


## A challenge of the viewer's that they can play now: an accepted one, or theirs that nobody answered (ghost_ok). {}
## where there is none.
static func my_match(me: String) -> Dictionary:
	var ready := {}
	for c: Dictionary in challenges():
		if String(c.get("state", "")) == "accepted" and me in [String(c.get("from", "")), String(c.get("to", ""))]:
			return c
		if ready.is_empty() and String(c.get("from", "")) == me and ghost_ok(c):
			ready = c
	return ready


## The bubble over a challenged person's desk: {text, small, kind: accepted, ghost or ""}.
static func bubble(c: Dictionary, me: String) -> Dictionary:
	var a := String(c.get("from", ""))
	var b := String(c.get("to", ""))
	var stake := int(c.get("stake", 0))
	if String(c.get("state", "")) == "accepted":
		return {"text": WorldWords.sentence(Hebrew.say("🎾 vs %s · match on") % WorldWords.name_in(who(a))), "small": "", "kind": "accepted"}
	if b == me:
		return {"text": WorldWords.sentence(Hebrew.say("🎾 %s challenged you") % WorldWords.name_in(who(a))),
			"small": "%d %s" % [stake, Ui.coin_symbol()] if stake > 0 else stake_text(0), "kind": ""}
	if a == me and ghost_ok(c):
		return {"text": "👻 ghost match ready", "small": agent_name(b), "kind": "ghost"}
	return {"text": WorldWords.sentence(Hebrew.say("🎾 challenged by %s") % WorldWords.name_in(who(a))), "small": stake_text(stake), "kind": ""}


## The courtside TV's lines, newest first: the last 3 results, 3 challenges in play, 2 open review debts and the
## last paid one; at most 5. Each {icon, text, sub, colour}. A debt's coins come with the review it owes (the server
## pays them then): a club has no reviews, so its coffee debts show their time left and name no coins.
static func tv_lines() -> Array:
	var out: Array = []
	var now := Feed.now()
	var m := matches()
	var coin := Ui.coin_symbol()
	var reward := int(rules().review_reward_coins)
	var pays := not WorldWords.is_club()
	for r: Variant in (m.get("results", []) as Array).slice(0, 3):
		if typeof(r) != TYPE_DICTIONARY:
			continue
		var res := r as Dictionary
		var ghost := bool(res.get("ghost", false))
		var l := String(res.get("loser", ""))
		var stake := int(res.get("stake", res.get("pot", 0)))
		var sub := "+%d %s" % [stake * 2, coin] if stake > 0 else stake_text(0)
		if ghost:
			sub += WorldWords.of(" · ghost match vs %s's AI", [WorldWords.name_in(agent_name(l))])
		sub += " · " + when(now - Feed.parse_time(String(res.get("at", ""))))
		var score := String(res.get("score", ""))
		out.append({"icon": "👻" if ghost else "🏆", "text": WorldWords.sentence(Hebrew.say("%s beat %s%s") % [WorldWords.name_in(who(String(res.get("winner", "")))), WorldWords.name_in(who(l)),
			" " + score if not score.is_empty() else ""]), "sub": sub, "colour": CROWN})
	for c: Dictionary in challenges().slice(0, 3):
		var state := Hebrew.say("match on") if String(c.get("state", "")) == "accepted" else \
			(Hebrew.say("ghost match ready") if ghost_ok(c) else Hebrew.say("waiting ") + ago(now - Feed.parse_time(String(c.get("at", "")))))
		out.append({"icon": "🎾", "text": WorldWords.sentence("%s → %s" % [WorldWords.name_in(who(String(c.get("from", "")))), WorldWords.name_in(who(String(c.get("to", ""))))]),
			"sub": "%s · %s" % [stake_text(int(c.get("stake", 0))), state], "colour": LIME})
	var owes: Array = (m.get("owes", []) as Array).filter(func(o: Variant) -> bool: return typeof(o) == TYPE_DICTIONARY)
	var n := 0
	for o: Dictionary in owes:
		var until := Feed.parse_time(String(o.get("until", "")))
		if String(o.get("state", "")) != "open" or until <= now or n >= 2:
			continue
		n += 1
		var pr: Variant = o.get("pr")
		var title := String((pr as Dictionary).get("title", "")) if typeof(pr) == TYPE_DICTIONARY else ""
		# the pull request's title is isolated as a name is: the line keeps its own direction
		out.append({"icon": "📝", "text": WorldWords.of("%s owes %s a review", [WorldWords.name_in(who(String(o.get("person", "")))), WorldWords.name_in(who(String(o.get("to", ""))))]),
			"sub": WorldWords.sentence(Hebrew.say("%s%s left%s") % [WorldWords.name_in(title) + " · " if not title.is_empty() else "", ago(until - now),
				" · +%d %s" % [reward, coin] if pays else ""]), "colour": DEBT})
	for o: Dictionary in owes:
		if String(o.get("state", "")) == "paid":
			out.append({"icon": "✅", "text": WorldWords.of("%s reviewed %s's PR", [WorldWords.name_in(who(String(o.get("person", "")))), WorldWords.name_in(who(String(o.get("to", ""))))]),
				"sub": ("+%d %s · " % [reward, coin] if pays else "") + Hebrew.say("debt paid"), "colour": ACCEPTED})
			break
	return out.slice(0, 5)


## What the game opens with for a challenge: live (both play, the challenger's screen hosts), ai (the other's
## agent, run by the computer) or ghost (the challenger plays the opponent's ghost).
static func game_opts(c: Dictionary, me: String, how: String) -> Dictionary:
	var other := String(c.get("to", "")) if String(c.get("from", "")) == me else String(c.get("from", ""))
	var o := {"match": String(c.get("id", "")), "me": me, "vs": other, "bet": int(c.get("stake", 20)), "mode": "cpu"}
	if how == "live":
		o["live"] = true
		o["host"] = String(c.get("from", ""))
	elif how == "ghost":
		o["ghost"] = true
	return o


## Whether two people hear more of each other on their way to a live match than the card of an open challenge: the card
## for a match that is on, a message while another panel covers it and after a "Not now", and the question over a game
## against the computer (call_over). In the clubs: an office keeps the one card it always had.
static func hears_more() -> bool:
	return WorldWords.is_club()


## The challenge that the card on the viewer's screen is about, or {}: first a match that is on whose other player waits in
## the game (`waiting`: the matches' ids), then the newest of the open ones to the viewer and of their own that somebody
## accepted. None that the viewer put off (`snoozed`).
static func invite_for(me: String, snoozed: Dictionary, waiting := {}) -> Dictionary:
	var newest := {}
	for c: Dictionary in challenges():
		var id := String(c.get("id", ""))
		var mine := String(c.get("from", "")) == me
		if me.is_empty() or snoozed.has(id) or not (mine or String(c.get("to", "")) == me):
			continue
		var accepted := String(c.get("state", "")) == "accepted"
		if accepted and not hears_more():
			continue
		if accepted and waiting.has(id):
			return c
		if newest.is_empty() and accepted == mine:
			newest = c
	return newest


# --- in the office ----------------------------------------------------------------------------------------------------

func setup(o: Office, h: Hud) -> void:
	office = o
	hud = h


func _ready() -> void:
	name = "PadelOffice"
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_font = Ui.font(800, true)
	_font_small = Ui.font(600)
	_sign = Button.new()
	_sign.focus_mode = Control.FOCUS_NONE
	_sign.add_theme_font_override("font", Ui.font(750, true))
	_sign.add_theme_font_size_override("font_size", 13)
	_sign.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	_sign.pressed.connect(_on_sign)
	add_child(_sign)
	_crown = _make_crown()
	office.add_child(_crown)
	_build_invite()
	Feed.changed.connect(func(s: PackedStringArray) -> void:
		if "matches" in s or "waits" in s or "presence" in s or "people" in s or "viewer" in s or "office" in s:
			refresh())
	Link.match_message.connect(_on_match_message)
	visibility_changed.connect(refresh)   # back from the game: what came meanwhile
	refresh()


func _exit_tree() -> void:
	if is_instance_valid(_crown):
		_crown.queue_free()
	if is_instance_valid(_invite):
		_invite.queue_free()
		hud.card_up = null


## Builds what the marks say from the feed (their places follow the camera every frame).
func refresh() -> void:
	var on := enabled() and office != null and office.room("court") != {}
	var me := OfficeActions.me()
	_bubbles.clear()
	if on:
		for c: Dictionary in challenges():
			var pos: Variant = desk_point(String(c.get("to", "")))
			if pos == null:
				continue
			var b := bubble(c, me)
			b["who"] = String(c.get("to", ""))
			b["pos"] = (pos as Vector3) + Vector3(0, BUBBLE_Y, 0)
			_bubbles.append(b)
	var champ := champion() if on else {}
	var cp: Variant = desk_point(String(champ.get("id", ""))) if not champ.is_empty() else null
	visible = _start_over()
	_crown.visible = cp != null
	_champ = String(champ.get("id", "")) if cp != null else ""
	_tag = ""
	if cp != null:
		_tag_pos = (cp as Vector3) + Vector3(0, CROWN_Y + 0.62, 0)
		_tag = Hebrew.say("👑 Padel champion · %dh left") % maxi(1, roundi((float(champ.until) - Feed.now()) / 3600.0))
		_crown.set_meta("at", cp)
	var text := sign_text(me) if on else ""
	if text != _sign_key:
		_sign_key = text
		_sign.text = text
		_style_sign(waits_on(me) > 0 and not me.is_empty())
	_sign.visible = _sign_shows()
	var lines := tv_lines() if on else []
	_lower = lines[0] if not lines.is_empty() else {}
	_refresh_invite(me if on else "")
	if on:
		_say_declined(me)
	queue_redraw()


func _tv() -> bool:
	return office != null and office.camera_rig != null and office.camera_rig.tv


## The sign and the marks stand over things in the world, in the middle of the screen, so they come once it is there and its
## name in big letters has gone (Hud.starting), as the people's names do. Before, they would stand in an empty sky, and
## the sign on the card that says that the world comes in (OpeningCard), then on that name.
func _start_over() -> bool:
	return hud == null or not hud.starting()


## The court's sign shows when it has something to say, outside TV mode; it waits while the camera frames a room (the
## padel club's match view: it would stand over the framed court), and comes back with the overview.
func _sign_shows() -> bool:
	return not _sign_key.is_empty() and not _tv() and not (office != null and office.camera_rig != null
		and office.camera_rig.frames_room())


## The part of the screen marks may use: the view less a margin and the safe area (a phone's notch and home bar).
func _screen() -> Rect2:
	var r := get_viewport_rect()
	var m := 8.0
	var ins := Layout.insets
	return Rect2(r.position + Vector2(m + ins.x, m + ins.y), r.size - Vector2(2.0 * m + ins.x + ins.z, 2.0 * m + ins.y + ins.w))


## A mark's top-left corner moved so the whole mark is inside `area` (or starts at its left and top when it is
## bigger), for marks over things near the screen's edge: the court's sign, the bubbles, the champion's tag.
static func inside(at: Vector2, size: Vector2, area: Rect2) -> Vector2:
	return Vector2(clampf(at.x, area.position.x, maxf(area.position.x, area.end.x - size.x)),
		clampf(at.y, area.position.y, maxf(area.position.y, area.end.y - size.y)))


## Where a mark of this size stands when it would lie on one of `parts` (_low_parts: the HUD's at the bottom of a phone,
## a challenge's card): right over it, and over the next one that it would lie on then, so the bar, the news, the pills
## and the first steps over the bar stay readable, the card's buttons can be pressed, and so can the mark. Nowhere higher
## than `top`.
static func off_parts(at: Vector2, size: Vector2, parts: Array, top := 0.0) -> Vector2:
	var r := Rect2(at, size)
	for i in parts.size():
		var over := r.position.y
		for p: Rect2 in parts:
			if p.grow(SIGN_GAP).intersects(r):
				over = minf(over, p.position.y - SIGN_GAP - size.y)
		if over >= r.position.y:
			break
		r.position.y = maxf(top, over)
	return r.position


## What the court's sign keeps off: the card of a challenge to the viewer while it is up (its buttons answer, and the
## sign would lie on them), and on the phone layout the HUD's parts in the lower half of the screen (HudRoom.parts: the
## bar, the ticker's room, the pills and the first steps over the bar, the help line). On a computer the court stands in
## the middle, away from the HUD's parts. `reach`: how low the sign reaches, with its gap; while that is in the upper
## half no part there can be in its way, and the HUD's are not read. It runs in every frame while the sign shows, so it
## fills two kept arrays and makes no new one.
func _low_parts(reach: float) -> Array:
	_low.clear()
	if is_instance_valid(_invite) and _invite.is_visible_in_tree():
		_low.append(_invite.get_global_rect())
	if Layout.phone and hud != null and hud.is_inside_tree():
		var half := get_viewport_rect().size.y * 0.5
		if reach > half:
			HudRoom.parts_into(hud, _hud_parts)
			for p: Rect2 in _hud_parts:
				if p.position.y >= half and p.has_area():
					_low.append(p)
	return _low


## The court's sign on one line, or wrapped on two when it is wider than the screen (a narrow phone).
func _fit_sign() -> void:
	var room := floorf(_screen().size.x)
	var key := "%s|%d" % [_sign.text, int(room)]
	if _sign.get_meta("fit", "") != key:
		_sign.set_meta("fit", key)
		_sign.autowrap_mode = TextServer.AUTOWRAP_OFF
		_sign.custom_minimum_size = Vector2.ZERO
		if _sign.get_combined_minimum_size().x > room:
			_sign.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			_sign.custom_minimum_size.x = room
	_sign.size = _sign.get_combined_minimum_size()


## A person's desk in the office (its middle, on the floor), or null when they have none here.
func desk_point(p: String) -> Variant:
	if p.is_empty() or office == null:
		return null
	var seat := office.seat_of(p)
	if seat.is_empty():
		return null
	var d := office.desk_at(String((office.characters[p] as Node).get_meta("seat_id", ""))) if office.characters.has(p) else {}
	if not d.is_empty():
		return Vector3((d.position as Vector3).x, (seat.get("position", Vector3.ZERO) as Vector3).y, (d.position as Vector3).z)
	return seat.get("position", null)


## Where the court's sign stands: over the court's open side, at eye height.
func sign_point() -> Variant:
	var r := office.room("court") if office != null else {}
	var b: Array = r.get("bounds", [])
	if b.size() != 2:
		return null
	return Vector3((float(b[0][0]) + float(b[1][0])) * 0.5, float(b[0][1]) + 1.55, float(b[1][2]) + 0.2)


## True when a click on the office at this screen point is on the court (its floor, with a margin, as the web's).
func on_court(at: Vector2) -> bool:
	var r := office.room("court") if office != null else {}
	var b: Array = r.get("bounds", [])
	if b.size() != 2:
		return false
	var cam := office.camera_rig.camera
	var from := cam.project_ray_origin(at)
	var dir := cam.project_ray_normal(at)
	var y0 := float(b[0][1])
	if absf(dir.y) < 0.0001:
		return false
	var k := (y0 - from.y) / dir.y
	if k <= 0.0:
		return false
	var hit := from + dir * k
	return hit.x > float(b[0][0]) - 0.3 and hit.x < float(b[1][0]) + 0.3 and hit.z > float(b[0][2]) - 0.6 and hit.z < float(b[1][2]) + 0.3


func _on_sign() -> void:
	var me := OfficeActions.me()
	if not me.is_empty() and waits_on(me) > 0:
		hud.open_panel("waits")
	else:
		hud.open_panel("padel")


func _style_sign(locked: bool) -> void:
	var border := LOCK if locked else LIME
	var fg := Color("ffe2bd") if locked else Color.WHITE
	var normal := Ui.box(NIGHT, 12, border, 2, Vector4(11, 5, 11, 6), 14)
	var hover := Ui.box(Color(0.235, 0.141, 0.039, 0.95) if locked else Color(0.1, 0.14, 0.26, 0.95), 12, border, 2, Vector4(11, 5, 11, 6), 14)
	for st: String in ["normal", "focus"]:
		_sign.add_theme_stylebox_override(st, normal)
	for st: String in ["hover", "pressed"]:
		_sign.add_theme_stylebox_override(st, hover)
	for c: String in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		_sign.add_theme_color_override(c, fg)
	_sign.tooltip_text = "See what is waiting on you" if locked else ("Challenge someone to padel" if my_match(OfficeActions.me()).is_empty()
		else "Play your match")


func _process(delta: float) -> void:
	_t += delta
	_slow_t += delta
	if _slow_t > 15.0 or visible != _start_over():   # ages, the ghost match's clock and the champion's hours move on their own
		_slow_t = 0.0
		refresh()
	var now := Time.get_ticks_msec()
	for id: String in _heard.keys():
		if now - int(_heard[id]) > HEARD_MS:   # gone from the game without a word
			_heard.erase(id)
			refresh()
	if office == null or office.camera_rig == null:
		return
	var cam := office.camera_rig.camera
	_place_invite()   # first: the sign keeps off the card where it is in this frame (one that has just come up too)
	# the sign over the court
	if _sign.visible != _sign_shows():
		_sign.visible = _sign_shows()
	var sp: Variant = sign_point()
	if _sign.visible and sp != null:
		if cam.is_position_behind(sp):
			_sign.modulate.a = 0.0
		else:
			_sign.modulate.a = 1.0
			_fit_sign()
			var area := _screen()
			var at := inside((cam.unproject_position(sp) - _sign.size * 0.5).round(), _sign.size, area)
			_sign.position = off_parts(at, _sign.size, _low_parts(at.y + _sign.size.y + SIGN_GAP), area.position.y)
	# the crown: over the champion, above their name pill, the same size on screen at any zoom (as the pill and the
	# tag over it are); else over their desk, turning, bobbing
	_crown_over = false
	if _crown.visible:
		var ch := _char_of(_champ)
		var head := ch.global_position + Vector3(0, _height(ch) + 0.25, 0) if ch != null else Vector3.ZERO
		var ppm := 0.0   # screen pixels per metre straight up, at the head
		if ch != null and not cam.is_position_behind(head) and not cam.is_position_behind(head + Vector3.UP):
			ppm = cam.unproject_position(head).y - cam.unproject_position(head + Vector3.UP).y
		if ppm > 1.0:
			_crown_over = true
			var sc := clampf(CROWN_PX / (CROWN_H * ppm), 0.25, 2.5)
			_crown.scale = Vector3.ONE * sc
			_crown.global_position = head + Vector3(0, (_lift_of(_champ) + 4.0 + sin(_t * 2.0) * 1.5) / ppm + 0.065 * sc, 0)
			_crown.rotation = Vector3(0.12, _t * 0.5, 0.0)
			_crown_light.light_energy = 0.9
		else:
			var at: Vector3 = _crown.get_meta("at", Vector3.ZERO)
			_crown.scale = Vector3.ONE * CROWN_DESK
			_crown.position = at + Vector3(0, CROWN_Y + sin(_t * 2.0) * 0.06, 0)
			_crown.rotation = Vector3(0.0, _t * 0.8, 0.0)
			_crown_light.light_energy = 1.6
	queue_redraw()


## A person's character while it is in the office (shown), else null.
func _char_of(p: String) -> Node3D:
	if p.is_empty() or office == null:
		return null
	var c: Variant = office.characters.get(p)
	if c is Node3D and (c as Node3D).is_visible_in_tree():
		return c
	return null


## The height of a character's head (the name pills' own measure).
static func _height(c: Node3D) -> float:
	return float(c.def.get("height_m", 1.4)) if "def" in c else 1.4


## Where a mark for a person goes on screen (the tip of its point): over them, above their name pill, while they
## are in the office; else over `fallback` (their desk). null when behind the camera.
func _mark_at(cam: Camera3D, who: String, fallback: Vector3) -> Variant:
	var ch := _char_of(who)
	if ch != null:
		var head := ch.global_position + Vector3(0, _height(ch) + 0.25, 0)
		if cam.is_position_behind(head):
			return null
		var lift := _lift_of(who)
		if who == _champ and _crown_over:
			lift += CROWN_PX + 8.0   # the champion's marks go over the crown
		return cam.unproject_position(head) - Vector2(0, lift)
	if cam.is_position_behind(fallback):
		return null
	return cam.unproject_position(fallback)


## How far over a person's head their marks start (px): over their name pill, and over what they are saying now
## (eased there and back, once a frame).
func _lift_of(who: String) -> float:
	var want := 4.0 + (office.pills.pill_height(who) if office.pills != null else 0.0)
	var said := office.float_text.say_height(who) if office.float_text != null else 0.0
	if said > 0.0:
		want += said + 6.0
	var f := Engine.get_process_frames()
	var cur: Array = _lifts.get(who, [])
	if cur.is_empty():
		cur = [want, f]
		_lifts[who] = cur
	elif int(cur[1]) != f:
		cur[0] = lerpf(float(cur[0]), want, 0.25)
		cur[1] = f
	return float(cur[0])


# --- drawing the marks ------------------------------------------------------------------------------------------------

## The marks draw again in every frame, as they follow their people: their boxes, shadows and points come from
## RoundShapes and draw_primitive, which make no new GL objects in a frame (a StyleBoxFlat or a polygon does).
func _draw() -> void:
	if office == null or office.camera_rig == null:
		return
	_px = RoundShapes.pixels(self)
	for m: Dictionary in _marks():
		var id: String = m["id"]
		_ways[id] = (_ways.get(id, m["way"]) as Vector2).lerp(m["way"], 0.25)
		_draw_mark(m, _ways[id])
	if _tv() and not _lower.is_empty():
		_lower_third()


## The marks on screen now, the champion's tag first (_mark), each with its way off the others (keep_apart).
func _marks() -> Array[Dictionary]:
	var cam := office.camera_rig.camera
	var out: Array[Dictionary] = []
	var tag_at: Variant = _mark_at(cam, _champ, _tag_pos) if not _tag.is_empty() else null
	if tag_at != null:
		out.append(_mark("tag", tag_at, _tag.get_slice(" · ", 0), _tag.get_slice(" · ", 1), CROWN))
	for b: Dictionary in _bubbles:
		var at: Variant = _mark_at(cam, String(b.who), b.pos)
		if at == null:
			continue
		var kind := String(b.kind)
		var bg := ACCEPTED if kind == "accepted" else (GHOST if kind == "ghost" else LIME)
		out.append(_mark(String(b.who), at, String(b.text), String(b.small), bg))
	keep_apart(out, _screen())
	return out


## A mark: bold text, then a smaller part, on a pill (`box`) with a point at the bottom (its tip at `at`). Near the
## screen's edge the pill moves along so all of it shows; its point stays on its person.
func _mark(id: String, at: Vector2, text: String, small: String, bg: Color) -> Dictionary:
	var w1 := _font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, MARK_FS).x
	var w2 := _font_small.get_string_size(small, HORIZONTAL_ALIGNMENT_LEFT, -1, MARK_FS_SMALL).x if not small.is_empty() else 0.0
	var pill := Vector2(18.0 + w1 + (6.0 + w2 if w2 > 0.0 else 0.0), 26.0)
	var box := Rect2(at - Vector2(pill.x * 0.5, pill.y + MARK_POINT), pill)
	box.position = Vector2(inside(box.position, pill, _screen()).x, box.position.y).round()
	return {"id": id, "at": at, "box": box, "text": text, "small": small, "small_x": 15.0 + w1, "bg": bg, "way": Vector2.ZERO}


## Marks that would lie on each other make way (`way`: how far each moves from its `box`). Of two, the one whose point
## (`at`) is higher on the screen, or the later one over the same place, goes up over the other when a small step is
## enough. Else they slide apart, one to the left and one to the right, inside `area` and as far as their points allow,
## which stay on their people. With the points too close together for that, the higher one goes up all the same.
static func keep_apart(marks: Array[Dictionary], area: Rect2) -> void:
	for turn in marks.size() * 2:
		var met := false
		for i in marks.size():
			for k in i:
				var m := marks[k]
				var n := marks[i]
				if not _now(m).grow(MARK_GAP - 0.5).intersects(_now(n)):
					continue
				met = true
				var up := m if m["at"].y < n["at"].y else n
				var down := n if m["at"].y < n["at"].y else m
				var step := _now(up).end.y + MARK_POINT + MARK_GAP - _now(down).position.y
				var l := m if m["at"].x <= n["at"].x else n
				var r := n if m["at"].x <= n["at"].x else m
				var over := _now(l).end.x + MARK_GAP - _now(r).position.x
				var l_may := clampf(minf(_now(l).end.x - MARK_END - l["at"].x, _now(l).position.x - area.position.x), 0.0, over)
				var r_may := clampf(minf(r["at"].x - MARK_END - _now(r).position.x, area.end.x - _now(r).end.x), 0.0, over)
				if step > MARK_STEP and turn < marks.size() and l_may + r_may >= over:
					var l_by := clampf(over * 0.5, over - r_may, l_may)
					l["way"] -= Vector2(l_by, 0.0)
					r["way"] += Vector2(over - l_by, 0.0)
				else:
					up["way"] -= Vector2(0.0, step)
		if not met:
			return


## A mark's pill after it made way.
static func _now(m: Dictionary) -> Rect2:
	return Rect2((m["box"] as Rect2).position + (m["way"] as Vector2), (m["box"] as Rect2).size)


func _draw_mark(m: Dictionary, way: Vector2) -> void:
	var r := m["box"] as Rect2
	r.position = (r.position + way).round()
	var at := (m["at"] as Vector2) + Vector2(0.0, way.y)
	at.x = clampf(at.x, r.position.x + MARK_END, r.end.x - MARK_END)
	# a shadow 8 px soft, 4 px down, under a pill with corners of 14
	RoundShapes.shadow(self, Transform2D.IDENTITY, Rect2(r.position + Vector2(0, 4), r.size), 14.0, 8.0, Color(0, 0, 0, 0.35), _px)
	RoundShapes.box(self, Transform2D.IDENTITY, r, 14.0, m["bg"], _px)
	draw_primitive(PackedVector2Array([at + Vector2(-6, -6.5), at + Vector2(6, -6.5), at]), PackedColorArray([m["bg"]]),
		PackedVector2Array())
	var base := r.position.y + (r.size.y + _font.get_ascent(MARK_FS) - _font.get_descent(MARK_FS)) * 0.5
	draw_string(_font, Vector2(r.position.x + 9.0, base), m["text"], HORIZONTAL_ALIGNMENT_LEFT, -1, MARK_FS, NAVY)
	if not String(m["small"]).is_empty():
		draw_string(_font_small, Vector2(r.position.x + float(m["small_x"]), base), m["small"], HORIZONTAL_ALIGNMENT_LEFT, -1, MARK_FS_SMALL, Color(NAVY, 0.75))


## TV mode: the newest padel line runs as a lower third (the scoreboard is small from across the room).
func _lower_third() -> void:
	var champ := champion()
	var label := "🎾 PADEL"
	var line := WorldWords.sentence("%s %s · %s" % [_lower.icon, _lower.text, _lower.sub])
	var crown := WorldWords.sentence(Hebrew.say("👑 %s is champion") % WorldWords.name_in(who(String(champ.id)))) if not champ.is_empty() else ""
	var fs := 18
	var w0 := _font.get_string_size(label, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x + 28.0
	var w1 := _font.get_string_size(line, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
	var w2 := _font.get_string_size(crown, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x + 16.0 if not crown.is_empty() else 0.0
	var h := 44.0
	var x := 24.0
	var y := size.y - 24.0 - h - 64.0
	if hud != null and hud.ticker != null and hud.ticker.visible and hud.ticker.size.y > 1.0:   # over the ticker's top line
		y = minf(y, hud.ticker.get_global_rect().position.y - get_global_rect().position.y - 12.0 - h)
	var total := minf(w0 + w1 + w2 + 32.0, size.x - 48.0)
	var bar := Rect2(x, y, total, h)
	RoundShapes.shadow(self, Transform2D.IDENTITY, bar, 14.0, 12.0, Color(0, 0, 0, 0.5), _px)
	RoundShapes.box(self, Transform2D.IDENTITY, bar, 14.0, Color(0.055, 0.078, 0.149, 0.92), _px)
	# the head: round at its left only
	RoundShapes.box(self, Transform2D.IDENTITY, Rect2(x, y, w0, h), 14.0, LIME, _px)
	draw_rect(Rect2(x + w0 - minf(14.0, w0 * 0.5), y, minf(14.0, w0 * 0.5), h), LIME)
	var base := y + (h + _font.get_ascent(fs) - _font.get_descent(fs)) * 0.5
	draw_string(_font, Vector2(x + 14.0, base), label, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, NAVY)
	var room := total - w0 - 32.0
	draw_string(_font, Vector2(x + w0 + 16.0, base), line, HORIZONTAL_ALIGNMENT_LEFT, room - w2, fs, Color.WHITE)
	if not crown.is_empty():
		draw_string(_font, Vector2(x + total - 16.0 - w2 + 16.0, base), crown, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, CROWN)


# --- the crown ------------------------------------------------------------------------------------------------------------

## The reference game's crown: a gold band, six points with gems and balls on their tips, a warm light.
func _make_crown() -> Node3D:
	var g := Node3D.new()
	g.name = "PadelCrown"
	var gold := StandardMaterial3D.new()
	gold.albedo_color = Color("ffc93c")
	gold.metallic = 0.85
	gold.roughness = 0.25
	gold.emission_enabled = true
	gold.emission = Color("6a4a00")
	gold.emission_energy_multiplier = 0.55
	var band := MeshInstance3D.new()
	var bm := CylinderMesh.new()
	bm.top_radius = 0.26
	bm.bottom_radius = 0.24
	bm.height = 0.13
	bm.radial_segments = 24
	bm.cap_top = false
	bm.cap_bottom = false
	band.mesh = bm
	var two_sided := gold.duplicate() as StandardMaterial3D
	two_sided.cull_mode = BaseMaterial3D.CULL_DISABLED
	band.material_override = two_sided
	g.add_child(band)
	var cone := CylinderMesh.new()
	cone.top_radius = 0.0
	cone.bottom_radius = 0.06
	cone.height = 0.2
	cone.radial_segments = 8
	var tip := SphereMesh.new()
	tip.radius = 0.028
	tip.height = 0.056
	var gem := SphereMesh.new()
	gem.radius = 0.03
	gem.height = 0.06
	for i in 6:
		var a := TAU * i / 6.0
		var dir := Vector3(cos(a), 0, sin(a))
		var sp := MeshInstance3D.new()
		sp.mesh = cone
		sp.material_override = gold
		sp.position = dir * 0.245 + Vector3(0, 0.15, 0)
		g.add_child(sp)
		var t := MeshInstance3D.new()
		t.mesh = tip
		t.material_override = gold
		t.position = dir * 0.245 + Vector3(0, 0.26, 0)
		g.add_child(t)
		var gm := StandardMaterial3D.new()
		gm.albedo_color = Color("ff3d7f") if i % 2 else Color("3dd6ff")
		gm.emission_enabled = true
		gm.emission = Color("801030") if i % 2 else Color("106080")
		gm.roughness = 0.2
		var gi := MeshInstance3D.new()
		gi.mesh = gem
		gi.material_override = gm
		gi.position = dir * 0.255
		g.add_child(gi)
	_crown_light = OmniLight3D.new()
	_crown_light.light_color = Color("ffd54a")
	_crown_light.light_energy = 1.6
	_crown_light.omni_range = 3.0
	_crown_light.position.y = 0.3
	_crown_light.shadow_enabled = false
	g.add_child(_crown_light)
	g.scale = Vector3.ONE * 1.25
	g.visible = false
	return g


# --- the invite card ------------------------------------------------------------------------------------------------------

func _build_invite() -> void:
	_invite = PanelContainer.new()
	_invite.name = "PadelInvite"
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color("16223f")
	sb.border_color = LIME
	sb.set_border_width_all(2)
	sb.set_corner_radius_all(16)
	sb.content_margin_left = 15
	sb.content_margin_right = 15
	sb.content_margin_top = 13
	sb.content_margin_bottom = 13
	sb.shadow_color = Color(0, 0, 0, 0.5)
	sb.shadow_size = 18
	sb.shadow_offset = Vector2(0, 8)
	_invite.add_theme_stylebox_override("panel", sb)
	_invite.custom_minimum_size.x = _invite_w()
	Layout.changed.connect(func() -> void: _invite_for = "")   # built again at the new width
	_invite.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	_invite.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_invite.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_invite.offset_bottom = -96
	_invite.visible = false
	hud.root.add_child(_invite)


func _refresh_invite(me: String) -> void:
	var c := invite_for(me, _snoozed, _heard)
	var id := String(c.get("id", ""))
	_invite_c = c
	_invite_want = not c.is_empty()
	if c.is_empty():
		return
	var accepted := String(c.get("state", "")) == "accepted"
	var says := _invite_words(me)
	var key := "%s %s %s" % [id, c.get("stake"), c.get("state")]
	if key != _invite_told:
		_invite_told = key
		if hears_more() and not hud.panel_kind() in ["", "padel"]:   # the card waits for that panel to close; padel's own says it
			hud.toast(says[0])
	if key == _invite_for:
		_invite_says.text = says[1]   # in place: the buttons stay under a finger that is on one
		return
	_invite_for = key
	for ch in _invite.get_children():
		ch.queue_free()
	var v := Ui.vbox(4)
	var t := Ui.label(says[0], "Heading", true)
	t.add_theme_font_size_override("font_size", 16)
	v.add_child(t)
	_invite_says = Ui.label(says[1], "Muted", true)
	_invite_says.custom_minimum_size.x = _invite_w() - 30.0
	v.add_child(_invite_says)
	var row := Ui.hbox(8)
	var yes := Ui.button(says[2], "", play.bind(id))
	yes.name = "Yes"
	yes.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	yes.custom_minimum_size.y = 40
	_lime_button(yes)
	row.add_child(yes)
	var no := Ui.button("Not now", "Ghost", func() -> void:
		if accepted:   # the match stays on: the court's panel has it
			_snoozed[id] = true
			refresh()
		else:
			_decline(id))
	no.name = "No"
	no.custom_minimum_size.y = 40
	row.add_child(no)
	v.add_child(row)
	_invite.add_child(v)


## The card's words now: its title, its text and its first button.
func _invite_words(me: String) -> Array[String]:
	if String(_invite_c.get("state", "")) != "accepted":
		return _challenged(_invite_c, me)
	return _match_on(_invite_c, me, _heard.has(String(_invite_c.get("id", ""))))


## The card, for a game that hides the club: PadelGame asks its question. {id, title, text, yes, waits: whether the other
## is in the live game now, from: who challenged, open: not accepted yet}, {} for none. In a game of that same match, where
## the computer plays in the other's place, only while the other waits.
func call_over(match_id: String) -> Dictionary:
	var id := String(_invite_c.get("id", ""))
	if id.is_empty() or not hears_more() or (id == match_id and not _heard.has(id)):
		return {}
	var says := _invite_words(OfficeActions.me())
	return {"id": id, "title": says[0], "text": says[1].get_slice("\n", 0), "yes": says[2], "waits": _heard.has(id),   # (the rest is of its "Not now")
		"from": String(_invite_c.get("from", "")), "open": String(_invite_c.get("state", "")) == "open"}


## The card's first button, and the question's: both play live; an open challenge is accepted first.
func play(id: String) -> void:
	var c := challenge(id)
	if String(c.get("state", "")) == "accepted":
		hud.padel_requested.emit(game_opts(c, OfficeActions.me(), "live"))
	else:
		_accept(id)


## The card's words for an open challenge to the viewer.
func _challenged(c: Dictionary, me: String) -> Array[String]:
	var a := String(c.get("from", ""))
	var stake := int(c.get("stake", 0))
	var r := rules()
	var coin := Ui.coin_symbol()
	var names := [WorldWords.name_in(agent_name(a)), WorldWords.name_in(agent_name(me))]
	var later := [int(r.ghost_after_minutes), WorldWords.name_in(who(a))]
	return [WorldWords.sentence(Hebrew.say("🎾 %s challenged you to padel") % WorldWords.name_in(who(a))),
		WorldWords.of("%s vs %s · %d %s each, winner takes %d. Loser reviews the winner's PR within %dh (+%d %s).\nNot now? After %d min %s can play your agent's AI instead.",
			names + [stake, coin, stake * 2, int(r.review_owed_hours), int(r.review_reward_coins), coin] + later) if stake > 0 else
		WorldWords.of("%s vs %s · a friendly game, no coins.\nNot now? After %d min %s can play your agent's AI instead.", names + later),
		"Accept & play"]


## The card's words for a match that is on: the other accepted the viewer's challenge, or waits in the game.
func _match_on(c: Dictionary, me: String, waits: bool) -> Array[String]:
	var mine := String(c.get("from", "")) == me
	var other := WorldWords.name_in(who(String(c.get("to" if mine else "from", ""))))
	var title := "🎾 %s accepted your challenge" if mine else "🎾 %s waits for you on the court"
	var text := "You play each other live, each on your own screen."
	if mine and waits:
		text = Hebrew.say("%s waits for you on the court. ") % other + text
	return [WorldWords.sentence(title % other), WorldWords.sentence(text), "Play live"]


## A live match's message to the viewer (the office passes them to the other player only). "hi": the other is in the game
## (PadelLive); when they come to it, their card shows also where the viewer put it off before. "bye": they wait no more.
func _on_match_message(m: Dictionary) -> void:
	var id := String(m.get("match", ""))
	var s: Variant = m.get("state")
	var k := String((s as Dictionary).get("k", "")) if s is Dictionary else ""
	if not k in ["hi", "bye"]:
		return
	var was := _heard.has(id)
	if k == "hi":
		_heard[id] = Time.get_ticks_msec()
	else:
		_heard.erase(id)
	if _heard.has(id) != was:
		if k == "hi":
			_snoozed.erase(id)
		refresh()


## Tells the viewer, once, that somebody said "Not now" to their challenge (an "Accept" brings the card); after the game
## when one hides the club.
func _say_declined(me: String) -> void:
	if me.is_empty() or not hears_more() or not is_visible_in_tree():
		return
	for c: Variant in matches().get("challenges", []):
		if typeof(c) != TYPE_DICTIONARY or String((c as Dictionary).get("from", "")) != me:
			continue
		var id := String((c as Dictionary).get("id", ""))
		var state := String((c as Dictionary).get("state", ""))
		if state == "declined" and _asked.get(id) == "open":
			hud.toast(WorldWords.sentence(Hebrew.say("%s can't play now. Ask again later.") % WorldWords.name_in(who(String((c as Dictionary).get("to", ""))))))
		_asked[id] = state


## The invite shows while no panel is open (the padel panel has the same buttons) and outside TV mode, where the HUD has the
## place for it (Hud.card_over). It waits while the world's start shows (Hud.starting): it comes with the people, after the
## start has its place, and would stand over the world's name.
func _place_invite() -> void:
	var show := _invite_want and hud.panel_kind().is_empty() and not _tv() and not hud.starting()
	_invite.visible = show
	hud.card_up = _invite if show else null
	if not show:
		return
	_invite.custom_minimum_size.x = _invite_w()
	_invite.offset_bottom = -roundf(hud.card_over())
	_invite.offset_top = _invite.offset_bottom - _invite.get_combined_minimum_size().y


## The invite's width: 400, or the screen less its edges on a phone.
func _invite_w() -> float:
	if not Layout.phone or hud == null or hud.root == null:
		return 400.0
	return minf(400.0, hud.root.get_viewport_rect().size.x - 16.0 - Layout.insets.x - Layout.insets.z)


static func _lime_button(b: Button) -> void:
	var n := Ui.box(LIME, 10, Color(0, 0, 0, 0), 0, Vector4(12, 8, 12, 8))
	var h := Ui.box(LIME.lightened(0.15), 10, Color(0, 0, 0, 0), 0, Vector4(12, 8, 12, 8))
	b.add_theme_stylebox_override("normal", n)
	b.add_theme_stylebox_override("focus", n)
	b.add_theme_stylebox_override("hover", h)
	b.add_theme_stylebox_override("pressed", h)
	b.add_theme_stylebox_override("disabled", Ui.box(Color(1, 1, 1, 0.07), 10, Color(1, 1, 1, 0.12), 1, Vector4(12, 8, 12, 8)))
	for c: String in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		b.add_theme_color_override(c, NAVY)
	b.add_theme_color_override("font_disabled_color", Color("8d97ad"))
	b.add_theme_font_override("font", Ui.font(800, true))


## Accept and play live: the challenger's screen hosts; if they do not come, the game plays their agent's AI.
func _accept(id: String) -> void:
	var c := challenge(id)
	var res: Dictionary = await OfficeActions.send("accept", {"challenge": id})
	if not is_inside_tree():
		return
	if not res.get("ok", false):
		hud.answer(res, "")
		return
	Sfx.play("ok")
	hud.padel_requested.emit(game_opts(c, OfficeActions.me(), "live"))


## Not now: the challenge is declined and the card goes.
func _decline(id: String) -> void:
	_snoozed[id] = true
	_invite_want = false
	_invite.visible = false
	var res: Dictionary = await OfficeActions.send("decline", {"challenge": id})
	if is_inside_tree():
		hud.answer(res, WorldWords.sentence(Hebrew.say("Not now: %s hears it.") % WorldWords.name_in(who(String(challenge(id).get("from", ""))))))
