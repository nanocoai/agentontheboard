class_name ShirtArt
extends RefCounted
## A football shirt drawn on the wearer's own body (spec/docs/packs.md "Sport gear"): the body's surface from just above
## its bottom up to the shoulders (lower under the face at the front), pushed out a little, with short sleeves on the
## arms; a collar and cuffs in the second colour; the pattern, the number big on the back and small on the front and a
## crest painted on. It moves with the body (the same bones and skin), so it fits any character with a skinned body.
## The look is the shirt item's `shirt`: {pattern, colours: [main, second, number?], number}. The digits are the item
## kit's block digits (packs/tools/item-kit/items/_lib/digits.mjs), so the shop's picture has the same number. A
## match's shirt may also carry the player's name (`name`): in capitals over the back number, in the UI's bold font.

const OFF := 0.007            ## how far the shirt stands off the body (metres)
const COLLAR := 0.024         ## the collar's width
const SLEEVE := 0.11          ## a sleeve's length past the body
const CUFF := 0.024
const TEX := Vector2i(512, 256)
const TEXTURES_KEPT := 24     ## shirt pictures kept to reuse, the newest (one in use stays with its shirt)
const CREST := Color("f0c14b")
## The block digits: a cell 5 wide and 9 tall, strokes 1.7 thick, digits 1.1 apart; "1" is one bar with a flag.
const DW := 5.0
const DH := 9.0
const DS := 1.7
const DGAP := 1.1
const PATTERNS := ["plain", "stripes", "hoops", "sash", "halves"]
const NAME_MAX := 12          ## letters of a name on the back, at most
const NAME_H := 0.042         ## the name's capitals' height (metres)
const NAME_GAP := 0.02        ## from the name's foot to the number's top
const NAME_W := 0.3           ## the widest a name gets across the back (metres): a longer one is narrowed
## The trims surface's pieces, in order (the body is the other surface); in shell(), piece 0 is the body and piece
## i + 1 is TRIMS[i].
const TRIMS := ["collar", "sleeve_p", "sleeve_n", "cuff_p", "cuff_n"]
enum { BODY, COLLAR_P, SLEEVE_P, SLEEVE_N, CUFF_P, CUFF_N }
## Composing a letter and a combining accent into one (Unicode's canonical compositions of Latin, Greek and Cyrillic
## letters, as NFC makes them): for each accent, pairs of the letter and the composed letter. Made from Python's
## unicodedata (Unicode 16).
const COMPOSE := {
	0x0300: "AÀEÈIÌOÒUÙaàeèiìoòuùÜǛüǜNǸnǹЕЀИЍеѐиѝĒḔēḕŌṐōṑWẀwẁÂẦâầĂẰăằÊỀêềÔỒôồƠỜơờƯỪưừYỲyỳ",
	0x0301: "AÁEÉIÍOÓUÚYÝaáeéiíoóuúyýCĆcćLĹlĺNŃnńRŔrŕSŚsśZŹzźÜǗüǘGǴgǵÅǺåǻÆǼæǽØǾøǿΑΆΕΈΗΉΙΊΟΌΥΎΩΏϊΐαάεέηήιίϋΰοόυύωώГЃ"
		+ "КЌгѓкќÇḈçḉĒḖēḗÏḮïḯKḰkḱMḾmḿÕṌõṍŌṒōṓPṔpṕŨṸũṹWẂwẃÂẤâấĂẮăắÊẾêếÔỐôốƠỚơớƯỨưứ",
	0x0302: "AÂEÊIÎOÔUÛaâeêiîoôuûCĈcĉGĜgĝHĤhĥJĴjĵSŜsŝWŴwŵYŶyŷZẐzẑẠẬạậẸỆẹệỌỘọộ",
	0x0303: "AÃNÑOÕaãnñoõIĨiĩUŨuũVṼvṽÂẪâẫĂẴăẵEẼeẽÊỄêễÔỖôỗƠỠơỡƯỮưữYỸyỹ",
	0x0304: "AĀaāEĒeēIĪiīOŌoōUŪuūÜǕüǖÄǞäǟȦǠȧǡÆǢæǣǪǬǫǭÖȪöȫÕȬõȭȮȰȯȱYȲyȳИӢиӣУӮуӯGḠgḡḶḸḷḹṚṜṛṝ",
	0x0306: "AĂaăEĔeĕGĞgğIĬiĭOŎoŏUŬuŭУЎИЙийуўЖӁжӂАӐаӑЕӖеӗȨḜȩḝẠẶạặ",
	0x0307: "CĊcċEĖeėGĠgġIİZŻzżAȦaȧOȮoȯBḂbḃDḊdḋFḞfḟHḢhḣMṀmṁNṄnṅPṖpṗRṘrṙSṠsṡŚṤśṥŠṦšṧṢṨṣṩTṪtṫWẆwẇXẊxẋYẎyẏſẛ",
	0x0308: "AÄEËIÏOÖUÜaäeëiïoöuüyÿYŸΙΪΥΫιϊυϋЕЁІЇеёіїАӒаӓӘӚәӛЖӜжӝЗӞзӟИӤиӥОӦоӧӨӪөӫЭӬэӭУӰуӱЧӴчӵЫӸыӹHḦhḧÕṎõṏŪṺūṻWẄwẅXẌ"
		+ "xẍtẗ",
	0x0309: "AẢaảÂẨâẩĂẲăẳEẺeẻÊỂêểIỈiỉOỎoỏÔỔôổƠỞơởUỦuủƯỬưửYỶyỷ",
	0x030A: "AÅaåUŮuůwẘyẙ",
	0x030B: "OŐoőUŰuűУӲуӳ",
	0x030C: "CČcčDĎdďEĚeěLĽlľNŇnňRŘrřSŠsšTŤtťZŽzžAǍaǎIǏiǐOǑoǒUǓuǔÜǙüǚGǦgǧKǨkǩƷǮʒǯjǰHȞhȟ",
	0x030F: "AȀaȁEȄeȅIȈiȉOȌoȍRȐrȑUȔuȕѴѶѵѷ",
	0x0311: "AȂaȃEȆeȇIȊiȋOȎoȏRȒrȓUȖuȗ",
	0x031B: "OƠoơUƯuư",
	0x0323: "BḄbḅDḌdḍHḤhḥKḲkḳLḶlḷMṂmṃNṆnṇRṚrṛSṢsṣTṬtṭVṾvṿWẈwẉZẒzẓAẠaạEẸeẹIỊiịOỌoọƠỢơợUỤuụƯỰưựYỴyỵ",
	0x0324: "UṲuṳ",
	0x0325: "AḀaḁ",
	0x0326: "SȘsșTȚtț",
	0x0327: "CÇcçGĢgģKĶkķLĻlļNŅnņRŖrŗSŞsşTŢtţEȨeȩDḐdḑHḨhḩ",
	0x0328: "AĄaąEĘeęIĮiįUŲuųOǪoǫ",
	0x032D: "DḒdḓEḘeḙLḼlḽNṊnṋTṰtṱUṶuṷ",
	0x032E: "HḪhḫ",
	0x0330: "EḚeḛIḬiḭUṴuṵ",
	0x0331: "BḆbḇDḎdḏKḴkḵLḺlḻNṈnṉRṞrṟTṮtṯZẔzẕhẖ",
}

