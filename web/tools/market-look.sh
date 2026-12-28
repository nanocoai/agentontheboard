#!/bin/bash
# market-look.sh <kind or kinds> <name> '[["front",[x,y,z],[x,y,z],fov], …]' [w h scale] : photographs of one room of the draft, eyes in the frame of the room
#   (its middle on the floor is 0 0 0, +z the open middle, -z the glass). The sheet is work/<name>.jpg; every picture also in full size as work/big/<name>-<n>.jpg.
#   PAGE="world/?as=ada" tools/market-look.sh …     looks at the real page
cd "$(dirname "$0")/.." || exit 1; js=$(mktemp /tmp/market-look.XXXXXX); trap 'rm -f "$js"' EXIT
cat > "$js" <<J
const kind = '$1', name = '$2', eyes = $3
J
cat >> "$js" <<'J'
const g = game.game, V = game.view ?? game.game.view, { inTower } = await import((globalThis.BASE ?? '/world/draft/') + 'office/things.js'); g.greet = null; await step(3); await game.tower.all?.(); let n = 0
for (const what of kind.split(' ')) {
  const place = game.tower.places.find(p => p.kind === what); if (!place) throw Error('no room of the kind ' + what)
  const W = q => { const r = inTower(place.A, place.floor, ...q); return Array.isArray(r) ? r : [r.x, r.y, r.z] }, f = place.floor
  game.floor = f; if (g.me.floor !== f) { const m = W([0, 0, 5.2]); g.me.pos.set(m[0], f * 4.2, m[2]); g.me.floor = f; game.lift.y = game.lift.want = f * 4.2 }
  { const m = W([1.9, 0, 5.3]); g.me.pos.x = m[0]; g.me.pos.z = m[2] } await step(16)
  for (const [t, eye, at, fov] of eyes) { const e = W(eye), a = W(at); V.own = c => { c.position.set(...e); c.up.set(0, 1, 0); c.lookAt(...a); c.fov = fov ?? 62; c.updateProjectionMatrix() }; await step(4); await pic(kind === what ? t : what + ' ' + t); await big(name + '-' + n++) }
}
await done(name)
J
tools/film.sh "${PAGE:-world/draft/?as=ada&plan=market}" "$js" "${4:-1440}" "${5:-810}" "${6:-1}"; cat "work/$2.txt" 2>/dev/null | head -5 | cut -c1-400
