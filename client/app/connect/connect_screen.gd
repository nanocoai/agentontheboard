class_name ConnectScreen
extends Control
## The first screen: "Connect to your office". Most people come with an invite link: the app shows the office's name
## and how to sign in (Sign in with GitHub, and the address the browser opens), the browser opens for the sign-in,
## and the office opens when it comes back. Others type or paste the office's address; recent offices are one click
## away, and the demo office needs no server. On phones the sign-in shows a code instead (here) that the browser's
## page checks.
## Who has just installed the app often opens it from where it was installed, and then it knows no office. So the first
## start says the way on above everything else ("Got an invite?", start_note): back to the invite's page in the browser,
## whose "Open in the app" brings the link here. A build that knows where its people find their worlds (worlds_page)
## has a button for that page. The demo office stands below, as a quiet link for people with no invite.
## An invite link (InviteLink) fills in the office and asks before anything connects (a link can come from anyone):
## a clicked link (offer_invite), one found on a computer's clipboard a moment after the app came to the front (unless a
## clicked link brought it there: CLIP_WAIT_S), or one a phone pastes with "Paste invite link", also inside a whole chat
## message. The card reads the office's public discovery document first (OfficePeek: no sign-in) for its name and its
## sign-in, or says in plain words why the app cannot open it and what to do; a link found on the clipboard is read only
## when the person chooses to use it. Once the document names a sport world, the card and the line under the app's name
## say a club's words (WorldWords.for_theme), and so does the screen while that club opens (the sign-in's box) and its
## card when it does not open; an office keeps the office's, and so does every card until it answers. A link typed or
## pasted into the address box connects with Connect, as an address; so does the address of one of the office's own
## pages (its /play, say).
## A hub's invite (InviteLink.hub_page) is no office. Wherever the link came from, the card says that it opens in the
## browser and shows its whole address, and only a press of its button opens it; the app itself asks that address
## nothing. The person joins in the browser, and "Open in the app" there brings the office's own link here.
## When an office cannot open (its sign-in ended, it is offline, the person is no member), the same card says so with
## the next step (Sign in again, Try again, Get the new version) and "Other office". The office's name is its own text:
## the card shows it as its title, and the app's sentences name the office by its address. Long text is cut to a few
## lines, so the buttons stay in sight.
## The office in a browser (the office's own /play page, play_mode): no address, list, card or demo; the screen opens
## that office by itself, under the page's loading screen, and when it cannot it says why and offers the way on: Sign in
## (the page's sign-in) or Try again.

signal opened                ## Link is connected and Feed holds the office
signal demo_chosen
signal garden_chosen
signal worlds_chosen
signal invite_answered(connect: bool)   ## the person answered the question about an invite link

const ACCENT := Color(0.33, 0.78, 0.62)
const INK := Color(0.93, 0.95, 0.98)
const MUTED := Color(0.62, 0.68, 0.78)
const BAD := Color(1.0, 0.55, 0.5)
const MAX_CLIP := 4096       ## longer clipboard text is no invite link
## How long after the app came to the front its clipboard asks (seconds). A clicked link may be what brought the app
## there, and on a Mac the link itself comes a moment later, from a second copy of the app (InstanceLink): then the link
## asks, and not what the clipboard happens to hold, such as the invite that the person has just used in the browser.
## This copy stands still while the second one starts; the engine counts that as one short frame, so the wait goes on
## after it. Longer than main.gd's KEPT_PAUSE_S, so that a link that waited asks first too.
const CLIP_WAIT_S := 1.5
## A card that the clipboard opened takes no press for its first moment (seconds): it came by itself, and a click may
## have been on its way to what stood there before.
const CLIP_HOLD_S := 0.5
const WHERE_LINES := 2       ## lines of an office's address under its name on the card; a hub's page shows all of its own
const CHECKING := "Checking the office…"
## A clipboard's invite link, before the person chooses it: the office is not asked anything yet.
const UNREAD_NOTE := "Agent Office contacts this office only if you use the link."
const UNREAD_YES := "Use this invite link"
const SAFE_OFFICE := "Only join an office you know."
const SUBTITLE := "Connect to your office"   ## under the app's name; a club's words once a card's club answers
const SAFE_PAGE := "Only open a link from someone you know."
const PLAY_SIGNIN := "/play/signin"   ## the office in a browser: its page's sign-in (server/src/play.ts)
const DEMO := "Look around the demo office"
const DEMO_FIRST := "No invite? Try the demo office"   ## the same at the first start
## The page where the people of this build find their worlds, its https:// address: an export writes the file when it is
## told one (AO_WORLDS_PAGE, pack_export.gd). Missing in any other build.
const WORLDS_PAGE := "res://worlds_page.txt"

## The clipboard: a computer offers an invite link found there (after the app came to the front, or when this screen
## opens); a phone reads it only when the person taps "Paste invite link" (iOS asks the person before an app reads
## it, and Android says so on screen). A web page offers nothing: Godot reads a browser's clipboard with
## navigator.clipboard.readText(), which makes the browser ask the person for permission, and its answer comes a
## frame later (Godot takes a paste into the address box from the browser's paste event instead). Tests set these.
## A Mac asks nothing either: macOS has an alert for an app that reads the clipboard by itself, but Apple has not turned
## it on (macOS 15.8, 26.7 and 27.0, tried with an exported app). If that changes, offer nothing on a Mac, and show the
## phones' button there.
var clipboard_offers := not OS.has_feature("mobile") and not OS.has_feature("web") \
		and DisplayServer.get_name() != "headless" and not Bench.enabled
var paste_button := OS.has_feature("mobile") or Bench.args.has("phone")
var clipboard_reader := func() -> String:
	return DisplayServer.clipboard_get() if DisplayServer.clipboard_has() else ""
## TV mode outside a browser: nobody opens a web page on a TV, so a hub's page shows its address for another device,
## with no button to open it. Tests set it.
var tv := Bench.args.has("tv") and not OS.has_feature("web")
var web := OS.has_feature("web")   ## the app in a browser. Tests set it, before the screen opens.
## The page where this build's people find their worlds, or "" (worlds_page). Tests set it, before the screen opens.
var worlds := worlds_page()

static var _clip_seen := ""  ## the clipboard text looked at last: offered once, whatever the answer
## Reads an office for the card (OfficePeek.read: one request to its discovery document). Tests set a reader that
## answers without the network: func(office: String) -> Dictionary (OfficePeek.judge's answer), awaited.
static var peek_override := Callable()
## Opens a web page (browse: the download page of "Get the new version", a hub's page, "My worlds"): WebLink.open; tests
## set one that only records it.
static var page_opener := Callable()

