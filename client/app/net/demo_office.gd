class_name DemoOffice
extends RefCounted
## The demo office (a feed read from a file) plays the viewer's actions on its own, so the demo can be tried
## without a server: the same answers and refusals an office server gives in the common cases
## (spec/v0/actions.schema.json), and the change goes into Feed like a live update (sections replaced, an event).
## Nothing is kept: the demo starts fresh every time.

static var _seq := 0


static func apply(type: String, f: Dictionary) -> Dictionary:
	var me := OfficeActions.me()
	if me.is_empty():
		return _no("forbidden", WorldWords.of("Sign in as a member of this office to do that."))
	match type:
		"clap":
			return _ok(me)
		"reply":
			return _reply(me, f)
		"message":
			return _message(me, f)
		"hello":
			return _hello(me, f)
		"request":
			return _request(me, f)
		"buy", "wear", "unwear", "show", "hide":
			return _shop(me, type, f)
		"donate":
			return _donate(me, f)
		"rent_room":
			return _rent(me, f)
		"buy_squishy", "open_squishy":
			return _squishy(me, type, f)
		"buy_collectible":
			return _card(me, f)
		"ask_why":
			return _ask_why(me, f)
		"challenge":
			return _challenge(me, f)
		"accept", "decline":
			return _answer(me, type, f)
		"match_result":
			return _match_result(me, f)
	return _no("invalid", WorldWords.of("The demo office cannot do that."))


static func _reply(me: String, f: Dictionary) -> Dictionary:
	var waits: Array = Feed.waits().duplicate()
	for i in waits.size():
		var w: Dictionary = waits[i]
		if String(w.get("id", "")) == String(f.get("wait", "")):
			waits.remove_at(i)
			var ev := _event("wait_closed", me, "Answered %s" % WorldWords.name_in(Words.name_of(String(w.get("from", "")))), [String(w.get("from", ""))])
			Feed.apply_update({"replace": {"waits": waits}, "events": [ev]})
			return _ok(me)
	return _no("not_found", "This ask is closed or unknown.")


## A message to a person of the office (spec/docs/transport.md, "Messages"): never to yourself, never in the school, 1
## to 2000 characters. The demo delivers it nowhere and keeps nothing.
static func _message(me: String, f: Dictionary) -> Dictionary:
	if WorldTheme.for_children(Feed.office()):   # the school, also a school feed in a build without the school
		return _no("forbidden", "Messages are off here.")
	var to := String(f.get("person", ""))
	if Feed.person(to).is_empty():
		return _no("not_found", "There is no such person here.")
	if to == me:
		return _no("invalid", "Pick someone else to message.")
	var text := String(f.get("text", "")).strip_edges()
	if text.is_empty() or text.length() > 2000:
		return _no("invalid", "Write 1 to 2,000 characters.")
	return _ok(me)


static func _hello(me: String, f: Dictionary) -> Dictionary:
	var to := String(f.get("person", ""))
	var p := Feed.person(to)
	if p.is_empty():
		return _no("not_found", "There is no such person here.")
	if to == me:
		return _no("invalid", "Say hello to someone else.")
	if not HelloSheet.is_new(p):
		return _no("invalid", "%s is not new any more." % WorldWords.name_in(Ui.first_name(p)))
	if HelloSheet.greeted_in_history(me, p):
		return _no("invalid", "You already said hello to %s." % WorldWords.name_in(Ui.first_name(p)))
	var amt := int(f.get("coins", 0))
	if amt < 0 or amt > HelloSheet.max_coins():
		return _no("invalid", "Give 0 to %d coins." % HelloSheet.max_coins())
	var scores: Dictionary = Feed.snapshot.get("scores", {}).duplicate(true)
	if amt > int((scores.get(me, {}) as Dictionary).get("coins", 0)):
		return _no("not_enough_coins", "You do not have enough coins.")
	_pay(scores, me, -amt, "hello_given", "Said hello to %s" % WorldWords.name_in(Ui.first_name(p)), "spent")
	_pay(scores, to, amt, "hello", "%s said hello" % WorldWords.name_in(Words.name_of(me)), "gifts")
	var ev := _event("hello", me, "Said hello to %s" % WorldWords.name_in(Ui.first_name(p)), [to])
	ev["score"] = {"person": to, "coins": amt, "rule": "hello"}
	Feed.apply_update({"replace": {"scores": scores}, "events": [ev]})
	return _ok(me)


