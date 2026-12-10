#!/usr/bin/env python3
"""Build the photography gallery from a folder of photos.

Usage:
    python3 tools/build-gallery.py PATH/TO/PHOTOS [--no-trim]

For every .jpg / .jpeg / .png / .webp / .tif in that folder it:
  * makes a thumbnail (640px on the long edge) and a full-size image
    (1800px on the long edge), both WebP at quality 80 (lower for busy
    photos that would otherwise be heavy; see the budgets below), in
    sebavega-site/assets/gallery/
  * reads the date the photo was taken from its EXIF "date taken", or from
    "date" in captions.json (e.g. "2026-05-17" or "2026-05"); photos with
    no date keep their file-name order
  * works out the photo's main color and a 4-color palette
  * trims a plain white mat/border baked into the photo (so it doesn't
    double up with the book's own white border); --no-trim turns this off
  * writes sebavega-site/assets/gallery/photos.js, which gallery.html loads

Optional captions: put a captions.json next to the photos, e.g.
    {
      "DSC_0412.jpg": {"title": "Lake Shore at Dusk", "place": "Chicago, IL",
                       "chapter": "Summer on the Lake", "date": "2026-07",
                       "alt": "Waves breaking under an orange sky"}
"chapter" groups photos into a scrapbook section. Photos without one are
grouped by shoot (taken within two weeks of each other) and the section
is named after the first photo's place.
    }
Photos appear in the order they're listed in captions.json; photos not
listed there come after, oldest first (then by file name). Each "chapter"
starts on a new page.
Anything missing gets a sensible default. Re-run the script whenever you
add, remove or re-caption photos; it rebuilds everything from the folder.

Needs Pillow:  pip install Pillow
"""
import colorsys
import datetime as dt
import json
import pathlib
import re
import sys

from PIL import Image, ImageOps

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "sebavega-site" / "assets" / "gallery"
THUMB_EDGE, FULL_EDGE, QUALITY = 640, 1800, 80
# Size budgets: a photo over budget is re-saved at lower quality (never below
# MIN_QUALITY). Busy photos (foliage, film grain) need this; most don't.
THUMB_BUDGET, FULL_BUDGET, MIN_QUALITY = 45_000, 300_000, 60
EXTS = {".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff"}


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def taken_on(im):
    """The EXIF date the photo was taken, as YYYY-MM-DD, or "" if none."""
    exif = im.getexif()
    # Only the camera's "taken" date. The plain DateTime tag is when the file
    # was last saved (a film scan, a Lightroom export), not when it was shot.
    raw = exif.get_ifd(0x8769).get(36867)  # DateTimeOriginal
    if raw:
        try:
            return dt.datetime.strptime(str(raw).strip()[:19], "%Y:%m:%d %H:%M:%S").strftime("%Y-%m-%d")
        except ValueError:
            pass
    return ""


def trim_white(im, threshold=238, share=0.995):
    """Crop away rows/columns at the edges that are (almost) all white."""
    import numpy as np
    a = np.asarray(im.convert("L")) >= threshold
    rows = a.mean(axis=1) >= share
    cols = a.mean(axis=0) >= share

    def run(v):
        n = 0
        while n < len(v) and v[n]:
            n += 1
        return n

    top, bottom = run(rows), len(rows) - run(rows[::-1])
    left, right = run(cols), len(cols) - run(cols[::-1])
    if top >= bottom or left >= right:
        return im                       # all white: leave it alone
    if (top, left, right, bottom) == (0, 0, len(cols), len(rows)):
        return im                       # no border
    inset = 2                           # skip the soft edge between mat and photo
    return im.crop((left + inset, top + inset, right - inset, bottom - inset))