var _list: SwipeList         ## all of the screen, over a phone's keyboard too: the card is taller than a phone held sideways
var _card: PanelContainer
var _row: HBoxContainer      ## the address and Connect
var _address: LineEdit
var _connect_btn: Button
var _cancel_btn: Button
var _status: Label
var _code_box: VBoxContainer   ## a sign-in with a code (phones): the code, where to type it elsewhere, two buttons
var _code: Label
var _code_where: Label
var _copy_btn: Button
var _recent: VBoxContainer
var _has_recent := false
var _demo: Button
var _garden: Button
var _explore: Button
var _local_worlds: HBoxContainer
var _paste_btn: Button       ## phones: "Paste invite link"
var _report_words := {}      ## what the person wrote for a report and did not copy yet (ReportPanel.drafts)
var _invite: PanelContainer  ## the office card, in place of the address and the lists: an invite link's question, or
                             ## an office that could not open and what to do about it
var _invite_eyebrow: Label   ## "You are invited to", "Your office", ...
var _invite_title: Label     ## the office's name (its address until the office answers)
var _invite_where: Label     ## the office's address, under its name
var _invite_note: Label      ## what happens next, or what went wrong and what to do
var _invite_safety: Label    ## an invite's "Only join an office you know." (SAFE_OFFICE, SAFE_PAGE)
var _invite_yes: Button      ## Sign in with GitHub, Use this invite link, Try again, Open in your browser, ...
var _invite_no: Button       ## Cancel, No, Other office
var _invite_office := ""     ## the card's office (its address); "" on a hub's page's card
var _invite_page := ""       ## the card's page at a hub (InviteLink.hub_page); "" on an office's card
var _invite_mode := ""       ## "ask": an invite link's question (invite_target() names it); "sent": a hub's page that
                             ## the person opened in the browser; "again": an office that could not open; "" while it is
                             ## hidden
var _peek: Dictionary = {}   ## OfficePeek.judge's answer for the card's office ({} while it reads, or in "again")
var _theme := ""             ## the world of the card's office, as its discovery names it (OfficePeek.theme_in): ""
                             ## until it answers, and the last answer's while it reads again, while that office opens
                             ## and on its card when it does not open
var _theme_of := ""          ## the office whose world _theme is ("" with none)
var _peek_seq := 0           ## every new card bumps it: a late answer for an older one is dropped
var _unread := false         ## a clipboard's link that the person has not chosen yet: the office is not read
var _again_problem := ""     ## "again": Link.open's problem (sign_in, app_old, offline, ...)
var _start: PanelContainer   ## the first start: "Got an invite?" and the way on, above everything else
var _hint: Label             ## the same in a browser, where an invite link is pasted: one line under the address box
var _browser_box: VBoxContainer   ## a sign-in in the browser is waiting: what to do, and "Open the page again"
var _browser_text: Label
var _subtitle: Label
var _action: Button          ## the office in a browser: Sign in, Try again, or My worlds
var _action_signs_in := false
var _action_page := ""       ## the page My worlds opens (Link.hub), "" for the others
var _play_home := ""         ## the office in a browser: the office that serves the page ("" in the apps)
var _busy := false
var _attempt := 0            ## every connect and cancel bumps it: a late answer for an older attempt is dropped
var _dots := 0.0
var _clip_wait := 0.0        ## seconds until the clipboard asks (CLIP_WAIT_S); 0: it is not about to
var _clip_hold := 0.0        ## seconds until the clipboard's card takes a press (CLIP_HOLD_S)


func _ready() -> void:
	# anchors and offsets: anchors alone keep the size the screen has when it enters the tree (none)
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var bg := ColorRect.new()
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	bg.material = gradient_material()
	add_child(bg)
	_list = SwipeList.new()
	_list.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_list.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_list.follow_focus = true
	add_child(_list)
	var center := CenterContainer.new()
	center.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	center.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_list.add_child(center)
	var card := PanelContainer.new()
	card.custom_minimum_size = Vector2(560, 0)
	card.add_theme_stylebox_override("panel", _card_style())
	center.add_child(card)
	_card = card
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 14)
	card.add_child(box)
	box.add_child(_label("Agent Office", 40, INK))
	_subtitle = _label(SUBTITLE, 20, MUTED)
	box.add_child(_subtitle)
	box.add_child(_spacer(6))
	_invite = _invite_card()
	box.add_child(_invite)
	_browser_box = _browser_card()
	box.add_child(_browser_box)
	_start = _start_card()
	box.add_child(_start)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	box.add_child(row)
	_row = row
	_address = LineEdit.new()
	_address.placeholder_text = "Invite link" if Layout.phone else "Invite link or office address"   # a phone: what fits
	_address.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_address.custom_minimum_size = Vector2(0, 48)
	_address.add_theme_font_size_override("font_size", 20)
	_address.add_theme_stylebox_override("normal", _field_style(false))
	_address.add_theme_stylebox_override("focus", _field_style(true))
	_address.virtual_keyboard_type = LineEdit.KEYBOARD_TYPE_URL
	_address.text_submitted.connect(func(_t: String) -> void: _go())
	_address.text_changed.connect(func(_t: String) -> void: _clip_wait = 0.0)   # no card comes while they type
	row.add_child(_address)
	_connect_btn = _button("Connect", true)
	_connect_btn.pressed.connect(_go)
	row.add_child(_connect_btn)
	_paste_btn = _link_button("Paste invite link")
	_paste_btn.visible = paste_button
	_paste_btn.pressed.connect(paste_invite)
	box.add_child(_paste_btn)
	_hint = _label("Got an invite link? Paste it here, or the office's address.", 15, MUTED)
	_hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	box.add_child(_hint)
	_status = _capped(_label("", 16, MUTED), 5)
	_status.custom_minimum_size = Vector2(0, 24)
	box.add_child(_status)
	_action = _button("Sign in", true)
	_action.visible = false
	_action.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	_action.pressed.connect(_on_action)
	box.add_child(_action)
	_code_box = _code_card()
	box.add_child(_code_box)
	_cancel_btn = _button("Cancel", false)
	_cancel_btn.visible = false
	_cancel_btn.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	_cancel_btn.pressed.connect(_cancel)
	box.add_child(_cancel_btn)
	_recent = VBoxContainer.new()
	_recent.add_theme_constant_override("separation", 6)
	box.add_child(_recent)
	box.add_child(_spacer(4))
	_demo = _link_button("")   # its words: _show_lists
	_demo.add_theme_font_size_override("font_size", 15)
	_demo.add_theme_color_override("font_color", MUTED)
	_demo.pressed.connect(func() -> void:
		if not _busy:
			_show("Opening the demo office…", false)
			demo_chosen.emit())
	if not web or WebPage.play_office().is_empty():
		_local_worlds = HBoxContainer.new()
		_local_worlds.add_theme_constant_override("separation", 8)
		box.add_child(_local_worlds)
		_explore = _button("Explore worlds", true)
		_explore.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_explore.clip_text = true
		_explore.tooltip_text = "Play or create a world on this device"
		_explore.name = "ExploreWorlds"
		_explore.pressed.connect(func() -> void:
			if not _busy and invite_target().is_empty():
				worlds_chosen.emit())
		_local_worlds.add_child(_explore)
	if not web and preload("res://app/worlds/school/garden_book.gd").available():
		_garden = _button("Play Butterfly Garden", false)
		_garden.tooltip_text = "Create a garden or continue on this device"
		_garden.name = "Garden"
		_garden.pressed.connect(func() -> void:
			if not _busy and invite_target().is_empty():
				garden_chosen.emit())
		_garden.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_garden.clip_text = true
		_local_worlds.add_child(_garden)
	box.add_child(_demo)
	var report := _link_button("Report a problem")   # always here: who cannot get in needs it most
	report.name = "Report"
	report.add_theme_font_size_override("font_size", 15)
	report.add_theme_color_override("font_color", MUTED)
	report.pressed.connect(func() -> void:
		var sheet := ReportPanel.new()
		sheet.drafts = _report_words
		add_child(sheet))
	box.add_child(report)
	_fill_recent()
	Link.state_changed.connect(_on_link_state)
	Link.sign_in_code.connect(_on_sign_in_code)
	Link.sign_in_browser.connect(_on_sign_in_browser)
	Layout.changed.connect(_fit)
	Layout.changed.connect(_show_lists)
	Layout.keyboard_moved.connect(_over_keyboard)
	get_viewport().size_changed.connect(_fit)
	_fit()
	if not Layout.phone:   # on a phone the keyboard would cover the screen before the person asks for it
		_address.grab_focus()
	# after the app's start has had its say (a link to ask about, the last office to open)
	check_clipboard.call_deferred()
	# The app may have opened a picker on top of Connect. Recheck after a real return.
	visibility_changed.connect(check_clipboard, CONNECT_DEFERRED)


