# client/packs

Content packs the client reads at development time, as links to the real pack folders:

- `default` → `../../packs/default` (open pack, committed link)
- `athletes` → `../../packs/athletes` (open pack, committed link: the sport worlds' people)
- `soccer` → `../../packs/soccer` (open pack, committed link: the soccer club)
- `school` → `../../packs/school` and `classmates` → `../../packs/classmates` (committed links: the school's
  classroom, and its students and teacher; not public yet, so the web build leaves both packs out and the open
  repository has neither the packs nor these links: `docs/worlds.md`, "The kids' gate")
- any other pack is linked locally under `private/` and never committed, e.g.
  `mkdir -p packs/private && ln -s <path-to-your-pack> packs/private/<id>`; the public export presets leave
  `packs/private/` out, so such packs never reach a public build

Built apps hold the open packs linked here. Every other pack the feed lists, they download from the office server,
check and mount as a data-only `.pck` file (`app/packs/pack_store.gd`; see `packs/README.md` and `spec/docs/packs.md`
at the repo root).
