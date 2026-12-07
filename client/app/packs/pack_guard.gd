class_name PackGuard
extends RefCounted
## The data-only check a content pack passes before the client mounts it: a copy of the server's check
## (server/src/pck.ts and server/src/gdres.ts, the reference). The two say the same, word for word, about every case
## in spec/v0/pack-checks; tests/test_pack_guard.gd checks it. It reads bytes only: nothing is loaded or run, and it
## keeps no state between calls, so PackStore runs it on a worker thread.
##
## A pack is refused for anything but a plain pack file; for entries that are encrypted, or that remove or patch a
## file; for files outside its own folder (packs/<id>/ or packs/private/<id>/) other than the imported and converted
## resources its notes point at; for paths that are not plain; for code by name and file kinds outside a list; for
## paths, notes and strings that are not plain UTF-8 (Godot ends text at a NUL byte and drops a byte order mark at
## the start); for import and remap notes beyond the plain shape Godot's export writes; and, inside binary resources
## read whole, for code types, script values, files used outside the packs folder or loaded by name, absolute node
## paths, signal connections, nodes outside a list of drawing, light and animation classes, animation method calls,
## and node paths that leave the scene.
## check() also returns the UIDs the pack gives out and the ones it uses from elsewhere: Godot follows a known UID
## before a path, so PackStore refuses a pack when one of them would reach a file the app already knows.

const PCK_MAGIC := 0x43504447  # "GDPC"
const FLAG_DIR_ENCRYPTED := 1
const FLAG_REL_FILEBASE := 2
const FLAG_SPARSE_BUNDLE := 4
const MAX_ENTRIES := 200000
const MAX_PATH := 4096
## The largest offset the server's check holds exactly (a JavaScript number). Both refuse larger ones.
const MAX_OFFSET := 9007199254740991
const NO_UID := -1
const FORMAT_VERSION_MAX := 6
const MAX_DEPTH := 64

## File kinds a pack may hold in its own folder: its manifest and notes, and binary resources kept as they are.
const OWN_KINDS := ["json", "txt", "md", "import", "remap", "res", "scn", "occ", "lmbake", "mesh", "material", "anim"]
## What Godot's importers write to .godot/imported/: textures and binary resources.
const IMPORTED_KINDS := ["ctex", "ctexarray", "ccube", "ccubearray", "ctex3d", "scn", "res", "mesh"]
## Text resources converted to binary at export (.godot/exported/<n>/).
const EXPORTED_KINDS := ["res", "scn"]
const TEXTURE_KINDS := ["ctex", "ctexarray", "ccube", "ccubearray", "ctex3d"]
const RESOURCE_KINDS := ["res", "scn", "occ", "lmbake", "mesh", "material", "anim"]
## Node classes a pack scene may hold: drawing, lights and baked lighting, skeletons and animation players.
const NODE_CLASSES := ["Node", "Node3D", "Marker3D", "MeshInstance3D", "MultiMeshInstance3D", "Sprite3D",
	"Skeleton3D", "BoneAttachment3D", "AnimationPlayer", "OmniLight3D", "SpotLight3D", "DirectionalLight3D",
	"LightmapGI", "LightmapProbe", "ReflectionProbe", "VoxelGI", "OccluderInstance3D", "Decal", "FogVolume",
	"GPUParticles3D", "CPUParticles3D"]
## Resource types a pack may store: scenes, meshes, materials, animations, textures and baked lighting.
const RESOURCE_TYPES := ["PackedScene", "ArrayMesh", "BoxMesh", "CapsuleMesh", "CylinderMesh", "PlaneMesh",
	"PrismMesh", "QuadMesh", "SphereMesh", "TorusMesh", "PointMesh", "MultiMesh", "Skin", "StandardMaterial3D",
	"ORMMaterial3D", "ParticleProcessMaterial", "FogMaterial", "Animation", "AnimationLibrary", "ArrayOccluder3D",
	"BoxOccluder3D", "QuadOccluder3D", "SphereOccluder3D", "PolygonOccluder3D", "LightmapGIData", "VoxelGIData",
	"Image", "ImageTexture", "ImageTexture3D", "PortableCompressedTexture2D", "Texture2DArray", "Gradient",
	"GradientTexture1D", "GradientTexture2D", "Curve", "CurveTexture", "CurveXYZTexture"]
## What a pack's import notes may say a file is.
const IMPORT_TYPES := ["PackedScene", "CompressedTexture2D", "CompressedTexture2DArray", "CompressedTexture3D",
	"CompressedCubemap", "CompressedCubemapArray", "ArrayMesh", "Animation", "AnimationLibrary"]

# SceneState's packed node data (scene/resources/packed_scene.h)
const FLAG_ID_IS_PATH := 1 << 30
const TYPE_INSTANTIATED := 0x7fffffff
const FLAG_INSTANCE_IS_PLACEHOLDER := 1 << 30
const FLAG_PROP_NAME_MASK := (1 << 30) - 1
const FLAG_MASK := (1 << 24) - 1

## A stored value is an Array whose first element is its kind (the server's Value): [K_NIL], [K_BOOL, bool],
## [K_INT, int], [K_STR, String], [K_PATH, names, subnames, absolute], [K_OBJ, OBJ_*, ...], [K_ARR, Array],
## [K_DICT, [[key, value], ...]], [K_STRS, PackedStringArray], [K_INTS, PackedInt32Array], and [K_NUM], [K_DATA],
## [K_CALLABLE] for what the checks skip.
enum { K_NIL, K_BOOL, K_INT, K_NUM, K_STR, K_PATH, K_OBJ, K_ARR, K_DICT, K_STRS, K_INTS, K_DATA, K_CALLABLE }
enum { OBJ_EMPTY, OBJ_INLINE, OBJ_INTERNAL, OBJ_EXT }
const NIL := [K_NIL]

