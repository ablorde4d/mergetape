# /// script
# requires-python = ">=3.11"
# dependencies = ["fonttools[woff]"]
# ///
"""Builds the Cover Art fonts in assets/ and their measurements (assets/cover-art-metrics.json).

Run by hand when a font or the character set changes:  uv run scripts/coverArtFonts.py
Sources are the Google Fonts repository's files (SIL Open Font License; Yellowtail, Permanent Marker and Special Elite are Apache 2.0), cut to Latin and the symbols the cards use.
"""
import io, json, pathlib, urllib.request
from fontTools import subset
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ASSETS = pathlib.Path(__file__).parent.parent / "assets"
RAW = "https://raw.githubusercontent.com/google/fonts/main/"
ARCHIVO = "ofl/archivo/Archivo%5Bwdth%2Cwght%5D.ttf"
FONTS = {
    "mega": ("Archivo-CondensedBlack.woff", ARCHIVO, {"wdth": 62, "wght": 900}),
    "wide": ("Archivo-ExpandedExtraBold.woff", ARCHIVO, {"wdth": 125, "wght": 800}),
    "title": ("SedgwickAveDisplay-Regular.woff", "ofl/sedgwickavedisplay/SedgwickAveDisplay-Regular.ttf", None),
    "didone": ("BodoniModa-Italic.woff", "ofl/bodonimoda/BodoniModa-Italic%5Bopsz%2Cwght%5D.ttf", {"opsz": 20, "wght": 600}),
    # The same face cut for reading: its thin strokes survive small sizes, so a 4 never looks like a 1.
    "didoneText": ("BodoniModa-TextItalic.woff", "ofl/bodonimoda/BodoniModa-Italic%5Bopsz%2Cwght%5D.ttf", {"opsz": 6, "wght": 500}),
    "script": ("Yellowtail-Regular.woff", "apache/yellowtail/Yellowtail-Regular.ttf", None),
    # The licences of Alfa Slab One and Playfair Display reserve their names, so our cut-down copies are renamed (see RENAMED).
    "slab": ("MergetapeSlab-Regular.woff", "ofl/alfaslabone/AlfaSlabOne-Regular.ttf", None),
    "lower": ("Syne-ExtraBold.woff", "ofl/syne/Syne%5Bwght%5D.ttf", {"wght": 800}),
    "poster": ("ArchivoBlack-Regular.woff", "ofl/archivoblack/ArchivoBlack-Regular.ttf", None),
    "marker": ("PermanentMarker-Regular.woff", "apache/permanentmarker/PermanentMarker-Regular.ttf", None),
    "typed": ("SpecialElite-Regular.woff", "apache/specialelite/SpecialElite-Regular.ttf", None),
    "capitals": ("Cinzel-Bold.woff", "ofl/cinzel/Cinzel%5Bwght%5D.ttf", {"wght": 700}),
    "figures": ("MergetapeFigures-ExtraBold.woff", "ofl/playfairdisplay/PlayfairDisplay%5Bwght%5D.ttf", {"wght": 800}),
    "garamond": ("CormorantGaramond-BoldItalic.woff", "ofl/cormorantgaramond/CormorantGaramond-Italic%5Bwght%5D.ttf", {"wght": 700}),
    "wideset": ("Unbounded-Black.woff", "ofl/unbounded/Unbounded%5Bwght%5D.ttf", {"wght": 900}),
    "grotesk": ("SpaceGrotesk-Bold.woff", "ofl/spacegrotesk/SpaceGrotesk%5Bwght%5D.ttf", {"wght": 700}),
    # Pirata One reserves the name "Pirata", so our cut-down copy is renamed (see RENAMED).
    "blackletter": ("MergetapeBlackletter-Regular.woff", "ofl/pirataone/PirataOne-Regular.ttf", None),
    "hand": ("Caveat-Bold.woff", "ofl/caveat/Caveat%5Bwght%5D.ttf", {"wght": 700}),
    "courier": ("CourierPrime-Bold.woff", "ofl/courierprime/CourierPrime-Bold.ttf", None),
    "voice": ("InstrumentSerif-Italic.woff", "ofl/instrumentserif/InstrumentSerif-Italic.ttf", None),
}
# JetBrains Mono Bold is already bundled; only its measurements are needed.
RENAMED = {"slab": "Mergetape Slab", "figures": "Mergetape Figures", "blackletter": "Mergetape Blackletter"}
# Faces whose digits hang below the line by default: a 1 reads as an I, so the upright ones are made the default.
LINING = {"figures", "garamond"}
BUNDLED = {"mono": "JetBrainsMono-Bold.woff"}
CHARS = [*range(0x20, 0x7F), *range(0xA0, 0x180), 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026, 0x2212, 0x2192]


# Letters the faces lack are drawn in Inter, so Greek and Cyrillic names are measured from it.
FALLBACK_CHARS = [*CHARS, *range(0x370, 0x530)]


def measure(font: TTFont, chars=CHARS) -> dict:
    upm, hhea, cmap, glyphs = font["head"].unitsPerEm, font["hhea"], font.getBestCmap(), font.getGlyphSet()
    out = {}
    for code in chars:
        if code not in cmap:
            continue
        pen = BoundsPen(glyphs)
        glyphs[cmap[code]].draw(pen)
        _, low, _, high = pen.bounds or (0, 0, 0, 0)
        # advance, lowest ink, highest ink, in thousandths of the font size from the baseline
        out[chr(code)] = [round(v * 1000 / upm) for v in (font["hmtx"][cmap[code]][0], low, high)]
    return {"ascent": round(hhea.ascent * 1000 / upm), "descent": round(-hhea.descent * 1000 / upm), "glyphs": out}


metrics, sources = {}, {}
for role, (name, path, axes) in FONTS.items():
    if path not in sources:
        with urllib.request.urlopen(RAW + path) as r:
            sources[path] = r.read()
    font = TTFont(io.BytesIO(sources[path]))
    if axes:
        font = instancer.instantiateVariableFont(font, axes)
    if role in LINING:
        gsub = font["GSUB"].table
        swaps = {}
        for feature in gsub.FeatureList.FeatureRecord:
            if feature.FeatureTag == "lnum":
                for i in feature.Feature.LookupListIndex:
                    for table in gsub.LookupList.Lookup[i].SubTable:
                        swaps.update(getattr(getattr(table, "ExtSubTable", table), "mapping", {}))
        for cmap in font["cmap"].tables:
            for code in range(0x30, 0x3A):
                if code in cmap.cmap:
                    cmap.cmap[code] = swaps.get(cmap.cmap[code], cmap.cmap[code])
    options = subset.Options()
    options.layout_features = ["kern", "mark", "mkmk", "ccmp"]
    cut = subset.Subsetter(options)
    cut.populate(unicodes=CHARS)
    cut.subset(font)
    if role in RENAMED:
        family = RENAMED[role]
        for record in font["name"].names:
            new = {1: family, 3: family, 4: family, 6: family.replace(" ", ""), 16: family}.get(record.nameID)
            if new:
                record.string = new
    font.flavor = "woff"
    font.save(ASSETS / name)
    metrics[role] = measure(TTFont(ASSETS / name))
for role, name in BUNDLED.items():
    metrics[role] = measure(TTFont(ASSETS / name))
metrics["fallback"] = measure(TTFont(ASSETS / "Inter-Regular.ttf"), FALLBACK_CHARS)
(ASSETS / "cover-art-metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, separators=(",", ":")) + "\n")
