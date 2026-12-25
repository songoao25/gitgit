#!/usr/bin/env python3
# progress-v309: say exactly what changed, rounded screenshots only,
# numbered items, no bullet dots.
from PIL import Image, ImageDraw, ImageFont
import os

S = os.path.expanduser("~/workspace/gitgit/screenshots")
SITE = os.path.expanduser("~/workspace/gitgit/site")
W, H = 1080, 2060
BG = (13, 17, 23)
CARD = (22, 27, 34)
FG = (240, 246, 252)
MUT = (168, 182, 199)
FAINT = (125, 139, 157)
HAIR = (52, 61, 72)
BLUE = (88, 166, 255)
NUMS = "一二三四五六"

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
            cur += ch
            continue
        if d.textlength(cur + ch, font=f) > width and cur:
            lines.append(cur)
            cur = ch
        else:
            cur += ch
    if cur:
        lines.append(cur)
    return lines

def text(x, y, s, f, fill=FG, lh=None, width=560):
    lh = lh or int(f.size * 1.45)
    for line in wrap(s, f, width):
        d.text((x, y), line, font=f, fill=fill)
        y += lh
    return y

def rounded(im, radius):
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle(
        [0, 0, im.size[0] - 1, im.size[1] - 1], radius, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    out.paste(im, (0, 0))
    out.putalpha(mask)
    return out

def paste_rounded(im, x, y, radius):
    img.paste(im, (x, y), im)
    d.rounded_rectangle([x, y, x + im.size[0] - 1, y + im.size[1] - 1],
                        radius, outline=HAIR, width=2)
    return y + im.size[1]

def shot(name, width, box=None, radius=36):
    im = Image.open(os.path.join(S, name)).convert("RGB")
    if box:
        im = im.crop(box)
    im = im.resize((width, int(im.size[1] * width / im.size[0])),
                   Image.LANCZOS)
    return rounded(im, radius)

# Header
icon = Image.open(os.path.join(SITE, "icon-512.png")).convert("RGB")
icon = rounded(icon.resize((88, 88), Image.LANCZOS), 20)
img.paste(icon, (72, 72), icon)
text(184, 70, "gitgit v309 已上线", font(64, serif=True, bold=True), lh=82, width=760)
text(184, 154, "从 v296 补齐到 v309，更新内容写清。",
     font(30), fill=MUT, lh=44, width=760)
d.line([(72, 232), (W - 72, 232)], fill=HAIR, width=2)

# Right screenshots, rounded corners, labelled sandbox.
sx = 668
sy = paste_rounded(shot("v309-topbar-home-dark.png", 340, None, 38),
                   sx, 272, 38)
sy = text(sx, sy + 16, "沙盒截图，非真机", font(24), fill=FAINT, lh=34, width=340)
sy += 28
sy = paste_rounded(shot("v309-topbar-390-dark.png", 340, None, 30), sx, sy, 30)
sy = text(sx, sy + 14, "顶栏新间距", font(24), fill=FAINT, lh=34, width=340) + 30
d.rounded_rectangle([sx, sy, sx + 339, sy + 238], 32,
                    fill=(18, 24, 33), outline=HAIR, width=2)
text(sx + 28, sy + 28, "安卓包 247 KB", font(34, bold=True), lh=46, width=284)
text(sx + 28, sy + 88, "主要是壳，内容随网页实时更新。",
     font(26), fill=MUT, lh=38, width=284)
text(sx + 28, sy + 172, "/android", font(32, serif=True, bold=True),
     fill=BLUE, lh=42, width=284)

# Left update list
x = 72
y = 272
def section(title):
    global y
    y = text(x, y, title, font(40, serif=True, bold=True), lh=54, width=560) + 12

def item(idx, title, body):
    global y
    d.text((x, y), NUMS[idx] + "、", font=font(28, bold=True), fill=BLUE)
    yy = text(x + 58, y, title, font(30, bold=True), lh=40, width=502)
    yy = text(x + 58, yy + 2, body, font(26), fill=MUT, lh=37, width=502)
    y = yy + 20

section("一、网页版 gitgit v309")
item(0, "顶栏松一点", "圆钮收小，间距加大，胶囊增高，频道标签更宽。")
item(1, "安卓下载不再藏着", "顶栏、设置、关于、分享都有入口，短链是 /android。")
item(2, "提醒不盖顶栏", "浏览时静默排队，刷新后才短暂回执更新了几个。")
item(3, "返回和横滑修好", "二级页返回可靠，频道横滑整页跟手，动画更丝滑。")
item(4, "搜索、推荐、速览提速", "精确搜索，口味推荐，README 提前准备，翻译不再卡半截。")

section("二、安卓版 gitgit 1.0.62")
item(0, "侧滑返回修好", "二级页先回上一页，主页才退桌面，刷流位置保留。")
item(1, "安装包只有 247 KB", "它主要是壳，内容随网页实时更新，所以体积很小。")

section("三、DSH 插件 0.2.0")
item(0, "dsh-gitgit 安装命令", "dsh plugin install dsh-gitgit。内嵌页随网页版同步更新。")

# Bottom update steps
by = 1680
d.line([(72, by), (W - 72, by)], fill=HAIR, width=2)
text(72, by + 34, "怎么更新", font(40, serif=True, bold=True), lh=54, width=300)
steps = [
    "一、网页刷新，就是 v309。",
    "二、安卓打开 gitgit.songsong.win/android 覆盖安装。",
    "三、DSH 粘贴 dsh plugin install dsh-gitgit。",
]
yy = by + 34
for s in steps:
    yy = text(300, yy, s, font(28), fill=MUT, lh=42, width=708) + 8
text(72, H - 104, "线上回读 v309，GitHub main v309。做好了，待真机验收。",
     font(27), fill=FAINT, lh=38, width=936)

out = os.path.join(S, "progress-v309-deployed.png")
img.save(out)
print("saved", out, img.size)
