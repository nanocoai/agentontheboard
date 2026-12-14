extends "res://tests/test_board.gd".FakeBoard
## A padel club's board for the tests of proofs (test_proof_waits, test_proof_thread): test_board's board in memory, with
## proofs as spec/docs/board.md (Proof) says: who may approve one and who sees its photo, Approve, Reject, the photo's
## address, the waiting filter; and what the server's feed tells the viewer of them (feed()). `club()` puts the app in the
## club: Alice (an admin), Bob, Carol and Yael with a name in Hebrew, and Scout, an agent.

const SportWords := preload("res://tests/test_sport_words.gd")

const DAY := "2026-01-01"
const YAEL := "יעל כהן"

var admins := ["alice"]
var photos := {}             ## a proof's thread -> its photo's bytes (none: 404)
var photo_reads := 0
var photo_fails: Array = []  ## the next photos' refusals, as `fails`
var photo_frames := 0
var posted_state := "held"   ## how a proof stands right after it is posted ("checking": a check reads it first)


func person(id: String) -> Dictionary:
	return {"id": "yael", "name": YAEL, "kind": "human"} if id == "yael" else super(id)


func proof(author: String, minutes := 45, kind := "padel", source := "photo", state := "held", note := "", more := {}) -> Dictionary:
	var t := add(author, "%d min of %s, Thu 1 Jan" % [minutes, kind], note)
	t["proof"] = {"person": author, "date": DAY, "minutes": minutes, "kind": kind, "source": source, "state": state}
	if state == "held":
		t["proof"]["held_reason"] = "No photo: it counts when a teammate approves it." if source == "peer" \
			else "It counts when an admin or a teammate approves it."
	(t["proof"] as Dictionary).merge(more, true)
	if source == "photo":
		photos[t["id"]] = jpeg()
	return t


## The first text in a tree that has a word no club's screen says (the list of test_sport_words), with that word; "" for
## none. The demos have no proof, so that test does not see these screens. Left out: the app's own name, this stand-in's
## name and address, and the server's own answer to an Approve that came too late (the words of its web pages).
static func office_word(n: Node) -> String:
	for text in SportWords.texts_of(n, PackedStringArray()):
		for own: String in SportWords.ALLOWED + ["Test Office", "https://office.example.com", "This activity is approved: there is nothing to approve."]:
			text = text.replace(own, "")
		for list: String in [SportWords.WORDS_CASED, SportWords.WORDS]:
			var m := RegEx.create_from_string(list).search(text)
			if m != null:
				return "%s: %s" % [m.get_string(), text]
	return ""


## A small photo: wide, red on its left side and blue on its right.
static func jpeg(px := Vector2i(64, 32)) -> PackedByteArray:
	var img := Image.create(px.x, px.y, false, Image.FORMAT_RGB8)
	img.fill_rect(Rect2i(0, 0, px.x / 2, px.y), Color.RED)
	img.fill_rect(Rect2i(px.x / 2, 0, px.x / 2, px.y), Color.BLUE)
	return img.save_jpg_to_buffer(0.95)


func may_approve(t: Dictionary) -> bool:
	return not me.is_empty() and person(me)["kind"] == "human" and t["author"] != me and t["proof"]["state"] in ["held", "checking"]


func may_see(t: Dictionary) -> bool:
	return not me.is_empty() and (t["author"] == me or me in admins or may_approve(t))


func summary(t: Dictionary) -> Dictionary:
	var s := super(t)
	if t.has("proof"):
		var p: Dictionary = t["proof"]
		s["proof"] = {"state": p["state"]} if p["state"] == "deleted" \
			else {"state": p["state"], "minutes": p["minutes"], "kind": p["kind"], "date": p["date"]}
	return s


func view(t: Dictionary) -> Dictionary:
	var v := super(t)
	if not t.has("proof"):
		return v
	var p: Dictionary = (t["proof"] as Dictionary).duplicate(true)
	if p.has("approved_by"):
		p["approved_by"] = person(p["approved_by"])
	if p["source"] == "photo" and p["state"] != "deleted" and may_see(t):
		p["image"] = "/v0/board/proofs/%s/image" % t["id"]
	v["proof"] = p if p["state"] != "deleted" else {"person": p["person"], "source": p["source"], "state": "deleted"}
	v["can"]["approve"] = may_approve(t)
	v["can"]["resolve"] = not me.is_empty() and (t["author"] == me or me in admins)
	return v


func decide(t: Dictionary, state: String, by := "") -> void:
	t["proof"]["state"] = state
	t["proof"].erase("held_reason")
	t["proof"].erase("approved_by")
	if state == "approved":
		t["proof"]["counted_minutes"] = t["proof"]["minutes"]
		if not by.is_empty():
			t["proof"]["approved_by"] = by