static func _request(me: String, f: Dictionary) -> Dictionary:
	var text := String(f.get("text", "")).strip_edges()
	if text.is_empty() or text.length() > 280:
		return _no("invalid", "Write 1 to 280 characters.")
	var news: Array = Feed.snapshot.get("whats_new", []).duplicate()
	_seq += 1
	news.append({"id": "demo-req-%d" % _seq, "at": _now_iso(), "kind": "request", "title": text.left(120), "body": text,
		"by": me, "state": "open"})
	Feed.apply_update({"replace": {"whats_new": news}})
	return _ok(me)


## A direct demo keeps the bag in its snapshot. A saved garden commits before any coins move.
static func _squishy(me: String, type: String, fields: Dictionary) -> Dictionary:
	if not OfficeActions.local or not Squishies.available() or Feed.person(me).get("kind") == "agent":
		return _no("forbidden", "Only classroom members collect squishies.")
	var shop: Dictionary = Feed.snapshot.shop.duplicate(true)
	var state: Dictionary = shop.squishies
	var scores: Dictionary = Feed.snapshot.scores.duplicate(true)
	var bag := (state.owned as Array).size() + 1
	if bag > Squishies.COUNT:
		return _no("sold_out", "Your collection is complete.")
	if fields.get("pack") != bag:
		return _no("invalid", "Your collection changed. Check your shelf.")
	if type == "buy_squishy":
		if state.sealed:
			return _no("already_owned", "You already have an unopened pack.")
		var price := int(state.price)
		if price > int(Feed.score(me).get("coins", 0)):
			return _no("not_enough_coins", "You need %d coins." % price)
		_pay(scores, me, -price, type, "Bought a squishy pack", "spent")
		state.sealed = true
	else:
		if not state.sealed:
			return _no("invalid", "Buy a pack before opening one.")
		Squishies.unseal(state)
	if Squishies.save_to_garden.is_valid():
		if not Squishies.save_to_garden.call(me, state):
			return _no("save", "Could not save. Check free space and try again.")
	else:
		shop.get_or_add("_demo_shelves", {})[me] = state.duplicate(true)
	Feed.apply_update({"replace": {"shop": shop, "scores": scores}})
	return _ok(me)


