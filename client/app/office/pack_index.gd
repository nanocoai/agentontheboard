extends RefCounted
## Finds content packs (res://packs/<id>/pack.json, spec/v0/pack.schema.json) and the things inside them: packs
## the app holds, and packs PackStore downloaded and mounted.

static var _cache: Dictionary = {}


## Where a pack's folder is: res://packs/<id> (the open default pack), or res://packs/private/<id> for a pack linked
## in locally that public builds leave out (client/packs/README.md).
static func pack_dir(id: String) -> String:
	var open := "res://packs/%s" % id
	var linked := "res://packs/private/%s" % id
	if not DirAccess.dir_exists_absolute(open) and DirAccess.dir_exists_absolute(linked):
		return linked
	return open


## Whether pack `id` is here: in the app (res://packs/<id> or res://packs/private/<id>), or mounted by PackStore.
static func has_pack(id: String) -> bool:
	return FileAccess.file_exists(pack_dir(id).path_join("pack.json"))


## Forgets what was read about a pack, so its pack.json is read again (PackStore calls it after a mount).
static func forget(id: String) -> void:
	_cache.erase(id)


static func manifest(id: String) -> Dictionary:
	if _cache.has(id):
		return _cache[id]
	var text := FileAccess.get_file_as_string(pack_dir(id).path_join("pack.json"))
	var data: Variant = JSON.parse_string(text) if not text.is_empty() else null
	var m: Dictionary = data if typeof(data) == TYPE_DICTIONARY else {}
	if m.is_empty():
		push_warning("packs: no pack.json for %s" % id)
	_cache[id] = m
	return m


static func character(pack: String, id: String) -> Dictionary:
	for c: Dictionary in manifest(pack).get("cast", []):
		if c.get("id") == id:
			return c
	return {}


## A layout entry, with its "details" file (signs, effects, lights, look) merged in under the entry's own keys.
static func layout(pack: String, id: String) -> Dictionary:
	var layouts: Array = manifest(pack).get("layouts", [])
	for l: Dictionary in layouts:
		if id.is_empty() or l.get("id") == id:
			var out := l.duplicate()
			var details := String(l.get("details", ""))
			if details != "" and not details.contains(".."):
				var text := FileAccess.get_file_as_string(pack_dir(pack).path_join(details))
				var d: Variant = JSON.parse_string(text) if not text.is_empty() else null
				if typeof(d) == TYPE_DICTIONARY:
					for k: String in d:
						if not out.has(k):
							out[k] = d[k]
						elif out[k] is Array and d[k] is Array:
							out[k] = _merge_by_id(out[k], d[k])
				else:
					push_warning("packs: %s: cannot read layout details %s" % [pack, details])
			return out
	return {}


## Entries with an id (rooms, seats) in both lists: the layout entry's keys win, the details add the rest (a room's
## door, a seat's chair).
static func _merge_by_id(entries: Array, details: Array) -> Array:
	var by_id := {}
	for e: Variant in details:
		if e is Dictionary and (e as Dictionary).has("id"):
			by_id[String((e as Dictionary)["id"])] = e
	var out := []
	for e: Variant in entries:
		if e is Dictionary and by_id.has(String((e as Dictionary).get("id", ""))):
			var m := (e as Dictionary).duplicate()
			var more: Dictionary = by_id[String((e as Dictionary)["id"])]
			for k: String in more:
				if not m.has(k):
					m[k] = more[k]
			out.append(m)
		else:
			out.append(e)
	return out


static func item(pack: String, id: String) -> Dictionary:
	for it: Dictionary in manifest(pack).get("items", []):
		if it.get("id") == id:
			return it
	return {}