def palette(im, n=4):
    """Main color first, then the other most-used colors."""
    small = im.convert("RGB").resize((96, 96))
    q = small.quantize(colors=8, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette()
    counts = sorted(q.getcolors(), reverse=True)
    cols = []
    for count, idx in counts:
        rgb = tuple(pal[idx * 3: idx * 3 + 3])
        h, l, s = colorsys.rgb_to_hls(*(c / 255 for c in rgb))
        # weight by how colorful the swatch is, so a big grey sky does not
        # always win over a clearly colored subject
        cols.append((count * (0.35 + s * (1 - abs(l - .5) * 1.2)), count, rgb, (h, s, l)))
    main = max(cols, key=lambda c: c[0])
    rest = [c for c in sorted(cols, key=lambda c: -c[1]) if c is not main][: n - 1]
    hexes = ["#%02x%02x%02x" % c[2] for c in [main] + rest]
    return hexes, main[3]


def sort_key(hsl):
    """Hue order (red to violet); greys and near-blacks go last, light to dark."""
    h, s, l = hsl
    if s < .12 or l < .1 or l > .93:
        return 2 + (1 - l)
    return (h + 0.97) % 1.0  # start just before red so reds stay together


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    trim = "--no-trim" not in sys.argv
    if len(args) != 1:
        sys.exit(__doc__)
    src = pathlib.Path(args[0]).expanduser()
    captions_file = src / "captions.json"
    captions = json.loads(captions_file.read_text()) if captions_file.exists() else {}

    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("*.webp"):
        old.unlink()

    photos = []
    for path in sorted(p for p in src.iterdir() if p.suffix.lower() in EXTS):
        im = Image.open(path)
        cap = captions.get(path.name, {})
        when = str(cap.get("date", "")) or taken_on(im)
        if len(when) == 7:          # "2026-05" → first of the month
            when += "-01"
        # Big JPEGs: decode at a reduced size, which is much faster and
        # still larger than the full-size output.
        im.draft("RGB", (FULL_EDGE * 2, FULL_EDGE * 2))
        im = ImageOps.exif_transpose(im).convert("RGB")
        if trim:
            im = trim_white(im)
        name = slug(path.stem)
        for edge, suffix, budget in ((THUMB_EDGE, "-thumb", THUMB_BUDGET), (FULL_EDGE, "", FULL_BUDGET)):
            copy = im.copy()
            copy.thumbnail((edge, edge), Image.LANCZOS)
            out = OUT / f"{name}{suffix}.webp"
            q = QUALITY
            copy.save(out, "WEBP", quality=q, method=6)
            while out.stat().st_size > budget and q > MIN_QUALITY:
                q -= 5
                copy.save(out, "WEBP", quality=q, method=6)
        colors, hsl = palette(im)
        photos.append({
            "id": name,
            "thumb": f"assets/gallery/{name}-thumb.webp",
            "full": f"assets/gallery/{name}.webp",
            "w": im.width, "h": im.height,
            "date": when,
            "title": cap.get("title", path.stem),
            "place": cap.get("place", ""),
            "chapter": cap.get("chapter", ""),
            "alt": cap.get("alt", cap.get("title", "Photograph by Sebastian Vega")),
            "colors": colors,
            "hue": round(sort_key(hsl), 4),
        })
        print(f"  {path.name} -> {name}.webp  {when or 'no date'}  {colors[0]}")

    # captions.json order first; anything not listed goes after, oldest first.
    listed = {slug(pathlib.Path(k).stem): i for i, k in enumerate(captions)}
    photos.sort(key=lambda p: (listed.get(p["id"], len(listed)), p["date"] or "9999", p["id"]))
    js = ("/* Built by tools/build-gallery.py. Do not edit by hand: re-run the script. */\n"
          "window.GALLERY_PHOTOS = " + json.dumps(photos, indent=1) + ";\n")
    (OUT / "photos.js").write_text(js)
    size = sum(f.stat().st_size for f in OUT.glob("*.webp"))
    print(f"{len(photos)} photos, {size / 1024:.0f} KB of WebP, wrote {OUT / 'photos.js'}")


if __name__ == "__main__":
    main()