## buy, wear, unwear, show, hide: the same rules as the server (server/src/actions.ts): levels, coins, owned
## things, worn slots, and the desk's spots.
static func _shop(me: String, type: String, f: Dictionary) -> Dictionary:
	var shop: Dictionary = Feed.snapshot.get("shop", {}).duplicate(true)
	var inv: Dictionary = shop.get_or_add("inventory", {})
	var mine: Dictionary = inv.get_or_add(me, {"owned": [], "worn": {}, "shown": []})
	var owned: Array = mine.get_or_add("owned", [])
	var worn: Dictionary = mine.get_or_add("worn", {})
	var shown: Array = mine.get_or_add("shown", [])
	if type == "unwear":
		worn.erase(String(f.get("slot", "")))
		Feed.apply_update({"replace": {"shop": shop}})
		return _ok(me)
	var it := _item(shop, String(f.get("item", "")))
	if it.is_empty():
		return _no("not_found", "There is no such item.")
	var id := String(it.get("id", ""))
	var slot := String(it.get("slot", ""))
	var place := slot if ItemArt.is_place(slot) else ""
	if not place.is_empty():
		slot = ""
	var free := int(it.get("price", 0)) == 0
	var scores: Dictionary = Feed.snapshot.get("scores", {}).duplicate(true)
	var events := []
	match type:
		"buy":
			if free or id in owned:
				return _no("already_owned", "You already have this.")
			if it.get("locked", false) and not String(it.get("lock_reason", "")).begins_with("Level"):
				return _no("locked", String(it.get("lock_reason", "You need another item first.")))
			var lvl := int(((scores.get(me, {}) as Dictionary).get("level", {}) as Dictionary).get("n", 1))
			if int(it.get("level_min", 1)) > lvl:
				return _no("level_too_low", "You need level %d." % int(it.get("level_min", 1)))
			var price := int(it.get("price", 0))
			if price > int((scores.get(me, {}) as Dictionary).get("coins", 0)):
				return _no("not_enough_coins", "You need %d coins." % price)
			owned.append(id)
			if not slot.is_empty() and not worn.has(slot):
				worn[slot] = id
			_pay(scores, me, -price, "buy", "Bought %s" % WorldWords.name_in(String(it.get("name", id))), "spent")
			var ev := _event("purchase", me, "%s bought %s" % [WorldWords.name_in(Words.name_of(me)), WorldWords.name_in(String(it.get("name", id)))], [])
			ev["subject"] = {"kind": "other", "ref": id, "title": String(it.get("name", id))}
			events.append(ev)
		"wear":
			if slot.is_empty():
				return _no("invalid", "This item is not worn.")
			if f.has("slot") and String(f["slot"]) != slot:
				return _no("invalid", "This item goes in the %s slot." % slot)
			if not free and id not in owned:
				return _no("forbidden", "You do not own this item.")
			worn[slot] = id
		"show":
			if place != "desk" and place != "floor" and place != "shelf":
				return _no("invalid", "This item does not go on a desk.")
			if id not in owned:
				return _no("forbidden", "You do not own this item.")
			if id not in shown:
				var d: Dictionary = shop.get("desk", {}) if typeof(shop.get("desk")) == TYPE_DICTIONARY else {}
				var big := false
				for b in d.get("big_desks", []):
					big = big or String(b) in owned
				var on_desk := 0
				var on_floor := 0
				var on_shelf := 0
				for s: String in shown:
					var sl := String(_item(shop, s).get("slot", ""))
					on_desk += 1 if sl == "desk" else 0
					on_floor += 1 if sl == "floor" else 0
					on_shelf += 1 if sl == "shelf" else 0
				if place == "desk" and on_desk >= int(d.get("big_spots" if big else "spots", 5 if big else 3)):
					return _no("invalid", "Your desk is full.")
				if place == "floor" and on_floor >= int(d.get("floor_spots", 2)):
					return _no("invalid", "There is no more floor space at your desk.")
				if place == "shelf" and on_shelf >= int(d.get("shelf_spots", 3)):
					return _no("invalid", "Your part of the trophy shelf is full.")
				shown.append(id)
		"hide":
			shown.erase(id)
	Feed.apply_update({"replace": {"shop": shop, "scores": scores}, "events": events})
	return _ok(me)


