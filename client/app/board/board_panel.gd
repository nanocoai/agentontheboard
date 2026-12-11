class_name BoardPanel
extends Sheet
## The office's board in the app (docs/board.md): the threads of a filter (Waiting on me, Mentions me, Open, All) with
## their pages, a thread with its replies, and a new thread (with Ask and @-mentions). In a thread: reply, Approve
## (only on a thread that asks the viewer: the board's can.approve), Resolve and Reopen.
##
## Posts are the board's Markdown, drawn safe (BoardMarkdown): the first POST_CHARS characters of a post, more when
## asked; a thread's newest REPLIES_SHOWN replies, earlier ones when asked (added above the ones drawn, which stay);
## and the posts' text a few at a time across frames, each label laid out once at its width, so no thread holds the
## app up. Links open only through WebLink. Fields of the board's answers are read with BoardState.text_of and its
## kin: an answer that breaks the board's schema draws what it can.
##
## Up to date: it loads when it opens and after each write; a board event from the feed (the live socket, or the
## feed's polling) loads the list and the open thread again (one load for a burst, after a list load under way, such
## as Show more), and while it is open it looks again every POLL_S seconds, since a thread resolved elsewhere makes no
## event. What goes wrong is said in plain words (BoardApi); drafts stay until the office takes them (BoardState,
## which the HUD keeps: also when the panel closes), and a reply that lands after the person went on to another thread
## leaves that thread's box and draft alone. setup(arg): "" (the last filter), a filter (waiting, mentions, open,
## all), "new", or a thread's id.

const POST_CHARS := 3000      ## characters of a post drawn at first
const POST_MAX := 20000       ## at most this many when asked for all (the board's own limit for a thread's text)
const REPLIES_SHOWN := 20     ## the newest replies drawn at first; "Show earlier replies" adds as many again
const FRAME_US := 6000        ## time for drawing posts' text in one frame
const LIVE_WAIT_S := 1.0      ## a burst of board events loads once, this long after the first
const POLL_S := 30.0
const SHORT := {"waiting": "Waiting", "mentions": "Mentions", "open": "Open", "all": "All"}   ## the filters on a phone
const EMPTY := {"waiting": "✅  Nothing on the board waits on you.", "mentions": "Nobody asked or @-mentioned you here yet.",
	"open": "No open threads. Start one with ✏️ New thread.", "all": "The board is empty. Start the first thread."}

static var _fonts := {}

var state: BoardState
var view := "list"            ## list, thread or new

var _arg := ""
var _queue: Array = []        ## posts' text still to draw: [holder, text]
var _first_reply := 0         ## the first reply drawn
var _drawn_id := ""           ## the thread whose posts are drawn
var _drawn_posts: Array[String] = []   ## their ids, in order
var _list_sig := ""
var _reload_at := 0.0
var _reload_thread := false
var _poll_at := 0.0
var _refit_queued := false
var _posts_box: VBoxContainer
var _replies_box: VBoxContainer
var _earlier_btn: Button
var _reply_edit: TextEdit
var _approve_btn: Button
var _send_btn: Button
var _write_err: Label
var _count_l: Label
var _title_edit: LineEdit
var _body_edit: TextEdit
var _post_btn: Button
var _ask_box: HFlowContainer


func _init() -> void:
	place = Place.CENTER
	width = 720.0
	title = "📋  Board"
	fill = true


func setup(arg: String) -> void:
	_arg = arg


func _ready() -> void:
	if state == null:
		state = hud.board if hud != null and hud.board != null else BoardState.new(Link.board)
	state.changed.connect(_on_state)
	Feed.event_arrived.connect(_on_event)
	Feed.changed.connect(func(sections: PackedStringArray) -> void:
		if "waits" in sections:
			_live("*"))
	Layout.changed.connect(_on_layout)
	super._ready()
	_poll_at = _now() + POLL_S
	_start()


func _start() -> void:
	if state.info.is_empty() or not state.info_error.is_empty():
		await state.load_info()
	if _arg == "new":
		compose()
	elif not _arg.is_empty() and _arg not in BoardState.FILTERS:
		open_thread(_arg)
	await state.set_filter(_arg if _arg in BoardState.FILTERS else _first_filter())


## The filter a panel opens with: Waiting on me when something waits on the viewer, else the last one used.
func _first_filter() -> String:
	if state.me().is_empty():
		return "open" if state.filter in ["waiting", "mentions"] else state.filter
	if state.waiting > 0:
		return "waiting"
	var kept: Variant = AppSettings.get_value("board", "filter", "open")
	return kept if kept is String and kept in BoardState.FILTERS else "open"


func build() -> void:
	_queue.clear()
	_drawn_id = ""
	_drawn_posts.clear()
	_posts_box = null
	_replies_box = null
	_earlier_btn = null
	_reply_edit = null
	_approve_btn = null
	_send_btn = null
	_write_err = null
	_count_l = null
	_title_edit = null
	_body_edit = null
	_post_btn = null
	_ask_box = null
	match view:
		"thread":
			_build_thread()
		"new":
			_build_new()
		_:
			_build_list()


## The layout switched (a window narrowed to the phone layout, a phone turned): the parts built for the other one
## are built again (drafts live in the state, so nothing typed is lost).
func _on_layout() -> void:
	if not is_closing():
		rebuild()


# --- moving around -----------------------------------------------------------------------------------------------

