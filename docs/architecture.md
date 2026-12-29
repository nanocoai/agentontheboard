# Agent Office architecture

```
 your tools                 Office Server (server/)                         Office Client (client/)
 ──────────                 ───────────────────────                         ───────────────────────
 GitHub  ─┐                 connectors ─► events ─► rules engine ─► state    Godot 4 app (macOS, Windows,
 boards  ─┼─ fetchSince ──► (normalize)            (scores, waits)   │       iOS, Android)
 webhook ─┘                                                         ▼        connect screen ─► OIDC sign-in
            ◄── write ────── actions (reply, buy, …) ◄── POST /v0/actions ── panels, shop, replies
                             per-viewer feed builder ──► GET /v0/feed ─────► office scene from packs
                             live hub (presence, claps, matches) ◄─► WSS ──► presence, claps, live padel
                             identity map + OIDC verify
                             office.yaml + admin page
                                                     packs (packs/) ──────► cast, layout, furniture, shop
```

## Pieces

| piece | where | what it owns |
|---|---|---|
| Office Feed spec | `spec/` | the contract: snapshot, actions, live messages, discovery, pack manifest |
| Office Server | `server/` | connectors, rules engine, identity, auth, privacy filter, feed builder, live hub, admin page |
| Office Client | `client/` | the 3D office, UI panels, sign-in, live updates; draws only what the feed says |
| The office's page | `web/` | the office in the browser, in two looks (a house, which is how it opens, and the Tower), served by the Office Server at `/world`; draws only what the feed says |
| Content packs | `packs/` | characters, office layouts with baked light, furniture, shop items (data only) |
| Docs | `docs/` | self-hosting, connector plugins, the character and item kits |

## Principles

1. **The feed is the only contract.** The client never talks to GitHub or a board; the server never draws.
2. **Configuration, not code.** Boards, repos, people, rules values, theme and features live in `office.yaml`
   (edited by hand or on the admin page). Nothing about one organization is hard-wired.
3. **Privacy by default.** Per-viewer feeds; restricted sources never leak text (see `spec/docs/privacy.md`).
4. **No secrets outside the server.** Connector credentials come from the environment or a secret store.
5. **Bake, don't port.** Look and content are baked once into packs (models, clips, lightmaps); the client only
   runs logic. Packs carry no code.
6. **Smooth first.** A frame budget per platform (steady 120 fps on Apple Silicon Macs, 60 fps on recent phones,
   judged by 1% lows) and under 2 s to the office on a Mac.

## Rendering plan (client)

- Forward+ on desktop, Mobile renderer on phones (one codebase, per-platform settings).
- Static lighting baked with LightmapGI (with shadowmask for the sun), real-time sun and sky for the evening
  transition, SSAO + SSIL, SSR on floors and glass, light volumetric fog, AgX tone mapping, tuned glow, depth of
  field in TV mode, TAA or FSR 2 on high-DPI screens.
- Characters: skinned glTF with one clip per move, blended in an AnimationTree; a face atlas with expressions,
  blinks and talking; breathing and head turns as a skeleton modifier.
- Speed: instancing for repeated furniture, automatic mesh LODs, occlusion culling, merged statics, threaded
  loading, Godot's shader pipeline cache (no compile stutter).