static func _donate(me: String, f: Dictionary) -> Dictionary:
	var shop: Dictionary = Feed.snapshot.get("shop", {}).duplicate(true)
	var amt := int(f.get("coins", 0))
	var scores: Dictionary = Feed.snapshot.get("scores", {}).duplicate(true)
	for u: Dictionary in shop.get("upgrades", []):
		if String(u.get("id", "")) != String(f.get("upgrade", "")):
			continue
		if u.get("done", false):
			return _no("invalid", "This upgrade is done already.")
		amt = mini(amt, int(u.get("goal", 0)) - int(u.get("funded", 0)))
		if amt < 1:
			return _no("invalid", "Give at least 1 coin.")
		if amt > int((scores.get(me, {}) as Dictionary).get("coins", 0)):
			return _no("not_enough_coins", "You do not have enough coins.")
		u["funded"] = int(u.get("funded", 0)) + amt
		var donors: Dictionary = u.get_or_add("donors", {})
		donors[me] = int(donors.get(me, 0)) + amt
		u["done"] = int(u["funded"]) >= int(u.get("goal", 0))
		_pay(scores, me, -amt, "donate", "Gave %d to %s" % [amt, WorldWords.name_in(String(u.get("name", u["id"])))], "spent")
		var uname := String(u.get("name", u["id"]))
		var ev := _event("donation", me, WorldWords.of("%s gave %d coins and unlocked %s for the office!" if u["done"] else "%s gave %d coins to %s",
			[WorldWords.name_in(Words.name_of(me)), amt, WorldWords.name_in(uname)]), [])
		ev["subject"] = {"kind": "other", "ref": String(u["id"]), "title": uname}
		Feed.apply_update({"replace": {"shop": shop, "scores": scores}, "events": [ev]})
		return _ok(me)
	return _no("not_found", "There is no such upgrade.")


static func _rent(me: String, f: Dictionary) -> Dictionary:
	var rooms: Array = Feed.snapshot.get("rooms", []).duplicate(true)
	var scores: Dictionary = Feed.snapshot.get("scores", {}).duplicate(true)
	var days := maxi(1, int(f.get("days", 1)))
	for r: Dictionary in rooms:
		var want := String(f.get("room", "any"))
		if want != "any" and String(r.get("id", "")) != want:
			continue
		var holder := String(r.get("holder", ""))
		var until := Feed.parse_time(String(r.get("until", "")))
		var free: bool = holder.is_empty() or (until > 0.0 and until < Feed.now() and not bool(r.get("permanent", false)))
		if not free and holder != me:
			if want == "any":
				continue
			return _no("room_taken", "That room is taken.")
		var lvl := int(((scores.get(me, {}) as Dictionary).get("level", {}) as Dictionary).get("n", 1))
		if int(r.get("level_min", 1)) > lvl:
			return _no("level_too_low", "Focus rooms unlock at level %d." % int(r.get("level_min", 1)))
		var price := int(r.get("price_per_day", 40)) * days
		if price > int((scores.get(me, {}) as Dictionary).get("coins", 0)):
			return _no("not_enough_coins", "You need %d more coins." % (price - int((scores.get(me, {}) as Dictionary).get("coins", 0))))
		var start := maxf(Feed.now(), until) if holder == me else Feed.now()
		r["holder"] = me
		r["until"] = _iso(start + days * 86400.0)
		_pay(scores, me, -price, "rent_room", "Focus room for %d day%s" % [days, "" if days == 1 else "s"], "spent")
		var ev := _event("room_rented", me, "%s booked a focus room" % WorldWords.name_in(Words.name_of(me)), [])
		ev["subject"] = {"kind": "other", "ref": String(r.get("id", ""))}
		Feed.apply_update({"replace": {"rooms": rooms, "scores": scores}, "events": [ev]})
		return _ok(me)
	return _no("room_taken", "No room is free.")


static func _card(me: String, f: Dictionary) -> Dictionary:
	var col: Dictionary = Feed.snapshot.get("collectibles", {}).duplicate(true)
	var scores: Dictionary = Feed.snapshot.get("scores", {}).duplicate(true)
	var cards: Array = col.get("cards", [])
	for c: Dictionary in cards:
		if String(c.get("id", "")) != String(f.get("card", "")):
			continue
		if not String(c.get("owner", "")).is_empty():
			return _no("sold_out", "Someone already owns this card.")
		if c.get("locked", false):
			return _no("season_locked", String(c.get("lock_reason", "This season is locked.")))
		var price := int(c.get("price", 0))
		if price > int((scores.get(me, {}) as Dictionary).get("coins", 0)):
			return _no("not_enough_coins", "You need %d more coins." % (price - int((scores.get(me, {}) as Dictionary).get("coins", 0))))
		c["owner"] = me
		c["paid"] = price
		_pay(scores, me, -price, "buy_collectible", "Collected %s" % WorldWords.name_in(String(c.get("name", c["id"]))), "spent")
		var ev := _event("collectible_bought", me, "%s collected %s" % [WorldWords.name_in(Words.name_of(me)), WorldWords.name_in(String(c.get("name", c["id"])))], [])
		ev["subject"] = {"kind": "other", "ref": String(c["id"]), "title": String(c.get("name", c["id"]))}
		Feed.apply_update({"replace": {"collectibles": col, "scores": scores}, "events": [ev]})
		return _ok(me)
	return _no("not_found", "There is no such card.")