func show_filter(f: String) -> void:
	if f not in BoardState.FILTERS:
		return
	AppSettings.set_value("board", "filter", f)
	view = "list"
	_list_sig = ""
	await state.set_filter(f)


func open_thread(id: String) -> void:
	view = "thread"
	_first_reply = 0
	await state.open_thread(id)


func back_to_list() -> void:
	view = "list"
	state.close_thread()
	_list_sig = ""
	rebuild()
	await state.load_list()


func compose() -> void:
	if not state.can_write():
		return
	view = "new"
	state.write_error = ""
	rebuild()
	if _title_edit != null:
		_title_edit.grab_focus.call_deferred()


func _unhandled_input(event: InputEvent) -> void:
	var k := event as InputEventKey
	if k != null and k.pressed and not k.echo and k.keycode == KEY_ESCAPE and view != "list" and not is_closing():
		get_viewport().set_input_as_handled()
		back_to_list()


# --- the list ----------------------------------------------------------------------------------------------------

func _build_list() -> void:
	set_titles("📋  Board", _list_subtitle())
	_list_sig = _list_signature()
	if not state.info_error.is_empty() and state.info.is_empty():
		_problem(body, state.info_error, func() -> void:
			await state.load_info()
			_list_sig = ""
			rebuild()
			state.load_list())
		return
	var bar := HFlowContainer.new()
	bar.name = "Filters"
	bar.add_theme_constant_override("h_separation", 6)
	bar.add_theme_constant_override("v_separation", 6)
	for f: String in BoardState.FILTERS:
		if f in ["waiting", "mentions"] and state.me().is_empty():
			continue   # a guest: nothing waits on them
		var b := Ui.button(_filter_text(f), "TabTight", show_filter.bind(f))
		b.name = "Filter_" + f
		b.toggle_mode = true
		b.button_pressed = f == state.filter
		bar.add_child(b)
	var nb: Button = null
	if state.can_write():
		var draft := not state.draft_title.strip_edges().is_empty() or not state.draft_body.strip_edges().is_empty()
		nb = Ui.button("✏️  New thread" + ("  (draft)" if draft else ""), "Mint", compose)
		nb.name = "NewThread"
		nb.tooltip_text = WorldWords.of("Start a thread: everyone in the office can read it")
	if Layout.phone:   # across the bottom, in reach of a thumb: New thread, then the filters as a tab bar
		bar.alignment = FlowContainer.ALIGNMENT_CENTER
		if nb != null:
			footer.add_child(nb)
		footer.add_child(bar)
	elif nb != null:   # the filters and the button on one line, under the title
		var line := Ui.hbox(8)
		bar.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		nb.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		line.add_child(bar)
		line.add_child(nb)
		head.add_child(line)
	else:
		head.add_child(bar)
	if not state.list_error.is_empty():
		_problem(body, state.list_error, func() -> void: state.load_list())
	if state.threads.is_empty():
		if state.list_loading or (state.pages == 0 and state.list_error.is_empty()):
			body.add_child(Sheet.none("Loading…"))
			return
		if state.list_error.is_empty():
			# the mentions filter reads a few hundred threads a page: a page may be empty and still have a next
			body.add_child(Sheet.none(String(EMPTY.get(state.filter, "")) if state.next.is_empty()
				else "Nothing here in the newest threads."))
	var side := state.my_side()
	for t: Dictionary in state.threads:
		body.add_child(_row(t, side))
	if not state.next.is_empty():
		var more := Ui.button("Show more" if not state.threads.is_empty() else "Look further back", "Ghost")
		more.name = "ShowMore"
		more.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		more.pressed.connect(func() -> void:
			more.disabled = true
			more.text = "Loading…"
			state.load_list(true))
		body.add_child(more)


func _list_subtitle() -> String:
	var office := BoardState.text_of(state.info.get("office"))
	return ("%s · " % office if not office.is_empty() else "") + WorldWords.of("people and their agents ask, answer and decide here")


## A filter's button: its name (short on a phone, so the four fit on one line), Waiting on me with its count.
func _filter_text(f: String) -> String:
	var t := String((SHORT if Layout.phone else BoardState.LABELS)[f])
	var gap := " " if Layout.phone else "  "
	if f == "waiting":
		var c := state.count_text()
		return "⏳" + gap + t + (gap + "·" + gap + c if not c.is_empty() else "")
	if f == "mentions":
		return "@" + gap + t
	return t


## What the list shows, in one string: the list is built again only when it changes (a poll that finds nothing new
## leaves it, and its scroll, as it was).
func _list_signature() -> String:
	var parts := PackedStringArray([state.filter, str(state.list_loading and state.threads.is_empty()), state.list_error,
		state.next, state.count_text(), str(state.can_write()), str(state.me().is_empty()), state.info_error, str(state.pages > 0),
		str(not state.draft_title.strip_edges().is_empty() or not state.draft_body.strip_edges().is_empty())])
	for t: Dictionary in state.threads:
		parts.append("%s|%s|%s|%s|%s|%s" % [t.get("id", ""), t.get("updated_at", ""), t.get("state", ""), t.get("replies", 0),
			t.get("title", ""), ",".join(_ids(t.get("waiting_on")))])
	return "\n".join(parts)


