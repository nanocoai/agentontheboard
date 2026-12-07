# client/packs

Content packs the client reads at development time, as links to the real pack folders:

- `default` → `../../packs/default` (open pack, committed link)
- any other pack is linked locally under `private/` and never committed, e.g.
  `mkdir -p packs/private && ln -s <path-to-your-pack> packs/private/<id>`; the public export presets leave
  `packs/private/` out, so such packs never reach a public build

Built apps hold the default pack. Every other pack the feed lists, they download from the office server, check and
mount as a data-only `.pck` file (`app/packs/pack_store.gd`; see `packs/README.md` and `spec/docs/packs.md` at the
repo root).