# Compiled once, when the class loads; matching does not change them, so worker threads share them. \z is the
# server's $ (the end of the text only).
static var _re_kind := RegEx.create_from_string("\\.([A-Za-z0-9]+)\\z")
static var _re_code_path := RegEx.create_from_string(
	"(?i)\\.(gd|gdc|gde|cs|gdextension|gdnlib|gdns|gdshader|gdshaderinc|shader|so|dylib|dll|framework|wasm|jar|aar|dex|exe|py|js)\\z")
static var _re_code_type := RegEx.create_from_string("(?i)script|shader|gdextension|nativeextension")
static var _re_not_plain := RegEx.create_from_string("[\\\\:\\x00-\\x1f\\x7f]")
static var _re_pack_id := RegEx.create_from_string("^[a-z0-9][a-z0-9_-]*\\z")
static var _re_imported := RegEx.create_from_string("^\\.godot/imported/[^/]+\\z")
static var _re_exported := RegEx.create_from_string("^\\.godot/exported/[0-9]+/[^/]+\\z")
static var _re_converted := RegEx.create_from_string("^\\.godot/(imported|exported)/")
static var _re_key := RegEx.create_from_string("^([A-Za-z_][A-Za-z0-9_.]*)[ \\t]*=")
static var _re_value := RegEx.create_from_string(
	"^(?:-?\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?|true|false|null)(?![A-Za-z0-9_(])")
static var _re_track := RegEx.create_from_string("^tracks/\\d+/(type|path)\\z")


## Checks the pack file at `path` for pack `pack_id`. Returns {problems: PackedStringArray (empty: the pack may be
## mounted), files: int, own_folder: String, own_uids: PackedInt64Array, foreign_uids: PackedInt64Array,
## engine: Array (major, minor, patch), entries: {path: {offset, size, flags}} (when the directory reads),
## uid_paths: {uid: res:// path} (the file each UID the pack gives out names: Godot reads a mounted pack's files but
## not its UIDs, so PackStore registers these after the mount)}.
static func check_file(path: String, pack_id: String) -> Dictionary:
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		var why := error_string(FileAccess.get_open_error())
		return _result(PackedStringArray(["cannot open the pack file (%s)" % why]), 0)
	return check(_Src.of_file(f), pack_id)


static func check_bytes(bytes: PackedByteArray, pack_id: String) -> Dictionary:
	return check(_Src.of_bytes(bytes), pack_id)


static func _result(problems: PackedStringArray, files: int) -> Dictionary:
	return {"problems": problems, "files": files, "own_folder": "", "own_uids": PackedInt64Array(),
		"foreign_uids": PackedInt64Array(), "engine": [], "entries": {}, "uid_paths": {}}


# ---- the pack file ----

## Where pack bytes come from: an open file, read in parts (packs can be large), or bytes in memory.
class _Src:
	var size := 0
	var _f: FileAccess
	var _b: PackedByteArray

	static func of_file(f: FileAccess) -> _Src:
		var s := _Src.new()
		s._f = f
		s.size = f.get_length()
		return s

	static func of_bytes(b: PackedByteArray) -> _Src:
		var s := _Src.new()
		s._b = b
		s.size = b.size()
		return s

	func read(pos: int, n: int) -> PackedByteArray:
		if pos < 0 or n <= 0 or pos >= size:
			return PackedByteArray()
		var count := mini(n, size - pos)
		if _f != null:
			_f.seek(pos)
			return _f.get_buffer(count)
		return _b.slice(pos, pos + count)


## Reads a pack's header and directory: {error: String ("" when readable), format_version, engine, flags, file_base,
## entries: [{path, offset, size, flags}]}.
static func read_pck(src: _Src) -> Dictionary:
	# header: magic, format, engine major, minor, patch, flags, file base; then (formats 3 and 4) the directory's
	# offset; then 16 reserved words. 104 bytes for formats 3 and 4, 96 for format 2.
	if src.size < 96:
		return {"error": "not a Godot pack (too short)"}
	var h := src.read(0, 104)
	if h.decode_u32(0) != PCK_MAGIC:
		return {"error": "not a Godot pack (no GDPC header at the start)"}
	var format_version := h.decode_u32(4)
	if format_version not in [2, 3, 4]:
		return {"error": "unknown pack format %d" % format_version}
	var engine := [h.decode_u32(8), h.decode_u32(12), h.decode_u32(16)]
	var flags := h.decode_u32(20)
	if flags & FLAG_DIR_ENCRYPTED:
		return {"error": "the pack directory is encrypted"}
	if flags & FLAG_SPARSE_BUNDLE:
		return {"error": "the pack is split into separate files (sparse bundle)"}
	if flags & ~FLAG_REL_FILEBASE:
		return {"error": "unknown pack flags %d" % flags}
	var file_base := h.decode_u64(24)
	if file_base < 0 or file_base > MAX_OFFSET:
		return {"error": "offset out of range"}
	# format 2: the directory follows the 16 reserved words; 3 and 4: its offset follows the file base
	var dir_at := 24 + 8 + 64
	if format_version != 2:
		dir_at = h.decode_u64(32)
		if dir_at < 0 or dir_at > MAX_OFFSET:
			return {"error": "offset out of range"}
	if dir_at + 4 > src.size:
		return {"error": "the directory is outside the file"}
	var count := src.read(dir_at, 4).decode_u32(0)
	if count > MAX_ENTRIES:
		return {"error": "too many files (%d)" % count}
	var p := dir_at + 4
	var entries: Array[Dictionary] = []
	for i: int in count:
		var head := src.read(p, 4)
		if head.size() < 4:
			return {"error": "the directory ends early"}
		var sl := head.decode_u32(0)
		p += 4
		var rec := src.read(p, sl + 36) if sl <= MAX_PATH else PackedByteArray()
		if sl > MAX_PATH or rec.size() < sl + 36:
			return {"error": "a directory entry is too long or ends early"}
		p += sl + 36
		var end := sl
		while end > 0 and rec[end - 1] == 0:
			end -= 1
		var path: Variant = plain_utf8(rec.slice(0, end))
		if path == null:
			return {"error": "a path in the directory is not plain UTF-8 (entry %d)" % (i + 1)}
		var offset := rec.decode_u64(sl)
		var size := rec.decode_u64(sl + 8)
		if offset < 0 or offset > MAX_OFFSET or size < 0 or size > MAX_OFFSET:
			return {"error": "offset out of range"}
		var eflags := rec.decode_u32(sl + 32)
		if file_base + offset + size > src.size:
			return {"error": "%s: its data is outside the file" % path}
		entries.append({"path": path, "offset": file_base + offset, "size": size, "flags": eflags})
	return {"error": "", "format_version": format_version, "engine": engine, "flags": flags, "file_base": file_base,
		"entries": entries}