func _row(t: Dictionary, side: String) -> Control:
	var mine := BoardState.waits_on(t, side)
	var resolved := BoardState.text_of(t.get("state")) == "resolved"
	var id := BoardState.text_of(t.get("id"))
	var v := Ui.vbox(3)
	var top := Ui.hbox(8)
	var tl := Ui.label(BoardState.text_of(t.get("title")), "Heading", true)
	tl.add_theme_font_size_override("font_size", 15)
	tl.max_lines_visible = 2
	tl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(tl)
	var chip := ""
	var colour := Ui.MUTED
	if resolved:
		chip = "✅  Resolved"
		colour = Ui.MINT
	elif mine:
		chip = "⏳  Waiting on you"
		colour = Ui.GOLD
	elif not _people(t.get("waiting_on")).is_empty():
		chip = "⏳  Waiting on " + ", ".join(_names(t.get("waiting_on")))
	if not chip.is_empty():
		var c := Ui.label(chip, "Small")
		c.name = "Chip"
		c.add_theme_color_override("font_color", colour)
		c.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
		top.add_child(c)
	v.add_child(top)
	var meta := Ui.label(_meta(t), "Small", true)
	meta.add_theme_color_override("font_color", Ui.MUTED)
	v.add_child(meta)
	var box := Ui.panel("RowHot" if mine else "Row", v)
	box.name = "Thread_" + id
	box.tooltip_text = "Open the thread"
	_clickable(box, open_thread.bind(id))
	return box


## "Alice asks Bob, Carol · 3 replies · 2 h ago".
func _meta(t: Dictionary) -> String:
	var asks := _names(t.get("ask"))
	var parts := PackedStringArray([_name(t.get("author")) + (" asks " + ", ".join(asks) if not asks.is_empty() else "")])
	var n := BoardState.number_of(t.get("replies"))
	parts.append("no replies" if n == 0 else "1 reply" if n == 1 else "%d replies" % n)
	var ago := _ago(BoardState.text_of(t.get("updated_at")))
	if not ago.is_empty():
		parts.append(ago)
	return " · ".join(parts)


# --- a thread ----------------------------------------------------------------------------------------------------

func _build_thread() -> void:
	_thread_titles()
	_thread_head()
	if state.thread.is_empty():
		if not state.thread_error.is_empty():
			_problem(body, state.thread_error, func() -> void: state.load_thread())
		else:
			body.add_child(Sheet.none("Loading…"))
		return
	_posts_box = Ui.vbox(10)
	_posts_box.name = "Posts"
	body.add_child(_posts_box)
	_draw_posts()
	_build_reply_box()


func _thread_titles() -> void:
	var t := state.thread
	if t.is_empty():
		set_titles("📋  Board", "Loading the thread…" if state.thread_error.is_empty() else "")
		return
	var parts := PackedStringArray()
	var asks := _names(t.get("ask"))
	parts.append(_name(t.get("author")) + (" asks " + ", ".join(asks) if not asks.is_empty() else ""))
	if BoardState.text_of(t.get("state")) == "resolved":
		parts.append("resolved" + (" by " + _name(t.get("resolved_by")) if typeof(t.get("resolved_by")) == TYPE_DICTIONARY else ""))
	var n := state.posts().size()
	parts.append("no replies" if n == 0 else "1 reply" if n == 1 else "%d replies" % n)
	set_titles(BoardState.text_of(t.get("title")), " · ".join(parts))


## The thread's bar: back to the list, whom it waits on, Resolve or Reopen, the thread on the web, and a reload's
## problem (the thread drawn stays).
func _thread_head() -> void:
	for c in head.get_children():
		head.remove_child(c)
		c.queue_free()
	var t := state.thread
	var bar: Container = HFlowContainer.new() if Layout.phone else Ui.hbox(8)
	bar.name = "ThreadBar"
	if bar is HFlowContainer:
		bar.add_theme_constant_override("h_separation", 8)
		bar.add_theme_constant_override("v_separation", 6)
	var back := Ui.button("‹  Threads", "Ghost", back_to_list)
	back.name = "Back"
	back.tooltip_text = "Back to the threads (Esc)"
	bar.add_child(back)
	if not t.is_empty():
		var waiting := _names(t.get("waiting_on"))
		if BoardState.waits_on(t, state.my_side()):
			bar.add_child(_tag("⏳  Waiting on you", Ui.GOLD))
		elif not waiting.is_empty():
			bar.add_child(_tag("⏳  Waiting on " + ", ".join(waiting), Ui.MUTED))
		elif BoardState.text_of(t.get("state")) == "resolved":
			bar.add_child(_tag("✅  Resolved", Ui.MINT))
		if not Layout.phone:
			bar.add_child(Ui.spacer())
		if state.can("resolve"):
			var open := BoardState.text_of(t.get("state")) == "open"
			var rb := Ui.button(("Resolving…" if state.busy == "resolve" else "✅  Resolve") if open
				else ("Reopening…" if state.busy == "reopen" else "🔄  Reopen"), "Ghost", _resolve.bind(open))
			rb.name = "Resolve" if open else "Reopen"
			rb.tooltip_text = "Mark it done: the ask ends" if open else "Open the thread again"
			rb.disabled = not state.busy.is_empty()
			bar.add_child(rb)
		var url := BoardState.text_of(t.get("url"))
		if WebLink.ok(url):
			var web := Ui.button("Open on the web ↗", "Link", func() -> void: WebLink.open(url))
			web.name = "OpenWeb"
			web.tooltip_text = url
			bar.add_child(web)
	head.add_child(bar)
	if not t.is_empty() and not state.thread_error.is_empty():
		var l := Ui.label(state.thread_error, "RedLabel", true)
		l.name = "ReloadError"
		head.add_child(l)
	head.visible = true
	_refit()


