extends Node
## Checks a proof on the app's board (BoardPanel, ProofCard, ProofPhoto, PhotoView) against a stand-in club
## (proof_board.gd): the list's tags and Post proof; a proof's thread for a teammate (the photo, the facts, what to look
## for, Approve with the minutes it counts, the photo gone once it is decided), for an admin (Reject after a second
## press), for its author, for a guest; a proof without a photo; one approved or refused by somebody else while it is open
## here, or a moment before the press; a name in Hebrew; a photo that is gone, refused, late, or no picture; a server
## without proofs in its answers; answers that break the board's schema; the photo turned as it was taken (EXIF, the eight
## ways, JPEG and PNG), shown large, and let go with the panel: none of it in a file; and the photo as Link reads it from
## an office, over HTTP (office_stub.gd).
## A scene, not a --script run (the app's autoloads). After an import:
##   Godot --headless --path client res://tests/test_proof_thread.tscn

const ProofBoard := preload("res://tests/proof_board.gd")
const ErrorLog := preload("res://tests/test_board.gd").ErrorLog
const OfficeStub := preload("res://tests/office_stub.gd")

var _checks := 0
var _failed := 0


func _ready() -> void:
	_turned()
	await _list()
	await _teammate()
	await _admin()
	await _author_and_guest()
	await _decided_elsewhere()
	await _without_photo()
	await _photo_troubles()
	await _large()
	await _let_go()
	await _over_http()
	await _older_server()
	await _odd_answers()
	await _phone()
	print("test_proof_thread: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


# --- the picture -------------------------------------------------------------------------------------------------

## A picture stored in each of EXIF's eight orientations comes out the way it was taken: told by its four corners.
func _turned() -> void:
	var img := Image.create(64, 32, false, Image.FORMAT_RGB8)
	var colours := {"R": Color.RED, "B": Color.BLUE, "G": Color.GREEN, "W": Color.WHITE}
	var at := {"R": Vector2i(0, 0), "B": Vector2i(32, 0), "G": Vector2i(0, 16), "W": Vector2i(32, 16)}
	for c: String in at:
		img.fill_rect(Rect2i(at[c], Vector2i(32, 16)), colours[c])
	var jpg := img.save_jpg_to_buffer(0.95)
	var png := img.save_png_to_buffer()
	# top left, top right, bottom left, bottom right once it is upright
	var want := {1: "RBGW", 2: "BRWG", 3: "WGBR", 4: "GWRB", 5: "RGBW", 6: "GRWB", 7: "WBGR", 8: "BWRG"}
	for how: int in want:
		for big: bool in [false, true]:
			var tiff := _tiff(how, big)
			var j := jpg.slice(0, 2)
			var app1 := "Exif".to_ascii_buffer() + PackedByteArray([0, 0]) + tiff
			j.append_array(PackedByteArray([0xff, 0xe1, (app1.size() + 2) >> 8, (app1.size() + 2) & 0xff]))
			j.append_array(app1 + jpg.slice(2))
			_check(ProofPhoto.orientation(j) == how and _corners(ProofPhoto.decode(j)) == want[how],
				"a JPEG stored in orientation %d%s: upright (got %s, want %s)" % [how, " (big end first)" if big else "", _corners(ProofPhoto.decode(j)), want[how]])
			var p := png.slice(0, 33)   # the signature and IHDR
			p.append_array(_chunk("eXIf", tiff))
			p.append_array(png.slice(33))
			_check(_corners(ProofPhoto.decode(p)) == want[how], "and a PNG (%s)" % _corners(ProofPhoto.decode(p)))
	_check(_corners(ProofPhoto.decode(jpg)) == "RBGW" and ProofPhoto.decode(jpg).has_mipmaps(), "a picture without a note: as it is")
	for bad: PackedByteArray in [PackedByteArray(), "not a picture".to_utf8_buffer(), PackedByteArray([0xff, 0xd8, 0xff, 0xe1]),
			PackedByteArray([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 0x45]), png.slice(0, 40)]:
		_check(ProofPhoto.decode(bad) == null or not ProofPhoto.decode(bad).is_empty(), "%d bytes that are no picture: none" % bad.size())
		_check(ProofPhoto.orientation(bad) == 1, "and no note")
	var large := Image.create(3000, 1500, false, Image.FORMAT_RGB8)
	large.fill(Color.RED)
	var small := ProofPhoto.decode(large.save_jpg_to_buffer(0.8))
	_check(small.get_size() == Vector2i(2048, 1024), "a large photo is kept at %d px (got %s)" % [ProofPhoto.SIDE, small.get_size()])


## EXIF's TIFF block with one entry: the orientation.
static func _tiff(how: int, big: bool) -> PackedByteArray:
	if big:
		return PackedByteArray([0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, how, 0, 0, 0, 0, 0, 0])
	return PackedByteArray([0x49, 0x49, 42, 0, 8, 0, 0, 0, 1, 0, 0x12, 0x01, 3, 0, 1, 0, 0, 0, how, 0, 0, 0, 0, 0, 0, 0])


static func _chunk(kind: String, data: PackedByteArray) -> PackedByteArray:
	var body := kind.to_ascii_buffer() + data
	var crc := 0xffffffff
	for b in body:
		crc ^= b
		for k in 8:
			crc = (crc >> 1) ^ (0xedb88320 if crc & 1 else 0)
	crc ^= 0xffffffff
	var n := data.size()
	return PackedByteArray([n >> 24 & 255, n >> 16 & 255, n >> 8 & 255, n & 255]) + body \
		+ PackedByteArray([crc >> 24 & 255, crc >> 16 & 255, crc >> 8 & 255, crc & 255])


static func _corners(img: Image) -> String:
	if img == null:
		return "none"
	var out := ""
	var w := img.get_width()
	var h := img.get_height()
	for at: Vector2i in [Vector2i(w / 4, h / 4), Vector2i(w * 3 / 4, h / 4), Vector2i(w / 4, h * 3 / 4), Vector2i(w * 3 / 4, h * 3 / 4)]:
		var c := img.get_pixelv(at)
		out += "W" if c.r > 0.5 and c.g > 0.5 and c.b > 0.5 else "R" if c.r > 0.5 else "G" if c.g > 0.5 else "B"
	return out


# --- the list ----------------------------------------------------------------------------------------------------

func _list() -> void:
	var b := ProofBoard.new(get_tree())
	var plain := b.add("bob", "Which court?")
	var held := b.proof("bob")
	var checking := b.proof("carol", 30, "running", "photo", "checking")
	var counts := b.proof("carol", 20, "yoga")
	b.decide(counts, "approved", "bob")
	var refused := b.proof("bob", 10)
	b.decide(refused, "rejected")
	var own := b.proof("alice", 60)
	Feed.apply_snapshot(b.club())
	var hud := Hud.new()
	add_child(hud)
	hud.set_board(BoardState.new(b.send))
	hud.open_panel("board", "open")
	await _frames(5)
	var p := hud._panel as BoardPanel
	var tag := func(t: Dictionary) -> String:
		var row := _find(p.body, "Thread_" + t["id"])
		return (_find(row, "ProofTag") as Label).text if _find(row, "ProofTag") != null else ""
	_check(tag.call(held) == "activity · waits for approval" and tag.call(checking) == "activity · checking the photo"
		and tag.call(counts) == "activity · counts" and tag.call(refused) == "activity · rejected" and tag.call(plain).is_empty(),
		"each proof says where it stands, in a club's words (%s)" % [[held, checking, counts, refused, plain].map(tag)])
	_check(ProofBoard.office_word(p).is_empty(), "no word of an office in the list, nor \"proof\" (%s)" % ProofBoard.office_word(p))
	var chip := func(t: Dictionary) -> String:
		var c := _find(_find(p.body, "Thread_" + t["id"]), "Chip") as Label
		return c.text if c != null else ""
	_check(chip.call(held) == "⏳  Waiting on you" and chip.call(checking).is_empty() and chip.call(counts).is_empty() and chip.call(own).is_empty(),
		"the one that waits for me says so; my own and the others do not")
	_check((_find(p.body, "Thread_" + held["id"]) as PanelContainer).theme_type_variation == "RowHot"
		and (_find(p.body, "Thread_" + own["id"]) as PanelContainer).theme_type_variation == "Row", "and stands out")
	b.decide(held, "approved", "carol")
	b.push(held["id"])
	await get_tree().create_timer(BoardPanel.LIVE_WAIT_S + 0.3).timeout
	await _frames(3)
	_check(tag.call(held) == "activity · counts" and chip.call(held).is_empty(), "approved elsewhere: the list follows (%s)" % tag.call(held))
	_check(_find(p.head, "PostProof") != null and _find(p.head, "PostProof").get_parent() == _find(p.head, "NewThread").get_parent(), "Add activity next to New thread")
	# the four filters (with a count) and the two buttons on one line: the filters' names are short in a club
	hud.board.waiting = 12
	p.rebuild()
	await _frames(3)
	var mids := {}
	for n: String in ["Filter_waiting", "Filter_mentions", "Filter_open", "Filter_all", "PostProof", "NewThread"]:
		mids[roundi((_find(p.head, n) as Control).get_global_rect().get_center().y)] = true
	_check(mids.size() == 1, "the filters and the buttons on one line (%s)" % [mids.keys()])
	_check((_find(p.head, "Filter_waiting") as Button).text == "⏳  Waiting  ·  12" and (_find(p.head, "Filter_waiting") as Button).tooltip_text == "Waiting on me",
		"short names there (%s)" % (_find(p.head, "Filter_waiting") as Button).text)
	(_find(p.head, "PostProof") as Button).pressed.emit()
	await _frames(2)
	_check(hud.panel_kind() == "proof", "and it opens the form")
	# a world that counts no activity: no button for it
	var s := b.club()
	s["office"]["world"] = {"theme": "office"}
	Feed.apply_snapshot(s)
	hud.open_panel("board", "open")
	await _frames(4)
	_check(_find(hud._panel.head, "NewThread") != null and _find(hud._panel.head, "PostProof") == null, "an office: no Post proof")
	_check((_find(hud._panel.head, "Filter_waiting") as Button).text.begins_with("⏳  Waiting on me"), "and its filters' own names (%s)" % (_find(hud._panel.head, "Filter_waiting") as Button).text)
	hud.queue_free()
	await _frames(1)
	# an agent may write here, and posts no proof of activity
	b.me = "scout"
	var q := await _panel(b, "")
	_check(_find(q.head, "PostProof") == null, "an agent: no Post proof")
	await _close(q)


# --- a thread ----------------------------------------------------------------------------------------------------

func _teammate() -> void:
	var b := ProofBoard.new(get_tree())
	b.me = "carol"
	var t := b.proof("yael", 45, "padel", "photo", "held", "Two sets with **Sam**")
	var p := await _panel(b, t["id"])
	var card := _find(p.body, "Proof") as ProofCard
	_check(card != null and _find(p.body, "Post_opening") == null, "a proof's thread starts with its card")
	_check((_find(card, "Author") as Label).text == "יעל", "who: a name in Hebrew (%s)" % (_find(card, "Author") as Label).text)
	_check(_says(card, "What") == "45 min of padel" and _says(card, "Day") == "🎾  Thu 1 Jan", "what and when (%s, %s)" % [_says(card, "What"), _says(card, "Day")])
	_check(_says(card, "State") == "⏳  Waits for your approval", "where it stands (%s)" % _says(card, "State"))
	_check(_says(card, "Guide") == "Does the photo show 45 min of padel on Thu 1 Jan? Then approve it: the minutes count at 70 %, as a photo's do.",
		"what to look for and what Approve does (%s)" % _says(card, "Guide"))
	_check(_says(card, "Why").begins_with("It counts when an admin or a teammate approves it."), "why it waits for people (%s)" % _says(card, "Why"))
	_check(_rich(card) == "Two sets with Sam", "and the person's own words (%s)" % _rich(card))
	var pic := _find(card, "Photo") as TextureRect
	_check(pic != null and pic.texture != null and pic.texture.get_size() == Vector2(64, 32) and b.photo_reads == 1, "the photo, read once (%d)" % b.photo_reads)
	var approve := _find(p.footer, "Approve") as Button
	_check(approve.visible and approve.text == "👍  Approve: the 45 minutes count", "Approve says what it counts (%s)" % approve.text)
	_check(not (_find(p.footer, "Reject") as Button).visible, "a teammate does not reject")
	_check(_find(p.head, "Resolve") == null and _text(p.head).contains("⏳  Waiting on you"), "no Resolve next to Approve; it waits on me")
	p._reload(true)   # what its look at the board now and then does
	await _frames(4)
	_check(b.photo_reads == 1 and _find(p.body, "Proof") == card, "read again: the same card, the photo is not fetched again")
	# Approve, with a word
	(_find(p.footer, "Reply") as TextEdit).text = "Well played"
	approve.pressed.emit()
	await _frames(5)
	_check(b.last_write()[1] == "/threads/%s/replies" % t["id"] and b.last_write()[2] == {"body": "Well played", "approve": true}, "Approve goes with the words (%s)" % [b.last_write()])
	_check(t["proof"]["state"] == "approved" and _says(card, "State") == "✅  Counts: 45 min at 70 %", "it counts, and how (%s)" % _says(card, "State"))
	_check(_says(card, "Why") == "You approved it. A photo's minutes count at 70 %." and _find(card, "Guide") == null and not approve.visible, "who approved it; nothing more to press")
	_check(p.photo.texture == null and p.photo.state.is_empty() and _find(card, "Photo") == null, "decided: a teammate's photo is let go")
	_check(_says(card, "NoPhoto") == ProofCard.ONLY_FOR, "and the card says who sees it")
	_check(_find(p.body, "Post_r_0002") != null and (_find(p.footer, "Reply") as TextEdit).text.is_empty(), "the words are a reply")
	# one that a check still reads
	await p.open_thread(b.proof("bob", 30, "running", "photo", "checking")["id"])
	await _frames(4)
	_check((_find(p.footer, "Approve") as Button).visible and not _text(p.head).contains("Waiting on you"),
		"while a check reads one it waits for nobody, as in the list; Approve works")
	await _close(p)


func _admin() -> void:
	var b := ProofBoard.new(get_tree())
	var t := b.proof("bob", 45, "padel", "photo", "held", "", {"check": {"confidence": 0.62, "minutes": 44, "date": "2026-01-01",
		"reasons": ["The watch's date is hard to read."]}, "held_reason": "The check was not sure: it counts when an admin or a teammate approves it."})
	var p := await _panel(b, t["id"])
	var card := _find(p.body, "Proof") as ProofCard
	_check(_says(card, "Check") == "The photo check read 44 min on Thu 1 Jan (sure: 62 %)." and _says(card, "Reasons") == "The watch's date is hard to read.",
		"what the check read (%s)" % _says(card, "Check"))
	var reject := _find(p.footer, "Reject") as Button
	var note := _find(p.footer, "RejectNote") as Label
	_check(reject.visible and not note.visible, "an admin may reject")
	await get_tree().create_timer(0.3).timeout   # the panel has grown to its size
	var at := reject.get_global_rect()
	var writes := b.log.size()
	reject.pressed.emit()
	await _frames(4)
	_check(b.log.size() == writes and note.visible and note.text.contains("does not count") and reject.theme_type_variation == "Bad", "one press asks, and says what a second does")
	_check(reject.get_global_rect().position.distance_to(at.position) < 2.0, "the button stays under the finger (%s, %s)" % [at.position, reject.get_global_rect().position])
	p._reject_at -= BoardPanel.REJECT_S
	await _frames(2)
	_check(not note.visible and reject.theme_type_variation == "Ghost", "no second press in time: as before")
	# a press on one proof is none on the next
	var other := b.proof("carol", 30, "running")
	reject.pressed.emit()
	await p.open_thread(other["id"])
	await _frames(4)
	reject = _find(p.footer, "Reject") as Button
	reject.pressed.emit()
	await _frames(2)
	_check(other["proof"]["state"] == "held", "a press on one proof does not count for the next")
	reject.pressed.emit()
	await _frames(5)
	card = _find(p.body, "Proof") as ProofCard
	_check(b.last_write() == [HTTPClient.METHOD_POST, "/proofs/%s/reject" % other["id"], null] and other["proof"]["state"] == "rejected", "the second press rejects (%s)" % [b.last_write()])
	_check(_says(card, "State") == "🚫  Rejected: it does not count" and _says(card, "Why") == "An admin rejected it." and not reject.visible, "rejected, in plain words; nothing more to press")
	_check(p.photo.state == "ready", "an admin still sees the photo")
	# one that counts already
	b.decide(t, "approved", "carol")
	await p.open_thread(t["id"])
	await _frames(4)
	card = _find(p.body, "Proof") as ProofCard
	_check(_plain(_says(card, "Why")) == "Carol approved it. A photo's minutes count at 70 %." and _says(card, "Check").begins_with("The photo check read"), "who approved it, and what the check had read")
	reject = _find(p.footer, "Reject") as Button
	reject.pressed.emit()
	await _frames(2)
	_check((_find(p.footer, "RejectNote") as Label).text.contains("count no more"), "Reject on one that counts says so")
	_check(_find(p.head, "Resolve") != null, "decided: Resolve is back")
	# by the world's manager, and by the check alone
	b.decide(t, "approved")
	t["proof"]["checked_by"] = {"by": "agent", "agent": "Rosa's Claude"}
	await p.open_thread(t["id"])
	await _frames(4)
	card = _find(p.body, "Proof") as ProofCard
	_check(_plain(_says(card, "Check")) == "Checked by Rosa's Claude: it read 44 min on Thu 1 Jan (sure: 62 %)." and _says(card, "Why") == "A photo's minutes count at 70 %.", "read by the world's manager (%s)" % _says(card, "Check"))
	# a photo used before
	var again := b.proof("bob", 45, "padel", "photo", "held", "", {"reused": {"thread": t["id"], "date": "2026-01-01"},
		"held_reason": "The photo looks like one posted on Thu 1 Jan: it counts when an admin or a teammate approves it."})
	await p.open_thread(again["id"])
	await _frames(4)
	card = _find(p.body, "Proof") as ProofCard
	_check(_says(card, "Why").begins_with("The photo looks like one posted on Thu 1 Jan"), "a photo used before: the server's words")
	(_find(card, "Earlier") as Button).pressed.emit()
	await _frames(5)
	_check(p.state.thread_id == t["id"], "and the way to the earlier one")
	await _close(p)


func _author_and_guest() -> void:
	var b := ProofBoard.new(get_tree())
	b.me = "bob"
	var t := b.proof("bob")
	var p := await _panel(b, t["id"])
	var card := _find(p.body, "Proof") as ProofCard
	_check(_says(card, "State") == "⏳  Waiting for approval" and _find(card, "Guide") == null, "its author: it waits (%s)" % _says(card, "State"))
	_check(_find(card, "Photo") != null and not (_find(p.footer, "ProofActions") as Control).visible and (_find(p.footer, "Send") as Button).visible,
		"their own photo; no Approve, no Reject; a reply")
	await _close(p)
	b.me = ""
	p = await _panel(b, t["id"])
	card = _find(p.body, "Proof") as ProofCard
	_check(_find(card, "PhotoFrame") == null and _says(card, "NoPhoto") == ProofCard.ONLY_FOR and b.photo_reads == 1, "a guest: no photo is asked for, and why")
	_check(_find(p.footer, "Approve") == null, "and nothing to press")
	b.decide(t, "deleted")
	t["body"] = ""
	await p.open_thread(t["id"])
	await _frames(3)
	card = _find(p.body, "Proof") as ProofCard
	_check(_says(card, "State") == "🗑️  Deleted" and _says(card, "Why") == "Its author deleted their activity." and _find(card, "What") == null, "deleted: nothing of the activity is left")
	await _close(p)


func _decided_elsewhere() -> void:
	var b := ProofBoard.new(get_tree())
	b.me = "carol"
	var t := b.proof("bob")
	var p := await _panel(b, t["id"])
	p.look_closer()
	await _frames(1)
	_check(_find(p, "PhotoView") != null, "the photo is open, large")
	b.reply(t, "alice", "Approved.", true)
	b.decide(t, "approved", "alice")
	b.push(t["id"])
	await get_tree().create_timer(BoardPanel.LIVE_WAIT_S + 0.3).timeout
	await _frames(4)
	var card := _find(p.body, "Proof") as ProofCard
	_check(_says(card, "State") == "✅  Counts: 45 min at 70 %" and _plain(_says(card, "Why")) == "Alice approved it. A photo's minutes count at 70 %.", "approved by somebody else: the card follows (%s)" % _says(card, "Why"))
	_check(not (_find(p.footer, "Approve") as Button).visible and p.photo.texture == null and _find(p, "PhotoView") == null, "no Approve any more; the photo is let go, the large one too")
	# refused elsewhere: no event on the board, the feed says it
	var two := b.proof("bob", 30)
	b.push()
	await p.open_thread(two["id"])
	await _frames(3)
	b.decide(two, "rejected")
	b.push()
	await get_tree().create_timer(BoardPanel.LIVE_WAIT_S + 0.3).timeout
	await _frames(4)
	card = _find(p.body, "Proof") as ProofCard
	_check(_says(card, "State") == "🚫  Rejected: it does not count", "rejected by an admin meanwhile (%s)" % _says(card, "State"))
	# a moment before the press
	var three := b.proof("bob", 20)
	await p.open_thread(three["id"])
	await _frames(3)
	b.decide(three, "approved", "alice")
	(_find(p.footer, "Approve") as Button).pressed.emit()
	await _frames(6)
	card = _find(p.body, "Proof") as ProofCard
	_check((_find(p.footer, "WriteError") as Label).text.contains("there is nothing to approve") and _plain(_says(card, "Why")) == "Alice approved it. A photo's minutes count at 70 %.",
		"somebody was faster: the reason, and the thread as it is now")
	_check(three["posts"].is_empty(), "nothing was written")
	await _close(p)


func _without_photo() -> void:
	var b := ProofBoard.new(get_tree())
	var t := b.proof("bob", 45, "padel", "peer")
	var p := await _panel(b, t["id"])
	var card := _find(p.body, "Proof") as ProofCard
	_check(_find(card, "PhotoFrame") == null and b.photo_reads == 0 and _find(card, "NoPhoto") == null, "no photo: no frame for one")
	_check(_says(card, "Guide") == "There is no photo to look at. Approve it only if you know that it is right: the minutes then count at 70 %.", "what to do (%s)" % _says(card, "Guide"))
	(_find(p.footer, "Approve") as Button).pressed.emit()
	await _frames(5)
	_check(_says(card, "Day").ends_with("without a photo") and _says(card, "State") == "✅  Counts: 45 min at 70 %", "approved: it says that there was none (%s)" % _says(card, "Day"))
	t = b.proof("carol", 1, "yoga", "peer")
	await p.open_thread(t["id"])
	await _frames(3)
	_check((_find(p.footer, "Approve") as Button).text == "👍  Approve: the minute counts", "one minute")
	await _close(p)


func _photo_troubles() -> void:
	var b := ProofBoard.new(get_tree())
	var t := b.proof("bob")
	b.photos.erase(t["id"])
	var p := await _panel(b, t["id"])
	var card := _find(p.body, "Proof") as ProofCard
	_check(_says(card, "PhotoSays") == ProofPhoto.GONE and _find(card, "PhotoAgain") == null, "a photo that is gone says so (%s)" % _says(card, "PhotoSays"))
	_check(_says(card, "Guide").begins_with("There is no photo to look at"), "and Approve asks for what one knows")
	b.photos[t["id"]] = "no picture at all".to_utf8_buffer()
	await p.open_thread(t["id"])
	await _frames(4)
	_check(p.photo.state == "gone", "the same thread again: not asked a second time")
	p.back_to_list()
	await p.open_thread(t["id"])
	await _frames(5)
	_check(p.photo.state == "unreadable" and _says(_find(p.body, "Proof"), "PhotoSays") == ProofPhoto.UNREADABLE, "bytes that are no picture (%s)" % p.photo.state)
	b.photos[t["id"]] = ProofBoard.jpeg()
	b.photo_fails = [{"status": 403, "code": "forbidden", "message": "No."}]
	p.back_to_list()
	await p.open_thread(t["id"])
	await _frames(5)
	_check(p.photo.state == "refused", "not allowed any more (%s)" % p.photo.state)
	b.photo_fails = [{"status": 0, "code": "", "message": ""}]
	p.back_to_list()
	await p.open_thread(t["id"])
	await _frames(5)
	card = _find(p.body, "Proof") as ProofCard
	_check(_says(card, "PhotoSays") == ProofPhoto.FAILED and _says(card, "Guide").begins_with("Does the photo show"), "no answer: it did not load")
	(_find(card, "PhotoAgain") as Button).pressed.emit()
	await _frames(5)
	_check(p.photo.state == "ready" and _find(card, "Photo") != null, "Try again loads it")
	# an answer that comes after the person went on
	b.photo_frames = 8
	var other := b.proof("carol", 30)
	await p.open_thread(other["id"])
	await _frames(2)
	_check(_says(_find(p.body, "Proof"), "PhotoSays").contains("Loading"), "a slow photo: it says that it loads")
	p.back_to_list()
	await _frames(12)
	_check(p.photo.texture == null and p.photo.state.is_empty(), "back to the list before it came: it is dropped")
	await _close(p)


func _large() -> void:
	var b := ProofBoard.new(get_tree())
	var t := b.proof("bob")
	b.photos[t["id"]] = ProofBoard.jpeg(Vector2i(1000, 500))
	var p := await _panel(b, t["id"])
	_click(_find(p.body, "PhotoFrame") as Control)
	await _frames(2)
	var v := _find(p, "PhotoView") as PhotoView
	var vp := v.get_viewport_rect().size
	_check(v != null and v.get_index() == p.get_child_count() - 1 and v.size == vp, "one press shows the photo over everything")
	var r := v.photo_rect()
	_check(Rect2(Vector2.ZERO, vp).encloses(r) and absf(r.size.x / r.size.y - 2.0) < 0.01 and r.size.x > vp.x * 0.9, "whole, as large as fits (%s)" % r)
	var at := r.position + r.size * Vector2(0.25, 0.5)
	_press(v, at)
	var z := v.photo_rect()
	_check(is_equal_approx(z.size.x, r.size.x * PhotoView.CLOSER) and z.position.x <= 0.5 and z.end.x >= vp.x - 0.5, "a press looks closer (%s)" % z)
	var left := z.position.x
	_press(v, vp * 0.5, Vector2(-120, 0))
	_check(v.zoom > 1.0 and absf(v.photo_rect().position.x - (left - 120.0)) < 2.0, "a drag moves it (%.0f, %.0f)" % [left, v.photo_rect().position.x])
	_press(v, vp * 0.5, Vector2(99999, 0))
	_check(absf(v.photo_rect().position.x - PhotoView.EDGE) < 1.0, "never past its edge (%s)" % v.photo_rect())
	_press(v, vp * 0.5)
	_check(v.zoom == 1.0, "another press: whole again")
	var esc := InputEventKey.new()
	esc.keycode = KEY_ESCAPE
	esc.pressed = true
	get_viewport().push_input(esc)
	await _frames(2)
	_check(_find(p, "PhotoView") == null and p.view == "thread", "Esc closes the large photo, not the thread")
	p.look_closer()
	await _frames(1)
	v = _find(p, "PhotoView") as PhotoView
	_press(v, vp * 0.5, Vector2.ZERO, true)
	var closer := v.zoom > 1.0
	_press(v, Vector2(4.0, vp.y * 0.5), Vector2.ZERO, true)
	await _frames(2)
	_check(not closer and _find(p, "PhotoView") != null, "a finger that the system takes away (a swipe for Back starts so) does nothing to it")
	if not is_instance_valid(v):
		return
	_press(v, Vector2(vp.x * 0.5, 4.0))
	await _frames(2)
	_check(_find(p, "PhotoView") == null, "so does a press beside it")
	p.look_closer()
	await _frames(1)
	(_find(p, "ClosePhoto") as Button).pressed.emit()
	await _frames(2)
	_check(_find(p, "PhotoView") == null and p.photo.state == "ready", "and ×; the thread keeps its photo")
	await _close(p)


## The photo goes with the panel, and was never in a file.
func _let_go() -> void:
	var b := ProofBoard.new(get_tree())
	var t := b.proof("bob")
	var before := _files("user://")
	var p := await _panel(b, t["id"])
	var photo := p.photo
	var kept: WeakRef = weakref(photo.texture)
	p.look_closer()
	await _frames(2)
	_check(photo.texture != null, "the photo is here")
	p.close()
	await get_tree().create_timer(0.4).timeout
	await _frames(2)
	_check(not is_instance_valid(p) and photo.texture == null and kept.get_ref() == null, "the panel closed: nothing of the photo is left in memory")
	var pictures := _files("user://").filter(func(f: String) -> bool: return not f in before and _is_picture("user://" + f))
	_check(pictures.is_empty(), "and no picture was written (%s)" % [pictures])


## The photo over HTTP (Link.board_file): asked for with the person's sign-in, its bytes as they are; or why there is none.
func _over_http() -> void:
	var office := OfficeStub.new()
	add_child(office)
	office.start()
	var now := Time.get_unix_time_from_system()
	Link.base = office.base()
	Link._endpoints = {"board": office.base() + "/v0/board"}
	Link._auth = {"type": "oidc"}
	Link._tokens = {"access_token": "token-of-alice", "expires_at": now + 600.0, "refresh_at": now + 500.0}
	var at := "/v0/board/proofs/t_0001/image"
	var jpg := ProofBoard.jpeg(Vector2i(1200, 800))
	office.files[at] = [200, "image/jpeg", jpg]
	var r: Dictionary = await Link.board_file(BoardApi.photo_path("t_0001"), jpg.size())
	_check(r["ok"] and r["bytes"] == jpg, "the photo's bytes come as they are (%d of %d; %s)" % [r["bytes"].size(), jpg.size(), r["code"]])
	var head := office.heads[0] if office.heads.size() == 1 else ""
	_check(head.begins_with("GET %s HTTP/1.1" % at) and head.contains("Authorization: Bearer token-of-alice") and head.contains("Accept: image/jpeg, image/png"),
		"asked for once, with the sign-in (%s)" % [office.heads])
	r = await Link.board_file(BoardApi.photo_path("t_0001"), jpg.size() - 1)
	_check(not r["ok"] and r["bytes"].is_empty(), "a file larger than the app takes: none of it (%s)" % r["code"])
	var photo := ProofPhoto.new(Link.board_file)
	for c: Array in [[[200, "image/jpeg", jpg], "ready"],
			[[403, "application/json", JSON.stringify({"error": {"code": "forbidden", "message": "Not for you."}}).to_utf8_buffer()], "refused"],
			[[404, "application/json", JSON.stringify({"error": {"code": "not_found", "message": "No photo."}}).to_utf8_buffer()], "gone"],
			[[502, "text/html", "<html>Bad gateway</html>".to_utf8_buffer()], "failed"],
			[[200, "text/html", "<html>Sign in</html>".to_utf8_buffer()], "unreadable"],
			[[200, "image/jpeg", PackedByteArray()], "failed"]]:
		office.files[at] = c[0]
		photo.drop()
		photo.want("t_0001")
		for i in 600:
			if photo.state != "loading":
				break
			await _frames(1)
		_check(photo.state == c[1] and (photo.texture != null) == (c[1] == "ready"), "an answer %d (%s, %d bytes): %s (%s)" % [c[0][0], c[0][1], c[0][2].size(), c[1], photo.state])
	photo.drop()
	office.stop()
	office.queue_free()
	Link._auth = {}
	Link._tokens = {}
	Link.base = ""
	await _frames(1)


## A server from before proofs were in its answers: a thread like any other.
func _older_server() -> void:
	var b := ProofBoard.new(get_tree())
	var t := b.proof("bob")
	t.erase("proof")
	var p := await _panel(b, t["id"])
	_check(_find(p.body, "Proof") == null and _find(p.body, "Post_opening") != null and not (_find(p.footer, "Approve") as Button).visible, "no proof in the answer: an ordinary thread")
	_check(b.photo_reads == 0, "and no photo is asked for")
	await _close(p)


## A proof's fields that break the board's schema: the card draws what it can, without a script error.
func _odd_answers() -> void:
	var b := ProofBoard.new(get_tree())
	var t := b.proof("bob", 45, "padel", "photo", "held", "Words", {"check": {"confidence": 0.5, "minutes": 44, "date": "2026-01-01", "reasons": ["Why"]},
		"checked_by": {"by": "agent", "agent": "Rosa's Claude"}, "waits_for": {"by": "agent", "agent": "Rosa's Claude"}, "reused": {"thread": "t_9", "date": "2026-01-01"}})
	Feed.apply_snapshot(b.club())
	var p := await _panel(b, "")
	var errors := ErrorLog.new()
	OS.add_logger(errors)
	var good: Dictionary = (t["proof"] as Dictionary).duplicate(true)
	var missed := PackedStringArray()
	var odd: Array = [null, 5, 1.5, true, "text", "2026-99-99", [], [1, "a", null, {}], {}, {"id": 7}, {"thread": 3, "date": [], "by": 4, "minutes": "x", "confidence": null, "reasons": 5}]
	for state: String in ["held", "checking", "approved", "rejected", "deleted"]:
		for k: String in ["date", "minutes", "kind", "held_reason", "counted_minutes", "approved_by", "check", "checked_by", "waits_for", "reused", "person"]:
			for v: Variant in odd:
				t["proof"] = good.duplicate(true)
				t["proof"]["state"] = state
				t["proof"][k] = v
				if k == "approved_by":
					t["proof"].erase(k)   # the stand-in looks its name up; the answer's own shapes are below
				var seen := errors.seen().size()
				p.state.thread = b.view(t)
				if k == "approved_by":
					p.state.thread["proof"][k] = v
				p.state.thread_id = t["id"]
				p.view = "thread"
				p.rebuild()
				if errors.seen().size() > seen or _find(p.body, "Proof") == null or _says(_find(p.body, "Proof"), "State").is_empty():
					missed.append("%s %s: %s (%s)" % [state, k, v, errors.seen()[-1] if errors.seen().size() > seen else "no card"])
	for v: Variant in [null, 5, "text", [], {}]:
		var seen := errors.seen().size()
		p.state.thread = b.view(t)
		p.state.thread["proof"] = v
		p.rebuild()
		if errors.seen().size() > seen:
			missed.append("proof as %s: %s" % [v, errors.seen()[-1]])
	OS.remove_logger(errors)
	_check(missed.is_empty(), "odd fields of a proof drawn without a script error (%d not: %s)" % [missed.size(), "; ".join(missed.slice(0, 5))])
	await _close(p)


func _phone() -> void:
	Layout.force(true)
	var b := ProofBoard.new(get_tree())
	var t := b.proof("bob", 45, "padel", "photo", "held", "Two sets")
	var p := await _panel(b, "")
	_check(_find(p.footer, "PostProof") == null, "(no HUD here: no form to open)")
	p.open_thread(t["id"])
	await _frames(8)
	var card := _find(p.body, "Proof") as ProofCard
	var frame := _find(card, "PhotoFrame") as Control
	var facts := _find(card, "Facts") as Control
	_check(frame.get_global_rect().end.y <= facts.get_global_rect().position.y + 1.0, "a phone: the photo, then the facts under it")
	_check(frame.size.y >= ProofCard.PHONE_H and p.frame.size.y <= get_viewport().get_visible_rect().size.y + 1.0, "in a panel no taller than the screen")
	var approve := _find(p.footer, "Approve") as Button
	var reject := _find(p.footer, "Reject") as Button
	_check(approve.size.y >= 44.0 and reject.size.y >= 44.0 and approve.get_parent() == reject.get_parent(), "buttons for a thumb, on one line (%s, %s)" % [approve.size, reject.size])
	Layout.force(true, true)
	await _frames(6)
	card = _find(p.body, "Proof") as ProofCard
	_check((_find(card, "PhotoFrame") as Control).get_global_rect().end.x <= (_find(card, "Facts") as Control).get_global_rect().position.x + 1.0 and p.photo.state == "ready" and b.photo_reads == 1,
		"held sideways: side by side, the same photo")
	await _close(p)
	Layout.force(false)


# --- helpers ---------------------------------------------------------------------------------------------------

## The board's panel in the club, for the viewer of `b`, with a thread open ("" the list).
func _panel(b: ProofBoard, thread: String) -> BoardPanel:
	Feed.apply_snapshot(b.club())
	var p := BoardPanel.new()
	p.theme = Ui.theme()
	p.state = BoardState.new(b.send)
	p.photo = ProofPhoto.new(b.file)
	p.setup(thread)
	add_child(p)
	await _frames(8)
	return p


func _close(p: BoardPanel) -> void:
	_check(ProofBoard.office_word(p).is_empty(), "no word of an office on it (%s)" % ProofBoard.office_word(p))
	p.queue_free()
	await _frames(1)


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		printerr("FAIL ", what)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame


func _find(root: Node, called: String) -> Node:
	return root.find_child(called, true, false) if root != null else null


## The words of a card's line ("" when it has none).
func _says(card: Node, called: String) -> String:
	var l := _find(card, called) as Label
	return l.text if l != null else ""


func _rich(root: Node) -> String:
	var r := _find(root, "Markdown") as RichTextLabel
	return r.get_parsed_text().strip_edges() if r != null else ""


static func _plain(s: String) -> String:
	for mark: String in [WorldWords.FSI, WorldWords.PDI, WorldWords.LRM, WorldWords.RLM]:
		s = s.replace(mark, "")
	return s


func _text(n: Node) -> String:
	var out := PackedStringArray()
	for c in [n] + n.find_children("*", "", true, false):
		if c is Label:
			out.append((c as Label).text)
		elif c is Button:
			out.append((c as Button).text)
	return " ".join(out)


static func _files(dir: String) -> Array:
	var out: Array = Array(DirAccess.get_files_at(dir))
	for d in DirAccess.get_directories_at(dir):
		if d != "logs":
			out.append_array(_files(dir.path_join(d)).map(func(f: String) -> String: return d + "/" + f))
	return out


## Does this file hold a picture, whatever its name (JPEG, PNG, WebP)? Other tests on the same computer write here too.
static func _is_picture(path: String) -> bool:
	var b := FileAccess.get_file_as_bytes(path).slice(0, 12)
	var h := b.hex_encode()
	return h.begins_with("ffd8ff") or h.begins_with("89504e47") or (h.begins_with("52494646") and h.ends_with("57454250"))


func _click(c: Control) -> void:
	var at := c.get_global_rect().get_center()
	for down: bool in [true, false]:
		var mb := InputEventMouseButton.new()
		mb.button_index = MOUSE_BUTTON_LEFT
		mb.pressed = down
		mb.position = at
		mb.global_position = at
		c.gui_input.emit(mb)


## A press on the large photo at `at`, moved by `by` before it ends; `canceled`: the system takes the finger away.
func _press(v: PhotoView, at: Vector2, by := Vector2.ZERO, canceled := false) -> void:
	for step in 3:
		if step == 1:
			if by == Vector2.ZERO:
				continue
			var mm := InputEventMouseMotion.new()
			mm.position = at + by
			mm.relative = by
			v._gui_input(mm)
			continue
		var mb := InputEventMouseButton.new()
		mb.button_index = MOUSE_BUTTON_LEFT
		mb.pressed = step == 0
		mb.canceled = canceled and step == 2
		mb.position = at + (by if step == 2 else Vector2.ZERO)
		v._gui_input(mb)