# ---- what a content pack may hold ----

## Bytes as text when they are plain UTF-8: valid, with no NUL byte and no byte order mark at the start; null when
## not. Godot reads other text in its own way, so the check refuses it instead of guessing what Godot will see.
## (Bytes that are not UTF-8 make Godot log a parsing error here; the pack is refused all the same.)
static func plain_utf8(b: PackedByteArray) -> Variant:
	if b.has(0) or (b.size() >= 3 and b[0] == 0xef and b[1] == 0xbb and b[2] == 0xbf):
		return null
	var s := b.get_string_from_utf8()
	if s.to_utf8_buffer() != b:
		return null
	return s


static func _kind(path: String) -> String:
	var m := _re_kind.search(path)
	return m.get_string(1).to_lower() if m != null else ""


## A pack path without res://, or "" when it is not a plain relative path.
static func plain_path(path: String) -> String:
	var p := path.substr(6) if path.begins_with("res://") else path
	if p.is_empty() or p.begins_with("/") or _re_not_plain.search(p) != null:
		return ""
	for seg: String in p.split("/"):
		if seg.is_empty() or seg == "." or seg == "..":
			return ""
	return p


## The pack's own folder inside a pack file, by its id: packs/<id>/ or packs/private/<id>/ (empty when invalid).
static func own_folders(pack_id: String) -> PackedStringArray:
	if _re_pack_id.search(pack_id) == null:
		return PackedStringArray()
	return PackedStringArray(["packs/%s/" % pack_id, "packs/private/%s/" % pack_id])


## A string as JavaScript's JSON.stringify writes it, so messages match the server's word for word.
static func _quote(s: String) -> String:
	var out := PackedStringArray(["\""])
	for i: int in s.length():
		var c := s.unicode_at(i)
		if c == 0x22:
			out.append("\\\"")
		elif c == 0x5c:
			out.append("\\\\")
		elif c == 0x0a:
			out.append("\\n")
		elif c == 0x0d:
			out.append("\\r")
		elif c == 0x09:
			out.append("\\t")
		elif c == 0x08:
			out.append("\\b")
		elif c == 0x0c:
			out.append("\\f")
		elif c < 0x20:
			out.append("\\u%04x" % c)
		else:
			out.append(s[i])
	out.append("\"")
	return "".join(out)