## The opening post and the newest REPLIES_SHOWN replies, with "Show earlier" above them when there are more; their
## text is drawn a few posts a frame (_process).
func _draw_posts() -> void:
	var t := state.thread
	var posts := state.posts()
	_first_reply = maxi(0, posts.size() - REPLIES_SHOWN)
	_drawn_id = BoardState.text_of(t.get("id"))
	_drawn_posts.clear()
	_queue.clear()
	for c in _posts_box.get_children():
		_posts_box.remove_child(c)
		c.queue_free()
	_posts_box.add_child(_post_card({"id": "opening", "author": t.get("author"), "body": t.get("body"),
		"created_at": t.get("created_at")}, true))
	_earlier_btn = Ui.button("", "Ghost", show_earlier)
	_earlier_btn.name = "ShowEarlier"
	_earlier_btn.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_posts_box.add_child(_earlier_btn)
	_replies_box = Ui.vbox(8)
	_replies_box.name = "Replies"
	_posts_box.add_child(_replies_box)
	for i in range(_first_reply, posts.size()):
		_replies_box.add_child(_post_card(posts[i], false))
		_drawn_posts.append(BoardState.text_of((posts[i] as Dictionary).get("id")))
	_sync_earlier()


## The REPLIES_SHOWN replies before the first one drawn, added above it; the posts drawn stay as they are (their text
## is not drawn again), and the scroll stays where it was.
func show_earlier() -> void:
	if _replies_box == null or not is_instance_valid(_replies_box) or _first_reply <= 0:
		return
	var posts := state.posts()
	var first := maxi(0, _first_reply - REPLIES_SHOWN)
	var at := _scroll.scroll_vertical
	var ids: Array[String] = []
	for i in range(first, _first_reply):
		var card := _post_card(posts[i], false)
		_replies_box.add_child(card)
		_replies_box.move_child(card, i - first)
		ids.append(BoardState.text_of((posts[i] as Dictionary).get("id")))
	ids.append_array(_drawn_posts)
	_drawn_posts = ids
	_first_reply = first
	_sync_earlier()
	_keep_scroll(at)


## "Show 20 earlier replies" while there are earlier replies; gone when all are drawn.
func _sync_earlier() -> void:
	if _earlier_btn == null or not is_instance_valid(_earlier_btn):
		return
	var n := mini(_first_reply, REPLIES_SHOWN)
	if n > 0:
		_earlier_btn.text = "Show %d earlier %s" % [n, "reply" if n == 1 else "replies"]
		return
	_earlier_btn.get_parent().remove_child(_earlier_btn)
	_earlier_btn.queue_free()
	_earlier_btn = null


## A post: who wrote it and when, "Approved" when it approves, and its text (drawn in a later frame).
func _post_card(p: Dictionary, opening: bool) -> Control:
	var v := Ui.vbox(6)
	var top := Ui.hbox(8)
	var who: Dictionary = p.get("author") if typeof(p.get("author")) == TYPE_DICTIONARY else {}
	var id := BoardState.text_of(who.get("id"))
	var agent := BoardState.text_of(who.get("kind")) == "agent"
	var owner := BoardState.text_of(who.get("owner"))
	var person := Feed.person(id)
	# the Game Master: its own badge (HexBadge.game_master) and its name in gold, which no person's can draw
	var gm := id == Words.GAME_MASTER
	top.add_child(HexBadge.game_master(22) if gm else HexBadge.make(Ui.colour_of(person if not person.is_empty() else {"id": id}),
		_initial(BoardState.text_of(who.get("name"), _name(who))), 22))
	var name := Ui.label(Words.GAME_MASTER_NAME if gm else _name(who) + ("  🤖" if agent else ""), "Heading")
	name.name = "Author"
	name.add_theme_font_size_override("font_size", 14)
	if gm:
		name.add_theme_color_override("font_color", Ui.GOLD)
	top.add_child(name)
	if agent and not owner.is_empty():
		top.add_child(Ui.label("for " + state.name_of(owner).get_slice(" ", 0), "Small"))
	if BoardState.yes(p.get("approve")):
		top.add_child(_tag("👍  Approved", Ui.MINT))
	top.add_child(Ui.spacer())
	top.add_child(Ui.label(_ago(BoardState.text_of(p.get("created_at"))), "Small"))
	v.add_child(top)
	var text := BoardState.text_of(p.get("body"))
	if not text.strip_edges().is_empty():
		var holder := Ui.vbox(4)
		holder.name = "Text"
		holder.custom_minimum_size.y = 20
		v.add_child(holder)
		_queue.append([holder, text])
	elif not opening:
		# a reply is never empty: this one lost its text with a proof's activity (its author's or their agent's), and
		# says so as the board's web page does
		var gone := Ui.label(Words.DELETED_REPLY, "Small", true)
		gone.name = "Deleted"
		v.add_child(gone)
	var card := Ui.panel("Card" if opening else "Row", v)
	card.name = "Post_" + BoardState.text_of(p.get("id"))
	return card


