# Text signs for every build

`AppSigns.ttf` holds the text signs that the app draws (☰ ● ★ ✓ ↺ ▶ ■ ♥ and the arrows), near relatives of them, and
a few that people write (hyphens, a narrow space, currencies, the Hebrew geresh and gershayim). A web page reaches no
system font: it has Godot's own font, which has none of these, so each would show as a box with a number in it. A
computer's and a phone's own fonts have some of them; with this font they look the same everywhere.

- 47 signs, 6,780 bytes, in every export of the app (its licence, `OFL.txt`, too).
  SHA-256 `8d952837ea7527175bc295533ed4a37c0d40e22c7d029d96c286f9b08859f2c2`.
- Licence: SIL Open Font License 1.1, in `OFL.txt` next to it, with the copyright lines of the three fonts that the
  signs come from. The app's "About and licences" screen shows it.
- `Ui.fallbacks()` puts it before the emoji font in every font of the app, so a sign that is also an emoji (▶ ↗ ↩ ♥)
  has its text's colour. Write the picture with its mark (U+FE0F): "✏️", "☀️".

## Where the signs come from

From the fonts' files in https://github.com/google/fonts (commit `97b86ff6f36da243cc5de16185f9e82eebec2970`):

| File | Version | Signs | SHA-256 of the file |
|---|---|---|---|
| `ofl/inter/Inter[opsz,wght].ttf` | 4.001 | all but three, at weight 600 | `29160a80ff49ddcab2c97711247e08b1fab27a484a329ce8b813d820dc559031` |
| `ofl/notosanssymbols2/NotoSansSymbols2-Regular.ttf` | 2.008 | ☰ | `7d5fb73b7ca67a6798101741f5d280a3d016a56a197afcd4199dbb57b4b82a21` |
| `ofl/notosanshebrew/NotoSansHebrew[wdth,wght].ttf` | 3.001 | geresh, gershayim, at weight 600 | `7ef36a2c3593758cdb622e1bdef4f84523e92fbc3ccc667438dd80ff54c2de88` |

`client/tools/make_signs_font.py` makes the font from them (the same files give the same bytes). Its outlines are the
fonts' own; its line is lower than theirs, so a sign never makes a line of text higher.

## A new sign

`tests/test_signs.tscn` reads every string of the app, its packs and its server, and fails for a character that a web
page or a phone would show as a box. Then add the sign to `SIGNS` in `client/tools/make_signs_font.py`, put the three
files above in one folder, run it, write the new size and SHA-256 here, and import the project again.

## Names in other scripts

On a web page, names show in Latin (with every accent), Greek, Cyrillic, Vietnamese and Hebrew: Godot's own font has
them, and this one adds the Hebrew geresh and gershayim. Arabic, Devanagari and Thai come from the fonts in
`client/fonts/names`, whose README says why a name in Chinese, Japanese or Korean still shows as boxes there. Phones
and computers ask the system's fonts for every other script.
