class_name Athletes
extends RefCounted
## The sport worlds' people (packs/athletes; spec/docs/packs.md "Athletes"). In the soccer club and the padel club,
## and on their pitches and courts, every person and every bot is an athlete in sport wear: the pack's player, a small
## robot (player-bot: its face.json `looks` has `robot`). The office keeps its bots and pets.
##
## A person's look comes from their id and stays the same (look_of): the build (slim, mid or broad: the pack's
## character for it, BUILD_CAST; the player robot for all three), and the skin tone, the hair style and the hair colour
## for a pack whose people have them. A robot has no skin tone and no hair: its palette keeps its own colours where a
## person's skin would show (robot_look), and its ear lights and antenna ball are the person's accent colour
## (accent_of: their own colour, a bot's from its id). What they wear in the club is their club kit (club_kit), in the
## world's sport: in the soccer club a training kit (a shirt in their own colour, a bot's from its id, shorts, socks
## and boots); in the padel club a tee with a collar, shorts, ankle socks, court shoes, and now and then wristbands
## and a sweatband or a visor. dress() puts both on a character that is an athlete (its face.json has `looks`);
## OfficeCharacter.setup calls it, so every athlete the app makes (the club's people, the players of a match, the
## shop's try-on) has its person's look. wear_kit() changes what they wear (a match kit).
##
## Padel on any character (padel_stance, padel_run, padel_stroke): an athlete's own stance, runs and strokes
## (padel_ready, padel_jog, padel_sprint, forehand, backhand, volley, smash), else the office's (pongready, pong, smack).
##
## Their lines (lines): the athletes' own, by sport and place (the pack's `lines`: soccer_warmup, padel_clubhouse,
## laugh, ...), never an office's or a pet's.

const PackIndex := preload("res://app/office/pack_index.gd")
const PACK := "athletes"
const BUILDS := ["slim", "mid", "broad"]
const BUILD_WEIGHTS := [35, 40, 25]
## The pack's character for each build: one robot body for every build (variety comes from the kit, the number, the
## name tag and the accent colour).
const BUILD_CAST := {"slim": "player-bot", "mid": "player-bot", "broad": "player-bot"}
## A robot's accent (its ear lights and its antenna ball) for an id without a colour of its own (a bot's): bright
## light colours. accent_of lifts a dark colour of a person's own to a light's brightness (ACCENT_MIN_V).
const ACCENTS := ["#56e3ff", "#ff7ac6", "#ffd45e", "#7dffc9", "#ff9a3c", "#b18cff", "#9ff36a", "#ff6b6b"]
const ACCENT_MIN_V := 0.85
## Skin tones, light to dark. Each keeps some warmth (the lightest a peach, not a white): under a day's sun or an
## evening's light, and after the tone mapping, a tone with too little colour reads grey.
const SKINS := ["#f2cdb0", "#ebbf9e", "#e2b08c", "#d39b72", "#c3855b", "#a86d46", "#8b5635", "#734328", "#583423"]
const HAIR_STYLES := ["buzz", "short", "quiff", "curly", "afro", "ponytail", "bun"]
const STYLE_WEIGHTS := [14, 20, 12, 14, 10, 16, 14]
const HAIR_COLOURS := {"black": "#191512", "dark_brown": "#33221a", "brown": "#5a3825", "light_brown": "#83573a",
	"blonde": "#c9a35a", "light_blonde": "#e0c58a", "red": "#9a3b1f", "auburn": "#6e2a1a"}
## Hair colours by skin tone (light, medium, dark: SKINS in thirds), as weights.
const HAIR_BY_SKIN := [
	{"black": 14, "dark_brown": 22, "brown": 18, "light_brown": 12, "blonde": 14, "light_blonde": 8, "red": 6, "auburn": 6},
	{"black": 30, "dark_brown": 32, "brown": 18, "light_brown": 8, "blonde": 4, "red": 2, "auburn": 6},
	{"black": 60, "dark_brown": 32, "brown": 8},
]
## A training shirt's colour for someone without a colour of their own (a bot).
const SHIRTS := ["#d64541", "#2e6fd8", "#3aa86b", "#f08a2c", "#8d5cf6", "#e7b13d", "#1d9bb2", "#e0566f"]
const SHORTS := ["#1d2433", "#f4f4f2", "#22262f", "#1d2433"]
const BOOTS := ["#22262f", "#f4f4f2", "#2f6fd6", "#f08a2c", "#e8e337", "#d64541", "#22262f", "#3fcf6f"]
const TIES := ["#f4f4f2", "#d64541", "#2f6fd6", "#1d2433", "#ff7ac6", "#3fcf6f"]
const WHITE := "#f4f4f2"
const NAVY := "#1d2433"
## The padel club's wear (club_kit with sport "padel"): the shorts' colours, and the court shoes'.
const PADEL_BOTTOMS := ["#1d2433", "#f4f4f2", "#22262f", "#2b3a55", "#f4f4f2"]
const COURT_SHOES := ["#f4f4f2", "#f4f4f2", "#e9eaec", "#1d2433", "#f4f4f2"]
## The athletes' padel strokes: the clip's length and when the racket meets the ball (s), as rig/moves.mjs makes them.
const PADEL_STROKES := {"forehand": [0.75, 0.3], "backhand": [0.75, 0.3], "volley": [0.5, 0.18], "smash": [0.95, 0.38]}
## The office's stroke for characters without those, for every hit, as the office's padel game has always played it:
## its quick forehand (pong). [length s, s from its start to the ball]
const OFFICE_STROKES := {"pong": [0.34, 0.12]}
## Where the racket head is when a stroke meets the ball (at its lead), in the player's own frame: metres to their
## left (+X), up, and forward (+Z). An athlete's racket is in the right hand (racket_bone), so its forehand meets the
## ball at -X and its backhand at +X; an office bot's is in its free hand, the left, its pong at +X. Played as the club
## plays it: the club's racket in the racket hand, the body held still (OfficeCharacter.hold_still), the cross-fade into
## the stroke over by its contact (ClubMatch.fit_fade), so the same whatever played before it (the ready stance, a
## run). By cast: the pack's player (the robot every build plays with), and the office's bots for their pong (a club
## without the athletes pack). The club stands each hitter so this point meets the ball (ClubMatch); test_padel_world
## measures them again from the clips. The robot is 1.2 m tall: its backhand, a slice played side-on, meets the ball
## low beside its hips, out where the club's cameras see it past the body; its smash high in front of its head (clear
## of a visor's brim), at about its own height (with the hop).
const RACKET_REACH := {
	"athletes:player-bot": {"forehand": Vector3(-0.395, 0.678, 0.320), "backhand": Vector3(0.439, 0.289, 0.007),
		"volley": Vector3(-0.272, 0.633, 0.471), "smash": Vector3(-0.251, 1.149, 0.305)},
	"default:bot-blue": {"pong": Vector3(0.505, 1.172, 0.006)},
	"default:bot-coral": {"pong": Vector3(0.638, 1.174, 0.006)},
	"default:bot-gold": {"pong": Vector3(0.677, 1.174, 0.006)},
	"default:bot-mint": {"pong": Vector3(0.622, 1.173, 0.006)},
	"default:bot-sky": {"pong": Vector3(0.677, 1.174, 0.006)},
	"default:bot-violet": {"pong": Vector3(0.630, 1.174, 0.006)},
}
## The pong's reach for a cast not listed (another pack's): about the office's bots'.
const PONG_REACH := Vector3(0.63, 1.17, 0.01)
## The palette cells a shirt sets (the picture and the trims), and those that are the skin's unless something is worn
## there (a keeper's gloves, a wristband). On a robot those keep the bake's own colours unless something is worn there.
const SHIRT_CELLS := ["shirt", "shirt_texture", "collar", "sleeve_p", "sleeve_n", "cuff_p", "cuff_n"]
const SKIN_CELLS := ["skin", "hands", "wrists"]
## The hair under a hat that covers the head (hat_hair): the short buzz, or a ponytail for the tied styles, so the hat
## sits on the head and the hair shows under its edge.
const HAT_HAIR := {"buzz": "buzz", "short": "buzz", "quiff": "buzz", "curly": "buzz", "afro": "buzz",
	"ponytail": "ponytail", "bun": "ponytail"}