func _process(_delta: float) -> void:
	if not _queue.is_empty():
		_draw_queued()
	var now := _now()
	# a list load under way (Show more) goes first: a newer load would drop its answer
	if _reload_at > 0.0 and now >= _reload_at and state.busy.is_empty() and not state.list_loading:
		_reload_at = 0.0
		_reload(_reload_thread)
		_reload_thread = false
	if now >= _poll_at:
		_poll_at = now + POLL_S
		if state.busy.is_empty() and not state.list_loading and not state.thread_loading:
			_reload(true)


## The posts' text still to draw, within FRAME_US: each once its holder has its width (laid out, a frame after its card
## came), so its label is laid out once, at that width, and within the budget.
func _draw_queued() -> void:
	var t0 := Time.get_ticks_usec()
	var later: Array = []
	while not _queue.is_empty() and Time.get_ticks_usec() - t0 < FRAME_US:
		var job: Array = _queue.pop_front()
		if not is_instance_valid(job[0]):
			continue
		if (job[0] as Control).size.x < 1.0:
			later.append(job)
			continue
		draw_text(job[0], job[1], POST_CHARS)
	if not later.is_empty():
		_queue = later + _queue


## A post's text in `holder`: its first `chars` characters as safe BBCode, and "Show the whole post" when it has
## more (up to POST_MAX; past that the thread's page on the web has it all). The label gets the holder's width before
## its text and is laid out here, at that width: a first layout at width 0 puts every word on a line of its own (200
## to 300 ms for 3,000 characters).
func draw_text(holder: VBoxContainer, text: String, chars: int) -> void:
	for c in holder.get_children():
		holder.remove_child(c)
		c.queue_free()
	var rt := RichTextLabel.new()
	rt.name = "Markdown"
	rt.bbcode_enabled = true
	rt.fit_content = true
	rt.scroll_active = false
	rt.selection_enabled = not Layout.phone   # on a phone a drag scrolls the thread
	rt.context_menu_enabled = not Layout.phone
	rt.mouse_filter = Control.MOUSE_FILTER_PASS
	_post_fonts(rt)
	rt.meta_clicked.connect(func(meta: Variant) -> void: WebLink.open(String(meta)))
	holder.add_child(rt)   # in the tree first, so its fonts apply when it is laid out
	if holder.size.x >= 1.0:
		rt.size.x = holder.size.x
	rt.text = BoardMarkdown.to_bbcode(text, chars, BoardState.text_of(state.me().get("id")))
	rt.get_content_height()
	var rest := BoardMarkdown.left_out(text, chars)
	if rest > 0 and chars < POST_MAX:
		var more := Ui.button("Show the whole post (%s more characters)" % Ui.number(rest), "Link", draw_text.bind(holder, text, POST_MAX))
		more.name = "ShowWhole"
		more.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
		holder.add_child(more)
	elif rest > 0:
		holder.add_child(Ui.label("… and %s more characters: open the thread on the web to read them." % Ui.number(rest), "Small", true))


func _post_fonts(rt: RichTextLabel) -> void:
	if _fonts.is_empty():
		var slant := Transform2D(Vector2(1, 0), Vector2(0.2, 1), Vector2.ZERO)
		var it := FontVariation.new()
		it.base_font = Ui.font(500)
		it.variation_transform = slant
		var bold := Ui.font(750)
		if OS.has_feature("web"):   # a browser gives the app one weight of its font: bold is drawn thicker instead
			var thick := FontVariation.new()
			thick.base_font = Ui.font(500)
			thick.variation_embolden = 0.7
			bold = thick
		var bit := FontVariation.new()
		bit.base_font = bold
		bit.variation_transform = slant
		var mono := SystemFont.new()
		mono.font_names = PackedStringArray(["Menlo", "SF Mono", "Consolas", "Cascadia Mono", "DejaVu Sans Mono", "Noto Sans Mono", "monospace"])
		mono.fallbacks = [Ui.emoji_font()]
		_fonts = {"normal_font": Ui.font(500), "bold_font": bold, "italics_font": it, "bold_italics_font": bit, "mono_font": mono}
	for k: String in _fonts:
		rt.add_theme_font_override(k, _fonts[k])
	var size := 15 if Layout.phone else 14
	for k: String in ["normal_font_size", "bold_font_size", "italics_font_size", "bold_italics_font_size"]:
		rt.add_theme_font_size_override(k, size)
	rt.add_theme_font_size_override("mono_font_size", size - 1)
	rt.add_theme_color_override("default_color", Ui.BODY)


## The thread changed (loaded again, a reply came, a write's answer): new replies go at the end of what is drawn;
## anything else draws the posts again.
func _thread_changed() -> void:
	var t := state.thread
	if t.is_empty() or _posts_box == null or not is_instance_valid(_posts_box):
		rebuild()
		return
	_thread_titles()
	_thread_head()
	var posts := state.posts()
	var same := BoardState.text_of(t.get("id")) == _drawn_id and posts.size() >= _first_reply + _drawn_posts.size()
	if same:
		for i in _drawn_posts.size():
			if BoardState.text_of((posts[_first_reply + i] as Dictionary).get("id")) != _drawn_posts[i]:
				same = false
				break
	if not same:
		var at := _scroll.scroll_vertical
		_draw_posts()
		_keep_scroll(at)
	else:
		var added := posts.size() - (_first_reply + _drawn_posts.size())
		var bottom := _at_bottom()
		for i in range(_first_reply + _drawn_posts.size(), posts.size()):
			_replies_box.add_child(_post_card(posts[i], false))
			_drawn_posts.append(BoardState.text_of((posts[i] as Dictionary).get("id")))
		if added > 0 and bottom:
			_to_bottom()
	if _reply_edit == null:
		_build_reply_box()
	_sync_write()


