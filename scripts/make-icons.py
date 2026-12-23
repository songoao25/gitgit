#!/usr/bin/env python3
"""v224 finalised logo: blue-purple gradient, white serif gitgit
(master: assets/logo-master.jpg, user-approved 2026-12-23).
Large icons = full wordmark cropped from master (same source,
word ~74% width). Small sizes (favicon.ico) = single serif g
cropped from the same master for legibility. Maskable keeps the
word inside the central safe zone. OG 1200x630 from master."""
from PIL import Image, ImageDraw, ImageFont
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MASTER = Image.open(os.path.join(ROOT, "assets/logo-master.jpg")).convert("RGB")
# word bbox in master (1179x1179): x 360-817, y 495-694
WORD_C = (589, 595); WORD_W = 457
G_C = (413, 595); G_H = 199

def crop_square(center, size):
    cx, cy = center; h = size / 2
    box = (round(cx - h), round(cy - h), round(cx + h), round(cy + h))
    return MASTER.crop(box)

def word_icon(px, frac=0.74):
    return crop_square(WORD_C, WORD_W / frac).resize((px, px), Image.LANCZOS)

def g_icon(px, frac=0.72):
    return crop_square(G_C, G_H / frac).resize((px, px), Image.LANCZOS)

def og():
    import numpy as np
    w, h = 1200, 630
    # diagonal gradient from master corner colours
    tl = np.array([2,101,255.]); tr = np.array([57,30,219.])
    bl = np.array([52,21,211.]); br = np.array([145,68,206.])
    xs = np.linspace(0,1,w)[None,:,None]; ys = np.linspace(0,1,h)[:,None,None]
    arr = (tl*(1-xs)*(1-ys) + tr*xs*(1-ys) + bl*(1-xs)*ys + br*xs*ys)
    img = Image.fromarray(arr.astype('uint8'))
    # word alpha from master whiteness (same-source glyph)
    crop = MASTER.crop((345, 480, 835, 710))
    a = np.array(crop).astype(int)
    alpha = np.clip((a.min(axis=2) - 120) * 255 // 110, 0, 255).astype('uint8')
    word = Image.new('RGBA', crop.size, (255,255,255,0))
    word.putalpha(Image.fromarray(alpha))
    word = word.resize((760, round(760*word.height/word.width)), Image.LANCZOS)
    img.paste(word, ((w-word.width)//2, (h-word.height)//2 - 46), word)
    try:
        font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 34)
    except Exception:
        font = ImageFont.load_default()
    d = ImageDraw.Draw(img)
    text = "Swipe through GitHub like a short-video feed"
    tw = d.textlength(text, font=font)
    d.text(((w-tw)/2, h-104), text, font=font, fill=(255,255,255))
    return img

if __name__ == "__main__":
    os.chdir(ROOT)
    word_icon(192).save("site/icon-192.png")
    word_icon(512).save("site/icon-512.png")
    word_icon(512).save("site/logo.png")
    word_icon(180).save("site/icon-180.png")
    word_icon(512, 0.58).save("site/icon-maskable-512.png")
    word_icon(512).save("android/res/mipmap-xxxhdpi/ic_launcher.png")
    g_icon(256).save("site/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    og().save("site/og.png")
    print("v224 logo icons regenerated from master")
