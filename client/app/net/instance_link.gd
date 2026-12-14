extends Node
## One app on a computer takes the links (autoload "Instance", first of the autoloads). A link clicked while the app
## runs starts a second copy of it: macOS does that itself (Godot's create_instance), Windows starts the app for
## every link. The second copy hands the link to the running one and quits; the running one comes to the front and
## asks "Connect to …?". On phones the system keeps one copy of the app; on Android the app's plugin hands over the
## link the app was opened with (PhoneKit.take_link: at the start, and each time the app comes back to the front).
##
## The running copy listens on 127.0.0.1 (a port the system picks) and writes the port with a random token to
## user://instance.json, which only this person can read. The second copy sends one line, {"token", "link"}, and
## quits when the answer is "ok". When nothing answers (no copy runs, or the file is old: its port takes no
## connection), it goes on as the app and takes the links from then on. A link that comes this way is still only a
## question for the person.
## The second copy asks from its first frames, not while it starts: on macOS the running copy waits until the new
## one has finished launching before it can answer. main.gd waits for `decided` meanwhile, so a copy that hands
## its link over opens nothing (no office, no sign-in).
## A copy started without a link (a second window opened by hand) asks the copy the file names first, and leaves
## the links to it while it answers. It asks again every standby_s, and takes the links when that copy has gone:
## it quit (its file went), or it crashed or was force quit (the file stays, and nothing takes the connection). A
## copy that is only busy (it takes the connection, and its answer comes late) keeps them. A copy that gave up
## waiting gets no link later: the running copy drops a line whose sender has gone. A link too long for an invite
## link is sent cut (InviteLink.cut), and the running copy says it is too long.
## Test and benchmark runs (a user argument other than a link or TV mode, or headless) leave this off.

signal link_received(link: String)   ## a link from a second copy of the app (InviteLink.parse reads it)
signal decided                       ## a second copy knows: it handed its link over (and quits), or it runs
signal sign_in_back                  ## Android: a sign-in came back from the browser, and none waits for it (take_sign_in)

const FILE := "user://instance.json"
const WAIT_MS := 3000                ## how long a second copy waits for the running one's answer
const POLL_S := 0.2
const MAX_LINE := 16384             ## the longest line a copy reads: a cut link (InviteLink.cut) with every byte
                                    ## escaped (JSON at most doubles one), and the token
const MAX_PEERS := 4
const PERSON_ARGS := ["--tv"]        ## options of a person's app: TV mode's restart (AppQuit) passes it on

var start_link := ""                 ## the link this copy was started with ("" when none)
var deciding := false                ## a second copy waits for the running one's answer
var handed_off := false              ## this copy gave its link to the running one and quits
var autostart := true                ## the autoload starts at once; tests make their own
var quit_on_handoff := true          ## tests keep running
var file := FILE
var standby_s := 2.0                 ## how often a copy that leaves the links to another asks whether that one runs
var wait_ms := WAIT_MS               ## how long this copy waits for the running one's answer (tests shorten it)

var _server: TCPServer
var _handoff: Handoff
var _probe: Handoff                  ## claim(): does the copy that the file names still run?
var _standby := false                ## another copy takes the links; this one takes them when that one quits
var _standby_left := 0.0
var _register: Thread                ## Windows: the scheme's registration (LinkScheme), waited for at the end
var _sign_in := ""                   ## Android: the link of a sign-in that came back, until main.gd takes it
var _token := ""
var _peers: Array = []               ## [StreamPeerTCP, PackedByteArray (what arrived), started ms]
var _poll_left := 0.0


func _ready() -> void:
	set_process(false)
	if not autostart:
		return
	start_link = InviteLink.from_args(OS.get_cmdline_args(), OS.get_cmdline_user_args())
	if start_link.is_empty() and PhoneKit.kit().has_plugin():
		start_link = _phone_link()   # Android: the link the app was opened with (the app's plugin)
	if active() and not start_link.is_empty():
		var info := read_info(file)
		if not info.is_empty():
			hand_off(info, start_link)
			return
	_run_as_app()


