class_name ProofPanel
extends Sheet
## "Post proof" in a sport world (spec/docs/board.md, Proof): activity the phone did not record, shown with a photo
## (a watch's or a machine's screen, a match sheet) and the minutes it shows. The photo comes from Android's photo
## picker or the camera app (PhoneKit), on a computer from a file. The post goes to the board, which checks the
## photo; this panel then shows what the check said, as it comes: counted, waiting for a teammate's Approve, or
## refused. Without a photo, the post asks a teammate to confirm it. The form says who reads the photo (the board's
## proof_checker): in a world with a manager, an admin's own AI, before each photo.

const POLL_S := 2.0
const POLL_FOR_S := 90.0
const QUICK := [15, 30, 45, 60, 90]
const PREVIEW_H := 220.0

var sync: HealthSync
var view := "form"             ## form, sending, result
var photo := PackedByteArray()  ## the photo as it is sent (a JPEG)
var photo_from := ""           ## gallery, camera, file
var minutes := 30
var kind := ""
var day := ""
var note := ""
var error := ""
var thread := {}               ## the board's answer: the proof's thread
var checker: Variant = "unknown"  ## who reads proof photos (GET <board>'s proof_checker); null: people; "unknown": not read yet
var _preview: ImageTexture
var _poll_until := 0.0
var _picking := false
var _minutes_box: SpinBox


func _init() -> void:
	place = Place.CENTER
	phone_style = PhoneStyle.FULL
	width = 560.0
	title = "📸  Post proof"


func _ready() -> void:
	sync = HealthSync.current
	kind = ActivityKinds.for_theme(ActivityApi.theme(Feed.office()))[0]
	day = ActivityApi.world_today(Feed.office(), Time.get_unix_time_from_system())
	super._ready()
	_read_checker()


## Who reads proof photos in this world (GET <board>'s proof_checker), for the form's words: asked once, when the
## panel opens; its answer changes only that line (the form is not built again). Without an answer the form names
## no checker.
func _read_checker() -> void:
	var r: Dictionary = await _board(HTTPClient.METHOD_GET, "", null, 20.0)
	if not is_inside_tree() or not bool(r.get("ok", false)) or typeof(r.get("data")) != TYPE_DICTIONARY:
		return
	var data: Dictionary = r["data"]
	if not data.has("proof_checker"):
		return
	checker = data["proof_checker"]
	var line := body.find_child("Checker", true, false) as Label
	if line != null:
		line.text = ActivityApi.checker_words(checker, not photo.is_empty())


## The panel closed (Cancel, Done, or the app moved on): the photos the plugin prepared in the app's cache go.
func _exit_tree() -> void:
	PhoneKit.kit().photos_clear()


func build() -> void:
	match view:
		"sending":
			set_titles("📸  Post proof", "Sending…")
			body.add_child(_photo_box())
			body.add_child(Sheet.none("Sending your proof to the board…"))
		"result":
			_result()
		_:
			_form()


