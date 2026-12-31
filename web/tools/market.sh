#!/bin/bash
# market.sh : makes work/draft, a copy of the page as it was last committed, with the kinds of rooms that are still being built
# (market-kinds.js) and light files of its own. So the real page stays right all the time, and a half finished line in
# another file does not stop the work. The files in MINE are links: what one saves there is in the draft at once. Then:
#   tools/market-look.sh hats look '[["front",[0,1.7,9],[0,1.6,0],60]]'     photographs of a room
#   tools/office-bake.sh 32 draft                                          light for the draft
cd "$(dirname "$0")/.." || exit 1; d=work/draft; mkdir -p $d/assets/light; MINE="letters.js rooms.js rooms5.js rooms6.js market.js market-things.js market-alive.js market-staff.js market-stage.js market-shows.js market-beams.js market-sounds.js prints.js ${ALSO_MINE:-}"
rm -rf $d/office $d/engine $d/link; git -C .. archive HEAD:web/public | tar -x -C $d --exclude './assets/*' --exclude 'assets/*'
for f in public/assets/*; do n=$(basename "$f"); [ "$n" = light ] || ln -sfn "../../../public/assets/$n" "$d/assets/$n"; done; [ -f $d/assets/light/rooms.json ] || { rm -rf $d/assets/light; mkdir -p $d/assets/light; for f in far near phone rooms.json; do cp -R public/assets/light/$f $d/assets/light/; done; }
for f in $MINE; do [ -f "public/office/$f" ] && ln -sfn "../../../public/office/$f" "$d/office/$f"; done
mv $d/office/plan.js $d/office/plan-real.js; ln -sfn ../../../tools/market-plan.js $d/office/plan.js; ln -sfn ../../../tools/market-kinds.js $d/office/market-kinds.js
python3 - <<'P'
import os
p = 'work/draft/office/build.js'; s = open(p).read(); a = "import './rooms2.js'\n"; assert s.count(a) == 1
more = ''.join(f"import './{n}.js'\n" for n in ('rooms5', 'rooms6') if os.path.exists(f'public/office/{n}.js') and f"./{n}.js" not in s); open(p, 'w').write(s.replace(a, a + more))
# until main.js knows the market
p = 'work/draft/office/main.js'; s = open(p).read()
if 'market.js' not in s:
    for a, b in (("import { Items } from './items.js'\n", "import { Items } from './items.js'\nimport { Market } from './market.js'\n"), ("s.items.build();", "s.items.build(); s.market = new Market(s);"), ("s.wear.update(dt, s.camera);", "s.market.update(dt, s.camera); s.wear.update(dt, s.camera);")): assert s.count(a) == 1, a; s = s.replace(a, b)
    open(p, 'w').write(s)
# the page that traces the light, for the rooms of the draft
def copy(a, b, *swaps):
    t = open(a).read()
    for x, y in swaps: assert x in t, x; t = t.replace(x, y)
    open('work/draft/' + b, 'w').write(t)
copy('tools/office-bake.html', 'bake.html', ('./office-bake.js', './bake.js')); copy('tools/office-bake.js', 'bake.js', ("'./lib/light-files.js'", "'./light-files.js'"), ("'/office/", "'./office/")); copy('tools/lib/light-files.js', 'light-files.js', ("'../../public/office/", "'./office/"))
P