## Ask why: the same limits as the server (300 characters, 5 a day), and an answer made here from the demo's own
## events, lines and rules (DemoWhy), in the asker's own score.
static func _ask_why(me: String, f: Dictionary) -> Dictionary:
	var q := RegEx.create_from_string("\\s+").sub(String(f.get("text", "")), " ", true).strip_edges()
	if q.is_empty() or q.length() > 300:
		return _no("invalid", "Write 1 to 300 characters.")
	var scores: Dictionary = Feed.snapshot.get("scores", {}).duplicate(true)
	var s: Dictionary = scores.get_or_add(me, {"xp": 0, "coins": 0, "history": []})
	var left := int(s.get("asks_left", 5))
	if left <= 0:
		return _no("rate_limited", "You can ask 5 questions a day. Ask again tomorrow.")
	_seq += 1
	var asks: Array = s.get_or_add("asks", [])
	asks.append({"id": "wy:demo-%d" % _seq, "at": _now_iso(), "question": q, "state": "answered",
		"answer": DemoWhy.answer(me, q), "answered_at": _now_iso()})
	while asks.size() > 5:
		asks.remove_at(0)
	s["asks_left"] = left - 1
	Feed.apply_update({"replace": {"scores": scores}})
	return _ok(me)


# --- matches (the server's rules, without disputes: the first report settles) -----------------------------------------

static func match_rules() -> Dictionary:
	return PadelOffice.rules()


static func _matches() -> Dictionary:
	var m: Variant = Feed.snapshot.get("matches")
	var out: Dictionary = (m as Dictionary).duplicate(true) if typeof(m) == TYPE_DICTIONARY else {"game": "padel"}
	for k: String in ["challenges", "results", "owes"]:
		if typeof(out.get(k)) != TYPE_ARRAY:
			out[k] = []
	return out


static func _busy(m: Dictionary, p: String) -> bool:
	for c: Dictionary in m.challenges:
		if String(c.get("state", "")) in ["open", "accepted"] and (String(c.get("from", "")) == p or String(c.get("to", "")) == p):
			return true
	return false