## Checks that a pack holds only pack `pack_id`'s data. The result's problems are empty when it may be mounted.
static func check(src: _Src, pack_id: String) -> Dictionary:
	var info := read_pck(src)
	if not String(info.error).is_empty():
		return _result(PackedStringArray([info.error]), 0)
	var entries: Array[Dictionary] = info.entries
	var folders := own_folders(pack_id)
	if folders.is_empty():
		return _result(PackedStringArray(["invalid pack id %s" % pack_id]), entries.size())
	var problems := PackedStringArray()
	var by_path := {}
	var own_folder := ""
	for e: Dictionary in entries:
		var path: String = e.path
		var p := plain_path(path)
		if p.is_empty():
			problems.append("%s: not a plain path" % _quote(path))
			continue
		if by_path.has(p):
			problems.append("%s: listed twice" % p)
			continue
		by_path[p] = e
		var eflags: int = e.flags
		if eflags != 0:
			problems.append("%s: encrypted, removal or patch entries are not accepted (flags %d)" % [p, eflags])
		if _re_code_path.search(p) != null:
			problems.append("%s: code is not accepted in a pack" % p)
			continue
		var kind := _kind(p)
		var own := ""
		for f: String in folders:
			if p.begins_with(f):
				own = f
				break
		if not own.is_empty():
			if not own_folder.is_empty() and own != own_folder:
				problems.append("%s: a pack uses one folder (%s)" % [p, own_folder])
			if own_folder.is_empty():
				own_folder = own
			if kind not in OWN_KINDS:
				problems.append("%s: .%s files are not accepted in a pack" % [p, kind])
		elif _re_imported.search(p) != null:
			if kind not in IMPORTED_KINDS:
				problems.append("%s: .%s is not an imported resource kind" % [p, kind])
		elif _re_exported.search(p) != null:
			if kind not in EXPORTED_KINDS:
				problems.append("%s: .%s is not a converted resource kind" % [p, kind])
		else:
			problems.append("%s: outside the pack's folder (packs/%s/)" % [p, pack_id])
	if own_folder.is_empty():
		problems.append("no files in packs/%s/" % pack_id)
	elif not by_path.has(own_folder + "pack.json"):
		problems.append("%spack.json is missing" % own_folder)
	# Godot reads import and remap notes with its full value parser, which can load other files and build objects:
	# a note must keep to the plain shape Godot's export writes, and point at this pack's imported or converted files
	var pointed_at := {}   # converted file -> the note that points at it
	var own_uids := {}
	var uid_paths := {}
	for p: String in by_path:
		var kind := _kind(p)
		if kind != "import" and kind != "remap":
			continue
		var e: Dictionary = by_path[p]
		var text: Variant = _note_text(src.read(e.offset, e.size))
		if text == null:
			problems.append("%s: not plain UTF-8 text" % p)
			continue
		var note := read_note(text)
		if not String(note.problem).is_empty():
			problems.append("%s: %s" % [p, note.problem])
			continue
		var assigns: Dictionary = note.assigns
		var raws: Dictionary = note.raws
		for key: String in assigns:
			var value: Variant = assigns[key]
			# a string as it reads, any other value as it is written
			var shown: String = value if value is String else raws[key]
			if key == "path" or key.begins_with("path."):
				var target := plain_path(value) if value is String else ""
				if target.is_empty() or _re_converted.search(target) == null:
					problems.append("%s: points outside the pack (%s)" % [p, shown])
				elif not by_path.has(target):
					problems.append("%s: points at %s, which the pack does not hold" % [p, target])
				else:
					pointed_at[target] = p
			elif kind == "remap":
				problems.append("%s: a remap note holds only a path (not %s)" % [p, key])
			elif key == "type":
				if value is String and _re_code_type.search(value) != null:
					problems.append("%s: type %s carries code" % [p, shown])
				elif not (value is String) or value not in IMPORT_TYPES:
					problems.append("%s: type %s is not a kind of file packs may import" % [p, shown])
			elif key == "uid":
				var uid := uid_from_text(value) if value is String else NO_UID
				if uid == NO_UID:
					problems.append("%s: uid %s is not a UID" % [p, shown])
				else:
					own_uids[uid] = true
					uid_paths[uid] = "res://" + p.get_basename()
	for p: String in by_path:
		if _re_converted.search(p) != null and not pointed_at.has(p):
			problems.append("%s: no import or remap note of the pack points at it" % p)
	# textures carry Godot's texture header; resources are read whole, every stored value included
	var used: Array[int] = []
	for p: String in by_path:
		var kind := _kind(p)
		var e: Dictionary = by_path[p]
		if kind in TEXTURE_KINDS:
			var head := src.read(e.offset, mini(4, e.size))
			if head.size() < 3 or head[0] != 0x47 or head[1] != 0x53 or head[2] != 0x54:  # "GST"
				problems.append("%s: not a Godot texture" % p)
			continue
		if kind not in RESOURCE_KINDS:
			continue
		var r := read_resource(src.read(e.offset, e.size))
		if not String(r.error).is_empty():
			problems.append("%s: %s" % [p, r.error])
			continue
		var ruid: int = r.uid
		if ruid != NO_UID:
			own_uids[ruid] = true
			# a converted file stands for the file its note is named after; any other names itself
			uid_paths[ruid] = "res://" + (String(pointed_at[p]).get_basename() if pointed_at.has(p) else p)
		for x: Dictionary in r.ext:
			var xuid: int = x.uid
			if xuid != NO_UID:
				used.append(xuid)
		problems.append_array(resource_problems(r, p))
	var foreign := PackedInt64Array()
	var seen := {}
	for u: int in used:
		if not own_uids.has(u) and not seen.has(u):
			seen[u] = true
			foreign.append(u)
	return {"problems": problems, "files": by_path.size(), "own_folder": own_folder,
		"own_uids": PackedInt64Array(own_uids.keys()), "foreign_uids": foreign, "engine": info.engine,
		"entries": by_path, "uid_paths": uid_paths}


## A note's text without the NUL bytes Godot may leave at its end, when it is plain UTF-8 (null when not).
static func _note_text(b: PackedByteArray) -> Variant:
	var end := b.size()
	while end > 0 and b[end - 1] == 0:
		end -= 1
	return plain_utf8(b.slice(0, end))


## Godot's text form of a UID (uid://...) to its number, as ResourceUID::text_to_id does it: base 34, most
## significant first, letters before digits (a = 0 ... y = 24, 0 = 25 ... 8 = 33). NO_UID when it is not one.
## The sum is kept in two 32-bit halves, so it wraps like Godot's 64-bit one without overflowing a GDScript int.
static func uid_from_text(text: String) -> int:
	if not text.begins_with("uid://") or text == "uid://<invalid>":
		return NO_UID
	var hi := 0
	var lo := 0
	for i: int in range(6, text.length()):
		var c := text.unicode_at(i)
		var d := 0
		if c >= 97 and c <= 122:
			d = c - 97
		elif c >= 48 and c <= 57:
			d = c - 48 + 25
		else:
			return NO_UID
		lo = lo * 34 + d
		hi = (hi * 34 + (lo >> 32)) & 0xffffffff
		lo &= 0xffffffff
	return ((hi & 0x7fffffff) << 32) | lo


# ---- notes ----

## Reads an import or remap note in the plain shape Godot's export writes: a [remap] section with key = value lines,
## where a value is a string, a number, true, false, null, or a list or dictionary of those. Anything else
## (Resource(...), Object(...), other constructors, other sections) is a problem: Godot's own parser would act on it.
## Returns {problem: String ("" when fine), assigns: Dictionary, raws: Dictionary (each value as written)}.
static func read_note(text: String) -> Dictionary:
	var n := _Note.new()
	n.s = text
	n.run()
	if n.problem.is_empty() and not n.in_remap:
		n.problem = "no [remap] section"
	return {"problem": n.problem, "assigns": n.assigns, "raws": n.raws}


