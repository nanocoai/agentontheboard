class_name WorldWords
extends RefCounted
## A world's own words (docs/worlds.md). The office speaks of work: pull requests, reviews, desks, tasks and the
## people's agents. A sport world is a club of friends who move and play, and never sees those words: there the place
## is the club, an agent is a bot, a match's stake is a coffee, and nobody has a desk.
##
## A text the office and a club share goes through `of`: the office keeps its own text; a club gets its words from
## CLUB, the office's text -> the club's, or -> {"padel": ..., "soccer": ..., "": ...} where a sport says it its own way
## ("" for a sport without its own line). A text with values (the office's %s and %d) takes them in the club's text by
## number, {0} {1} ..., so a club's text may leave a value out or say them in another order. A text the office uses
## with two meanings has a context word before its key ("player|%s's agent": the padel game's player, where the
## person card's "%s's agent" is a bot). The padel game's commentary, the crowd's signs and the court's words are a
## club's own lines (PADEL_LINES, PADEL_SIGNS, PADEL_TURF). tests/test_sport_words.gd reads every screen of both
## clubs against a list of office and code words, and checks that each club text takes the office text's values.
##
## The school (a class of children and their teacher) speaks as a club does, with the class's nouns (CLASS_NOUNS: the
## club is the class, a bot a helper), and in its own words where a club speaks of sport, of moving or of games
## (SCHOOL: the office's text -> the school's). A class has tasks and desks, as the office has. tests/
## test_school_words.gd reads every screen of the classroom against the office's, a club's and a sport's words.
##
## An office may name its own place, its seats and its upgrades (office.theme: place, place_icon, seat and
## upgrades_label, such as "lab", "🧪", "bench" and "Lab upgrades"; spec/docs/model.md). The office's texts that say
## them have them where the office's words stand (OFFICE_WORDS); an office whose theme names none of them keeps every
## text as it is. Only the office says them: a club and the school keep their own words. tests/test_office_words.gd
## reads the office's screens with and without them, and the long words on a phone.

## The office's texts that name its place, its seats or its upgrades, with the office's own words in them: {place}
## ("office", or the theme's word as a sentence has it: own_words), {Place} (with a capital), {a/an} (the article
## before the place), {place_icon} ("🏢"), {seat} ("desk") and {upgrades_label} ("<Place> upgrades"). Each, with the
## office's own words, is its office text exactly (tests/test_office_words.gd). Values stay as the office's text has
## them (%s, %d). A screen that says one of them says them all: what's new's idea box, and the padel game's rules,
## its way back and its racket line too.
const OFFICE_WORDS := {
	# the HUD: the mark, the start, a watcher, the shop the office has not, the new version
	"Live office": "Live {place}",
	"Demo office": "Demo {place}",
	"Live office · coins, XP and who's waiting on whom": "Live {place} · coins, XP and who's waiting on whom",
	"Demo office · coins, XP and who's waiting on whom": "Demo {place} · coins, XP and who's waiting on whom",
	"Watching the office now": "Watching the {place} now",
	"This office has no shop.": "This {place} has no shop.",
	"Getting the office ready. The first time can take a minute.": "Getting the {place} ready. The first time can take a minute.",
	"✨  New version of the office · ": "✨  New version of the {place} · ",
	# an invite link over the open office (InviteAsk)
	"Leave this office?": "Leave this {place}?",
	"An invite link asks to open another office:": "An invite link asks to open another {place}:",
	"Connect only to an office you know.": "Connect only to {a/an} {place} you know.",
	# the office's moments: a gift to an upgrade, an upgrade done, the office's next level
	"🏢 %s": "{place_icon} %s",
	"The office": "The {place}",
	"🎉 Unlocked %s for the office!": "🎉 Unlocked %s for the {place}!",
	"🏢 Office upgraded · level %d %s!": "{place_icon} {Place} upgraded · level %d %s!",
	# a person's card, what's new, how coins work, a wait
	"This person left the office.": "This person left the {place}.",
	"Ideas from the office": "Ideas from the {place}",
	"Nothing here yet. The people who build this office post every change here.":
		"Nothing here yet. The people who build this {place} post every change here.",
	"💡  An idea or a bug? Tell the people who build this office.": "💡  An idea or a bug? Tell the people who build this {place}.",
	"Sent 💡 The people who build this office will see it here.": "Sent 💡 The people who build this {place} will see it here.",
	"Merges, approvals, fast answers, finished tasks, docs and designs earn XP. Your office decides how much.":
		"Merges, approvals, fast answers, finished tasks, docs and designs earn XP. Your {place} decides how much.",
	"Focus rooms: %s rent one for %d %s a day in the shop (Office upgrades). %d rooms, one renter each.":
		"Focus rooms: %s rent one for %d %s a day in the shop ({upgrades_label}). %d rooms, one renter each.",
	"Answer it where it was asked: the office sees it close there.":
		"Answer it where it was asked: the {place} sees it close there.",
	# the ticker's words (Words.EVENT_WORDS)
	"joined the office": "joined the {place}",
	"gave to an office upgrade": "gave to {a/an} {place} upgrade",
	# the office's padel game and its challenge sheet
	"Rule: only agents with a clean desk (0 waits on their owner) can play.":
		"Rule: only agents with a clean {seat} (0 waits on their owner) can play.",
	"← Office (Esc)": "← {Place} (Esc)",
	"Rule: you can only play with a clean desk (nobody is waiting on you)":
		"Rule: you can only play with a clean {seat} (nobody is waiting on you)",
	"Clean desk": "Clean {seat}",
	"no edge: buy a racket in the office shop": "no edge: buy a racket in the {place} shop",
	"Nobody owns a racket yet: LOANERS for a try-out. Buy yours in the office shop to keep the edge.":
		"Nobody owns a racket yet: LOANERS for a try-out. Buy yours in the {place} shop to keep the edge.",
	"Clean-desk rule: you can challenge, and be challenged, only while nobody is waiting on you. Winner takes the pot. The loser owes one review of the winner's PR within %dh (+%d %s when done).":
		"Clean-{seat} rule: you can challenge, and be challenged, only while nobody is waiting on you. Winner takes the pot. The loser owes one review of the winner's PR within %dh (+%d %s when done).",
	"✓ clean desk": "✓ clean {seat}",
	"Sign in as a member of this office to play padel for coins. Practice is open to everyone.":
		"Sign in as a member of this {place} to play padel for coins. Practice is open to everyone.",
	"✅ %s · clean desk · %s": "✅ %s · clean {seat} · %s",
}
## The office's own words where its theme is silent (own_words).
const OFFICE_PLACE := "office"
const OFFICE_ICON := "🏢"
const OFFICE_SEAT := "desk"
## The most characters of each word, as the spec has them (spec/v0/feed.schema.json, office.theme): an app does not
## trust a feed for it (own_words).
const WORD_MAX := {"place": 24, "place_icon": 8, "seat": 24, "upgrades_label": 40}
## The direction controls one_line takes out, as the spec's oneLine refuses them (spec/v0/feed.schema.json): the
## embeddings and overrides (U+202A to U+202E), the isolates (U+2066 to U+2069) and the marks (U+200E, U+200F, U+061C).
## sentence_line takes out all but the marks (DIRECTION_MARKS) and the isolate around a name (FSI and PDI).
const DIRECTION_CONTROLS := [0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069, 0x200e, 0x200f, 0x061c]
## The direction marks a sentence keeps (sentence_line, as the spec's sentenceLine takes them): the left-to-right mark
## (U+200E), the right-to-left mark (U+200F) and the Arabic letter mark (U+061C).
const DIRECTION_MARKS := [0x200e, 0x200f, 0x061c]
## The isolate around a name in a sentence (name_in): the first strong isolate before the name (FSI, U+2068) and the
## isolate's end after it (PDI, U+2069). A sentence keeps both (sentence_line, as the spec's sentenceLine takes them);
## the other isolates (U+2066, U+2067) go.
const FSI := "\u2068"
const PDI := "\u2069"
## The marks sentence() puts in front of a sentence that Godot would lay out the other way: left to right (LRM, U+200E)
## and right to left (RLM, U+200F).
const LRM := "\u200e"
const RLM := "\u200f"
## The most isolates a sentence holds one inside another (a name is one), as the server keeps them (server/src/
## one-line.ts ISOLATE_DEPTH): a deeper one goes with its PDI.
const ISOLATE_DEPTH := 4
## What sentence_line keeps of the direction controls: the marks and FSI and PDI.
const SENTENCE_KEEPS := [0x200e, 0x200f, 0x061c, 0x2068, 0x2069]
## Capitals said letter by letter that look like a word to article's rules (they start and end as English words do):
## an SEO room, an SLA desk, an MIT lab, an SOS room. Only a list can tell them; these are common ones.
const SPELLED := ["MEP", "MIT", "MOT", "NAACP", "NYPD", "SEO", "SLA", "SME", "SOS"]

