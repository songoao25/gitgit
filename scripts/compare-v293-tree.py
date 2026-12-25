#!/usr/bin/env python3
"""v293 C队 tree before/after compare figures.

A20 news long-press menu + A19 comment draft login intercept.
Titles shrink to
fit their panel and the fit is asserted — a title that
cannot fit at the minimum size raises instead of clipping
(refusing to truncate). Panels are never cropped.
用法: python3 scripts/compare-v293-tree.py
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
    compare("v293-before-news-menu.png", "改前 长按只开详情无菜单",
            "v293-news-menu.png", "改后 资讯长按菜单三钮",
            "v293-news-menu-compare.png")
    compare("v293-before-comment-draft.png", "改前 未登录评论框禁用",
            "v293-comment-draft.png", "改后 写草稿点发送才登录",
            "v293-comment-draft-compare.png")
    compare("v293-before-tree-smart-360x600.png", "改前 360x600 智能卡",
            "v293-tree-smart-360x600.png", "改后 360x600 智能卡同面",
            "v293-tree-smart-360x600-compare.png")