class _Note:
	var s := ""
	var p := 0
	var in_remap := false
	var problem := ""
	var assigns := {}
	var raws := {}

	func fail(m: String) -> void:
		if problem.is_empty():
			problem = m

	## The character code at i, or -1 past the end.
	func at(i: int) -> int:
		return s.unicode_at(i) if i < s.length() else -1

	func spaces(lines: bool) -> void:
		while p < s.length():
			var c := s.unicode_at(p)
			if c == 0x20 or c == 0x09 or c == 0x0d or (lines and c == 0x0a):
				p += 1
			else:
				return

	## The text from p, `n` characters at most, as the server quotes it.
	func head(n: int) -> String:
		return PackGuard._quote(s.substr(p, n))

	func str_value() -> String:
		p += 1
		var parts := PackedStringArray()
		var start := p
		while true:
			if p >= s.length():
				fail("a string that does not end")
				return ""
			var c := s.unicode_at(p)
			if c == 0x22:
				parts.append(s.substr(start, p - start))
				p += 1
				return "".join(parts)
			if c == 0x5c:
				var nx := at(p + 1)
				if nx != 0x22 and nx != 0x5c:
					fail("an escape it does not accept")
					return ""
				parts.append(s.substr(start, p - start))
				parts.append(s[p + 1])
				p += 2
				start = p
				continue
			if c < 0x20:
				fail("a control character in a string")
				return ""
			p += 1
		return ""

	func value(depth: int) -> Variant:
		if depth > 8:
			fail("values nested too deep")
			return null
		spaces(depth > 0)
		var c := at(p)
		if c == 0x22:
			return str_value()
		if c == 0x7b or c == 0x5b:  # { or [
			return container(c == 0x7b, depth)
		var m := PackGuard._re_value.search(s.substr(p, 40))
		if m == null:
			fail("a value it does not accept (%s)" % head(24))
			return null
		var word := m.get_string()
		p += word.length()
		if word == "true":
			return true
		if word == "false":
			return false
		if word == "null":
			return null
		return word.to_float()

	func container(dict: bool, depth: int) -> Variant:
		var close := 0x7d if dict else 0x5d  # } or ]
		var d := {}
		var a := []
		p += 1
		while true:
			spaces(true)
			if at(p) == close:
				p += 1
				if dict:
					return d
				return a
			if dict:
				if at(p) != 0x22:
					fail("a dictionary key that is not a string")
					return null
				var k := str_value()
				if not problem.is_empty():
					return null
				spaces(true)
				if at(p) != 0x3a:  # :
					fail("a dictionary entry without \":\"")
					return null
				p += 1
				d[k] = value(depth + 1)
			else:
				a.append(value(depth + 1))
			if not problem.is_empty():
				return null
			spaces(true)
			if at(p) == 0x2c:  # ,
				p += 1
				continue
			if at(p) != close:
				fail("a dictionary that does not end" if dict else "a list that does not end")
				return null
		return null

	func run() -> void:
		while problem.is_empty():
			spaces(true)
			if p >= s.length():
				return
			if s.unicode_at(p) == 0x5b:  # [
				if s.substr(p, 7) != "[remap]":
					fail("a section other than [remap]")
					return
				if in_remap:
					fail("[remap] twice")
					return
				in_remap = true
				p += 7
				continue
			var m := PackGuard._re_key.search(s.substr(p, 80))
			if m == null:
				fail("a line it does not accept (%s)" % head(24))
				return
			if not in_remap:
				fail("a value before [remap]")
				return
			var key := m.get_string(1)
			if assigns.has(key):
				fail("%s twice" % key)
				return
			p += m.get_string().length()
			spaces(false)
			var start := p
			assigns[key] = value(0)
			if not problem.is_empty():
				return
			raws[key] = s.substr(start, p - start)
			spaces(false)
			if p < s.length() and s.unicode_at(p) != 0x0a:
				fail("more after a value on its line")
				return


# ---- binary resources (the server's gdres.ts) ----

## Unpacks a Godot compressed file (RSCC): mode, block size, total size, block sizes, blocks. Each block unpacks
## into a buffer of the block's size, as Godot's loader does: one that would unpack to more does not unpack.
## Returns {error: String ("" when it unpacks), data: PackedByteArray}.
static func unpack_rscc(b: PackedByteArray) -> Dictionary:
	if b.size() < 16:
		return {"error": "compressed resource ends early"}
	var mode := b.decode_u32(4)
	var block := b.decode_u32(8)
	var total := b.decode_u32(12)
	if mode not in [FileAccess.COMPRESSION_DEFLATE, FileAccess.COMPRESSION_ZSTD, FileAccess.COMPRESSION_GZIP]:
		return {"error": "compression mode %d is not accepted (deflate, zstd or gzip)" % mode}
	if block == 0 or total > 512 * 1024 * 1024:
		return {"error": "compressed resource has a bad size"}
	@warning_ignore("integer_division")
	var count := total / block + 1
	var at := 16 + count * 4
	if at > b.size():
		return {"error": "compressed resource ends early"}
	var out := PackedByteArray()
	var got := 0
	for i: int in count:
		var csize := b.decode_u32(16 + i * 4)
		if at + csize > b.size():
			return {"error": "compressed resource ends early"}
		var want := total - got if i == count - 1 else block
		if want > 0:
			var d := PackedByteArray()
			if csize > 0:
				d = b.slice(at, at + csize).decompress(want, mode)
			if d.is_empty():
				return {"error": "compressed block does not unpack"}
			if d.size() != want:
				return {"error": "compressed block has the wrong size"}
			out.append_array(d)
			got += d.size()
		at += csize
	return {"error": "", "data": out}