## The club's words for the office's texts.
const CLUB := {
	# the HUD
	"The office board: threads, asks and answers (O)": "The club board: threads, asks and answers (O)",
	"%s waiting on you on the office board (O)": "{0} waiting on you on the club board (O)",
	"Watching the office now": "Watching the club now",
	"This office has no shop.": "This club has no shop.",
	"This office has no board.": "This club has no board.",
	"✨  New version of the office · ": "✨  New version of the club · ",
	"Light: the office's own time": "Light: the club's own time",
	"TV mode follows the office's own time": "TV mode follows the club's own time",
	# the page's loading screen in a browser (main.gd)
	"Getting the office ready. The first time can take a minute.": "Getting the club ready. The first time can take a minute.",
	# the connect screen's card for an invite link, once the link's world answers with its theme (for_theme)
	"Connect to your office": "Connect to your club",
	"Only join an office you know.": "Only join a club you know.",
	"Then come back here: the office opens by itself.": "Then come back here: the club opens by itself.",
	# ... and while that club opens (the sign-in's box), and on its card when it does not open
	"When the page says you are signed in, come back here: the office opens by itself.":
		"When the page says you are signed in, come back here: the club opens by itself.",
	"Your office": "Your club",
	"Cannot open the office": "Cannot open the club",
	"Other office": "Other club",
	"Open the office": "Open the club",
	"This office needs no sign-in.": "This club needs no sign-in.",
	# the menu
	"the office's own time": "the club's own time",
	"🔌  Another office": "🔌  Another club",
	"Demo office · read from a file": "Demo club · read from a file",
	# an invite link over the open club (InviteAsk)
	"Leave this office?": "Leave this club?",
	"An invite link asks to open another office:": "An invite link asks to open another club:",
	"Connect only to an office you know.": "Connect only to a club you know.",
	# the padel game that waited will not open (main.gd): the club's game is on court 2 (a tap on court 1, the match
	# court, only moves the camera)
	"The game won't open now.\nTap the court to ask again.": {
		"padel": "The game won't open now.\nTap court 2 to ask again."},
	# the court's sign (PadelOffice.sign_text): a club has a game for everybody, also for somebody who is alone
	"🎾 Tap the court to challenge": "🎾 Tap the court to play",
	# a person's card and name pill
	"This person left the office.": "This person left the club.",
	"%s's agent": "{0}'s bot",
	"Agent": "Bot",
	"agent": "bot",
	"Working": "Active",
	"Working: a live task or recent work": "Active: moving now or lately",
	"Working: a live task or work in the last %s": "Active: moved in the last {0}",
	"Earned with work": "Earned by moving",
	"Private work": "Private",
	# the shop
	"The demo office: shop as anyone in it": "The demo club: shop as anyone in it",
	"Things the whole office shares. Everyone can give coins; giving never lowers your XP.":
		"Things the whole club shares. Everyone can give coins; giving never lowers your XP.",
	"ON YOUR DESK": "ON SHOW",
	"Sign in as a member of this office to buy.": "Sign in as a member of this club to buy.",
	"🤖 Agents watch · only people buy": "🤖 Bots watch · only people buy",
	"🤖 Agents watch the office · only people buy": "🤖 Bots watch the club · only people buy",
	"Office upgrade · %s of %s": "Club upgrade · {0} of {1}",
	"✓ Active in the office": "✓ Active in the club",
	"✅ In the office": "✅ In the club",
	"🎉 %s is in the office!": "🎉 {0} is in the club!",
	# how coins work, the score
	"Merges, approvals, fast answers, finished tasks, docs and designs earn XP. Your office decides how much.":
		"Active minutes, active weeks and the games earn XP. Your club decides how much.",
	"work hours": "club hours",
	"My score": "My coins",
	"%s's score": "{0}'s coins",
	"My score: %s": "My coins, line by line",
	"%s's score: paid · not paid": "{0}'s coins, line by line",
	"Sign in as a member of this office to see your score.": "Sign in as a member of this club to see your coins.",
	"Newest first, the last %s. 🔒 = private work: only the rule and the amount show.":
		"Newest first, the last {0}. 🔒 = private: only the rule and the amount show.",
	"XP comes from work: merges, reviews, fast answers, finished tasks and more. The office's own rules say how much (❓ How coins work).":
		"XP comes from moving: your active minutes, your active weeks and the games. The club's own rules say how much (❓ How coins work).",
	"❓ The office's rules": "❓ The club's rules",
	"🔒 Private work": "🔒 Private",
	"This office does not take questions about scores.": "This club does not take questions about scores.",
	"⏳ Working on it: the answer shows here in a minute or two.": "⏳ Looking into it: the answer shows here in a minute or two.",
	"Why didn't my merge of #123 pay?": {"padel": "Why didn't Sunday's padel count?", "soccer": "Why didn't Saturday's game count?",
		"": "Why didn't my last workout count?"},
	# what's new
	"Ideas from the office": "Ideas from the club",
	"Nothing here yet. The people who build this office post every change here.":
		"Nothing here yet. The people who run this club post every change here.",
	"💡  An idea or a bug? Tell the people who build this office.": "💡  An idea or a problem? Tell the people who run this club.",
	"Bug": "Problem",
	"Sent 💡 The people who build this office will see it here.": "Sent 💡 The people who run this club will see it here.",
	"idea|shipped": "done",   # an idea's state (NewsPanel.STATES)
	# the board
	"Start a thread: everyone in the office can read it": "Start a thread: everyone in the club can read it",
	"people and their agents ask, answer and decide here": {"padel": "friends find a fourth, ask and make plans here",
		"soccer": "friends ask, answer and plan the next game here", "": "friends ask, answer and make plans here"},
	"Sign in as a member of this office to reply here.": "Sign in as a member of this club to reply here.",
	"Write a reply (Markdown works; @name points someone here)": "Write a reply (@name calls someone here)",
	"Everyone in this office can read it. Markdown works: **bold**, `code`, lists and links.":
		"Everyone in this club can read it. You can use **bold**, lists and links.",
	"Offline: the office did not answer. Check your connection and try again.":
		"Offline: the club did not answer. Check your connection and try again.",
	"You are signed out of this office. Sign in again to use the board.":
		"You are signed out of this club. Sign in again to use the board.",
	"Something went wrong on the office server. Try again later.": "Something went wrong on the club's server. Try again later.",
	"The office could not read this (%d).": "The club could not read this ({0}).",
	"Answer it where it was asked: the office sees it close there.": "Answer it where it was asked: the club sees it close there.",
	# real activity: the panels have the lower bar's words for it (ClubBar: "Add activity")
	"📸  Post proof": "📸  Add activity",
	"Post proof": "Add",
	"Activity your phone did not record. Your team sees it on the board.":
		"What you did, and for how long. Your friends see it on the board.",
	"Sending your proof to the board…": "Sending it to the board…",
	"📸  Proof posted": "📸  Activity added",
	"Your proofs": "Activity you added",
	"Open the proof on the board": "Open it on the board",
	"📸  1 proof to approve": "📸  1 activity to approve",
	"📸  %d proofs to approve": "📸  {0} activities to approve",
	"📸  %d proofs wait for your approval": "📸  {0} activities wait for your approval",
	"📸  News of %d of your proofs: see My activity": "📸  News of {0} activities you added: see My activity",
	"proof · %s": "activity · {0}",
	"Reject this proof: it does not count (admins only)": "Reject this activity: it does not count (admins only)",
	"Only an admin or a teammate can approve a proof.": "Only an admin or a teammate can approve it.",
	"Look at the earlier proof ›": "Look at the earlier photo ›",
	"Deleted with the proof's activity.": "Deleted with the activity.",
	"Here an admin's own AI reads proof photos and their text. It checks a photo mostly within 30 minutes.":
		"Here an admin's own AI reads the photos and their text. It checks a photo mostly within 30 minutes.",
	"A teammate or an admin approves each proof here.": "A teammate or an admin approves it here.",
	"This phone has no Health Connect, so Agent Office cannot read your exercise here. You can still post proof on the board.":
		"This phone has no Health Connect, so Agent Office cannot read your exercise here. You can still add your activity yourself.",
	"Your activity comes from Health Connect on an Android phone: open Agent Office there and connect it. Here you can post proof on the board.":
		"Your activity comes from Health Connect on an Android phone: open Agent Office there and connect it. Here you can add it yourself.",
	"No phone data? Post proof on the board: a photo of a watch, a machine or a match sheet.":
		"No phone data? Add your activity yourself, with a photo of a watch, a machine or a match sheet.",
	"Removes all your days and proof photos from this world": "Removes all your days and photos from this world",
	"your coins and XP, and your proof posts as \"Deleted proof\", with the time you posted them, any \"approved\" mark and other people's replies.":
		"your coins and XP, and your posts without their text and photo, with the time you posted them, any \"approved\" mark and other people's replies.",
	"Minutes on a proof photo or a teammate's word count %d %%": "Minutes with a photo or a teammate's word count {0} %",
	"Minutes on a proof photo count %d %%, a teammate's word %d %%": "Minutes with a photo count {0} %, with a teammate's word {1} %",
	# the ticker's words, the demo's refusals
	"joined the office": "joined the club",
	"gave to an office upgrade": "gave to a club upgrade",
	"Sign in as a member of this office to do that.": "Sign in as a member of this club to do that.",
	"The demo office cannot do that.": "The demo club cannot do that.",
	"%s gave %d coins and unlocked %s for the office!": "{0} gave {1} coins and unlocked {2} for the club!",
	"%s is an agent; agents do not bet coins.": "{0} is a bot; bots do not bet coins.",
	# the server's refusals (Hud.answer shows them)
	"This office turned that off.": "This club turned that off.",
	"You are not in this office.": "You are not in this club.",
	"You are no longer in this office.": "You are no longer in this club.",
	"Agents watch the office; only people spend coins.": "Bots watch the club; only people spend coins.",
	# the default pack's things that a club's shop sells, and its pets' lines (OfficePet)
	"Closed-back studio headphones. Deep work mode: on.": "Closed-back studio headphones. Match-day playlist: on.",
	"Solid gold, six points, real velvet. For the one who ships.": "Solid gold, six points, real velvet. For the one who wins.",
	"Sprocket the robot pup: a glossy shell, glowing eyes and a light on its tail. Chases bugs. Catches some.":
		"Sprocket the robot pup: a glossy shell, glowing eyes and a light on its tail. Chases balls. Catches some.",
	"Turbo the turtle: a high green shell, a big smile and stubby legs. Slow and steady, never late for stand-up.": {
		"padel": "Turbo the turtle: a high green shell, a big smile and stubby legs. Slow and steady, never late for the first serve.",
		"soccer": "Turbo the turtle: a high green shell, a big smile and stubby legs. Slow and steady, never late for kick-off.",
		"": "Turbo the turtle: a high green shell, a big smile and stubby legs. Slow and steady, never late for warm-up."},
	"Biscuit the corgi: short legs, big ears and a blue collar. Herds the whole team to stand-up.":
		"Biscuit the corgi: short legs, big ears and a blue collar. Herds the whole team to warm-up.",
	"Ember the baby dragon: violet scales, bat wings and a gold spade tail. Guards your build like treasure.": {
		"padel": "Ember the baby dragon: violet scales, bat wings and a gold spade tail. Guards your racket like treasure.",
		"soccer": "Ember the baby dragon: violet scales, bat wings and a gold spade tail. Guards your boots like treasure.",
		"": "Ember the baby dragon: violet scales, bat wings and a gold spade tail. Guards your trophies like treasure."},
	"Stand-up time! Everyone, stand up!": "Warm-up time! Everyone, on your feet!",
	"Herding done. All tasks in a line.": {"padel": "Herding done. Four players, one court.",
		"soccer": "Herding done. Everyone back in position.", "": "Herding done. Everyone in position."},
	"Who's a good dev? You are!": "Who's a good player? You are!",
	"Rawr! (That means ship it.)": "Rawr! (That means go for it.)",
	"I guard this build like treasure.": {"padel": "I guard this court like treasure.",
		"soccer": "I guard this goal like treasure.", "": "I guard this trophy like treasure."},
	"Hot fix? Did someone call me?": "Hot shot? Did someone call me?",
	"Got the bug! …no.": "Got the ball! …no.",
	"That bug is fast.": "That ball is fast.",
	"I'll catch it next sprint.": "I'll catch it next game.",
	"Bug spotted. Bug escaped.": "Ball spotted. Ball escaped.",
	"I'll be at the next meeting. Eventually.": {"padel": "I'll be at the next match. Eventually.",
		"": "I'll be at the next game. Eventually."},
	"That jump took three sprints to plan.": "That jump took three weeks to plan.",
	# the padel game
	"Your agent vs a teammate's agent · %d coins each · winner takes the pot": "You vs a friend · {0} coins each · winner takes the pot",
	" (your agent)": "",
	"player|%s's agent": "played by {0}",
	"Your own agent, picked for you": "That's you, ready to play",
	"C · not you? pick your agent": "C · not you? pick yourself",
	"← Office (Esc)": "← Club (Esc)",
	"WHICH AGENT ARE YOU?": "WHICH ONE IS YOU?",
	"CHALLENGE WHICH AGENT?": "CHALLENGE WHO?",
	"We could not recognize you yet: pick your own agent once": "We don't know you yet: pick yourself once",
	"%s challenges… (the loser's owner owes 1 PR review)": "{0} challenges… (the loser buys the coffee)",
	"%s's agent · Lv %d %s · ": "Lv {1} {2} · ",
	"%s · Lv %d %s · ": "Lv {1} {2} · ",
	"Clean desk": "Ready to play",
	"inbox zero": "fresh legs",
	"2 reviews done": "warmed up",
	"Loser's owner owes the winner's owner 1 PR review within 2h": "The loser buys the winner a coffee ☕",
	"Nobody owns a racket yet: LOANERS for a try-out. Buy yours in the office shop to keep the edge.":
		"Nobody owns a racket yet: LOANERS for a try-out. Buy yours in the club shop to keep the edge.",
	" · %s owes %s 1 PR review (2h)": " · {0} buys {1} a coffee ☕",
	"then you play %s's AI (the result still counts)": "then you play {0}'s ghost (the result still counts)",
	"Play %s's AI now": "Play {0}'s ghost now",
	"Who are you? Pick your agent.": "Who are you? Pick yourself.",
	"the result is in the office": "the result is in the club",
	"the office did not take it: ": "the club did not take it: ",
	"👻 GHOST MATCH · vs %s's AI · the result counts": "👻 GHOST MATCH · vs {0}'s ghost · the result counts",
	"👻 GHOST MATCH: you play %s's agent, %s, run by its AI · the result counts":
		"👻 GHOST MATCH: {0} is away, so you play their ghost · the result counts",
	"Your screen runs this match: no result goes to the office.": "Your screen runs this match: no result goes to the club.",
	"The live room is closed for you. You play %s's AI instead.": "The live room is closed for you. You play {0}'s ghost instead.",
	"the office closed the live room": "the club closed the live room",
	"The office's live room can't be reached. You play %s's AI instead.":
		"The club's live room can't be reached. You play {0}'s ghost instead.",
	"Live play isn't available here. You play %s's AI instead.": "Live play isn't available here. You play {0}'s ghost instead.",
	"%s chose the AI match. You play %s's AI instead.": "{0} chose the ghost match. You play {1}'s ghost instead.",
	"%s didn't show up. You play %s's AI instead.": "{0} didn't show up. You play {1}'s ghost instead.",
	"%s dropped. %s's AI takes over.": "{0} dropped. {1}'s ghost takes over.",
	"%s dropped · AI plays": "{0} dropped · their ghost plays",
	"%s left. %s's AI takes over.": "{0} left. {1}'s ghost takes over.",
	"%s left · AI plays": "{0} left · their ghost plays",
	"You chose %s's AI.": "You chose {0}'s ghost.",
	"%s beat your AI %s meanwhile.": "{0} beat your ghost {1} meanwhile.",
	"Your AI beat %s %s meanwhile.": "Your ghost beat {0} {1} meanwhile.",
	"no edge: buy a racket in the office shop": "no edge: buy a racket in the club shop",
	"Welcome to the Agent Office Open! Pot: %d coins. Loser owes a PR review.":
		"Welcome to the Club Open! Pot: {0} coins. Loser buys the coffee ☕",
	"%s wins! %s owes %s 1 PR review. Clock starts now: 2 hours.": "{0} wins! {1} buys {2} a coffee ☕",
	# the padel challenge sheet, the court's board
	"✓ clean desk": "✓ free to play",
	"Sign in as a member of this office to play padel for coins. Practice is open to everyone.":
		"Sign in as a member of this club to play padel for coins. Practice is open to everyone.",
	"✅ %s · clean desk · %s": "✅ {0} · free to play · {1}",
	"%s's agent · %s": "{1}",
	"or play %s's AI": "or play {0}'s ghost",
	# a friend plays as themselves: their name once
	"🎾 You challenged %s (%s) · %s · %s": "🎾 You challenged {0} · {2} · {3}",
	"%s Play %s's AI now: the result counts.": "{0} Play {1}'s ghost now: the result counts.",
	"No answer from %s in %d min? Then you can play %s's AI in a ghost match: the result counts.":
		"No answer from {0} in {1} min? Then you can play {0}'s ghost: the computer plays for {0}, and the result counts.",
	" · ghost match vs %s's AI": " · ghost match vs {0}",
	"%s owes %s a review": "{0} owes {1} a coffee ☕",
	"%s reviewed %s's PR": "{0} bought {1} a coffee ☕",
	"%s vs %s · %d %s each, winner takes %d. Loser reviews the winner's PR within %dh (+%d %s).\nNot now? After %d min %s can play your agent's AI instead.":
		"{0} vs {1} · {2} {3} each, winner takes {4}. The loser buys the coffee ☕\nNot now? After {8} min {9} can play your ghost instead.",
	"%s vs %s · a friendly game, no coins.\nNot now? After %d min %s can play your agent's AI instead.":
		"{0} vs {1} · a friendly game, no coins.\nNot now? After {2} min {3} can play your ghost instead.",
	"🎾 PADEL · OFFICE LEAGUE": "🎾 PADEL · CLUB LEAGUE",
}

