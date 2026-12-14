class_name PhoneKit
extends RefCounted
## The app's Android plugin (client/native/android: the engine singleton AgentOfficeAndroid) as the app uses it:
## Health Connect, proof photos, Custom Tabs, and the links that open the app. One kit for the app (kit()); where
## there is no plugin (computers, the web, iOS, an Android build without it) has_plugin() is false and the app does
## without. Tests and pictures put a stand-in in its place (use(): any object with the plugin's methods and its
## "answer" signal, such as PhoneStandIn).
##
## The plugin answers a slow call (Android's own screens, Health Connect) later, with its request id, as JSON text:
## each call here awaits that answer and gives a Dictionary, {ok: false, error: "timeout"} when none comes in time.
## Only the time the app is in front counts towards the limit: while Android's screen is up, Godot does not run.

## The sign-in came back from the browser (`link`: <package>:/oauth/callback?code=…&state=…). InstanceLink emits it
## when the app comes to the front with it; OidcClient waits for it.
signal sign_in_link(link: String)

const SINGLETON := "AgentOfficeAndroid"
## The plugin's version this app was built with (AgentOfficePlugin.version()).
const VERSION := 2
## The sign-in's return address on Android: <package name> + this (a private-use scheme, RFC 8252 7.1).
const SIGN_IN_RETURN := ":/oauth/callback"
## How long a call may take while the app is in front (seconds). Android's screens get long: a person reads them.
const SCREEN_S := 600.0
const READ_S := 90.0

static var _kit: PhoneKit

var native: Object = null
var _answers := {}   ## request id -> Dictionary
var _seq := 0


## The kit: the plugin when the app has it.
static func kit() -> PhoneKit:
	if _kit == null:
		_kit = PhoneKit.new()
		if Engine.has_singleton(SINGLETON):
			_kit._attach(Engine.get_singleton(SINGLETON))
	return _kit


## Puts `stand_in` (or the real plugin again: null) in the kit's place. Tests and pictures.
static func use(stand_in: Object) -> PhoneKit:
	_kit = PhoneKit.new()
	if stand_in != null:
		_kit._attach(stand_in)
	elif Engine.has_singleton(SINGLETON):
		_kit._attach(Engine.get_singleton(SINGLETON))
	return _kit


func _attach(o: Object) -> void:
	if o.has_method("version") and int(o.call("version")) != VERSION:
		push_warning("phone: the Android plugin is version %s, the app wants %d" % [o.call("version"), VERSION])
	native = o
	if o.has_signal("answer"):
		o.connect("answer", _on_answer)


func has_plugin() -> bool:
	return native != null


## The app's package name on Android ("" without the plugin).
func package_name() -> String:
	return String(native.call("packageName")) if native != null else ""


## The sign-in's return address on this phone, "" where the app cannot take one (OidcClient).
func sign_in_return() -> String:
	var p := package_name()
	return p + SIGN_IN_RETURN if not p.is_empty() else ""


## True for a link that is the sign-in coming back (rather than an invite).
func is_sign_in_link(link: String) -> bool:
	var r := sign_in_return()
	return not r.is_empty() and (link == r or link.begins_with(r + "?"))


## The link that last opened the app, once ("" when none, or it was taken). main.gd and InstanceLink ask at the
## start and when the app comes back to the front.
func take_link() -> String:
	return String(native.call("takeLink")) if native != null else ""


## Opens a web page over the app in a Custom Tab (the sign-in), or false when the kit cannot.
func open_tab(url: String) -> bool:
	if native == null or not WebLink.ok(url):
		return false
	return bool(native.call("openTab", url))


## Puts the app in the background, as it is: the phone's home screen, or the app that was open before, comes to the
## front (main.gd, on Back with nothing open). False without the plugin.
func put_away() -> bool:
	return bool(native.call("toBackground")) if native != null else false


# --- Health Connect -------------------------------------------------------------------------------------------
# A call that fails answers {ok: false, error: <code>}: not_allowed, unavailable (no Health Connect, or it needs an
# update), no_screen (its screen did not open), failed (it did not answer; the plugin logs why), and here timeout or
# no_plugin. HealthSync.failed_words() has the words for people.

## {ok, status: available | update | unavailable, granted: [...], wanted: [...], intensity}; status "none" without
## the plugin.
func health_status() -> Dictionary:
	if native == null:
		return {"ok": true, "status": "none", "granted": [], "wanted": [], "intensity": false}
	return await _ask("healthStatus", [], READ_S)


## Health Connect's permission screen; answers as health_status() once it closes (at once, without a screen, when
## everything is allowed already).
func health_ask() -> Dictionary:
	return await _ask("healthAsk", [], SCREEN_S)


## The daily summaries of the last `days` days, in the world's time zone `zone` (IANA; "" for the phone's): {ok,
## zone, days: [{date, active_minutes, sessions: [{kind, minutes, distance_m?, avg_hr?}]}], granted, intensity};
## error "not_allowed" without the exercise permission.
func health_read(days := 7, zone := "") -> Dictionary:
	return await _ask("healthRead", [days, zone], READ_S)


## Takes the app's Health Connect permissions back: Android does it when the app closes.
func health_stop() -> Dictionary:
	return await _ask("healthStop", [], READ_S)


## The app's page in Health Connect (or Health Connect's store page when it must be installed or updated).
func health_settings() -> bool:
	return bool(native.call("healthSettings")) if native != null else false


# --- proof photos ---------------------------------------------------------------------------------------------

## A photo from Android's photo picker ("gallery") or the camera app ("camera"): {ok, path, width, height, bytes,
## source}, or {ok: false, error: "cancelled" | why}.
func photo(source: String) -> Dictionary:
	return await _ask("photo", [source], SCREEN_S)


## Removes the photos the plugin prepared in the app's cache (a proof was sent, or the panel closed).
func photos_clear() -> void:
	if native != null:
		native.call("photosClear")


# --- the plugin's answers -------------------------------------------------------------------------------------

func _ask(method: String, args: Array, limit_s: float) -> Dictionary:
	if native == null:
		return {"ok": false, "error": "no_plugin"}
	_seq += 1
	var id := "%d-%d" % [Time.get_ticks_msec(), _seq]
	native.callv(method, [id] + args)
	return await _wait(id, limit_s)


func _wait(id: String, limit_s: float) -> Dictionary:
	var tree := Engine.get_main_loop() as SceneTree
	var waited := 0.0
	var last := Time.get_ticks_msec()
	while not _answers.has(id):
		if waited > limit_s:
			return {"ok": false, "error": "timeout"}
		await tree.process_frame
		var now := Time.get_ticks_msec()
		# a frame after a long gap is the app coming back from Android's screen: that time does not count
		waited += minf(float(now - last) / 1000.0, 0.25)
		last = now
	var a: Dictionary = _answers[id]
	_answers.erase(id)
	return a


func _on_answer(id: String, json: String) -> void:
	var j := JSON.new()   # quietly: a broken answer is the call's error, not one in the log
	var d: Variant = j.data if j.parse(json) == OK else null
	_answers[id] = d if typeof(d) == TYPE_DICTIONARY else {"ok": false, "error": "The phone sent an answer the app cannot read."}