## Reads a resource's bytes the way Godot's binary loader does. A read past the end, or anything it refuses,
## sets `error`; every read after that does nothing, and the caller returns the first error.
class _Res:
	var b: PackedByteArray
	var p := 0
	var real := 4
	var format_version := 0
	var strings := PackedStringArray()
	var error := ""

	func fail(m: String) -> void:
		if error.is_empty():
			error = m

	func need(n: int) -> bool:
		if not error.is_empty():
			return false
		if n < 0 or p + n > b.size():
			fail("resource ends early")
			return false
		return true

	func skip(n: int) -> void:
		if need(n):
			p += n

	func u16() -> int:
		if not need(2):
			return 0
		p += 2
		return b.decode_u16(p - 2)

	func u32() -> int:
		if not need(4):
			return 0
		p += 4
		return b.decode_u32(p - 4)

	func i32() -> int:
		if not need(4):
			return 0
		p += 4
		return b.decode_s32(p - 4)

	func u64() -> int:
		if not need(8):
			return 0
		p += 8
		return b.decode_u64(p - 8)

	## The next n bytes as text: the closing NULs Godot stores are dropped, and the rest must be plain UTF-8.
	func text(n: int) -> String:
		if not need(n):
			return ""
		var e := p + n
		while e > p and b[e - 1] == 0:
			e -= 1
		var s: Variant = PackGuard.plain_utf8(b.slice(p, e))
		if s == null:
			fail("a string that is not plain UTF-8")
			return ""
		p += n
		return s

	## A length-prefixed UTF-8 string (Godot stores the closing NUL too).
	func ustr() -> String:
		var n := u32()
		if not error.is_empty():
			return ""
		if n > 1 << 24:
			fail("resource string too long")
			return ""
		return text(n)

	## A string-table index, or an inline string when the top bit is set.
	func sname() -> String:
		var id := u32()
		if not error.is_empty():
			return ""
		if id & 0x80000000:
			return text(id & 0x7fffffff)
		if id >= strings.size():
			fail("string index outside the string table")
			return ""
		return strings[id]

	func count(elem: int) -> int:
		var n := u32()
		if not error.is_empty():
			return 0
		if n * elem > b.size() - p:
			fail("array longer than the resource")
			return 0
		return n

	func value(depth: int) -> Array:
		if depth > MAX_DEPTH:
			fail("values nested too deep")
			return NIL
		var tag := u32()
		if not error.is_empty():
			return NIL
		var R := real
		match tag:
			1:
				return NIL
			2:
				return [K_BOOL, u32() != 0]
			3:
				return [K_INT, i32()]
			40:
				if not need(8):
					return NIL
				p += 8
				return [K_INT, b.decode_s64(p - 8)]
			4:
				skip(R)
			41:
				skip(8)
			5, 44:
				return [K_STR, ustr()]
			10:
				skip(2 * R)
			45:
				skip(8)
			11, 13, 14, 50:
				skip(4 * R)
			46, 51, 20:
				skip(16)
			12:
				skip(3 * R)
			47:
				skip(12)
			15, 18:
				skip(6 * R)
			16:
				skip(9 * R)
			17:
				skip(12 * R)
			52:
				skip(16 * R)
			23:
				skip(4)
			22:
				return node_path()
			24:
				return object()
			42, 43:
				return [K_CALLABLE]
			26:
				return dictionary(depth)
			30:
				return array(depth)
			31:
				var n := count(1)
				skip(n)
				skip((4 - n % 4) % 4)
				return [K_DATA]
			32:
				var n := count(4)
				if not need(n * 4):
					return NIL
				p += n * 4
				return [K_INTS, b.slice(p - n * 4, p).to_int32_array()]
			33:
				skip(count(4) * 4)
				return [K_DATA]
			48, 49:
				skip(count(8) * 8)
				return [K_DATA]
			34:
				var n := count(4)
				var v := PackedStringArray()
				for _i: int in n:
					v.append(ustr())
				return [K_STRS, v]
			37:
				skip(count(2 * R) * 2 * R)
				return [K_DATA]
			35:
				skip(count(3 * R) * 3 * R)
				return [K_DATA]
			36:
				skip(count(16) * 16)
				return [K_DATA]
			53:
				skip(count(4 * R) * 4 * R)
				return [K_DATA]
			25:
				fail("input events are not accepted")
			_:
				fail("unknown value tag %d" % tag)
		return [K_NUM]

	func node_path() -> Array:
		var names := u16()
		var subs := u16()
		var absolute := (subs & 0x8000) != 0
		subs &= 0x7fff
		if format_version < 3:
			subs += 1
		var n := PackedStringArray()
		var s := PackedStringArray()
		for _i: int in names:
			n.append(sname())
		for _i: int in subs:
			s.append(sname())
		return [K_PATH, n, s, absolute]

	func object() -> Array:
		var kind := u32()
		if not error.is_empty():
			return NIL
		match kind:
			0:
				return [K_OBJ, OBJ_EMPTY]
			1:
				var t := ustr()
				return [K_OBJ, OBJ_INLINE, t, ustr()]
			2:
				return [K_OBJ, OBJ_INTERNAL, u32()]
			3:
				return [K_OBJ, OBJ_EXT, u32()]
		fail("unknown object kind %d" % kind)
		return NIL

	func dictionary(depth: int) -> Array:
		var n := u32() & 0x7fffffff
		if not error.is_empty():
			return NIL
		if n * 8 > b.size() - p:
			fail("dictionary longer than the resource")
			return NIL
		var pairs: Array[Array] = []
		for _i: int in n:
			var k := value(depth + 1)
			var v := value(depth + 1)
			if not error.is_empty():
				return NIL
			pairs.append([k, v])
		return [K_DICT, pairs]

	func array(depth: int) -> Array:
		var n := u32() & 0x7fffffff
		if not error.is_empty():
			return NIL
		if n * 4 > b.size() - p:
			fail("array longer than the resource")
			return NIL
		var items: Array[Array] = []
		for _i: int in n:
			var v := value(depth + 1)
			if not error.is_empty():
				return NIL
			items.append(v)
		return [K_ARR, items]


## The magic at the start of a binary resource: "RSRC" (plain), "RSCC" (compressed), or "" for anything else.
static func _magic(raw: PackedByteArray) -> String:
	if raw.size() < 4 or raw[0] != 0x52 or raw[1] != 0x53:  # "RS"
		return ""
	if raw[2] == 0x52 and raw[3] == 0x43:
		return "RSRC"
	if raw[2] == 0x43 and raw[3] == 0x43:
		return "RSCC"
	return ""


