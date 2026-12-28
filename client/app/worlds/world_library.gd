# SPDX-License-Identifier: Apache-2.0
extends RefCounted
## A local world is a named copy of a bundled demo. Only its name, player and venue are saved.
## Invites and online worlds keep using the server's own feed. Garden stars use GardenBook.

const GardenBook := preload("res://app/worlds/school/garden_book.gd")
const GardenHome := preload("res://app/worlds/school/garden_home.gd")
const VENUES := {
	"skyline": {"base": "office", "ref": "default:skyline", "name": "Skyline Office",
		"label": "OFFICE", "text": "Meet the team above the city. Find the meeting about fewer meetings."},
	"marina": {"base": "padel", "ref": "padel:marina", "name": "Marina Padel",
		"label": "PADEL", "text": "Tap court 2 for a game by the sea. Watch a rally on court 1 from the terrace."},
	"summit": {"base": "soccer", "ref": "soccer:summit", "name": "Summit Stadium",
		"label": "SOCCER", "text": "Play 4v4 under the floodlights. Pass, shoot and cheer with your team in the mountains."},
	"garden": {"base": "school", "ref": "school:butterfly_garden", "name": "Butterfly Garden",
		"label": "CLASSROOM", "text": "Grow flowers and paint wings with Poppy. Earn nine stars to start the dance."},
	"office": {"base": "office", "name": "Office", "label": "OFFICE",
		"text": "Meet the team, decorate your desk and celebrate a job well done."},
	"padel": {"base": "padel", "name": "Padel Club", "label": "PADEL",
		"text": "Play on the club courts. Practice your serve and look for the perfect chance to smash."},
	"soccer": {"base": "soccer", "name": "Soccer Stadium", "label": "SOCCER",
		"text": "Take the field in a 4v4 game, or enter the club to watch the league match."},
	"school": {"base": "school", "name": "Classroom", "label": "CLASSROOM",
		"text": "Visit the original classroom. Meet your classmates and explore the reading corner."},
}
const GALLERY := "res://app/worlds/gallery/"
const SAVE_FILE := "user://local-worlds.json"
const MAX_BYTES := 1024 * 1024
const STUDIO := "res://demo/feed.json"
var path: String


func _init(save_path := SAVE_FILE) -> void:
	path = save_path


static func source(kind: String) -> String:
	var base := String(VENUES.get(kind, {}).get("base", ""))
	return STUDIO if base == "office" else String(WorldTheme.DEMOS.get(base, ""))


static func available(kind: String) -> bool:
	if not VENUES.has(kind) or not WorldTheme.opens(VENUES[kind].base) or not FileAccess.file_exists(source(kind)):
		return false
	return kind != "garden" or GardenBook.available()


static func art(kind: String) -> String:
	match kind:
		"garden": return GardenHome.MENU.path_join("class-garden.webp")
		"school": return GardenHome.MENU.path_join("school.webp")
		_: return GALLERY + kind + ".webp" if VENUES.has(kind) else ""


static func detail(kind: String) -> String:
	if kind == "garden" and GardenBook.available():
		return GardenHome.MENU.path_join("friends.webp")
	if kind in ["skyline", "summit", "marina"]:
		return GALLERY + kind + "_players.webp"
	return ""


static func make(kind: String, title := "", player := "") -> Dictionary:
	if kind == "garden" or not available(kind):
		return {}
	var name := OfficePeek.clean_name(title).left(32).strip_edges()
	var nickname := OfficePeek.clean_name(player).left(18).strip_edges()
	return {"kind": kind, "title": name if not name.is_empty() else VENUES[kind].name, "player": nickname}


## Nothing in the library controls paths or team membership. Ignore a broken file and do not overwrite it.
func _read() -> Variant:
	if not FileAccess.file_exists(path):
		return []
	var file := FileAccess.open(path, FileAccess.READ)
	if file == null or file.get_length() > MAX_BYTES:
		return null
	var json := JSON.new()
	if json.parse(file.get_as_text()) != OK or not json.data is Array:
		return null
	return json.data


func saved() -> Array[Dictionary]:
	var data: Variant = _read()
	var out: Array[Dictionary] = []
	if data is Array:
		for row: Variant in data:
			if row is Dictionary and row.get("kind") is String and row.get("title") is String and row.get("player") is String:
				var entry := make(row.kind, row.title, row.player)
				if not entry.is_empty():
					out.append(entry)
	return out