const MARKS := ["'", "’", ".", "-"]   ## the marks a name on a shirt keeps (shirt_name)
## Spaces besides the plain one that end a name's first word (no-break, the thin ones, the ideographic one).
const SPACES := [0x00A0, 0x1680, 0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200A,
	0x202F, 0x205F, 0x3000]

static var _textures := {}
static var _composed := {}   ## COMPOSE as letter + accent -> the composed letter (made on first use)


## The bars of one digit: [x, y, w, h] in cell units, y up from the baseline.
static func digit_rects(ch: String) -> Array:
	if ch == "1":
		return [[1.9, 0.0, DS, DH], [0.5, DH - DS, 1.6, DS]]
	var m := (DH - DS) / 2.0
	var bar := {"a": [0.0, DH - DS, DW, DS], "b": [DW - DS, m, DS, DH - m], "c": [DW - DS, 0.0, DS, m + DS],
		"d": [0.0, 0.0, DW, DS], "e": [0.0, 0.0, DS, m + DS], "f": [0.0, m, DS, DH - m], "g": [0.0, m, DW, DS]}
	var on := {"0": "abcdef", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgedc", "7": "abc",
		"8": "abcdefg", "9": "abcdfg"}
	var out := []
	for b in String(on.get(ch, "")):
		out.append(bar[b])
	return out


## A whole number's bars, centred on x = 0 with the baseline at y = 0: {rects, width}.
static func number_rects(n: int) -> Dictionary:
	var s := str(clampi(n, 0, 99))
	var width := s.length() * DW + (s.length() - 1) * DGAP
	var rects := []
	for i in s.length():
		var x0 := -width / 2.0 + i * (DW + DGAP)
		for r: Array in digit_rects(s[i]):
			rects.append([x0 + float(r[0]), float(r[1]), float(r[2]), float(r[3])])
	return {"rects": rects, "width": width}


## A look made safe: a known pattern, two or three colours, a number 0 to 99.
static func look_of(v: Variant) -> Dictionary:
	var d: Dictionary = v if v is Dictionary else {}
	var cols: Array = []
	for c: Variant in d.get("colours", []):
		if c is String and Color.html_is_valid(String(c)):
			cols.append(String(c))
	while cols.size() < 2:
		cols.append(["#d64541", "#ffffff"][cols.size()])
	var pattern := String(d.get("pattern", "plain"))
	var out := {"pattern": pattern if pattern in PATTERNS else "plain", "colours": cols.slice(0, 3),
		"number": clampi(int(d.get("number", 0)), 0, 99)}
	var nm := shirt_name(String(d.get("name", ""))) if d.get("name") is String else ""
	if not nm.is_empty():
		out["name"] = nm
	return out


