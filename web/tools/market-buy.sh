#!/bin/bash
# market-buy.sh "<shop>:<item id> …" <name> '[0.3, 0.9, …]' [w h scale] : the show of a purchase, photographed at these seconds. Nothing is bought.
#   PAGE="world/draft/?as=ada&tier=phone" tools/market-buy.sh hats:top-hat buy '[…]' 390 844     the same on a phone
#   AT='[x, z]' where one stands (frame of the room), WAIT=seconds before it, FAST=second at which a key is pressed
cd "$(dirname "$0")/.." || exit 1; js=$(mktemp /tmp/market-buy.XXXXXX); trap 'rm -f "$js"' EXIT
cat > "$js" <<J
const list = '$1'.split(' '), name = '$2', times = ${3:-[0.3, 0.9, 1.5, 2.1, 2.8, 3.4, 4.0, 4.6, 5.4]}, stood = ${AT:-[0.2, 4.2]}, wait = ${WAIT:-1}, fast = ${FAST:-0}
J
cat >> "$js" <<'J'
const notes = globalThis.notes = [], g = game.game, M = game.market, { inTower } = await import((globalThis.BASE ?? '/world/draft/') + 'office/things.js'); g.greet = null; await step(3); await game.tower.all?.(); let n = 0
for (const what of list) {
  const [shopName, want] = what.split(':'), shop = M.shops.find(s => s.id === shopName); if (!shop) throw Error('no shop ' + shopName); const place = shop.place, f = place.floor
  const W = q => { const r = inTower(place.A, place.floor, ...q); return Array.isArray(r) ? r : [r.x, r.y, r.z] }; game.floor = f; const m = W([stood[0], 0, stood[1]]); g.me.pos.set(m[0], f * 4.2, m[2]); g.me.floor = f; g.me.on = g.me.inRoom = place; game.lift.y = game.lift.want = f * 4.2
  g.me.turn = shop.turn(Math.PI); g.yaw = shop.turn(0); await step(4); const e = M.all.find(e => e.id === want) ?? M.all.find(e => e.name === want) ?? shop.entries[0]; await step(Math.round(wait * 60))
  let at = 0, end = 0; if (e.kind === 'upgrade') { const u = { ...e.data, funded: (e.data.funded ?? 0) + 40 }; M.shows.donated({ upgrade: u, coins: 40 }) } else M.show(e.data, g.me); if (!M.show_) notes.push('no show in ' + shopName)
  for (const t of times) { const k = Math.max(1, Math.round((t - at) * 60)); for (let i = 0; i < k; i++) { if (fast && at + i / 60 >= fast && M.shows.now) M.shows.now.S.hurry = true; await step(1); if (!end && !M.show_) end = at + (i + 1) / 60 } at += k / 60; await pic(`${shopName} ${e.id} ${t.toFixed(1)}`); await big(name + '-' + n++) }
  notes.push(`${what} (${e.name}, ${e.price}): over after ${end ? end.toFixed(2) : 'more than ' + at.toFixed(2)} s, me ${g.me.mode} in ${g.me.inRoom?.kind}, wears ${JSON.stringify(game.people.mine?.worn ?? null)}, eye ${M.shows.eye.on ? 'still away' : 'back'}`); for (let i = 0; i < 400 && (M.show_ || M.shows.eye.on); i += 4) await step(4)
}
await done(name)
J
tools/film.sh "${PAGE:-world/draft/?as=ada}" "$js" "${4:-1280}" "${5:-720}" "${6:-1}"; head -12 "work/$2.txt" 2>/dev/null | cut -c1-700
