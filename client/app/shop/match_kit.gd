class_name MatchKit
extends RefCounted
## What a player wears in a match (spec/docs/packs.md "Worn in a match"; spec/docs/matches.md): the team's shirt
## (plain, in the side's colour, a second colour that stands out on it, the player's number), and their own sport
## gear for the match's sport (shoes, gloves or bands, a headband or shades). The player in goal wears a keeper's
## shirt, and keeper's gloves (their own, or plain ones). Everything else is off for the match and comes back after.
## Bots wear the team's shirt and nothing of their own (pass them an empty `worn`). An athlete (Athletes) wears the
## kit as their own clothes: the shirt painted on their body's shirt with their name over the number, shorts and socks
## in the side's colours, gloves in their hands' colours.

## The keepers' shirts: two different ones of these, each far from both sides' colours (keeper_colours).
const KEEPER_COLOURS := ["#e8e337", "#3fcf6f", "#f08a2c", "#1d2433", "#ff7ac6", "#7bdff2"]
const LIGHT_SECOND := "#1d2433"   ## the second colour on a light shirt
const DARK_SECOND := "#ffffff"    ## and on a dark one
const GEAR := ["feet", "hands", "hat"]
const OFF := ["back", "outfit", "aura", "neck", "smack"]
const FAR := 0.25                 ## colours this far apart (0 to 1) tell apart on the pitch


## Each player's shirt number: {player id: number}. `players`: one side's players in the matches feed's order, each
## {id, role (gk for the keeper), bot}; `worn`: person id → what they wear in the world (slot → catalogue item id);
## `catalog`: item id → catalogue entry (with its pack ref in "item"). A person keeps their own shirt's number when
## nobody before them has it (1 only in goal); the keeper has 1 unless their own shirt gives them another; everyone
## else, bots too, gets the smallest free number from 2 up, in order.
static func numbers(players: Array, worn: Dictionary, catalog: Dictionary) -> Dictionary:
	var out := {}
	var taken := {}
	for p: Dictionary in players:
		var id := String(p.get("id", ""))
		if bool(p.get("bot", false)) or id.begins_with("bot:"):
			continue
		var n := own_number(worn.get(id, {}), catalog)
		if n < 0 or taken.has(n) or (n == 1 and not is_keeper(p)):
			continue
		out[id] = n
		taken[n] = true
	for p: Dictionary in players:
		var id := String(p.get("id", ""))
		if not out.has(id) and is_keeper(p) and not taken.has(1):
			out[id] = 1
			taken[1] = true
	for p: Dictionary in players:
		var id := String(p.get("id", ""))
		if out.has(id):
			continue
		var n := 2
		while taken.has(n):
			n += 1
		out[id] = n
		taken[n] = true
	return out


static func is_keeper(p: Dictionary) -> bool:
	return String(p.get("role", "")) == "gk"


## The number on the shirt a person wears in the world (-1 without one).
static func own_number(worn: Variant, catalog: Dictionary) -> int:
	if not (worn is Dictionary):
		return -1
	var id := String((worn as Dictionary).get("shirt", ""))
	if id.is_empty():
		return -1
	var shirt: Variant = ItemArt.pack_item(String((catalog.get(id, {}) as Dictionary).get("item", ""))).get("shirt")
	if not (shirt is Dictionary) or not (shirt as Dictionary).has("number"):
		return -1
	return clampi(int((shirt as Dictionary)["number"]), 0, 99)


## The two keepers' shirt colours for a match between these sides, [the home side's keeper's, the away side's]: two
## different ones of KEEPER_COLOURS, each far from both sides' colours (the home keeper the first that is, the away
## keeper the next; without one far enough, the farthest of those left). Two colours tell the keepers apart in a replay.
static func keeper_colours(home: Color, away: Color) -> Array[Color]:
	var out: Array[Color] = []
	for k in 2:
		var best := Color.WHITE
		var best_d := -1.0
		for h: String in KEEPER_COLOURS:
			var c := Color(h)
			if out.any(func(o: Color) -> bool: return o.is_equal_approx(c)):
				continue
			var d := minf(distance(c, home), distance(c, away))
			if d >= FAR:
				best = c
				break
			if d > best_d:
				best = c
				best_d = d
		out.append(best)
	return out


## How far apart two colours look, 0 to 1 (the weighted "redmean" distance).
static func distance(a: Color, b: Color) -> float:
	var r := (a.r + b.r) * 0.5
	var dr := a.r - b.r
	var dg := a.g - b.g
	var db := a.b - b.b
	return sqrt((2.0 + r) * dr * dr + 4.0 * dg * dg + (3.0 - r) * db * db) / 3.0


## A colour that stands out on a shirt of this colour.
static func second_for(c: Color) -> Color:
	return Color(LIGHT_SECOND) if c.get_luminance() > 0.5 else Color(DARK_SECOND)


## The team shirt's look (as a shirt item's `shirt`): kit {colour (the side's), against (the other side's), side (0
## home, 1 away), number, keeper, name (the player's, for the back: ShirtArt.shirt_name)}.
static func shirt_look(kit: Dictionary) -> Dictionary:
	var colour := _colour(kit.get("colour"), Color("d64541"))
	if bool(kit.get("keeper", false)):
		var against := _colour(kit.get("against"), colour)
		var away := int(kit.get("side", 0)) == 1
		colour = keeper_colours(against if away else colour, colour if away else against)[1 if away else 0]
	var second := second_for(colour)
	var out := {"pattern": "plain", "colours": ["#" + colour.to_html(false), "#" + second.to_html(false), "#" + second.to_html(false)],
		"number": clampi(int(kit.get("number", 0)), 0, 99)}
	var nm := ShirtArt.shirt_name(String(kit.get("name", ""))) if kit.get("name") is String else ""
	if not nm.is_empty():
		out["name"] = nm
	return out