## A name as the back of a shirt shows it: the first word of the display name, in capitals (a ß as SS), its accents
## composed (a "José" typed as an e and an accent is JOSÉ), without emoji or symbols: letters of any script with their
## marks, digits, apostrophes, dots and hyphens (not first, and a hyphen or an apostrophe never last: a long name is
## cut at NAME_MAX letters, and "MAXIMILIANO-JOSÉ" is MAXIMILIANO); "" when none is left. Whether the fonts can draw
## it is the picture's question (name_mask).
static func shirt_name(display: String) -> String:
	var ts := TextServerManager.get_primary_interface()
	var src := compose(display)
	var word := ""
	var start := 0
	for end: int in ts.string_get_character_breaks(src):   # each letter with its marks (a grapheme)
		var g := src.substr(start, end - start)
		start = end
		var u := g.unicode_at(0)
		if g.strip_edges().is_empty() or u in SPACES:
			if word.is_empty():
				continue
			break   # the first word only
		if g in MARKS:
			if not word.is_empty():
				word += g
		elif (u >= 48 and u <= 57) or ts.is_valid_letter(u):
			word += g
	var up := ts.string_to_upper(word)   # the full mapping: ß is SS
	var out := ""
	var n := 0
	start = 0
	for end: int in ts.string_get_character_breaks(up):
		if n == NAME_MAX:
			break
		out += up.substr(start, end - start)
		start = end
		n += 1
	while not out.is_empty() and out.right(1) in ["-", "'", "’"]:
		out = out.left(-1)
	return out


## The text with each letter and the combining accent after it as one composed letter, where Unicode has one (COMPOSE:
## Latin, Greek and Cyrillic; NFC for those). Others stay as they are.
static func compose(text: String) -> String:
	if _composed.is_empty():
		for mark: int in COMPOSE:
			var pairs := String(COMPOSE[mark])
			for i in range(0, pairs.length() - 1, 2):
				_composed[pairs[i] + String.chr(mark)] = pairs[i + 1]
	var out := ""
	for ch in text:
		if not out.is_empty() and _composed.has(out.right(1) + ch):
			out = out.left(-1) + String(_composed[out.right(1) + ch])
		else:
			out += ch
	return out


## The colour of the panel behind the back number on a busy pattern (stripes, hoops): the main colour when the number
## is in the second colour, else the second (the shop's picture does the same).
static func panel_colour(look: Dictionary) -> Color:
	var cols: Array = look["colours"]
	var number := Color(String(cols[2] if cols.size() > 2 else cols[1]))
	return Color(String(cols[0])) if number.is_equal_approx(Color(String(cols[1]))) else Color(String(cols[1]))


## Puts the shirt on a character: a node under its skeleton holding a shell for each skinned mesh. Null when the
## body cannot be read.
static func make(c: OfficeCharacter, shirt: Variant) -> Node3D:
	var s := BodyShape.of(c)
	if s == null:
		return null
	var look := look_of(shirt)
	var sh := shell(s)
	var cols: Array = look["colours"]
	var c1 := Color(String(cols[0]))
	var c2 := Color(String(cols[1]))
	var halves := String(look["pattern"]) == "halves"
	var trim_colour := {"collar": c2, "sleeve_p": c1, "sleeve_n": c2 if halves else c1, "cuff_p": c2, "cuff_n": c1 if halves else c2}
	var body_mat := StandardMaterial3D.new()
	body_mat.albedo_texture = texture(look, sh["metrics"])
	body_mat.roughness = 0.82
	body_mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	var trim_mat := StandardMaterial3D.new()
	trim_mat.vertex_color_use_as_albedo = true
	trim_mat.vertex_color_is_srgb = true
	trim_mat.roughness = 0.82
	var holder := Node3D.new()
	holder.name = "Shirt"
	var meshes := []
	for i in s.parts.size():
		var part: Dictionary = s.parts[i]
		var src := c.model.get_node_or_null(part["path"]) as MeshInstance3D
		var pieces: Dictionary = (sh["parts"] as Array)[i]
		if src == null:
			continue
		var mesh := ArrayMesh.new()
		var per := int(part["per"])
		var flags := Mesh.ARRAY_FLAG_USE_8_BONE_WEIGHTS if per == 8 else 0
		var body: Dictionary = pieces["body"]
		if not (body["pos"] as PackedVector3Array).is_empty():
			mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, _arrays(body, per), [], {}, flags)
			mesh.surface_set_material(mesh.get_surface_count() - 1, body_mat)
		# the trims in one surface, each piece in its colour (packed arrays are filled here and put in the dictionary
		# after: one taken out of a dictionary and appended to is a copy)
		var t_pos := PackedVector3Array()
		var t_nrm := PackedVector3Array()
		var t_bones := PackedInt32Array()
		var t_wts := PackedFloat32Array()
		var t_col := PackedColorArray()
		for k: String in TRIMS:
			var p: Dictionary = pieces[k]
			var p_pos: PackedVector3Array = p["pos"]
			t_pos.append_array(p_pos)
			t_nrm.append_array(p["nrm"])
			t_bones.append_array(p["bones"])
			t_wts.append_array(p["weights"])
			for j in p_pos.size():
				t_col.append(trim_colour[k])
		var trims := {"pos": t_pos, "nrm": t_nrm, "bones": t_bones, "weights": t_wts, "colour": t_col}
		if not t_pos.is_empty():
			mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, _arrays(trims, per), [], {}, flags)
			mesh.surface_set_material(mesh.get_surface_count() - 1, trim_mat)
		if mesh.get_surface_count() == 0:
			continue
		var mi := MeshInstance3D.new()
		mi.name = "Shell%d" % i
		mi.mesh = mesh
		mi.skin = src.skin
		mi.transform = src.transform
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF   # the body under the shell casts the shadow
		holder.add_child(mi)
		meshes.append(mi)
	if meshes.is_empty():
		holder.free()
		return null
	c.skeleton.add_child(holder)
	for mi: MeshInstance3D in meshes:
		mi.skeleton = mi.get_path_to(c.skeleton)
	return holder