const HAT_SCALE := 1.05   ## a hat on an athlete: their head is a little rounder than the bots' the hats were made on
## At night an athlete seen from behind is mostly dark hair: a dark shape on the dark ground (the office's bots keep
## their colour, and their glossy shells catch the light). A rim or a fill light cannot lift it: Godot multiplies all
## of a material's diffuse light, its rim too, by its colour, and dark hair's is near black. A highlight is not
## multiplied so: in a sport world's evening an athlete's hair turns glossier (NIGHT: less rough, more specular, a
## stronger rim) and catches the floodlights and the sky, and the body's rim is a little stronger (light_for_night).
## The same materials with other values: no light, no pass, no new shader.
const NIGHT := {"hair_roughness": 0.25, "hair_specular": 1.0, "hair_rim": 0.6, "hair_rim_tint": 0.3, "body_rim": 0.3}
const GROUP := "athletes"   ## every athlete, for the world's evening


## Whether a character is an athlete (its bake lists `looks`; not the classroom's: Classmates).
static func is_athlete(c: Node) -> bool:
	return c is OfficeCharacter and (c as OfficeCharacter).info.has("looks") and not Classmates.is_classmate(c)


## A person's look, from their id: {build, skin (Color), hair (a style), hair_colour (Color)}; the same every time.
static func look_of(id: String) -> Dictionary:
	var skin_i := _pick(id, "skin", SKINS.size())
	var third := mini(skin_i * 3 / SKINS.size(), 2)
	var hair_c := String(_weighted(id, "hair_colour", HAIR_BY_SKIN[third]))
	return {"build": BUILDS[_weighted_i(id, "build", BUILD_WEIGHTS)], "skin": Color(SKINS[skin_i]),
		"hair": HAIR_STYLES[_weighted_i(id, "hair", STYLE_WEIGHTS)], "hair_colour": Color(HAIR_COLOURS[hair_c])}


## The athletes' character for a person: "athletes:<the pack's character for their build>" (BUILD_CAST).
static func cast_of(id: String) -> String:
	return "%s:%s" % [PACK, _cast_id(id)]


## The pack's character entry for a person ({} when the pack is not here).
static func def_of(id: String) -> Dictionary:
	return PackIndex.character(PACK, _cast_id(id))


static func _cast_id(id: String) -> String:
	return String(BUILD_CAST.get(String(look_of(id)["build"]), BUILD_CAST["mid"]))


## Whether an athlete is a robot (its bake's looks say `robot`): no skin tone and no hair, its own colours kept.
static func is_robot(c: Node) -> bool:
	return is_athlete(c) and bool(((c as OfficeCharacter).info["looks"] as Dictionary).get("robot", false))


## A robot's look for a person: theirs (look_of), with the robot's own colour where a person's skin would show (the
## bake's `skin` cell: the bare legs of a padel kit).
static func robot_look(c: OfficeCharacter) -> Dictionary:
	var look := look_of(c.person_id)
	var pal: Dictionary = (c.info["looks"] as Dictionary).get("palette", {})
	look["skin"] = Color(String((pal.get("colours", {}) as Dictionary).get("skin", WHITE)))
	return look


## A person's accent colour, for a robot's lights (the ear lights and the antenna ball): their own colour (as their
## club shirt is), a bot's and theirs without one from the id (ACCENTS); a dark one lifted to a light's brightness.
static func accent_of(person: Dictionary) -> Color:
	var id := String(person.get("id", ""))
	var av: Dictionary = person.get("avatar", {}) if person.get("avatar") is Dictionary else {}
	var own := String(av.get("colour", ""))
	var bot := String(person.get("kind", "")) == "bot" or id.begins_with("bot:")
	var col := Color(own) if not bot and Color.html_is_valid(own) else Color(ACCENTS[_pick(id, "accent", ACCENTS.size())])
	if col.v < ACCENT_MIN_V:
		col = Color.from_hsv(col.h, col.s, ACCENT_MIN_V)
	return col


