class_name PadelGame
extends Control
## The padel game, full screen over the office (main.gd hides the office while it plays). It runs the match
## (PadelSim) at 60 steps a second, draws it in 3D (PadelView) with its 2D layer (PadelHud), takes the keys, the
## mouse and touch, and sends the result of a challenge to the office (match_result) when the match counts.
##
## open(opts): match (a challenge id; the result counts), bet, ghost (the challenger plays the other's agent run by
## the computer), live (both play, each on their own screen: PadelLive), me / vs (people), mode (2p, cpu, demo, or
## menu), seed. Without a match it is practice: nothing is sent. Without a bet (0: a club's friendly game, and its
## practice) no screen says a word of coins.
##
## Keys: one player: W A S D or the arrows, Space or Enter smashes (the power shot when ⚡ is lit). Two players:
## left W A S D + Space, right arrows + Enter. Mouse or touch: hold to run there, double-click or double-tap to smash; two
## players on one touch screen have a finger each, on their own half of the court. On an upright phone a club's game
## also has a finger pad under the ticker: a copy of my half of the court, where a finger hides nothing (PadelPad).
## Menu: 1 2 3 the modes, C / O pick an agent, T loaners. End: R rematch, M menu. Esc leaves (asks during a match).
## A phone has no keys: each of its screens has a button for what Esc does (go_back), and the end has buttons for a
## rematch and the menu (PadelPhone); a tablet's browser has the first too. Android's Back is a press of Esc (AppBack).
## After a live match in a club the two friends can play again: each end card has Rematch (R) and Close (Esc), and only
## those two act (has_again). Rematch takes the other's when they asked first, else it challenges them, and the live
## match opens on both screens as the other says yes (_again_step).
##
## The game hides the club and its card. So while somebody plays against the computer, a friend who waits for them in a
## match of theirs, or challenges them now, comes as a question over the game (_hear_friend).

signal finished

const STEP := PadelSim.DT
const MAX_FRAME := 0.1
const MOUSE := -1   ## the mouse among the fingers (_runs)
const CALL_MS := 600   ## a press that was on its way as a friend's question came does not answer it
const AGAIN_SETTLE_MS := 6000   ## a Rematch waits this long at most for the club to have the match's result, then says so
const AGAIN_RACE_MS := 3000     ## both asked at once and the club took theirs: it is taken, if it comes this soon
const AGAIN_GO_MS := 90000      ## a yes this soon after Rematch opens the match at once; a later one asks first
## A club's practice: the start card's line on the computer's level (level_line), and the end card's on the next one's
const LEVEL_LINE := "Level %d of %d: the computer gets stronger when you win and easier when you lose"
const NEXT_LINE := "Next match: level %d of %d"

var sim: PadelSim
var view: PadelView
var hud: PadelHud
var live: PadelLive
var portraits: PadelPortraits
var office: Node
var club: PadelOffice             ## the club's card, which knows who waits for the viewer (main.gd)

var screen := "menu"              ## menu | pick_me | pick_vs | lobby | match
var match_id := ""
var bet := 20
var ghost := false
var mode := "cpu"
var me_id := ""
var vs_id := ""
var me_known := false
var loaners_on := true
var roster: Array[String] = []
var pick_sel := 0
var confirm_leave := false
var friend := {}                  ## the friend's question that is up (PadelOffice.call_over), {} for none
var _later := {}                  ## the matches (their ids) whose question was answered with "Later": not asked again
var _seen := {}                   ## and those the club's card was about before the game came: asked only once the other waits
var _called_ms := 0               ## when it came up
var again := ""                   ## the Rematch after a live match in a club (has_again): "" | wanted (till the club has the
                                  ## result) | asked | declined | refused | late (the club had no result in time)
var again_note := ""              ## a refusal's words
var _again_ms := 0                ## when Rematch was pressed, or refused
var _again_known := {}            ## the challenges' ids in the feed as it was pressed: the viewer's new one is none of them
var _again_look := false          ## the club's challenges changed (the feed's matches), or the Rematch did: it reads them
                                  ## only then (_again_step), so that a frame makes no new list
var _again_reads := 0             ## how often it read them (tests)
var reported := false
var _over_said := false          ## the end of this match was noted (tests: the padel_over milestone)
var report_state := ""            ## "" | sending | sent | refused
var report_message := ""
var note := ""                    ## a live note (dropped, back, lost the other screen)
var last_word := ""               ## what the club says once the game has closed (main.gd), "" for nothing
var _opts: Dictionary = {}
var _acc := 0.0
var _agents: Dictionary = {}
var _runs := {}                   ## the fingers that play (a touch's index, or MOUSE): [where it is, the player it
                                  ## moves, whether it came down on the finger pad (PadelPad): then it plays there]
var _touch_down: bool:            ## one does
	get:
		return not _runs.is_empty()
var _last_press := [-1000, -1000] ## when a finger for each player came down last (ms)
## The finger (its touch index) that came down on a button or on the end screen, and the button ("" beside them). It acts
## as that finger lifts from it: what is under a closing game gets no half of a tap, and a swipe for Android's Back, which
## starts as a finger on the screen, closes one thing (as Sheet.press_closes).
var _button_finger := -1
var _button_id := ""
var _bot := false                 ## tests: the computer plays my side too
var _life_at := 0.0               ## the time sharpness is read at (ai_skill): the challenge's own, else the opening's
var words := ""                   ## "" the office's words; "padel" in a club, which never sees them (WorldWords)
## A club's game helps who is new to it: the court says where the ball comes down (marks_for, PadelMark), and a word over
## the player who was too late says why the point was lost ("2 bounces"). An office's game stays as it is.
var helps := false
var level := 0                    ## the computer's level in a club's practice (grows), 0 where it does not grow
var _level_line := ""             ## level_line's words, made in start()
var _next_line := ""              ## next_line's words, made as the match ends (_grow)