## The card: 560 points wide on a computer; on the phone layout as wide as the screen less a margin.
func _fit() -> void:
	var w := get_viewport_rect().size.x - Layout.insets.x - Layout.insets.z
	var narrow := Layout.phone or w < 640.0
	if _garden != null:
		_garden.text = "Garden" if w < 457 else "Play Butterfly Garden"
		for option: Button in [_explore, _garden]:
			option.add_theme_font_size_override("font_size", 14 if w < 380 else 18)
			for state: String in ["normal", "hover", "pressed", "disabled", "focus"]:
				var style := option.get_theme_stylebox(state)
				style.content_margin_left = 6
				style.content_margin_right = 6
	(_card.get_theme_stylebox("panel") as StyleBoxFlat).set_content_margin_all(22.0 if narrow else 36.0)
	_card.custom_minimum_size.x = clampf(w - 24.0, 280.0, 560.0) if narrow else 560.0


## A phone's keyboard covers the end of the screen: the list ends above it, with the address box in sight.
func _over_keyboard() -> void:
	_list.offset_bottom = -Layout.keyboard
	await get_tree().process_frame
	if is_inside_tree() and _address.has_focus():
		_list.ensure_control_visible(_row)


## The office in a browser: the screen of the office at `home` (WebPage.play_office) only, with no address, recent
## offices, invite links or demo. Its words fit every world (a club too): the screen comes before the world says what it is.
func play_mode(home: String) -> void:
	_play_home = home
	_subtitle.text = "Your world, in the browser"
	_show_lists()
	if _address.has_focus():
		_address.release_focus()


## The office in a browser: opens the page's office (signed in through the page).
func open_play() -> void:
	if _busy or _play_home.is_empty():
		return
	_action.visible = false
	_set_busy(true)
	_attempt += 1
	var mine := _attempt
	var r: Dictionary = await Link.open(_play_home, {"play": true, "interactive": false})
	if mine != _attempt:
		return   # cancelled meanwhile
	_set_busy(false)
	if r["ok"]:
		opened.emit()
		return
	play_stopped(String(r["error"]), bool(r.get("needs_sign_in", false)))


## The office in a browser could not open, or it closed: why, in plain words, and the way on: Sign in (`sign_in`: the
## page is not signed in, or its sign-in ended), My worlds (`gone`: the office was deleted; the person's others are at
## its hub) or Try again. The button takes the keyboard's focus (Enter presses it).
func play_stopped(msg: String, sign_in: bool, gone := false) -> void:
	var why := msg if not msg.is_empty() else ("Sign in to open the world." if sign_in else "The world closed the connection.")
	_show(why, not sign_in)
	_action_signs_in = sign_in
	_action_page = Link.hub() if gone else ""
	_action.text = "Sign in" if sign_in else ("My worlds" if not _action_page.is_empty() else "Try again")
	_action.disabled = false
	_action.visible = true
	_action.grab_focus.call_deferred()
	WebPage.shown("connect")   # only now does the page's loading screen go: until here the person had nothing to do
	print("[connect] %s (%s)" % [why, _action.text])   # the web build's end-to-end test reads it


func _on_action() -> void:
	if not _action_page.is_empty():
		browse(_action_page)
	elif _action_signs_in:
		_action.disabled = true   # the page goes to the sign-in
		_show("Opening the sign-in…", false)
		WebPage.go(PLAY_SIGNIN + WebPage.play_query())   # the page's options (TV mode, say) come back with it
	else:
		open_play()


## Shows the screen with an address filled in and a message (after a failed automatic reconnect, say). With both an
## office and a message (the office ended this sign-in, or it closed), the office's card says it, with its next
## step: `problem` as Link.open's (sign_in: Sign in again; "": Try again), or gone (My worlds).
func prefill(url: String, msg: String = "", bad := false, problem := "") -> void:
	_address.text = url
	if not url.is_empty() and not msg.is_empty() and OfficeUrl.from_input(url)["error"] == "":
		_show_again(String(OfficeUrl.from_input(url)["url"]), problem, msg)
		return
	_show(msg, bad)


## Connects to the office at `url` now (the last office at start, a recent one, the card's). `opts` go to Link.open.
func connect_to(url: String, interactive := true, opts := {}) -> void:
	_address.text = url
	_open(url, interactive, opts)