## What a person wears in the club (`sport`: the world's, soccer by default): {cell: Color} for the body's palette
## (shirt, collar, sleeve_p, sleeve_n, cuff_p, cuff_n, shorts, shorts_trim, socks, sock_trim, ankle, boots, soles,
## boot_trim, band; in padel also studs, and wrists for wristbands), the shirt's colour (shirt), and in padel `skirt`
## (false: shorts for everyone; true puts the pack's pleated skirt over them, for when people choose their own outfit)
## and `headwear` ({kind: band or visor, colour}). A person's shirt is their colour (avatar.colour); a bot's, and
## theirs without one, comes from the id. `legs`: what shows of the legs under padel shorts (their skin tone by
## default; a robot's own colour, robot_look).
static func club_kit(person: Dictionary, sport := "", legs: Variant = null) -> Dictionary:
	var id := String(person.get("id", ""))
	var av: Dictionary = person.get("avatar", {}) if person.get("avatar") is Dictionary else {}
	var own := String(av.get("colour", ""))
	var bot := String(person.get("kind", "")) == "bot" or id.begins_with("bot:")
	var shirt := Color(own) if not bot and Color.html_is_valid(own) else Color(SHIRTS[_pick(id, "shirt", SHIRTS.size())])
	var trim := Color(NAVY) if shirt.get_luminance() > 0.62 else Color(WHITE)
	if sport == "padel":
		return padel_kit(id, shirt, trim, legs if legs is Color else look_of(id)["skin"])
	var shorts := Color(SHORTS[_pick(id, "shorts", SHORTS.size())])
	var socks := shirt if _pick(id, "socks", 3) > 0 else shorts
	var boots := Color(BOOTS[_pick(id, "boots", BOOTS.size())])
	return {"shirt": shirt, "collar": trim, "sleeve_p": shirt, "sleeve_n": shirt, "cuff_p": trim, "cuff_n": trim,
		"shorts": shorts, "shorts_trim": shirt if shorts.get_luminance() > 0.5 else trim,
		"socks": socks, "sock_trim": trim if socks == shirt else shirt, "ankle": socks,
		"boots": boots, "soles": Color("#e9e9e4") if boots.get_luminance() < 0.5 else Color("#2a2d33"),
		"boot_trim": Color(WHITE) if boots.get_luminance() < 0.5 else Color(NAVY),
		"band": Color(TIES[_pick(id, "tie", TIES.size())])}


## The padel club's wear for an id, its tee in `shirt` with a collar and cuffs in `trim` (a polo's): shorts for
## everyone (no skirt: that waits for people to choose their outfit), in a dark or a white; bare legs over white ankle
## socks; court shoes, white (or navy) with the tee's colour on their stripes and smooth soles; wristbands for half
## (white or the tee's colour); a sweatband for one in six and a visor for one in three. `skin`: the bare legs' colour.
static func padel_kit(id: String, shirt: Color, trim: Color, skin: Color) -> Dictionary:
	var bottom := Color(PADEL_BOTTOMS[_pick(id, "padel_bottom", PADEL_BOTTOMS.size())])
	if absf(bottom.get_luminance() - shirt.get_luminance()) < 0.12:   # a white tee over dark shorts, a dark one over white
		bottom = Color(NAVY) if shirt.get_luminance() > 0.5 else Color(WHITE)
	var shoes := Color(COURT_SHOES[_pick(id, "court_shoes", COURT_SHOES.size())])
	var soles := Color("#d8d3c8") if shoes.get_luminance() > 0.5 else Color(WHITE)
	var kit := {"shirt": shirt, "collar": trim, "sleeve_p": shirt, "sleeve_n": shirt, "cuff_p": trim, "cuff_n": trim,
		"shorts": bottom, "shorts_trim": shirt if bottom.get_luminance() > 0.5 or shirt.get_luminance() > 0.3 else trim,
		"socks": skin, "sock_trim": skin, "ankle": Color(WHITE),
		"boots": shoes, "soles": soles, "studs": soles, "boot_trim": shirt if shoes.get_luminance() > 0.5 else Color(WHITE),
		"band": Color(TIES[_pick(id, "tie", TIES.size())]),
		"skirt": false}
	match _pick(id, "wristbands", 4):
		0:
			kit["wrists"] = Color(WHITE)
		1:
			kit["wrists"] = shirt
	var hw := _pick(id, "headwear", 6)
	if hw <= 1:
		kit["headwear"] = {"kind": "visor", "colour": Color(WHITE) if hw == 0 else shirt}
	elif hw == 2:
		kit["headwear"] = {"kind": "band", "colour": Color(WHITE) if shirt.get_luminance() < 0.6 else Color(NAVY)}
	return kit


## Puts a person's look and their club kit on an athlete (OfficeCharacter.setup calls it): the build is the character
## itself; the skin tone and the kit go in the palette picture of the body's colours, the hair style shows (the others
## are hidden) in its colour. A robot: its own colours where a person's skin would show, its antenna up, its lights in
## the person's accent colour. Nothing for a character that is not an athlete.
static func dress(c: OfficeCharacter, person: Dictionary) -> void:
	if not is_athlete(c):
		return
	var robot := is_robot(c)
	var look := robot_look(c) if robot else look_of(c.person_id)
	c.set_meta("athlete_look", look)
	if robot:
		_show_antenna(c, Wear.worn_ref(c, "hat").is_empty())
		wear_accent(c, accent_of(person))
	else:
		var hair: Dictionary = (c.info["looks"] as Dictionary).get("hair", {})
		_show_hair(c, String(look["hair"]))
		for m in materials(c, String(hair.get("material", "hair"))):
			m.albedo_color = look["hair_colour"]
	var club := club_kit(person, WorldTheme.kind_of(Feed.office()), look["skin"])
	c.set_meta("athlete_club", club)
	c.set_meta("athlete_kit", {})
	wear_kit(c, club)
	c.add_to_group(GROUP)
	light_for_night(c, SportWorld.night_of(c))