## The school's own texts for the office's (club_of): where a club's speak of sport, moving or games, and where a class
## says it its own way. The others are the club's, with the class's nouns (class_nouns).
const SCHOOL := {
	# the page's loading screen in a browser: the room, as the class is its children
	"Getting the office ready. The first time can take a minute.": "Getting the classroom ready. The first time can take a minute.",
	# a person's card and name pill: busy with a task, the stars it earned
	"Working": "Busy",
	"Working: a live task or recent work": "Busy: a task now or lately",
	"Working: a live task or work in the last %s": "Busy: a task in the last {0}",
	"Earned with work": "Earned with tasks",
	"Private work": "Private",
	# the shop: a desk is a class's too
	"ON YOUR DESK": "ON YOUR DESK",
	# how coins work, the score
	"Merges, approvals, fast answers, finished tasks, docs and designs earn XP. Your office decides how much.":
		"Finished tasks, reading and helping others earn XP. Your class decides how much.",
	"work hours": "class hours",
	"XP comes from work: merges, reviews, fast answers, finished tasks and more. The office's own rules say how much (❓ How coins work).":
		"XP comes from tasks: finished tasks, reading, helping others and more. The class's own rules say how much (❓ How coins work).",
	"Why didn't my merge of #123 pay?": "Why didn't my reading task count?",
	"Coins are your XP plus gifts (a welcome, the weekly gift, hellos, matches you win), minus what you spend in the shop.":
		"Coins are your XP plus gifts (a welcome, the weekly gift, hellos), minus what you spend in the shop.",
	"Keeping someone waiting costs XP after a grace time, a little every hour, up to a limit.":
		"Keeping a classmate waiting for an answer costs a little XP after a while, a bit each hour, up to a limit.",
	"⏳ Working on it: the answer shows here in a minute or two.": "⏳ Looking into it: the answer shows here in a minute or two.",
	# the board
	"people and their agents ask, answer and decide here": "the class asks, answers and shares ideas here",
	# the default pack's things that a class's shop sells, and its pets' lines (OfficePet)
	"Twin-tank jetpack. Flights to the coffee machine only.": "Twin-tank jetpack. Flights to the playground only.",
	"Closed-back studio headphones. Deep work mode: on.": "Closed-back studio headphones. Story time: on.",
	"Solid gold, six points, real velvet. For the one who ships.": "Solid gold, six points, real velvet. For the star of the class.",
	"Sprocket the robot pup: a glossy shell, glowing eyes and a light on its tail. Chases bugs. Catches some.":
		"Sprocket the robot pup: a glossy shell, glowing eyes and a light on its tail. Chases paper planes. Catches some.",
	"Turbo the turtle: a high green shell, a big smile and stubby legs. Slow and steady, never late for stand-up.":
		"Turbo the turtle: a high green shell, a big smile and stubby legs. Slow and steady, never late for class.",
	"Biscuit the corgi: short legs, big ears and a blue collar. Herds the whole team to stand-up.":
		"Biscuit the corgi: short legs, big ears and a blue collar. Herds the whole class to the rug.",
	"Ember the baby dragon: violet scales, bat wings and a gold spade tail. Guards your build like treasure.":
		"Ember the baby dragon: violet scales, bat wings and a gold spade tail. Guards your crayons like treasure.",
	"Stand-up time! Everyone, stand up!": "Circle time! Everyone, to the rug!",
	"Herding done. All tasks in a line.": "Herding done. Everyone on the rug.",
	"Who's a good dev? You are!": "Who's a good helper? You are!",
	"Rawr! (That means ship it.)": "Rawr! (That means well done.)",
	"I guard this build like treasure.": "I guard these crayons like treasure.",
	"Hot fix? Did someone call me?": "Gold star? Did someone call me?",
	"Got the bug! …no.": "Got the paper plane! …no.",
	"That bug is fast.": "That paper plane is fast.",
	"I'll catch it next sprint.": "I'll catch it after lunch.",
	"Bug spotted. Bug escaped.": "Plane spotted. Plane escaped.",
	"I'll be at the next meeting. Eventually.": "I'll be at circle time. Eventually.",
	"That jump took three sprints to plan.": "That jump took three weeks to plan.",
}
## A club's nouns that the class says its own way (class_nouns)
const CLASS_NOUNS := {"club": "class", "clubs": "classes", "bot": "helper", "bots": "helpers"}
static var _nouns: RegEx = null