static func _arrays(p: Dictionary, per: int) -> Array:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = p["pos"]
	a[Mesh.ARRAY_NORMAL] = p["nrm"]
	if p.has("uv"):
		a[Mesh.ARRAY_TEX_UV] = p["uv"]
	if p.has("colour"):
		a[Mesh.ARRAY_COLOR] = p["colour"]
	a[Mesh.ARRAY_BONES] = p["bones"]
	a[Mesh.ARRAY_WEIGHTS] = p["weights"]
	assert((p["bones"] as PackedInt32Array).size() == (p["pos"] as PackedVector3Array).size() * per)
	return a


# --- the shell: the body's surface where the shirt goes ------------------------------------------------------------

## Where the shirt is on this body (metres, the model's frame): {hem, top, face_top (the shirt's top at the front, under
## the face), face_x (the half-width of the cut there), arm (side -> the body's half-width where the arm comes out)}.
static func region(s: BodyShape) -> Dictionary:
	var hem := s.lo + 0.035
	var arm_top := maxf((s.upper[1] as AABB).end.y, (s.upper[-1] as AABB).end.y)
	var top := minf(arm_top + 0.06, s.top - 0.12)
	if arm_top <= hem:
		top = lerpf(hem, s.top, 0.45)
	var face_x := 0.0
	var face_top := top
	if s.has_face():
		face_x = maxf(absf(s.face.position.x), absf(s.face.end.x)) + 0.035
		face_top = clampf(s.face.position.y - 0.015, hem + 0.1, top)
	var arm_y := ((s.upper[1] as AABB).position.y + (s.upper[1] as AABB).end.y) * 0.5
	var arm := {}
	var sec: PackedVector2Array = s.section(arm_y)["pts"]
	for side: int in [1, -1]:
		var w := 0.0
		for q in sec:
			w = maxf(w, q.x * side)
		arm[side] = w
	return {"hem": hem, "top": top, "face_top": face_top, "face_x": face_x, "arm": arm}


## The shirt's pieces on this body, made once and kept on the shape: {metrics, parts: per skinned mesh {body, collar,
## sleeve_p, sleeve_n, cuff_p, cuff_n}}, each piece {pos (the mesh's frame, pushed out), nrm, bones, weights}, the body
## piece with its uv (u round from the front, 0.25 at +X; v up from the hem).
static func shell(s: BodyShape) -> Dictionary:
	if s.shirt_cache.has("shell"):
		return s.shirt_cache["shell"]
	var r := region(s)
	var hem := float(r["hem"])
	var top := float(r["top"])
	var fy := float(r["face_top"])
	var fx := float(r["face_x"]) if float(r["face_top"]) < top - 0.001 else 0.0
	# the planes the torso is cut along: [axis, value]
	var pl_axis := PackedInt32Array([1, 1, 1])
	var pl_val := PackedFloat64Array([hem, top, top - COLLAR])
	if fx > 0.0:
		pl_axis.append_array([1, 1, 0, 0, 0, 0, 2])
		pl_val.append_array([fy, fy - COLLAR, fx, -fx, fx + COLLAR, -fx - COLLAR, 0.0])
	var parts := []
	for part: Dictionary in s.parts:
		var pos: PackedVector3Array = part["pos"]
		var nrm: PackedVector3Array = part["nrm"]
		var grp: PackedByteArray = part["group"]
		var tris: PackedInt32Array = part["tris"]
		var acc: Array[Piece] = []
		for k in TRIMS.size() + 1:
			acc.append(Piece.new())
		for i in range(0, tris.size(), 3):
			var ia := tris[i]
			var ib := tris[i + 1]
			var ic := tris[i + 2]
			var g := grp[ia]
			if g != grp[ib] or g != grp[ic] or g == BodyShape.OTHER or g == BodyShape.LEG_P or g == BodyShape.LEG_N:
				continue
			var a := pos[ia]
			var b := pos[ib]
			var c := pos[ic]
			var mn := a.min(b).min(c)
			var mx := a.max(b).max(c)
			var cuts := []
			if g == BodyShape.TORSO:
				if mx.y < hem or mn.y > top:
					continue
				for j in pl_axis.size():
					var ax := pl_axis[j]
					if mn[ax] < pl_val[j] and mx[ax] > pl_val[j]:
						cuts.append([ax, pl_val[j]])
				if cuts.is_empty():
					var k := _torso_cell((a + b + c) / 3.0, hem, top, fx, fy)
					if k >= 0:
						acc[k].tri(a, nrm[ia], ia, b, nrm[ib], ib, c, nrm[ic], ic)
					continue
				for poly: Array in _split([[a, nrm[ia], ia], [b, nrm[ib], ib], [c, nrm[ic], ic]], cuts):
					var k := _torso_cell(_centre(poly), hem, top, fx, fy)
					if k >= 0:
						acc[k].poly(poly)
			else:
				var side := 1 if g == BodyShape.UPPER_P or g == BodyShape.LOWER_P else -1
				var x0 := float(r["arm"][side]) - 0.03
				var x2 := float(r["arm"][side]) + SLEEVE
				var x1 := x2 - CUFF
				if maxf(mn.x * side, mx.x * side) < x0 or minf(mn.x * side, mx.x * side) > x2:
					continue
				var sleeve := SLEEVE_P if side > 0 else SLEEVE_N
				var cuff := CUFF_P if side > 0 else CUFF_N
				for xv: float in [x0 * side, x1 * side, x2 * side]:
					if mn.x < xv and mx.x > xv:
						cuts.append([0, xv])
				if cuts.is_empty():
					var x := (a.x + b.x + c.x) / 3.0 * side
					if x >= x0 and x <= x2:
						acc[cuff if x > x1 else sleeve].tri(a, nrm[ia], ia, b, nrm[ib], ib, c, nrm[ic], ic)
					continue
				for poly: Array in _split([[a, nrm[ia], ia], [b, nrm[ib], ib], [c, nrm[ic], ic]], cuts):
					var x := _centre(poly).x * side
					if x >= x0 and x <= x2:
						acc[cuff if x > x1 else sleeve].poly(poly)
		var pieces := {"body": _piece(acc[BODY], part, r, true)}
		for k in TRIMS.size():
			pieces[TRIMS[k]] = _piece(acc[k + 1], part, r, false)
		parts.append(pieces)
	var res := {"metrics": _metrics(s, r), "parts": parts}
	s.shirt_cache["shell"] = res
	return res


