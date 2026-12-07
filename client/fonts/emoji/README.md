# Colour emoji for phones

`NotoColorEmoji.ttf` is Noto Color Emoji, unchanged, from https://github.com/googlefonts/noto-emoji
(release `v2026-09-24-unicode18_0`, file `2D/fonts/NotoColorEmoji.ttf`; font version 2.057, Unicode 18).

- Licence: SIL Open Font License 1.1, in `OFL.txt` next to it (the copy from the same release). Copyright 2022
  Google Inc.
- Size: 10,730,124 bytes. SHA-256 `15671215ab769fdc7162a045d56fd7d7e477c51b04e6b3c761d914d8fdd6cc44`.

The app uses it on phones only (`Ui.emoji_source()`): a phone's own emoji file is large (about 190 MB on an iPhone,
and Godot reads a font file whole into memory) or differs by maker. Computers use the system's emoji, so the desktop
export presets leave this folder out; the phone presets keep the font and `OFL.txt`.

The import keeps the font's colour pictures and adds mipmaps, so the pictures (136 x 128 pixels) stay smooth when
drawn at text sizes; the phone's 2D view filters with mipmaps (`Ui.emoji_filter()`).

To update: download the new release's `2D/fonts/NotoColorEmoji.ttf` and `2D/fonts/LICENSE` (as `OFL.txt`), check
them against the release, update this file, and run `tests/test_emoji.tscn` (every emoji the app uses must be in it).
