"""Auditoría virtual de caminos documentados del Salar de Uyuni."""
import json, math, heapq
from pathlib import Path
from collections import defaultdict
import auditarChalten as b
b.BBOX="-20.52,-67.85,-19.86,-66.77"
out=Path("salida-uyuni");out.mkdir(exist_ok=True)
data=b.descargar()
(out/"osm-snapshot.json").write_text(json.dumps(data,separators=(",",":")))
nodes={e["id"]:(e["lon"],e["lat"]) for e in data["elements"] if e["type"]=="node"}
graph=defaultdict(list)
for e in data["elements"]:
    if e["type"]!="way":continue
    t=e.get("tags",{})
    if t.get("highway") not in {"primary","secondary","tertiary","track","unclassified","residential","service","path","footway","trunk"} or t.get("area")=="yes" or t.get("construction"):continue
    if t.get("access") in ("private","no"):continue
    for a,c in zip(e["nodes"],e["nodes"][1:]):
        if a not in nodes or c not in nodes:continue
        d=b.km(nodes[a],nodes[c])
        graph[a].append((c,d,e["id"]));graph[c].append((a,d,e["id"]))
def snap(p,maxkm=1):
    n=min(graph,key=lambda n:b.km(p,nodes[n]));d=b.km(p,nodes[n])
    if d>maxkm:raise ValueError(f"Ancla sin camino cercano {p}: {d}")
    return n
def named(name,latrange,lonrange):
    candidates=[]
    for e in data["elements"]:
        if e["type"]!="node":continue
        t=e.get("tags",{});p=nodes[e["id"]]
        if b.canon(t.get("name",""))==b.canon(name) and latrange[0]<p[1]<latrange[1] and lonrange[0]<p[0]<lonrange[1]:
            candidates.append((e["id"],p,t))
    print(name,candidates,flush=True)
    if not candidates:raise ValueError("Falta localidad "+name)
    return snap(candidates[0][1])
def shortest(a,z):
    q=[(0,a)];d={a:0};prev={}
    while q:
        w,n=heapq.heappop(q)
        if w!=d[n]:continue
        if n==z:break
        for m,k,way in graph[n]:
            if w+k<d.get(m,float("inf")):d[m]=w+k;prev[m]=(n,way);heapq.heappush(q,(w+k,m))
    if z not in d:raise ValueError("Sin camino OSM conectado")
    seq=[z];ids=[]
    while seq[-1]!=a:
        n,way=prev[seq[-1]];seq.append(n);ids.append(way)
    return seq[::-1],ids[::-1],d[z]
points=[("inicio","Uyuni",snap((-66.825,-20.461))),("colchani","Colchani",snap((-66.93665,-20.29965))),("incahuasi","Isla Incahuasi",snap((-67.625556,-20.242605),1.5)),("coqueza","Coqueza",named("Coqueza",(-20.05,-19.85),(-67.75,-67.5))),("meta","Tahua",named("Tahua",(-20.05,-19.85),(-67.85,-67.6)))]
coords=[nodes[points[0][2]]];edges=[];visits=[];total=0
for i,(key,name,n) in enumerate(points):
    if i:
        seq,ids,d=shortest(points[i-1][2],n)
        for a,c,w in zip(seq,seq[1:],ids):
            p,q=nodes[a],nodes[c];steps=max(1,math.ceil(b.km(p,q)/.5))
            for j in range(1,steps+1):
                coords.append(tuple(p[k]+(q[k]-p[k])*j/steps for k in range(2)));edges.append(w)
        total+=d
    visits.append(dict(id=key,nombre=name,index=len(coords)-1,kmReal=round(total,3),coordinates=coords[-1]))
assert 90<total<200,total
distance=round(total)
for v in visits:v["kmVirtual"]=round(v["kmReal"]/total*distance,3)
visits[-1]["kmVirtual"]=distance
report=dict(kmGeograficos=round(total,3),kmVirtuales=distance,visits=visits,vertices=len(coords),no_navigation=True,license="ODbL 1.0",attribution="© OpenStreetMap contributors")
(out/"reporte.json").write_text(json.dumps(report,indent=2,ensure_ascii=False))
(out/"recorrido.geojson").write_text(json.dumps(dict(type="Feature",properties={**report,"edgeWayIds":edges},geometry=dict(type="LineString",coordinates=coords)),separators=(",",":")))
print(json.dumps(report,ensure_ascii=False))
