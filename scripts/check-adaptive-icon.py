#!/usr/bin/env python3
"""v273 adaptive-icon safe-zone guard.

Android spec: foreground/background are 108x108dp; key content must
stay inside the central 72dp-diameter safe circle, the outer 18dp
ring gets cropped by launcher masks. 1.0.43 stuffed the whole
finished tile into the foreground, so the wordmark sat in the crop
ring and rendered squeezed/clipped on the home screen.

Usage: check-adaptive-icon.py <foreground.png> [...]
Exit 1 if any opaque pixel sits outside the safe circle.
"""
import sys
from PIL import Image
import numpy as np


def check(path):
    im = Image.open(path).convert("RGBA")
    w, h = im.size
    if w != h:
        print(f"FAIL {path}: not square {w}x{h}")
        return False
    alpha = np.array(im.split()[3]) > 10
    yy, xx = np.mgrid[0:h, 0:w]
    # safe circle: diameter 72/108 of canvas, centred
    r = w * 36.0 / 108.0
    outside = (xx - w / 2 + 0.5) ** 2 + (yy - h / 2 + 0.5) ** 2 > r * r
    bad = int((alpha & outside).sum())
    if bad:
        print(f"FAIL {path}: {bad} opaque px outside the 72dp safe circle")
        return False
    ys, xs = np.where(alpha)
    print(f"OK {path}: {w}x{h}, ink x {xs.min()}-{xs.max()} y {ys.min()}-{ys.max()}, "
          f"all inside safe circle")
    return True


if __name__ == "__main__":
    sys.exit(0 if all(check(p) for p in sys.argv[1:]) else 1)
