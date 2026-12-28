# SPDX-License-Identifier: Apache-2.0
extends RefCounted
## One small save per local world. A hosted class always uses the server's roster and scores.
## Only garden progress is saved here. A player can use a nickname, and no name enters a file path.

const ROOT := "user://butterfly-gardens"
const SOURCE := "res://demo/school.json"
const TITLE := "Butterfly Garden"
const HERO := "Poppy"
const TASKS := ["Grow three flowers", "Paint the wings", "Meet three butterflies"]
const LIMIT := 30
const SIZE_LIMIT := 8192

var folder: String


func _init(path := ROOT) -> void:
	folder = path


static func available() -> bool:
	return WorldTheme.opens("school") and FileAccess.file_exists(SOURCE) \
		and FileAccess.file_exists("res://packs/school/butterfly_garden/layout.json")


static func clean(s: String, limit := LIMIT) -> String:
	return OfficePeek.clean_name(s).left(limit).strip_edges()


static func new_page(title := TITLE, player := HERO) -> Dictionary:
	return {"version": 1, "id": "", "title": clean(title), "player": clean(player, 18), "round": 0,
		"flowers": 0, "paint": 0, "friends": 0, "evening": false}


static func _id_ok(id: String) -> bool:
	return id.length() == 24 and id.is_valid_hex_number(false) and id == id.to_lower()


static func _valid(page: Dictionary, id: String) -> bool:
	if page.get("version") != 1 or page.get("id") != id or not _id_ok(id) or not page.get("evening") is bool:
		return false
	if page.has("squishies") and not Squishies.valid(page.squishies):
		return false
	for key: String in ["title", "player"]:
		if not page.get(key) is String or String(page[key]).is_empty() or clean(page[key], LIMIT if key == "title" else 18) != page[key]:
			return false
	for key: String in ["round", "flowers", "paint", "friends"]:
		if typeof(page.get(key)) not in [TYPE_FLOAT, TYPE_INT] or int(page[key]) != page[key] or int(page[key]) < 0:
			return false
	return int(page["round"]) <= 9999 and int(page["flowers"]) <= 7 and int(page["paint"]) <= 3 and int(page["friends"]) <= 7 \
		and (int(page["paint"]) == 0 or int(page["flowers"]) == 7) and (int(page["friends"]) == 0 or int(page["paint"]) == 3)


func read(id: String) -> Dictionary:
	if not _id_ok(id):
		return {}
	var path := folder.path_join(id + ".json")
	if not FileAccess.file_exists(path):
		return {}
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null or f.get_length() > SIZE_LIMIT:
		return {}
	var parser := JSON.new()
	if parser.parse(f.get_as_text()) != OK or not parser.data is Dictionary or not _valid(parser.data, id):
		return {}
	var page: Dictionary = parser.data
	for key: String in ["round", "flowers", "paint", "friends"]:
		page[key] = int(page[key])
	return page


func pages() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	if DirAccess.dir_exists_absolute(folder):
		for file in DirAccess.get_files_at(folder):
			if not file.ends_with(".json"):
				continue
			var page := read(file.get_basename())
			if not page.is_empty():
				out.append(page)
		out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
			return FileAccess.get_modified_time(folder.path_join(a["id"] + ".json")) > FileAccess.get_modified_time(folder.path_join(b["id"] + ".json")))
	return out


## A second garden made with the suggested name must be easy to tell apart from the first.
func next_title() -> String:
	var taken := {}
	for page in pages():
		taken[page["title"]] = true
	var candidate := Hebrew.say(TITLE)
	var index := 1
	while taken.has(candidate):
		index += 1
		candidate = "%s %d" % [Hebrew.say(TITLE), index]
	return candidate


func create(title: String, player: String) -> Dictionary:
	var page := new_page(title, player)
	page["id"] = Crypto.new().generate_random_bytes(12).hex_encode()
	return page if save(page) == OK else {}