func _init() -> void:
	sim = PadelSim.new()
	sim.name_in = func(n: String) -> String: return WorldWords.name_in(n)   # the names in its lines, isolated
	sim.sentence_of = func(t: String) -> String: return WorldWords.sentence(t)   # its lines with names: sentences


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	focus_mode = Control.FOCUS_ALL
	view = PadelView.new()
	view.name = "View"
	if office is PadelWorld:
		view.club_light = office.get_node_or_null("Evening") as EveningCycle
	add_child(view)
	hud = PadelHud.new()
	hud.name = "Hud"
	hud.game = self
	add_child(hud)
	portraits = PadelPortraits.new()
	portraits.setup(office)
	add_child(portraits)
	Feed.changed.connect(_on_feed)
	grab_focus()


## Opens the game: see the class notes for opts.
func open(opts: Dictionary) -> void:
	_opts = opts
	match_id = String(opts.get("match", ""))
	ghost = bool(opts.get("ghost", false))
	words = "padel" if WorldWords.is_club() else ""
	helps = WorldWords.is_club()
	sim.tells_why = helps
	bet = clampi(int(opts.get("bet", 0 if match_id.is_empty() and not words.is_empty() else 20)), 0, 500)
	sim.lines = PadelSim.LINES if words.is_empty() else WorldWords.PADEL_LINES
	sim.text_of = world_text
	loaners_on = bool(opts.get("loaners", true))
	_bot = bool(opts.get("bot", false))
	if opts.has("seed"):
		sim.reseed(int(opts["seed"]))
	sim.bet = bet
	sim.ghost = ghost
	_life_at = life_time(match_id)
	var viewer := OfficeActions.me()
	me_known = not viewer.is_empty() and not Feed.person(viewer).is_empty()
	roster = _roster()
	# a guest (the office does not say who they are) plays the agent they picked last time
	me_id = String(opts.get("me", viewer if me_known else String(AppSettings.get_value("padel", "me", ""))))
	if me_id.is_empty() or Feed.person(me_id).is_empty():
		me_id = roster[0] if not roster.is_empty() else ""
	vs_id = String(opts.get("vs", ""))
	if vs_id.is_empty() or vs_id == me_id or Feed.person(vs_id).is_empty():
		vs_id = _first_other(me_id)
	var card := PadelOffice.invite_for(viewer, _seen)
	while not card.is_empty():
		_seen[card.id] = true
		card = PadelOffice.invite_for(viewer, _seen)
	if bool(opts.get("live", false)) and not match_id.is_empty():
		live = PadelLive.new()
		live.name = "Live"
		if opts.get("transport") is Callable:
			live.transport = opts["transport"]
		add_child(live)
		live.start(self, String(opts.get("host", "")), float(opts.get("wait_min", 3.0)))
		return
	var m := String(opts.get("mode", "menu"))
	if m in ["2p", "cpu", "demo"]:
		start(m)
	else:
		show_menu()


func _roster() -> Array[String]:
	var out: Array[String] = []
	for p: Dictionary in Feed.shown_people():
		if String(p.get("kind", "human")) != "agent":
			out.append(String(p["id"]))
	return out


## Who plays against this person unless they pick somebody: the first other person. With nobody else in a club, one of
## its bots, which the computer plays: the last, as the first ones are on the person's own side in the club's matches.
func _first_other(id: String) -> String:
	for r in roster:
		if r != id:
			return r
	var bots := WorldFeed.bots()
	return String(bots.back()["id"]) if match_id.is_empty() and not bots.is_empty() else id


func show_menu() -> void:
	screen = "menu"
	confirm_leave = false
	_idle_players()
	hud.clear_ticker()
	hud.say("Pick a mode: 1 two players · 2 vs CPU · 3 AI demo" if me_known or not me_id.is_empty() else world_text("Who are you? Pick your agent."))


## Players standing on the court behind the menu, the lobby or a picker.
func _idle_players() -> void:
	var right := right_id("cpu")
	sim.new_match("cpu", agent_of(left_id()), agent_of(right), gear_of(left_id()), gear_of(right))
	sim.state = "menu"
	sim.drain_fx()
	view.setup_players(sim, office)


## Starts a match in this mode (2p, cpu, demo, live).
func start(m: String) -> void:
	mode = m
	screen = "match"
	confirm_leave = false
	reported = false
	_over_said = false
	report_state = ""
	note = ""
	sim.loaners = loaners_on
	sim.new_match(m, agent_of(left_id()), agent_of(right_id()), gear_of(left_id()), gear_of(right_id()))
	if m == "cpu" and not sim.players[1].ai.is_empty():   # the AI that plays for the other: sharp from practice?
		sim.players[1].ai = PadelSim.mk_ai(ai_skill(right_id(m), float(sim.players[1].ai["skill"])))
	if _bot and m in ["cpu", "live"]:
		sim.players[my_index()].ai = PadelSim.mk_ai(0.85)
	level = clampi(int(AppSettings.get_value("padel", "level", 1)), 1, PadelSim.LEVELS) if grows() else 0
	_level_line = Hebrew.say(LEVEL_LINE) % [level, PadelSim.LEVELS] if level > 0 else ""
	_next_line = ""
	if level > 0:
		sim.players[1].ai = PadelSim.grown(level)
	view.setup_players(sim, office)
	view.show_marks(marks_for())
	hud.clear_ticker()
	hud.match_started()
	_play_fx()
	grab_focus()