## The padel game's commentary in a club (PadelSim.LINES has the office's): the same moments, in padel words. {W}
## point or match winner, {L} point loser, {S} server, {R} racket.
const PADEL_LINES := {
	"serve": ["{S} to serve. Deep breath.", "{S} serves. The whole club holds its breath.", "{S} serving. Phones down, everyone."],
	"win": ["{W} makes it look easy.", "{W}: textbook padel.", "That point goes straight into the club's highlights.",
		"{W} with a one-touch finish.", "{W} puts it away. No second chances.", "{W} strikes back! The other side looks worried."],
	"lose": ["{L} looks at the sky for answers. The sky says nothing.", "{L} asks for a let. There is no let.",
		"{L} blames the wind. There is no wind.", "{L} watched it bounce twice. Classic Sunday legs.",
		"{L} is still thinking about that last smash."],
	"power": ["POWER SHOT! {W} winds up the {R}. The glass is scared.", "{W} fires the {R} power shot. Legendary gear, legendary noise."],
	"sweet": ["Sweet spot! {W}'s {R} reaches what a club racket can't.", "{W} stretches… and the {R} finds it. Gear matters!"],
	"carbon": ["CARBON SMASH! The {R} hits harder."],
	"fire": ["The ball is ON FIRE. Somebody bring water.", "5 hits! This rally deserves a replay."],
	"glass": ["Off the glass! The walls are part of the game, folks.", "GLASS! That's the padel signature, folks.",
		"Back wall rebound! Somebody frame that."],
	"smash": ["SMASH! Por tres, right out of the cage!", "What a smash! The terrace spilled their drinks."],
	"out": ["Straight into the glass, no bounce. OUT. That one hurts.", "OUT! Right idea, wrong wall."],
	"net": ["Into the net. So close!", "Net! The tape says no."],
	"back": ["Off the glass and back over the net. Nobody touched it. Point!"],
	"long": ["This rally needs a water break."],
	"mug": ["A mystery coffee mug is sneaking across the court..."],
	"mug_got": ["{W} drinks the mystery coffee. Whose mug WAS that??"],
	"mug_gone": ["The mug escaped. Nobody saw anything."],
	"mp": ["MATCH POINT! The next coffee is on the line."],
	"mp_friendly": ["MATCH POINT!"],
	"golden": ["Time's up and it's tied. GOLDEN POINT!"],
}
## The padel crowd's signs in a club (PadelCrowd has the office's), by seat; the green ones, the rest orange.
const PADEL_SIGNS := {"top": {1: "Vamos!", 4: "Por tres!", 7: "Bandeja!", 10: "+1", 13: "Smash it!", 16: "Go!"},
	"bottom": {1: "Go!", 4: "Vamos!", 7: "Golden point!", 10: "Smash it!"}}
