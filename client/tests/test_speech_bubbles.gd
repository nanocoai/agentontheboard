extends Node
## Checks the size of a speech bubble (FloatText.say, say_size) on phones and a computer: a long line wraps between
## words, at a width that fits a phone held upright (412 x 915, and a small one, 360 x 800) and one on its side
## (915 x 412), on three lines at most, the last ending in "…" when there is more; a line with new lines in it the
## same; a word longer than a line wraps inside it, and the cut never splits an emoji. Before, a bubble never wrapped:
## a line of 140 letters made a bubble 827 points wide on a phone (951 on a computer), more than half of it off the
## screen, and a line of ten lines a bubble of ten. A short line, and the office's own longest lines, show as before
## (on one line, at the same size), and the bubble said is the one say_size measures (SchoolWorld places bubbles with
## it). A scene (the app's autoloads: Layout, Ui). After an import:
##   Godot --headless --path client res://tests/test_speech_bubbles.tscn

## 140 letters, the most a server's line has (spec/v0/feed.schema.json: an event's speech, a beat's lines).
const LONG := "The release notes are ready for review and the deploy guide is up to date, so please take a look " \
	+ "before lunch today if you can. Thanks a lot"
## The office's own longest lines (a padel line with the demo's longest racket name; a knock card with three names).
const OWN := ["A Control Nine?! I'm playing with the house racket…", "🚪 3 knocks: Alexandra, Christopher, Bartholomew…"]
## [what, the screen (points), the phone layout, held on its side, the widest bubble that may show]
const SCREENS := [
	["a phone held upright", Vector2(412, 915), true, false, 350.0],
	["a small phone held upright", Vector2(360, 800), true, false, 350.0],
	["a phone on its side", Vector2(915, 412), true, true, 350.0],
	["a computer", Vector2(1600, 900), false, false, 400.0],
]

var _checks := 0
var _failed := 0


func _ready() -> void:
	var screen := Control.new()
	add_child(screen)
	var ft := FloatText.new()
	screen.add_child(ft)
	var who := Node3D.new()
	add_child(who)
	_check(LONG.length() == 140, "the long line has 140 letters (got %d)" % LONG.length())
	var rows := PackedStringArray()
	for i in 10:
		rows.append("Line %d" % (i + 1))
	var ten := "\n".join(rows)
	for s: Array in SCREENS:
		var what := String(s[0])
		screen.size = s[1]
		Layout.force(bool(s[2]), bool(s[3]))
		await _frames(2)
		var most := float(s[4])
		var three_h := ft.say_size("Line 1\nLine 2\nLine 3").y   # a bubble of three short lines
		# a line of 140 letters: wrapped, inside the screen, on three lines, every word shown
		var box := ft.say_size(LONG)
		_check(box.x <= most and box.x <= ft.size.x - 8.0,
			"%s: a line of 140 letters makes a bubble at most %d wide, inside the screen (got %s on %s)" % [what, most, box, ft.size])
		var shown := _said(ft, who, LONG)
		_check(shown.split("\n").size() <= 3 and box.y <= three_h + 0.5,
			"%s: on three lines at most (got %d, %.0f high; three lines: %.0f)" % [what, shown.split("\n").size(), box.y, three_h])
		_check(shown.replace("\n", " ") == LONG, "%s: every word of it shows (got %s)" % [what, shown.c_escape()])
		_check(_said_box(ft) == box, "%s: the bubble said is the one say_size measures (%s, %s)" % [what, _said_box(ft), box])
		# a line of ten lines: three, the last ending in "…"
		var cut := _said(ft, who, ten)
		_check(cut == "Line 1\nLine 2\nLine 3…", "%s: a line of ten lines shows three, then … (got %s)" % [what, cut.c_escape()])
		_check(ft.say_size(ten).y <= three_h + 0.5, "%s: its bubble is three lines high (got %s)" % [what, ft.say_size(ten)])
		# a word longer than a line: wrapped inside it
		var word := "https://example.com/" + "a".repeat(120)
		var wide := ft.say_size(word)
		_check(wide.x <= most and wide.y <= three_h + 0.5, "%s: a word of 140 letters wraps inside it (got %s)" % [what, wide])
		# emoji with a skin tone: the cut keeps each one whole
		var thumbs := "👍🏽".repeat(90)
		var kept := _said(ft, who, thumbs)
		_check(kept.ends_with("👍🏽…") and kept.replace("\n", "").trim_suffix("…").replace("👍🏽", "").is_empty(),
			"%s: 90 thumbs up with a skin tone are cut whole (got %s)" % [what, kept.right(8).c_escape()])
		# short lines and the office's own longest: as before, on one line at the same size
		for line: String in ["Hello!", "Merged 🚀"] + OWN:
			var before := ft._say_panel(line)   # a bubble of the line as it is, as every bubble was made before
			ft.add_child(before)
			var same := ft.say_size(line) == before.get_combined_minimum_size()
			before.free()
			_check(same and _said(ft, who, line) == line, "%s: \"%s\" shows as before" % [what, line])
	Layout.force(false)
	print("test_speech_bubbles: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


## The text of the bubble FloatText.say shows for `text` over `who` (its last bubble).
func _said(ft: FloatText, who: Node3D, text: String) -> String:
	ft.say(who, text, 3.0, 1.5)
	return ((ft._items[-1]["node"] as Control).get_child(0) as Label).text


## The size of the last bubble said, as say_size gives one (its shadow left out).
func _said_box(ft: FloatText) -> Vector2:
	return (ft._items[-1]["node"] as Control).get_combined_minimum_size()


func _check(ok: bool, what: String) -> void:
	_checks += 1
	if not ok:
		_failed += 1
		print("FAIL: " + what)


func _frames(n: int) -> void:
	for i in n:
		await get_tree().process_frame