## The left player: me, except on a live guest's screen (the host plays on the left on both screens).
func left_id() -> String:
	return vs_id if live != null and not live.is_host else me_id


func right_id(m := mode) -> String:
	return me_id if live != null and not live.is_host else other_id(m)


## Who plays against me in this mode: the opponent. But a bot is the computer's: the second of two people at one screen,
## with nobody else in the club, plays as I do.
func other_id(m: String) -> String:
	return me_id if m == "2p" and _is_bot(vs_id) else vs_id


func _is_bot(id: String) -> bool:
	return String(WorldFeed.person(id).get("kind", "")) == "bot"


## Which sim player this screen moves (0 left, 1 right).
func my_index() -> int:
	return 1 if live != null and not live.is_host and mode == "live" else 0


## The players whose next ball has its place marked on the court (PadelMark): who plays at this screen, not the computer;
## nobody in a match against the computer for a bet (for_a_bet).
func marks_for() -> Array[int]:
	var out: Array[int] = []
	if helps and mode != "demo" and not for_a_bet():
		out.append(my_index())
		if mode == "2p":
			out.append(1)
	return out


## A match against the computer for a bet: a challenge, a ghost match, a live match that fell back. It has no marks: who
## reads them beats the computer nearly every time, and the bet is paid by the other, who is not there.
func for_a_bet() -> bool:
	return mode == "cpu" and bet > 0


func is_live() -> bool:
	return live != null and (screen == "lobby" or mode == "live")


## The result counts (a challenge, or a live match): after it there is no menu, and a rematch only after a live match in
## a club (has_again).
func counts() -> bool:
	return live != null or not match_id.is_empty()


## The computer grows with the person who plays it: in a club's practice against it (PadelSim.grown), not in an office,
## not in a match that counts, and not when the computer plays my side too (--padel-bot: tests, films and frame rates,
## where nobody plays it; they keep the computer they had).
func grows() -> bool:
	return helps and mode == "cpu" and not counts() and not _bot


## The start card's line on the computer that grows, where an office's card has its rule; "" where it does not grow.
## Made once a match (start): the card draws it in every frame.
func level_line() -> String:
	return _level_line


## The end card's line on the next match's level, after a practice match that grew the computer ("Next match: level 4 of
## 10"); "" where nothing grows. Made once, as the match ends (_grow).
func next_line() -> String:
	return _next_line


## After a practice match the computer is a level stronger if the person won, a level easier if they lost (1 to
## PadelSim.LEVELS), from the next match on: this device remembers it.
func _grow() -> void:
	if level <= 0 or sim.winner == 0:
		return
	var won := sim.winner == sim.players[my_index()].side
	var next := clampi(level + (1 if won else -1), 1, PadelSim.LEVELS)
	AppSettings.set_value("padel", "level", next)
	_next_line = Hebrew.say(NEXT_LINE) % [next, PadelSim.LEVELS]


# --- the people --------------------------------------------------------------------------------------------------------

## A player for the game: {id, name (the avatar's; a bot's own), owner (first name), colour, line (tagline), level,
## coins}.
## The time sharpness is read at in a game (ai_skill): the challenge's own time, which both screens of a game see, else
## now (a game against the computer, on one screen).
static func life_time(id: String) -> float:
	var ch := PadelOffice.challenge(id) if not id.is_empty() else {}
	var at := Feed.parse_time(String(ch.get("at", ""))) if ch.get("at") is String else 0.0
	return at if at > 0.0 else Feed.now()


## The skill of the AI that plays for `id` in this game: `base`, a little more for someone sharp from practice in a
## friendly game of the padel club: a challenge (their ghost) or a live game (a friend who drops), as counts() says
## (ClubLife.ai_skill; never in a game for coins, nor in the office). A plain game against the computer plays nobody's
## ghost: its computer keeps `base`. Read at the challenge's own time, so both screens of a live game give the same.
func ai_skill(id: String, base: float) -> float:
	return ClubLife.ai_skill(base, id, bet, _life_at) if counts() else base


func agent_of(id: String) -> Dictionary:
	if _agents.has(id):
		return _agents[id]
	var p := WorldFeed.person(id)
	var av: Dictionary = p.get("avatar", {}) if typeof(p.get("avatar")) == TYPE_DICTIONARY else {}
	var a := {"id": id, "name": Ui.first_name(p) if _is_bot(id) else String(av.get("name", Ui.first_name(p))),
		"owner": Ui.first_name(p), "colour": "#" + Ui.colour_of(p).to_html(false), "line": String(p.get("tagline", ""))}
	_refresh_agent(a)
	_agents[id] = a
	return a


func _refresh_agent(a: Dictionary) -> void:
	var s := Feed.score(String(a.id))   # {} for a bot, which has the stats of the club's matches
	a["level"] = s.get("level", {"n": 1, "name": "Bot" if _is_bot(String(a.id)) else ""})
	a["coins"] = int(s.get("coins", 0))
	# the player's stats change the game a little (PadelStats)
	a["stats"] = s.get("stats", WorldFeed.person(String(a.id)).get("stats", {}))


func _on_feed(sections: PackedStringArray) -> void:
	for a: Dictionary in _agents.values():
		_refresh_agent(a)
	if sections.has("matches"):
		_again_look = true