func _form() -> void:
	set_titles("📸  Post proof", "Activity your phone did not record. Your team sees it on the board.")
	body.add_child(_photo_box())
	var pick := Ui.hbox(8)
	var kit := PhoneKit.kit()
	if kit.has_plugin():
		var g := Ui.button("🖼️  Photos", "Button", choose.bind("gallery"))
		g.name = "Gallery"
		g.disabled = _picking
		g.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		pick.add_child(g)
		var c := Ui.button("📷  Camera", "Button", choose.bind("camera"))
		c.name = "Camera"
		c.disabled = _picking
		c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		pick.add_child(c)
	elif DisplayServer.has_feature(DisplayServer.FEATURE_NATIVE_DIALOG_FILE):
		var f := Ui.button("🖼️  Choose a photo", "Button", choose.bind("file"))
		f.name = "File"
		f.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		pick.add_child(f)
	if not photo.is_empty():
		var rm := Ui.button("Remove", "Ghost", func() -> void:
			photo = PackedByteArray()
			_preview = null
			rebuild())
		rm.name = "Remove"
		pick.add_child(rm)
	if pick.get_child_count() > 0:
		body.add_child(pick)
	var who := Ui.label(ActivityApi.checker_words(checker, not photo.is_empty()), "Small", true)
	who.name = "Checker"
	body.add_child(who)
	body.add_child(Sheet.caption("Active minutes"))
	var mrow := Ui.hbox(6)
	_minutes_box = SpinBox.new()
	_minutes_box.name = "Minutes"
	_minutes_box.min_value = 1
	_minutes_box.max_value = ActivityApi.PROOF_MAX_MINUTES
	_minutes_box.value = minutes
	_minutes_box.suffix = "min"
	_minutes_box.custom_minimum_size.x = 120
	_minutes_box.value_changed.connect(func(v: float) -> void: minutes = int(v))
	mrow.add_child(_minutes_box)
	for q: int in QUICK:
		var chip := Ui.button(str(q), "Chip", func() -> void:
			minutes = q
			_minutes_box.value = q)
		chip.focus_mode = Control.FOCUS_NONE
		mrow.add_child(chip)
	body.add_child(mrow)
	var two := Ui.hbox(8)
	var kv := Ui.vbox(4)
	kv.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	kv.add_child(Sheet.caption("Kind"))
	var kinds := OptionButton.new()
	kinds.name = "Kind"
	var list := ActivityKinds.for_theme(ActivityApi.theme(Feed.office()))
	for i in list.size():
		kinds.add_item(ActivityKinds.label(list[i]), i)
		if list[i] == kind:
			kinds.select(i)
	kinds.item_selected.connect(func(i: int) -> void: kind = list[i])
	kv.add_child(kinds)
	two.add_child(kv)
	var dv := Ui.vbox(4)
	dv.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	dv.add_child(Sheet.caption("Day"))
	var days := OptionButton.new()
	days.name = "Day"
	var rules: Dictionary = Feed.office().get("rules", {}) if typeof(Feed.office().get("rules")) == TYPE_DICTIONARY else {}
	var can := ActivityApi.proof_days(ActivityApi.world_today(Feed.office(), Time.get_unix_time_from_system()), rules)
	for i in can.size():
		days.add_item("Today" if i == 0 else ("Yesterday" if i == 1 else ActivityPanel._day_name(can[i])), i)
		if can[i] == day:
			days.select(i)
	days.item_selected.connect(func(i: int) -> void: day = can[i])
	dv.add_child(days)
	two.add_child(dv)
	body.add_child(two)
	body.add_child(Sheet.caption("A note (optional)"))
	var n := LineEdit.new()
	n.name = "Note"
	n.placeholder_text = "Two sets with Sam"
	n.max_length = ActivityApi.PROOF_TEXT
	n.text = note
	n.text_changed.connect(func(t: String) -> void: note = t)
	body.add_child(n)
	if not error.is_empty():
		var e := Ui.label(error, "RedLabel", true)
		e.name = "Error"
		footer.add_child(e)
	var row := Ui.hbox(8)
	var sp := Control.new()
	sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(sp)
	row.add_child(Ui.button("Cancel", "Ghost", close))
	var post := Ui.button("Post proof", "Mint", send)
	post.name = "Post"
	post.disabled = _picking
	row.add_child(post)
	footer.add_child(row)


## The photo: Android's photo picker or the camera app, or a file on a computer.
func choose(source: String) -> void:
	if _picking:
		return
	error = ""
	if source == "file":
		DisplayServer.file_dialog_show("Choose a photo", OS.get_system_dir(OS.SYSTEM_DIR_PICTURES), "", false,
			DisplayServer.FILE_DIALOG_MODE_OPEN_FILE, PackedStringArray(["*.jpg,*.jpeg,*.png;Photos"]),
			func(ok: bool, paths: PackedStringArray, _filter: int) -> void:
				if ok and not paths.is_empty():
					_take_file(paths[0], "file"))
		return
	_picking = true
	rebuild()
	var r := await PhoneKit.kit().photo(source)
	_picking = false
	if not is_inside_tree():
		return
	if bool(r.get("ok", false)):
		_take_file(String(r.get("path", "")), String(r.get("source", source)))
	elif r.get("error") != "cancelled":
		error = photo_words(r)
	rebuild()


## Why no photo came, in plain words: the plugin's own sentence, or PhoneKit's code for no answer.
static func photo_words(r: Dictionary) -> String:
	match String(r.get("error", "")):
		"timeout":
			return "The photo screen did not answer. Try again."
		"", "no_plugin":
			return "The photo could not be read."
	return String(r["error"])


## Reads the photo at `path` (the plugin's JPEG, or a file): at most 2,048 pixels on its long side, as a JPEG.
func _take_file(path: String, from: String) -> void:
	var bytes := FileAccess.get_file_as_bytes(path)
	var img := Image.new()
	var err := img.load_jpg_from_buffer(bytes)
	if err != OK:
		err = img.load_png_from_buffer(bytes)
	if err != OK or img.is_empty():
		error = "This file is not a photo the app can read (JPEG or PNG)."
		rebuild()
		return
	if from == "file" or bytes.size() > ActivityApi.PROOF_PHOTO_BYTES or maxi(img.get_width(), img.get_height()) > 2048:
		var s := 2048.0 / maxi(img.get_width(), img.get_height())
		if s < 1.0:
			img.resize(roundi(img.get_width() * s), roundi(img.get_height() * s), Image.INTERPOLATE_LANCZOS)
		bytes = img.save_jpg_to_buffer(0.85)
	photo = bytes
	photo_from = from
	_preview = ImageTexture.create_from_image(img)
	rebuild()


