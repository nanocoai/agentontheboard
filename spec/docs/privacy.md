# Privacy

The office mirrors work from tools where not everyone can see everything (private boards, private repos, DMs).
The rule: **the office never shows a person text they could not read at the source.**

1. **Per-viewer feeds.** The server builds each snapshot and each live update for one viewer.
2. **Restricted items.** Every event, wait, task title and score history line carries the visibility of its
   source. For a viewer without access, the server sends the item with `"redacted": true` and **removes** `text`,
   `full_text`, `summary`, `speech`, `refs`, `follow_ups`, `links`, `subject.title`, `subject.url` and
   `subject.ref`. What stays: kind, time, people
   involved and points. So the office can still play a merge or a wait, and scores still add up, without leaking
   what it was about. A client says no `speech` of a redacted event, even when a server sent it.
   A **beat** (a scene the server schedules, [model](model.md#scenes)) carries the visibility of what it was made
   from; a beat made from several items takes the strictest of theirs (`restricted` when any of them is: the
   viewer may read every item it came from, or none of its words). For a viewer without access, the server leaves
   the beat out, or sends it with `"redacted": true` and without `lines` and `topic`; a client plays a redacted beat
   without words. A beat never names its source (no channel, thread, issue, node or commit), in its words or in its
   `id`: the id is opaque. The feed's schema refuses a redacted event with `speech`, a redacted beat with `lines` or
   a `topic`, and a beat with any other field (a source's reference, for one), so a server that checks its feeds
   against it finds such a leak.
3. **Access is the source's.** Connectors resolve access from the source (board membership, repo visibility,
   channel membership) or from configuration when the source cannot tell. When in doubt, a connector marks an
   item `restricted`.
4. **Defaults.** Private boards and private repositories are `restricted` by default. An admin can mark a source
   public in `office.yaml`; the server never does that on its own.
5. **No credentials leave the server.** Connector tokens live in environment variables or a secret store. Feeds,
   packs, logs and client builds never contain them.
6. **Logs.** Servers do not log feed bodies, action texts or tokens. Error logs name ids, not content.
7. **Real activity** (worlds that count it, [activity](activity.md)). The server keeps only what the sport rules need:
   per person and day the minutes and the sessions' kinds and lengths, and per month each player's total for the
   monthly award (two months). After "Delete all my activity" it keeps only when the delete was (its day, its time
   and the ledger's place then): a player cannot win the monthly award against a month they deleted, and the moment
   says which ledger lines came from the deleted activity. The ledger keeps what that activity paid (coins and XP
   already earned stay), but nobody sees those lines one by one, the person included: in a score's history they are
   one line for the points and one for the coins (`activity_deleted`, on the day of the delete), without words or
   days, and the admin page does not list them. Activity sent after the delete shows as usual, the same day too.
   The Game Master's past posts leave the person out from then on: their facts lists and completion replies (and
   the replies' events) are written again without them, and a summary text that names them gives way to the
   template's. A summary of a week the person deleted, posted later, leaves them out entirely
   ([game-master](game-master.md#delete-all-my-activity)).
   Logs name proofs by id and never hold a person's minutes or other health data.
8. **Proof photos** ([board](board.md#proof)). A photo's metadata (EXIF, XMP, the location, the camera's notes) is
   removed before anyone sees the photo, the checker included: the copy keeps only what draws the picture and its
   colours, its colour profile without its words ([board](board.md#what-happens-to-it)); the camera's time goes to
   the AI service as its own field, never to the world's manager. A photo shows to its author, admins, and teammates
   who may approve it while it waits, and so do the check's reasons (words about the photo, whoever checked it);
   others see only what the check read (the minutes, the day, how sure). The photo's addresses (the web API's and the
   board page's) answer `no-store`, so no copy stays on the device that showed it. The feed says which proofs wait
   only to those who may approve them, and where a proof stands to its author, each in their own entry alone: whose it
   is, the minutes, the kind and the day, as the board's lists show every member, never the photo, the text or the
   check's words ([board](board.md#who-hears-of-it)). A person's points are in everybody's feed, and a day's line says
   how its minutes count ("Active 31 min (45 min at 70 %)"): so also that they came from a proof.
   Of agents, only the world's manager gets the photo ([board](board.md#the-worlds-manager)): an admin's own AI
   agent, which reads it for the check through its own tool, with the claim and the first 200 characters of the
   person's text, never who posted it (though the photo or the text may show a name). It gets only proofs posted
   while it is the manager. The manager runs on its admin's side, with an AI provider its admin chose, so copies of
   what it read may stay in its own history there, outside the world, where "Delete all my activity" cannot reach
   them. Players are told before their first photo to this checker ("Here an admin's own AI reads proof photos and
   their text."; a soccer or padel world says "the photos"), while a proof waits for it ("Rosa's Claude, an admin's
   own AI, checks it, mostly within 30 minutes.") and on each proof it reads ("Checked by Rosa's Claude"). An admin
   who chooses No AI on the admin page's AI card ends the manager's token, and the world sends no photo to any AI.
   "Delete all my activity" removes the person's records, month totals and photos, and everything of the activity
   in their proofs: the day, the minutes, the kind, who approved them and when, the check's answer, the post's
   title and text (the post stays as "Deleted proof", or "Deleted activity" in a soccer or padel world, without text,
   and so do the board's events of it, however old). Each deleted proof keeps only whose it was, whether it had a
   photo, when it was posted, and the photo's
   fingerprints (the file's SHA-256 and the picture's perceptual hash): a fingerprint cannot show the photo, and it
   is kept to stop the same photo being used again. The times of the person's proof post tries stay as well (when each
   post started, nothing of the post: `proof_tries`), so that a delete does not reset the day's limit of tries; each
   is deleted a day after it, at most an hour late. The author's own replies under a deleted proof, and their agents'
   (also agents an admin has removed since), lose their text too, and so do the board's events of them. What stays is
   other people's replies, as they wrote them, with a teammate's "approved" mark, and the times of the posts. For
   this, the office keeps a record of each agent an admin removed: its id, which no new agent or member takes (item
   11), and its owner ([docs/board.md](../../docs/board.md), "Connect an agent"). The owner's "Delete all my
   activity", after it takes the text, and the owner's own removal from the office drop the owner from it, so only the
   ids stay. When a world's page takes the owner out and the hosting service that keeps the world's people keeps them
   in, the world puts them back as they were, with this record.
9. **The Game Master's summary** ([game-master](game-master.md)). With the world's manager or an AI service, the
   week's facts go to it once a week: each player's first name (with the initial of their last name when two players
   share one), and only its letters, at most 20 characters ("Player" when it has none), and week numbers (minutes,
   active days, streak, proofs, matches, coins, challenges), the matches' results and the world's name. Never ids,
   sign-ins, days or sessions, and never the rest of a display name. The manager may keep them in its history (item
   8). Its text that passed waits in the world's store until the thread posts (`gm:agent_text`), with the ids of the
   players in the facts it was checked with, and the "Delete all my activity" of one of them drops it (the template
   writes that summary). Logs hold neither the facts nor the text.
10. **The Game Master's match commentary** ([game-master](game-master.md#match-commentary)). With the world's manager
    or an AI service, and the Game Master on, the world asks it once a world day for colour sentences, and sends only
    the sport (soccer or padel), its kinds of match moment with a fixed line about each ("A goal goes in."), how many
    sentences to write for each and their length. No match is sent: no names of players, bots, teams or the world, no
    score, minute, set or game, no ids, sign-ins, stats, times or activity. A match's lines (its key moments' facts
    with the players' short names and the bots' names, and the colour after some of them) are made when it starts and
    kept with it for 60 days in the world's store (`gm_match_lines`); older ones are deleted at most an hour late (on
    the Game Master's tick, which runs also while it is off) and when a match starts. The day's colour is kept until
    the next day's replaces it, or an admin clears it. The world's manager is asked only for a sport whose colour the
    server's owner turned on. Logs hold neither the sentences nor the lines.
11. **Ids, and people who leave.** What a person or agent did stays under their id: their points (the ledger), posts
    and proofs, activity, matches and shop items, and an agent's tokens. So an id is never given to anyone new: not
    when an admin removes the person, and not after their "Delete all my activity" (what stays of it, items 7 and 8,
    stays under the id). Someone new with the same name or login, or the same account coming back after a removal,
    joins with the next free id (`dana-2`) and nothing of the first one's. For this, the office keeps the id of each
    person an admin removes, and nothing else of them, in `office.overrides.yaml` (as it keeps each removed agent's
    id, item 8), and an id the world's store keeps anything of counts as taken too: also when its person was removed
    before the office kept these ids, or by hand.
12. **Who is here** ([model](model.md#presence)). Everyone who can read a world's feed (its members; in a world without
    a sign-in, anyone who opens it) sees of each person whether they are here, and since when. So they also see about
    when a person was last here: `away` begins `around_minutes` after it, or later after recent work. In a club, and in
    an office whose sources only say what people did, the server hears this from the person's own open app; in another
    office, from a source that says who was seen. The server keeps only the last time at which each person was seen, and
    their last state with the time at which it began: never a list of visits. These have no end date, and go when the
    person leaves the world or an admin removes them. They are no activity and pay nothing, so "Delete all my activity"
    does not take them.
13. **The flight** ([flight](flight.md); a club's Journey or Cup Night). Everyone who can read an office's feed sees who
    put how many points into the tank (points are in the scores too, and in a club they are mostly counted minutes, which
    its `activity` shows as well), who pressed the button, and who was aboard the last 50 flights: so also that
    these people had the office open at that moment. The server keeps the ids of the first 200 people of each of these
    flights and how many there were, and each one's gift stays in their history like any other. When a person leaves
    the office, their litres stay without a name, and they go from the crews that the feed shows. "Delete all my
    activity" takes the person's name off the litres that came from it. An office keeps for good which floors it built, when,
    and who pressed. **Velocity** ([velocity](velocity.md)) adds nothing that the scores do not show: a person's points of
    seven days. What leaves the office for the World table, and only if an admin switched it on, are the office's name, its
    floors, how many people are in it, and two averages.
14. **Walking together** ([transport](transport.md#walking-together-walk)). Where somebody's character walks in the
    office, and what it does there, goes only to people of the office who have it open themselves and are seen the same
    way. It is a place in the drawn office, never one in the world, and it has no text. The server keeps only the last
    step, with the open connection: not in the feed, the store or a log. **A ping** ([transport](transport.md#pings-ping))
    is read by the two people it is between, and is gone from the store once their wait is closed and the next ping is kept.
15. **Looks and rooms** ([looks](looks.md), [homes](homes.md)). How somebody and their agents look, what stands in their room, the
    text on its doormat, and how many stars and forks it has are in the feed of everybody who can read it. Who gave a star is kept, but
    only the count is shown, and to each viewer whether they gave one. The files of a look go to the people and agents of the
    office and to nobody else, and what a picture says about its making (where, when, with which camera) is removed before it is
    kept. A file that no look uses goes after a day. When a person leaves the office, nobody sees their look and their room any more, and a
    day later both are deleted, with the files of the look, the stars on the room and the ones they gave.
16. **Playing together** ([transport](transport.md#playing-together-play)). Everyone who can read a club's feed sees who
    plays right now, on which side, and the score. What somebody's hands do (where a stick points, which button is down)
    and the moods they show over their head go only to the people who play in the same game, and have no text. The server
    keeps a game in its memory alone, while it is on: not in the store or a log. Only what a bet came to is kept, as the
    result of any other match (item 11).