## The card of the office of `note` (SignInNote), whose sign-in did not end: the phone closed the app behind the browser.
## `refused` says why, when the sign-in came back with a no; else the card says what happened, and Sign in goes on.
func offer_sign_in(note: Dictionary, refused := "") -> void:
	var office := String(note["office"])
	_address.text = office
	_show_again(office, "sign_in" if refused.is_empty() else "sign_in_failed", SignInNote.WORDS if refused.is_empty() else refused)
	_invite_eyebrow.text = "Your sign-in to"
	_invite_title.text = String(note["name"])
	_invite_where.visible = _invite_title.text != _invite_where.text


## Does what Connect does with `text` in the address box (--server). `opts` go to Link.open.
func enter(text: String, opts := {}) -> void:
	_address.text = text
	_go(opts)


## Asks before connecting to an invite link's office, or before a hub's page opens in the browser. `inv` is
## InviteLink.parse's {office, page, error}; `source` says where the link came from: "link" (a click on it), "clipboard"
## (found there, on a computer), "paste" (a phone's "Paste invite link") or "typed" (a hub's page, in the address box).
## Connect connects; Cancel (or Esc) leaves the screen as it was. A bad link says why.
## A clicked or pasted link's office is read at once (the person chose the link); a clipboard's only when the person
## chooses "Use this invite link" (nothing goes to an office from text that was only found).
## While a question is open, another link changes nothing here: a page that can open the app must not swap the
## office under the person's click (main.gd keeps a link that comes meanwhile, and asks once this one is answered).
## A click on the link of a clipboard's question makes it the link's question.
func offer_invite(inv: Dictionary, source := "link") -> void:
	if source != "clipboard":
		clip_done()
	if not invite_target().is_empty():
		var same := InviteLink.target(inv) == invite_target()
		if same and _unread and source == "link":
			_invite_eyebrow.text = "You are invited to"
			_invite_no.text = "Cancel"
			print("[invite] asks: connect to %s (%s)" % [InviteLink.display(_invite_office), source])
			_read_office(_invite_office)
		elif not same:
			print("[invite] ignored (%s): a question about another link is open" % source)
		return
	if not String(inv.get("page", "")).is_empty():
		_offer_page(inv["page"], source)
		return
	var office := String(inv.get("office", ""))
	if office.is_empty():
		if not String(inv.get("error", "")).is_empty():
			_hide_invite()
			_show(inv["error"], true)
			print("[invite] refused (%s): %s" % [source, inv["error"]])
		return
	var where := InviteLink.display(office)
	match source:
		"clipboard":
			_invite_eyebrow.text = "Invite link on your clipboard"
			_invite_no.text = "No"
		"paste":
			_invite_eyebrow.text = "From the invite link on your clipboard"
			_invite_no.text = "Cancel"
		_:
			_invite_eyebrow.text = "You are invited to"
			_invite_no.text = "Cancel"
	_open_card(office, "ask")
	_invite_safety.visible = true
	if not _busy:
		_show("", false)
	print("[invite] asks: connect to %s (%s)" % [where, source])
	if source == "clipboard":
		_unread = true
		_set_note(UNREAD_NOTE, false)
		_invite_yes.text = UNREAD_YES
		return
	_read_office(office)


## The office the screen asks about (an invite link's question), or "" when it asks nothing (or about a hub's page).
func invite_office() -> String:
	return _invite_office if _invite.visible and _invite_mode == "ask" else ""


## What the screen asks about: an invite link's office (invite_office()) or page at a hub; "" when it asks nothing.
func invite_target() -> String:
	return _invite_office + _invite_page if _invite.visible and _invite_mode == "ask" else ""


## The card of a hub's page: what it is, its whole address (what opens is what the person reads) and "Open in your
## browser". Nothing is asked of that address; on a TV it is to open on another device (tv).
func _offer_page(page: String, source: String) -> void:
	var what := "Invite link" if InviteLink.is_invite(page) else "Link"
	_open_card("", "ask")
	_invite_page = page
	match source:
		"clipboard":
			_invite_eyebrow.text = what + " on your clipboard"
		"paste":
			_invite_eyebrow.text = "From the %s on your clipboard" % what.to_lower()
		_:
			_invite_eyebrow.text = "Your " + what.to_lower()
	_invite_no.text = "No" if source == "clipboard" else "Cancel"
	_invite_title.text = page_title(page, tv)
	_invite_where.text = InviteLink.display(page)
	_invite_where.max_lines_visible = -1   # all of it, not a part with "…"
	_invite_where.text_overrun_behavior = TextServer.OVERRUN_NO_TRIMMING
	_invite_where.visible = true
	_set_note(page_note(page, false, tv), false)
	_invite_yes.text = "Open in your browser"
	_invite_yes.visible = not tv
	_invite_safety.text = SAFE_PAGE
	_invite_safety.visible = true
	if not _busy:
		_show("", false)
	# the log names the hub only: whoever has an invite's whole address can join with it
	print("[invite] asks: open a page at %s in the browser (%s)" % [OfficeUrl.host_shown(page), source])


## What a hub's page is, in plain words: the title of its card, here and over an open office (InviteAsk).
static func page_title(page: String, on_tv := false) -> String:
	return "This %s opens in %s browser" % ["invite" if InviteLink.is_invite(page) else "page", "a" if on_tv else "your"]


## What to do with a hub's page: join in the browser (or sign in there, at the page of an office), then "Open in the
## app", as the hub's page calls it. `sent`: the button was pressed. `on_tv`: there is no browser here.
static func page_note(page: String, sent := false, on_tv := false) -> String:
	var invite := InviteLink.is_invite(page)
	if on_tv:
		return ("Open this address on your phone or computer, and %s there. The page then shows your world's own address:"
			+ " type that one here.") % ["join" if invite else "sign in"]
	var go := "%s there, then press Open in the app." % ("Join" if invite else "Sign in")
	return go + " If no page opened, type this address into a browser." if sent else go


## What the card shows now: {mode, eyebrow, title, where, note, yes, no, bad} (tests and pictures).
func card() -> Dictionary:
	if not _invite.visible:
		return {}
	return {"mode": _invite_mode, "eyebrow": _invite_eyebrow.text, "title": _invite_title.text,
		"where": _invite_where.text if _invite_where.visible else "", "note": _invite_note.text,
		"yes": _invite_yes.text if _invite_yes.visible else "", "no": _invite_no.text,
		"bad": _invite_note.get_theme_color("font_color") == BAD}


## The first start's words under "Got an invite?". Every invite's page has the button that they name, a hub's and an
## office's own; but it cannot open the app on iOS yet (client/README.md), and a TV has no browser.
static func start_note(on_tv := false, on_ios := false) -> String:
	if on_tv:
		return ("Open it on your phone or computer, and join there. The page then shows your world's own address:"
			+ " type that one here.")
	if on_ios:
		return "Copy its link, then tap Paste invite link."
	return "Go back to its page in your browser, and press Open in the app."