## Posts the proof (POST <board>/proofs) and shows what the board says.
func send() -> void:
	if view == "sending":
		return
	error = ""
	view = "sending"
	rebuild()
	var b := ActivityApi.proof_body(day, minutes, kind, note, photo)
	var r: Dictionary = await _board(HTTPClient.METHOD_POST, ActivityApi.PROOFS, b, 60.0)
	if not is_inside_tree():
		return
	if not bool(r.get("ok", false)):
		view = "form"
		error = String(r.get("message", "")) if not String(r.get("message", "")).is_empty() else ActivityApi.failed_words(r)
		rebuild()
		return
	thread = r["data"]
	PhoneKit.kit().photos_clear()   # sent: the board has it, the app keeps no copy
	view = "result"
	_poll_until = Time.get_ticks_msec() / 1000.0 + POLL_FOR_S
	rebuild()
	_poll()


## Asks the board about the proof until its check is done (or the panel closes).
func _poll() -> void:
	while is_inside_tree() and view == "result" and _proof().get("state", "checking") == "checking" \
			and Time.get_ticks_msec() / 1000.0 < _poll_until:
		await get_tree().create_timer(POLL_S).timeout
		if not is_inside_tree():
			return
		var r: Dictionary = await _board(HTTPClient.METHOD_GET, BoardApi.thread_path(String(thread.get("id", ""))), null, 20.0)
		if is_inside_tree() and bool(r.get("ok", false)) and typeof(r["data"]) == TYPE_DICTIONARY:
			thread = r["data"]
			rebuild()


func _board(method: int, path: String, body_: Variant, timeout_s: float) -> Dictionary:
	if sync != null and sync.send_board.is_valid():
		return await sync.send_board.call(method, path, body_, timeout_s)
	return await Link.board(method, path, body_, timeout_s)


func _proof() -> Dictionary:
	return thread.get("proof", {}) if typeof(thread.get("proof")) == TYPE_DICTIONARY else {}


func _result() -> void:
	var p := _proof()
	var said := ActivityApi.proof_state(p)
	set_titles("📸  Proof posted", String(thread.get("title", "")))
	if _preview != null:   # a claim without a photo shows none
		body.add_child(_photo_box())
	var v := Ui.vbox(4)
	var head := Ui.label(String(said["title"]), "Heading", true)
	head.name = "State"
	head.add_theme_font_size_override("font_size", 18)
	head.add_theme_color_override("font_color", said["colour"])
	v.add_child(head)
	if not String(said["text"]).is_empty():
		v.add_child(Ui.label(String(said["text"]), "", true))
	var card := Ui.panel("Card", v)
	card.add_theme_stylebox_override("panel", Ui.box(Color("131d3a"), 14, Color(said["colour"], 0.6), 1,
		Vector4(14, 12, 14, 12)))
	body.add_child(card)
	var facts := PackedStringArray([ActivityKinds.label(String(p.get("kind", kind))), "%d min" % int(p.get("minutes", minutes)),
		ActivityPanel._day_name(String(p.get("date", day)))])
	body.add_child(Ui.label("  ·  ".join(facts), "Muted", true))
	var row := Ui.hbox(8)
	var sp := Control.new()
	sp.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(sp)
	if hud != null and hud.board != null and not String(thread.get("id", "")).is_empty():
		var open := Ui.button("Open on the board", "Ghost", func() -> void: hud.open_panel("board", String(thread["id"])))
		open.name = "OpenBoard"
		row.add_child(open)
	var done := Ui.button("Done", "Mint", close)
	done.name = "Done"
	row.add_child(done)
	footer.add_child(row)


func _photo_box() -> Control:
	if _preview == null:
		var v := Ui.vbox(4)
		v.alignment = BoxContainer.ALIGNMENT_CENTER
		v.custom_minimum_size.y = 120
		var i := Ui.label("📷", "")
		i.add_theme_font_size_override("font_size", 38)
		i.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		v.add_child(i)
		var t := Ui.label("No photo yet", "Muted")
		t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		v.add_child(t)
		return Ui.panel("Tile", v)
	var tr := TextureRect.new()
	tr.name = "Photo"
	tr.texture = _preview
	tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	tr.custom_minimum_size = Vector2(0, PREVIEW_H)
	return Ui.panel("Tile", tr)