func save(page: Dictionary) -> Error:
	var id := String(page.get("id", ""))
	if not _valid(page, id):
		return ERR_INVALID_DATA
	var err := DirAccess.make_dir_recursive_absolute(folder)
	if err != OK:
		return err
	var path := folder.path_join(id + ".json")
	var temp := path + ".new"
	var f := FileAccess.open(temp, FileAccess.WRITE)
	if f == null:
		return FileAccess.get_open_error()
	var data := JSON.stringify(page).to_utf8_buffer()
	if data.size() > SIZE_LIMIT or not f.store_buffer(data):
		return ERR_FILE_CANT_WRITE
	f.flush()
	err = f.get_error()
	f.close()
	if err != OK:
		return err
	return DirAccess.rename_absolute(temp, path)


static func count(mask: int) -> int:
	return (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1)


static func done(page: Dictionary) -> bool:
	return int(page["flowers"]) == 7 and int(page["paint"]) == 3 and int(page["friends"]) == 7


static func stars(page: Dictionary) -> int:
	return int(page["round"]) * 9 + count(page["flowers"]) + int(page["paint"]) + count(page["friends"])


static func stars_text(page: Dictionary) -> String:
	var total := stars(page)
	return Hebrew.say("1 star") if total == 1 else Hebrew.say("%d stars") % total


## Derive the local world from the bundled classroom, keeping its child-only theme, navigation and actions.
## A game opened from a link never calls this function. The id "" is the disposable --world=garden preview.
static func snapshot_for(page: Dictionary) -> Dictionary:
	if not available():
		return {}
	var raw: Variant = JSON.parse_string(FileAccess.get_file_as_string(SOURCE))
	if not raw is Dictionary:
		return {}
	var data: Dictionary = raw
	var office: Dictionary = data["office"]
	office["id"] = "garden-" + (String(page["id"]) if not String(page["id"]).is_empty() else "preview")
	office["name"] = page["title"]
	office["theme"]["sign_text"] = page["title"]
	office["layout"] = {"ref": WorldTheme.GARDEN}
	var viewer := String(data["viewer"]["person"])
	data["people"][0]["name"] = page["player"]
	data["people"][1]["name"] = "Clover"
	# Both front seats face the player when they first enter the garden.
	data["presence"][data["people"][1]["id"]]["state"] = "working"
	# At this table the reverse seats are in the close camera's line of sight. Give their
	# students places in the reading and art corners while they are visiting this garden.
	for i in [6, 7]:
		data["presence"][data["people"][i]["id"]]["state"] = "around"
	data["tasks"] = {"date": Time.get_date_string_from_system(), "today": []}
	# Garden stars span all rounds. Keep them separate from daily, teacher-checked scores.
	data["scores"][viewer].erase("stars")
	var shelf := Squishies.fresh()
	if Squishies.valid(page.get("squishies")):
		shelf.owned = page.squishies.owned.duplicate()
		shelf.sealed = page.squishies.sealed
	data.shop.squishies = shelf
	# Garden stars are never spent. Each new star also earns two local coins.
	var balance: Dictionary = data.scores[viewer]
	balance.coins = maxi(0, int(balance.coins) + stars(page) * Squishies.PER_STAR - Squishies.paid(shelf))
	balance.spent = int(balance.get("spent", 0)) + Squishies.paid(shelf)
	apply_progress(data, page)
	return data


static func apply_progress(data: Dictionary, page: Dictionary) -> void:
	var viewer := String(data["viewer"]["person"])
	var finished := [int(page["flowers"]) == 7, int(page["paint"]) == 3, int(page["friends"]) == 7]
	var tasks: Array = []
	for i in TASKS.size():
		tasks.append({"id": "garden-%d" % i, "title": TASKS[i], "stars": 3,
			"checked": [viewer] if finished[i] else [], "sent": []})
	data["tasks"]["today"] = tasks