## The page that this build names for its people's worlds (WORLDS_PAGE), or "".
static func worlds_page(file := WORLDS_PAGE) -> String:
	var page := FileAccess.get_file_as_string(file).strip_edges() if FileAccess.file_exists(file) else ""
	return page if page.begins_with("https://") and not OfficeUrl.host_shown(page).is_empty() else ""


## True while it connects to an office (until it is open, fails or is cancelled).
func busy() -> bool:
	return _busy


## On a computer: offers the invite link on the clipboard, once for each text, unless it is an office this app
## knows already. Runs a moment after the app came to the front (CLIP_WAIT_S) and when the screen opens; never while it
## connects or while a card is open: the click that brings the app to the front must land on the card the person saw.
func check_clipboard() -> void:
	if _busy or _invite.visible or not is_visible_in_tree() or is_queued_for_deletion():
		return
	var text := _on_clipboard()
	if text.is_empty() or text == _clip_seen:
		return
	_clip_seen = text
	var inv := InviteLink.parse(text)
	var about := InviteLink.target(inv)
	if about.is_empty():
		return
	for o: Dictionary in Link.recent_offices():
		if String(o["url"]) == about:
			return
	offer_invite(inv, "clipboard")
	_hold(CLIP_HOLD_S)


## The person said where they go (a link they clicked, say): what the clipboard holds at that moment is not offered any
## more. Often it is the invite that led them to this link.
func clip_done() -> void:
	_clip_seen = _on_clipboard()


## The text on the clipboard where this screen looks by itself (clipboard_offers), else ""; also "" when it is too long.
func _on_clipboard() -> String:
	var text := String(clipboard_reader.call()).strip_edges() if clipboard_offers else ""
	return text if text.length() <= MAX_CLIP else ""


## The card's buttons take no press for `s` seconds (0: they do now).
func _hold(s: float) -> void:
	_clip_hold = s
	_invite_yes.disabled = s > 0.0
	_invite_no.disabled = s > 0.0


## On a phone: reads the clipboard now that the person asked, and asks about the invite link in its text (or fills in an
## office's address).
func paste_invite() -> void:
	if _busy:
		return
	var text := String(clipboard_reader.call()).strip_edges()
	if text.length() > MAX_CLIP:
		text = ""
	var inv := InviteLink.inside(text)
	if not InviteLink.target(inv).is_empty() or not String(inv["error"]).is_empty():
		offer_invite(inv, "paste")
		return
	inv = InviteLink.typed(text)
	if not String(inv["page"]).is_empty():
		offer_invite(inv, "paste")
		return
	var office := String(inv["office"])
	if not office.is_empty() and (text.contains(".") or text.contains(":")):
		_fill(text, office)
		_show("Tap Connect to open %s." % InviteLink.short(office), false)
		return
	_show("No invite link on your clipboard. Copy the link from your invite, then tap Paste invite link.", true)


## Connect, with what the person typed or pasted in the address box (InviteLink.typed): its office opens; a hub's page
## shows its card.
func _go(opts := {}) -> void:
	if _busy:
		return
	var inv := InviteLink.typed(_address.text)
	if not String(inv["error"]).is_empty():
		_show(inv["error"], true)
		return
	if not String(inv["page"]).is_empty():
		offer_invite(inv, "typed")
		return
	_fill(_address.text, inv["office"])
	_open(inv["office"], true, opts)


## The address box for `text` that a person gave: as they wrote it when it is the office's address, else (an invite
## link, one of the office's pages) the address of its office, which is where the app goes.
func _fill(text: String, office: String) -> void:
	_address.text = text if String(OfficeUrl.from_input(text)["url"]) == office else office


## Opens the office at `url`. This is an office's own address, and no link to read again: it may look like one.
func _open(url: String, interactive := true, opts := {}) -> void:
	if _busy:
		return
	var u := OfficeUrl.from_input(url)
	if not String(u["error"]).is_empty():
		_show(u["error"], true)
		return
	_hide_invite(u["url"] == _theme_of)   # the card's office opens: the screen keeps its world's words
	_set_busy(true)
	_attempt += 1
	var mine := _attempt
	var o: Dictionary = opts.duplicate()
	o["interactive"] = interactive
	var r: Dictionary = await Link.open(u["url"], o)
	if mine != _attempt:
		return   # cancelled, or another office asked for since
	_set_busy(false)
	if r["ok"]:
		opened.emit()
		return
	if String(r["error"]).is_empty():
		return
	var problem := String(r.get("problem", ""))
	if problem.is_empty() and r.get("needs_sign_in", false):
		problem = "sign_in"
	if not problem.is_empty():
		if not _invite.visible:   # a link that came meanwhile keeps its question
			_show_again(u["url"], problem, r["error"])
		else:
			_show(r["error"], true)
		return
	_show(r["error"], true)


func _cancel() -> void:
	_stop()
	_world_words("")   # nothing opens now: the office's words, as on any start
	if not _play_home.is_empty():
		play_stopped("Cancelled.", false)   # and Try again
		return
	_show("Cancelled.", false)


func _stop() -> void:
	_attempt += 1
	Link.close()
	_set_busy(false)


## The card's main button: in a question, Connect (Sign in, Open the office, ...) once the office answered or while
## it reads; Use this invite link (a clipboard's link) reads the office first; Try again reads the office again when
## it answered with a problem; Get the new version opens the download page (the question stays). After a failure
## ("again"), it opens the office again (Link reads it anew). On a hub's page, it opens the page.
func _take_invite() -> void:
	if not _invite_page.is_empty():
		_open_page()
		return
	var office := _invite_office
	if office.is_empty():
		return
	if _unread:   # a clipboard's link, chosen now: the office is read (its name and sign-in), and nothing connects yet
		_read_office(office)
		return
	var problem := _again_problem if _invite_mode == "again" else String(_peek.get("problem", ""))
	if problem in ["app_old", "gone"]:
		browse(OfficePeek.DOWNLOAD_PAGE if problem == "app_old" else Link.hub())
		return
	if _invite_mode == "ask" and not problem.is_empty():
		_read_office(office)
		return
	var asked := _invite_mode == "ask"
	_hide_invite(office == _theme_of)
	if _busy:
		_stop()   # the office being opened gives way to the invite's
	connect_to(office, true)
	if asked:
		invite_answered.emit(true)