## Reads a whole binary resource file: header, tables and every stored value. Returns {error: String ("" when it
## reads), type, format_version, uid (NO_UID when it has none), import_metadata_offset, script_class,
## ext: [{type, path, uid}], resources: [{path, type, props: [[name, value], ...]}] (the main one last)}.
static func read_resource(raw: PackedByteArray) -> Dictionary:
	var magic := _magic(raw)
	if magic.is_empty():
		return {"error": "not a binary Godot resource"}
	# A plain file's offsets count from its first byte (the magic); a compressed file's count inside the unpacked
	# stream, which starts after the RSCC header.
	var b: PackedByteArray
	var shift := 4
	if magic == "RSCC":
		var u := unpack_rscc(raw)
		if not String(u.error).is_empty():
			return {"error": u.error}
		b = u.data
		shift = 0
	else:
		b = raw.slice(4)
	var r := _Res.new()
	r.b = b
	var big := r.u32()
	if not r.error.is_empty():
		return {"error": r.error}
	if big != 0:
		return {"error": "big-endian resources are not accepted"}
	r.u32()  # real64 (the flags below decide)
	r.u32()  # engine major
	r.u32()  # engine minor
	r.format_version = r.u32()
	if not r.error.is_empty():
		return {"error": r.error}
	if r.format_version > FORMAT_VERSION_MAX:
		return {"error": "resource format %d is newer than this reader" % r.format_version}
	var type := r.ustr()
	var import_metadata_offset := r.u64()
	var flags := r.u32()
	if not r.error.is_empty():
		return {"error": r.error}
	if flags & ~0xf:
		return {"error": "unknown resource flags %d" % flags}
	var named_ids := (flags & 1) != 0
	var uids := (flags & 2) != 0
	r.real = 8 if flags & 4 else 4
	var raw_uid := r.u64()
	var uid := raw_uid if uids else NO_UID
	var script_class := r.ustr() if flags & 8 else ""
	r.skip(11 * 4)
	var ns := r.count(4)
	for _i: int in ns:
		r.strings.append(r.ustr())
	var ne := r.count(8)
	var ext: Array[Dictionary] = []
	for _i: int in ne:
		var t := r.ustr()
		var path := r.ustr()
		ext.append({"type": t, "path": path, "uid": r.u64() if uids else NO_UID})
	var ni := r.count(12)
	var ints: Array[Array] = []
	for _i: int in ni:
		var path := r.ustr()
		ints.append([path, r.u64()])
	if not r.error.is_empty():
		return {"error": r.error}
	var resources: Array[Dictionary] = []
	for ir: Array in ints:
		var at: int = ir[1] - shift
		if not (at >= 0 and at < b.size()):
			return {"error": "internal resource outside the file"}
		r.p = at
		var t := r.ustr()
		var pc := r.count(8)
		var props: Array[Array] = []
		for _j: int in pc:
			var name := r.sname()
			if r.error.is_empty() and name.is_empty():
				r.fail("a property without a name")
			if not r.error.is_empty():
				break
			props.append([name, r.value(0)])
		if not r.error.is_empty():
			return {"error": r.error}
		resources.append({"path": ir[0], "type": t, "props": props})
	if not named_ids and resources.size() > 1:
		return {"error": "resources without named scene ids (an old format) are not accepted"}
	return {"error": "", "type": type, "format_version": r.format_version, "uid": uid,
		"import_metadata_offset": import_metadata_offset, "script_class": script_class, "ext": ext,
		"resources": resources}


## Every value inside a value, itself included, depth first.
static func _walk(v: Array, out: Array[Array]) -> void:
	out.append(v)
	if v[0] == K_ARR:
		for x: Array in v[1]:
			_walk(x, out)
	elif v[0] == K_DICT:
		for kv: Array in v[1]:
			_walk(kv[0], out)
			_walk(kv[1], out)


static func _path_text(v: Array) -> String:
	var names: PackedStringArray = v[1]
	var subnames: PackedStringArray = v[2]
	var s: String = ("/" if v[3] else "") + "/".join(names)
	if not subnames.is_empty():
		s += ":" + ":".join(subnames)
	return s


## Whether a node path, followed from a node `depth` levels below its scene's root, leaves the scene.
static func _leaves_scene(v: Array, depth: int) -> bool:
	if v[3]:
		return true
	var d := depth
	for n: String in v[1]:
		if n == "..":
			d -= 1
		elif n != ".":
			d += 1
		if d < 0:
			return true
	return false


static func _type_problem(t: String, at: String, found: Dictionary) -> void:
	if _re_code_type.search(t) != null:
		found["%s: holds a resource of type %s, which carries code" % [at, t]] = true
	elif t not in RESOURCE_TYPES:
		found["%s: holds a resource of type %s, which packs may not hold" % [at, t]] = true


## What a binary resource holds that a pack may not: code, loads outside the pack, signal hooks, method calls.
static func resource_problems(r: Dictionary, at: String) -> PackedStringArray:
	var found := {}
	var script_class: String = r.script_class
	if not script_class.is_empty():
		found["%s: a script class (%s)" % [at, script_class]] = true
	var import_metadata_offset: int = r.import_metadata_offset
	if import_metadata_offset != 0:
		found["%s: import settings inside the resource" % at] = true
	_type_problem(r.type, at, found)
	var ext: Array[Dictionary] = r.ext
	for x: Dictionary in ext:
		var xtype: String = x.type
		var xpath: String = x.path
		if _re_code_type.search(xtype) != null:
			found["%s: uses a %s" % [at, xtype]] = true
		var q := plain_path(xpath) if xpath.begins_with("res://") else ""
		if q.is_empty() or not q.begins_with("packs/"):
			found["%s: uses %s, which is not in a pack" % [at, xpath]] = true
		elif _re_code_path.search(q) != null:
			found["%s: uses code (%s)" % [at, xpath]] = true
	var resources: Array[Dictionary] = r.resources
	for ir: Dictionary in resources:
		var rtype: String = ir.type
		_type_problem(rtype, at, found)
		for prop: Array in ir.props:
			var name: String = prop[0]
			var v: Array = prop[1]
			if name == "script" and v[0] != K_NIL:
				found["%s: a script set on a resource of type %s" % [at, rtype]] = true
			var all: Array[Array] = []
			_walk(v, all)
			for x: Array in all:
				if x[0] == K_OBJ and x[1] == OBJ_INLINE:
					found["%s: loads %s by name" % [at, x[3]]] = true
				elif x[0] == K_OBJ and x[1] == OBJ_EXT and x[2] >= ext.size():
					found["%s: uses an external resource it does not list" % at] = true
				elif x[0] == K_OBJ and x[1] == OBJ_INTERNAL and x[2] >= resources.size():
					found["%s: uses an internal resource it does not hold" % at] = true
				elif x[0] == K_PATH and x[3]:
					found["%s: an absolute node path (%s)" % [at, _path_text(x)]] = true
			if rtype == "Animation":
				var m := _re_track.search(name)
				if m != null and m.get_string(1) == "type" and v[0] == K_STR and v[1] == "method":
					found["%s: an animation that calls methods" % at] = true
				if m != null and m.get_string(1) == "path" and v[0] == K_PATH and (v[1] as PackedStringArray).has(".."):
					found["%s: an animation that reaches outside its scene (%s)" % [at, _path_text(v)]] = true
			if rtype == "PackedScene" and name == "_bundled":
				for q: String in _scene_problems(v, at):
					found[q] = true
	return PackedStringArray(found.keys())


