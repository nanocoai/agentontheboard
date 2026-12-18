class_name OfficePeek
extends RefCounted
## A first look at an office before the person says yes: its discovery document (GET /.well-known/agent-office, with
## no sign-in, no token and no cookie), for the card that asks about an invite link (ConnectScreen). It gives the
## office's name and how people sign in there (where the browser goes), or, when the app cannot open the office, why
## in plain words and what to do next. Link.open judges its own discovery with the same words.
## Everything in the document is the office's own text. Its name shows on a line of its own, cleaned (clean_name);
## the app's sentences name the office by its address (InviteLink.short), never by its name, so a name cannot pass
## for the app's words. An office that says people sign in with GitHub (auth.provider) gets "Sign in with GitHub":
## that is its stated way to sign in, as on any site's button. The note under it names the address the browser
## opens (the issuer's host); the app calls a page GitHub's only when it is at github.com.

const SPEC_MAJOR := "agent-office-feed/0."   ## the feed's major version this app speaks (spec/docs/transport.md)
## The app's download page (the web site's download area): the button of "this version is too old". An office's
## /join page has its own download link (the server's OFFICE_DOWNLOAD_URL); this one is the app's.
const DOWNLOAD_PAGE := "https://agentontheboard.dev/#apps"
const MAX_NAME := 80                          ## characters of an office's name shown; a longer one is cut
## The worlds a discovery document names (theme_in). Any other value is an office, and so is a world this build does
## not open (FeatureGate: the school, in a build without its feature).
const THEMES := ["office", "soccer", "padel", "school"]
const NOT_OFFICE := "There is no Agent Office at %s. " + OfficeUrl.INVITE_HELP
const APP_OLD := "This version of Agent Office is too old for %s. Get the new version, then open the invite link again."
const OFFICE_OLD := "%s runs an older Office Server that this app cannot open. Ask the office's admin to update it."
const SIGN_IN_UNKNOWN := "%s signs people in a way this version of Agent Office does not know. Get the new version of the app."
## A touch screen this many points across at its narrow side, or more, is a tablet's (the web's phone layout: Layout).
const PHONE_MAX := 600.0

## How the sentences name the device the app runs on (this_device). Tests stand in for the system here: a
## func() -> String.
static var device_words := Callable()


## Reads the office at `office` (a base URL, as OfficeUrl.from_input gives it) and judges the answer.
static func read(parent: Node, office: String) -> Dictionary:
	var r: Dictionary = await HttpJson.request(parent, office + "/.well-known/agent-office", HTTPClient.METHOD_GET,
		PackedStringArray(["Accept: application/json"]), "", 10.0, 256 * 1024)
	return judge(office, r)


## What an answer `r` (HttpJson.request's) to /.well-known/agent-office says about the office at `office`:
## {ok, office, name, theme, sign_in, sign_in_at, problem, message}.
##   name        the office's own name (its address when it gives none)
##   theme       the world's theme in the document (theme_in): "soccer", "padel", "school" or "office"; "" when no
##               document came
##   sign_in     "github" (the office says people sign in with GitHub), "oidc" (another sign-in) or "none"
##   sign_in_at  the host the browser goes to for the sign-in (the issuer's; "" for none, or an odd one)
##   problem  "" when the app can open the office; else offline, down, not_office, insecure, app_old or office_old
##   message  the problem in plain words, with what to do next ("" when ok)
static func judge(office: String, r: Dictionary) -> Dictionary:
	var host := InviteLink.short(office)
	var out := {"ok": false, "office": office, "name": InviteLink.display(office), "theme": "", "sign_in": "",
		"sign_in_at": "", "problem": "", "message": ""}
	var result := int(r.get("result", HTTPRequest.RESULT_SUCCESS))
	var status := int(r.get("status", 0))
	if result != HTTPRequest.RESULT_SUCCESS:
		match result:
			HTTPRequest.RESULT_TLS_HANDSHAKE_ERROR:
				return _problem(out, "insecure",
					"%s has no valid security certificate, so Agent Office does not connect to it. Tell the office's admin." % host)
			HTTPRequest.RESULT_CANT_RESOLVE:
				return _problem(out, "offline",
					"Agent Office cannot find %s. Check that %s is online and that the invite link is complete." % [host, this_device()])
			HTTPRequest.RESULT_BODY_SIZE_LIMIT_EXCEEDED, HTTPRequest.RESULT_REDIRECT_LIMIT_REACHED:
				return _problem(out, "not_office", NOT_OFFICE % host)
			_:
				return _problem(out, "offline",
					"Agent Office cannot reach %s. The office may be offline, or %s may be offline. Try again in a minute." % [host, this_device()])
	if status >= 500:
		return _problem(out, "down",
			"%s is not working right now (it answered %d). Try again in a few minutes. If it goes on, tell the office's admin." % [host, status])
	var d: Variant = r.get("data")
	if status < 200 or status >= 300 or typeof(d) != TYPE_DICTIONARY or typeof((d as Dictionary).get("spec_versions")) != TYPE_ARRAY:
		return _problem(out, "not_office", NOT_OFFICE % host)
	var doc: Dictionary = d
	var name := name_in(doc)
	if not name.is_empty():
		out["name"] = name
	out["theme"] = theme_in(doc)
	match versions_step(doc["spec_versions"]):
		"app_old":
			return _problem(out, "app_old", APP_OLD % host)
		"office_old":
			return _problem(out, "office_old", OFFICE_OLD % host)
		"unknown":
			return _problem(out, "not_office", NOT_OFFICE % host)
	out["sign_in"] = sign_in_of(doc.get("auth"))
	if out["sign_in"] == "":
		return _problem(out, "app_old", SIGN_IN_UNKNOWN % host)
	out["sign_in_at"] = sign_in_host(doc.get("auth"))
	out["ok"] = true
	return out