## Opens the hub's page that the card shows, in the browser: the person pressed its button. The card stays, with the
## address (perhaps no page opened), but its question is answered: a link that waited asks now, and the link that the
## page's "Open in the app" sends gets its own card, in place of this one.
func _open_page() -> void:
	browse(_invite_page)
	_set_note(page_note(_invite_page, true), false)
	_invite_yes.text = "Open it again"
	_invite_no.text = "Other office"
	print("[invite] the browser opens a page at %s" % OfficeUrl.host_shown(_invite_page))
	if _invite_mode == "ask":
		_invite_mode = "sent"
		invite_answered.emit(true)


## Opens `url` in the browser (WebLink.open). Only a press of a button that names the page or shows its address does this.
static func browse(url: String) -> void:
	if page_opener.is_valid():
		page_opener.call(url)
	else:
		WebLink.open(url)


## The card goes: its second button, Esc, or an office's link that came for the hub's page it asks about (main.gd).
func decline_invite() -> void:
	var asked := _invite_mode == "ask"
	_hide_invite()
	if not _busy:
		_show("", false)
	if asked:
		invite_answered.emit(false)
		return
	SignInNote.clear()   # Other office: the sign-in that this card may be about is not wanted any more
	if not _busy and not Layout.phone:
		_address.grab_focus.call_deferred()


## Hides the card. `keep_world`: its office opens now (Sign in, Try again), and the screen keeps that world's words.
func _hide_invite(keep_world := false) -> void:
	_invite.visible = false
	_invite_office = ""
	_invite_page = ""
	_invite_mode = ""
	_again_problem = ""
	_peek = {}
	_peek_seq += 1
	_unread = false
	if not keep_world:
		_world_words("")
	_show_lists()


## Shows the card for `office` in `mode` (ask, again) in place of the address and the lists; the office's name comes
## later (_read_office) or from Link. (A hub's page fills in its own words: _offer_page.)
func _open_card(office: String, mode: String) -> void:
	_hold(0.0)
	_invite_office = office
	_invite_page = ""
	_invite_mode = mode
	_again_problem = ""
	_peek = {}
	_peek_seq += 1
	_unread = false
	_invite_title.text = InviteLink.display(office)
	_invite_where.visible = false
	_capped(_invite_where, WHERE_LINES)
	_invite_safety.visible = false
	if mode != "again" or office != _theme_of:   # an office that did not open keeps its world's words on its card
		_world_words("")
	_set_note(CHECKING, false)
	_invite_yes.text = "Connect"
	_invite_yes.visible = true
	_invite.visible = true
	_show_lists()
	if _address.has_focus():
		_address.release_focus()


## Reads the card's office (OfficePeek) and shows its name and sign-in, or why it cannot open. Only the newest read
## for the card that is still open counts.
func _read_office(office: String) -> void:
	_peek_seq += 1
	var mine := _peek_seq
	_peek = {}
	_unread = false
	_set_note(CHECKING, false)
	_invite_yes.text = "Connect"
	var look: Dictionary
	if peek_override.is_valid():
		look = await peek_override.call(office)
	else:
		look = await OfficePeek.read(self, office)
	if mine != _peek_seq or not _invite.visible or _invite_office != office or look.is_empty():
		return
	_peek = look
	if not String(look.get("theme", "")).is_empty():   # "": no document came, and the words stay as they are
		_world_words(String(look["theme"]), office)
	_invite_title.text = String(look["name"])
	_invite_where.text = InviteLink.display(office)
	_invite_where.visible = String(look["name"]) != InviteLink.display(office)
	if look["ok"]:
		_invite_yes.text = OfficePeek.sign_in_label(String(look["sign_in"]), in_world)
		_set_note(OfficePeek.sign_in_note(String(look["sign_in"]), String(look["sign_in_at"]), in_world), false)
		print("[invite] office: %s, sign-in: %s at %s" % [look["name"], look["sign_in"], look["sign_in_at"]])
	else:
		_invite_yes.text = "Get the new version" if look["problem"] == "app_old" else "Try again"
		_set_note(String(look["message"]), true)
		print("[invite] office: %s (%s)" % [look["problem"], look["message"]])


## The card's world is `theme` (OfficePeek.theme_in's, or "" for none known), the world of `office`: the line under
## the app's name and an office card's warning say its words (in_world), and so does the screen while that office
## opens and on its card when it does not open. The office in a browser (play_mode) keeps its own line.
func _world_words(theme: String, office := "") -> void:
	_theme = theme
	_theme_of = office if not theme.is_empty() else ""
	if _play_home.is_empty():
		_subtitle.text = in_world(SUBTITLE)
	if _invite_page.is_empty():
		_invite_safety.text = in_world(SAFE_OFFICE)


## An office's text in the words of the card's world: a club's once its discovery says it is one, else the office's
## exactly (WorldWords.for_theme). The office's name is never in these texts: it stands on a line of its own.
func in_world(text: String) -> String:
	return WorldWords.for_theme(text, _theme)


## After an office could not open (Link.open's answer): its card says what happened and offers the next step, with
## "Other office" to go back to the address and the list. `problem`: sign_in (the sign-in ended or is needed: Sign
## in), sign_in_failed (a sign-in did not go through: Sign in, and the reason in red), app_old (Get the new version),
## gone (Link.gone: My worlds, at its hub), anything else (Try again).
func _show_again(office: String, problem: String, msg: String) -> void:
	_open_card(office, "again")
	_again_problem = problem
	var name := Link.office_name() if Link.base == office else InviteLink.display(office)
	var sign_in := problem == "sign_in" or problem == "sign_in_failed"
	var eyebrow := "Your office" if sign_in else "Cannot open the office"
	_invite_eyebrow.text = "Cannot open the world" if problem == "gone" else in_world(eyebrow)
	_invite_title.text = name
	_invite_where.text = InviteLink.display(office)
	_invite_where.visible = name != InviteLink.display(office)
	_invite_no.text = in_world("Other office")
	match problem:
		"sign_in", "sign_in_failed":
			_invite_yes.text = OfficePeek.sign_in_label(Link.sign_in_kind() if Link.base == office else "", in_world)
			if _invite_yes.text == "Connect":
				_invite_yes.text = "Sign in"
		"app_old":
			_invite_yes.text = "Get the new version"
		"gone":
			_invite_yes.text = "My worlds"
		_:
			_invite_yes.text = "Try again"
	_set_note(msg, problem != "sign_in")
	_show("", false)
	print("[connect] cannot open %s (%s): %s" % [InviteLink.display(office), problem, msg])


func _set_note(text: String, bad: bool) -> void:
	_invite_note.text = text
	_invite_note.add_theme_color_override("font_color", BAD if bad else MUTED)


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_IN and not _invite.visible:
		_clip_wait = CLIP_WAIT_S
	elif what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		_clip_wait = 0.0