## Android: a link opens the app that runs (the app's plugin keeps it), and the app comes back to the front. An
## invite link goes to main.gd as from a second copy; the sign-in coming back goes to the sign-in that waits for it.
func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_RESUMED and autostart and PhoneKit.kit().has_plugin():
		var link := _phone_link()
		if not link.is_empty():
			link_received.emit(link)


## The link the phone opened the app with, once: "" for none, and for the sign-in coming back (PhoneKit hands that
## to the sign-in, never to the invite code). Where no sign-in waits, the phone had ended the app behind the browser:
## main.gd takes the link, at the start or when sign_in_back says so.
func _phone_link() -> String:
	var kit := PhoneKit.kit()
	var link := kit.take_link()
	if link.is_empty():
		return ""
	if kit.is_sign_in_link(link):
		if not kit.sign_in_link.get_connections().is_empty():
			kit.sign_in_link.emit(link)
		else:
			_sign_in = link
			sign_in_back.emit()
		return ""
	return InviteLink.cut(link)


## The link of a sign-in that came back while none waited for it, once ("" when there is none). What it is worth says
## SignInNote.
func take_sign_in() -> String:
	var link := _sign_in
	_sign_in = ""
	return link


## True where this runs: a computer with a window, started by a person (for_person).
func active() -> bool:
	if OS.has_feature("mobile") or OS.has_feature("web") or DisplayServer.get_name() == "headless":
		return false
	return for_person(OS.get_cmdline_user_args())


## True for the user arguments of a person's app: none but a link and TV mode (after TV mode's restart). Test and
## benchmark runs have other options, and leave the links to the person's app.
static func for_person(user_args: PackedStringArray) -> bool:
	for a in user_args:
		if not InviteLink.is_link_arg(a) and a not in PERSON_ARGS:
			return false
	return true


## Hands `link` to the copy that `info` names, over the next frames; then `decided`: handed_off (and the app
## quits), or this copy runs as the app.
func hand_off(info: Dictionary, link: String) -> void:
	deciding = true
	_handoff = Handoff.new(info, link, wait_ms)
	set_process(true)


## Takes the links unless another copy of the app takes them: asks the copy that `file` names (over the next
## frames) and listens only when it does not answer; while it answers this copy stands by (standing_by), and asks
## again every standby_s (see the top).
func claim() -> void:
	var info := read_info(file)
	if info.is_empty():
		listen()
		return
	_probe = Handoff.new(info, "", wait_ms)   # a line with no link: a copy that runs answers "ok" and does nothing
	set_process(true)


func probing() -> bool:
	return _probe != null


func standing_by() -> bool:
	return _standby


## Takes the links from now on: listens, and writes where to `file`. False when it cannot listen.
func listen() -> bool:
	_standby = false
	stop()
	_server = TCPServer.new()
	if _server.listen(0, "127.0.0.1") != OK:
		_server = null
		return false
	_token = Crypto.new().generate_random_bytes(16).hex_encode()
	var f := FileAccess.open(file, FileAccess.WRITE)
	if f == null:
		stop()
		return false
	f.store_string(JSON.stringify({"port": _server.get_local_port(), "pid": OS.get_process_id(), "token": _token}))
	f.close()
	if OS.get_name() in ["macOS", "Linux", "FreeBSD"]:
		FileAccess.set_unix_permissions(file, FileAccess.UNIX_READ_OWNER | FileAccess.UNIX_WRITE_OWNER)
	set_process(true)
	return true


## Stops taking links; removes the file when it is still this copy's.
func stop() -> void:
	set_process(_handoff != null or _probe != null or _standby)
	for p: Array in _peers:
		(p[0] as StreamPeerTCP).disconnect_from_host()
	_peers.clear()
	if _server == null:
		return
	var info := read_info(file)
	if int(info.get("pid", -1)) == OS.get_process_id() and String(info.get("token", "")) == _token:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(file))
	_server.stop()
	_server = null


