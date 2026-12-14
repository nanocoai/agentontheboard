#!/usr/bin/env python3
"""Makes the fonts in client/fonts/names: the letters of Arabic, Devanagari and Thai for the app on a web page, which
reaches no font of the system's (Godot's own font there has Latin, Greek, Cyrillic and Hebrew).

  python3 -I client/tools/make_names_fonts.py <folder with the source fonts> [folder for the fonts]

It needs fontTools (`pip install fonttools==4.60.1` in an environment of your own). The source fonts, with their
addresses, licences and SHA-256: client/fonts/names/README.md. The same source fonts give the same bytes: write the
sizes and the SHA-256 that this prints in the README (client/tests/test_signs.gd reads them there).

Each is its source font at one weight with the letters of its script, and with the font's own rules for them: how the
letters of a word join, where a mark stands.
"""
import hashlib
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

# The font's name, the source font's file and the characters: the script's blocks in Unicode.
FONTS = [
    # not the old shaped forms (U+FB50 to U+FEFF), which no keyboard writes, but the four words and signs that some do
    ("Arabic", "NotoSansArabic[wdth,wght].ttf", [(0x600, 0x6FF), (0x750, 0x77F), (0x870, 0x8FF),
        (0xFDF2, 0xFDF2), (0xFDFA, 0xFDFC)]),
    ("Devanagari", "NotoSansDevanagari[wdth,wght].ttf", [(0x900, 0x97F)]),
    ("Thai", "NotoSansThai[wdth,wght].ttf", [(0xE01, 0xE5B)]),
]
SHAPING = [(0x200C, 0x200D), (0x25CC, 0x25CC)]   # the two joiners, and the circle under a mark that stands alone
PLACE = {"wght": 600, "wdth": 100}               # about the weight of Godot's own font
# Godot's own font's line, so that a name in these letters makes no line of text higher. (Noto Sans Arabic's own line is
# half as high again, for the marks of the Quran.)
ASCENT, DESCENT = 1.069, 0.293


def main(folder, out):
    out.mkdir(parents=True, exist_ok=True)
    for name, file, blocks in FONTS:
        font = TTFont(folder / file, recalcTimestamp=False)   # no date of today: the same bytes each time
        print(f"{file}: {font['name'].getDebugName(5)}, SHA-256 {hashlib.sha256((folder / file).read_bytes()).hexdigest()}")
        font = instantiateVariableFont(font, PLACE)
        options = subset.Options()
        options.hinting = False
        options.name_IDs = [0, 5, 13, 14]   # the copyright, the version, the licence and its address
        options.drop_tables += ["STAT", "gasp"]
        cut = subset.Subsetter(options)
        cut.populate(unicodes=[c for first, last in blocks + SHAPING for c in range(first, last + 1)])
        cut.subset(font)
        units = font["head"].unitsPerEm
        ascent, descent = round(ASCENT * units), round(DESCENT * units)
        line, metrics = font["hhea"], font["OS/2"]
        line.ascent, line.descent, line.lineGap = ascent, -descent, 0
        metrics.sTypoAscender, metrics.sTypoDescender, metrics.sTypoLineGap = ascent, -descent, 0
        metrics.usWinAscent, metrics.usWinDescent = ascent, descent
        family = f"App Names {name}"
        for number, text in ((1, family), (2, "Regular"), (3, f"{family} 1.000"), (4, family), (6, family.replace(" ", ""))):
            font["name"].setName(text, number, 3, 1, 0x409)
        path = out / f"{name}.ttf"
        font.save(path)
        data = path.read_bytes()
        print(f"{path}: {len(font.getBestCmap())} characters, {len(data):,} bytes, SHA-256 {hashlib.sha256(data).hexdigest()}")


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    main(Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) == 3 else
         Path(__file__).resolve().parent.parent / "fonts" / "names")