static func _challenge(me: String, f: Dictionary) -> Dictionary:
	var to := String(f.get("person", ""))
	var p := Feed.person(to)
	if p.is_empty():
		return _no("not_found", "There is no such person here.")
	if to == me:
		return _no("invalid", "Pick someone else.")
	if String(p.get("kind", "human")) == "agent":
		return _no("invalid", WorldWords.of("%s is an agent; agents do not bet coins.", [WorldWords.name_in(Words.name_of(to))]))
	var r := match_rules()
	var stake := int(f.get("stake", r.stake_min))
	var friendly := bool(r.friendly) and stake == 0
	if not friendly and (stake < int(r.stake_min) or stake > int(r.stake_max)):
		return _no("invalid", "Bet %d to %d coins." % [int(r.stake_min), int(r.stake_max)])
	if bool(r.clean_desk):
		var mine := Hud.waits_on(me).size()
		if mine > 0:
			return _no("locked", "Answer %d wait%s to unlock matches." % [mine, "s" if mine > 1 else ""])
		if not Hud.waits_on(to).is_empty():
			return _no("locked", "%s has open waits." % WorldWords.name_in(Words.name_of(to)))
	var have := int(Feed.score(me).get("coins", 0))
	if not friendly and have < stake:
		return _no("not_enough_coins", "You need %d more coins." % (stake - have))
	if not friendly and int(Feed.score(to).get("coins", 0)) < stake:
		return _no("not_enough_coins", "%s does not have %d coins." % [WorldWords.name_in(Words.name_of(to)), stake])
	var m := _matches()
	if _busy(m, me):
		return _no("invalid", "You are already in a match.")
	if _busy(m, to):
		return _no("invalid", "%s is already in a match." % WorldWords.name_in(Words.name_of(to)))
	_seq += 1
	var id := "m_demo%d" % _seq
	(m.challenges as Array).insert(0, {"id": id, "from": me, "to": to, "at": _now_iso(), "stake": stake, "state": "open"})
	var ev := _event("match_challenge", me, "%s challenged %s" % [WorldWords.name_in(Words.name_of(me)), WorldWords.name_in(Words.name_of(to))], [to])
	Feed.apply_update({"replace": {"matches": m}, "events": [ev]})
	# the demo's people answer at once: a moment later the challenge is accepted, unless they are away (then the
	# challenger may play their ghost at once)
	var tree := Engine.get_main_loop() as SceneTree
	if tree != null and not String(Feed.presence(to).get("state", "around")) in ["away", "offline"]:
		tree.create_timer(2.5).timeout.connect(func() -> void: _demo_accept(id))
	return _ok(me)


static func _demo_accept(id: String) -> void:
	if not OfficeActions.local:
		return
	var m := _matches()
	for c: Dictionary in m.challenges:
		if String(c.get("id", "")) == id and String(c.get("state", "")) == "open":
			c["state"] = "accepted"
			c["answered_at"] = _now_iso()
			Feed.apply_update({"replace": {"matches": m}})
			return


static func _answer(me: String, type: String, f: Dictionary) -> Dictionary:
	var m := _matches()
	for c: Dictionary in m.challenges:
		if String(c.get("id", "")) != String(f.get("challenge", "")):
			continue
		if String(c.get("to", "")) != me:
			return _no("forbidden", "This challenge is not for you.")
		if String(c.get("state", "")) != "open":
			return _no("invalid", "This challenge is not open.")
		c["state"] = "accepted" if type == "accept" else "declined"
		c["answered_at"] = _now_iso()
		Feed.apply_update({"replace": {"matches": m}})
		return _ok(me)
	return _no("not_found", "There is no such challenge.")


