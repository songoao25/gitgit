#!/usr/bin/env python3
"""Cut the reindeer burst straight out of the reference video (维护者:
直接抠图原素材用起来). Frames 1-26 of the 30fps/1s loop (the Now
panel, centre 960,360, peak bbox 380x380), black background removed
by border-connected flood fill so the black pupils/mouth survive.
Output: site/moose-burst-v301.png, 26 frames x 252px sprite strip.
Usage: make-moose-sprite.py <reference.mp4>"""
import subprocess, sys, tempfile, os
import numpy as np
from PIL import Image, ImageFilter, ImageOps
from scipy import ndimage

SRC = sys.argv[1]
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
FRAMES, CELL, CROP = 26, 252, 420  # crop square around (960,360)

with tempfile.TemporaryDirectory() as td:
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", SRC,
                    "-frames:v", str(FRAMES), f"{td}/f%03d.png"], check=True)
    strip = Image.new("RGBA", (CELL * FRAMES, CELL), (0, 0, 0, 0))
    for i in range(FRAMES):
        im = Image.open(f"{td}/f{i+1:03d}.png").convert("RGB")
        im = im.crop((960 - CROP // 2, 360 - CROP // 2,
                      960 + CROP // 2, 360 + CROP // 2))
        a = np.array(im).astype(np.int16)
        dark = a.max(axis=2) < 34
        lab, _ = ndimage.label(dark)
        border = set(np.unique(np.concatenate(
            [lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
        bg = np.isin(lab, list(border))
        # feather: alpha ramps with brightness inside the bg region's
        # dilated edge so anti-aliased rim pixels blend, not halo
        edge = ndimage.binary_dilation(bg, iterations=2) & ~bg
        alpha = np.full(dark.shape, 255, np.uint8)
        alpha[bg] = 0
        alpha[edge] = np.clip((a.max(axis=2)[edge] - 10) * 255 // 60,
                              0, 255).astype(np.uint8)
        rgba = np.dstack([np.array(im), alpha])
        frame = Image.fromarray(rgba).resize((CELL, CELL), Image.LANCZOS)
        strip.paste(frame, (i * CELL, 0))
    # flat illustration: median+posterize+128-colour palette keeps the
    # exact frames at ~140KB instead of ~440KB noisy webp
    rgb = ImageOps.posterize(
        strip.convert("RGB").filter(ImageFilter.MedianFilter(3)), 5)
    flat = rgb.convert("RGBA"); flat.putalpha(strip.split()[3])
    out = os.path.join(ROOT, "site", "moose-burst-v301.png")
    flat.quantize(colors=128, method=Image.FASTOCTREE,
                  dither=Image.NONE).save(out, optimize=True)
    print(out, strip.size, os.path.getsize(out), "bytes")
