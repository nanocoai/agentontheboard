extends Node
## Checks the size of a speech bubble (FloatText.say, say_size) on phones and a computer: a long line wraps between
## words, at a width that fits a phone held upright (412 x 915, and a small one, 360 x 800) and one on its side
## (915 x 412), on three lines at most, the last ending in "…" when there is more; a line with new lines in it the
## same; a word longer than a line wraps inside it, and the cut never splits an emoji. Before, a bubble never wrapped:
## a line of 140 letters made a bubble 827 points wide on a phone (951 on a computer), more than half of it off the
## screen, and a line of ten lines a bubble of ten. A short line, and the office's own longest lines, show as before
## (on one line, at the same size), and the bubble said is the one say_size measures (SchoolWorld places bubbles with
## it).
## A wrapped bubble is one paragraph (its lines joined with FloatText.LINE_BREAK, U+2028, not a new line): each line has
## the direction of the whole text, so a right-to-left bubble whose second line starts with a Latin word shows that
## line's words in the sentence's order (before, the line was its own left-to-right paragraph: "login fix ואחר כך
## בדקתי" read "ואחר כך בדקתי" last), and a name's isolate cut at the bubble's end is closed before its "…". A
## right-to-left bubble is aligned on the right (before: on the left). A bubble over someone near the screen's top
## keeps its top on the screen (before: only its sides were kept on it).
## A scene (the app's autoloads: Layout, Ui). After an import:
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
		_check(shown.split(FloatText.LINE_BREAK).size() <= 3 and box.y <= three_h + 0.5 and not shown.contains("\n"),
			"%s: on three lines at most, one paragraph (got %d, %.0f high; three lines: %.0f)"
			% [what, shown.split(FloatText.LINE_BREAK).size(), box.y, three_h])
		_check(shown.replace(FloatText.LINE_BREAK, " ") == LONG, "%s: every word of it shows (got %s)" % [what, shown.c_escape()])
		_check(_said_box(ft) == box, "%s: the bubble said is the one say_size measures (%s, %s)" % [what, _said_box(ft), box])
		# a line of ten lines: three, the last ending in "…"
		var cut := _said(ft, who, ten)
		_check(cut == FloatText.LINE_BREAK.join(["Line 1", "Line 2", "Line 3…"]),
			"%s: a line of ten lines shows three, then … (got %s)" % [what, cut.c_escape()])
		_check(ft.say_size(ten).y <= three_h + 0.5, "%s: its bubble is three lines high (got %s)" % [what, ft.say_size(ten)])
		# a word longer than a line: wrapped inside it
		var word := "https://example.com/" + "a".repeat(120)
		var wide := ft.say_size(word)
		_check(wide.x <= most and wide.y <= three_h + 0.5, "%s: a word of 140 letters wraps inside it (got %s)" % [what, wide])
		# emoji with a skin tone: the cut keeps each one whole
		var thumbs := "👍🏽".repeat(90)
		var kept := _said(ft, who, thumbs)
		_check(kept.ends_with("👍🏽…") and kept.replace(FloatText.LINE_BREAK, "").trim_suffix("…").replace("👍🏽", "").is_empty(),
			"%s: 90 thumbs up with a skin tone are cut whole (got %s)" % [what, kept.right(8).c_escape()])
		# short lines and the office's own longest: as before, on one line at the same size
		for line: String in ["Hello!", "Merged 🚀"] + OWN:
			var before := ft._say_panel(line)   # a bubble of the line as it is, as every bubble was made before
			ft.add_child(before)
			var same := ft.say_size(line) == before.get_combined_minimum_size()
			before.free()
			_check(same and _said(ft, who, line) == line, "%s: \"%s\" shows as before" % [what, line])
	await _right_to_left(ft, who, screen)
	await _top_kept(ft, screen)
	Layout.force(false)
	print("test_speech_bubbles: %d checks, %d failed" % [_checks, _failed])
	get_tree().quit(1 if _failed else 0)