## An athlete's look for the evening (`night`: 0 by day, 1 in the evening; SportWorld.night_of): from the day's (the
## materials' own, kept on the first call) to NIGHT's: the hair (looks.hair.material, all its copies) glossier, the
## body's (a robot's shell too: looks.shell.material) and the shirt's rim stronger. Their materials only (not the
## face, the kit's headwear or the shop's wear).
static func light_for_night(c: OfficeCharacter, night: float) -> void:
	if not is_athlete(c) or c.model == null:
		return
	var looks: Dictionary = c.info["looks"]
	var k := clampf(night, 0.0, 1.0)
	var hair := String((looks.get("hair", {}) as Dictionary).get("material", "hair"))
	for m in materials(c, hair):
		var day := _day_values(m)
		m.roughness = lerpf(day[0], NIGHT["hair_roughness"], k)
		m.metallic_specular = lerpf(day[1], NIGHT["hair_specular"], k)
		m.rim = lerpf(day[2], NIGHT["hair_rim"], k)
		m.rim_tint = lerpf(day[3], NIGHT["hair_rim_tint"], k)
	var body := String((looks.get("palette", {}) as Dictionary).get("material", "athlete"))
	var shirt := String((looks.get("shirt", {}) as Dictionary).get("material", "shirt"))
	var mats := materials(c, body) + materials(c, shirt)
	var shell := String((looks["shell"] as Dictionary).get("material", "")) if looks.get("shell") is Dictionary else ""
	if not shell.is_empty():   # a robot's own shell is its body too
		mats += materials(c, shell)
	for m: StandardMaterial3D in mats:
		if m.rim_enabled:
			m.rim = lerpf(_day_values(m)[2], NIGHT["body_rim"], k)


## A material's day values [roughness, specular, rim, rim tint]: its own, kept the first time they are asked for.
static func _day_values(m: StandardMaterial3D) -> Array:
	if not m.has_meta("athlete_day"):
		m.set_meta("athlete_day", [m.roughness, m.metallic_specular, m.rim, m.rim_tint])
	return m.get_meta("athlete_day")


## The kit's sweatband or visor (its `headwear`: {kind: band or visor, colour}) round the hair at the brow, as the
## shop's headband sits (Wear.band_on); none under the shop's hat or an outfit, none without one in the kit. Made
## again each time it shows, round the hair shown then (Wear calls it when a hat or an outfit goes on or off).
static func headwear(c: OfficeCharacter) -> void:
	if not is_athlete(c):
		return
	var old: Variant = c.get_meta("athlete_headwear") if c.has_meta("athlete_headwear") else null
	if old is Node and is_instance_valid(old):
		if (old as Node).get_parent() != null:
			(old as Node).get_parent().remove_child(old)
		(old as Node).queue_free()
	if c.has_meta("athlete_headwear"):
		c.remove_meta("athlete_headwear")
	var hw: Variant = (c.get_meta("athlete_kit", {}) as Dictionary).get("headwear")
	if not (hw is Dictionary) or not Wear.worn_ref(c, "hat").is_empty() or not Wear.worn_ref(c, "outfit").is_empty():
		return
	var kind := "visor" if String((hw as Dictionary).get("kind", "")) == "visor" else "band"
	var col: Color = (hw as Dictionary).get("colour", Color(WHITE))
	var top := StandardMaterial3D.new()
	top.albedo_color = col
	top.roughness = 0.82
	var under := StandardMaterial3D.new()
	under.albedo_color = col.darkened(0.45)
	under.roughness = 0.9
	var node := Wear.band_on(c, _headwear_mesh(kind), [top, under])
	if node != null:
		c.set_meta("athlete_headwear", node)


static var _headwear_meshes := {}


## A sweatband's or a visor's mesh in the shop headband's frame (Wear.BAND: rows of [height from the crown, radius
## round the head]): a band 5 cm deep on the lower rows, flat inside and out with rounded edges; a visor's with a brim
## at the front (+Z) that turns a little down. Surface 0: the band and the brim's top; 1: the brim's underside (the
## visor's). Made once each.
static func _headwear_mesh(kind: String) -> ArrayMesh:
	if _headwear_meshes.has(kind):
		return _headwear_meshes[kind]
	var rows: Array = Wear.BAND
	var y0 := float(rows[0][0])
	var y1 := y0 + 0.05
	var th := 0.016 if kind == "band" else 0.011
	# the section round the band: (out from the rows' radius, height), its normal in that plane
	var sec: Array[Vector2] = []
	var nk := 16
	for k in nk:
		var u := float(k) / nk * TAU
		var cu := cos(u)
		var su := sin(u)
		sec.append(Vector2(th * 0.5 * (1.0 + signf(cu) * pow(absf(cu), 0.35)),
			(y0 + y1) * 0.5 + (y1 - y0) * 0.5 * signf(su) * pow(absf(su), 0.35)))
	var sn: Array[Vector2] = []
	var mid := Vector2(th * 0.5, (y0 + y1) * 0.5)
	for k in nk:
		var t := sec[(k + 1) % nk] - sec[(k + nk - 1) % nk]
		var nrm := Vector2(t.y, -t.x).normalized()
		sn.append(nrm if nrm.dot(sec[k] - mid) >= 0.0 else -nrm)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var seg := 48
	var at := func(i: int, k: int) -> Array:   # [position, normal]
		var a := float(i) / seg * TAU
		var dir := Vector3(sin(a), 0.0, cos(a))
		var q := sec[k % nk]
		var r := _band_r(rows, q.y) + q.x
		var nn := sn[k % nk]
		return [dir * r + Vector3(0.0, q.y, 0.0), (dir * nn.x + Vector3(0.0, nn.y, 0.0)).normalized()]
	for i in seg:
		for k in nk:
			var p00: Array = at.call(i, k)
			var p10: Array = at.call(i + 1, k)
			var p11: Array = at.call(i + 1, k + 1)
			var p01: Array = at.call(i, k + 1)
			_tri(st, p00, p10, p11)
			_tri(st, p00, p11, p01)
	if kind == "visor":
		_brim(st, _band_r(rows, y0) + th, y0 + 0.006, true)
	var mesh := st.commit()
	if kind == "visor":
		var st2 := SurfaceTool.new()
		st2.begin(Mesh.PRIMITIVE_TRIANGLES)
		_brim(st2, _band_r(rows, y0) + th, y0 + 0.001, false)
		st2.commit(mesh)
	var plain := StandardMaterial3D.new()   # each wearer's colours go over it (surface overrides)
	for i in mesh.get_surface_count():
		mesh.surface_set_material(i, plain)
	_headwear_meshes[kind] = mesh
	return mesh