static func _match_result(me: String, f: Dictionary) -> Dictionary:
	var m := _matches()
	var c: Dictionary = {}
	for x: Dictionary in m.challenges:
		if String(x.get("id", "")) == String(f.get("match", "")):
			c = x
	if c.is_empty():
		return _no("not_found", "There is no such match.")
	var a := String(c.get("from", ""))
	var b := String(c.get("to", ""))
	if me != a and me != b:
		return _no("forbidden", "You did not play this match.")
	var state := String(c.get("state", ""))
	if state in ["declined", "expired"]:
		return _no("invalid", "This match is over.")
	if state == "played":
		return _no("invalid", "This match is settled already.")
	var winner := String(f.get("winner", ""))
	if winner != a and winner != b:
		return _no("invalid", "The winner must be one of the players.")
	var ghost := state == "open"
	if ghost:
		# a ghost match: the challenger plays the opponent's ghost after a short wait, or at once when they are away
		if me != a:
			return _no("invalid", "Accept the challenge first.")
		var waited := Feed.now() - Feed.parse_time(String(c.get("at", ""))) >= float(match_rules().ghost_after_minutes) * 60.0
		var away := String(Feed.presence(b).get("state", "around")) in ["away", "offline"]
		if not waited and not away:
			return _no("invalid", "The ghost match is not open yet.")
	var loser := b if winner == a else a
	var scores: Dictionary = Feed.snapshot.get("scores", {}).duplicate(true)
	var pot := mini(int(c.get("stake", 0)), maxi(0, int((scores.get(loser, {}) as Dictionary).get("coins", 0))))
	var score := String(f.get("score", "")).left(20)
	var game := String(m.get("game", "match"))
	game = game.left(1).to_upper() + game.substr(1)
	if pot > 0:
		_pay(scores, winner, pot, "match_won", "%s: beat %s%s%s" % [WorldWords.name_in(game), WorldWords.name_in(Words.name_of(loser)), " " + score if not score.is_empty() else "",
			" (ghost match)" if ghost else ""], "gifts")
		_pay(scores, loser, -pot, "match_lost", "%s: lost to %s" % [WorldWords.name_in(game), WorldWords.name_in(Words.name_of(winner))], "gifts")
	c["state"] = "played"
	var r := match_rules()
	var now := Feed.now()
	var live := not ghost and String(f.get("mode", "live")) == "live"
	var res := {"id": "r_" + String(c.id), "match": String(c.id), "at": _now_iso(), "winner": winner, "loser": loser,
		"stake": int(c.get("stake", 0)), "pot": pot}
	if not score.is_empty():
		res["score"] = score
	if live:
		res["live"] = true
	if ghost:
		res["ghost"] = true
	(m.results as Array).insert(0, res)
	if int(c.get("stake", 0)) > 0:   # a friendly game crowns nobody, and nobody owes anything
		m["champion"] = winner
		m["champion_until"] = _iso(now + float(r.champion_hours) * 3600.0)
		(m.owes as Array).insert(0, {"id": "o_" + String(c.id), "match": String(c.id), "person": loser, "to": winner, "at": _now_iso(),
			"until": _iso(now + float(r.review_owed_hours) * 3600.0), "state": "open"})
	var ev := _event("match_result", winner, "%s beat %s%s" % [WorldWords.name_in(Words.name_of(winner)), WorldWords.name_in(Words.name_of(loser)), " " + score if not score.is_empty() else ""], [loser])
	Feed.apply_update({"replace": {"matches": m, "scores": scores}, "events": [ev]})
	return _ok(me)


static func _item(shop: Dictionary, id: String) -> Dictionary:
	for it: Dictionary in shop.get("catalog", []):
		if String(it.get("id", "")) == id:
			return it
	return {}


## Moves coins for a person and writes the history line (newest first). field: spent or gifts.
static func _pay(scores: Dictionary, who: String, coins: int, rule: String, text: String, field: String) -> void:
	var s: Dictionary = scores.get_or_add(who, {"xp": 0, "coins": 0, "history": []})
	s["coins"] = int(s.get("coins", 0)) + coins
	if coins != 0:
		s[field] = int(s.get(field, 0)) + absi(coins)
	var hist: Array = s.get_or_add("history", [])
	hist.insert(0, {"at": _now_iso(), "rule": rule, "xp": 0, "coins": coins, "text": WorldWords.sentence(text)})   # as the server sends it


static func _event(kind: String, actor: String, text: String, targets: Array) -> Dictionary:
	_seq += 1
	var ev := {"id": "demo-local-%d" % _seq, "at": _now_iso(), "kind": kind, "actor": actor, "text": WorldWords.sentence(text),
		"source": "demo", "visibility": "public"}
	if not targets.is_empty():
		ev["targets"] = targets
	return ev


static func _ok(me: String) -> Dictionary:
	return {"ok": true, "error": "", "message": "", "duplicate": false, "coins": int(Feed.score(me).get("coins", 0))}


static func _no(code: String, message: String) -> Dictionary:
	return {"ok": false, "error": code, "message": WorldWords.sentence(message), "duplicate": false}


static func _now_iso() -> String:
	return _iso(Feed.now())


static func _iso(t: float) -> String:
	return Time.get_datetime_string_from_unix_time(int(t)) + "Z"
