"""Verify the approved source/exports without deployment or product changes."""
from pathlib import Path
from xml.etree import ElementTree as ET
import json, hashlib, struct
D=Path(__file__).resolve().parent
m=json.loads((D/'manifest.json').read_text())
assert m['pair_spacing_em']=={'g-i':-.02,'i-t':-.04,'t-g':-.015}
assert m['font_family']=='EB Garamond' and m['font_weight']==600
glyphs=[]
for n in ('git-light.svg','git-dark.svg','git-layer.svg','git-adaptive.svg'):
 root=ET.parse(D/n).getroot();group=root.find('{http://www.w3.org/2000/svg}g')
 assert root.get('viewBox')=='0 0 1024 1024'
 assert group.get('transform')=='translate(140.182069 635.939310) scale(0.7062069 -0.7062069)'
 paths=list(group);assert len(paths)==3
 assert [p.get('transform') for p in paths]==['translate(0.00000 0)','translate(458.00000 0)','translate(697.00000 0)']
 glyphs.append([p.get('d') for p in paths])
assert all(v==glyphs[0] for v in glyphs)
for n,v in m['assets'].items():
 p=D/n;data=p.read_bytes();assert hashlib.sha256(data).hexdigest()==v['sha256'],n
 if p.suffix=='.png':
  size=int(p.stem.split('-')[-1]);assert struct.unpack('>II',data[16:24])==(size,size),n
print('PASS: four exact equal glyph outline sources, pair positions, eight native-size PNGs, all manifest hashes.')
