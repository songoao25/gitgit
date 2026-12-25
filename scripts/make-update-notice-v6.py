#!/usr/bin/env python3
# 更新公告 v6：分功能更新 / Bug 修复；条目用一二三编号，禁止圆点；
# 图标用官方 icon-512 原图；截图裁切避开测试数据与半行文字。
from PIL import Image, ImageDraw, ImageFont
import os
S = os.path.expanduser('~/workspace/gitgit/screenshots')
SITE = os.path.expanduser('~/workspace/gitgit/site')
W = 1080; PAD = 72; CW = W - 2 * PAD
BG = (13, 17, 23); FG = (240, 246, 252); MUT = (148, 163, 184); HAIR = (48, 54, 61)
BLUE = (88, 166, 255)
NUMS = '一二三四五六七八九十'

def font(sz, serif=False, bold=False):
    if serif:
        p = '/usr/share/fonts/opentype/noto/NotoSerifCJK-%s.ttc' % ('Bold' if bold else 'Regular')
    else:
        p = '/usr/share/fonts/opentype/noto/NotoSansCJK-%s.ttc' % ('Bold' if bold else 'Regular')
    return ImageFont.truetype(p, sz)

img = Image.new('RGB', (W, 9000), BG); d = ImageDraw.Draw(img)

def wrap(text, f, width):
    lines, cur = [], ''
    for ch in text:
        if ch in '，。、；：！？）」』' and cur:
            cur += ch; continue
        if d.textlength(cur + ch, font=f) > width and cur:
            lines.append(cur); cur = ch
        else:
            cur += ch
    if cur: lines.append(cur)
    return lines

def text(x, y, s, f, fill=FG, lh=None, width=CW):
    lh = lh or int(f.size * 1.5)
    for ln in wrap(s, f, width):
        d.text((x, y), ln, font=f, fill=fill); y += lh
    return y

def rounded(im, r):
    m = Image.new('L', im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, im.size[0] - 1, im.size[1] - 1], r, fill=255)
    out = Image.new('RGBA', im.size, (0, 0, 0, 0)); out.paste(im, (0, 0)); out.putalpha(m)
    return out

def paste(im, x, y, outline=True):
    img.paste(im, (x, y), im)
    if outline:
        d.rounded_rectangle([x, y, x + im.size[0] - 1, y + im.size[1] - 1], 36, outline=HAIR, width=2)
    return y + im.size[1]

def shot(name, w, box=None):
    im = Image.open(os.path.join(S, name)).convert('RGB')
    if box: im = im.crop(box)
    im = im.resize((w, int(im.size[1] * w / im.size[0])), Image.LANCZOS)
    return rounded(im, 36)

def icon(w):
    im = Image.open(os.path.join(SITE, 'icon-512.png')).convert('RGB')
    im = im.resize((w, w), Image.LANCZOS)
    return rounded(im, int(w * 0.225))

def hairline(y):
    d.line([(PAD, y), (W - PAD, y)], fill=HAIR, width=2)
    return y + 2

def item(y, idx, title, body, image=None, caption=None):
    # 编号：一二三，衬线，左栏
    d.text((PAD, y), NUMS[idx] + '、', font=font(36, bold=True), fill=BLUE)
    x = PAD + 92; width = CW - 92
    yy = text(x, y, title, font(39, bold=True), lh=54, width=width)
    yy = text(x, yy + 2, body, font(33), fill=MUT, lh=50, width=width)
    if image is not None:
        yy = paste(image, x, yy + 26) + 18
        if caption:
            yy = text(x, yy, caption, font(27), fill=(110, 124, 143), lh=38, width=width)
    return yy + 40

def section(y, title, note):
    y = hairline(y) + 44
    yy = text(PAD, y, title, font(56, serif=True, bold=True), lh=74)
    yy = text(PAD, yy + 4, note, font(31), fill=MUT, lh=46)
    return yy + 48

# ---------- 头部 ----------
y = 80
paste(icon(88), PAD, y, outline=False)
yy = text(PAD + 116, y + 6, 'gitgit', font(58, serif=True, bold=True), lh=72)
d.text((W - PAD - d.textlength('12 月 24 日', font=font(32)), y + 22),
       '12 月 24 日', font=font(32), fill=MUT)
y += 88 + 56
y = text(PAD, y, '昨天更新了这些', font(88, serif=True, bold=True), lh=116)
y = text(PAD, y + 10, '网页、安卓、DSH 插件都更新了。下面分两部分写：先是新功能，后是修掉的问题。',
         font(34), fill=MUT, lh=52)
y += 40
y = hairline(y) + 34
# 三端版本：名称写清，安卓端与 DSH 插件不混
cols = [('网页', 'gitgit', 'v296'),
        ('安卓端（应用）', 'gitgit', '1.0.61'),
        ('DSH 插件', 'dsh-gitgit', '0.2.0')]
colw = CW // 3
for i, (a, b, c) in enumerate(cols):
    x = PAD + i * colw
    text(x, y, a, font(29), fill=MUT, lh=40, width=colw - 16)
    text(x, y + 44, b, font(31, bold=True), lh=44, width=colw - 16)
    text(x, y + 92, c, font(31), fill=BLUE, lh=44, width=colw - 16)
y += 92 + 44 + 58