func answer(method: int, path: String, body: Variant) -> Array:
	var refuse := func(status: int, code: String, message: String) -> Array:
		return [status, {"error": {"code": code, "message": message}}]
	if path.begins_with("/threads?filter=waiting") and not me.is_empty():
		return [200, {"threads": threads.filter(func(t: Dictionary) -> bool:
			return side(me) in waiting_on(t) or (t.has("proof") and t["proof"]["state"] == "held" and may_approve(t))).map(summary), "next": null}]
	if method == HTTPClient.METHOD_POST and path == ActivityApi.PROOFS:
		var sent: Dictionary = body
		return [201, view(proof(me, int(sent["minutes"]), String(sent["kind"]), "photo" if sent.has("image") else "peer", posted_state))]
	var parts := path.get_slice("?", 0).split("/", false)
	var t := find(parts[1].uri_decode()) if parts.size() > 2 else {}
	if method == HTTPClient.METHOD_POST and t.has("proof"):
		if parts[0] == "proofs" and parts[2] == "reject":
			if not me in admins:
				return refuse.call(403, "forbidden", "Only an admin can reject it.")
			if t["proof"]["state"] == "rejected":
				return refuse.call(409, "invalid", "This activity was rejected already.")
			decide(t, "rejected")
			return [200, view(t)]
		if parts[2] == "replies" and bool((body as Dictionary).get("approve", false)):
			if not may_approve(t):
				return refuse.call(403, "forbidden", "This activity is %s: there is nothing to approve." % t["proof"]["state"])
			var text := String((body as Dictionary).get("body", ""))
			reply(t, me, text if not text.is_empty() else "Approved.", true)
			decide(t, "approved", me)
			return [201, view(t)]
	return super(method, path, body)


## Link.board_file's part: a photo's bytes for who may see it.
func file(path: String, _most: int) -> Dictionary:
	photo_reads += 1
	for i in photo_frames:
		await tree.process_frame
	var id := path.trim_prefix("/proofs/").trim_suffix("/image").uri_decode()
	var t := find(id)
	var no := func(status: int, code: String, message: String) -> Dictionary:
		return BoardApi.file_result({"ok": false, "status": status, "data": {"error": {"code": code, "message": message}} if status > 0 else null})
	if not photo_fails.is_empty():
		var f: Dictionary = photo_fails.pop_front()
		return no.call(f["status"], f["code"], f["message"])
	if not may_see(t):
		return no.call(403, "forbidden", "Only its author, an admin, or a teammate who may approve it sees this photo.")
	if not photos.has(id):
		return no.call(404, "not_found", "This proof has no photo.")
	return BoardApi.file_result({"ok": true, "status": 200, "bytes": photos[id]})


## What the server's feed says of proofs to the viewer: activity.<viewer>.proofs ({} with nothing to say).
func feed() -> Dictionary:
	var out := {}
	var one := func(t: Dictionary) -> Dictionary:
		var p: Dictionary = t["proof"]
		return {"thread": t["id"], "minutes": p["minutes"], "kind": p["kind"], "date": p["date"], "source": p["source"], "at": t["created_at"]}
	var asks := threads.filter(func(t: Dictionary) -> bool: return t.has("proof") and t["proof"]["state"] == "held" and may_approve(t)).map(
		func(t: Dictionary) -> Dictionary: return (one.call(t) as Dictionary).merged({"person": t["author"]}))
	var mine := threads.filter(func(t: Dictionary) -> bool: return t.has("proof") and t["author"] == me and t["proof"]["state"] != "deleted").map(
		func(t: Dictionary) -> Dictionary:
			var d := (one.call(t) as Dictionary).merged({"state": t["proof"]["state"]})
			for k: String in ["counted_minutes", "approved_by"]:
				if t["proof"].has(k):
					d[k] = t["proof"][k]
			return d)
	mine.reverse()
	if not asks.is_empty():
		out["approve"] = asks
	if not mine.is_empty():
		out["mine"] = mine
	return out


## The whole feed of the club for the viewer (`me`), with what this board says of proofs.
func club() -> Dictionary:
	var s: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://demo/feed.json"))
	s["generated_at"] = "2026-01-01T12:00:00Z"
	var office: Dictionary = s["office"]
	office["name"] = "Padel Friends"
	office["utc_offset_minutes"] = 0
	office["world"] = {"theme": "padel", "activity": true, "players": 4, "max_players": 12, "full": false}
	office["rules"] = {"sport": {"active_day_minutes": 20, "pay_days": 7, "percent": {"photo": 70, "peer": 70, "health_connect": 100}}}
	s["people"].append({"id": "yael", "name": YAEL, "kind": "human", "avatar": s["people"][0]["avatar"]})
	s["waits"] = []
	if me.is_empty():
		s.erase("viewer")
	else:
		s["viewer"] = {"person": me, "roles": ["member", "admin"] if me in admins else ["member"], "can": s["viewer"]["can"]}
	s["activity"] = activity()
	return s


func activity() -> Dictionary:
	var all := {}
	for id: String in ["alice", "bob", "carol", "yael"]:
		all[id] = {"today": {"date": DAY, "minutes": 0, "counted": 0, "active": false, "xp": 0}}
	if not me.is_empty() and not feed().is_empty():
		(all.get_or_add(me, {}) as Dictionary)["proofs"] = feed()
	return all


## What the live socket brings when a proof changed: the activity section, and (an Approve, a post) the board's event.
func push(thread := "") -> void:
	Feed.apply_update({"replace": {"activity": activity()},
		"events": [{"source": "board", "kind": "reply", "subject": {"kind": "thread", "ref": "board:" + thread}}] if not thread.is_empty() else []})