## A piece's triangles as they are found: each corner's position and normal (the model's frame) and the body vertex
## whose bones it takes.
class Piece:
	var p := PackedVector3Array()
	var n := PackedVector3Array()
	var src := PackedInt32Array()

	func tri(pa: Vector3, na: Vector3, sa: int, pb: Vector3, nb: Vector3, sb: int, pc: Vector3, nc: Vector3, sc: int) -> void:
		p.append(pa)
		p.append(pb)
		p.append(pc)
		n.append(na)
		n.append(nb)
		n.append(nc)
		src.append(sa)
		src.append(sb)
		src.append(sc)

	## A cut polygon ([[position, normal, source vertex], ...]), as a fan of triangles.
	func poly(v: Array) -> void:
		for i in range(1, v.size() - 1):
			tri(v[0][0], v[0][1], v[0][2], v[i][0], v[i][1], v[i][2], v[i + 1][0], v[i + 1][1], v[i + 1][2])


## Which piece a bit of the torso belongs to (BODY, COLLAR_P, or -1 for none): under the face at the front the shirt
## stops lower, with the collar along that edge and up its sides; elsewhere the collar is along the top.
static func _torso_cell(p: Vector3, hem: float, top: float, fx: float, fy: float) -> int:
	if p.y < hem or p.y > top:
		return -1
	if fx > 0.0 and p.z > 0.0:
		var ax := absf(p.x)
		if ax < fx:
			if p.y > fy:
				return -1
			return COLLAR_P if p.y > fy - COLLAR else BODY
		if ax < fx + COLLAR and p.y > fy - COLLAR:
			return COLLAR_P
	return COLLAR_P if p.y > top - COLLAR else BODY


static func _centre(poly: Array) -> Vector3:
	var c := Vector3.ZERO
	for v: Array in poly:
		c += v[0] as Vector3
	return c / float(poly.size())


## Cuts a polygon by axis-aligned planes ([axis, value]): the pieces, each on one side of every plane.
static func _split(poly: Array, planes: Array) -> Array:
	var polys := [poly]
	for pl: Array in planes:
		var axis := int(pl[0])
		var value := float(pl[1])
		var next := []
		for p: Array in polys:
			var lo := INF
			var hi := -INF
			for v: Array in p:
				var x := (v[0] as Vector3)[axis]
				lo = minf(lo, x)
				hi = maxf(hi, x)
			if not (lo < value and hi > value):
				next.append(p)
				continue
			var below := []
			var above := []
			for i in p.size():
				var cur: Array = p[i]
				var nxt: Array = p[(i + 1) % p.size()]
				var dc := (cur[0] as Vector3)[axis] - value
				var dn := (nxt[0] as Vector3)[axis] - value
				if dc <= 0.0:
					below.append(cur)
				if dc >= 0.0:
					above.append(cur)
				if (dc < 0.0 and dn > 0.0) or (dc > 0.0 and dn < 0.0):
					var t := dc / (dc - dn)
					var v := [(cur[0] as Vector3).lerp(nxt[0], t), (cur[1] as Vector3).lerp(nxt[1], t).normalized(),
						cur[2] if t < 0.5 else nxt[2]]
					below.append(v)
					above.append(v)
			if below.size() >= 3:
				next.append(below)
			if above.size() >= 3:
				next.append(above)
		polys = next
	return polys