## A player's racket: the best one they own, else a loaner (left: the best edge, right: the best control), else the
## club racket.
func gear_of(id: String) -> Dictionary:
	var shop: Dictionary = Feed.snapshot.get("shop", {}) if typeof(Feed.snapshot.get("shop")) == TYPE_DICTIONARY else {}
	var rackets := PadelGear.catalog(shop.get("catalog", []))
	var inv: Dictionary = (shop.get("inventory", {}) as Dictionary).get(id, {})
	var owned: Array = inv.get("owned", [])
	var loaner := {}
	if loaners_on:
		var lo := PadelGear.loaners(rackets)
		if lo.size() == 2:
			loaner = lo[0] if id == left_id() else lo[1]
	return PadelGear.build(owned, rackets, loaner)


## Whether a player without a racket of their own plays with a loaner now (the office sells rackets, loaners on).
func lends() -> bool:
	return loaners_on and sells_rackets() and (gear_of(left_id()).get("loan", false) or gear_of(right_id()).get("loan", false))


## Whether the office sells rackets at all (else everyone plays with the club racket and there is nothing to lend).
func sells_rackets() -> bool:
	var shop: Variant = Feed.snapshot.get("shop")
	return typeof(shop) == TYPE_DICTIONARY and not PadelGear.catalog((shop as Dictionary).get("catalog", [])).is_empty()


func picture(id: String, face := "neutral") -> Texture2D:
	return portraits.get_picture(id, face)


# --- each frame ----------------------------------------------------------------------------------------------------------

func _process(delta: float) -> void:
	if _again_step():
		return
	_hear_friend()
	if asks() and not is_live():
		view.sync(sim, 0.0, false)
		return
	_acc = minf(_acc + minf(delta, MAX_FRAME), MAX_FRAME * 2.0)
	while _acc >= STEP:
		_acc -= STEP
		_input_step()
		if live != null:
			live.before_step()
		if live != null and live.drives_sim():
			live.guest_step()
		else:
			sim.step()
		if live != null:
			live.after_step()
		_play_fx()
	# (a guest's sim does not hit: it foresees no hit)
	view.sync(sim, delta, live == null or not live.drives_sim(), live.ball() if live != null else sim.ball)
	if live != null:
		live.after_draw()
	if sim.state == "end":
		if not _over_said:
			_over_said = true
			confirm_leave = false   # a live match went on under the question: there is nothing left to ask
			if mode != "demo":
				FirstSteps.did("play")
			_grow()
			Bench.milestone("padel_over", {"match": match_id, "mode": mode, "score": sim.score_text(),
				"winner": String(sim.player_of(sim.winner).agent.get("id", "")) if sim.winner != 0 else "",
				"role": ("host" if live.is_host else "guest") if live != null else ""})
		_maybe_report()


## A friend waits for the viewer: their question comes over a game against the computer between two points, or at once
## where nobody plays, and over the end of a live match (not over the match itself, nor about it). It goes when they wait
## no more. After "Later" the club's card has it. What the card said before the viewer opened the game does not come, but
## for a friend who waits in the live game now.
func _hear_friend() -> void:
	if not is_instance_valid(club) or live != null and not live.over():
		return
	var now := club.call_over(match_id)
	if _seen.has(now.get("id")) and not now.waits or live != null and now.get("id") == match_id:
		now = {}
	if not friend.is_empty():
		friend = now if now.get("id") == friend.id else {}
	elif not now.is_empty() and not confirm_leave and not _later.has(now.id) and not _in_rally():
		friend = now
		_called_ms = Time.get_ticks_msec()
		if screen == "match":
			view.take_back()
		Sfx.play("open")


func _in_rally() -> bool:
	return screen == "match" and mode != "demo" and (sim.state == "play" or sim.state == "end" and sim.state_t < 2.6)


## A question is up, over everything: only its buttons take a press, and a game against the computer stops under it.
func asks() -> bool:
	return confirm_leave or not friend.is_empty()


## Its words, {} for none: {title, text, yes, no}, where yes and no are [the button's id, what it says].
func question() -> Dictionary:
	if confirm_leave:
		return {"title": "Leave the match?", "text": leave_note(), "yes": ["leave_yes", "Leave"], "no": ["leave_no", "Keep playing"]}
	if friend.is_empty():
		return {}
	var on := screen == "match" and mode != "demo" and sim.state != "end"
	if again_asks():
		return {"title": WorldWords.sentence(Hebrew.say("🎾 %s wants a rematch") % WorldWords.name_in(String(agent_of(live.peer).owner))),
			"text": friend.text, "yes": ["friend_yes", "Rematch"], "no": ["friend_no", "Not now"]}
	return {"title": friend.title, "text": String(friend.text) + (Hebrew.say(" This game ends without a result.") if on else ""),
		"yes": ["friend_yes", friend.yes], "no": ["friend_no", "Later"]}


# --- a rematch after a live match in a club -------------------------------------------------------------------------------

## The end of a live match in a club, where the viewer may challenge: its card has Rematch and Close.
func has_again() -> bool:
	return live != null and mode == "live" and live.over() and is_instance_valid(club) and PadelOffice.hears_more() \
		and OfficeActions.can("challenge")


## Rematch was pressed, and the other's answer is still to come.
func again_waits() -> bool:
	return again == "wanted" or again == "asked"


## The question up is the other player's rematch (an open challenge to the viewer, from the friend of this match): its
## "Not now" declines it, so they hear it.
func again_asks() -> bool:
	return live != null and live.over() and String(friend.get("from", "")) == live.peer and bool(friend.get("open", false))


## Rematch: the other's challenge to the viewer, where they asked first, is taken; else the viewer challenges them, once the
## club has this match's result (till then both are still in it, and the club would refuse).
func _ask_again() -> void:
	var theirs := _their_again()
	if not theirs.is_empty():
		_play_again(theirs)
		return
	again = "wanted"
	again_note = ""
	_again_ms = Time.get_ticks_msec()
	_again_known = {}
	for c: Variant in PadelOffice.matches().get("challenges", []):
		if c is Dictionary:
			_again_known[String((c as Dictionary).get("id", ""))] = true
	_again_look = true   # the club may have the result already
	Sfx.play("open")