func _on_link_state(state: String, msg: String) -> void:
	if state != "signing_in":
		_set_code_box(false)
		_set_browser_box(false)
	if not _busy:
		return
	_cancel_btn.visible = state in ["connecting", "signing_in", "loading"]
	if not msg.is_empty():
		_show(msg, state == "error")


## The browser opened the office's sign-in page (a computer): what to do there, and the way back.
func _on_sign_in_browser() -> void:
	if not _busy:
		return
	_browser_text.text = browser_text(Link.sign_in_page_host(), in_world)
	_set_browser_box(true)


## Shows or hides the box of a sign-in in the browser. While it shows, the address, the lists and the demo office
## step aside: the box, the state line and Cancel are all there is to do.
func _set_browser_box(on: bool) -> void:
	if _browser_box.visible == on:
		return
	_browser_box.visible = on
	_show_lists()


## The same for the box of a sign-in with a code: with the address and the lists a phone has no room for it.
func _set_code_box(on: bool) -> void:
	if _code_box.visible == on:
		return
	_code_box.visible = on
	_show_lists()


## The address, the recent offices and the demo office: shown unless the card or a sign-in (in the browser, or with a
## code) stands in their place, and never for the office in a browser (play_mode). With no recent office it is a first
## start: it says what to do with an invite, until the person is on the way into an office.
func _show_lists() -> void:
	var on := _play_home.is_empty() and not _invite.visible and not _browser_box.visible and not _code_box.visible
	var first := on and not _has_recent and not _busy
	_start.visible = first and not web
	_hint.visible = first and web
	_row.visible = on
	_paste_btn.visible = on and paste_button
	_recent.visible = on and _has_recent
	_demo.visible = on
	if _explore != null:
		_local_worlds.visible = on and not _busy
		_explore.visible = _local_worlds.visible
	if _garden != null:
		_garden.visible = _local_worlds.visible
	_demo.text = DEMO if _has_recent else DEMO_FIRST
	_subtitle.visible = not (_start.visible and Layout.phone)   # a phone has room for one of them


## The waiting box's words for a sign-in in the browser, with the host of the page it opened (`at`: "GitHub" only
## for github.com), so the person can check it in the browser's address bar. `words`: the way back in the words of the
## world that opens (in_world), or with none the office's.
static func browser_text(at: String, words := Callable()) -> String:
	var page := "the sign-in page"
	if at == "github.com":
		page = "GitHub's sign-in page (github.com)"
	elif not at.is_empty():
		page = "the sign-in page at %s" % at
	var back := "When the page says you are signed in, come back here: the office opens by itself."
	if words.is_valid():
		back = String(words.call(back))
	return "Agent Office opened %s in your browser. %s" % [page, back]


func _on_sign_in_code(code: String, page: String) -> void:
	if not _busy:
		return
	_set_browser_box(false)
	_code.text = code
	_copy_btn.text = "Copy the code"
	_code_where.text = "On another device? Go to %s and type the code." % page.trim_prefix("https://")
	_set_code_box(true)


func _set_busy(on: bool) -> void:
	_busy = on
	if not on:
		_set_code_box(false)
		_set_browser_box(false)
	_show_lists()
	_address.editable = not on
	_connect_btn.disabled = on
	_paste_btn.disabled = on
	_cancel_btn.visible = on
	for b: Node in _recent.get_children():
		if b is Button:   # the list starts with its "Recent" label
			(b as Button).disabled = on


func _show(msg: String, bad: bool) -> void:
	_status.text = msg
	_status.add_theme_color_override("font_color", BAD if bad else MUTED)


func _fill_recent() -> void:
	for c in _recent.get_children():
		c.queue_free()
	var list: Array = Link.recent_offices().slice(0, 3)
	_has_recent = not list.is_empty()
	_show_lists()   # no gap for an empty list
	if list.is_empty():
		return
	_recent.add_child(_label("Recent", 14, MUTED))
	for o: Dictionary in list:
		var host := String(OfficeUrl.parse(String(o["url"])).get("host", o["url"]))
		var b := _button(WorldWords.sentence("%s   ·   %s" % [WorldWords.name_in(String(o["name"])), host]), false)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.clip_text = true   # a long name never widens the card past a phone's screen
		b.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		b.pressed.connect(connect_to.bind(String(o["url"])))
		_recent.add_child(b)


func _process(delta: float) -> void:
	if _clip_hold > 0.0:
		_clip_hold -= delta
		if _clip_hold <= 0.0:
			_hold(0.0)
	if _clip_wait > 0.0:
		_clip_wait -= delta
		if _clip_wait <= 0.0:
			check_clipboard()
	if _busy and _status.text.ends_with("…"):
		_dots += delta
		_status.modulate.a = 0.75 + 0.25 * sin(_dots * 4.0)
	else:
		_status.modulate.a = 1.0


func _unhandled_input(event: InputEvent) -> void:
	if _invite.visible and event.is_action_pressed("ui_cancel"):
		if not _invite_no.disabled:
			decline_invite()
		get_viewport().set_input_as_handled()
		return
	if _busy and event.is_action_pressed("ui_cancel"):
		_cancel()
		get_viewport().set_input_as_handled()


# --- looks ---------------------------------------------------------------------------------------------------

func _label(text: String, size: int, colour: Color) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", colour)
	return l


## A box inside the card: filled with `fill`, its border in the accent colour at `line`.
func _box(fill: Color, line: float, margin := 18) -> PanelContainer:
	var panel := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = fill
	sb.set_corner_radius_all(12)
	sb.set_content_margin_all(margin)
	sb.border_color = Color(ACCENT, line)
	sb.set_border_width_all(1)
	panel.add_theme_stylebox_override("panel", sb)
	return panel


func _code_card() -> VBoxContainer:
	var v := VBoxContainer.new()
	v.visible = false
	v.add_theme_constant_override("separation", 10)
	var panel := _box(Color(1, 1, 1, 0.05), 0.55, 14)
	v.add_child(panel)
	_code = _label("", 38, INK)
	_code.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_code.add_theme_constant_override("outline_size", 0)
	_code.add_theme_font_override("font", Ui.named(["SF Mono", "Menlo", "Roboto Mono", "Consolas", "monospace"], 600))
	panel.add_child(_code)
	_code_where = _label("", 15, MUTED)
	_code_where.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(_code_where)
	var row := HFlowContainer.new()   # side by side, one under the other on a narrow phone
	row.add_theme_constant_override("h_separation", 10)
	row.add_theme_constant_override("v_separation", 10)
	v.add_child(row)
	var again := _button("Open the page again", false)
	again.pressed.connect(Link.open_sign_in_page)
	row.add_child(again)
	_copy_btn = _button("Copy the code", false)
	_copy_btn.pressed.connect(func() -> void:
		DisplayServer.clipboard_set(_code.text)
		_copy_btn.text = "Copied")
	row.add_child(_copy_btn)
	return v


