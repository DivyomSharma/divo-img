# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow", "numpy", "scipy"]
# ///
"""Post-processing helpers for the divo-img skill.

  info     <img>...                     size, mode, real alpha coverage
  cutout   <in> <out> [--key HEX]       chroma-key a flat-colour background to real alpha
  collage  <out> <img>...               combine several reference images into one sheet
  fit      <in> <out> --ratio W:H       centre-crop to a ratio, optional --max-width, format from <out> extension

Run with: uv run ~/.claude/skills/divo-img/scripts/imgtool.py <command> ...
"""
import argparse
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage


def hex_to_rgb(h: str) -> np.ndarray:
    h = h.lstrip("#")
    return np.array([int(h[i : i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def cmd_info(a):
    for p in a.images:
        im = Image.open(p)
        line = f"{p}: {im.width}x{im.height} {im.mode} ratio={im.width / im.height:.3f}"
        if "A" in im.getbands():
            alpha = np.asarray(im.getchannel("A"))
            line += f" alpha: {(alpha < 250).mean() * 100:.1f}% non-opaque, {(alpha == 0).mean() * 100:.1f}% fully clear"
        else:
            line += " alpha: none (opaque)"
        print(line)


def cmd_cutout(a):
    im = Image.open(a.input).convert("RGB")
    rgb = np.asarray(im).astype(np.float32)
    key = hex_to_rgb(a.key)
    d = np.linalg.norm(rgb - key, axis=2)
    lo, hi = a.tolerance, a.tolerance + a.feather

    # Background = key-like pixels connected to the image border (keeps matching colours inside the subject).
    cand = d < hi
    labels, _ = ndimage.label(cand)
    border = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    border = border[border != 0]
    region = np.isin(labels, border)

    alpha = np.where(region, np.clip((d - lo) / (hi - lo), 0, 1), 1.0).astype(np.float32)

    # Despill: undo the key-colour blend on semi-transparent edge pixels.
    out = rgb.copy()
    edge = region & (alpha > 0.02) & (alpha < 1)
    a3 = alpha[..., None]
    out[edge] = np.clip((rgb[edge] - (1 - a3[edge]) * key) / a3[edge], 0, 255)
    out[alpha <= 0.02] = 0

    rgba = np.dstack([out, alpha * 255]).astype(np.uint8)
    res = Image.fromarray(rgba, "RGBA")
    if a.trim:
        box = res.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
        if box:
            res = res.crop(box)
    Path(a.output).parent.mkdir(parents=True, exist_ok=True)
    res.save(a.output)
    clear = (np.asarray(res.getchannel("A")) == 0).mean() * 100
    print(f"wrote {a.output} {res.width}x{res.height} RGBA, {clear:.1f}% fully transparent")


def cmd_collage(a):
    ims = [Image.open(p).convert("RGB") for p in a.images]
    h = a.height
    ims = [i.resize((max(1, round(i.width * h / i.height)), h), Image.LANCZOS) for i in ims]
    sheet = Image.new("RGB", (sum(i.width for i in ims) + 8 * (len(ims) - 1), h), "white")
    x = 0
    for i in ims:
        sheet.paste(i, (x, 0))
        x += i.width + 8
    Path(a.output).parent.mkdir(parents=True, exist_ok=True)
    sheet.save(a.output)
    print(f"wrote {a.output} {sheet.width}x{sheet.height} from {len(ims)} images")


def cmd_fit(a):
    im = Image.open(a.input)
    if a.ratio:
        rw, rh = (float(x) for x in a.ratio.split(":"))
        target = rw / rh
        cur = im.width / im.height
        if cur > target:
            w = round(im.height * target)
            x = (im.width - w) // 2
            im = im.crop((x, 0, x + w, im.height))
        elif cur < target:
            h = round(im.width / target)
            y = (im.height - h) // 2
            im = im.crop((0, y, im.width, y + h))
    if a.max_width and im.width > a.max_width:
        im = im.resize((a.max_width, round(im.height * a.max_width / im.width)), Image.LANCZOS)
    Path(a.output).parent.mkdir(parents=True, exist_ok=True)
    ext = Path(a.output).suffix.lower()
    kwargs = {"quality": a.quality} if ext in (".webp", ".jpg", ".jpeg") else {}
    if ext in (".jpg", ".jpeg") and im.mode != "RGB":
        im = im.convert("RGB")
    im.save(a.output, **kwargs)
    print(f"wrote {a.output} {im.width}x{im.height} {im.mode}")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("info"); s.add_argument("images", nargs="+"); s.set_defaults(fn=cmd_info)

    s = sub.add_parser("cutout")
    s.add_argument("input"); s.add_argument("output")
    s.add_argument("--key", default="#00FF00", help="background colour the image was generated on (default #00FF00)")
    s.add_argument("--tolerance", type=float, default=70, help="colour distance treated as fully background")
    s.add_argument("--feather", type=float, default=60, help="extra distance over which edges fade in")
    s.add_argument("--trim", action="store_true", help="crop to the subject's bounding box")
    s.set_defaults(fn=cmd_cutout)

    s = sub.add_parser("collage")
    s.add_argument("output"); s.add_argument("images", nargs="+")
    s.add_argument("--height", type=int, default=768); s.set_defaults(fn=cmd_collage)

    s = sub.add_parser("fit")
    s.add_argument("input"); s.add_argument("output")
    s.add_argument("--ratio", help="e.g. 16:9"); s.add_argument("--max-width", type=int)
    s.add_argument("--quality", type=int, default=88); s.set_defaults(fn=cmd_fit)

    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    sys.exit(main())