## The radius of a headband's rows (Wear.BAND) at a height: straight between two rows.
static func _band_r(rows: Array, y: float) -> float:
	for i in rows.size() - 1:
		var a: Array = rows[i]
		var b: Array = rows[i + 1]
		if y <= float(b[0]) or i == rows.size() - 2:
			return lerpf(float(a[1]), float(b[1]), clampf((y - float(a[0])) / (float(b[0]) - float(a[0])), 0.0, 1.0))
	return float(rows[0][1])


## One triangle of [position, normal] corners, wound to face where its normals point (Godot's front faces are
## clockwise as seen).
static func _tri(st: SurfaceTool, a: Array, b: Array, c: Array) -> void:
	var n: Vector3 = (a[1] as Vector3) + (b[1] as Vector3) + (c[1] as Vector3)
	var ab := (b[0] as Vector3) - (a[0] as Vector3)
	var ac := (c[0] as Vector3) - (a[0] as Vector3)
	var order := [a, b, c] if ab.cross(ac).dot(n) < 0.0 else [a, c, b]
	for v: Array in order:
		st.set_normal(v[1])
		st.add_vertex(v[0])


## A visor's brim: a crescent out from the band's foot at radius `r0`, height `y`, 12 cm deep at the front and none at
## 80 degrees either side, its edge 3 cm lower; its top (facing up) or its underside.
static func _brim(st: SurfaceTool, r0: float, y: float, top: bool) -> void:
	var n := 24
	var span := deg_to_rad(80.0)
	var up := Vector3.UP if top else Vector3.DOWN
	var pts: Array[Vector3] = []
	for i in n + 1:
		var a := -span + 2.0 * span * float(i) / n
		var depth := 0.12 * pow(maxf(0.0, cos(a * 0.5 * PI / span)), 0.7)
		var dir := Vector3(sin(a), 0.0, cos(a))
		pts.append(dir * r0 + Vector3(0.0, y, 0.0))
		pts.append(dir * (r0 + depth) + Vector3(0.0, y - 0.03 * depth / 0.12, 0.0))
	for i in n:
		var a0 := [pts[2 * i], up]
		var b0 := [pts[2 * i + 1], up]
		var a1 := [pts[2 * i + 2], up]
		var b1 := [pts[2 * i + 3], up]
		_tri(st, a0, a1, b0)
		_tri(st, a1, b1, b0)


## Shows one hair style (the others hidden; an unknown one: the first) and keeps the top of what is over the head.
static func _show_hair(c: OfficeCharacter, style: String) -> void:
	var hair: Dictionary = (c.info["looks"] as Dictionary).get("hair", {})
	var nodes: Dictionary = hair.get("nodes", {})
	if not nodes.has(style):
		style = String(hair.get("styles", [""])[0])
	for s: String in nodes:
		var n := c.model.find_child(String(nodes[s]), true, false) as Node3D
		if n != null:
			n.visible = s == style
	c.set_meta("athlete_hair", String(nodes.get(style, "")))
	c.worn_top = _top_of(c, String(nodes.get(style, "")))


## A hat that covers the head goes on: the hair is the style's short one under it (HAT_HAIR); off: their own again. A
## robot's antenna goes down under any hat (a crown and shades too: they sit on its head, not on the antenna's ball).
## Wear calls it before it places the hat, which then sits on the top of what is over the head (head_top).
static func hat_hair(c: OfficeCharacter, on: bool) -> void:
	if not is_athlete(c):
		return
	if is_robot(c):
		_show_antenna(c, not on and Wear.worn_ref(c, "hat").is_empty())
		return
	var style := String((c.get_meta("athlete_look", look_of(c.person_id)) as Dictionary)["hair"])
	_show_hair(c, String(HAT_HAIR.get(style, "buzz")) if on else style)


## A robot's antenna (looks.antenna: its node) up or down (under a hat), and the top of what is over the head: the
## antenna's ball when it is up (face.json items: top_m), else the head's own top (bodyTop_m).
static func _show_antenna(c: OfficeCharacter, up: bool) -> void:
	var node := String((c.info["looks"] as Dictionary).get("antenna", ""))
	var n := c.model.find_child(node, true, false) as Node3D if not node.is_empty() else null
	if n != null:
		n.visible = up
	c.worn_top = _top_of(c, node) if up and n != null else 0.0


## A robot's lights (looks.accent) in a person's accent colour (accent_of), their glow in it too: a palette cell
## (`cell`: the palette picture paints it and a glow picture of it alone lights it, at `energy`; _paint), or a material
## of their own (`material`: every copy of it).
static func wear_accent(c: OfficeCharacter, col: Color) -> void:
	var looks: Dictionary = c.info["looks"]
	var acc: Dictionary = looks["accent"] if looks.get("accent") is Dictionary else {}
	if acc.is_empty():
		return
	c.set_meta("athlete_accent", col)
	if acc.has("cell"):
		if c.has_meta("athlete_kit"):   # dressed already: its palette again (dress paints it with the club kit)
			_paint(c)
		return
	for m in materials(c, String(acc.get("material", "accent"))):
		m.albedo_color = col
		m.emission = col


## How far out the hair shown goes at a height (metres over the feet, the body as made): {w, d, mid} as BodyShape.ring
## (half its width and depth, its middle front to back), from the hair's own points within `tol` of y; {} without hair
## there (a robot, or a pack without hair: no node to look for).
static func hair_ring(c: OfficeCharacter, y: float, tol := 0.006) -> Dictionary:
	var node := String(c.get_meta("athlete_hair", ""))
	if node.is_empty() or c.model == null:
		return {}
	var mi := c.model.find_child(node, true, false) as MeshInstance3D
	if mi == null or mi.mesh == null or c.skeleton == null:
		return {}
	var t := Wear._chain(mi, c.model)
	var att := mi.get_parent() as BoneAttachment3D
	if att != null and c.skeleton.find_bone(att.bone_name) >= 0:
		t = Wear._chain(c.skeleton, c.model) * c.skeleton.get_bone_global_rest(c.skeleton.find_bone(att.bone_name)) * mi.transform
	var lo := Vector2(INF, INF)
	var hi := Vector2(-INF, -INF)
	for i in mi.mesh.get_surface_count():
		var vs: PackedVector3Array = mi.mesh.surface_get_arrays(i)[Mesh.ARRAY_VERTEX]
		for v in vs:
			var p := t * v
			if absf(p.y - y) > tol:
				continue
			lo = Vector2(minf(lo.x, p.x), minf(lo.y, p.z))
			hi = Vector2(maxf(hi.x, p.x), maxf(hi.y, p.z))
	if lo.x == INF:
		return {}
	return {"w": maxf(absf(lo.x), absf(hi.x)), "d": (hi.y - lo.y) * 0.5, "mid": (hi.y + lo.y) * 0.5}


