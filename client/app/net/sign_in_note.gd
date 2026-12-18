class_name SignInNote
extends RefCounted
## The app's note of a sign-in that goes on in the phone's browser. A phone may end the app while the browser is in front:
## it wants the app's memory. The sign-in then comes back to an app that has only just started and knows nothing of it, and
## a person who signed in a moment ago would stand before the first screen without a word. So the app writes down for which
## office the browser opened (its address and its name), when, and the SHA-256 of that sign-in's `state`; for a world
## that a hub runs, the hub's provider too (its issuer): when the hub says no to the account, the next sign-in there asks
## which account (next's ask_account).
##
## Nothing in it is a secret: nobody can make the state from its SHA-256, the provider's address is public, and what the
## sign-in needs to end (the PKCE verifier) is not written. So that sign-in cannot go on. It begins again (next), and the
## browser, which knows the person by now, lets it through at once.
##
## The note goes when the office is open, when the sign-in did not go through, when the person stops it or chooses another
## office (OfficeLink, ConnectScreen), and it counts for nothing after MAX_AGE_S. A computer ends no app behind its
## browser: it writes none.

const MAX_AGE_S := 3600.0
const WORDS := "The app was closed while you signed in. Press Sign in once more."

static var file := "user://signing_in.cfg"   ## tests have one of their own


## Writes the note for `office`, named `name`. `state` is the sign-in's own ("" for one with a code, which does not come
## back to the app), and `again` says that the app began it by itself (next, "go on"). `hub_issuer`: the provider of a
## world that a hub runs ("" for any other office).
static func write(office: String, name: String, state: String, again := false, hub_issuer := "") -> void:
	var cf := ConfigFile.new()
	cf.set_value("sign_in", "office", office)
	cf.set_value("sign_in", "name", name)
	cf.set_value("sign_in", "state_sha256", state.sha256_text() if not state.is_empty() else "")
	cf.set_value("sign_in", "again", again)
	if not hub_issuer.is_empty():
		cf.set_value("sign_in", "issuer", hub_issuer.trim_suffix("/"))
	cf.set_value("sign_in", "at", Time.get_unix_time_from_system())
	cf.save(file)


static func clear() -> void:
	if FileAccess.file_exists(file):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(file))


## The note: {office, name, state_sha256, again, issuer}, or {} when there is none, or only one that is too old (it
## goes) or that comes from a clock that was set back since.
static func read() -> Dictionary:
	var cf := ConfigFile.new()
	if not FileAccess.file_exists(file) or cf.load(file) != OK:
		return {}
	var age := Time.get_unix_time_from_system() - float(cf.get_value("sign_in", "at", 0.0))
	var office := String(OfficeUrl.from_input(String(cf.get_value("sign_in", "office", "")))["url"])
	if age < 0.0 or age > MAX_AGE_S or office.is_empty():
		clear()
		return {}
	var name := OfficePeek.clean_name(String(cf.get_value("sign_in", "name", "")))
	return {"office": office, "name": name if not name.is_empty() else InviteLink.display(office),
		"state_sha256": String(cf.get_value("sign_in", "state_sha256", "")), "again": bool(cf.get_value("sign_in", "again", false)),
		"issuer": String(cf.get_value("sign_in", "issuer", ""))}


## What the app does about the sign-in of `note` (read()), at its start, or when a sign-in comes back that none waits for.
## `link`: the link that came back ("" when the person opened the app by hand). `back`: the address that a sign-in comes
## back to here (PhoneKit.sign_in_return). `kept`: the phone keeps a sign-in for the note's office. `last`: the app has an
## office that it opens by itself. Answers {step, why}, and for "refused" ask_account too, with step:
##   "go on"    this very sign-in came back: it begins again, by itself. Only a link with its `state` says so, which no
##              page but the sign-in's own ever sees: a link from anywhere else starts nothing. And once only for each
##              press: where the phone ends the app every time, it would go round and round
##   "refused"  this very sign-in came back with a no: `why` says it, on the office's card. `ask_account`: the provider
##              whose next sign-in asks which account (OfficeLink.ask_account_at), when the hub of the note's world said
##              no to the account (access_denied: perhaps the wrong one, and the browser is still signed in as it), as
##              the link names it (iss); else ""
##   "open"     the sign-in was done, and the phone ended the app before the office was open: it opens, as the last office
##              does at a start
##   "ask"      the office's card says what happened (WORDS), and the person presses Sign in
##   ""         the app goes its usual way
static func next(note: Dictionary, link: String, back: String, kept: bool, last: bool) -> Dictionary:
	if note.is_empty():
		return {"step": "", "why": ""}
	var came := OidcClient.came_back(link, back)
	var ours: bool = not String(came["state"]).is_empty() and String(came["state"]).sha256_text() == note["state_sha256"]
	if ours and not String(came["error"]).is_empty():
		var hub := String(note.get("issuer", ""))
		var ask: bool = came["denied"] and not hub.is_empty() and came["iss"] == hub
		return {"step": "refused", "why": came["error"], "ask_account": came["iss"] if ask else ""}
	if kept:
		return {"step": "open", "why": ""}
	if ours:
		return {"step": "ask" if note["again"] else "go on", "why": ""}
	return {"step": "" if last else "ask", "why": ""}
