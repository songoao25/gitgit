from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops
import base64,io,json,os
from pathlib import Path
p=Path(__file__).resolve().parent
results=[]
with sync_playwright() as pw:
 for engine in ('chromium','webkit','firefox'):
  b=pw.chromium.launch(channel='chrome',headless=True,args=['--no-sandbox']) if engine=='chromium' else getattr(pw,engine).launch(headless=True)
  for mode in ('light','dark'):
   uri='data:image/svg+xml;base64,'+base64.b64encode((p/f'git-{mode}-web.svg').read_bytes()).decode()
   for n in (48,192,512):
    page=b.new_page(viewport={'width':n,'height':n},device_scale_factor=1)
    page.set_content(f'<style>body{{margin:0;background:transparent}}img{{display:block;width:{n}px;height:{n}px}}</style><img src="{uri}" alt="GitGit">');page.locator('img').evaluate('image=>image.decode()')
    data=page.locator('img').evaluate("(image)=>{const c=document.createElement('canvas');c.width=image.width;c.height=image.height;c.getContext('2d').drawImage(image,0,0,c.width,c.height);return c.toDataURL('image/png').split(',')[1]}"); raw=base64.b64decode(data); im=Image.open(io.BytesIO(raw)).convert('RGBA')
    assert im.size==(n,n) and im.getpixel((0,0))[3]==0 and im.getpixel((n//2,n//2))[3]==255,(engine,mode,n)
    lum=im.convert('L');v=lum.crop((int(n*.2),int(n*.2),int(n*.8),int(n*.8))).getextrema()
    assert v[0]<30 and v[1]>230,(engine,mode,n,v)
    alpha=im.getchannel('A');ref=Image.open(p/f'git-{mode}-web-192.png').getchannel('A').resize((n,n),Image.Resampling.LANCZOS)
    a=alpha.point(lambda z:255 if z>127 else 0); r=ref.point(lambda z:255 if z>127 else 0)
    diff=ImageChops.difference(a,r).histogram()[255];assert diff/(n*n)<.012,(engine,mode,n,diff)
    print(engine,mode,n,diff,flush=True); results.append({'engine':engine,'version':b.version,'mode':mode,'size':n,'contrast_extrema':v,'silhouette_xor':diff})
    page.close()
  b.close()
print('PASS',len(results),'real SVG raster checks across 3 engines')
(p/'web-browser-observation.json').write_text(json.dumps({'checks':results},indent=2)+'\n')