func listening() -> bool:
	return _server != null and _server.is_listening()


## The running copy's {port, pid, token} from `path`, or {} (no file, or not one this app wrote).
static func read_info(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		return {}
	var d: Variant = _json(FileAccess.get_file_as_string(path))
	if not d is Dictionary:
		return {}
	var info := d as Dictionary
	var port: Variant = info.get("port")
	var pid: Variant = info.get("pid", 0)
	if not (port is float or port is int) or not (pid is float or pid is int) or not info.get("token") is String:
		return {}
	return info


## Gives `link` to the copy that `info` names and waits for its "ok", at most `wait_ms` (it blocks). False when no
## copy answered: an old file's port takes no connection (OS.is_process_running only knows a process's own
## children, so the file's pid cannot tell).
static func send(info: Dictionary, link: String, wait_ms: int) -> bool:
	var h := Handoff.new(info, link, wait_ms)
	while h.step().is_empty():
		OS.delay_msec(5)
	return h.result == "ok"


func _run_as_app() -> void:
	if not autostart:
		return
	if LinkScheme.registers():
		_register = Thread.new()
		_register.start(LinkScheme.register_windows)
	if active():
		claim()


func _process(delta: float) -> void:
	if _handoff != null:
		var r := _handoff.step()
		if r.is_empty():
			return
		_handoff = null
		deciding = false
		set_process(_server != null)
		if r == "ok":
			handed_off = true
			print("[instance] gave the link to the app that runs")
			decided.emit()
			if quit_on_handoff:
				AppQuit.quit(get_tree())
			return
		print("[instance] no app answered: this copy runs")
		_run_as_app()
		decided.emit()
		return
	if _probe != null:
		var answer := _probe.step()
		if answer.is_empty():
			return
		_probe = null
		# it answers, or (asked again while this copy stands by) it took the line and is busy: it runs, and keeps the
		# links. Anything else (nothing takes the connection, or a wrong answer): this copy takes them.
		if answer == "ok" or (answer == "late" and _standby):
			if not _standby:
				print("[instance] another copy of the app takes the links")
			_standby = true
			_standby_left = standby_s
		else:
			listen()
		return
	if _standby:
		_standby_left -= delta
		if _standby_left > 0.0:
			return
		_standby_left = standby_s
		claim()   # that copy may have quit (no file: this one listens now), crashed or been force quit (the file stays)
		return
	_poll_left -= delta
	if _poll_left > 0.0 and _peers.is_empty():
		return
	_poll_left = POLL_S
	poll()


## Takes new connections and reads what they sent (the autoload does it every POLL_S; tests call it).
func poll() -> void:
	if _server == null:
		return
	while _server.is_connection_available() and _peers.size() < MAX_PEERS:
		_peers.append([_server.take_connection(), PackedByteArray(), Time.get_ticks_msec()])
	for c: Array in _peers.duplicate():
		var peer: StreamPeerTCP = c[0]
		peer.poll()
		if peer.get_status() == StreamPeerTCP.STATUS_CONNECTED and peer.get_available_bytes() > 0:
			c[1] = (c[1] as PackedByteArray) + (peer.get_partial_data(peer.get_available_bytes())[1] as PackedByteArray)
		var got := c[1] as PackedByteArray
		if got.size() > MAX_LINE:   # whatever it holds, no line of ours is this long
			_peers.erase(c)
			peer.put_data("no\n".to_ascii_buffer())
			peer.disconnect_from_host()
			continue
		var nl := got.find(0x0A)
		if nl < 0:
			var stale := Time.get_ticks_msec() - int(c[2]) > WAIT_MS
			if peer.get_status() != StreamPeerTCP.STATUS_CONNECTED or stale:
				peer.disconnect_from_host()
				_peers.erase(c)
			continue
		_peers.erase(c)
		var msg: Variant = _json(got.slice(0, nl).get_string_from_utf8())
		var token: Variant = (msg as Dictionary).get("token") if msg is Dictionary else null
		if not token is String or token != _token:
			peer.put_data("no\n".to_ascii_buffer())
			peer.disconnect_from_host()
			continue
		# the second copy waits WAIT_MS for the answer, then runs as the app itself: when this copy was busy for
		# longer (its line waited in the system meanwhile), it has gone, and its link is not asked about twice
		peer.poll()
		if peer.get_status() != StreamPeerTCP.STATUS_CONNECTED:
			peer.disconnect_from_host()
			print("[instance] a line from a copy that has gone: dropped")
			continue
		peer.put_data("ok\n".to_ascii_buffer())
		peer.disconnect_from_host()
		var link: Variant = (msg as Dictionary).get("link", "")
		if link is String and InviteLink.is_link_arg(link):
			print("[instance] a link from another copy of the app")
			link_received.emit(link)


func _exit_tree() -> void:
	stop()
	if _register != null and _register.is_started():
		_register.wait_to_finish()


static func _json(text: String) -> Variant:
	var j := JSON.new()
	return j.data if j.parse(text) == OK else null


## A second copy's handing over of its link, one step at a time: connect, send the line, read the answer.
class Handoff:
	## A copy that runs takes the connection at once (the system does, even while that copy is busy). Godot on
	## Windows does not see a refused connection: it tries again until its own timeout, so the wait ends here.
	const CONNECT_MS := 1000

	var result := ""                 ## "" while it runs, then "ok", "late" (sent, and no answer in time) or "failed"
	var _peer := StreamPeerTCP.new()
	var _line := PackedByteArray()
	var _answer := PackedByteArray()
	var _sent := false
	var _until_ms := 0
	var _connect_until_ms := 0

	func _init(info: Dictionary, link: String, wait_ms: int) -> void:
		var now := Time.get_ticks_msec()
		_until_ms = now + wait_ms
		_connect_until_ms = now + mini(wait_ms, CONNECT_MS)
		var p: Variant = info.get("port", 0)
		var t: Variant = info.get("token", "")
		var port := int(p) if p is float or p is int else 0
		var token := String(t) if t is String else ""
		if port <= 0 or port > 65535 or token.is_empty() or _peer.connect_to_host("127.0.0.1", port) != OK:
			result = "failed"
			return
		_line = (JSON.stringify({"token": token, "link": InviteLink.cut(link)}) + "\n").to_utf8_buffer()

	## Moves it on; answers result ("" while it runs).
	func step() -> String:
		if not result.is_empty():
			return result
		if Time.get_ticks_msec() > _until_ms:
			return _end("late" if _sent else "failed")
		_peer.poll()
		var status := _peer.get_status()
		if status != StreamPeerTCP.STATUS_CONNECTING and status != StreamPeerTCP.STATUS_CONNECTED:
			return _end("failed")   # refused, or closed with no answer
		if status == StreamPeerTCP.STATUS_CONNECTING and Time.get_ticks_msec() > _connect_until_ms:
			return _end("failed")   # nothing takes the connection (an old file's port, on Windows)
		if status == StreamPeerTCP.STATUS_CONNECTED:
			if not _sent:
				if _peer.put_data(_line) != OK:
					return _end("failed")
				_sent = true
			var n := _peer.get_available_bytes()
			if n > 0:
				_answer += _peer.get_partial_data(n)[1] as PackedByteArray
				if _answer.has(0x0A):
					return _end("ok" if _answer.get_string_from_ascii().strip_edges() == "ok" else "failed")
		return ""

	func _end(r: String) -> String:
		result = r
		_peer.disconnect_from_host()
		return r