## The player's own gear for the match: slot → catalogue item id, from what they wear (the items whose `themes`
## name the sport, in the gear slots; keeper's gloves only in goal, and in goal only keeper's gloves: a keeper in
## wristbands gets the plain gloves).
static func gear(worn: Dictionary, catalog: Dictionary, sport: String, keeper: bool) -> Dictionary:
	var out := {}
	for slot: String in GEAR:
		var id := String(worn.get(slot, ""))
		var it: Dictionary = catalog.get(id, {})
		if id.is_empty() or it.is_empty():
			continue
		var themes: Variant = it.get("themes", ItemArt.pack_item(String(it.get("item", ""))).get("themes", []))
		if not (themes is Array) or not (themes as Array).has(sport):
			continue
		var pack := ItemArt.pack_item(String(it.get("item", "")))
		if slot == "hands" and bool(pack.get("keeper", it.get("keeper", false))) != keeper:
			continue
		out[slot] = id
	return out


## Dresses a player for the match: kit {colour, against, side, number, keeper, sport}; `worn`: what they wear in the
## world (empty for a bot); `catalog`: item id → catalogue entry.
static func dress(c: OfficeCharacter, worn: Dictionary, catalog: Dictionary, kit: Dictionary) -> void:
	if c == null:
		return
	var keeper := bool(kit.get("keeper", false))
	var look := shirt_look(kit)
	var athlete := Athletes.is_athlete(c)
	if athlete:   # their own clothes in the team's colours (the slot names the kit; nothing is made over the body)
		Athletes.wear_match(c, look)
		Wear.put_made(c, "shirt", "match:" + JSON.stringify(look), func() -> Node3D: return null)
	else:
		Wear.put_made(c, "shirt", "match:" + JSON.stringify(look), func() -> Node3D: return ShirtArt.make(c, look))
	var own := gear(worn, catalog, String(kit.get("sport", "soccer")), keeper)
	for slot: String in GEAR:
		if slot == "hands" and keeper and not own.has("hands"):
			var cols: Array = look["colours"]
			if athlete:
				Athletes.wear_hands(c, Color(String(cols[0])), Color(String(cols[1])))
				Wear.put_made(c, "hands", "match:gloves:" + String(cols[0]), func() -> Node3D: return null)
				continue
			Wear.put_made(c, "hands", "match:gloves:" + String(cols[0]),
				func() -> Node3D: return plain_gloves(c, Color(String(cols[0])), Color(String(cols[1]))))
			continue
		var id := String(own.get(slot, ""))
		Wear.put(c, slot, String((catalog.get(id, {}) as Dictionary).get("item", "")))
	for slot: String in OFF:
		Wear.put(c, slot, "")


## Puts a player's own things back after the match (an athlete's club kit first).
static func undress(c: OfficeCharacter, worn: Dictionary, catalog: Dictionary) -> void:
	if c == null:
		return
	Athletes.wear_club(c)
	Wear.dress(c, worn, catalog, Wear.SLOTS)


## Plain keeper's gloves in the keeper's shirt's colours, fitted to the hands: a padded mitt over each hand ball and a
## cuff (null when the body cannot be read).
static func plain_gloves(c: OfficeCharacter, colour: Color, cuff_colour: Color) -> Node3D:
	var s := BodyShape.of(c)
	if s == null:
		return null
	var mitt := StandardMaterial3D.new()
	mitt.albedo_color = colour
	mitt.roughness = 0.6
	var cuff_m := StandardMaterial3D.new()
	cuff_m.albedo_color = cuff_colour
	cuff_m.roughness = 0.8
	var holder := Node3D.new()
	holder.name = "Worn_hands"
	c.skeleton.add_child(holder)
	for side: int in [1, -1]:
		var box: AABB = s.hand[side]
		if box.size == Vector3.ZERO:
			continue
		var glove := Node3D.new()
		var ball := MeshInstance3D.new()
		var sm := SphereMesh.new()
		sm.radius = 0.5
		sm.height = 1.0
		sm.radial_segments = 24
		sm.rings = 12
		ball.mesh = sm
		ball.material_override = mitt
		ball.scale = box.size * 1.16 + Vector3(0.012, 0.012, 0.012)
		glove.add_child(ball)
		var cuff := MeshInstance3D.new()
		var cy := CylinderMesh.new()
		cy.top_radius = 0.5
		cy.bottom_radius = 0.5
		cy.height = 1.0
		cy.radial_segments = 20
		cuff.mesh = cy
		cuff.material_override = cuff_m
		cuff.rotation.z = PI * 0.5
		var r := maxf(box.size.y, box.size.z) * 0.78
		cuff.scale = Vector3(r, 0.05, r)
		cuff.position = Vector3(-side * box.size.x * 0.5, 0.0, 0.0)
		glove.add_child(cuff)
		# without the bone, _on_bone frees the glove
		Wear._on_bone(c, String(BodyShape.LOWER_BONE[side]), glove, Transform3D(Basis.IDENTITY, box.get_center()), holder)
	if holder.get_child_count() == 0:
		holder.free()
		return null
	return holder


static func _colour(v: Variant, fallback: Color) -> Color:
	if v is Color:
		return v
	if v is String and Color.html_is_valid(String(v)):
		return Color(String(v))
	return fallback