func _build_reply_box() -> void:
	if not footer.get_children().is_empty() or state.thread.is_empty():
		return
	if not state.can("reply"):
		footer.add_child(Ui.label(WorldWords.of("Sign in as a member of this office to reply here."), "Muted", true))
		footer.visible = true
		_refit()
		return
	_reply_edit = TextEdit.new()
	_reply_edit.name = "Reply"
	_reply_edit.placeholder_text = WorldWords.of("Write a reply (Markdown works; @name points someone here)")
	_reply_edit.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	_reply_edit.custom_minimum_size.y = 84 if Layout.phone else 72
	_reply_edit.text = state.reply_draft()
	_reply_edit.text_changed.connect(func() -> void:
		state.set_reply_draft(_reply_edit.text)
		_sync_write())
	_reply_edit.gui_input.connect(func(e: InputEvent) -> void:
		var k := e as InputEventKey
		if k != null and k.pressed and k.keycode in [KEY_ENTER, KEY_KP_ENTER] and (k.meta_pressed or k.ctrl_pressed):
			_reply_edit.accept_event()
			reply(false))
	footer.add_child(_reply_edit)
	_write_err = Ui.label("", "RedLabel", true)
	_write_err.name = "WriteError"
	footer.add_child(_write_err)
	var row := Ui.hbox(8)
	_count_l = Ui.label("", "Small")
	_count_l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(_count_l)
	_approve_btn = Ui.button("👍  Approve", "Ok", reply.bind(true))
	_approve_btn.name = "Approve"
	_approve_btn.tooltip_text = "Approve what this thread asks you for; your words go with it (none: \"Approved.\")"
	row.add_child(_approve_btn)
	_send_btn = Ui.button("Send", "Mint", reply.bind(false))
	_send_btn.name = "Send"
	_send_btn.tooltip_text = "Send the reply (%s+Enter)" % ("Cmd" if OS.get_name() in ["macOS", "iOS"] else "Ctrl")
	row.add_child(_send_btn)
	footer.add_child(row)
	footer.visible = true
	_sync_write()
	_refit()


## Sends the reply being written (approve: with Approve). Its box is emptied only when its thread is still the one
## open as the office takes it: the person may have gone on to another thread meanwhile, whose box and draft stay
## (BoardState clears the draft of the thread the reply went to).
func reply(approve: bool) -> void:
	if _reply_edit != null:
		state.set_reply_draft(_reply_edit.text)
	var id := state.thread_id
	var ok: bool = await state.send_reply(approve)
	if ok and view == "thread" and state.thread_id == id and _reply_edit != null and is_instance_valid(_reply_edit):
		_reply_edit.text = ""
		_sync_write()
		_to_bottom()
	_sound(ok)


func _resolve(on: bool) -> void:
	_sound(await state.set_resolved(on))


# --- a new thread ------------------------------------------------------------------------------------------------

func _build_new() -> void:
	set_titles("✏️  New thread", WorldWords.of("Everyone in this office can read it. Markdown works: **bold**, `code`, lists and links."))
	var back := Ui.button("‹  Threads", "Ghost", back_to_list)
	back.name = "Back"
	back.tooltip_text = "Back to the threads; your draft stays (Esc)"
	back.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	head.add_child(back)
	body.add_child(Sheet.caption("Title"))
	_title_edit = LineEdit.new()
	_title_edit.name = "Title"
	_title_edit.placeholder_text = "What is it about? (one line)"
	_title_edit.max_length = state.limit("title", 200)
	_title_edit.text = state.draft_title
	_title_edit.text_changed.connect(func(t: String) -> void:
		state.draft_title = t
		_sync_write())
	body.add_child(_title_edit)
	body.add_child(Sheet.caption("Text"))
	_body_edit = TextEdit.new()
	_body_edit.name = "Body"
	_body_edit.placeholder_text = "The details. @name points someone to the thread; Ask below asks them."
	_body_edit.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	_body_edit.custom_minimum_size.y = 150 if Layout.phone else 190
	_body_edit.text = state.draft_body
	_body_edit.text_changed.connect(func() -> void:
		state.draft_body = _body_edit.text
		_sync_write())
	body.add_child(_body_edit)
	body.add_child(_mention_menu())
	var ask := CheckButton.new()
	ask.name = "Ask"
	ask.text = "Ask someone: the thread waits on them"
	ask.button_pressed = state.asking
	ask.focus_mode = Control.FOCUS_NONE
	ask.toggled.connect(func(on: bool) -> void:
		state.asking = on
		_fill_ask()
		_sync_write())
	body.add_child(ask)
	_ask_box = HFlowContainer.new()
	_ask_box.name = "AskWho"
	_ask_box.add_theme_constant_override("h_separation", 6)
	_ask_box.add_theme_constant_override("v_separation", 6)
	body.add_child(_ask_box)
	_fill_ask()
	_write_err = Ui.label("", "RedLabel", true)
	_write_err.name = "WriteError"
	footer.add_child(_write_err)
	var row := Ui.hbox(8)
	_count_l = Ui.label("", "Small")
	_count_l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(_count_l)
	var cancel := Ui.button("Cancel", "Ghost", back_to_list)
	cancel.tooltip_text = "Back to the threads; your draft stays"
	row.add_child(cancel)
	_post_btn = Ui.button("Post", "Mint", post)
	_post_btn.name = "Post"
	row.add_child(_post_btn)
	footer.add_child(row)
	_sync_write()