const PADEL_SIGNS_GREEN := ["Vamos!", "Por tres!"]
## The faint words on a club's padel court (the office's say AGENT OFFICE · PADEL OPEN).
const PADEL_TURF := ["FRIENDS", "CLUB", "PADEL", "OPEN"]
## The club's life in the news line (LifeCrowd.line_now): what someone does now, said after their name ("Dana · rallies
## with Omer on court 2"). {0} is who is with them (life_line: "Omer", "Omer and Ben", "Omer, Ben and Kai"). The padel
## club's own words, short and friendly: nobody is laughed at, and nothing counts points or pays.
const LIFE_LINES := {
	"court_rally": "rallies with {0} on court 2",
	"court_serve": "practises serves with {0} on court 2",
	"court_volley": "practises volleys with {0} on court 2",
	"court_smash": "practises lobs and smashes with {0} on court 2",
	"footwork": "does footwork by court 2",
	"talk_bar": "chats with {0} at the bar",
	"talk_terrace_w": "chats with {0} on the terrace",
	"talk_terrace_e": "chats with {0} on the terrace",
	"talk_courtside": "chats with {0} between the courts",
	"alone_bar": "has a drink at the bar",
	"alone_terrace_w": "waits for a friend on the terrace",
	"alone_terrace_e": "waits for a friend on the terrace",
	"alone_courtside": "watches the courts",
	"drink": "gets a drink at the bar",
	"board": "reads the club board",
	"shop": "looks around the club shop",
	"balls": "collects the balls",
	"stretch": "stretches by the centre court",
	"walk": "walks round the courts",
	"rest": "takes a rest",
	"watch": "watches the practice on court 2",
	"night_rest": "rests under the lights",
	"night_talk": "talks quietly with {0}",
	"nap": "naps on the terrace",
	# the soccer club's own (SoccerLifeCrowd: its keys with "soccer_" in front; the others are the same as the padel club's)
	"soccer_pen_keeper": "keeps goal for {0}",
	"soccer_pen_shoot": "takes penalties with {0} in goal",
	"soccer_pass": "passes the ball with {0}",
	"soccer_keepup": "does keep-ups on the pitch",
	"soccer_sprint": "sprints along the side line",
	"soccer_footwork": "warms up by the pitch",
	"soccer_talk_clubhouse": "chats with {0} outside the clubhouse",
	"soccer_talk_board": "chats with {0} by the club board",
	"soccer_talk_stands": "chats with {0} by the stand",
	"soccer_talk_warmup": "chats with {0} at the warm-up",
	"soccer_alone_clubhouse": "waits for a friend outside the clubhouse",
	"soccer_alone_board": "reads the club board",
	"soccer_alone_stands": "watches the pitch by the stand",
	"soccer_alone_warmup": "waits for a friend at the warm-up",
	"soccer_drink": "gets a drink at the kiosk",
	"soccer_kit": "sets out the cones",
	"soccer_balls": "collects the balls by the goal",
	"soccer_stretch": "stretches at the warm-up",
	"soccer_walk": "walks round the pitch",
	"soccer_watch": "watches the practice on the pitch",
	"soccer_nap": "naps in the stand",
}

static var _seen: Dictionary = {}
static var _kind := ""
static var _known := false


## The sport of the world on screen ("padel", "soccer", or another world a pack names), "" in the office.
static func sport() -> String:
	var o := Feed.office()
	if not _known or not is_same(o, _seen):
		_seen = o
		_known = true
		var k := WorldTheme.kind_of(o)
		_kind = "" if k == WorldTheme.OFFICE else k
	return _kind


## True in a sport world: a club of friends, with a club's words (and in the school, which speaks as a club does,
## with the class's nouns).
static func is_club() -> bool:
	return not sport().is_empty()


## True in the school: a class of children and their teacher, with the school's words.
static func is_school() -> bool:
	return sport() == "school"


## The world's text: the office's (`text % args` with values, in the office's own words: office_of) in the office, the
## club's in a sport world (CLUB). A context ("player") picks the club's text of a text the office uses twice; the
## office's text has no context.
static func of(text: String, args: Array = [], context := "") -> String:
	var k := sport()
	if k.is_empty():
		return office_of(text, args)
	return club_of(text, k, args, context)


## The office's text with its values, in the office's own words where its theme names them (OFFICE_WORDS); exactly
## `text % args` (or `text`) where it names none, or for a text that says none of them. A caller that knows it is in
## the office (the office's padel game) asks here; any other asks `of`. A name among the values comes isolated
## (name_in), and the sentence then goes through sentence().
static func office_of(text: String, args: Array = []) -> String:
	var t: Variant = OFFICE_WORDS.get(text)
	var own := office_words() if t != null else {}
	var s := with_words(_without_prs(String(t)), own, not args.is_empty()) if not own.is_empty() else _without_prs(text)
	return sentence(s % args) if not args.is_empty() else s


## An office's text, before its values: where the office has no pull requests, as the feed says (office.features.
## pull_requests false: its own board is its only source), what a match's loser owes is a review of the winner's work.
## Any other office, and any other text, keeps its words.
static func _without_prs(text: String) -> String:
	if not text.contains("PR") or Feed.feature("pull_requests"):
		return text
	return text.replace("PR review", "review").replace("'s PR", "'s work")


## The office's own words from its theme (own_words of the feed's office.theme).
static func office_words() -> Dictionary:
	return own_words(Feed.office().get("theme"))


## An office theme's own words for the texts of OFFICE_WORDS: place, Place, a/an, place_icon, seat and upgrades_label;
## each the office's own where the theme is silent (office, 🏢, desk, "<Place> upgrades"). {} when the theme names
## none of them (or is not an object): the office's texts stay as they are. The place and the seat stand in a sentence
## as the office wrote them, but a capital first letter goes small where the rest is small ("Lab": "lab"; "AI lab",
## "VR bench" and "Example Lab" keep their capitals; {Place} has the capital, but a word with a capital after a small
## letter stays as written: "iPad lab", "eBike shed", "macOS lab"). Each word is one line and at most the spec's length
## (one_line, WORD_MAX), and a right-to-left one is isolated from the sentence around it (word_in).
static func own_words(theme: Variant) -> Dictionary:
	var t: Dictionary = theme as Dictionary if theme is Dictionary else {}
	var place := _in_sentence(_theme_word(t, "place"))
	var icon := _theme_word(t, "place_icon")
	var seat := _in_sentence(_theme_word(t, "seat"))
	var label := _theme_word(t, "upgrades_label")
	if place.is_empty() and icon.is_empty() and seat.is_empty() and label.is_empty():
		return {}
	place = place if not place.is_empty() else OFFICE_PLACE
	var cap := place if _keeps_small(place) else place.left(1).to_upper() + place.substr(1)
	return {"place": word_in(place), "Place": word_in(cap), "a/an": article(place), "place_icon": word_in(icon) if not icon.is_empty() else OFFICE_ICON,
		"seat": word_in(seat) if not seat.is_empty() else OFFICE_SEAT, "upgrades_label": word_in(label) if not label.is_empty() else word_in(cap) + " upgrades"}


## Whether a word keeps its small first letter at the start of a sentence: its first word has a capital after a small
## letter (iPad, eBike, mRNA, pH, macOS).
static func _keeps_small(word: String) -> bool:
	var first := word.get_slice(" ", 0)
	for i in range(1, first.length()):
		if first[i - 1] != first[i - 1].to_upper() and first[i] != first[i].to_lower():
			return true
	return false