## Each frame while a Rematch is on its way. The club's challenges are read only when they changed, or the Rematch did:
## a frame makes no new list. The Rematch goes out once the club has the match's result (till then both are still in it,
## and the club would refuse); where that is not in after AGAIN_SETTLE_MS, the card says so, and Rematch is back. True:
## the game has closed.
func _again_step() -> bool:
	if again.is_empty() or not has_again():
		return false
	var now := Time.get_ticks_msec()
	if _again_look:
		_again_look = false
		if _again_read(now):
			return true
	if again == "wanted" and now - _again_ms > AGAIN_SETTLE_MS:
		again = "late"
	return false


## What the club's challenges say for the Rematch now: the other's yes opens the live match (the challenger's screen hosts
## it), a later one is the club's question (_hear_friend); a no is said on the card. Where both asked at once and the club
## took the other's, the viewer's Rematch takes theirs. True: the game has closed.
func _again_read(now: int) -> bool:
	var race := again == "refused" and now - _again_ms < AGAIN_RACE_MS
	if not (again == "wanted" or again == "asked" or race):
		return false
	_again_reads += 1
	if again == "wanted" or race:
		var theirs := _their_again()
		if not theirs.is_empty():
			_play_again(theirs)
			return true
	if again == "wanted":
		var held := String(PadelOffice.challenge(match_id).get("state", ""))
		if held != "open" and held != "accepted":   # the club has its result
			_send_again()
	elif again == "asked":
		var mine := _my_again()
		match String(mine.get("state", "")):
			"accepted":
				if now - _again_ms <= AGAIN_GO_MS:
					_play_again(mine)
					return true
				again = ""
			"declined", "expired":
				again = "declined"
	return false


## The viewer challenges the other again: for the same bet, or for none where one of them has too few coins now and the
## club plays without (a friendly game).
func _send_again() -> void:
	again = "asked"
	var stake := bet
	if stake > 0 and PadelOffice.friendly() and mini(int(Feed.score(me_id).get("coins", 0)), int(Feed.score(live.peer).get("coins", 0))) < stake:
		stake = 0
	var r: Dictionary = await OfficeActions.send("challenge", {"person": live.peer, "stake": stake})
	if not is_inside_tree() or again != "asked" or r.get("ok", false):
		return
	again = "refused"
	again_note = String(r.get("message", ""))
	_again_ms = Time.get_ticks_msec()
	_again_look = true   # the other's may be in the club already: it is taken (_again_read)


## The other's open challenge to the viewer ({} for none): after this match, as neither could have another during it.
func _their_again() -> Dictionary:
	for c: Dictionary in PadelOffice.challenges():
		if String(c.get("from", "")) == live.peer and String(c.get("to", "")) == me_id and String(c.get("state", "")) == "open":
			return c
	return {}


## The viewer's new challenge to the other, in any state ({} till the club has it).
func _my_again() -> Dictionary:
	for c: Variant in PadelOffice.matches().get("challenges", []):
		var d := c as Dictionary if c is Dictionary else {}
		if String(d.get("from", "")) == me_id and String(d.get("to", "")) == live.peer and not _again_known.has(String(d.get("id", ""))):
			return d
	return {}


## Into the live match of this challenge: the game closes, and the club opens the match (accepting it first where it is
## open), as the question's "Play live" does.
func _play_again(c: Dictionary) -> void:
	again = ""
	var to := club
	_leave()
	to.play(String(c.get("id", "")))


## What the end card says of the Rematch ("" for nothing).
func again_words() -> String:
	var other := WorldWords.name_in(String(agent_of(live.peer).owner)) if live != null else ""
	match again:
		"wanted", "asked":
			return WorldWords.sentence(Hebrew.say("Waiting for %s…") % other)
		"declined":
			return WorldWords.sentence(Hebrew.say("%s can't play now. Ask again later.") % other)
		"refused":
			return WorldWords.sentence(WorldWords.of(again_note))
		"late":
			return "The result isn't in the club yet. Try again in a moment."
	return ""


func _play_fx() -> void:
	for e: Array in sim.drain_fx():
		if live != null:
			live.relay(e)
		play_effect(e)


## One effect: the 3D view, the HUD and the sound.
func play_effect(e: Array) -> void:
	if e.is_empty():
		return
	match String(e[0]):
		"x":
			Sfx.play("pd_" + String(e[1]))
		"b", "s", "clear":
			hud.play_fx(e)
			if String(e[0]) == "clear":
				view.play_fx(e)
		_:
			view.play_fx(e)


func _input_step() -> void:
	if screen != "match" or not (sim.state in ["serve", "play", "point", "intro"]):
		return
	if mode == "demo":
		return
	if mode == "2p":
		_move(0, _axis(KEY_D, KEY_A), _axis(KEY_S, KEY_W))
		_move(1, _axis(KEY_RIGHT, KEY_LEFT), _axis(KEY_DOWN, KEY_UP))
		return
	_move(my_index(), clampf(_axis(KEY_D, KEY_A) + _axis(KEY_RIGHT, KEY_LEFT), -1.0, 1.0), clampf(_axis(KEY_S, KEY_W) + _axis(KEY_DOWN, KEY_UP), -1.0, 1.0))