func _invite_card() -> PanelContainer:
	var panel := _box(Color(ACCENT, 0.08), 0.6)
	panel.visible = false
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 8)
	panel.add_child(v)
	_invite_eyebrow = _label("", 14, ACCENT)
	v.add_child(_invite_eyebrow)
	# a long name or address breaks inside itself, and shows a few lines at most (with "…"): the buttons stay in sight
	_invite_title = _capped(_label("", 28, INK), 3)
	v.add_child(_invite_title)
	_invite_where = _capped(_label("", 15, MUTED), WHERE_LINES)
	v.add_child(_invite_where)
	_invite_note = _capped(_label("", 15, MUTED), 6)
	v.add_child(_invite_note)
	v.add_child(_spacer(4))
	var row := HFlowContainer.new()   # side by side, one under the other on a narrow phone
	row.add_theme_constant_override("h_separation", 10)
	row.add_theme_constant_override("v_separation", 10)
	v.add_child(row)
	_invite_yes = _button("Connect", true)
	_invite_yes.pressed.connect(_take_invite)
	row.add_child(_invite_yes)
	_invite_no = _button("Cancel", false)
	_invite_no.pressed.connect(decline_invite)
	row.add_child(_invite_no)
	_invite_safety = _label(SAFE_OFFICE, 13, MUTED)
	v.add_child(_invite_safety)
	return panel


## The first start's card: what to do with an invite, and a button for the page of this build's worlds (`worlds`).
func _start_card() -> PanelContainer:
	var panel := _box(Color(ACCENT, 0.08), 0.6)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 6)
	panel.add_child(v)
	v.add_child(_label("Got an invite?", 24, INK))
	var note := _label(start_note(tv, OS.has_feature("ios")), 18, INK)
	note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(note)
	if not worlds.is_empty() and not tv:
		v.add_child(_spacer(4))
		var open := _button("My worlds", true)
		open.name = "Worlds"
		open.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
		open.pressed.connect(func() -> void: browse(worlds))
		v.add_child(open)
		v.add_child(_capped(_label("Opens %s" % OfficeUrl.host_shown(worlds), 14, MUTED), WHERE_LINES))
	return panel


## `l`, wrapped, showing at most `lines` lines; text past them ends in "…".
func _capped(l: Label, lines: int) -> Label:
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.max_lines_visible = lines
	l.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	return l


## A sign-in in the browser is waiting: the words, and "Open the page again" (Cancel is the screen's own).
func _browser_card() -> VBoxContainer:
	var v := VBoxContainer.new()
	v.visible = false
	v.add_theme_constant_override("separation", 10)
	var panel := _box(Color(1, 1, 1, 0.05), 0.55)
	v.add_child(panel)
	var inner := VBoxContainer.new()
	inner.add_theme_constant_override("separation", 8)
	panel.add_child(inner)
	inner.add_child(_label("Finish the sign-in in your browser", 22, INK))
	_browser_text = _capped(_label("", 15, MUTED), 6)
	inner.add_child(_browser_text)
	var again := _button("Open the page again", false)
	again.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	again.pressed.connect(Link.open_sign_in_page)
	inner.add_child(again)
	return v


## A flat button in the accent colour, as a link ("Paste invite link"; small and grey: the demo office, "Report a problem").
func _link_button(text: String) -> Button:
	var b := _button(text, false)
	b.flat = true
	b.add_theme_color_override("font_color", ACCENT)
	b.add_theme_color_override("font_hover_color", ACCENT.lightened(0.25))
	b.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	return b


func _spacer(h: int) -> Control:
	var c := Control.new()
	c.custom_minimum_size = Vector2(0, h)
	return c


func _button(text: String, primary: bool) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(0, 48)
	b.add_theme_font_size_override("font_size", 18)
	var base := ACCENT if primary else Color(1, 1, 1, 0.06)
	for st: String in ["normal", "hover", "pressed", "disabled", "focus"]:
		var sb := StyleBoxFlat.new()
		sb.set_corner_radius_all(10)
		sb.content_margin_left = 18
		sb.content_margin_right = 18
		match st:
			"hover":
				sb.bg_color = base.lightened(0.12) if primary else Color(1, 1, 1, 0.12)
			"pressed":
				sb.bg_color = base.darkened(0.12) if primary else Color(1, 1, 1, 0.16)
			"disabled":
				sb.bg_color = Color(base, base.a * 0.45)
			"focus":
				sb.bg_color = Color(0, 0, 0, 0)
				sb.border_color = Color(ACCENT, 0.8)
				sb.set_border_width_all(2)
			_:
				sb.bg_color = base
		b.add_theme_stylebox_override(st, sb)
	b.add_theme_color_override("font_color", Color(0.05, 0.1, 0.12) if primary else INK)
	b.add_theme_color_override("font_hover_color", Color(0.05, 0.1, 0.12) if primary else INK)
	b.add_theme_color_override("font_pressed_color", Color(0.05, 0.1, 0.12) if primary else INK)
	return b


func _card_style() -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.07, 0.09, 0.14, 0.86)
	sb.set_corner_radius_all(20)
	sb.set_content_margin_all(36)
	sb.shadow_color = Color(0, 0, 0, 0.35)
	sb.shadow_size = 24
	sb.border_color = Color(1, 1, 1, 0.07)
	sb.set_border_width_all(1)
	return sb


func _field_style(focused: bool) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(1, 1, 1, 0.06)
	sb.set_corner_radius_all(10)
	sb.content_margin_left = 14
	sb.content_margin_right = 14
	sb.border_color = Color(ACCENT, 0.9) if focused else Color(1, 1, 1, 0.12)
	sb.set_border_width_all(2 if focused else 1)
	return sb


## The background: a dark blue-green gradient with a soft glow. Static, for the shader catalogue (decision 82).
static func gradient_material() -> ShaderMaterial:
	var sh := Shader.new()
	sh.code = """
shader_type canvas_item;
void fragment() {
	vec3 top = vec3(0.05, 0.08, 0.15);
	vec3 bottom = vec3(0.04, 0.17, 0.19);
	vec2 c = UV - vec2(0.5, 0.42);
	float glow = exp(-dot(c, c) * 3.0) * 0.10;
	COLOR = vec4(mix(top, bottom, UV.y) + vec3(0.2, 0.6, 0.5) * glow, 1.0);
}
"""
	var m := ShaderMaterial.new()
	m.shader = sh
	return m