## The device the app runs on, as a sentence names it ("Check that this phone is online"): device_word for this one. A
## phone's or a tablet's app, a browser on one (Quality.web_computer) and a computer's phone layout for pictures (--phone)
## have a touch screen, of the root window's size in points. The app's own parts are read by their names, as OfficePeek
## also runs where they are not (the tests' --script runs: a computer).
static func this_device() -> String:
	if device_words.is_valid():
		return String(device_words.call())
	var tree := Engine.get_main_loop() as SceneTree
	if tree == null:
		return device_word(OS.has_feature("mobile"), 0.0)
	var bench := tree.root.get_node_or_null("Bench")
	var quality := tree.root.get_node_or_null("Quality")
	var args: Variant = bench.get("args") if bench != null else null
	var touch := OS.has_feature("mobile") or (args is Dictionary and (args as Dictionary).has("phone")) \
		or (OS.has_feature("web") and quality != null and not bool(quality.call("web_computer")))
	var size := tree.root.get_visible_rect().size
	return device_word(touch, minf(size.x, size.y))


## What a sentence calls a device: "this computer" without a touch screen; with one, "this phone" where its screen is
## less than PHONE_MAX points across at its narrow side (`side`), else "this device" (a tablet, or a size not known: 0).
static func device_word(touch: bool, side: float) -> String:
	if not touch:
		return "this computer"
	return "this phone" if side > 0.0 and side < PHONE_MAX else "this device"


## The office's own name in its discovery document `doc`, cleaned (clean_name), or "" when it gives none.
static func name_in(doc: Dictionary) -> String:
	var o: Variant = doc.get("office")
	return clean_name(_text((o as Dictionary).get("name")) if typeof(o) == TYPE_DICTIONARY else "")


## How people sign in, from discovery's "auth" section: "github", "oidc", "none", or "" for a way this app does not
## know.
static func sign_in_of(auth: Variant) -> String:
	if typeof(auth) != TYPE_DICTIONARY:
		return ""
	match _text((auth as Dictionary).get("type")):
		"oidc":
			return "github" if _text((auth as Dictionary).get("provider")) == "github" else "oidc"
		"none":
			return "none"
	return ""


## Where the browser goes to sign in, from discovery's "auth" section: its issuer's host (OfficeUrl.host_shown), or ""
## when there is none (no sign-in) or it is odd.
static func sign_in_host(auth: Variant) -> String:
	if typeof(auth) != TYPE_DICTIONARY or _text((auth as Dictionary).get("type")) != "oidc":
		return ""
	return OfficeUrl.host_shown(_text((auth as Dictionary).get("issuer")))


