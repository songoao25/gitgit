#!/usr/bin/env python3
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os
S=os.path.expanduser('~/workspace/gitgit/screenshots')
W=1080; PAD=72; CW=W-2*PAD
BG=(13,17,23); FG=(240,246,252); MUT=(148,163,184); HAIR=(48,54,61)
BLUE=(2,101,255); PUR=(145,68,206)
def font(sz,serif=False,bold=False):
    if serif: p='/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc' if bold else '/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc'
    else: p='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc' if bold else '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
    return ImageFont.truetype(p,sz)
# measure pass with tall canvas then crop
img=Image.new('RGB',(W,6000),BG); d=ImageDraw.Draw(img)
def wrap(text,f,width):
    lines=[]; cur=''
    for ch in text:
        if d.textlength(cur+ch,font=f)>width and cur: lines.append(cur); cur=ch
        else: cur+=ch
    if cur: lines.append(cur)
    return lines
def text(x,y,s,f,fill=FG,lh=None,width=CW):
    lh=lh or int(f.size*1.45)
    for ln in wrap(s,f,width):
        d.text((x,y),ln,font=f,fill=fill); y+=lh
    return y
def rounded(im,r=36):
    m=Image.new('L',im.size,0); ImageDraw.Draw(m).rounded_rectangle([0,0,im.size[0]-1,im.size[1]-1],r,fill=255)
    out=Image.new('RGBA',im.size,(0,0,0,0)); out.paste(im,(0,0)); out.putalpha(m); return out
def shot(name,w,crop_h=None,crop_y=0):
    im=Image.open(os.path.join(S,name)).convert('RGB')
    if crop_h: im=im.crop((0,crop_y,im.size[0],crop_y+crop_h))
    im=im.resize((w,int(im.size[1]*w/im.size[0])),Image.LANCZOS)
    return rounded(im,40)
def paste(im,x,y):
    img.paste(im,(x,y),im)
    d.rounded_rectangle([x,y,x+im.size[0]-1,y+im.size[1]-1],40,outline=HAIR,width=2)
    return y+im.size[1]
def grad_bar(x,y,w,h=6):
    for i in range(w):
        t=i/w; c=tuple(int(BLUE[j]+(PUR[j]-BLUE[j])*t) for j in range(3))
        d.line([(x+i,y),(x+i,y+h)],fill=c)
def section(y,kicker,title):
    grad_bar(PAD,y,72); y+=28
    y=text(PAD,y,kicker,font(30,bold=True),fill=(88,166,255),lh=40)
    y=text(PAD,y+6,title,font(58,serif=True,bold=True),lh=76)
    return y+18
def bullets(y,items):
    for head,body in items:
        d.ellipse([PAD,y+16,PAD+12,y+28],fill=(88,166,255))
        yy=text(PAD+36,y,head,font(37,bold=True),lh=50,width=CW-36)
        yy=text(PAD+36,yy,body,font(33),fill=MUT,lh=48,width=CW-36)
        y=yy+22
    return y

y=84
y=text(PAD,y,'gitgit',font(64,serif=True,bold=True),lh=80)
y=text(PAD,y+10,'昨天，一次更完',font(96,serif=True,bold=True),lh=124)
y=text(PAD,y+8,'网页、安卓、DSH 插件，三端一起上新。',font(38),fill=MUT,lh=54)
y+=26
# version chips row as plain text with hairline
d.line([(PAD,y),(W-PAD,y)],fill=HAIR,width=2); y+=30
y=text(PAD,y,'网页 v296    安卓 1.0.61    DSH 插件 0.2.0',font(36,bold=True),lh=50)
y+=54

y=section(y,'网页 · v296','搜得准，刷得顺')
a=shot('v296-search-home.png',452,crop_h=980); b=shot('v296-rec-settings.png',452,crop_h=980,crop_y=620)
paste(a,PAD,y); y2=paste(b,PAD+484,y); y=y2+44
y=bullets(y,[
 ('搜索找准了','搜 owner/repo，精确的那个永远第一。粘贴 GitHub 链接直接定位，@用户、话题、语言都能认，还有最近搜索和热门话题。'),
 ('推荐懂你的口味','星标、复刻、关注、停留都会学你的口味。设置里看得见、能关、能清，只存在这台设备，不上传。'),
 ('README 能看中文','有官方中文版直接看官方的；没有的点「翻译全文」分段翻，代码不动，翻完存下来下次直接看。'),
 ('去框，沉浸回来','整页外框、卡片圆框、搜索圆框全删，智能卡片细线保留。加载换成品牌字呼吸，快速上下刷不再抽搐。'),
])
y+=30
y=section(y,'安卓 · 1.0.61','闪退修好，覆盖安装')
a=shot('v295-phone-zh-dark.png',452,crop_h=490); b=shot('v296-loading-b-dark.png',452,crop_h=980,crop_y=520)
paste(a,PAD,y); y2=paste(b,PAD+484,y); y=y2+44
y=bullets(y,[
 ('启动闪退修好了','重新下载 1.0.61 覆盖安装就能用，不用先卸载。'),
 ('设置页原生重做','苹果式分组列表，GitHub 图标与品牌色，深浅色都适配。'),
 ('国内自动选快线','信息流、接口、README、图片按实测速度选线；账号动作永远直连。'),
 ('有新版会提醒','App 内自动检查更新，下载后走系统安装器。关注、星标点了有形变反馈。'),
])
y+=30
y=section(y,'DSH 插件 · 0.2.0','已发布到 NPM')
# icon tile cropped from real preview asset
icon=Image.open(os.path.join(S,'dsh-sidebar-git-preview.png')).convert('RGB').crop((858,182,966,290)).resize((180,180),Image.LANCZOS)
icon=rounded(icon,44); paste(icon,PAD,y)
yy=text(PAD+220,y+8,'dsh-gitgit',font(52,serif=True,bold=True),lh=66,width=CW-220)
yy=text(PAD+220,yy,'在 DSH 里直接刷 gitgit',font(36),fill=MUT,lh=50,width=CW-220)
y=max(y+180,yy)+44
y=bullets(y,[
 ('插件正式发布','dsh-gitgit 0.2.0 已上 NPM，可直接安装，DSH 侧边栏里嵌着 gitgit 信息流。'),
 ('与主站同批更新','搜索、加载、推荐在插件里自动同步，不用等插件发版。'),
])
y+=36
d.line([(PAD,y),(W-PAD,y)],fill=HAIR,width=2); y+=36
y=text(PAD,y,'怎么更新',font(48,serif=True,bold=True),lh=64)
y+=10
for ln in ['安卓：打开 gitgit.songsong.win，下载 1.0.61 覆盖安装','网页：刷新一下，就是新版','DSH：安装 dsh-gitgit 0.2.0']:
    y=text(PAD,y,ln,font(35),fill=MUT,lh=54)
y+=28
y=text(PAD,y,'gitgit.songsong.win',font(40,serif=True,bold=True),fill=(88,166,255),lh=56)
y=text(PAD,y+6,'有问题直接在群里说，看到就回。',font(32),fill=MUT,lh=46)
y+=84
img.crop((0,0,W,y)).save(os.path.join(S,'update-notice-20261225-v5.png'))
print('saved',W,y)
