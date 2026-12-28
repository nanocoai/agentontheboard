#!/bin/bash
# market-show.sh <name> print|strike|sent:<item>|done:<upgrade>|given '[0.6, 1.2, …]' [w h scale] : the shows that are not a purchase in a shop,
#   photographed at these seconds: the receipt of the score desk, a try at the striker, a thing that a drone brings, the last coin for something
#   all want, a few coins from somewhere else. The draft of the page has to be there (tools/market.sh). Nothing is bought, no coin is spent.
#   PAGE, WAIT and AT as in market-buy.sh
cd "$(dirname "$0")/.." || exit 1; js=$(mktemp /tmp/market-show.XXXXXX); trap 'rm -f "$js"' EXIT
echo "const name = '$1', what = '$2', times = $3, wait = ${WAIT:-1.5}, stood = ${AT:-[0.2, 4.2]}" > "$js"
cat >> "$js" <<'J'
const notes = globalThis.notes = [], g = game.game, M = game.market, { inTower } = await import((globalThis.BASE ?? '/world/draft/') + 'office/things.js'); g.greet = null; await step(3); await game.tower.all?.(); const [how, id] = what.split(':'), home = { print: 'scoredesk', strike: 'smackbar', done: 'workshop' }[how]
const shop = M.shops.find(s => s.id === home), place = shop?.place ?? game.tower.places.find(p => p.kind === (globalThis.ROOM ?? 'kitchen')), f = place.floor, W = q => { const r = inTower(place.A, f, ...q); return Array.isArray(r) ? r : [r.x, r.y, r.z] }, m = W([stood[0], 0, stood[1]]); game.floor = f; g.me.pos.set(m[0], f * 4.2, m[2]); g.me.floor = f; g.me.on = g.me.inRoom = place; game.lift.y = game.lift.want = f * 4.2
const t0 = Math.PI + Math.PI / 2 - place.A; g.me.turn = t0; g.yaw = t0 - Math.PI; await step(4); for (let i = 0; i < 90 && !(M.all?.length); i++) await step(2); await step(Math.round(wait * 60)); let at = 0, end = 0, n = 0; const find = id => M.all.find(e => e.id === id) ?? M.all.find(e => e.name === id)
if (how === 'print') M.shows.print(); else if (how === 'strike') M.shows.strike(); else if (how === 'sent') M.show(find(id).data, g.me); else if (how === 'done') { const e = find(id); e.data.funded = e.data.goal; e.data.done = true; M.shows.donated({ upgrade: e.data, coins: 40 }) } else if (how === 'given') M.shows.donated({ upgrade: M.all.find(e => e.kind === 'upgrade').data, coins: 30 })
if (!M.show_) notes.push('no show'); for (const t of times) { const k = Math.max(1, Math.round((t - at) * 60)); for (let i = 0; i < k; i++) { await step(1); if (!end && !M.show_) end = at + (i + 1) / 60 } at += k / 60; await pic(`${what} ${t.toFixed(1)}`); await big(name + '-' + n++) }
notes.push(`${what}: over after ${end ? end.toFixed(2) : 'more than ' + at.toFixed(2)} s, me ${g.me.mode} in ${g.me.inRoom?.kind}, wears ${JSON.stringify(game.people.mine?.worn ?? null)}, eye ${M.shows.eye.on ? 'still away' : 'back'}`); for (let i = 0; i < 400 && (M.show_ || M.shows.eye.on); i += 4) await step(4)
await done(name)
J
tools/film.sh "${PAGE:-world/draft/?as=ada}" "$js" "${4:-1280}" "${5:-720}" "${6:-1}"; head -12 "work/$1.txt" 2>/dev/null | cut -c1-900