static func _theme_word(theme: Dictionary, key: String) -> String:
	var v: Variant = theme.get(key)
	return one_line(v as String, int(WORD_MAX[key])) if v is String else ""


## A word as it stands in a sentence: as the office wrote it, but a capital first letter goes small where the rest
## has small letters and no capitals ("Lab", "Bench": "lab", "bench"; "AI lab", "B2" and "Example Lab" stay).
static func _in_sentence(word: String) -> String:
	var rest := word.substr(1)
	if rest != rest.to_lower() or rest == rest.to_upper():
		return word
	return word.left(1).to_lower() + rest


## A text from the office for one line of the app (a theme's word, a wing's name: Words.wing_name): without the spaces
## at its ends, at most `most` characters, each control character in it (a new line, a tab) a space, and no direction
## control (DIRECTION_CONTROLS: one would turn the rest of a sentence around; they are invisible, so the text reads as
## its writer saw it without them, where a space would add a gap). A text too long is cut after its last whole sign
## (a grapheme: an emoji with its joiners and skin tone, a flag, a letter with its accents), never inside one. The
## server refuses all of these (the spec's oneLine and lengths); an app does not trust a feed for it.
static func one_line(text: String, most: int) -> String:
	return _one_line(text, most, [])


## A sentence from the server for one line of the app (an event's text and speech, a beat's lines and its topic, a
## score line, a commentary line, a title: OfficeDirector._clean_lines and _clean_topic, and the other places that show
## one): as one_line, but it keeps the direction marks (DIRECTION_MARKS) and the isolates around names (FSI ... PDI), as
## the spec's sentenceLine does, and it goes through sentence(): its isolates balanced, and a mark in front where Godot
## needs one. A Hebrew or Arabic sentence with a Latin word in it often needs a mark so that its words show in the right
## order, and a name in a sentence its isolate (name_in). The other direction controls (the embeddings, the overrides
## and the isolates LRI and RLI) are taken out, as one_line takes them out: one would turn the rest of the line around.
## At most `most` characters with the isolates' ends and the mark, cut after a whole sign as one_line cuts, and never
## with an isolate left open; with no `most`, as long as it is (a server's sentence the app shows whole).
static func sentence_line(text: String, most := -1) -> String:
	var s := balanced(_one_line(text, most + 1 if most >= 0 else text.length() + 1, SENTENCE_KEEPS))
	var out := _with_mark(s)
	if most < 0 or out.length() <= most:
		return out
	var ends := TextServerManager.get_primary_interface().string_get_character_breaks(s)
	var n := 0
	while n < ends.size() and ends[n] <= most:
		n += 1
	while n > 0:   # the isolates' ends and the mark take a little room: a sign less, until it fits
		out = _with_mark(balanced(s.left(ends[n - 1]).strip_edges()))
		if out.length() <= most:
			return out
		n -= 1
	return ""


## A name inside a sentence the app builds ("%s beat %s 6–4", "%s joined"): isolated, FSI before it and PDI after it
## (spec/docs/model.md, Names), so that a right-to-left name (Hebrew, Arabic) does not turn the words and numbers
## around it: "Ana beat <a Hebrew name> 6–4" would show 4–6, and a "!" after the name would show on its far side. The
## name is one line first (one_line): it holds no direction control of its own, so the isolate stays whole. A name
## alone (a name tag, a list row, a field) needs none: a label shows it in its own direction. The sentence then goes
## through sentence(), which puts a mark in front of it where Godot needs one. An empty name stays empty.
static func name_in(name: String) -> String:
	var n := _one_line(name, name.length(), [])
	return FSI + n + PDI if not n.is_empty() else ""


## An office's own word in a sentence the app builds or beside a number (its theme's place and seat, its currency's
## symbol, an item's reference): one with a letter of a right-to-left script is isolated as a name is, with the mark of
## the app's own direction in front, so that it turns neither the sentence that starts with it nor the number next to
## it ("<a Hebrew symbol> 40 to start with"). Any other word is as it is: it reads the way the app's sentences do.
static func word_in(word: String) -> String:
	for i in word.length():
		if _rtl_letter(word.unicode_at(i)):
			return LRM + name_in(word)
	return word


## A line of the club's life (LIFE_LINES) for `key`, with the names of who is with them ("Omer", "Omer and Ben",
## "Omer, Ben and Kai"), each isolated (name_in); "" for a key it does not know, or a line that needs names and has none.
## `lines`: another world's own lines in place of the clubs' (the classroom's: SchoolWorld.LIFE_LINES).
static func life_line(key: String, names: Array = [], lines: Dictionary = LIFE_LINES) -> String:
	var t := Hebrew.say(String(lines.get(key, "")))
	if t.is_empty() or (t.contains("{0}") and names.is_empty()):
		return ""
	var parts := PackedStringArray()
	for n: Variant in names:
		parts.append(name_in(String(n)))
	var who := ""
	if parts.size() == 1:
		who = parts[0]
	elif parts.size() > 1:
		who = ", ".join(parts.slice(0, parts.size() - 1)) + Hebrew.pick(" and ", " ו") + parts[parts.size() - 1]
	return sentence(t.replace("{0}", who))


## A sentence for a label, as the app built it with its names (name_in) or as the server sent it: its isolates balanced
## (a PDI with no open isolate goes, an isolate still open at the end is closed, and one deeper than ISOLATE_DEPTH goes
## with its PDI), and the mark of its own direction in front where Godot would lay it out the other way (needs_mark).
## A text without an isolate stays as it is.
static func sentence(text: String) -> String:
	if not text.contains(FSI) and not text.contains(PDI):
		return text
	return _with_mark(balanced(text))


## A text of several lines (an answer, a body): each line its own sentence (sentence()), as Godot lays out each line
## as its own paragraph.
static func sentence_lines(text: String) -> String:
	if not text.contains(FSI) and not text.contains(PDI):
		return text
	var lines := text.split("\n")
	for i in lines.size():
		lines[i] = sentence(lines[i])
	return "\n".join(lines)


## Whether Godot lays a text out from right to left (a label's auto direction): by the first strong letter of the
## whole text, also one inside an isolate (ICU's ubidi_getBaseDirection); a text without one, as the app's language
## (left to right).
static func is_rtl(text: String) -> bool:
	return _first_strong(text, false) == "R"


## The characters that give a text its direction, as first and last code points in hex: the letters of every script, and
## the signs that count as letters (a flag, a Roman numeral, a circled or a squared letter, the digits of the Indic and
## other scripts, the Hebrew maqaf, geresh and gershayim, the Arabic question mark): Unicode's bidirectional classes L,
## R and AL, as Godot's text server reads them (test_names_in_sentences compares). Which way one reads: _rtl_letter. A
## range may go over code points that no character has yet, and over marks that combine with its script's letters: no
## text starts with those. The same list as the server's (one-line.ts; its test compares the two).
const STRONG := "41-5a 61-7a aa b5 ba c0-d6 d8-f6 f8-2b8 2bb-2c1 2d0-2d1 2e0-2e4 2ee 370-373 376-37d 37f 386 " \
	+ "388-3f5 3f7-589 5be-5f4 608 60b 60d 61b-64a 66d-6d5 6e5-6e6 6ee-6ef 6fa-7f5 7fa-88f 8a0-8c9 904-9f1 9f4-9fa " \
	+ "9fc-af0 af9-bf2 c05-c77 c7f-e33 e40-f38 f40-138f 13a0-13fd 1401-167f 1681-169a 16a0-17da 17dc-17e9 1810-191e " \
	+ "1946-19da 1a00-1fbc 1fbe 1fc2-1fcc 1fd0-1fdb 1fe0-1fec 1ff2-1ffc 2071 207f 2090-209c 2102 2107 210a-2113 2115 " \
	+ "2119-211d 2124 2126 2128 212a-212d 212f-2139 213c-213f 2145-2149 214e-214f 2160-2188 2336-237a 2395 249c-24e9 " \
	+ "26ac 2800-28ff 2c00-2ce4 2ceb-2cf3 2d00-2dde 3005-3007 3021-3029 3031-3035 3038-303c 3041-3096 309d-309f " \
	+ "30a1-30fa 30fc-31bf 31f0-321c 3220-324f 3260-327b 327f-32b0 32c0-32cb 32d0-3376 337b-33dd 33e0-33fe 3400-4dbf " \
	+ "4e00-a48c a4d0-a60c a610-a66e a680-a6f7 a722-a787 a789-a822 a830-a837 a840-a873 a882-ab69 ab70-fb28 fb2a-fbc2 " \
	+ "fbd3-fd3d fd50-fd8f fd92-fdc7 fdf0-fdfc fe70-fefc ff21-ff3a ff41-ff5a ff66-ffdc 10000-10100 10102-1013f " \
	+ "1018d-1018e 101d0-102d0 10300-1091b 10920-10b35 10b40-10d23 10d4a-10d65 10d6f-10d8f 10e80-10ecf 10ed9-1104d " \
	+ "11066-11659 11680-11fd4 11fff-16fe1 16fe3-1bc9f 1ccd6-1ccef 1cf50-1d16c 1d183-1d1e8 1d2c0-1d2f3 1d360-1d6c0 " \
	+ "1d6c2-1d6da 1d6dc-1d6fa 1d6fc-1d714 1d716-1d734 1d736-1d74e 1d750-1d76e 1d770-1d788 1d78a-1d7a8 1d7aa-1d7c2 " \
	+ "1d7c4-1d7cb 1d800-1e2f9 1e4d0-1eebb 1f110-1f12e 1f130-1f169 1f170-1f1ac 1f1e6-1f251 20000-33479"