## What a player should do: run in a direction (the keys), or to where their finger is (the newest, of two): on the
## court, or the place of the court it stands for on the finger pad.
func _move(i: int, dx: float, dy: float) -> void:
	var to := Vector2.ZERO
	var runs := false
	for run: Array in _runs.values():
		if run[1] == i:
			var c: Variant = view.court_at(hud.pad.on_court(run[0]) if run[2] else run[0])
			to = c if c != null else Vector2(PadelSim.NX, PadelSim.MIDY)
			runs = true
	sim.set_input(i, dx, dy, runs, to.x, to.y)


func _axis(pos: Key, neg: Key) -> float:
	return (1.0 if Input.is_physical_key_pressed(pos) else 0.0) - (1.0 if Input.is_physical_key_pressed(neg) else 0.0)


func smash(i: int) -> void:
	if live != null and mode == "live":
		live.smash_pressed()
	sim.press_smash(i)


# --- input -------------------------------------------------------------------------------------------------------------

func _gui_input(event: InputEvent) -> void:
	# a touch screen sends the first finger twice: as the touch and as a mouse copy (emulate_mouse_from_touch, on by
	# default). The touch acts; the copy is taken and dropped, or one tap would press twice (a smash on every tap, the
	# loaner switch turned over and back).
	if event is InputEventMouse and event.device == InputEvent.DEVICE_ID_EMULATION:
		accept_event()
		return
	if event is InputEventMouseButton and (event as InputEventMouseButton).button_index == MOUSE_BUTTON_LEFT:
		var mb := event as InputEventMouseButton
		if mb.pressed:
			_press(mb.position, mb.double_click)
		else:
			_runs.erase(MOUSE)
		accept_event()
	elif event is InputEventMouseMotion and _runs.has(MOUSE):
		_runs[MOUSE][0] = (event as InputEventMouseMotion).position
		accept_event()
	elif event is InputEventScreenTouch:
		var st := event as InputEventScreenTouch
		hud.finger = true
		var id := hud.button_at(st.position)
		var waits := not id.is_empty() or _over()
		if not st.pressed:
			_runs.erase(st.index)
		if st.pressed and waits:
			_button_finger = st.index
			_button_id = id
		elif st.pressed:
			_press(st.position, st.double_tap, st.index)
		elif st.index == _button_finger:
			_button_finger = -1
			if waits and id == _button_id and not st.canceled:
				_press(st.position, false)
		accept_event()
	elif event is InputEventScreenDrag:
		var sd := event as InputEventScreenDrag
		if _runs.has(sd.index):
			_runs[sd.index][0] = sd.position
		accept_event()


## Where the newest finger that plays on the finger pad is (PadelPad), or null: the pad shows it.
func pad_finger() -> Variant:
	var at: Variant = null
	for f: Variant in _runs:   # (its keys: values() would make a new array in each frame)
		if _runs[f][2]:
			at = _runs[f][0]
	return at


## The match is over: its end screen is up, or comes up.
func _over() -> bool:
	return screen == "match" and sim.state == "end"


## A finger (its touch index) or the mouse comes down; on a button and on the end screen, a finger has lifted.
func _press(pos: Vector2, double: bool, finger := MOUSE) -> void:
	hud.hide_turn_hint()
	var id := hud.button_at(pos)
	if not id.is_empty():
		_on_button(id)
		return
	if screen != "match" or not friend.is_empty() or (confirm_leave and Layout.phone):   # (a phone's question covers the match)
		return
	if sim.state == "intro":
		if can_skip_intro():
			sim.skip_intro()
		return
	if sim.state == "end":
		# a phone's result has a button for each thing to do: beside its card only a challenge's end closes, as its one
		# button does, and not while the last rally's taps still come
		if not Layout.phone and sim.state_t > 2.6:
			_end_tap()
		elif Layout.phone and counts() and not has_again() and sim.state_t > PadelPhone.RESULT_AT + PadelPhone.RESULT_IN + 1.0:
			_leave()
		return
	if mode == "demo":
		return
	var i := my_index()
	if mode == "2p":   # whose finger: by the half of the court it came down on, until it lifts
		var c: Variant = view.court_at(pos)
		i = 0 if c == null or (c as Vector2).x < PadelSim.NX else 1
	var now := Time.get_ticks_msec()
	if double or now - _last_press[i] < 300:
		smash(i)
	_last_press[i] = now
	_runs[finger] = [pos, i, hud.pad.has_point(pos)]


func _input(event: InputEvent) -> void:
	# every key belongs to the game while it is open (the office under it must not act on them)
	if event is InputEventKey:
		_key(event)
		get_viewport().set_input_as_handled()


func _key(event: InputEvent) -> void:
	var k := event as InputEventKey
	if k == null or not k.pressed or k.echo:
		return
	var code := k.physical_keycode
	if asks():
		match code:
			KEY_ENTER, KEY_KP_ENTER, KEY_Y:
				_on_button(question().yes[0])
			KEY_ESCAPE, KEY_N:
				_on_button(question().no[0])
		return
	match screen:
		"menu":
			match code:
				KEY_1:
					_on_button("2p")
				KEY_2:
					_on_button("cpu")
				KEY_3:
					_on_button("demo")
				KEY_C:
					if not me_known:
						_on_button("pick_me")
				KEY_O:
					_on_button("pick_vs")
				KEY_T:
					if sells_rackets():
						_on_button("loaners")
				KEY_ESCAPE:
					go_back()
		"pick_me", "pick_vs":
			_picker_key(code)
		"lobby":
			if code == KEY_ESCAPE:
				go_back()
		"match":
			_match_key(code)


