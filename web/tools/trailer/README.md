# The films of the web page

The films and pictures of [agentontheboard.dev](https://agentontheboard.dev) (`films`, `places` and `house` in
`site/src/media`) are the game itself: these scripts move the real page, picture by picture, and an encoder makes the files.
The people in them are made up.

You need `agent-browser`, `ffmpeg` (with SVT-AV1 and x264) and `cwebp`, and about 3 GB of space in `web/work/rec` (it can be
a link to another disk).

    PORT=4320 OFFICE=http://127.0.0.1:8490 node web/tools/serve.mjs   # the page, at 4320
    web/tools/office.sh                                               # a test office at 8490: only the Tower's shots need it
    bash web/tools/trailer/shoot.sh house-desk 960 1200               # one shot: web/work/rec/house-desk-tall/0000.jpg ...
    AT=6.2 bash web/tools/trailer/shoot.sh house-desk 960 1200        # a draft, only this second: web/work/rec/draft
    bash web/tools/trailer/all.sh shoot                               # all of them, one after the other
    bash web/tools/trailer/all.sh encode                              # the files, into site/src/media

| Shot | On the page as | What one sees |
|---|---|---|
| `house-hero` | `hero`, `evening` | the whole house on the plain colour of the page. Day and evening are the same seconds, point for point |
| `house-walk` | `walk` | from the whole house down into one floor; the green robot walks over to a colleague and waves |
| `house-desk` | `desk` (only the upright cut) | somebody waits with an hourglass, gets a yes, and both are happy |
| `house-fuel` | `fuel` | the evening on the roof: work gets done below, the glass of the rocket fills, the red button lights up |
| `house-launch` | `launch` | the red button to Saturn, as the game shows it |
| `house-places` | `places/*` | one postcard of each of the eight places, 2000 x 1250 (`places.sh` makes the files) |
| `house-strip`, `house-cabin` | `house/*` | a house with 24 floors, as high as the page, and the cabin of the lift beside it (`house-strip.sh`) |
| `liftoff` | `tower` | the Tower at dusk; it lifts off |
| `slide` | `slide` | from the roof of the Tower into the ball pit |

The house's shots open "Walk in" with its made-up office; `lib-house.js` is what they have at hand. The Tower's open the
page of the test office (`lib.js`). The Tower's other shots (`arrive`, `desk`, `fuel`, `grow` with `&plan=huge`, `hole`,
`launch`, `places`) are not on the page any more; `launch` is in the film with sound.

A shot is 30 pictures a second, two steps of the world for each. What it changes (who waits, how full the tank is) it
changes on its own page only; nothing is told to the office. The clock and the dice belong to the film: a shot is the same
film each time. The shots use the inside of the page, so a change of the page can break one: `shoot.sh` prints what went
wrong, and a sheet of small pictures of the shot is in `web/work/trailer-<shot>.jpg`.

The clubs have their own shots in `web/clubs/tools/films`, and there `whole.sh` puts the launch, the whale's journey and Cup
Night together into the film with sound.