## Where the ranges of STRONG begin and where they have ended, in order: a code point is in a range when the number of
## these at or under it is odd.
static var _strong_edges := _edges(STRONG)


static func _edges(ranges: String) -> PackedInt32Array:
	var out := PackedInt32Array()
	for r: String in ranges.split(" "):
		out.append(r.get_slice("-", 0).hex_to_int())
		out.append(r.get_slice("-", 1).hex_to_int() + 1)   # a range of one is written once: get_slice gives it again
	return out


## The direction of a text's first strong character (STRONG): "R" for one of a right-to-left script (_rtl_letter) or a
## right-to-left mark (RLM, ALM), "L" for any other or LRM, "" for none. With `outside`, one inside an isolate does not
## count (Unicode's rule for a paragraph's direction); without, every one counts (Godot's rule). Read character by
## character, as the server's one-line.ts reads it: no text is laid out, so a label drawn every frame (the padel HUD's)
## can ask each time.
static func _first_strong(text: String, outside: bool) -> String:
	var depth := 0
	for i in text.length():
		var u := text.unicode_at(i)
		if u == 0x2066 or u == 0x2067 or u == 0x2068:
			depth += 1
		elif u == 0x2069:
			depth = maxi(0, depth - 1)
		elif outside and depth > 0:
			continue
		elif u == 0x200e:
			return "L"
		elif u == 0x200f or u == 0x061c:
			return "R"
		elif _strong_edges.bsearch(u, false) % 2 == 1:
			return "R" if _rtl_letter(u) else "L"
	return ""


## Whether a strong character (STRONG) is of a right-to-left script: Hebrew, Arabic, Syriac, Thaana, N'Ko, Samaritan,
## Mandaic and the Arabic supplements (U+0590 to U+08FF), the Hebrew and Arabic presentation forms, and the blocks of
## the other planes that hold only right-to-left scripts (U+10800 to U+10FFF: Hanifi Rohingya, Old Uyghur and others;
## U+1E800 to U+1EFFF: Adlam, Mende Kikakui and others). The same ranges as the server's one-line.ts.
static func _rtl_letter(u: int) -> bool:
	return (u >= 0x0590 and u <= 0x08ff) or (u >= 0xfb1d and u <= 0xfdff) or (u >= 0xfe70 and u <= 0xfeff) \
		or (u >= 0x10800 and u <= 0x10fff) or (u >= 0x1e800 and u <= 0x1efff)


## Whether a sentence needs a direction mark in front: Godot reads its direction from its first strong letter, also
## one inside a name's isolate, where Unicode's rule (and the sentence's own words) skip the isolates. So a sentence
## that starts with a right-to-left name ("<name> joined 2 days ago.", "🏆 <name> won") would be laid out from right
## to left as a whole, and a Hebrew sentence that starts with a Latin name from left to right.
static func needs_mark(text: String) -> bool:
	if not (text.contains(FSI) or text.contains(char(0x2066)) or text.contains(char(0x2067))):
		return false
	return (_first_strong(text, false) == "R") != (_first_strong(text, true) == "R")


## `text` with the mark of its own direction in front where it needs one (needs_mark): RLM for a right-to-left
## sentence, LRM for the others.
static func _with_mark(text: String) -> String:
	if not needs_mark(text):
		return text
	return (RLM if _first_strong(text, true) == "R" else LRM) + text


## `text` with its isolates (FSI ... PDI) balanced: a PDI with no open isolate goes, one deeper than ISOLATE_DEPTH goes
## with its PDI, and each isolate still open at the end is closed there (also a bubble's last line before its "…":
## FloatText.fit_lines).
static func balanced(text: String) -> String:
	if (not text.contains(FSI) and not text.contains(PDI)) or _is_balanced(text):
		return text
	var out := ""
	var depth := 0
	var deeper := 0
	for c: String in text:
		if c == FSI:
			if depth >= ISOLATE_DEPTH:
				deeper += 1
				continue
			depth += 1
		elif c == PDI:
			if deeper > 0:
				deeper -= 1
				continue
			if depth == 0:
				continue
			depth -= 1
		out += c
	return out + PDI.repeat(depth)


## Whether `text`'s isolates are balanced as they are: each PDI closes an open isolate, none is deeper than
## ISOLATE_DEPTH and none is left open (as name_in builds a sentence, and as a server's sentenceLineText sends one).
static func _is_balanced(text: String) -> bool:
	var depth := 0
	var at := 0
	while true:
		var f := text.find(FSI, at)
		var p := text.find(PDI, at)
		if f < 0 and p < 0:
			return depth == 0
		if f >= 0 and (p < 0 or f < p):
			depth += 1
			if depth > ISOLATE_DEPTH:
				return false
			at = f + 1
		else:
			depth -= 1
			if depth < 0:
				return false
			at = p + 1
	return false


## one_line and sentence_line: the direction controls in `keep` stay, the others are taken out.
static func _one_line(text: String, most: int, keep: Array) -> String:
	var out := ""
	for c: String in text.strip_edges():
		var u := c.unicode_at(0)
		if u in DIRECTION_CONTROLS and not keep.has(u):
			continue
		out += " " if u < 0x20 or (u >= 0x7f and u < 0xa0) or u == 0x2028 or u == 0x2029 else c
		if out.length() > most:   # one past the most: enough to see where the last whole sign before it ends
			break
	if out.length() > most:
		var cut := 0
		for end: int in TextServerManager.get_primary_interface().string_get_character_breaks(out):
			if end > most:
				break
			cut = end
		out = out.left(cut)
	return out.strip_edges()


static var _sounds: Array = []   ## article's rules, made once: [RegEx, "a" or "an"]; the first that matches answers
## article's capitals, made once: [a word in capitals, the starts an English word has, U said "you", three letters
## that are not a word]
static var _caps: Array = []