## A piece's triangles into a surface's arrays: pushed out along the normals, in the mesh's own frame, with each
## corner's bones and weights; the body piece with its uv.
static func _piece(src: Piece, part: Dictionary, r: Dictionary, with_uv: bool) -> Dictionary:
	var to_mesh := (part["to_model"] as Transform3D).affine_inverse()
	var nb := (part["to_model"] as Transform3D).basis.transposed()
	var per := int(part["per"])
	var src_b: PackedInt32Array = part["bones"]
	var src_w: PackedFloat32Array = part["weights"]
	var hem := float(r["hem"])
	var span := maxf(0.05, float(r["top"]) - hem)
	var count := src.p.size()
	var out_p := PackedVector3Array()
	var out_n := PackedVector3Array()
	var out_b := PackedInt32Array()
	var out_w := PackedFloat32Array()
	out_p.resize(count)
	out_n.resize(count)
	out_b.resize(count * per)
	out_w.resize(count * per)
	for i in count:
		var p := src.p[i]
		var n := src.n[i]
		out_p[i] = to_mesh * (p + n * OFF)
		out_n[i] = (nb * n).normalized()
		var from := src.src[i] * per
		var to := i * per
		if per == 4:
			out_b[to] = src_b[from]
			out_b[to + 1] = src_b[from + 1]
			out_b[to + 2] = src_b[from + 2]
			out_b[to + 3] = src_b[from + 3]
			out_w[to] = src_w[from]
			out_w[to + 1] = src_w[from + 1]
			out_w[to + 2] = src_w[from + 2]
			out_w[to + 3] = src_w[from + 3]
		else:
			for j in per:
				out_b[to + j] = src_b[from + j]
				out_w[to + j] = src_w[from + j]
	var out := {"pos": out_p, "nrm": out_n, "bones": out_b, "weights": out_w}
	if with_uv:
		# u round the body; a triangle across the back's seam takes its low side round once more
		var out_uv := PackedVector2Array()
		out_uv.resize(count)
		for i in range(0, count, 3):
			var u0 := fposmod(atan2(src.p[i].x, src.p[i].z) / TAU, 1.0)
			var u1 := fposmod(atan2(src.p[i + 1].x, src.p[i + 1].z) / TAU, 1.0)
			var u2 := fposmod(atan2(src.p[i + 2].x, src.p[i + 2].z) / TAU, 1.0)
			if maxf(u0, maxf(u1, u2)) - minf(u0, minf(u1, u2)) > 0.5:
				u0 += 1.0 if u0 < 0.5 else 0.0
				u1 += 1.0 if u1 < 0.5 else 0.0
				u2 += 1.0 if u2 < 0.5 else 0.0
			out_uv[i] = Vector2(u0, 1.0 - (src.p[i].y - hem) / span)
			out_uv[i + 1] = Vector2(u1, 1.0 - (src.p[i + 1].y - hem) / span)
			out_uv[i + 2] = Vector2(u2, 1.0 - (src.p[i + 2].y - hem) / span)
		out["uv"] = out_uv
	return out


# --- the picture on it -----------------------------------------------------------------------------------------

## What the painting needs from the body: the shirt's height, the depth of the back where the number goes and of the
## front where the small number and the crest go.
static func _metrics(s: BodyShape, r: Dictionary) -> Dictionary:
	var hem := float(r["hem"])
	var top := float(r["top"])
	var fy := float(r["face_top"])
	var big_y := hem + (top - hem) * 0.52
	var small_y := fy - 0.115
	var back := absf(float(s.section(big_y)["back"]))
	var front := float(s.section(small_y)["front"]) if small_y > hem + 0.05 else 0.0
	return {"hem": hem, "top": top, "big_y": big_y, "small_y": small_y, "back": maxf(back, 0.1),
		"front": front, "front_room": fy - hem}


## The shirt's picture: the pattern, the panel and the numbers, the crest. The newest TEXTURES_KEPT, per look and
## body, are kept to reuse; an older one goes with the last shirt that uses it (a match's kits change every match).
static func texture(look: Dictionary, m: Dictionary) -> ImageTexture:
	var key := JSON.stringify([look, m])
	var tex: ImageTexture = _textures.get(key)
	if tex == null:
		var img := paint(look, m)
		img.generate_mipmaps()
		tex = ImageTexture.create_from_image(img)
	_textures.erase(key)   # the newest last
	_textures[key] = tex
	while _textures.size() > TEXTURES_KEPT:
		_textures.erase(_textures.keys()[0])
	return tex


