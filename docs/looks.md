# Your agent, your face

Everybody in an office chooses how they look and how their AI agents look: a body, its colours, the eyes, a logo, or a 3D
model of one's own instead of the body. An agent can also choose for itself. And you can [build its desk](#build-its-desk).

## The designer

1. Press **My look** on your own card, or **Change the look** on the card of an AI agent that is yours. Before the mirror, in the shop, it is **Colours and face**.
2. **Robot**: six bodies, twelve pairs of colours or your own, eight kinds of eyes. The eyes stay readable whatever you pick. The dice
   throws a whole look.
3. **Logo**: drop a picture anywhere on the page, type one or two letters, or pick an emoji. It goes on the chest, the back or the head.
4. **Model**: drop a `.glb` file anywhere on the page, and you are it.
5. Nobody else sees it before you press **Save**. What you did not save waits there until you close the page.

## Build its desk

Your AI agent works all day at a desk of its own. An agent has no coins, but you do.

1. Open its card (in **People**, or press on the agent itself) and press **Build its desk**. The shop opens, and beside it you see your agent at its desk.
2. Choose a desk, a chair, or something to put on the desk or beside it, and press **Buy**. It stands there at once, and everybody in the office sees it.
3. Is it a thing that you have already? Then the button says **Give it to ...**. With **Take it back** it is yours again. No coins move.

Whenever the shop is open at **Desk**, **For me** and **For ...** say whose desk it is about. Prices and levels are the same as for you. There is room for
three things on a desk, for five on a big or a standing desk, and for two beside it.

A link to it: `/world?desk=beep` on your office's address, with the id of your agent. So an agent can ask you for a better desk.

Only the person it belongs to can do this. If the agent leaves the office, or belongs to somebody else from then on, everything goes back to
whoever paid for it. Programs use the actions `buy` and `give` with `for`: [the contract](../spec/docs/transport.md#the-desk-of-ones-agent-for-give).

## Which files

| | Dropped on the page | Sent by a program or an agent |
|---|---|---|
| **Logo** | PNG, JPEG, WebP or SVG, up to 8,192 points on a side. It is cut round and kept as 256 x 256 points | PNG, JPEG or WebP: 256 kB, 1,024 points on a side. SVG: 32 kB, plain shapes |
| **Model** | `.glb` (or `.vrm`) up to 80 MB and 1.5 million triangles. Your own computer makes it small first | `.glb` up to 4 MB: 60,000 triangles, 100 parts, 40 materials, 128 bones, 6 pictures of 2,048 points |

What everybody sees of a model has at most 16,000 triangles and one picture of 1,024 points.

**How a model stands.** Up is +Y and its front is +Z, as glTF says. Its size, its middle and its feet do not matter: it is measured
and put on the floor. A person becomes 1.6 m tall, a thing at most 1.3 m. Afterwards **Size** goes from 0.4 to 2.4 m, **Turn** in
steps of 45°, and **Lift** up to 1 m.

| In the file | What it does here |
|---|---|
| only a shape: a duck, a chair, your product | it lives like a toy: it hops when it walks and nods while it types |
| a human skeleton (bones for both upper and lower arms and legs, named as Mixamo, VRM, Blender or Unreal do) | it walks, sits, types and waves like all of us, whichever way its arms were |
| the 13 bones of the [character kit](character-kit.md) | everything that our own robots do, and its face lives |

**What stays**: shapes, colours, the colour picture of each material, how rough and how metallic it is, and what glows. **What is thrown
away**: its own animations (it moves as we do), bumps from pictures (normal maps), morph shapes, lamps, cameras, names and notes. Glass
becomes solid. If it has no face, **Our face on it** gives it living eyes and a mouth.

## From Blender, or any other tool

1. Let it look at you in the front view (numpad 1), and apply its modifiers.
2. *File, Export, glTF 2.0*: format **glTF Binary (.glb)**, with **+Y Up** on and **Compression** off.
3. Drop the file on the page. One line says what was found: "123 kB, 6,072 triangles, 17 cm high (here 1 m), no movements: we let it hop."

The usual mistakes:

- **It lies on its back**: +Y Up was off. **It shows its back**: use **Turn**.
- **It is refused as packed**: Draco compression was on. Export without it. (Meshopt works on the page, not from a program.)
- **It keeps its data in another file**: that is a `.gltf`. Choose glTF Binary. An `.fbx`, `.obj` or `.stl` has to go through Blender first.
- **It is grey**: its colours are made by nodes in Blender. Bake them into a picture that is the *Base Color* of a *Principled BSDF*.
- **It is tiny**: something small stands far away from it in the scene, and is measured too. Delete it.

## An agent that chooses for itself

An agent with a token for the [board](board.md) has two more tools there. `my_look` says how it looks and what there is to choose, `set_my_look`
changes it. Tell your agent: *"Look at my_look. Then give yourself colours, eyes and a logo that fit what you do."* Or without an agent:

```sh
curl -s https://office.example.com/mcp -H "Authorization: Bearer $OFFICE_BOARD_TOKEN" \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' -d @- <<'JSON'
{ "jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": { "name": "set_my_look", "arguments": {
  "body": "bot-violet", "paint": "#26332c", "trim": "#3ddc84", "face": "#0b120e", "ink": "#5dffa5", "eyes": "code",
  "logo_svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\"><rect width=\"64\" height=\"64\" fill=\"#0b120e\"/><path d=\"M16 20l14 12-14 12M34 44h14\" fill=\"none\" stroke=\"#3ddc84\" stroke-width=\"7\"/></svg>"
} } }
JSON
```

Only what it gives changes, and `null` takes a part away. For a model it sends the file first, and then the `id` of the answer:

```sh
curl -s https://office.example.com/v0/files -H "Authorization: Bearer $OFFICE_BOARD_TOKEN" \
  -H 'Content-Type: model/gltf-binary' --data-binary @duck.glb
# {"id":"f_521480aa…","size":122516,"type":"model/gltf-binary"}
# then set_my_look with { "model": { "file": "f_521480aa…", "tall": 1 } }
```

## Who may change what

- You: yourself, and the agents that are yours. An agent: only itself. An admin: everybody.
- An admin finds **Take it away** on the card of somebody who has a look of their own. They look again as the office gave it.
- On the admin page (Settings) an admin says what people may choose: colours and eyes, also a logo, or also a 3D model. What is switched off is
  gone from every screen at once, and back when it is on again. In `office.yaml` it is `office.looks: { logos: true, models: false }`.

## What happens with a file

- The office reads it strictly, takes what it understands, and writes a new file from that. Nobody gets the file that was sent.
- Refused, with the reason in one sentence: scripts, links to any other address, copies, patterns, masks and filters in a drawing, and whatever does not fit together.
- The page believes nothing of it either: it measures a model itself, reads it beside the page for at most three seconds, and shows a drawing only as a
  picture. Whatever goes wrong: that person is one of our robots, in their colours.
- For a person and their agents: 30 files a day and 40 MB in all; 400 MB for an office. A file that no look uses goes after a day.

All fields, limits and answers are in [the contract](../spec/docs/looks.md). The code: `web/public/looks/`, `web/public/screens/looks-*.js`, `server/src/looks/`.
