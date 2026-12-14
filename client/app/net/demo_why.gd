class_name DemoWhy
extends RefCounted
## The demo office's Ask why: an answer to a question about the asker's own score, made from what the demo feed holds
## (its events, the asker's lines, the office's rules) in an office server's words (server/src/rules/why.ts). The
## demo has no rules engine: an item that did not pay is explained from the event and the rule alone.

const MAX_CHARS := 900
const WINDOW_DAYS := 7
## What a rule's event is, in plain words; and many of them.
const ON_WORDS := {
	"merged": "a merged pull request", "approved": "an approval", "changes_requested": "a review that asks for changes",
	"fast_answer": "a fast answer to someone's ask", "task_done": "a finished board task", "doc_posted": "a posted doc",
	"design_approved": "an approved design", "fix_shipped": "a shipped customer fix", "post": "a post",
}
const ON_MANY := {
	"merged": "merged pull requests", "approved": "approvals", "changes_requested": "reviews that ask for changes",
	"fast_answer": "fast answers", "task_done": "finished tasks", "doc_posted": "posted docs",
	"design_approved": "approved designs", "fix_shipped": "shipped customer fixes", "post": "posts",
}
const TOPICS := [["merg|pull request|\\bpr\\b", "merged"], ["approv|review", "approved"],
	["answer|fast|reply|replied", "fast_answer"], ["task|ticket|card", "task_done"], ["\\bdoc|document", "doc_posted"],
	["design", "design_approved"]]
const MONTHS := ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


static func answer(me: String, question: String) -> String:
	var q := question.to_lower()
	var s := Feed.score(me)
	var rules: Array = (Feed.office().get("rules", {}) as Dictionary).get("earn", [])
	var out := PackedStringArray()
	# 1. what the question names: "#123", "web#123", a pull request or issue URL
	var named := PackedStringArray()
	var re := RegEx.create_from_string("(?:([\\w.-]+(?:/[\\w.-]+)?)?#|/(?:pull|issues|merge_requests)/)(\\d+)")
	for m in re.search_all(question):
		var k := (m.get_string(1) + "#" if not m.get_string(1).is_empty() else "#") + m.get_string(2)
		if not named.has(k):
			named.append(k)
	if not named.is_empty():
		var evs := Feed.events().filter(func(e: Dictionary) -> bool: return _matches(e, named))
		evs.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return String(a.get("at", "")) > String(b.get("at", "")))
		for e: Dictionary in evs:
			var line := _explain(me, e, rules)
			if out.size() < 3 and not out.has(line):
				out.append(line)
		if out.is_empty():
			out.append("I found nothing about %s in the work the office has read lately. Work pays only when one of the office's sources reports it, and only for the last %d days."
				% [", ".join(named), WINDOW_DAYS])
	# 2. what the question is about, when it names nothing
	if out.is_empty():
		if _has(q, "wait|penalt|minus|lost|lose|losing|negative|−|-\\d"):
			out.append(_waits(s))
		elif _has(q, "coin|spent|spend|buy|bought|shop|gift|wallet"):
			out.append("You have %d coins: your %d XP plus %d coins from gifts, minus %d spent in the shop. Spending never lowers your XP or your level."
				% [int(s.get("coins", 0)), int(s.get("xp", 0)), int(s.get("gifts", 0)), int(s.get("spent", 0))])
		elif _has(q, "level|xp\\b|next"):
			var lv: Dictionary = s.get("level", {})
			var xp := int(s.get("xp", 0))
			var line := "You have %d XP: level %d, %s." % [xp, int(lv.get("n", 1)), WorldWords.name_in(String(lv.get("name", "")))]
			if lv.get("next_xp") != null:
				line += " The next level is at %d XP (%d to go)." % [int(lv["next_xp"]), int(lv["next_xp"]) - xp]
			else:
				line += " That is the top level."
			out.append(line)
		else:
			var topic := ""
			for t: Array in TOPICS:
				if _has(q, t[0]):
					topic = t[1]
					break
			var n := 0
			for r: Dictionary in rules:
				if topic.is_empty() or String(r.get("on", "")) != topic or n >= 2:
					continue
				n += 1
				var mine := (s.get("history", []) as Array).filter(func(h: Dictionary) -> bool:
					return String(h.get("rule", "")) == String(r.get("id", "")))
				out.append(_rule_words(r) + (" You got it %d time%s lately, the last on %s." % [mine.size(),
					"s" if mine.size() > 1 else "", _day(String(mine[0].get("at", "")))] if not mine.is_empty()
					else " You have no line for it lately."))
	# 3. else: a short summary of the week
	if out.is_empty():
		var ids := {}
		for r: Dictionary in rules:
			ids[String(r.get("id", ""))] = String(r.get("on", ""))
		var since := Feed.now() - WINDOW_DAYS * 86400.0
		var by := {}
		var total := 0
		for h: Dictionary in s.get("history", []):
			var xp := int(h.get("xp", 0))
			var rule := String(h.get("rule", ""))
			if h.get("open", false) or xp <= 0 or not ids.has(rule) or Feed.parse_time(String(h.get("at", ""))) < since:
				continue
			by[rule] = int(by.get(rule, 0)) + xp
			total += xp
		var keys := by.keys()
		keys.sort_custom(func(a: String, b: String) -> bool: return int(by[a]) > int(by[b]))
		var top := PackedStringArray()
		for k: String in keys.slice(0, 3):
			top.append("%d XP from %s" % [int(by[k]), String(ON_MANY.get(ids[k], k.replace("_", " ")))])
		out.append("In the last %d days you earned %d XP%s, and waiting cost you %d XP this season." % [WINDOW_DAYS, total,
			(" (%s)" % ", ".join(top)) if not top.is_empty() else "", int(s.get("penalties", 0))])
		out.append("Name one pull request or task (for example #123) and I will say what it paid, or why it did not.")
	var text := "\n\n".join(out)
	return text.left(MAX_CHARS - 1).strip_edges() + "…" if text.length() > MAX_CHARS else text