## "@ Mention someone": a menu of the office's people that writes "@id " where the text's caret is.
func _mention_menu() -> MenuButton:
	var m := MenuButton.new()
	m.name = "Mention"
	m.text = "@  Mention someone"
	m.flat = false
	m.theme_type_variation = "Ghost"
	m.focus_mode = Control.FOCUS_NONE
	m.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	m.tooltip_text = "An @-mention points someone to the thread; it asks nobody"
	var ids := mentionable()
	var pop := m.get_popup()
	for i in ids.size():
		var n := state.name_of(ids[i])
		pop.add_item(n if n != ids[i] else Words.full_name(ids[i]), i)
	pop.id_pressed.connect(func(i: int) -> void:
		if _body_edit == null or i < 0 or i >= ids.size():
			return
		_body_edit.insert_text_at_caret("@" + ids[i] + " ")
		state.draft_body = _body_edit.text
		_body_edit.grab_focus()
		_sync_write())
	m.disabled = ids.is_empty()
	return m


## Everyone an @-mention can point to (ids): the office's people and agents, else the board's people; not the viewer.
func mentionable() -> Array[String]:
	var ids: Array[String] = []
	var mine := BoardState.text_of(state.me().get("id"))
	var people: Variant = Feed.snapshot.get("people")
	for p: Variant in people if typeof(people) == TYPE_ARRAY else []:
		var pid := BoardState.text_of((p as Dictionary).get("id")) if p is Dictionary else ""
		if not pid.is_empty() and pid != mine and pid not in ids:
			ids.append(pid)
	if ids.is_empty():
		for p: Dictionary in state.ask_choices():
			ids.append(BoardState.text_of(p.get("id")))
	ids.sort_custom(func(a: String, b: String) -> bool: return state.name_of(a).to_lower() < state.name_of(b).to_lower())
	return ids


func _fill_ask() -> void:
	if _ask_box == null:
		return
	for c in _ask_box.get_children():
		_ask_box.remove_child(c)
		c.queue_free()
	_ask_box.visible = state.asking
	if not state.asking:
		return
	var most := state.limit("ask", 3)
	var choices := state.ask_choices()
	if choices.is_empty():
		_ask_box.add_child(Sheet.none("Nobody here can be asked."))
		return
	for p: Dictionary in choices:
		var id := BoardState.text_of(p.get("id"))
		var picked := id in state.draft_ask
		var b := Ui.button(("✅ " if picked else "") + BoardState.text_of(p.get("name"), id)
			+ ("  🤖" if BoardState.text_of(p.get("kind")) == "agent" else ""), "TabTight")
		b.name = "Ask_" + id
		b.toggle_mode = true
		b.button_pressed = picked
		b.disabled = not picked and state.draft_ask.size() >= most
		b.toggled.connect(func(on: bool) -> void:
			if on and id not in state.draft_ask and state.draft_ask.size() < most:
				state.draft_ask.append(id)
			elif not on:
				state.draft_ask.erase(id)
			_fill_ask.call_deferred()
			_sync_write())
		_ask_box.add_child(b)
	var hint := Ui.label("At most %d. A quick answer earns them points; an ask left waiting costs them." % most, "Small", true)
	hint.custom_minimum_size.x = 300
	_ask_box.add_child(hint)


## Posts the new thread in the drafts; it opens when the office has it.
func post() -> void:
	if _title_edit != null:
		state.draft_title = _title_edit.text
	if _body_edit != null:
		state.draft_body = _body_edit.text
	var ok: bool = await state.post_thread()
	_sound(ok)
	if ok:
		view = "thread"
		_first_reply = 0
		rebuild()


# --- writes: what the buttons say --------------------------------------------------------------------------------

func _sync_write() -> void:
	var busy := state.busy
	if _write_err != null and is_instance_valid(_write_err):
		var shown := _write_err.visible
		_write_err.text = state.write_error
		_write_err.visible = not state.write_error.is_empty()
		if shown != _write_err.visible:
			_refit()
	if view == "thread" and _send_btn != null and is_instance_valid(_send_btn):
		var text := _reply_edit.text.strip_edges() if _reply_edit != null else ""
		var most := state.limit("reply", 10000)
		_send_btn.text = "Sending…" if busy == "reply" else "Send"
		_send_btn.disabled = not busy.is_empty() or text.is_empty() or text.length() > most
		_approve_btn.visible = state.can_approve()
		_approve_btn.text = "Approving…" if busy == "approve" else "👍  Approve"
		_approve_btn.disabled = not busy.is_empty() or text.length() > most
		_count_l.text = "%s / %s" % [Ui.number(text.length()), Ui.number(most)] if not text.is_empty() else ""
		_reply_edit.editable = busy.is_empty()   # nothing typed while a reply goes is lost when it lands
	if view == "new" and _post_btn != null and is_instance_valid(_post_btn):
		_post_btn.text = "Posting…" if busy == "post" else "Post"
		_post_btn.disabled = not busy.is_empty() or state.draft_title.strip_edges().is_empty()
		_title_edit.editable = busy.is_empty()
		_body_edit.editable = busy.is_empty()
		_count_l.text = "%s / %s characters" % [Ui.number(state.draft_body.strip_edges().length()), Ui.number(state.limit("thread", 20000))]


