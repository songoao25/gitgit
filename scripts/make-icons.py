#!/usr/bin/env python3
"""Regenerate brand icon rasters from the current (unfinalised)
favicon glyph. v192 defect fix only: full-bleed background, no
white corners baked in; maskable variant keeps glyph in the
central 80% safe circle. Direction is NOT finalised here."""
from PIL import Image, ImageDraw
import math

BG = (13, 17, 23)       # #0d1117
FG = (240, 246, 252)    # #f0f6fc
BLUE = (47, 129, 247)   # #2f81f7
GOLD = (227, 179, 65)   # #e3b341

def draw(size, scale=1.0):
    ss = 4
    img = Image.new("RGB", (size * ss, size * ss), BG)
    d = ImageDraw.Draw(img)
    def pt(x, y):
        c = 256
        return ((c + (x - c) * scale) / 512 * size * ss,
                (c + (y - c) * scale) / 512 * size * ss)
    w = max(1, round(34 * scale / 512 * size * ss))
    # paths from favicon.svg: M176 172v62a80 80 0 0 0 80 80 /
    # M336 172v34a80 80 0 0 1-80 80 / M256 286v64
    def arc(cx, cy, r, a0, a1):
        half = 17  # stroke 34 in 512 space
        outer = [pt(cx + (r + half) * math.cos(math.radians(a)),
                    cy + (r + half) * math.sin(math.radians(a)))
                 for a in range(a0, a1 + 1, 2)]
        inner = [pt(cx + (r - half) * math.cos(math.radians(a)),
                    cy + (r - half) * math.sin(math.radians(a)))
                 for a in range(a1, a0 - 1, -2)]
        d.polygon(outer + inner, fill=FG)
    d.line([pt(176, 172), pt(176, 234)], fill=FG, width=w)
    arc(256, 234, 80, 90, 180)
    d.line([pt(336, 172), pt(336, 206)], fill=FG, width=w)
    arc(256, 206, 80, 0, 90)
    d.line([pt(256, 286), pt(256, 350)], fill=FG, width=w)
    for (cx, cy, r, col) in [(176, 130, 42, BLUE), (336, 130, 42, FG), (256, 392, 46, GOLD)]:
        x0, y0 = pt(cx - r, cy - r); x1, y1 = pt(cx + r, cy + r)
        d.ellipse([x0, y0, x1, y1], fill=col)
    return img.resize((size, size), Image.LANCZOS)

if __name__ == "__main__":
    draw(192).save("site/icon-192.png")
    draw(512).save("site/icon-512.png")
    draw(180).save("site/icon-180.png")
    draw(512, 0.8).save("site/icon-maskable-512.png")
    draw(512).save("android/res/mipmap-xxxhdpi/ic_launcher.png")
    draw(256).save("site/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    print("icons regenerated (full-bleed, no white corners)")