## "a" or "an" before a word, as it sounds (rules after Lingua::EN::Inflect's): an office, a lab, an atelier, an élan;
## a unit, a user, a utopia, a ukulele, a one-off, a oneness, a euro, a Ouija; an hour, an heir, an honor (a Honolulu).
## Capitals are said as a word or letter by letter (_said_as_word): a NASA lab, a SPA, a SKY LOUNGE, an UPPER DECK, an
## HOUR ROOM, a EURO CORNER, a UNESCO room, a UCLA lab; an MBA lounge, an HVAC room, an NCAA lounge, an SUV garage,
## an AI lab, a UX studio. A letter on its own by its name (an X-ray lab, an e-bike shed; a T-shirt stand, a s'mores
## bar), and so is a small letter before capitals (an mRNA lab, an eSports arena; a pH lab); a number as it sounds (an
## 8-ball room, an 11th floor, an 18-hole course, an 11000 room; a 3D lab, a 110 club).
static func article(word: String) -> String:
	if _sounds.is_empty():
		for rule: Array in [
				["^(8|1[18](\\d{3})*(?!\\d)|1[18]\\d\\d(?!\\d))", "an"],   # eight, eleven, eighteen (eleven hundred, thousand)
				["^\\d", "a"],
				["^[aefhilmnorsxAEFHILMNORSX](?![A-Za-z]|'[a-z])", "an"],   # a letter on its own: ay, ee, ef, aitch, ex ...
				["^[A-Za-z](?![A-Za-z]|'[a-z])", "a"],
				["^[aefhilmnorsx](?=[A-Z])", "an"],   # a small letter before capitals, by its name: an mRNA lab
				["^[a-z](?=[A-Z])", "a"],
				["(?i)^x[^aeiouy]", "an"],   # an Xbox
				# a euro, a one-off, a oneness (not an onerous), a Ouija, a unit, a utopia
				["(?i)^(e[uw]|one(?!r)|once(?![a-z])|oui|uni([^nmd]|mo)|u[bcfhjkqrst][aeiou])", "a"],
				["(?i)^(ut[th]|hour|honest|honou?r|heir|[aeiouàáâãäåæèéêëìíîïòóôõöøœùúûüÀÁÂÃÄÅÆÈÉÊËÌÍÎÏÒÓÔÕÖØŒÙÚÛÜ])", "an"]]:
			_sounds.append([RegEx.create_from_string(String(rule[0])), String(rule[1])])
		_caps = [RegEx.create_from_string("^[A-Z]{2,}(?![a-z])"),
			# how English words start before their first vowel, for the letters whose names start with a vowel's sound
			# (ef, aitch, el, em, en, ar, es, ex); Y is a vowel there, but not before one (NYU)
			RegEx.create_from_string("^(F[LR]?|FJ|H|LL?|MN?|N|RH?|S(C[HR]?|HR?|K|L|M|N|P[HLR]?|QU|TR?|V|W)?|X|XYL)([AEIOU]|Y(?![AEIOU]))"),
			RegEx.create_from_string("^(UE|U[B-DF-HJ-NP-TV-Z][AEIOU]|U[CK])"),
			# a consonant, a vowel and an H, J, Q or V (SUV, HIV, NIH); a Y between two others (NYC)
			RegEx.create_from_string("^[^AEIOUY][AEIOU][HJQV]$|^.Y[^AEIOUY]$")]
	var w := word.strip_edges()
	var caps := (_caps[0] as RegEx).search(w)
	if caps != null:
		var c := caps.get_string()
		if not _said_as_word(c):
			return "an" if "AEFHILMNORSX".contains(c.left(1)) else "a"   # letter by letter: by the first letter's name
		if (_caps[2] as RegEx).search(c) != null:
			return "a"   # a word whose U says "you": a UNESCO room, a UEFA pitch, a UNIT, a UCLA lab, a UKRAINE desk
		w = c.to_lower() + w.substr(c.length())   # a word in capitals sounds as the word does
	for rule: Array in _sounds:
		if (rule[0] as RegEx).search(w) != null:
			return String(rule[1])
	return "a"


## Whether a word in capitals (two letters or more) is said as a word, else letter by letter. For the letters whose
## names start with a vowel's sound (F, H, L, M, N, R, S, X), a word starts as English words do (not NC, HV, RS, LS,
## MP, SF or LG: an NCAA lounge, an HVAC room, an MRI, an FBI) and has a vowel after its start (Y too: a SKY LOUNGE);
## two letters are a word when they end in I, O, U or Y (a MY ROOM, a NO NAME BAR, a HI-FI ROOM; an LA office), three
## when they are not a consonant, a vowel and an H, J, Q or V (a SPA, a SEA VIEW, a LOO, a SUN DECK; an SUV, an HIV
## clinic, an NIH lab) and have no Y inside (an NYC office); SPELLED is said letter by letter. A word that starts with
## a vowel: four letters or more with a vowel after the first (an UPPER DECK, a EURO CORNER, a USSR room by letters),
## and ONE and EWE; else letter by letter (an AI lab, an EU desk, an IOU desk, a UFO room). The other letters' names
## start as their words do: either way "a".
static func _said_as_word(c: String) -> bool:
	if c in SPELLED:
		return false
	var first := c.left(1)
	if "AEIOU".contains(first):
		if c.length() < 4:
			return c == "ONE" or c == "EWE"
		for ch: String in c.substr(1):
			if "AEIOUY".contains(ch):
				return true
		return false
	if not "FHLMNRSX".contains(first) or (_caps[1] as RegEx).search(c) == null:
		return false
	if c.length() == 2:
		return "IOUY".contains(c.substr(1))
	return c.length() > 3 or (_caps[3] as RegEx).search(c) == null


## A text of OFFICE_WORDS with the words in it: each {name} that `words` has, once (a word that holds "{seat}" stays as
## it is); `escape` doubles a word's "%" for a text that takes values after (`% args`).
static func with_words(template: String, words: Dictionary, escape := false) -> String:
	var out := ""
	var i := 0
	while i < template.length():
		if template[i] == "{":
			var j := template.find("}", i + 1)
			var key := template.substr(i + 1, j - i - 1) if j > i else ""
			if words.has(key):
				var w := String(words[key])
				out += w.replace("%", "%%") if escape else w
				i = j + 1
				continue
		out += template[i]
		i += 1
	return out


## A club's text for one sport (a caller that knows it is in a club: the padel game, which reads the world once); the
## school's for "school" (school_text).
static func club_of(text: String, kind: String, args: Array = [], context := "") -> String:
	var key := context + "|" + text if not context.is_empty() else text
	var w: Variant
	if kind == "school":
		w = school_text(key)
	else:
		w = CLUB.get(key)
		if w is Dictionary:
			w = (w as Dictionary).get(kind, (w as Dictionary).get("", null))
	var translate := Hebrew.enabled and kind in ["school", "padel"]
	if w == null:
		var source := Hebrew.say(text) if translate else text
		return sentence(source % args) if not args.is_empty() else source
	return sentence(fill(Hebrew.say(String(w)) if translate else String(w), args))


## A text in the words of a world that is not open yet, from its theme alone (the card that asks about an invite link:
## the theme in the office's discovery document, OfficePeek.theme_in): a club's in a sport world (club_of), and the
## office's text exactly in an office and where the theme is not known (""). An office's own words (its place, its
## seats) come with its feed only.
static func for_theme(text: String, theme: String) -> String:
	return text if theme.is_empty() or theme == WorldTheme.OFFICE else club_of(text, theme)


## The school's text for an office text (`key`: the text, after its context word if it has one), with its values as
## {0} {1} ...: its own (SCHOOL), else a club's (the one for no sport in particular) in the class's nouns; null where
## the office's text stands.
static func school_text(key: String) -> Variant:
	if SCHOOL.has(key):
		return SCHOOL[key]
	var w: Variant = CLUB.get(key)
	if w is Dictionary:
		w = (w as Dictionary).get("", null)
	return class_nouns(String(w)) if w != null else null


## A club's text in the class's nouns (CLASS_NOUNS), a whole word at a time and in the word's own case: "The club's
## bots" -> "The class's helpers", "CLUB" -> "CLASS"; "clubhouse" stays.
static func class_nouns(text: String) -> String:
	if _nouns == null:
		_nouns = RegEx.create_from_string("(?i)\\b(" + "|".join(CLASS_NOUNS.keys()) + ")\\b")
	var out := ""
	var at := 0
	for m in _nouns.search_all(text):
		var word := m.get_string()
		var to: String = CLASS_NOUNS[word.to_lower()]
		if word.length() > 1 and word == word.to_upper():
			to = to.to_upper()
		elif word[0] != word[0].to_lower():
			to = to[0].to_upper() + to.substr(1)
		out += text.substr(at, m.get_start() - at) + to
		at = m.get_end()
	return out + text.substr(at)


## A club's text with its values: {0} is the first, {1} the second... (each read once, so a value that holds "{1}"
## stays as it is); a whole number that came as a float reads as the office's %d does ("25", not "25.0").
static func fill(template: String, args: Array) -> String:
	if args.is_empty():
		return template
	var out := ""
	var i := 0
	while i < template.length():
		var c := template[i]
		if c == "{":
			var j := template.find("}", i + 1)
			var n := template.substr(i + 1, j - i - 1) if j > i else ""
			if not n.is_empty() and n.is_valid_int() and int(n) < args.size():
				var v: Variant = args[int(n)]
				out += str(int(v)) if typeof(v) == TYPE_FLOAT and is_equal_approx(v, roundf(v)) else str(v)
				i = j + 1
				continue
		out += c
		i += 1
	return out
