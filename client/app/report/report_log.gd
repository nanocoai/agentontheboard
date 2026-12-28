class_name ReportLog
extends Logger
## The last lines of the app's own log, for "Report a problem" (ProblemReport): what the app and the engine print, and
## the steps the app reaches (Bench.milestone). At most LINES lines and LETTERS letters, in memory only: nothing of it
## is stored or sent.
## A log line can hold something private: an address, a person's name in a path, their text in an error. So a line comes
## in only in a form that stands in this file (rule()). FORMS are the app's own lines, with a slot for each value. A
## value shows only when it is a number, one of the app's own words or a file of the app; any other value becomes "…",
## and a line in no form is left out. Of an error in the engine only its place in the source shows, which tells the rest.
## So a new log line in the code can give nothing away: it is only missing here until its form stands in the table.

const LINES := 40
const LETTERS := 4000
const RAW := 1000          ## of a longer line only this much is judged
const KNOWN := 256         ## lines remembered as already judged, so a flood of one error costs little

## The slots of a form: {n} a number, {x} a hex number, {w} one of WORDS, {e} one of Godot's own words for an error, {r} a
## file of the app or of its open packs, {c} a Java exception's class, {k} one of KEY_WORK; {-} any value, shown as "…";
## {+} another text, which must have a form itself ("…" without one).
## The first form that fits counts: the exact ones stand before the wide ones. tests/test_report.gd fails when a sentence
## changes in the code and not here.
const FORMS := """
[bench] office ready after {n} ms {-}
[bench] {n} people in after {n} ms {-}
[quality] {w} (start): the 3D view at {n} of the window's pixels, MSAA {n}x
[quality] {w} ({w})
[instance] gave the link to the app that runs
[instance] no app answered: this copy runs
[instance] another copy of the app takes the links
[instance] a line from a copy that has gone: dropped
[instance] a link from another copy of the app
[link] not opened: only web addresses open
[invite] the question that is open is about this link's office
[invite] waits (link): the question before it comes first
[invite] an office's link came: the question about a page goes
[invite] ignored ({w}): a question about another link is open
[invite] refused ({w}): {-}
[invite] asks: connect to {-} ({w})
[invite] asks: open a page at {-} in the browser ({w})
[invite] the browser opens a page at {-}
[invite] asks: {-}
[invite] office: {w} ({+})
[invite] office: {-}, sign-in: {w} at {-}
[connect] signed in in the browser: the window comes to the front
[connect] cannot open {-} ({w}): {+}
[connect] {+} ({-})
[board] {w}: {n} threads
office: the server said {w}: {-}
office: the server said {-}
office: the board's address is on another host or not secure; the app leaves the board out
office: could not renew the sign-in: {+}
office: layout {-} not found; drawing a placeholder floor
office: floor {-} is not in this build; the office shows the others
office: cannot load floor scene {r}
office: cannot load floor scene {-}
office: {r} came with {n} empty meshes; loading it again
office: still loading after {n} s: {-}
office: no character {-} for {-}, and none to stand in
office: {-}'s pet {-} is not here, or is not a pet
office: cannot load {r}
office: cannot load {-}
office nav: no navigation data in {-}; people walk straight
character: cannot load {r}
character: cannot load {-}
pet: cannot load {r}
pet: cannot load {-}
world: cannot load {r}
world: cannot load {-}
worlds: {-} is not a world scene; drawing the office
render watch: the renderer is skipping draws (uniform_set is null); some objects stay black
feed: cannot read {-}
feed: {-} is not a JSON object
feed: spec is {-}, this client speaks {-}
feed: office.features.{-} is not true or false; it reads as {-}
phone: the Android plugin is version {n}, the app wants {n}
keychain: this sign-in is too long to keep ({n} characters)
keychain: cannot keep the sign-in (iOS Keychain status {n})
keychain: cannot keep the sign-in ({n}) {-}
keychain: cannot keep the sign-in ({n})
keychain: cannot read the kept sign-in (iOS Keychain status {n})
keychain: cannot read the kept sign-in ({n})
keychain: cannot remove the kept sign-in (iOS Keychain status {n})
keychain: cannot write the sealed sign-in ({e})
keychain: the Keystore gave a {n}-byte nonce
keychain: cannot {k}: {c}
keychain: cannot {k}
keychain: {-}
packs: {-}: the kept copy is not good ({+}); downloading it again
packs: {-} is not used: {+}
packs: no pack.json for {-}
packs: the feed lists a pack with an id that is not valid ({-})
the download did not start ({e})
the download grew past the {n} bytes the feed lists
the download failed (HTTPRequest result {n})
the server answered {n}
cannot read the file ({e})
it has {n} bytes, not the {n} the feed lists
its SHA-256 is not the one the feed lists
cannot keep the download ({e})
Godot could not mount it
The live connection closed ({n}).
The live connection went quiet.
The live connection did not open in time.
Cannot open the live connection ({e}).
The office asked this app to slow down.
This device was too busy to answer the office in time.
This world is gone.
Cannot renew the sign-in to {-}
Cannot load {-}: {+} Try again in a minute.
Cannot sign in to {-} right now: {+} Try again in a minute.
{-} is not working right now (it answered {n}){-}
{-} could not sign you in ({n}). Try again.
Cannot reach {-} ({e}).
Cannot reach {-}
Cannot connect to {-}
Agent Office cannot find {-}
Agent Office cannot reach {-}
{-} answered {n}.
{-} did not answer in time.
{-} is not a known address.
{-} has no valid security certificate{-}
{-} sent more than this app reads.
{-} sent this app somewhere else.
The request to {-} failed ({n}).
expired
Sign-in cancelled.
The code ran out before the sign-in was done. Try again.
The sign-in did not come back from the browser in {n} minutes. Try again.
The sign-in came back without a code. Try again.
The sign-in came back from another provider {-}
The sign-in did not go through: {-}
The sign-in provider refused: {-}
The sign-in provider did not answer with tokens: {+}
The sign-in provider did not start a sign-in with a code: {-}
The sign-in provider {-}
Cannot read the sign-in provider's settings: {+}
Cannot open a local address for the sign-in to come back to.
This app cannot take the sign-in back from the browser.
mbedtls error: returned {x}
"""

