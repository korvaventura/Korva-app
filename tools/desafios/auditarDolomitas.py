#!/usr/bin/env python3
"""Audita AV1 desde relación OSM, no navegación."""
import json, math, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path
from collections import defaultdict
from extraerRelacionOSM import cadena_geografica
from auditarChalten import km
out=Path("salida-dolomitas");out.mkdir(exist_ok=True)
url="https://api.openstreetmap.org/api/0.6/relation/177743/full"
with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"Korva geography audit"}),timeout=60) as r:raw=r.read()
(out/"relacion.osm").write_bytes(raw)
root=ET.fromstring(raw)
rel=next(e for e in root.findall("relation") if e.attrib["id"]=="177743")
nodes={e.attrib["id"]:(float(e.attrib["lon"]),float(e.attrib["lat"])) for e in root.findall("node")}
ways={e.attrib["id"]:[n.attrib["ref"] for n in e.findall("nd")] for e in root.findall("way")}
members=[e.attrib["ref"] for e in rel.findall("member") if e.attrib["type"]=="way" and e.attrib.get("role","") in ("","forward","backward")]
try: feature=cadena_geografica(raw,177743)
except ValueError as err:
    # Orden explícito de la relación, nunca unir por proximidad.
    chain=[]
    for i,ref in enumerate(members):
        seq=ways[ref]
        if not chain:
            nxt=ways[members[1]]
            if seq[0] in (nxt[0],nxt[-1]):seq=seq[::-1]
            chain=seq.copy()
        else:
            if seq[-1]==chain[-1]:seq=seq[::-1]
            if seq[0]!=chain[-1]:
                raise ValueError(f"{err}; discontinuidad entre miembros {members[i-1]} y {ref}")
            chain.extend(seq[1:])
    feature={"type":"Feature","properties":{"source":"https://www.openstreetmap.org/relation/177743","license":"ODbL 1.0","attribution":"© OpenStreetMap contributors","no_navigation":True},"geometry":{"type":"LineString","coordinates":[nodes[n] for n in chain]}}
coords=feature["geometry"]["coordinates"]
if coords[0][1]<coords[-1][1]:coords.reverse()
assert coords[0][1]>46.65 and coords[-1][1]<46.2
dist=sum(km(a,b) for a,b in zip(coords,coords[1:]))
assert 100<dist<145,dist
assert max(km(a,b) for a,b in zip(coords,coords[1:]))<2.5
report={"kmGeograficos":round(dist,3),"kmVirtualPropuesto":round(dist),"vertices":len(coords),"inicio":coords[0],"meta":coords[-1],"source":url,"licencia":"ODbL 1.0"}
(out/"recorrido.geojson").write_text(json.dumps(feature,separators=(",",":")))
(out/"reporte.json").write_text(json.dumps(report,indent=2))
print(json.dumps(report))