# ---------- 一、功能更新 ----------
y = section(y, '功能更新', '这次新加的东西。')
y = item(y, 0, '搜索能认人话了',
         '搜 owner/repo，精确的那个排第一，不再被蹭名字的仓库挤下去。粘贴 GitHub 链接直接定位，'
         '@用户、topic:话题、language:语言 都能认。搜索页加了最近搜索和热门话题，中文关键词会按同义词找。',
         shot('v296-search-home.png', 540, (0, 0, 780, 855)), '搜索页：最近搜索和热门话题')
y = item(y, 1, '推荐开始学你的口味',
         '星标、复刻、关注、在一张卡上停留多久，都会慢慢影响排序。设置里能看到学到了什么，'
         '可以关掉，也可以一键清掉。口味只存在这台设备上，不上传。',
         shot('v296-rec-settings.png', 540, (0, 700, 780, 1328)), '设置里的推荐偏好：开关和你的口味')
y = item(y, 2, 'README 可以看中文',
         '有官方中文版的，直接打开官方的。没有的，点「翻译全文」分段翻，代码和链接不动，'
         '翻完存下来，下次打开直接看。想看原文随时切回去。',
         shot('v295-detail.png', 500, (0, 262, 390, 705)), '详情页：已翻译标记和智能总结')
y = item(y, 3, '安卓端 gitgit 设置页重做',
         '安卓端的应用名就叫 gitgit。这版设置页按原生方式重做了，分组列表，深色浅色都适配。'
         '国内打开会自动选快的那条线，账号相关的动作永远直连。有新版时 App 里会提醒。',
         shot('android-v293-settings-overview-1.png', 500, (0, 0, 780, 1042)), '安卓端设置页（浅色）')
# DSH：图标原图大展示 + 说明
d.text((PAD, y), NUMS[4] + '、', font=font(36, bold=True), fill=BLUE)
x = PAD + 92; width = CW - 92
yy = text(x, y, 'DSH 插件 dsh-gitgit 发布了', font(39, bold=True), lh=54, width=width)
yy = text(x, yy + 2,
          '插件名叫 dsh-gitgit，和安卓端 gitgit 不是一回事，别装混。已经发布到 NPM，'
          '装好后在 DSH 侧边栏里就能刷 gitgit。插件嵌的是主站页面，搜索、推荐这些更新会自动同步，不用等插件发新版。',
          font(33), fill=MUT, lh=50, width=width)
paste(icon(176), x, yy + 30, outline=False)
ty = text(x + 212, yy + 52, 'dsh-gitgit', font(48, serif=True, bold=True), lh=62, width=width - 212)
ty = text(x + 212, ty + 2, 'NPM 0.2.0 · 在 DSH 里刷 gitgit', font(31), fill=MUT, lh=44, width=width - 212)
y = max(yy + 30 + 176, ty) + 70

# ---------- 二、Bug 修复 ----------
y = section(y, 'Bug 修复', '这次修掉的问题。去框也算在这一部分，它本来就是个显示错误。')
y = item(y, 0, '多余的框删掉了',
         '整页外框、卡片圆框、搜索圆框，还有顶栏标签后面那块方形遮罩，都删了。'
         '智能卡片那圈细线是正常设计，保留。',
         shot('v298-hairline-dsh-plugin.png', 500, (0, 0, 780, 1015)), '现在的信息流：没有外框，顶栏只有文字和下划线')
y = item(y, 1, '快速滑动不再抽搐',
         '之前快速上下刷会卡、会抖。查到是滚动时反复算布局，这版改掉了。')
y = item(y, 2, '加载时不再几块东西互相遮',
         '旧的骨架占位删了，换成品牌字呼吸加一圈细弧，深色浅色一样。',
         shot('v296-loading-b-dark.png', 540, (0, 660, 780, 1040)), '新的加载画面')
y = item(y, 3, '安卓端启动闪退修好了',
         '之前有用户打开就闪退。重新下载 1.0.61 覆盖安装就能用，不用先卸载，数据还在。')
y = item(y, 4, '几处文字被切掉的问题修了',
         '部分页面标题和按钮文字显示不全，这版逐页查过、改过了。关注、星标点了也有形变反馈。')

# ---------- 怎么更新 ----------
y = hairline(y) + 44
y = text(PAD, y, '怎么更新', font(50, serif=True, bold=True), lh=68)
y += 18
steps = ['安卓端 gitgit：打开 gitgit.songsong.win，下载 1.0.61 覆盖安装。',
         '网页：刷新一下，就是新版。',
         'DSH 插件 dsh-gitgit：在 NPM 安装 0.2.0。']
for i, s in enumerate(steps):
    d.text((PAD, y), NUMS[i] + '、', font=font(33, bold=True), fill=BLUE)
    y = text(PAD + 84, y, s, font(33), fill=MUT, lh=50, width=CW - 84) + 14
y += 30
y = text(PAD, y, 'gitgit.songsong.win', font(42, serif=True, bold=True), fill=BLUE, lh=58)
y = text(PAD, y + 6, '有问题直接在群里说，看到就回。', font(32), fill=MUT, lh=46)
y += 88
img.crop((0, 0, W, y)).save(os.path.join(S, 'update-notice-20261225-v6.png'))
print('saved', W, y)
