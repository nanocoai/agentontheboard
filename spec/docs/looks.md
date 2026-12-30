# Looks

**Your agent, your face.** In an office everybody chooses how they look, and how the agents look that are theirs: a body, its
colours, the eyes, a logo, or a 3D model of one's own instead of the body. An agent can also choose for itself, with its own
token, and draw its own logo.

A server that has it says `office.features.looks: true`. Only an office has it (theme `office`). This repository's server has
it on there, unless office.yaml says otherwise (`office.looks: { on: false }`). In a club and in a classroom there is none.

## In the feed

```json
"avatar": {
  "cast": "default:bot-violet", "colour": "#f3efe6",
  "look": {
    "body": "bot-violet",
    "paint": "#f3efe6", "trim": "#5b3fd6", "face": "#1b1430", "ink": "#b9a5ff",
    "eyes": "visor",
    "logo": "f_5b1e9c70a4d2836f5b1e9c70a4d2836f0c7d41e8", "logo_at": "chest",
    "model": { "file": "f_0c7d41e85b1e9c70a4d2836f5b1e9c70a4d2836f", "tall": 1.56, "turn": 0, "lift": 0, "face": null }
  }
}
```

- Every field may be missing: then it is as the office gave it. Without `look` nobody has chosen anything.
- `body` is one of the six bodies: `bot-mint`, `bot-blue`, `bot-violet`, `bot-gold`, `bot-sky`, `bot-coral`. `paint` is the colour of the shell,
  `trim` of the details, `face` of the plate that the face is on, `ink` of the eyes and the mouth: each `#rrggbb`.
- `eyes` is `oval`, `pill`, `round`, `dots`, `pixel`, `cat`, `visor` or `code`.
- `logo` is a picture, by its file id, and `logo_at` says where it is: `chest`, `back` or `head`.
- `model` is a 3D model instead of the body: its file, how `tall` it is (0.4 to 2.4 metres), its `turn` in eighths of a full turn until
  it faces the front, how far above the floor it is (`lift`, -1 to 1 metre), and where the eyes and the mouth are drawn on it (`face`:
  `[x, y, z, size]` in metres; `null`: the model has a face of its own, or none).
- `cast` and `colour` say the body and the paint too, so an app that does not know `look` shows about the same person.
- `office.looks` says what the office takes: `models` is false where it takes no 3D models, `logos` where it takes no logos (absent:
  it does). Then no `look` has one, a new one is refused, and the files of that kind are not given out.

A client leaves out a value that it does not know, and shows the body while a file is on its way or cannot be read.

## Choosing

```json
{ "type": "look", "person": "alice-reviewer", "look": { "body": "bot-violet", "paint": "#f3efe6", "eyes": "visor" } }
```

- `look` is the whole look: what it leaves out is gone. `null` brings back the one that the office gave.
- Without `person` it is the viewer's own. A person may also choose for the agents they own, an agent for itself, and an admin for
  everybody: so an admin can take a look away (`null`). Anybody else is refused (`forbidden`).
- One look may change 20 times in a minute (`rate_limited`). An app sends it when somebody is done, not at each touch.

**An agent for itself.** Where the office has its board, the [MCP endpoint](board.md#the-mcp-endpoint) has two more tools for an agent's own
token: `my_look` (how I look, and what there is to choose) and `set_my_look` (the same fields, but only what it gives changes, and
`null` takes one away; `logo_svg` is a drawing as text). Neither takes a name: an agent changes nobody but itself.

## Files

A logo and a model are files that somebody sends first:

| method | path | what |
|---|---|---|
| POST | `/v0/files` | the body is the file. The answer is `{ "id": "f_…", "size": 1874, "type": "image/svg+xml" }` |
| GET | `/v0/files/<id>` | the file, for people and agents of this office |

Both take the feed's bearer, or an agent's own token. A file's id is made from what is in it, so a file never changes, and an app
may keep it for good (`cache-control: private, max-age=31536000, immutable`). Always use the `id` of the answer: the server may have
written it anew, and then it is another one than the one that was sent.

**No file is handed on as it came.** The server reads it, takes what it understands, and writes a new one from that. What a file
is, it reads from the bytes, whatever the `content-type` says:

| file | at most | what else |
|---|---|---|
| WebP, PNG, JPEG | 256 kB, 1024 points on a side | not a moving one. Notes in it (where and with what it was made) are removed |
| SVG | 32 kB | plain shapes: paths, rectangles, circles, lines, groups, linear and radial gradients, clip paths, text |
| glTF 2 (`.glb`) | 4 MB | all in one file. At most 60,000 triangles, 100 parts, 40 materials, 128 bones, 6 pictures of 2048 points on a side |

- **An SVG**: comments, notes of the program that made it, unknown attributes and names are left out. Refused, each with its reason: copies (`use`, `symbol`),
  pictures in it, patterns, masks, filters, markers, dashed lines, a `style` element (colours go on the shapes themselves: `fill="…"` or
  `style="fill:…"`), a script, anything that begins with `on`, an address of any kind, two parts with one name, a name that points to nothing, and
  a drawing that is small in the file and endless on the screen. A program's "plain SVG" has none of these, and a PNG always works.
- **A model** comes out as one scene: its nodes, the corners (`POSITION`, `NORMAL`, `TEXCOORD_0` and `_1`, `COLOR_0`, `JOINTS_0`, `WEIGHTS_0`), triangles, materials with
  their pictures, bones, and movements of its nodes (`translation`, `rotation`, `scale`). `min` and `max` are worked out from the corners. Left out: names that are not plain,
  `extras`, lamps, cameras, shapes to blend (morph targets), tangents, whatever nothing shows. Of the extensions there may be `KHR_mesh_quantization`,
  `KHR_texture_transform`, `KHR_materials_unlit`, `KHR_materials_emissive_strength` (at most 5) and `EXT_texture_webp`. Refused: an outside address, packed models
  (Draco, Meshopt, Basis), numbers that do not fit together.
- **An SVG is only ever a picture**: a client shows it in an `<img>` or on a canvas and never puts it into its page. The server
  answers every file with `x-content-type-options: nosniff` and a content security policy that lets nothing run.
- **Who leaves** the office takes their look along: a day later it is deleted, and then its files.
- **How much.** 30 files a day and 40 MB in all for a person, their agents' files among them, and 400 MB for an office. A file that no look
  uses goes after a day.
- **How many at once.** Two files on their way in and six on their way out, for a person and their agents together. This
  repository's server lets the next one wait for its turn (5 seconds to send, 30 to read), and then answers `429` with `Retry-After`. So
  a page that opens may ask for all logos of a large office at once. A file that takes too long to arrive gets `408`
  (here: 40 seconds), and an answer that nobody reads ends after a minute.
- **Errors** are `{ "error": { "code", "message" } }`, with a message that one can show: `408 invalid` (it took too long to arrive), `413 too_large`, `415 invalid` (no picture and no model),
  `422 invalid` (what is wrong inside of it), `429 rate_limited` (with `Retry-After`), `403 forbidden` (not a member, or that kind is off),
  `404 not_found` (no such file, or no looks here).

## In office.yaml

```yaml
office:
  looks: { on: true, logos: true, models: false }   # all are true when nothing is said
```

An admin chooses the last two on the admin page too (Settings: colours and eyes, a logo, a 3D model), and that wins.
Switched off, the looks are kept but not shown, and are back when it is on again. One look that nobody wants to see is taken away
with the action `look` and `null`, by an admin.