## Their club kit again, all of it (after a match): the shirt, the shorts, the socks, bare hands.
static func wear_club(c: OfficeCharacter) -> void:
	if not is_athlete(c):
		return
	var club: Dictionary = c.get_meta("athlete_club", {})
	c.set_meta("athlete_kit", {})
	var kit := club.duplicate()
	for k: String in ["shirt_texture", "hands", "wrists"]:
		if not club.has(k):
			kit[k] = null
	wear_kit(c, kit)


## Puts a shirt on an athlete: a shirt item's look ({pattern, colours, number}, and a name for the back: ShirtArt)
## painted on their body's own shirt, its trims (collar, sleeves, cuffs) in the palette; {} puts their club shirt back.
## Wear calls it for the shirt slot: an athlete's shirt is their own clothes, not a shell over them.
static func wear_shirt(c: OfficeCharacter, shirt: Dictionary) -> void:
	if not is_athlete(c):
		return
	var club: Dictionary = c.get_meta("athlete_club", {})
	var kit := {}
	for k: String in SHIRT_CELLS:
		kit[k] = club.get(k)
	if not shirt.is_empty():
		kit.merge(shirt_cells(c, shirt), true)
	wear_kit(c, kit)


## A shirt look's cells: its picture (shirt_texture) for the body's shirt, and the trims as ShirtArt draws them on a
## shell (the collar and the cuffs in the second colour; on halves, the right sleeve too, and its cuff in the first).
static func shirt_cells(c: OfficeCharacter, shirt: Dictionary) -> Dictionary:
	var look := ShirtArt.look_of(shirt)
	var m: Dictionary = (c.info.get("looks", {}) as Dictionary).get("shirt", {})
	var cols: Array = look["colours"]
	var c1 := Color(String(cols[0]))
	var c2 := Color(String(cols[1]))
	var halves := String(look["pattern"]) == "halves"
	return {"shirt": c1, "shirt_texture": ShirtArt.texture(look, m), "collar": c2, "sleeve_p": c1,
		"sleeve_n": c2 if halves else c1, "cuff_p": c2, "cuff_n": c1 if halves else c2}


## A match's kit on an athlete: the team's shirt (MatchKit.shirt_look: the side's colours, the number and the name),
## shorts in the second colour with stripes in the first, socks in the first with a band in the second; their club
## boots. Their hands stay bare (gloves: wear_hands).
static func wear_match(c: OfficeCharacter, look: Dictionary) -> void:
	if not is_athlete(c):
		return
	var kit := shirt_cells(c, look)
	var cols: Array = ShirtArt.look_of(look)["colours"]
	var c1 := Color(String(cols[0]))
	var c2 := Color(String(cols[1]))
	kit.merge({"shorts": c2, "shorts_trim": c1, "socks": c1, "sock_trim": c2, "ankle": c1}, true)
	wear_kit(c, kit)


## Something worn on an athlete's hands, in their own colours: gloves (the mitts and their cuffs) or wristbands (the
## wrists); null for what their club kit has there (bare hands; a padel kit's wristbands). Wear calls it for the
## hands slot.
static func wear_hands(c: OfficeCharacter, gloves: Variant, cuffs: Variant) -> void:
	if not is_athlete(c):
		return
	var club: Dictionary = c.get_meta("athlete_club", {})
	wear_kit(c, {"hands": gloves if gloves is Color else club.get("hands"), "wrists": cuffs if cuffs is Color else club.get("wrists")})


## Puts a kit on an athlete: {cell: Color} for the palette's cells (shirt: the shirt's colour, or shirt_texture: its
## picture). The cells it does not name keep their colours; one it names with null goes back to the bake's colour (the
## skin's, for the hands and the wrists; a robot's own, for all three).
static func wear_kit(c: OfficeCharacter, kit: Dictionary) -> void:
	if not is_athlete(c):
		return
	var looks: Dictionary = c.info["looks"]
	var pal: Dictionary = looks.get("palette", {})
	var was: Dictionary = c.get_meta("athlete_kit", {})
	var cells: Dictionary = was.duplicate()
	for k: String in kit:
		if kit[k] == null:
			cells.erase(k)
		else:
			cells[k] = kit[k]
	c.set_meta("athlete_kit", cells)
	_paint(c)
	var shirt: Dictionary = looks.get("shirt", {})
	for m in materials(c, String(shirt.get("material", "shirt"))):
		if cells.get("shirt_texture") is Texture2D:
			m.albedo_texture = cells["shirt_texture"]
			m.albedo_color = Color.WHITE
		else:
			m.albedo_texture = null
			m.albedo_color = cells.get("shirt", Color(WHITE))
	var sk := c.model.find_child(String(looks.get("skirt", "skirt")), true, false) as Node3D if looks.has("skirt") else null
	if sk != null:
		sk.visible = bool(cells.get("skirt", false))
	headwear(c)


## Paints an athlete's palette (every copy of its material) from its kit's cells (wear_kit): the palette picture, and on
## a robot whose lights are a palette cell (looks.accent.cell) that cell in its accent colour (wear_accent; the bake's
## until it has one), lit by a glow picture of that cell alone (glow_texture) at looks.accent.energy.
static func _paint(c: OfficeCharacter) -> void:
	var looks: Dictionary = c.info["looks"]
	var pal: Dictionary = looks.get("palette", {})
	var cells: Dictionary = c.get_meta("athlete_kit", {})
	var robot := is_robot(c)
	var acc: Dictionary = looks["accent"] if looks.get("accent") is Dictionary else {}
	var cell := String(acc.get("cell", ""))
	if not cell.is_empty() and c.get_meta("athlete_accent", null) is Color and not (cells.get(cell) is Color):
		cells = cells.duplicate()
		cells[cell] = c.get_meta("athlete_accent")
	var look: Dictionary = c.get_meta("athlete_look", robot_look(c) if robot else look_of(c.person_id))
	var tex := palette_texture(pal, cells, look.get("skin", Color(SKINS[2])), [] if robot else SKIN_CELLS)
	var glow: ImageTexture = null
	if not cell.is_empty():
		var own := Color(String((pal.get("colours", {}) as Dictionary).get(cell, WHITE)))
		glow = glow_texture(pal, cell, cells[cell] if cells.get(cell) is Color else own)
	for m in materials(c, String(pal.get("material", "athlete"))):
		m.albedo_texture = tex
		if glow != null:
			_light(m, acc, glow)