## The app's own words for a value ({w}): graphics levels, where a link came from, what stopped an office from opening,
## how a person signed in, the board's lists, games, and the office's codes (with Link.ACTION_MESSAGES' keys).
const WORDS := ["auto", "high", "medium", "low", "chosen", "link", "clipboard", "paste", "typed", "offline", "down",
	"not_office", "insecure", "app_old", "office_old", "setup", "sign_in", "sign_in_failed", "not_member", "forbidden", "gone", "kept",
	"app", "code", "browser", "page", "github", "oidc", "none", "waiting", "mentions", "open", "all", "menu", "cpu", "2p",
	"demo", "host", "guest", "true", "false"]

## What the app may not manage with the sign-in's key ({k}, keychain.gd).
const KEY_WORK := ["remove the sign-in key", "seal the sign-in", "open the kept sign-in", "open the Android Keystore",
	"load the Android Keystore", "read the sign-in key", "describe the sign-in key", "make the sign-in key"]

## The steps (Bench.milestone) that tell how far the app came. Only the values in STEP_VALUES go with one: the first that
## the step has, and `why`, which is judged as a line is.
const STEPS := ["discovered", "signed_in", "sign_in_failed", "kept_sign_in_ended", "code_refused", "browser_page",
	"browser_opened", "code_shown", "refreshed", "refresh_failed", "kept", "feed", "live", "socket_down", "error",
	"floors_loading", "floor_reloaded", "characters_loading", "people_in", "padel_open", "padel_closed", "padel_lobby",
	"padel_go", "padel_fallback", "padel_over", "padel_result", "soccer_open", "soccer_closed"]
const STEP_VALUES := ["how", "problem", "mode", "role", "people", "count", "ok"]
const STEP_ERRORS := ["sign_in_failed", "refresh_failed", "socket_down", "error"]

const HEADS := ["ERROR", "WARNING", "SCRIPT ERROR", "SHADER ERROR"]   ## by Logger.ErrorType

static var current: ReportLog        ## this run's log, from start() to stop()
static var _forms: Array[Form] = []
static var _step: RegEx
static var _head: RegEx
static var _place: RegEx