## A scene's packed nodes: classes from NODE_CLASSES, no scripts, no signal connections, no paths out of the scene.
static func _scene_problems(v: Array, at: String) -> PackedStringArray:
	if v[0] != K_DICT:
		return PackedStringArray(["%s: scene data that is not a dictionary" % at])
	var pairs: Array = v[1]
	var field := func(key: String) -> Array:
		for kv: Array in pairs:
			var k: Array = kv[0]
			if k[0] == K_STR and k[1] == key:
				return kv[1]
		return []
	var names: Array = field.call("names")
	var variants: Array = field.call("variants")
	var nodes: Array = field.call("nodes")
	var node_count: Array = field.call("node_count")
	var conns: Array = field.call("conn_count")
	var np: Array = field.call("node_paths")
	if names.is_empty() or names[0] != K_STRS or variants.is_empty() or variants[0] != K_ARR \
			or nodes.is_empty() or nodes[0] != K_INTS or node_count.is_empty() or node_count[0] != K_INT:
		return PackedStringArray(["%s: scene data that is not complete" % at])
	var found := PackedStringArray()
	if not conns.is_empty() and conns[0] == K_INT and conns[1] != 0:
		found.append("%s: signal connections" % at)
	var paths: Array = np[1] if not np.is_empty() and np[0] == K_ARR else []
	for x: Array in paths:
		if x[0] == K_PATH and (x[3] or (x[1] as PackedStringArray).has("..")):
			found.append("%s: a node path out of the scene (%s)" % [at, _path_text(x)])
	var N: PackedStringArray = names[1]
	var V: Array = variants[1]
	var D: PackedInt32Array = nodes[1]
	var n_count: int = node_count[1]
	var depth := PackedInt32Array()
	var i := 0
	var err := ""
	if n_count < 0 or n_count > D.size():
		err = "scene node count out of range"
	for n: int in (n_count if err.is_empty() else 0):
		# parent, owner, type, name, instance, property count
		if i + 6 > D.size():
			err = "scene node data ends early"
			break
		var parent := D[i]
		var type := D[i + 2]
		var instance := D[i + 4]
		var pc := D[i + 5]
		i += 6
		var d := 0
		if parent == -1:
			d = 0
		elif parent & FLAG_ID_IS_PATH:
			var idx := parent & FLAG_MASK
			if idx >= paths.size() or paths[idx][0] != K_PATH:
				err = "scene parent path out of range"
				break
			d = (paths[idx][1] as PackedStringArray).size() + 1
		elif parent >= 0 and parent < n:
			d = depth[parent] + 1
		else:
			err = "scene parent out of range"
			break
		depth.append(d)
		if type != TYPE_INSTANTIATED:
			if type < 0 or type >= N.size():
				err = "scene node type out of range"
				break
			var cls := N[type]
			if cls not in NODE_CLASSES:
				found.append("%s: holds a node of class %s (packs hold drawing, light and animation nodes only)"
					% [at, cls])
			if cls == "AnimationPlayer" and d == 0:
				found.append("%s: an animation player at the scene's root (its animations would reach outside)" % at)
		if instance != -1:
			if instance & FLAG_INSTANCE_IS_PLACEHOLDER:
				found.append("%s: a placeholder instance (it loads a scene later, by name)" % at)
			elif instance < 0 or instance >= V.size():
				err = "scene instance out of range"
				break
		if pc < 0 or pc * 2 > D.size() - i:
			err = "scene property count out of range"
			break
		for _j: int in pc:
			var name_idx := D[i] & FLAG_PROP_NAME_MASK
			var value_idx := D[i + 1]
			i += 2
			if name_idx >= N.size() or value_idx < 0 or value_idx >= V.size():
				err = "scene property out of range"
				break
			var name := N[name_idx]
			var value: Array = V[value_idx]
			if name == "script" and value[0] != K_NIL:
				found.append("%s: a script set on a node" % at)
			if name == "root_node":
				found.append("%s: an animation player with its own root (its animations could reach outside)" % at)
			var all: Array[Array] = []
			_walk(value, all)
			for x: Array in all:
				if x[0] == K_PATH and _leaves_scene(x, d):
					found.append("%s: a node path out of the scene (%s)" % [at, _path_text(x)])
		if not err.is_empty():
			break
		if i >= D.size():
			err = "scene node data ends early"
			break
		var gc := D[i]
		i += 1
		if gc < 0 or gc > D.size() - i:
			err = "scene group count out of range"
			break
		i += gc
	if not err.is_empty():
		found.append("%s: %s" % [at, err])
	return found
