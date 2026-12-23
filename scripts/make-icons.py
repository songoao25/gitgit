#!/usr/bin/env python3
"""v226 logo final: blue-purple gradient + FULL white serif "gitgit"
everywhere, no single-g. Type = web brand exactly: ui-serif,
"New York", Georgia, "Songti SC", serif; weight 800 (rendered
Noto Serif ExtraBold locally). Blue bg only on software icons
(favicon/PWA/APK/iOS/DSH sidebar); in-site brand = serif text only."""
from PIL import Image, ImageDraw, ImageFont
import os
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONT = "/usr/share/fonts/truetype/noto/NotoSerif-ExtraBold.ttf"

def gradient(w, h):
    tl = np.array([2,101,255.]); tr = np.array([57,30,219.])
    bl = np.array([52,21,211.]); br = np.array([145,68,206.])
    xs = np.linspace(0,1,w)[None,:,None]; ys = np.linspace(0,1,h)[:,None,None]
    arr = (tl*(1-xs)*(1-ys) + tr*xs*(1-ys) + bl*(1-xs)*ys + br*xs*ys)
    return Image.fromarray(arr.astype('uint8'))

def word_icon(px, frac=0.78):
    S = 1024
    img = gradient(S, S)
    d = ImageDraw.Draw(img)
    size = 100
    while d.textlength("gitgit", font=ImageFont.truetype(FONT, size)) < S * frac:
        size += 4
    f = ImageFont.truetype(FONT, size)
    d.text((S/2, S/2), "gitgit", font=f, fill=(255,255,255), anchor="mm")
    return img.resize((px, px), Image.LANCZOS)

def og():
    w, h = 1200, 630
    img = gradient(w, h)
    d = ImageDraw.Draw(img)
    d.text((w/2, h/2 - 40), "gitgit",
           font=ImageFont.truetype(FONT, 190), fill=(255,255,255), anchor="mm")
    sf = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 34)
    d.text((w/2, h-104), "Swipe through GitHub like a short-video feed",
           font=sf, fill=(255,255,255), anchor="mm")
    return img

if __name__ == "__main__":
    os.chdir(ROOT)
    for px, path in [(192,"site/icon-192.png"),(512,"site/icon-512.png"),
                     (512,"site/logo.png"),(180,"site/icon-180.png"),
                     (512,"android/res/mipmap-xxxhdpi/ic_launcher.png")]:
        word_icon(px).save(path)
    word_icon(512, 0.62).save("site/icon-maskable-512.png")
    word_icon(256).save("site/favicon.ico", sizes=[(16,16),(32,32),(48,48)])
    og().save("site/og.png")
    print("v226 full-word 800 serif icons regenerated")