## Paints the picture: u round the body from the front (0.25 at +X), v up from the hem (rows from the top).
static func paint(look: Dictionary, m: Dictionary) -> Image:
	var cols: Array = look["colours"]
	var c1 := Color(String(cols[0]))
	var c2 := Color(String(cols[1]))
	var c3 := Color(String(cols[2] if cols.size() > 2 else cols[1]))
	var img := Image.create(TEX.x, TEX.y, false, Image.FORMAT_RGBA8)
	img.fill(c1)
	match String(look["pattern"]):
		"stripes":
			for j in 8:
				_band(img, (2 * j + 0.5) / 16.0, (2 * j + 1.5) / 16.0, 0.0, 1.0, c2)
		"hoops":
			for j: int in [1, 3, 5]:
				_band(img, 0.0, 1.0, j / 6.0, (j + 1) / 6.0, c2)
		"halves":
			_band(img, 0.5, 1.0, 0.0, 1.0, c2)
		"sash":   # the wearer's left shoulder to their right hip, on the front
			for row in TEX.y:
				var h := 1.0 - (row + 0.5) / TEX.y
				var u0 := asin(clampf(1.9 * h - 0.95 - 0.26, -0.985, 0.985)) / TAU
				var u1 := asin(clampf(1.9 * h - 0.95 + 0.26, -0.985, 0.985)) / TAU
				if u0 < 0.0 and u1 < 0.0:
					_span(img, row, 1.0 + u0, 1.0 + u1, c2)
				elif u0 < 0.0:
					_span(img, row, 1.0 + u0, 1.0, c2)
					_span(img, row, 0.0, u1, c2)
				else:
					_span(img, row, u0, u1, c2)
	var hem := float(m["hem"])
	var span := maxf(0.05, float(m["top"]) - hem)
	var n := int(look["number"])
	# the number on the back, read from behind: the first digit at +X (u goes down toward +X at the back)
	var nh := clampf(0.34 * span, 0.12, 0.22)
	var du := 1.0 / (TAU * float(m["back"]))
	var nr := number_rects(n)
	var sc := nh / DH
	var base := float(m["big_y"]) - nh * 0.5
	var nm := String(look.get("name", ""))
	var mask := name_mask(nm) if not nm.is_empty() else Image.new()
	if not mask.is_empty():   # the name over the number: the number comes down to make room
		base -= (NAME_H + NAME_GAP) * 0.5
	if String(look["pattern"]) in ["stripes", "hoops"]:
		var half := float(nr["width"]) * sc * 0.5 + 0.035
		_band(img, 0.5 - half * du, 0.5 + half * du, (base - 0.03 - hem) / span, (base + nh + 0.03 - hem) / span, panel_colour(look))
	for b: Array in nr["rects"]:
		var u0 := 0.5 + float(b[0]) * sc * du
		var v0 := (base + float(b[1]) * sc - hem) / span
		_band(img, u0, u0 + float(b[2]) * sc * du, v0, v0 + float(b[3]) * sc / span, c3)
	if not mask.is_empty():
		_paint_name(img, mask, base + nh + NAME_GAP, du, hem, span, c3)
	# on the front, under the face: the small number on the wearer's right, the crest on their left
	var front := float(m["front"])
	if front > 0.05 and float(m["front_room"]) > 0.2:
		var sh := 0.075
		var fdu := 1.0 / (TAU * front)
		var fs := sh / DH
		var fb := float(m["small_y"]) - sh * 0.5
		var fr := number_rects(n)
		var uc := 1.0 + atan2(-0.11, front) / TAU
		for b: Array in fr["rects"]:
			var u0 := uc + float(b[0]) * fs * fdu
			var v0 := (fb + float(b[1]) * fs - hem) / span
			_band(img, u0, u0 + float(b[2]) * fs * fdu, v0, v0 + float(b[3]) * fs / span, c3)
		var cu := atan2(0.11, front) / TAU
		var cw := 0.03 * fdu
		var cy0 := (fb - 0.006 - hem) / span
		var cy1 := (fb + sh + 0.004 - hem) / span
		for row in range(_row(cy1), _row(cy0)):
			var k := clampf((_v(row) - cy0) / maxf(cy1 - cy0, 0.001), 0.0, 1.0)
			var w := cw if k > 0.42 else cw * sin(k / 0.42 * PI * 0.5)
			_span(img, row, cu - w, cu + w, CREST)
	return img


## The name on the back: its letters' coverage (`mask`: name_mask) scaled to NAME_H for their capitals and laid over
## the picture, centred at u 0.5 with their foot at `foot` (metres over the hem; read from behind, like the number).
static func _paint_name(img: Image, mask: Image, foot: float, du: float, hem: float, span: float, c: Color) -> void:
	var cap := float(mask.get_meta("cap", 1.0))
	var base_row := float(mask.get_meta("baseline", mask.get_height()))
	var px_m := TEX.y / span                 # picture rows per metre (up the shirt)
	var k := NAME_H * px_m / maxf(cap, 1.0)   # the mask's pixels to the picture's (in height)
	var w_m := mask.get_width() * k / px_m
	var kx := k * minf(1.0, NAME_W / maxf(w_m, 0.001)) * TEX.x * du / px_m
	var w := maxi(1, roundi(mask.get_width() * kx))
	var h := maxi(1, roundi(mask.get_height() * k))
	mask.resize(w, h, Image.INTERPOLATE_LANCZOS)
	var x0 := roundi(0.5 * TEX.x - w * 0.5)
	var y0 := _row((foot - hem) / span) - roundi(base_row * k)
	for y in h:
		var row := y0 + y
		if row < 0 or row >= TEX.y:
			continue
		for x in w:
			var a := clampf(mask.get_pixel(x, y).r, 0.0, 1.0)
			if a <= 0.0:
				continue
			var col := posmod(x0 + x, TEX.x)
			img.set_pixel(col, row, img.get_pixel(col, row).lerp(c, a))


