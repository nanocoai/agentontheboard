class_name ProofPhoto
extends RefCounted
## A proof's photo while its thread is open (spec/docs/board.md, Proof): read with the person's own sign-in (Link.board_file),
## for who may see it, and kept in memory only, never in a file. drop() lets it go: the thread closed, the panel closed, or
## the person may not see it any more (a teammate, once the proof is decided).
##
## A photo from a phone's camera is often stored on its side, with a note of how to turn it (EXIF's orientation; the world
## keeps that note and removes the rest). Godot does not read it, so upright() turns the picture here.

signal changed

const MOST_BYTES := 8 * 1024 * 1024   ## more than any world keeps of a photo (5 MB)
const SIDE := 2048                    ## px of the long side as the app keeps it: enough to read a watch's screen, large
const GONE := "The photo is not here any more."
const REFUSED := "You may not see this photo any more."
const FAILED := "The photo did not load."
const UNREADABLE := "The app cannot show this photo."

## fetch(path, most bytes) -> BoardApi.file_result: Link.board_file in the app, a stand-in in the tests.
var fetch: Callable
var thread := ""              ## whose photo this is ("" none)
var state := ""               ## "" none, loading, ready, or why there is none: gone, refused, failed (worth another try), unreadable
var words := ""               ## that reason, for people
var texture: ImageTexture
var _seq := 0


func _init(from: Callable = Callable()) -> void:
	fetch = from


## The photo of this thread's proof: it loads unless it is here or on its way.
func want(id: String) -> void:
	if id == thread and state in ["loading", "ready"]:
		return
	drop()
	thread = id
	state = "loading"
	changed.emit()
	var seq := _seq
	var keep := self   # the panel may let go of this object while the answer is on its way
	var r: Dictionary = await fetch.call(BoardApi.photo_path(id), MOST_BYTES)
	if seq != keep._seq:
		return
	if not r["ok"]:
		var code := String(r.get("code", ""))
		_end("gone" if code == "not_found" else "refused" if code == "forbidden" else "failed")
		return
	var bytes: PackedByteArray = r["bytes"]
	var got := {}
	var task := AppQuit.run_task(func() -> void: got["image"] = decode(bytes), "a proof's photo", true)
	while not AppQuit.task_done(task):   # off the main thread (a browser has one: there it is done already)
		await (Engine.get_main_loop() as SceneTree).process_frame
	if seq != _seq:
		return
	var img: Image = got.get("image")
	if img == null:
		_end("unreadable")
		return
	texture = ImageTexture.create_from_image(img)
	state = "ready"
	changed.emit()


## Lets the photo go. An answer that is still on its way is dropped when it comes.
func drop() -> void:
	_seq += 1
	thread = ""
	state = ""
	words = ""
	texture = null


func _end(why: String) -> void:
	state = why
	words = {"gone": GONE, "refused": REFUSED, "unreadable": UNREADABLE}.get(why, FAILED)
	changed.emit()


# --- the picture -------------------------------------------------------------------------------------------------

## The picture in a JPEG's or a PNG's bytes, upright, at most SIDE px on its long side and with mipmaps (it is drawn much
## smaller than it is); null when the bytes are no such picture.
static func decode(bytes: PackedByteArray) -> Image:
	var img := Image.new()
	var err := ERR_FILE_UNRECOGNIZED
	if _starts(bytes, [0xff, 0xd8, 0xff]):
		err = img.load_jpg_from_buffer(bytes)
	elif _starts(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]):
		err = img.load_png_from_buffer(bytes)
	if err != OK or img.is_empty():
		return null
	var most := maxi(img.get_width(), img.get_height())
	if most > SIDE:
		img.resize(maxi(1, roundi(float(img.get_width()) * SIDE / most)), maxi(1, roundi(float(img.get_height()) * SIDE / most)),
			Image.INTERPOLATE_BILINEAR if most < 2 * SIDE else Image.INTERPOLATE_TRILINEAR)
	upright(img, orientation(bytes))
	img.generate_mipmaps()
	return img


## Turns and mirrors a picture that is stored in this EXIF orientation (1 to 8) the way it was taken.
static func upright(img: Image, how: int) -> void:
	if how in [2, 5, 7]:
		img.flip_x()
	match how:
		3:
			img.rotate_180()
		4:
			img.flip_y()
		6, 7:
			img.rotate_90(CLOCKWISE)
		5, 8:
			img.rotate_90(COUNTERCLOCKWISE)


## The EXIF orientation in a JPEG's or a PNG's bytes: 1 (as it is) to 8; 1 where there is none.
static func orientation(b: PackedByteArray) -> int:
	if _starts(b, [0xff, 0xd8]):   # JPEG: segments until the picture itself (SOS)
		var i := 2
		while i + 4 <= b.size() and b[i] == 0xff:
			if b[i + 1] == 0xff:   # a fill byte before a marker
				i += 1
				continue
			var n := (b[i + 2] << 8) | b[i + 3]
			if b[i + 1] == 0xda or n < 2:
				break
			if b[i + 1] == 0xe1 and _at(b, i + 4, "Exif") and i + 2 + n <= b.size():
				return _tiff(b.slice(i + 10, i + 2 + n))
			i += 2 + n
	elif _starts(b, [0x89, 0x50, 0x4e, 0x47]):   # PNG: chunks
		var i := 8
		while i + 12 <= b.size():
			var n := (b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]
			if i + 12 + n > b.size():
				break
			if _at(b, i + 4, "eXIf"):
				return _tiff(b.slice(i + 8, i + 8 + n))
			i += 12 + n
	return 1


## The orientation (tag 0x0112) in an EXIF block's first directory.
static func _tiff(t: PackedByteArray) -> int:
	var big := _at(t, 0, "MM")
	if t.size() < 14 or not (big or _at(t, 0, "II")):
		return 1
	var u16 := func(at: int) -> int: return (t[at] << 8) | t[at + 1] if big else (t[at + 1] << 8) | t[at]
	var at: int = ((u16.call(4) << 16) | u16.call(6)) if big else ((u16.call(6) << 16) | u16.call(4))
	if at < 8 or at + 2 > t.size():
		return 1
	for k in int(u16.call(at)):
		var e := at + 2 + k * 12
		if e + 12 > t.size():
			break
		if int(u16.call(e)) == 0x0112:
			var v: int = u16.call(e + 8)
			return v if v >= 1 and v <= 8 else 1
	return 1


static func _starts(b: PackedByteArray, head: Array) -> bool:
	if b.size() < head.size():
		return false
	for i in head.size():
		if b[i] != head[i]:
			return false
	return true


static func _at(b: PackedByteArray, i: int, text: String) -> bool:
	return i + text.length() <= b.size() and b.slice(i, i + text.length()).get_string_from_ascii() == text