## The world's theme in discovery `doc` (office.world.theme, as the feed has it): "soccer" or "padel" for a sport world,
## "school" for a classroom in a build that opens the school (FeatureGate), "office" for an office, and also for a value
## this app does not know or none (an older server), and for a classroom in a build without the school (as the feed's
## theme is read there: WorldTheme.theme_of). Only the words of the card that asks about an invite link follow it
## (ConnectScreen): a club's or a class's words, before anyone signs in there.
static func theme_in(doc: Dictionary) -> String:
	var o: Variant = doc.get("office")
	var w: Variant = (o as Dictionary).get("world") if typeof(o) == TYPE_DICTIONARY else null
	var t := _text((w as Dictionary).get("theme")) if typeof(w) == TYPE_DICTIONARY else ""
	return t if t in THEMES and FeatureGate.opens(t) else "office"


## Whether this app speaks one of an office's feed versions (`versions`: discovery's spec_versions): "ok"; else
## "app_old" (the office speaks only newer majors: the app needs an update), "office_old" (only older majors: the
## office's server needs one) or "unknown" (nothing that reads as a feed version).
static func versions_step(versions: Array) -> String:
	var mine := int(SPEC_MAJOR.get_slice("/", 1).get_slice(".", 0))
	var majors: Array[int] = []
	var prefix := SPEC_MAJOR.get_slice("/", 0) + "/"
	for v: Variant in versions:
		var s := _text(v)
		if s.begins_with(SPEC_MAJOR):
			return "ok"
		if s.begins_with(prefix):
			var m := s.substr(prefix.length()).get_slice(".", 0)
			if not m.is_empty() and m.length() <= 6 and m.lstrip("0123456789").is_empty():   # digits only
				majors.append(int(m))
	if majors.is_empty():
		return "unknown"
	if majors.min() > mine:
		return "app_old"
	if majors.max() < mine:
		return "office_old"
	return "unknown"


## An office's name as the app shows it: no controls or line breaks (each becomes a space), no hidden characters
## (format characters such as direction marks and zero-width ones are dropped: the name is the office's own text,
## and the address next to it must read as it is), spaces collapsed, at most MAX_NAME characters.
static func clean_name(s: String) -> String:
	var out := ""
	for ch in s:
		var c := ch.unicode_at(0)
		if c < 0x20 or (c >= 0x7F and c <= 0x9F) or c == 0x2028 or c == 0x2029:
			out += " "
		elif not OfficeUrl.hidden_char(c):
			out += ch
	while out.contains("  "):
		out = out.replace("  ", " ")
	out = out.strip_edges()
	if out.length() > MAX_NAME:
		out = out.left(MAX_NAME - 1).strip_edges() + "…"
	return out


## What the card's main button says for an office (sign_in from judge): "Sign in with GitHub" when the office says
## people sign in with GitHub (its stated way to sign in, as on any site's button), "Sign in" for another sign-in,
## "Open the office" when there is none. `words` (func(text) -> String): the office's words as the card's world says
## them (ConnectScreen: a club's); none keeps them.
static func sign_in_label(sign_in: String, words := Callable()) -> String:
	match sign_in:
		"github":
			return "Sign in with GitHub"
		"oidc":
			return "Sign in"
		"none":
			return _say(words, "Open the office")
	return "Connect"


## The card's line under the button: what happens when the person goes on, with the address the browser opens (`at`,
## judge's sign_in_at), so the person can check it there. Only github.com is called GitHub. `words`: as for
## sign_in_label.
static func sign_in_note(sign_in: String, at := "", words := Callable()) -> String:
	var back := " " + _say(words, "Then come back here: the office opens by itself.")
	var where := "GitHub (github.com)" if at == "github.com" else at
	match sign_in:
		"github":
			if at == "github.com":
				return "Your browser opens GitHub (github.com) to sign in." + back
			if at.is_empty():
				return "Your browser opens to sign in with your GitHub account." + back
			return ("Your browser opens %s to sign in with your GitHub account." % at) + back
		"oidc":
			if where.is_empty():
				return "Your browser opens to sign in." + back
			return ("Your browser opens %s to sign in." % where) + back
		"none":
			return _say(words, "This office needs no sign-in.")
	return ""


## `text` in the card's world's words (`words`: func(text) -> String), or as it is when there are none. The peek
## keeps to plain text: tests run it without the app's autoloads, which WorldWords reads.
static func _say(words: Callable, text: String) -> String:
	return String(words.call(text)) if words.is_valid() else text


## A value from the office's JSON as text: "" when it is no text (a number, a list, null).
static func _text(v: Variant) -> String:
	return v if typeof(v) == TYPE_STRING else ""


static func _problem(out: Dictionary, problem: String, message: String) -> Dictionary:
	out["problem"] = problem
	out["message"] = message
	return out