## Lights a robot's palette with its glow picture: the picture adds its light (the bake's emission is black: the picture
## is the light).
static func _light(m: StandardMaterial3D, acc: Dictionary, glow: Texture2D) -> void:
	m.emission_enabled = true
	m.emission = Color.BLACK
	m.emission_operator = BaseMaterial3D.EMISSION_OP_ADD
	m.emission_energy_multiplier = float(acc.get("energy", 2.4))
	m.emission_texture = glow


## The kinds of material an athlete's surface is drawn with: `m`, OfficeCharacter's upgraded copy of one of the bake's
## materials, with what dress and wear_kit change but its colours and pictures. A robot's palette has its lights; a
## shirt is there twice, first in one colour (the club's: everybody comes in it), then with a picture (a match's, or one
## from the shop). `m` as it is for any other surface, and for anyone but an athlete. `looks`: the bake's (face.json), if
## it has them.
static func worn_materials(m: Material, looks: Variant) -> Array[Material]:
	var l: Dictionary = looks if looks is Dictionary else {}
	if l.is_empty() or bool(l.get("school", false)):
		return [m]
	var pal: Dictionary = l.get("palette", {})
	var acc: Dictionary = l["accent"] if l.get("accent") is Dictionary else {}
	if is_copy_of(m.resource_name, String(pal.get("material", "athlete"))):
		if not String(acc.get("cell", "")).is_empty():
			_light(m, acc, glow_texture(pal, String(acc["cell"]), Color(WHITE)))
	elif is_copy_of(m.resource_name, String((l.get("shirt", {}) as Dictionary).get("material", "shirt"))):
		var plain := m.duplicate() as StandardMaterial3D
		plain.albedo_texture = null
		return [plain, m]
	return [m]


## A robot's glow picture: the palette's size (`pal`: looks.palette), black but for one cell (its lights') in `col`.
## No mipmaps, as the palette picture.
static func glow_texture(pal: Dictionary, cell: String, col: Color) -> ImageTexture:
	var cols := maxi(int(pal.get("columns", 4)), 1)
	var px := maxi(int(pal.get("cell_px", 8)), 1)
	var size := maxi(int(pal.get("size_px", 32)), px)
	var img := Image.create(size, size, false, Image.FORMAT_RGBA8)
	img.fill(Color.BLACK)
	var k := (pal.get("cells", []) as Array).find(cell)
	if k >= 0:
		img.fill_rect(Rect2i((k % cols) * px, (k / cols) * px, px, px), col)
	return ImageTexture.create_from_image(img)


## The palette picture: each cell of the bake's palette (`looks.palette`: cells, columns, cell_px, size_px) in its
## colour, from `cells` (else the bake's own colour); the `skin` cell in `skin`, and the other cells in `bare` (the
## skin's: SKIN_CELLS; none on a robot, whose hands and wrists keep the bake's colours) in it too unless `cells` names
## them. No mipmaps: each part samples one cell.
static func palette_texture(pal: Dictionary, cells: Dictionary, skin: Color, bare: Array = SKIN_CELLS) -> ImageTexture:
	var names: Array = pal.get("cells", [])
	var cols := maxi(int(pal.get("columns", 4)), 1)
	var px := maxi(int(pal.get("cell_px", 8)), 1)
	var size := maxi(int(pal.get("size_px", 32)), px)
	var img := Image.create(size, size, false, Image.FORMAT_RGBA8)
	var base: Dictionary = pal.get("colours", {})
	for k in names.size():
		var cell := String(names[k])
		var col: Color = skin if cell == "skin" else (cells[cell] if cells.get(cell) is Color
			else (skin if cell in bare else Color(String(base.get(cell, WHITE)))))
		img.fill_rect(Rect2i((k % cols) * px, (k / cols) * px, px, px), col)
	return ImageTexture.create_from_image(img)


## The character's materials of one of the bake's materials (`name`, and the copies the bake made of it for each worn
## part: name_2, name_3, ...), as OfficeCharacter.upgrade_materials gave them to it: each the character's own.
static func materials(c: OfficeCharacter, name: String) -> Array[StandardMaterial3D]:
	var out: Array[StandardMaterial3D] = []
	if c.model == null:
		return out
	for mi: MeshInstance3D in c.model.find_children("*", "MeshInstance3D", true, false):
		for s in mi.get_surface_override_material_count():
			var m := mi.get_surface_override_material(s) as StandardMaterial3D
			if m != null and is_copy_of(m.resource_name, name) and not out.has(m):
				out.append(m)
	return out


## Whether a material's name is `name` or one of the bake's copies of it (name_2, name_3, ...).
static func is_copy_of(material_name: String, name: String) -> bool:
	if material_name == name:
		return true
	var tail := material_name.trim_prefix(name + "_")
	return tail != material_name and tail.is_valid_int()


## The athletes' lines for a place in a sport (warmup, clubhouse, stands; soccer or padel) or for a moment (laugh,
## doze, wake, leave): the pack's own (its characters' `lines`: "<sport>_<place>", else "<place>"); [] when the pack is not here.
## A sport world's people and bots say only these: never an office's line or a pet's.
static func lines(sport: String, place: String) -> Array:
	var out := []
	for d: Dictionary in PackIndex.manifest(PACK).get("cast", []):
		var own: Variant = d.get("lines", {})
		if not (own is Dictionary):
			continue
		var some: Variant = (own as Dictionary).get(sport + "_" + place, (own as Dictionary).get(place, []))
		for l: Variant in some if some is Array else []:
			var t := String(l).strip_edges().left(80) if l is String else ""
			if not t.is_empty() and not out.has(t):
				out.append(t)
	return out


