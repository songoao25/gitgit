#!/usr/bin/env python3
"""v291 before/after compare figures.

v290 review P2: the compare title was silently truncated at
the panel edge ("paint-onl" for "paint-only"). Titles here
shrink to fit their panel and the fit is asserted — a title
that cannot fit at the minimum size raises instead of
clipping. Panels are never cropped: both sides scale to a
common height keeping aspect.
用法: python3 scripts/compare-v291.py
"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, "screenshots")
CJKB = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
TITLE_H = 64
GAP = 16
AMBER = (176, 116, 0)
GREEN = (22, 128, 62)
BG = (255, 255, 255)

def fit_font(draw, text, maxw, start=34, minimum=18):
    size = start
    while size > minimum:
        font = ImageFont.truetype(CJKB, size)
        if draw.textlength(text, font=font) <= maxw:
            return font
        size -= 2
    font = ImageFont.truetype(CJKB, minimum)
    if draw.textlength(text, font=font) > maxw:
        raise AssertionError(f"compare title cannot fit, refusing to truncate: {text}")
    return font

def compare(left_path, left_title, right_path, right_title, out):
    left = Image.open(os.path.join(SHOTS, left_path)).convert("RGB")
    right = Image.open(os.path.join(SHOTS, right_path)).convert("RGB")
    h = max(left.height, right.height)
    def scaled(img):
        if img.height == h:
            return img
        w = round(img.width * h / img.height)
        return img.resize((w, h), Image.LANCZOS)
    left, right = scaled(left), scaled(right)
    W = left.width + GAP + right.width
    img = Image.new("RGB", (W, TITLE_H + h), BG)
    d = ImageDraw.Draw(img)
    for x, panel, title, color in [
            (0, left, left_title, AMBER),
            (left.width + GAP, right, right_title, GREEN)]:
        font = fit_font(d, title, panel.width - 24)
        assert d.textlength(title, font=font) <= panel.width - 24, \
            f"compare title truncated: {title}"
        d.text((x + 12, 12), title, font=font, fill=color)
        img.paste(panel, (x, TITLE_H))
    img.save(os.path.join(SHOTS, out))
    print(out, img.size)

if __name__ == "__main__":
    compare("v290-before-detail-1100.png", "改前 1100 点击无反应",
            "v291-detail-1100.png", "改后 1100 开 detail sheet",
            "v291-detail-1100-compare.png")
    compare("v290-before-card-dark-390.png", "改前 v289 深色无表面",
            "v291-card-dark-390.png", "改后 v291 深色表面 paint-only",
            "v291-card-dark-compare.png")
    compare("v289-smart-360x600.png", "改前 360x600 圆点压正文",
            "v291-smart-360x600.png", "改后 360x600 圆点让开正文",
            "v291-smart-360x600-compare.png")