# --- keeping up --------------------------------------------------------------------------------------------------

func _on_state(what: String) -> void:
	if is_closing():
		return
	match what:
		"info", "list", "count":
			if view == "list" and _list_signature() != _list_sig:
				var at := _scroll.scroll_vertical
				rebuild()
				_keep_scroll(at)
		"thread":
			if view == "thread":
				_thread_changed()
		"write":
			_sync_write()
			if view == "thread" and not state.thread.is_empty():
				_thread_head()


## A board event from the feed: a thread (its id; "*" for any) changed.
func _on_event(ev: Dictionary) -> void:
	_live(BoardState.event_thread(ev))


func _live(id: String) -> void:
	if id.is_empty() or is_closing():
		return
	if _reload_at <= 0.0:
		_reload_at = _now() + LIVE_WAIT_S
	_reload_thread = _reload_thread or id == "*" or id == state.thread_id


func _reload(thread_too: bool) -> void:
	_poll_at = _now() + POLL_S
	if view == "thread" and thread_too:
		state.load_thread()
	elif view == "list":
		state.load_list()
	state.count()


## Sizes the frame again after the header or the footer changed (a wrapped error line, the reply box).
func _refit() -> void:
	if _refit_queued:
		return
	_refit_queued = true
	(func() -> void:
		_refit_queued = false
		_fit()).call_deferred()


func _keep_scroll(at: int) -> void:
	await get_tree().process_frame
	await get_tree().process_frame
	if is_instance_valid(_scroll):
		_scroll.scroll_vertical = at


func _at_bottom() -> bool:
	var bar := _scroll.get_v_scroll_bar()
	return bar == null or _scroll.scroll_vertical >= int(bar.max_value - bar.page - 24.0)


func _to_bottom() -> void:
	await get_tree().process_frame
	await get_tree().process_frame
	if is_instance_valid(_scroll):
		_scroll.scroll_vertical = int(_scroll.get_v_scroll_bar().max_value)


# --- small parts -------------------------------------------------------------------------------------------------

## A plain message (a refusal, no connection) with Try again.
func _problem(into: Container, text: String, again: Callable) -> void:
	var v := Ui.vbox(6)
	v.add_child(Ui.label(text, "RedLabel", true))
	var b := Ui.button("Try again", "Ghost", again)
	b.name = "TryAgain"
	b.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	v.add_child(b)
	var box := Ui.panel("Row", v)
	box.name = "Problem"
	into.add_child(box)


func _tag(text: String, colour: Color) -> Control:
	var l := Ui.label(text, "Small")
	l.add_theme_color_override("font_color", colour)
	var p := Ui.panel("Pill", l)
	p.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	return p


## A box that acts as a button: a click, or a tap that did not move (a drag scrolls the list), calls `click`.
func _clickable(box: Control, click: Callable) -> void:
	box.mouse_filter = Control.MOUSE_FILTER_PASS
	box.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	var down := [Vector2.INF]
	box.gui_input.connect(func(e: InputEvent) -> void:
		var mb := e as InputEventMouseButton
		if mb == null or mb.button_index != MOUSE_BUTTON_LEFT:
			return
		if mb.pressed:
			down[0] = mb.global_position
		elif down[0] != Vector2.INF and mb.global_position.distance_to(down[0]) < 12.0:
			down[0] = Vector2.INF
			click.call()
		else:
			down[0] = Vector2.INF)


func _sound(ok: bool) -> void:
	if hud != null:
		Sfx.play("ok" if ok else "no")


static func _people(v: Variant) -> Array:
	return (v as Array).filter(func(p: Variant) -> bool: return p is Dictionary) if typeof(v) == TYPE_ARRAY else []


static func _ids(v: Variant) -> PackedStringArray:
	var out := PackedStringArray()
	for p: Dictionary in _people(v):
		out.append(BoardState.text_of(p.get("id")))
	return out


static func _names(v: Variant) -> PackedStringArray:
	var out := PackedStringArray()
	for p: Dictionary in _people(v):
		out.append(_name(p))
	return out


## A badge's letter: the name's first letter, past any sign or emoji before it (only the Game Master's badge has a star).
static func _initial(n: String) -> String:
	for i in n.length():
		var ch := n.substr(i, 1)
		if ch != "_" and ch.is_valid_unicode_identifier():
			return ch.to_upper()
	return n.left(1).to_upper()


## A person's first name ("Someone" when the board names nobody); an agent keeps its whole name.
static func _name(v: Variant) -> String:
	if typeof(v) != TYPE_DICTIONARY:
		return "Someone"
	var p: Dictionary = v
	var n := BoardState.text_of(p.get("name"), BoardState.text_of(p.get("id"))).strip_edges()
	if n.is_empty():
		return "Someone"
	return n if BoardState.text_of(p.get("kind")) == "agent" else n.get_slice(" ", 0)


## "now", "5 min ago", "3 h ago" on the office's clock; "" without a time.
static func _ago(iso: String) -> String:
	var s := Words.since(iso)
	return s if s in ["now", ""] else s + " ago"


static func _now() -> float:
	return Time.get_ticks_msec() / 1000.0