var _mutex := Mutex.new()         ## the engine logs from any thread
var _lines := {}                  ## a line -> [when it came last (ms since the app's start), how often]; the newest last
var _judged := {}                 ## a raw line's hash -> what rule() made of it
var _error := []                  ## the last step that was an error: [line, when]


## A form of the table, ready to match.
class Form:
	var re: RegEx
	var parts: PackedStringArray   ## its fixed texts and its slots, in turn


## From here on the app's log is kept (main.gd, as the app starts, and stop() as it ends). Never at another time: the
## engine's list of loggers has no lock, and a change while another thread prints can crash it.
static func start() -> void:
	if current != null:
		return
	_compile()
	current = ReportLog.new()
	OS.add_logger(current)


static func stop() -> void:
	if current != null:
		OS.remove_logger(current)
		current = null


## The line as a report may hold it, or "" for a line that stays out: the one rule, which every line goes through.
static func rule(line: String) -> String:
	_compile()
	var l := line.strip_edges().left(RAW)
	var m := _step.search(l)
	if m != null and m.get_string(1) in STEPS:
		var value := m.get_string(2)
		if not value.is_empty():
			value = " (%s)" % (value if value in WORDS or value.is_valid_int() and value.length() < 6 else "…")
		var why := m.get_string(3)
		if not why.is_empty():
			why = ": " + _or_dots(_form(why))
		return "step " + m.get_string(1) + value + why
	m = _head.search(l)
	if m == null:
		return _form(l)
	var at := m.get_string(3)
	var text := _form(m.get_string(2))
	if at.is_empty() and text.is_empty():
		return ""
	return "%s: %s%s" % [m.get_string(1), _or_dots(text), " (at %s)" % at if not at.is_empty() else ""]


## A step the app reached (Bench.milestone), as a line of the log.
static func step(name: String, data: Dictionary) -> void:
	if current == null or not name in STEPS:
		return
	var value := ""
	for key: String in STEP_VALUES:
		if data.has(key):
			value = str(data[key])
			break
	var why := str(data.get("why", ""))
	current._take("step %s%s%s" % [name, " (%s)" % value if not value.is_empty() else "", ": " + why if not why.is_empty() else ""],
		name in STEP_ERRORS)


## The log for a report, the oldest line first: "<time since the app's start>  <line>", and how often when it came again.
func lines() -> PackedStringArray:
	var out := PackedStringArray()
	_mutex.lock()
	var texts := _lines.keys()
	texts.reverse()
	var room := LETTERS
	for text: String in texts:
		var often := int(_lines[text][1])
		var l := "%s  %s%s" % [clock(_lines[text][0]), text, " (%d times)" % often if often > 1 else ""]
		room -= l.length() + 1
		if room < 0:
			break
		out.append(l)
	_mutex.unlock()
	out.reverse()
	return out


## The last step that was an error, as a line of the log without the word "step"; "" when there was none.
func last_error() -> String:
	_mutex.lock()
	var e := _error
	_mutex.unlock()
	return "" if e.is_empty() else "%s at %s" % [String(e[0]).trim_prefix("step "), clock(e[1])]


## A time since the app's start: 0:07, 12:31, 1:02:05.
static func clock(ms: int) -> String:
	var s := ms / 1000
	return "%d:%02d:%02d" % [s / 3600, s / 60 % 60, s % 60] if s >= 3600 else "%d:%02d" % [s / 60, s % 60]


func _log_message(message: String, _error_line: bool) -> void:
	for line in message.split("\n", false):
		_take(line)


func _log_error(function: String, file: String, line: int, code: String, _rationale: String, _editor_notify: bool,
		error_type: int, script_backtraces: Array[ScriptBacktrace]) -> void:
	# never the rationale: it is a check's own sentence, with values in it
	var at := PackedStringArray()
	if not function in ["push_error", "push_warning"]:   # the engine's own functions, whoever calls them
		at.append("%s:%d" % [file, line])
	for b in script_backtraces:   # a build for developers: the app's line that led there
		for i in b.get_frame_count():
			at.append("%s:%d" % [b.get_frame_file(i), b.get_frame_line(i)])
			if _place.search(at[-1]) != null:
				break
	var places := PackedStringArray()
	for p in at:
		if _place.search(p) != null and not p in places:
			places.append(p)
	_take("%s: %s%s" % [HEADS[clampi(error_type, 0, HEADS.size() - 1)], code.left(RAW / 2).replace("\n", " "),
		" (at %s)" % ", ".join(places) if not places.is_empty() else ""])


