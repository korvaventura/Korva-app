import urllib.request, xml.etree.ElementTree as ET, json, math
from pathlib import Path
url='https://www.nasjonaleturistveger.no/siteassets/turistvegene/05-lofoten/9-for-nedlasting/nasjonal_turistveg_lofoten.gpx'
out=Path('salida-noruega');out.mkdir(exist_ok=True)
raw=urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Korva geography audit'}),timeout=60).read()
(out/'original.gpx').write_bytes(raw)
root=ET.fromstring(raw)
def km(a,b):
 x,y,u,v=map(math.radians,(*a,*b)); return 12742.0176*math.asin(min(1,math.sqrt(math.sin((v-y)/2)**2+math.cos(y)*math.cos(v)*math.sin((u-x)/2)**2)))
segments=[]
for seg in root.findall('.//{*}trkseg'):
 pts=[[float(p.attrib['lon']),float(p.attrib['lat'])] for p in seg.findall('{*}trkpt')]
 if pts:segments.append(pts)
if not segments:
 for rte in root.findall('.//{*}rte'):
  pts=[[float(p.attrib['lon']),float(p.attrib['lat'])] for p in rte.findall('{*}rtept')]
  if pts:segments.append(pts)
assert segments,'GPX sin puntos'
lengths=[sum(km(a,b) for a,b in zip(s,s[1:])) for s in segments]
gaps=[km(a[-1],b[0]) for a,b in zip(segments,segments[1:])]
r=dict(source=url,segments=[dict(vertices=len(s),km=round(l,3),inicio=s[0],fin=s[-1],maxEdgeKm=round(max((km(a,b) for a,b in zip(s,s[1:])),default=0),3)) for s,l in zip(segments,lengths)],kmGeograficos=round(sum(lengths),3),gapsKm=gaps,officialKm=230)
(out/'reporte.json').write_text(json.dumps(r,indent=2))
print(json.dumps(r,indent=2))
(out/'segmentos.json').write_text(json.dumps(segments,separators=(',',':')))