## A name's letters as coverage (an L8 picture, white where they are): drawn from the font's own glyph pictures (the
## text server's cache), shaped as the UI shapes text (any script, right to left too). Its meta: "baseline" (the row of
## the letters' foot) and "cap" (the capitals' height in pixels). Empty when the fonts here cannot draw every letter
## (the app ships no font of its own for every script: the system's fonts draw them on computers and phones, the web
## build has only its own), so the shirt shows the number alone.
static func name_mask(nm: String) -> Image:
	var ts := TextServerManager.get_primary_interface()
	var font := Ui.font(800)
	var size := 64
	var shaped := ts.create_shaped_text()
	ts.shaped_text_add_string(shaped, nm, font.get_rids(), size)
	var asc := ceili(ts.shaped_text_get_ascent(shaped))
	var w := ceili(ts.shaped_text_get_width(shaped)) + 4
	var h := asc + ceili(ts.shaped_text_get_descent(shaped)) + 4
	var out := Image.create(maxi(w, 1), maxi(h, 1), false, Image.FORMAT_L8)
	var pen := 2.0
	var top := INF
	for g: Dictionary in ts.shaped_text_get_glyphs(shaped):
		if int(g.get("flags", 0)) & TextServer.GRAPHEME_IS_VALID == 0 and int(g.get("flags", 0)) & TextServer.GRAPHEME_IS_SPACE == 0:
			ts.free_rid(shaped)
			return Image.new()   # a letter the fonts here cannot draw: no name rather than part of one
		var frid: RID = g.get("font_rid", RID())
		var fsize := Vector2i(int(g.get("font_size", size)), 0)
		var idx := int(g.get("index", 0))
		var off: Vector2 = g.get("offset", Vector2.ZERO)
		for r in maxi(int(g.get("repeat", 1)), 1):
			if frid.is_valid() and idx > 0:
				ts.font_render_glyph(frid, fsize, idx)
				var ti := ts.font_get_glyph_texture_idx(frid, fsize, idx)
				var src := ts.font_get_texture_image(frid, fsize, ti) if ti >= 0 else null
				if src != null and not src.is_empty():
					var uv := ts.font_get_glyph_uv_rect(frid, fsize, idx)
					var at := Vector2(pen, 2.0 + asc) + off + ts.font_get_glyph_offset(frid, fsize, idx)
					var gs := ts.font_get_glyph_size(frid, fsize, idx)
					var sw := maxi(int(uv.size.x), 1)
					var sh := maxi(int(uv.size.y), 1)
					for y in sh:
						for x in sw:
							var sx := int(uv.position.x) + x
							var sy := int(uv.position.y) + y
							if sx < 0 or sy < 0 or sx >= src.get_width() or sy >= src.get_height():
								continue
							var a := src.get_pixel(sx, sy).a
							if a <= 0.0:
								continue
							var dx := int(at.x + x * gs.x / sw)
							var dy := int(at.y + y * gs.y / sh)
							if dx < 0 or dy < 0 or dx >= out.get_width() or dy >= out.get_height():
								continue
							out.set_pixel(dx, dy, Color(maxf(out.get_pixel(dx, dy).r, a), 0, 0))
							top = minf(top, dy)
			pen += float(g.get("advance", 0.0))
	ts.free_rid(shaped)
	if top == INF:
		return Image.new()
	out.set_meta("baseline", 2.0 + asc)
	out.set_meta("cap", 2.0 + asc - top)
	return out


static func _row(v: float) -> int:
	return clampi(roundi((1.0 - v) * TEX.y), 0, TEX.y)


static func _v(row: int) -> float:
	return 1.0 - (row + 0.5) / TEX.y


## Fills u0..u1 by v0..v1 (u wraps round).
static func _band(img: Image, u0: float, u1: float, v0: float, v1: float, c: Color) -> void:
	var r0 := _row(maxf(v0, v1))
	var r1 := _row(minf(v0, v1))
	for row in range(r0, r1):
		_span(img, row, u0, u1, c)


static func _span(img: Image, row: int, u0: float, u1: float, c: Color) -> void:
	if row < 0 or row >= TEX.y or u1 <= u0:
		return
	if u0 < 0.0:
		_span(img, row, u0 + 1.0, 1.0, c)
		u0 = 0.0
	if u1 > 1.0:
		_span(img, row, 0.0, u1 - 1.0, c)
		u1 = 1.0
	var x0 := clampi(roundi(u0 * TEX.x), 0, TEX.x)
	var x1 := clampi(roundi(u1 * TEX.x), 0, TEX.x)
	if x1 > x0:
		img.fill_rect(Rect2i(x0, row, x1 - x0, 1), c)
