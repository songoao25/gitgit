"""Build transparent web/marketing derivatives, preserving square master pixels.
The path was generated using public SwiftUI continuous RoundedRectangle with
a radius calibrated against the actual installed icon (see web-mask-fit.json).
No Apple design template, private API or copied marketing artwork is used.
"""
from pathlib import Path
from PIL import Image, ImageDraw
import json
P=Path(__file__).resolve().parent
def points(s):
 t=iter(s.split());cur=None;pts=[]
 for cmd in t:
  if cmd in ('M','L'):
   cur=(float(next(t)),float(next(t)));pts.append(cur)
  elif cmd=='C':
   a=cur;b=(float(next(t)),float(next(t)));c=(float(next(t)),float(next(t)));d=(float(next(t)),float(next(t)))
   for i in range(1,101):
    u=i/100;v=1-u;pts.append(tuple(v**3*a[j]+3*v*v*u*b[j]+3*v*u*u*c[j]+u**3*d[j] for j in range(2)))
   cur=d
  elif cmd!='Z':raise ValueError(cmd)
 return pts
def mask(n,aa=4):
 i=Image.new('L',(n*aa,n*aa))
 xy=[(x/1024*n*aa,y/1024*n*aa) for x,y in points((P/'web-mask-path.txt').read_text())]
 ImageDraw.Draw(i).polygon(xy,fill=255)
 return i.resize((n,n),Image.Resampling.LANCZOS)
def svg(mode):
 source=(P/f'git-{mode}-appearance.svg').read_text()
 assert source.count('</defs>')==1 and source.count('</svg>')==1
 path=(P/'web-mask-path.txt').read_text().strip()
 return source.replace('</defs>',f'<clipPath id="web-mask"><path d="{path}"/></clipPath></defs><g clip-path="url(#web-mask)">').replace('</svg>','</g></svg>')
def export(mode,n,source=None,dest=None):
 source=source or P/f'git-{mode}-{n}.png';dest=dest or P/f'git-{mode}-web-{n}.png'
 base=Image.open(source).convert('RGBA')
 a=mask(n)
 assert base.size==(n,n) and base.getextrema()[3]==(255,255)
 base.putalpha(a);base.save(dest)
 return base
if __name__=='__main__':
 for mode in ('light','dark'):
  (P/f'git-{mode}-web.svg').write_text(svg(mode))
  for n in (180,192,512,1024): export(mode,n)
