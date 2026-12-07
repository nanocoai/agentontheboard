# Pack check cases

Small made-up content packs, one per rule of the data-only check that servers and clients run before they list or
mount a pack (see [spec/docs/packs.md](../../docs/packs.md)). `cases.json` says what the check finds in each one: the problems, word for word,
and how many UIDs the pack uses without giving them out itself.

- The server's check (`server/src/pck.ts`, `server/src/gdres.ts`) is the reference. Its tests check every case.
- The client's copy (`client/app/packs/pack_guard.gd`) must say the same; `client/tests/test_pack_guard.gd` checks it.
- `client/tests/test_pack_store.gd` serves some of them to the client's downloader: refused packs, and a good one
  that is mounted.

The cases are written by `server/test/pack-fixtures.ts`. After a change to the check or to the cases, write them again
and review the diff of `cases.json`:

```sh
cd server && node test/pack-fixtures.ts --write
```

Everything here is made up: no real pack, person or company is in these files.
