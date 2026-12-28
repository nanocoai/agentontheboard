# SPDX-License-Identifier: Apache-2.0
class_name SchoolFeed
extends RefCounted
## The school's own numbers from the feed (docs/worlds.md), read here only, so the HUD, the whiteboard and the star
## chart never parse the feed themselves. A server's classroom (theme school) sends them, to a child with their own part
## only (nobody else in checked and sent, no other child's stars); the demo feed (res://demo/school.json, made by
## tools/make_school_demo.gd) shows the whole class's. The classroom shows well without tasks and stars too, as an older
## server sends it (SchoolHud, SchoolBoard):
##   tasks          the feed's `tasks` section: {date (the class's day, YYYY-MM-DD), today: [{id, title, icon, stars,
##                  checked: [person ids], sent: [person ids]}]}: today's tasks on the whiteboard, each with the stars
##                  it gives, the children whose work the teacher checked and those whose work waits for the
##                  teacher's check
##   my stars       scores.<person id>.stars: {today, week, streak (days in a row with a checked task)}
##   class stars    team.stars: {today, week}: the whole class's
##   class level    team.office_level: {n, name, score}: the class's level, which grows with its stars
##   the teacher    office.world.teacher: the teacher's person id

## Today's tasks, at most `limit`: [{id, title, icon, stars, checked: PackedStringArray, sent: PackedStringArray}].
static func tasks(limit := 3) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var list: Variant = _dict(Feed.snapshot, "tasks").get("today", [])
	for t: Variant in list if list is Array else []:
		if not (t is Dictionary) or out.size() >= limit:
			continue
		var d: Dictionary = t
		var title := String(d.get("title", "")).strip_edges()
		if OfficeActions.local:
			title = Hebrew.say(title)
		if title.is_empty():
			continue
		out.append({"id": String(d.get("id", "")), "title": title, "icon": String(d.get("icon", "")),
			"stars": clampi(int(d.get("stars", 1)), 0, 5), "checked": _ids(d.get("checked", [])),
			"sent": _ids(d.get("sent", []))})
	return out


## The class's day as the tasks name it (YYYY-MM-DD), else today in the world's own time.
static func day() -> String:
	var d := String(_dict(Feed.snapshot, "tasks").get("date", ""))
	if d.length() == 10:
		return d
	var off := float(Feed.office().get("utc_offset_minutes", 0.0)) * 60.0 if typeof(Feed.office().get("utc_offset_minutes")) == TYPE_FLOAT else 0.0
	return Time.get_date_string_from_unix_time(int(Feed.now() + off))


## "Monday 7 January": the class's day for the whiteboard.
static func day_words() -> String:
	var d := day()
	var t := Time.get_unix_time_from_datetime_string(d + "T12:00:00")
	if d.length() != 10 or t <= 0:
		return ""
	var dt := Time.get_datetime_dict_from_unix_time(int(t))
	var days := ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
	var months := ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
		"November", "December"]
	return "%s %d %s" % [Hebrew.say(days[int(dt["weekday"]) % 7]), int(dt["day"]), Hebrew.say(months[(int(dt["month"]) - 1) % 12])]


## A person's stars: {today, week, streak, known}; `known` is false when the feed has none for them (then all are 0).
static func stars(id: String) -> Dictionary:
	var s: Variant = Feed.score(id).get("stars", null)
	if not (s is Dictionary):
		return {"today": 0, "week": 0, "streak": 0, "known": false}
	var d: Dictionary = s
	return {"today": maxi(0, int(d.get("today", 0))), "week": maxi(0, int(d.get("week", 0))),
		"streak": maxi(0, int(d.get("streak", 0))), "known": true}


## The whole class's stars: {today, week}.
static func class_stars() -> Dictionary:
	var s := _dict(_dict(Feed.snapshot, "team"), "stars")
	return {"today": maxi(0, int(s.get("today", 0))), "week": maxi(0, int(s.get("week", 0)))}


## The class's level: {n, name}; n is 0 when the feed has none.
static func class_level() -> Dictionary:
	var l := _dict(_dict(Feed.snapshot, "team"), "office_level")
	return {"n": int(l.get("n", 0)), "name": String(l.get("name", ""))}


## The children of the class: the shown people but the teacher, in the feed's order: [id].
static func children() -> PackedStringArray:
	var out := PackedStringArray()
	var t := SchoolWorld.teacher()
	for p: Dictionary in Feed.shown_people():
		var id := String(p.get("id", ""))
		if id != t and String(p.get("kind", "human")) == "human":
			out.append(id)
	return out


static func _ids(v: Variant) -> PackedStringArray:
	var out := PackedStringArray()
	for x: Variant in v if v is Array else []:
		if x is String and not (x as String).is_empty():
			out.append(x)
	return out


static func _dict(d: Dictionary, key: String) -> Dictionary:
	var v: Variant = d.get(key, null)
	return v if v is Dictionary else {}