## What Esc does, and a phone's button on each screen (PadelPhone): a picker goes back to the menu, a match that is on
## asks first, anything else leaves the game.
func go_back() -> void:
	if screen in ["pick_me", "pick_vs"]:
		show_menu()
	elif screen == "match" and sim.state != "end" and mode != "demo":
		confirm_leave = true
		if not is_live():
			view.take_back()   # the match stops under the dialog: no stroke swings at a ball hanging still
	else:
		_leave()


func _match_key(code: Key) -> void:
	if code == KEY_ESCAPE:
		go_back()
		return
	if sim.state == "intro":
		if code in [KEY_SPACE, KEY_ENTER, KEY_KP_ENTER] and can_skip_intro():
			sim.skip_intro()
		return
	if sim.state == "end":
		if live == null and match_id.is_empty():
			if code == KEY_R:
				start(mode)
			elif code == KEY_M:
				show_menu()
		elif code == KEY_R and has_again() and sim.state_t > 2.6:
			_on_button("again")
		if code in [KEY_ENTER, KEY_KP_ENTER, KEY_SPACE] and sim.state_t > 2.6:
			_end_tap()
		return
	if mode == "2p":
		if code == KEY_SPACE:
			smash(0)
		elif code in [KEY_ENTER, KEY_KP_ENTER]:
			smash(1)
	elif mode != "demo" and code in [KEY_SPACE, KEY_ENTER, KEY_KP_ENTER]:
		smash(my_index())


func _picker_key(code: Key) -> void:
	var n := roster.size()
	if n == 0:
		return
	match code:
		KEY_LEFT:
			_move_pick(-1)
		KEY_RIGHT:
			_move_pick(1)
		KEY_UP:
			_move_pick(-5)
		KEY_DOWN:
			_move_pick(5)
		KEY_ENTER, KEY_KP_ENTER, KEY_SPACE:
			_on_button("pick:%d" % pick_sel)
		KEY_ESCAPE:
			go_back()


## Another page of the picker (a phone's: PadelPhone), `size` people a page: on its first person who can be picked.
func turn_page(by: int, size: int) -> void:
	pick_sel = clampi((floori(float(pick_sel) / size) + by) * size, 0, roster.size() - 1)
	if screen == "pick_vs" and roster[pick_sel] == me_id:
		_move_pick(1)


## Moves the picker's choice (never onto yourself when you pick an opponent; it stays when there is nowhere to go).
func _move_pick(d: int) -> void:
	var n := roster.size()
	var i := pick_sel
	for tries in 3:
		i = clampi(i + d, 0, n - 1)
		if screen == "pick_me" or roster[i] != me_id:
			pick_sel = i
			return


func _on_button(id: String) -> void:
	match id:
		"2p", "cpu", "demo":
			Sfx.play("open")
			start(id)
		"pick_me", "pick_vs":
			screen = id
			pick_sel = maxi(0, roster.find(me_id if id == "pick_me" else vs_id))
			if id == "pick_vs" and roster[pick_sel] == me_id:
				_move_pick(1)
				if roster[pick_sel] == me_id:
					_move_pick(-1)
		"loaners":
			loaners_on = not loaners_on
			_idle_players()
		"back":
			go_back()
		"rematch":
			start(mode)
		"again":
			if has_again() and not again_waits():
				_ask_again()
		"menu":
			show_menu()
		"page:-1", "page:1":
			turn_page(int(id.get_slice(":", 1)), hud.on_phone.page_size)
		"lobby_ai":
			if live != null:
				live.fallback(world_text("You chose %s's AI.", [WorldWords.name_in(String(agent_of(vs_id).name))]))
		"leave_yes":
			confirm_leave = false
			_leave()
		"leave_no":
			confirm_leave = false
		"friend_yes":
			if Time.get_ticks_msec() - _called_ms >= CALL_MS:
				var live_match := String(friend.id)
				friend = {}
				_leave()
				club.play(live_match)
		"friend_no":
			if again_asks():
				club._decline(String(friend.id))
			_later[friend.id] = true
			friend = {}
		"result":
			if sim.state == "end" and sim.state_t > 2.6:
				_end_tap()
		_:
			if id.begins_with("pick:"):
				var i := int(id.get_slice(":", 1))
				if i < 0 or i >= roster.size():
					return
				if screen == "pick_me":
					me_id = roster[i]
					AppSettings.set_value("padel", "me", me_id)
					if vs_id == me_id:
						vs_id = _first_other(me_id)
				else:
					if roster[i] == me_id:
						return
					vs_id = roster[i]
				show_menu()


func _end_tap() -> void:
	if has_again():
		return   # its two buttons do what it offers
	if live == null and match_id.is_empty() and mode != "demo":
		start(mode)
	elif not match_id.is_empty() or live != null:
		_leave()


## The viewer waits in the lobby, and the other has played this match against the computer: it has its result, so nobody
## comes any more.
func too_late(r: Dictionary) -> void:
	var other := WorldWords.name_in(String(agent_of(live.peer).owner))
	var score: Variant = r.get("score")
	var said := [other, score if score is String else ""]
	last_word = world_text("%s beat your AI %s meanwhile.", said) if r.get("winner") == live.peer else \
		world_text("Your AI beat %s %s meanwhile.", said)
	_leave()


func _leave() -> void:
	if live != null:
		live.leave()
	finished.emit()


func can_skip_intro() -> bool:
	return not (live != null and not live.is_host and mode == "live")


# --- the result ----------------------------------------------------------------------------------------------------------

