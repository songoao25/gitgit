#!/usr/bin/env python3
# progress-v310: B thin line + micro shadow, actual screenshots,
# rounded corners, explicit scope, no bullet dots.
from PIL import Image, ImageDraw, ImageFont
import os

S = os.path.expanduser("~/workspace/gitgit/screenshots")
SITE = os.path.expanduser("~/workspace/gitgit/site")
W, H = 1080, 1580
BG = (13, 17, 23); CARD = (22, 27, 34); FG = (240, 246, 252)
MUT = (168, 182, 199); FAINT = (125, 139, 157); HAIR = (52, 61, 72)
BLUE = (88, 166, 255); NUMS = "一二三四"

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

def shot(name, width, radius=30):
    im = Image.open(os.path.join(S, name)).convert("RGB")
    im = im.resize((width, int(im.size[1] * width / im.size[0])), Image.LANCZOS)
    return rounded(im, radius)

icon = Image.open(os.path.join(SITE, "icon-512.png")).convert("RGB")
icon = rounded(icon.resize((88, 88), Image.LANCZOS), 20)
img.paste(icon, (72, 72), icon)
text(184, 70, "gitgit v310 已上线", font(62, serif=True, bold=True), lh=80, width=760)
text(184, 154, "B 版落地。玻璃高光全去掉，只留细线加微影。",
     font(30), fill=MUT, lh=44, width=760)
d.line([(72, 232), (W - 72, 232)], fill=HAIR, width=2)

y = 272
items = [
    ("材质换了", "实底 94%，一条 1px 细线，一层 1px 微影。无高光、无发光、无模糊、无重阴影。"),
    ("全站一起改", "顶栏、搜索、头像、返回、侧轨、桌面导航、半屏关闭、搜索框、分段、标签、按钮、提示、二级页标题和操作、开关、下载按钮、顶栏模糊层。"),
    ("深浅色一致", "深色和浅色同一套细线逻辑，下载按钮保留蓝色实底，但不再发光。"),
]
for i, (title, body) in enumerate(items):
    d.text((72, y), NUMS[i] + "、", font=font(30, bold=True), fill=BLUE)
    yy = text(132, y, title, font(34, bold=True), lh=46, width=876)
    yy = text(132, yy + 2, body, font(28), fill=MUT, lh=41, width=876)
    y = yy + 30

y += 10
surfaces = [
    ("首页深色", "v310-b-dark-home.png"),
    ("首页浅色", "v310-b-light-home.png"),
    ("设置", "v310-b-settings.png"),
    ("搜索", "v310-b-search.png"),
]
x = 72
for label, name in surfaces:
    paste(shot(name, 216, 28), x, y, 28)
    text(x, y + 486, label, font(25), fill=FAINT, lh=34, width=216)
    x += 240
y += 560
d.line([(72, y), (W - 72, y)], fill=HAIR, width=2)
y += 38
y = text(72, y, "怎么更新", font(40, serif=True, bold=True), lh=54) + 16
y = text(72, y, "一、网页刷新，就是 v310。安卓和 DSH 内嵌页随网页同步，不用重装。",
         font(29), fill=MUT, lh=43)
y += 22
text(72, y, "线上回读 v310，GitHub main v310。沙盒截图，非真机。做好了，待真机验收。",
     font(27), fill=FAINT, lh=38)

out = os.path.join(S, "progress-v310-deployed.png")
img.save(out)
print("saved", out, img.size, "content ends", y)
