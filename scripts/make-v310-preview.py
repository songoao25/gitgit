#!/usr/bin/env python3
# v310 thin-line preview board: actual DOM screenshots, rounded,
# numbered/labelled, no bullet dots. Preview only, not deployed.
from PIL import Image, ImageDraw, ImageFont
import os

S = os.path.expanduser("~/workspace/gitgit/screenshots")
W, H = 1080, 2700
BG = (13, 17, 23); CARD = (22, 27, 34); FG = (240, 246, 252)
MUT = (168, 182, 199); FAINT = (125, 139, 157); HAIR = (52, 61, 72)
BLUE = (88, 166, 255)

def font(sz, serif=False, bold=False):
    kind = "Serif" if serif else "Sans"
    weight = "Bold" if bold else "Regular"
    return ImageFont.truetype(
        f"/usr/share/fonts/opentype/noto/Noto{kind}CJK-{weight}.ttc", sz)

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)
d.rounded_rectangle([36, 36, W - 37, H - 37], 48, fill=CARD, outline=HAIR, width=2)

def wrap(text, f, width):
    lines, cur = [], ""
    for ch in text:
        if ch in "，。、；：）」" and cur:
            cur += ch; continue
        if d.textlength(cur + ch, font=f) > width and cur:
            lines.append(cur); cur = ch
        else:
            cur += ch
    if cur: lines.append(cur)
    return lines

def text(x, y, s, f, fill=FG, lh=None, width=936):
    lh = lh or int(f.size * 1.45)
    for line in wrap(s, f, width):
        d.text((x, y), line, font=f, fill=fill); y += lh
    return y

def rounded(im, radius):
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [0, 0, im.size[0] - 1, im.size[1] - 1], radius, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    out.paste(im, (0, 0)); out.putalpha(mask)
    return out

def paste(im, x, y, radius):
    img.paste(im, (x, y), im)
    d.rounded_rectangle([x, y, x + im.size[0] - 1, y + im.size[1] - 1],
                        radius, outline=HAIR, width=2)
    return y + im.size[1]

def shot(name, width, box=None, radius=30):
    im = Image.open(os.path.join(S, name)).convert("RGB")
    if box: im = im.crop(box)
    im = im.resize((width, int(im.size[1] * width / im.size[0])), Image.LANCZOS)
    return rounded(im, radius)

y = 72
y = text(72, y, "细线预案，先看不部署", font(62, serif=True, bold=True), lh=80)
y = text(72, y + 8, "所有玻璃高光统一去掉，只留一条细线。下面是真实页面截图，沙盒非真机。",
         font(30), fill=MUT, lh=44)
y += 34
d.line([(72, y), (W - 72, y)], fill=HAIR, width=2)
y += 40

variants = [
    ("现版", "玻璃高光加两层阴影，边框偏亮。", "v310-preview-current-dark-topbar.png"),
    ("A 推荐，纯细线", "实底 94%，1px 细线，无高光、无阴影、无模糊。", "v310-preview-a-dark-topbar.png"),
    ("B 细线加微影", "和 A 一样，只多一层很淡的 1px 微影。", "v310-preview-b-dark-topbar.png"),
    ("C 全透明细线", "底全透明，只剩细线。复杂背景下可读性有风险。", "v310-preview-c-dark-topbar.png"),
]
for title, body, name in variants:
    yy = text(72, y, title, font(34, bold=True),
              fill=BLUE if title.startswith("A ") else FG, lh=46, width=936)
    yy = text(72, yy + 2, body, font(27), fill=MUT, lh=38, width=936)
    y = paste(shot(name, 936, (0, 0, 780, 170), 30), 72, yy + 16, 30) + 36

y += 6
y = text(72, y, "A 版放到全站的样子", font(42, serif=True, bold=True), lh=56) + 22
surfaces = [
    ("首页深色", "v310-preview-a-dark-home.png"),
    ("首页浅色", "v310-preview-a-light-home.png"),
    ("设置", "v310-preview-a-settings.png"),
    ("搜索", "v310-preview-a-search.png"),
]
x = 72
for label, name in surfaces:
    paste(shot(name, 216, None, 28), x, y, 28)
    text(x, y + 486, label, font(25), fill=FAINT, lh=34, width=216)
    x += 240
y += 548
d.line([(72, y), (W - 72, y)], fill=HAIR, width=2)
y += 36
y = text(72, y, "会一起改的范围", font(38, serif=True, bold=True), lh=52) + 14
y = text(72, y,
         "顶栏、搜索、头像、返回、侧轨、桌面导航、半屏关闭、搜索框、分段、标签、按钮、提示、二级页标题和操作、开关、下载按钮发光、顶栏模糊层。全部只留 1px 细线。",
         font(28), fill=MUT, lh=42)
y += 24
text(72, y, "你选 A、B、C 哪一版，我再落地部署。", font(30, bold=True), fill=BLUE, lh=44)

out = os.path.join(S, "v310-thin-line-preview.png")
img.save(out)
print("saved", out, img.size, "content ends", y)