## One raw line of the log, from any thread.
func _take(raw: String, is_error := false) -> void:
	_mutex.lock()
	var key := raw.hash()   # the raw text itself is not kept
	if not _judged.has(key):
		if _judged.size() >= KNOWN:
			_judged.clear()
		_judged[key] = rule(raw)
	var text: String = _judged[key]
	if not text.is_empty():
		var now := Time.get_ticks_msec()
		var often := int(_lines[text][1]) if _lines.has(text) else 0
		_lines.erase(text)   # it moves to the end
		_lines[text] = [now, often + 1]
		if _lines.size() > LINES:
			_lines.erase(_lines.keys()[0])
		if is_error:
			_error = [text, now]
	_mutex.unlock()


## The text in the first form that fits, its values shown or "…"; "" when none fits.
static func _form(text: String) -> String:
	for f in _forms:
		var m := f.re.search(text)
		if m == null:
			continue
		var out := ""
		for i in f.parts.size():
			if i % 2 == 0:
				out += f.parts[i]
				continue
			var value := m.get_string((i + 1) / 2)
			match f.parts[i]:
				"-":
					out += "…" if not value.strip_edges().is_empty() else ""
				"+":
					out += _or_dots(_form(value))
				_:
					out += value
		return out
	return ""


static func _or_dots(text: String) -> String:
	return text if not text.is_empty() else "…"


## Makes the table ready, once.
static func _compile() -> void:
	if not _forms.is_empty():
		return
	var errors := PackedStringArray()
	for e in range(OK, ERR_PRINTER_ON_FIRE + 1):
		errors.append(_plain(error_string(e)))
	var words := PackedStringArray(WORDS + Link.ACTION_MESSAGES.keys())
	var number := "-?[0-9]{1,9}(?:\\.[0-9]{1,6})?"
	var file := "[A-Za-z0-9_./-]{1,160}"
	var slots := {"n": number, "x": "-?0x[0-9a-fA-F]{1,8}", "w": "|".join(words), "k": "|".join(KEY_WORK), "e": "|".join(errors),
		"r": "res://(?:app|addons|fonts|packs/(?:athletes|classmates|default|padel|school|soccer))/" + file,
		"c": "(?:java|javax|android|androidx)(?:\\.[A-Za-z0-9_$]{1,60}){1,8}", "-": ".*?", "+": ".*"}
	var slot := RegEx.create_from_string("\\{(.)\\}")
	for line in FORMS.split("\n", false):
		var f := Form.new()
		var pattern := "^"
		var from := 0
		for m in slot.search_all(line):
			var fixed := line.substr(from, m.get_start() - from)
			f.parts.append_array([fixed, m.get_string(1)])
			pattern += "%s(%s)" % [_plain(fixed), slots[m.get_string(1)]]
			from = m.get_end()
		f.parts.append(line.substr(from))
		f.re = RegEx.create_from_string(pattern + _plain(line.substr(from)) + "$")
		_forms.append(f)
	# an error's place: a file of the engine's source, or of the app's own code
	var place := "(?:res://(?:app|addons)|(?:core|drivers|main|modules|platform|scene|servers|thirdparty))/%s:[0-9]{1,6}" % file
	_place = RegEx.create_from_string("^%s$" % place)
	_head = RegEx.create_from_string("^(%s): (.*?)(?: \\(at (%s(?:, %s)?)\\))?$" % ["|".join(HEADS), place, place])
	_step = RegEx.create_from_string("^step ([a-z_]+)(?: \\(([^()]*)\\))?(?:: (.*))?$")


## `text` as a pattern that matches only itself.
static func _plain(text: String) -> String:
	for c in "\\.^$*+?()[]{}|":
		text = text.replace(c, "\\" + c)
	return text
