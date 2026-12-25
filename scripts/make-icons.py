#!/usr/bin/env python3
"""v230 logo final (维护者定版): software icon = blue-purple
gradient + white serif "git" at EVERY size (squircle continuous
curvature); brand TEXT everywhere else stays serif "gitgit".
Type = web brand exactly: ui-serif,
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

def squircle_mask(S):
    import numpy as np
    y,x=np.mgrid[0:S,0:S]; dx=np.abs(x-S/2)/(S/2); dy=np.abs(y-S/2)/(S/2)
    a=np.clip((1-(dx**5+dy**5))*S/4+0.5,0,1)
    return Image.fromarray((a*255).astype('uint8'))

def word_icon(px, frac=0.66, squircle=True):
    S = 1024
    img = gradient(S, S)
    d = ImageDraw.Draw(img)
    size = 100
    while d.textlength("git", font=ImageFont.truetype(FONT, size)) < S * frac:
        size += 4
    f = ImageFont.truetype(FONT, size)
    bb = d.textbbox((0,0), "git", font=f)  # includes g descender
    d.text(((S-(bb[2]-bb[0]))/2-bb[0], (S-(bb[3]-bb[1]))/2-bb[1]-S*0.01), "git", font=f, fill=(255,255,255))
    if squircle:
        out = Image.new("RGBA",(S,S),(0,0,0,0)); out.paste(img,(0,0),squircle_mask(S)); img=out
    return img.resize((px, px), Image.LANCZOS)

def adaptive_word(px=432, fill=(255,255,255)):
    """v273 adaptive-icon foreground/monochrome (Android spec):
    108dp canvas, key content inside the central 72dp safe circle,
    outer 18dp ring is mask-crop territory. Foreground is ONLY the
    git wordmark on transparency; the gradient lives in the
    background drawable. Word width 0.44 of canvas = 47.5dp, the
    same proportion as the legacy tile (0.66 of the 72dp visible
    window), so the masked icon looks like the定版 icon, not a
    squeezed one. The 1.0.43 bug was the whole finished tile
    (gradient+squircle+word) stuffed into the foreground."""
    S = 1024
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    size = 100
    while d.textlength("git", font=ImageFont.truetype(FONT, size)) < S * 0.44:
        size += 4
    f = ImageFont.truetype(FONT, size)
    bb = d.textbbox((0, 0), "git", font=f)  # includes g descender
    d.text(((S-(bb[2]-bb[0]))/2-bb[0], (S-(bb[3]-bb[1]))/2-bb[1]-S*0.01),
           "git", font=f, fill=fill + (255,))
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
                     (512,"site/logo.png"),
                     (512,"android/res/mipmap-xxxhdpi/ic_launcher.png")]:
        word_icon(px).save(path)
    word_icon(512, 0.52, squircle=False).save("site/icon-maskable-512.png")
    word_icon(180, squircle=False).save("site/icon-180.png")
    # v266: iOS default-probe paths (letter-G fallback root fix)
    word_icon(180, squircle=False).save("site/apple-touch-icon.png")
    word_icon(180, squircle=False).save("site/apple-touch-icon-precomposed.png")
    word_icon(256).save("site/favicon.ico", sizes=[(16,16),(32,32),(48,48)])
    # v273 adaptive icon layers (108dp @ xxxhdpi = 432px)
    adaptive_word().save("android/res/mipmap-xxxhdpi/ic_launcher_foreground.png")
    adaptive_word(fill=(0,0,0)).save("android/res/mipmap-xxxhdpi/ic_launcher_monochrome.png")
    # splash keeps the定版 tile; its own PNG so the adaptive
    # foreground can stay wordmark-only (v272 bitmap-type lesson)
    word_icon(512).save("android/res/drawable-nodpi/splash_icon.png")
    og().save("site/og.png")
    print("v230 git-icon 800 serif icons regenerated")