func save(entry: Dictionary) -> Error:
	if entry.is_empty() or not entry.get("kind") is String or not entry.get("title") is String \
			or not entry.get("player") is String or make(entry.kind, entry.title, entry.player) != entry:
		return ERR_INVALID_DATA
	var data: Variant = _read()
	if data == null:
		return ERR_FILE_CORRUPT
	# Saving the same named world moves it to the front. Keep worlds from other builds in this file.
	(data as Array).erase(entry)
	(data as Array).push_front(entry)
	return _write(data)


## Only a confirmed selection from saved() reaches here. Retain hidden rooms from other builds.
func forget(entry: Dictionary) -> Error:
	var data: Variant = _read()
	if data == null:
		return ERR_FILE_CORRUPT
	if not entry.get("kind") is String or not available(entry.kind) or not (data as Array).has(entry):
		return ERR_DOES_NOT_EXIST
	(data as Array).erase(entry)
	return _write(data)


func _write(data: Array) -> Error:
	var bytes := JSON.stringify(data).to_utf8_buffer()
	if bytes.size() > MAX_BYTES:
		return ERR_OUT_OF_MEMORY
	var temp := path + ".new"
	var file := FileAccess.open(temp, FileAccess.WRITE)
	if file == null or not file.store_buffer(bytes):
		return ERR_FILE_CANT_WRITE
	file.flush()
	var result := file.get_error()
	file.close()
	if result != OK:
		return result
	return DirAccess.rename_absolute(ProjectSettings.globalize_path(temp), ProjectSettings.globalize_path(path))


static func snapshot_for(entry: Dictionary) -> Dictionary:
	var kind := String(entry.get("kind", ""))
	if entry.is_empty() or not available(kind) or kind == "garden":
		return {}
	var raw: Variant = JSON.parse_string(FileAccess.get_file_as_string(source(kind)))
	if not raw is Dictionary:
		return {}
	var data: Dictionary = raw
	var place: Dictionary = data.office
	var venue: Dictionary = VENUES[kind]
	if venue.has("ref"):
		place.layout["ref"] = venue.ref
	place["name"] = entry.title
	place.theme["sign_text"] = entry.title.to_upper()
	place["id"] = "local-" + kind + "-" + String(entry.title).sha256_text().left(10)
	var viewer := String(data.viewer.person)
	if not String(entry.player).is_empty():
		for person: Dictionary in data.people:
			if person.id == viewer:
				person["name"] = entry.player
				person.avatar["name"] = entry.player
				break
	if kind in ["marina", "skyline"]:
		# A request left open in the example feed would cover the court as soon as it appears.
		var challenges: Array = data.matches.get("challenges", [])
		data.matches["challenges"] = challenges.filter(func(c: Dictionary) -> bool:
			return c.get("state") != "open" or c.get("to") != viewer)
	if kind == "skyline":
		_skyline_team(data)
	if kind in ["skyline", "summit"]:
		# City lights and a 19:00 kickoff. Shared worlds keep their own time and players can still choose Day.
		place.timezone = "Asia/Tokyo"
		place.utc_offset_minutes = 540.0
	return data


## A larger studio team for the local tour. These people never appear in an online office.
static func _skyline_team(data: Dictionary) -> void:
	for colleague: Array in [
		["aya", "Pixel", "coral", "03", "Designing a bigger coffee cup", "One more pixel to the left."],
		["jo", "Tab", "sky", "04", "Closing 37 browser tabs", "I was using all of those."],
		["lee", "Bean", "gold", "09", "Fixing the coffee machine", "Coffee is a team sport."],
		["max", "Zoom", "violet", "11", "Planning a meeting about fewer meetings", "We can do this in five minutes."],
	]:
		var id := String(colleague[0])
		data.people.append({"id": id, "kind": "human", "name": id.capitalize(), "seat": "desk_" + colleague[3],
			"avatar": {"name": colleague[1], "cast": "default:bot-" + colleague[2]}, "tagline": colleague[5]})
		data.presence[id] = {"state": "working" if id != "lee" else "around", "since": data.generated_at,
			"last_active_at": data.generated_at, "activity": colleague[4]}
		var score: Dictionary = data.scores.carol.duplicate(true)
		score.history = []
		data.scores[id] = score
