#!/usr/bin/env python3
"""Makes client/fonts/signs/AppSigns.ttf: the text signs that the app draws, and some that people write, which the font
of a web page (Godot's own, a part of Open Sans) does not have.

  python3 -I client/tools/make_signs_font.py <folder with the source fonts> [out.ttf]

It needs fontTools (`pip install fonttools==4.60.1` in an environment of your own). The source fonts, with their
addresses, licences and SHA-256: client/fonts/signs/README.md. The same source fonts give the same bytes.

To add a sign: put it in SIGNS, in the row of a font that has it, run this, and write the new size and SHA-256 in the
README. client/tests/test_signs.gd fails when the app or the server has a sign that no font of the app has.
"""
import hashlib
import sys
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

# The source font's file, the point of its axes that is taken (about the weight of Godot's own font), and its signs.
SIGNS = [
    ("Inter[opsz,wght].ttf", {"opsz": 14, "wght": 600}, "".join([
        "←↑→↓↔↕↖↗↘↙↩↪↺↻",        # arrows
        "■□▲△▶▷▼▽◀◁◆◇●○★☆♥♡✓✗",  # shapes and marks
        "‐‑‒ ",  # a hyphen, one that does not break a line, a figure dash, a narrow space
        "₩₹₽₺₴₿",                 # currencies
    ])),
    ("NotoSansSymbols2-Regular.ttf", {}, "☰"),             # the menu button
    ("NotoSansHebrew[wdth,wght].ttf", {"wdth": 100, "wght": 600}, "׳״"),  # geresh and gershayim: Hebrew names
]
UNITS = 2048
# Less than any font that the signs stand next to, so that a line with a sign is not higher than the one before it.
ASCENT, DESCENT = round(0.9 * UNITS), round(0.2 * UNITS)
LICENCE = "This Font Software is licensed under the SIL Open Font License, Version 1.1. " \
    "This license is available with a FAQ at: https://openfontlicense.org"


def notdef():
    """The box for a character that a font does not have: never drawn (the app asks the next font)."""
    pen = TTGlyphPen(None)
    for x0, y0, x1, y1 in ((0, 0, 1000, 1400), (900, 100, 100, 1300)):
        pen.moveTo((x0, y0))
        for p in ((x0, y1), (x1, y1), (x1, y0)):
            pen.lineTo(p)
        pen.closePath()
    return pen.glyph()


def main(folder, out):
    order, cmap, glyphs, widths, rights = [".notdef"], {}, {".notdef": notdef()}, {".notdef": 1100}, []
    for file, place, signs in SIGNS:
        font = TTFont(folder / file)
        print(f"{file}: {font['name'].getDebugName(5)}, SHA-256 {hashlib.sha256((folder / file).read_bytes()).hexdigest()}")
        rights.append(font["name"].getDebugName(0))
        if place:
            font = instantiateVariableFont(font, place)
        scale = UNITS / font["head"].unitsPerEm
        names, all_glyphs = font.getBestCmap(), font.getGlyphSet()
        for sign in signs:
            if ord(sign) not in names:
                sys.exit(f"{file} has no {sign} (U+{ord(sign):04X})")
            name = f"uni{ord(sign):04X}"
            drawn = DecomposingRecordingPen(all_glyphs)   # an accented glyph's parts as outlines
            all_glyphs[names[ord(sign)]].draw(drawn)
            pen = TTGlyphPen(None)
            drawn.replay(TransformPen(pen, (scale, 0, 0, scale, 0, 0)))
            order.append(name)
            cmap[ord(sign)] = name
            glyphs[name] = pen.glyph()
            widths[name] = round(all_glyphs[names[ord(sign)]].width * scale)
    made = FontBuilder(UNITS, isTTF=True)
    made.setupHead(unitsPerEm=UNITS, created=0, modified=0, fontRevision=1.0)   # no date: the same bytes each time
    made.setupGlyphOrder(order)
    made.setupCharacterMap(cmap)
    made.setupGlyf(glyphs)
    table = made.font["glyf"]
    made.setupHorizontalMetrics({n: (w, getattr(table[n], "xMin", 0)) for n, w in widths.items()})
    made.setupHorizontalHeader(ascent=ASCENT, descent=-DESCENT)
    made.setupNameTable({"copyright": "; ".join(rights), "familyName": "App Signs", "styleName": "Regular",
        "uniqueFontIdentifier": "App Signs 1.000", "fullName": "App Signs", "version": "Version 1.000", "psName": "AppSigns",
        "licenseDescription": LICENCE, "licenseInfoURL": "https://openfontlicense.org"})
    made.setupOS2(sTypoAscender=ASCENT, sTypoDescender=-DESCENT, usWinAscent=ASCENT, usWinDescent=DESCENT, usWeightClass=600)
    made.setupPost()
    made.save(out)
    data = out.read_bytes()
    print(f"{out}: {len(cmap)} signs, {len(data):,} bytes, SHA-256 {hashlib.sha256(data).hexdigest()}")


if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    main(Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) == 3 else
         Path(__file__).resolve().parent.parent / "fonts" / "signs" / "AppSigns.ttf")