## The athlete for an id (a person's or a bot's: cast_of), named `display`, made under `parent`: a person as the feed
## has them (their colour), with that name. Null without the athletes pack.
static func make(id: String, display: String, parent: Node3D) -> OfficeCharacter:
	var def := def_of(id)
	var dir := PackIndex.pack_dir(PACK)
	if def.is_empty() or dir.is_empty():
		return null
	var scene := AppQuit.load_now(dir.path_join(String(def["model"])), "PackedScene") as PackedScene
	if scene == null:
		return null
	var c := OfficeCharacter.new()
	parent.add_child(c)
	var packs := (Engine.get_main_loop() as SceneTree).root.get_node_or_null("Packs")
	var fp := Feed.person(id)
	var person: Dictionary = fp.duplicate(true) if not fp.is_empty() else {"id": id}
	var av: Dictionary = (person.get("avatar", {}) as Dictionary).duplicate() if person.get("avatar") is Dictionary else {}
	av["name"] = display
	av["cast"] = cast_of(id)
	person["name"] = display
	person["avatar"] = av
	if id.begins_with("bot:"):
		person["kind"] = "bot"
	if not c.setup(person, def, dir, scene, packs != null and bool(packs.call("downloaded", PACK))):
		c.queue_free()
		return null
	return c


## A padel player's stance while the ball is in play: an athlete's own (padel_ready), else the office's racket
## stance (pongready), else idle.
static func padel_stance(c: OfficeCharacter) -> String:
	for m: String in ["padel_ready", "pongready"]:
		if c.moves.has(m):
			return m
	return "idle"


## A padel player's run to the ball (`fast`: flat out): an athlete's own with the racket carried up in front
## (padel_jog, padel_sprint: the ready stance's arms, so a run fades into the stance or a stroke with the racket clear
## of the head), else a run without the racket's carry (jog, sprint), else the office's walk.
static func padel_run(c: OfficeCharacter, fast: bool) -> String:
	for m: String in (["padel_sprint", "sprint"] if fast else ["padel_jog", "jog"]):
		if c.moves.has(m):
			return m
	return "walk"


## The stroke a padel player plays for a hit (`kind`: serve, drive, lob, volley or smash; `side` > 0 when the ball is
## on their left, +X in their frame; 0 for a serve): an athlete's smash, volley, forehand (the ball on the racket's
## side, racket_side) or backhand; anyone else the office's quick forehand (pong) for every hit, as the office's game
## plays it (the office's smack is not a stroke: its wind-up alone is longer than a stroke). {act, secs, lead}: the act
## (do_act), its length, and how long before the hit it starts so the racket meets the ball on time.
static func padel_stroke(c: OfficeCharacter, kind: String, side: float) -> Dictionary:
	if is_athlete(c):
		var fore := side * racket_side(c) >= 0.0   # the ball on the racket's side (or a serve)
		var own := "smash" if kind == "smash" else ("volley" if kind == "volley" else ("forehand" if fore else "backhand"))
		if c.moves.has(own):
			var t: Array = PADEL_STROKES[own]
			return {"act": own, "secs": float(t[0]), "lead": float(t[1])}
	var pong: Array = OFFICE_STROKES["pong"]
	return {"act": "pong", "secs": float(pong[0]), "lead": float(pong[1])}


## The lead of `c`'s quickest stroke (padel_stroke: an athlete's volley, else the pong), the seconds from a stroke's
## start to the ball: a cross-fade into a stroke this long is over by the hit, whichever stroke it is, so the clip is
## its pose alone when it meets the ball (the club: ClubMatch.fit_fade; the padel game, at a stroke's pace: PadelView).
static func quickest_lead(c: OfficeCharacter) -> float:
	var lead := INF
	for kind: String in ["drive", "volley", "smash"]:
		for side: float in [1.0, -1.0]:
			lead = minf(lead, float(padel_stroke(c, kind, side)["lead"]))
	return lead


## The bone that holds `c`'s padel racket, as its bake says (face.json `racketHand`, the one declaration the kit also
## mirrors the racket moves by: rig/moves.mjs RACKET_MOVES): "right" is the prop arm's hand ("cards": the athletes'),
## else the free hand ("hand", the left: the office's bots and their pong).
static func racket_bone(c: OfficeCharacter) -> String:
	return "cards" if c != null and String(c.info.get("racketHand", "")) == "right" else "hand"


## The side of `c`'s racket hand in their own frame: -1 for the right (-X: an athlete's), 1 for the left (+X).
static func racket_side(c: OfficeCharacter) -> float:
	return -1.0 if racket_bone(c) == "cards" else 1.0


## Where `c`'s racket head is when its stroke `act` meets the ball, in its own frame (RACKET_REACH, by its cast); for a
## cast not listed, the office's pong is about the bots' (PONG_REACH) and another stroke has none (null).
static func racket_reach(c: OfficeCharacter, act: String) -> Variant:
	var own: Variant = (RACKET_REACH.get(c.cast_ref(), {}) as Dictionary).get(act)
	if own != null:
		return own
	return PONG_REACH if act == "pong" else null


## The highest point of the hair style worn (face.json items: top_m), or 0 without one.
static func _top_of(c: OfficeCharacter, node: String) -> float:
	for it: Variant in c.info.get("items", []):
		if it is Dictionary and String((it as Dictionary).get("node", "")) == node:
			return float((it as Dictionary).get("top_m", 0.0))
	return 0.0


## A number 0..n-1 from the id and a salt: the same every time, on every platform. MD5, not String.hash: that one's
## remainders by small numbers depend on the last characters only (p000 to p031 would all get one skin tone).
static func _pick(id: String, salt: String, n: int) -> int:
	return (id + "#" + salt).md5_text().left(8).hex_to_int() % maxi(n, 1)


static func _weighted_i(id: String, salt: String, weights: Array) -> int:
	var total := 0
	for w: int in weights:
		total += w
	var r := _pick(id, salt, total)
	for i in weights.size():
		r -= int(weights[i])
		if r < 0:
			return i
	return weights.size() - 1


static func _weighted(id: String, salt: String, weights: Dictionary) -> String:
	var keys := weights.keys()
	var w := []
	for k: Variant in keys:
		w.append(int(weights[k]))
	return String(keys[_weighted_i(id, salt, w)])