## A right-to-left bubble on a phone held upright: one paragraph, every line in the text's direction, aligned on the
## right; a name's isolate cut at the end is closed before the "…".
func _right_to_left(ft: FloatText, who: Node3D, screen: Control) -> void:
	screen.size = Vector2(412, 915)
	Layout.force(true, false)
	await _frames(2)
	# a Hebrew line whose second line starts with a Latin word (the writer's new line starts it, so it is the second
	# line in every font): on that line the Latin words come first, on the right, the Hebrew after them, on their left
	var he := "\u200fהיום בבוקר מיזגתי שלושה שינויים\nlogin fix ואחר כך בדקתי"
	ft.say(who, he, 3.0, 1.5)
	var label := (ft._items[-1]["node"] as Control).get_child(0) as Label
	await _frames(1)
	var t := label.text
	var login := label.get_character_bounds(t.find("login"))
	var after := label.get_character_bounds(t.find("בדקתי"))
	_check(not t.contains("\n") and label.get_line_count() == 2 and is_equal_approx(login.position.y, after.position.y)
		and login.position.x > after.position.x,
		"a right-to-left bubble's second line keeps the sentence's order: \"login\" right of \"בדקתי\" (%s, %s; %s)"
		% [login, after, t.c_escape()])
	_check(label.horizontal_alignment == HORIZONTAL_ALIGNMENT_RIGHT, "a right-to-left bubble is aligned on the right")
	ft.say(who, "Hello there", 3.0, 1.5)
	_check(((ft._items[-1]["node"] as Control).get_child(0) as Label).horizontal_alignment == HORIZONTAL_ALIGNMENT_LEFT,
		"a left-to-right bubble is aligned on the left")
	# a Hebrew line that starts with a sign Godot reads as a letter (a flag, a Roman numeral) is laid out from left to
	# right: the bubble is aligned on the side where its lines start, so a short last line stands under them
	for first: String in ["🇪🇺", char(0x2163), "🏆", char(0x05f4)]:
		ft.say(who, first + " היום בבוקר מיזגתי שלושה שינויים גדולים לענף הראשי ואחר כך בדקתי שהכל עובד כמו שצריך", 3.0, 1.5)
		label = (ft._items[-1]["node"] as Control).get_child(0) as Label
		await _frames(1)
		var rtl := label.get_character_bounds(0).position.x > label.get_character_bounds(first.length() + 1).position.x
		_check((label.horizontal_alignment == HORIZONTAL_ALIGNMENT_RIGHT) == rtl and rtl == (first in ["🏆", char(0x05f4)]),
			"a Hebrew bubble that starts with \"%s\" is aligned as Godot lays it out (%s)" % [first, "right" if rtl else "left"])
	# the reviewer's line, wrapped by the width: one paragraph, so each line takes the text's direction
	var wrapped := ft.say_text("\u200fהיום בבוקר מיזגתי שלושה שינויים גדולים לענף הראשי: login fix, search speed, billing export ואחר כך בדקתי שהכל עובד")
	_check(wrapped.contains(FloatText.LINE_BREAK) and not wrapped.contains("\n"), "a wrapped bubble is one paragraph (%s)" % wrapped.c_escape())
	# a name's isolate cut at the bubble's end: closed before the "…"
	var font := ThemeDB.fallback_font
	var name := WorldWords.name_in("שרה כהן לוי מזרחי")
	var text := "Hi " + name + " ok"
	var width := font.get_string_size("Hi " + "שרה כהן", HORIZONTAL_ALIGNMENT_LEFT, -1, 16).x + 2.0
	var one := FloatText.fit_lines(text, font, 16, width, 1)
	_check(one.ends_with("\u2069…") and WorldWords.balanced(one) == one,
		"a name cut at the bubble's end is closed before the \"…\" (%s)" % one.c_escape())


## A bubble over someone near the screen's top: its top stays on the screen (4 points down), as it is placed and as it
## shows; one lower down shows where it did.
func _top_kept(ft: FloatText, screen: Control) -> void:
	screen.size = Vector2(915, 412)
	Layout.force(true, true)
	var cam := Camera3D.new()
	add_child(cam)
	cam.current = true
	var high := Node3D.new()
	add_child(high)
	await _frames(2)
	# a point just under the top edge: its bubble would go up past it
	high.global_position = cam.project_position(Vector2(ft.size.x * 0.5, 10.0), 8.0)
	var text := "A long line for three lines of a bubble on a phone held on its side, over someone near the top of the screen today"
	var box := ft.say_box(high, text, 0.0)
	_check(box.has_area() and box.position.y >= ft.get_global_rect().position.y + 4.0 - 0.01,
		"a bubble near the top is placed with its top on the screen (%s)" % box)
	ft.say(high, text, 3.0, 0.0)
	await _frames(2)
	var shown := ft._items[-1]["node"] as Control
	_check(shown.position.y >= 4.0 - 0.01, "and it shows there (%s)" % shown.position)
	var low := Node3D.new()
	add_child(low)
	low.global_position = cam.project_position(Vector2(ft.size.x * 0.5, ft.size.y * 0.8), 8.0)
	var free := ft.say_box(low, "Hi", 0.0)
	_check(free.position.y > ft.size.y * 0.5, "a bubble lower down shows over its speaker as before (%s)" % free)
	cam.queue_free()
	high.queue_free()
	low.queue_free()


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
