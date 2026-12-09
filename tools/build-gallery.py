#!/usr/bin/env python3
"""Build the photography gallery from a folder of photos.

Usage:
    python3 tools/build-gallery.py PATH/TO/PHOTOS

For every .jpg / .jpeg / .png / .webp / .tif in that folder it:
  * makes a thumbnail (640px on the long edge) and a full-size image
    (1800px on the long edge), both WebP at quality 80, in
    sebavega-site/assets/gallery/
  * reads the date the photo was taken from its EXIF data, or from
    "date" in captions.json (e.g. "2026-05-17" or "2026-05"); photos with
    no date keep their file-name order
  * works out the photo's main color and a 4-color palette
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
EXTS = {".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff"}


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def taken_on(im):
    """The EXIF date the photo was taken, as YYYY-MM-DD, or "" if none."""
    exif = im.getexif()
    raw = exif.get_ifd(0x8769).get(36867) or exif.get(306)  # DateTimeOriginal, DateTime
    if raw:
        try:
            return dt.datetime.strptime(str(raw).strip()[:19], "%Y:%m:%d %H:%M:%S").strftime("%Y-%m-%d")
        except ValueError:
            pass
    return ""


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
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    src = pathlib.Path(sys.argv[1]).expanduser()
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
        name = slug(path.stem)
        for edge, suffix in ((THUMB_EDGE, "-thumb"), (FULL_EDGE, "")):
            copy = im.copy()
            copy.thumbnail((edge, edge), Image.LANCZOS)
            copy.save(OUT / f"{name}{suffix}.webp", "WEBP", quality=QUALITY, method=6)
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

    # Oldest first; undated photos (and ties) keep their file-name order.
    photos.sort(key=lambda p: p["date"] or "9999")
    js = ("/* Built by tools/build-gallery.py. Do not edit by hand: re-run the script. */\n"
          "window.GALLERY_PHOTOS = " + json.dumps(photos, indent=1) + ";\n")
    (OUT / "photos.js").write_text(js)
    size = sum(f.stat().st_size for f in OUT.glob("*.webp"))
    print(f"{len(photos)} photos, {size / 1024:.0f} KB of WebP, wrote {OUT / 'photos.js'}")


if __name__ == "__main__":
    main()