static func _matches(e: Dictionary, named: PackedStringArray) -> bool:
	var subj: Dictionary = e.get("subject", {}) if e.get("subject") is Dictionary else {}
	var ref := String(subj.get("ref", "")).to_lower()
	var url := String(subj.get("url", "")).to_lower()
	var num := RegEx.create_from_string("/(pull|issues|merge_requests)/(\\d+)$").search(url)
	for n in named:
		var k := n.to_lower()
		if k.begins_with("#"):
			if ref.ends_with(k) or (num != null and num.get_string(2) == k.substr(1)):
				return true
		elif ref == k or ref.ends_with("/" + k):
			return true
	return false


## One event: what it paid the asker, or whose it was.
static func _explain(me: String, e: Dictionary, rules: Array) -> String:
	var subj: Dictionary = e.get("subject", {}) if e.get("subject") is Dictionary else {}
	var what := "A private item"
	if not subj.get("redacted", false):
		what = (String(subj.get("ref", "")) + (" (%s)" % subj["title"] if subj.has("title") else "")).strip_edges()
		if what.is_empty():
			what = "It"
	var kind := String(e.get("kind", ""))
	var words := String(ON_WORDS.get(kind, kind.replace("_", " ")))
	var day := _day(String(e.get("at", "")))
	var rule: Dictionary = {}
	for r: Dictionary in rules:
		if String(r.get("on", "")) == kind:
			rule = r
			break
	if rule.is_empty():
		return "%s: nothing in this office's rules pays for %ss." % [what, words]
	var sc: Dictionary = e.get("score", {}) if e.get("score") is Dictionary else {}
	var who := String(sc.get("person", ""))
	var part := ""
	if who == me:
		part = "it paid you +%d XP on %s." % [int(sc.get("xp", 0)), day]
	elif not who.is_empty():
		part = "it paid %s, not you (the rule pays %s)." % [WorldWords.name_in(Words.name_of(who)),
			"the work's author" if String(rule.get("to", "")) == "author" else "the person who did it"]
	else:
		part = "it did not pay. The demo office cannot check why; an office server answers from its rules."
	return "%s, %s. %s: %s" % [what, day, _cap(words), part]


static func _waits(s: Dictionary) -> String:
	var W: Dictionary = (Feed.office().get("rules", {}) as Dictionary).get("waits", {})
	var open := (s.get("history", []) as Array).filter(func(h: Dictionary) -> bool:
		return h.get("open", false) and int(h.get("xp", 0)) < 0)
	var cost := 0
	for h: Dictionary in open:
		cost -= int(h.get("xp", 0))
	return "Keeping someone waiting costs %d XP an hour after %d free %shours, at most %d a wait (%d when %d or more people were asked)." % [
		int(W.get("per_hour", 1)), int(W.get("grace_hours", 4)), "work " if String(W.get("clock", "")) == "work_hours" else "",
		int(W.get("cap", 6)), int(W.get("cap_shared", 3)), int(W.get("shared_from", 2))] \
		+ (" Right now %d open wait%s you %d XP; answering stops it." % [open.size(), "s cost" if open.size() > 1 else " costs", cost]
			if not open.is_empty() else " Nobody is waiting on you right now in a way that costs.")


## A rule in plain words: what pays, whom, how much, and its limits (the feed's form of the rule).
static func _rule_words(r: Dictionary) -> String:
	var on := String(r.get("on", ""))
	var amount := "the points its source states" if r.get("variable", false) else "+%d XP" % int(r.get("xp", 0))
	if int(r.get("coins", 0)) > 0:
		amount += " and +%d coins" % int(r["coins"])
	var limits := PackedStringArray()
	if r.get("not_self", false):
		limits.append("not for your own work")
	if int(r.get("max_per_day", 0)) > 0:
		limits.append("at most %d a day" % int(r["max_per_day"]))
	return "%s pays %s %s%s." % [_cap(String(ON_WORDS.get(on, on.replace("_", " ")))),
		"the work's author" if String(r.get("to", "")) == "author" else "the person who did it", amount,
		(" (%s)" % ", ".join(limits)) if not limits.is_empty() else ""]


## "7 Jan", in the office's time.
static func _day(iso: String) -> String:
	var t := Feed.parse_time(iso)
	if t <= 0.0:
		return "an unknown day"
	var d := Time.get_datetime_dict_from_unix_time(int(t + float(Feed.office().get("utc_offset_minutes", 0)) * 60.0))
	return "%d %s" % [int(d["day"]), MONTHS[int(d["month"]) - 1]]


static func _has(q: String, pattern: String) -> bool:
	return RegEx.create_from_string(pattern).search(q) != null


static func _cap(s: String) -> String:
	return s.left(1).to_upper() + s.substr(1) if not s.is_empty() else s
