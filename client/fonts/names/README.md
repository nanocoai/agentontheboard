# Names in Arabic, Devanagari and Thai on a web page

A web page reaches no font of the system's. Godot's own font, which the app has there, shows names in Latin (with every
accent), Greek, Cyrillic, Vietnamese and Hebrew. These three fonts add Arabic (with the letters of Persian, Urdu,
Kurdish, Pashto and others), Devanagari (Hindi, Marathi, Nepali) and Thai, so a name in them does not show as boxes.
Only the web build has them: phones and computers ask the system's fonts.

| Font | Characters | Size | Compressed (gzip) | SHA-256 |
|---|---|---|---|---|
| `Arabic.ttf` | 448 | 76,004 bytes | 41 KB | `651e2b0a1372da55ea442baa567fe05d5ec80359515c290dedb1bae1ac68f325` |
| `Devanagari.ttf` | 131 | 158,388 bytes | 60 KB | `0ffaf0177f809311788c2ff738aed4e4588a3075e25c2a91a73b52edaba6ace2` |
| `Thai.ttf` | 90 | 18,128 bytes | 10 KB | `c7d1895674ed79b5c14d4db640e58260d7ea639a1a2c2d7bf67047fa08f55fca` |

- Licence: SIL Open Font License 1.1, in `OFL.txt` next to them, with the copyright lines of the three fonts that they
  are cut from. The app's "About and licences" screen shows it.
- `Ui.fallbacks()` puts them after the app's signs and before the emoji, in every font of the app.
- They keep the source fonts' rules for their letters: how the letters of a word join, where a mark stands. Their line
  is as high as Godot's own font's, so a name in them makes no line of text higher.

## Where they come from

From the fonts' files in https://github.com/google/fonts (commit `97b86ff6f36da243cc5de16185f9e82eebec2970`), at weight
600, with the script's own characters only:

| File | Version | SHA-256 of the file |
|---|---|---|
| `ofl/notosansarabic/NotoSansArabic[wdth,wght].ttf` | 2.012 | `63111b5b2e074dd48cc67692e0a2726d86ee94c1c37fe8598257b7b4e87e869e` |
| `ofl/notosansdevanagari/NotoSansDevanagari[wdth,wght].ttf` | 2.007 | `14ec4af41f27482216d1c2229f417ff9b1425e1babb014e57d1d40d03229853e` |
| `ofl/notosansthai/NotoSansThai[wdth,wght].ttf` | 2.002 | `5a1c559bb539583c8a1fd99d1c5b9491e5e14478c9cd2bd0970d5c3096cc9ef8` |

`client/tools/make_names_fonts.py` makes the fonts from them (the same files give the same bytes).

## Not yet: Chinese, Japanese and Korean

A name in one of these still shows as boxes on a web page (not on a phone or a computer). Their fonts are large, and
every visitor of the page would load them. Measured with Google's Noto Sans fonts at one weight, with only the script's
own characters:

| Script | Characters | Adds | Compressed (gzip) |
|---|---|---|---|
| Korean, the 2,350 usual syllables | 2,444 | 430 KB | 197 KB |
| Korean, every syllable | 11,266 | 2.4 MB | 0.9 MB |
| Chinese, simplified (GB 2312) | 7,447 | 2.4 MB | 1.5 MB |
| Japanese (JIS X 0208) | 6,878 | 2.6 MB | 1.5 MB |
