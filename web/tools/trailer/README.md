# The films of the web page

The films and postcards of [agentontheboard.dev](https://agentontheboard.dev) (`site/src/media/films` and `places`) are
the game itself: these scripts move the real page of a test office, picture by picture, and an encoder makes the files.
The people in them are the test office's, made up.

You need `agent-browser`, `ffmpeg` (with SVT-AV1 and x264) and `cwebp`, and about 6 GB of space in `web/work`.

    web/tools/office.sh                                               # a test office at 8490
    PORT=4320 OFFICE=http://127.0.0.1:8490 node web/tools/serve.mjs   # the page, at 4320
    bash web/tools/trailer/shoot.sh desk 960 1200                     # one shot: web/work/rec/desk-tall/0000.jpg ...
    bash web/tools/trailer/all.sh shoot                               # all of them
    bash web/tools/trailer/all.sh encode                              # the files, into site/src/media/films

| Shot | On the page as | What one sees |
|---|---|---|
| `liftoff` | `hero` | the tower at dusk; it lifts off |
| `arrive` | `walk` | the way in, from the roof garden to your robot |
| `desk` | `desk` (only the upright cut) | somebody waits with an hourglass, gets a yes, and both are happy |
| `fuel` | `fuel` | up with the golden level in the glass tank |
| `launch` | `launch` | the red button to Saturn, as the game shows it |
| `slide` | `slide` | from the roof into the ball pit |
| `grow` | `grow` | a tower with 100 floors (`&plan=huge`: a made-up plan with 1,500 people) |
| `hole` | `hole` | before the black hole |
| `places` | `places/*.jpg` | one postcard of each of the eight places, 2000 x 1250 |

A shot is 30 pictures a second, two steps of the world for each. What it changes (who waits, how full the tank is) it
changes on its own page only; nothing is told to the office. The shots use the inside of the page, so a change of the page
can break one: `shoot.sh` prints what went wrong, and a sheet of small pictures of the shot is in `web/work/trailer-<shot>.jpg`.

The clubs have their own shots in `web/clubs/tools/films`, and there `whole.sh` puts the launch, the whale's journey and Cup
Night together into the film with sound.
