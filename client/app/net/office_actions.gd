class_name OfficeActions
extends RefCounted
## The one way the HUD and the panels do things in the office. A live office gets the action (Link.act, then the
## live socket brings the change back into Feed); an office read from a file (the demo office) plays it locally
## (DemoOffice), so the demo can be tried without a server.
## Answers {ok, error, message, duplicate} (see Link.act).

static var local := false   ## the office comes from a file (main sets it): actions play locally


## Whether the viewer may do this here: the server lists what the viewer can do (viewer.can), and the office may
## have turned the feature off.
static func can(type: String) -> bool:
	var c: Variant = viewer().get("can", [])
	return typeof(c) == TYPE_ARRAY and (c as Array).has(type)


## `id`: send it again as the same action (Link.act: its answer's id); "" for a new one.
static func send(type: String, fields: Dictionary = {}, id := "") -> Dictionary:
	if not can(type):
		return {"ok": false, "error": "forbidden", "duplicate": false,
			"message": "You cannot do that here." if not viewer().is_empty() else WorldWords.of("Sign in as a member of this office to do that.")}
	if local:
		return DemoOffice.apply(type, fields)
	return await Link.act(type, fields, id)


## The person the viewer is (the server says who), "" for a guest.
static func me() -> String:
	return String(viewer().get("person", ""))


## Whether the viewer is an admin here (the server's word: viewer.roles); the server checks each action itself.
static func is_admin() -> bool:
	var roles: Variant = viewer().get("roles")
	return typeof(roles) == TYPE_ARRAY and (roles as Array).has("admin")


## The feed's viewer ({} for an anonymous feed: the section is null or absent).
static func viewer() -> Dictionary:
	var v: Variant = Feed.snapshot.get("viewer")
	return v if typeof(v) == TYPE_DICTIONARY else {}