## A challenge's match goes to the office once, from the screen that played it: the computer match (the challenged
## person vs the challenger's agent, a ghost match, a live match that fell back) or the live host.
func _maybe_report() -> void:
	if reported or match_id.is_empty() or sim.winner == 0:
		return
	if mode == "live" and (live == null or not live.is_host):
		return
	if not (mode in ["cpu", "live"]):
		return
	reported = true
	report_state = "sending"
	var w := sim.player_of(sim.winner)
	var how := "live" if mode == "live" else ("ghost" if ghost else "ai")
	var r: Dictionary = await OfficeActions.send("match_result", {"match": match_id, "winner": String(w.agent.get("id", "")),
		"score": sim.score_text(), "mode": how})
	if not is_inside_tree():
		return
	report_state = "sent" if r.get("ok", false) else "refused"
	report_message = String(r.get("message", ""))
	Bench.milestone("padel_result", {"ok": r.get("ok", false), "match": match_id, "score": sim.score_text(), "mode": how})


func result_footer() -> String:
	if mode == "demo":
		return Hebrew.say("Rematch in %d…") % maxi(1, int(ceilf(11.0 - sim.state_t)))
	var again_said := again_words() if has_again() else ""
	if not again_said.is_empty():
		return again_said
	var tap := "" if has_again() else Hebrew.say(" · tap to go back")   # (its buttons: a tap beside them does nothing)
	if live != null and mode == "live" and not live.is_host and live.result().is_empty():   # only the host reports it
		return WorldWords.sentence(Hebrew.say("%s's screen sends the result%s") % [WorldWords.name_in(String(agent_of(left_id()).owner)), tap])
	if not match_id.is_empty():
		return _report_words(world_text("the result is in the office")) + tap
	return Hebrew.say("R rematch · M menu · tap for rematch")


func _report_words(done: String) -> String:
	match report_state:
		"sending":
			return Hebrew.say("sending the result…")
		"refused":
			return WorldWords.sentence(world_text("the office did not take it: ") + world_text(report_message))
	return done


## The badge over the court: the live room, a live match (with what is wrong, while something is; none once it is over:
## the result card has the last word), a ghost match.
func badge_text() -> String:
	if live != null and screen == "lobby":
		return WorldWords.sentence(Hebrew.say("🔴 LIVE ROOM · %s vs %s") % [WorldWords.name_in(String(agent_of(me_id).owner)), WorldWords.name_in(String(agent_of(vs_id).owner))])
	if live != null and mode == "live":
		if live.over():
			return ""
		var t := Hebrew.say("🔴 LIVE vs ") + WorldWords.name_in(String(agent_of(vs_id).owner))
		if not note.is_empty():
			t += " · " + note
		elif live.rtt > PadelLive.SLOW_MS:
			t += Hebrew.say(" · slow connection")
		return WorldWords.sentence(t)
	if ghost and screen == "match":
		return world_text("👻 GHOST MATCH · vs %s's AI · the result counts", [WorldWords.name_in(String(agent_of(vs_id).name))])
	return ""


func intro_line() -> String:
	var a := agent_of(left_id())
	var b := agent_of(right_id())
	if ghost:
		return world_text("👻 GHOST MATCH: you play %s's agent, %s, run by its AI · the result counts", [WorldWords.name_in(String(b.owner)), WorldWords.name_in(String(b.name))])
	match mode:
		"demo":
			return Hebrew.say("AI vs AI demo") + (Hebrew.say(" · with LOANER rackets") if lends() else "")
		"cpu":
			var power := bool(sim.players[0].gear.get("power", false)) if not sim.players.is_empty() else false
			return WorldWords.sentence(Hebrew.say("You are %s: %s") % [WorldWords.name_in(String(a.name)), how_to_play(HintLine.finger(), power)])
	if mode != "2p":
		return WorldWords.sentence(Hebrew.say("You are %s: %s") % [WorldWords.name_in(String(agent_of(me_id).name)), how_to_play(HintLine.finger())])
	var two := [WorldWords.name_in(String(a.name)), WorldWords.name_in(String(b.name))]
	if HintLine.finger():
		return WorldWords.sentence(Hebrew.say("%s on the left, %s on the right: %s") % [two[0], two[1], how_to_play(true)])
	return WorldWords.sentence(Hebrew.say("%s: W A S D + Space · %s: arrows + Enter · Esc leaves") % two)


## How one person plays, in a line: with the keys (and the one that leaves: a computer has no button for it), or with a
## finger.
static func how_to_play(finger: bool, power := false) -> String:
	if finger:
		return Hebrew.say("hold where you want to run, tap twice to smash") + (Hebrew.say(" (the POWER SHOT when ⚡ is lit)") if power else "")
	return Hebrew.say("W A S D / arrows + Space smash") + (Hebrew.say(" (Space fires the POWER SHOT when ⚡ is lit)") if power else "") + Hebrew.say(" · Esc leaves")


func leave_note() -> String:
	if live != null and mode == "live":
		if live.is_host:
			return world_text("Your screen runs this match: no result goes to the office.")
		return WorldWords.sentence(("%s's screen is gone. You can play the match again from the challenge." if live.host_gone() else
			"%s's screen plays on with the computer for you. The result counts.") % WorldWords.name_in(String(agent_of(left_id()).owner)))
	if not match_id.is_empty():
		return "The match is not reported: you can play it again from the challenge."
	return "Nothing counts in practice."


## The game's words for a text: the office's (with its values), or a club's (WorldWords). A name among the values
## comes isolated (WorldWords.name_in), and the text with its values is a sentence (WorldWords.sentence).
func world_text(text: String, args: Array = []) -> String:
	return WorldWords.office_of(text, args) if words.is_empty() else WorldWords.club_of(text, words, args)


func lobby_left() -> float:
	return live.lobby_left() if live != null else 0.0
