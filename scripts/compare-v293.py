#!/usr/bin/env python3
"""v293 before/after compare figures.

v292 review: guard probes, not a visual redesign — panels
show the same surfaces before/after so any visual regression
from the v293 cascade/shot round would be visible. Titles shrink to
fit their panel and the fit is asserted — a title that
cannot fit at the minimum size raises instead of clipping
(refusing to truncate). Panels are never cropped.
用法: python3 scripts/compare-v293.py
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
    compare("v292-detail-1280.png", "改前 v292 1280 详情栏",
            "v293-detail-1280.png", "改后 v293 1280 详情栏同面",
            "v293-detail-1280-compare.png")
    compare("v292-card-dark-390.png", "改前 v292 深色表面",
            "v293-card-dark-390.png", "改后 v293 深色表面同面",
            "v293-card-dark-compare.png")
    compare("v292-smart-360x600.png", "改前 v292 360x600 智能卡",
            "v293-smart-360x600.png", "改后 v293 360x600 智能卡同面",
            "v293-smart-360x600-compare.png")
