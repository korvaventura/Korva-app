#!/usr/bin/env python3
"""Candidato cartográfico El Chaltén: solo aristas OSM conectadas, sin navegación.
No genera ni modifica mapas publicados. Distancias calculadas sobre nodos reales.
"""
import argparse, json, math, heapq, urllib.request, urllib.parse, unicodedata
import xml.etree.ElementTree as ET
import time
from pathlib import Path
from collections import defaultdict

BBOX="-49.40,-73.08,-49.065,-72.82"
SOURCES=["https://elchalten.tur.ar/wp-content/uploads/2026/10/MAPA-TURISMO-DIGITAL.pdf","https://www.santacruz.gob.ar/ambiente/EIA_RUTA41_06-2022/EsIA-RUTA41-AGVP.pdf"]
def km(a,b):
    x,y=map(math.radians,a); u,v=map(math.radians,b)
    h=math.sin((v-y)/2)**2+math.cos(y)*math.cos(v)*math.sin((u-x)/2)**2
    return 12742.0176*math.asin(min(1,math.sqrt(h)))
def descargar():
    q='[out:json][timeout:120];(way["highway"]('+BBOX+');way["natural"="water"]('+BBOX+');node["name"]('+BBOX+'););out body;>;out skel qt;'
    errores=[]
    for host in ["https://overpass-api.de/api/interpreter"]:
        try:
            req=urllib.request.Request(host, data=urllib.parse.urlencode({"data":q}).encode(),headers={"User-Agent":"Korva 2027 geography audit"})
            with urllib.request.urlopen(req,timeout=45) as r: data=json.load(r)
            if data.get("remark") or not data.get("elements"): raise ValueError(str(data.get("remark")))
            return data
        except Exception as e: errores.append(str(e))
    # API OSM directa: cuatro sectores pequeños, preservando nodos y ways completos.
    # No depende de Overpass; el máximo admitido por map API es 0.25 grados cuadrados.
    south,west,north,east=map(float,BBOX.split(","))
    merged={}
    for j in range(4):
        s=south+(north-south)*j/4
        n=south+(north-south)*(j+1)/4
        for i in range(2):
            w=west+(east-west)*i/2
            e=west+(east-west)*(i+1)/2
            url="https://api.openstreetmap.org/api/0.6/map?bbox="+",".join(map(str,(w,s,e,n)))
            req=urllib.request.Request(url,headers={"User-Agent":"Korva 2027 geography audit"})
            with urllib.request.urlopen(req,timeout=60) as response: root=ET.fromstring(response.read())
            for el in root:
                if el.tag not in ("node","way"):continue
                obj={"type":el.tag,"id":int(el.attrib["id"]),"tags":{t.attrib["k"]:t.attrib["v"] for t in el.findall("tag")}}
                if el.tag=="node":obj.update(lat=float(el.attrib["lat"]),lon=float(el.attrib["lon"]))
                else:obj["nodes"]=[int(nd.attrib["ref"]) for nd in el.findall("nd")]
                merged[(obj["type"],obj["id"])]=obj
            time.sleep(1)
    return {"elements":list(merged.values()),"source":"OSM map API"}

def canon(s):return ''.join(c for c in unicodedata.normalize('NFD',s.lower()) if c.isalnum())
def construir(data):
    nodes={e["id"]:(e["lon"],e["lat"]) for e in data["elements"] if e["type"]=="node"}
    meta={e["id"]:e.get("tags",{}) for e in data["elements"] if e["type"]=="node" and e.get("tags")}
    ways={e["id"]:e for e in data["elements"] if e["type"]=="way"}
    graph=defaultdict(list)
    allowed={"path","footway","track","pedestrian","residential","unclassified","tertiary","secondary","primary","service","living_street","steps"}
    for wid,w in ways.items():
        t=w.get("tags",{})
        if t.get("highway") not in allowed or t.get("foot")=="no" or t.get("construction") or t.get("area")=="yes": continue
        if t.get("access") in ("no","private") and t.get("foot") not in ("yes","designated","permissive"): continue
        if t.get("sac_scale") in ("demanding_mountain_hiking","alpine_hiking","demanding_alpine_hiking","difficult_alpine_hiking"):continue
        for a,b in zip(w["nodes"],w["nodes"][1:]):
            if a not in nodes or b not in nodes: raise ValueError("Falta nodo de camino")
            d=km(nodes[a],nodes[b])
            if d>2.5:raise ValueError("Arista OSM demasiado larga "+str(wid))
            graph[a].append((b,d,wid));graph[b].append((a,d,wid))
    def snap(p,maxkm=.5):
        a=min(graph,key=lambda n:km(p,nodes[n]))
        d=km(p,nodes[a])
        if d>maxkm:raise ValueError("Hito sin camino cartografiado cercano: "+str((p,d)))
        return a,round(d,4)
    def poi(i):return snap(nodes[i])
    def shore(i):
        # Un punto de la ribera, no el centro del lago ni una recta por agua.
        if i not in ways:raise ValueError("Falta ribera OSM "+str(i))
        candidates=[]
        for n in ways[i]["nodes"]:
            if n not in nodes:continue
            try:candidates.append(snap(nodes[n],.35))
            except ValueError:pass
        if not candidates:raise ValueError("Ribera sin senderos "+str(i))
        a,d=min(candidates,key=lambda x:x[1])
        if d>.35:raise ValueError("Ribera sin sendero cercano "+str(i))
        return a,d
    def named_view(word,latmin,latmax,lonmin,lonmax):
        candidates=[i for i,t in meta.items() if word in canon(t.get("name","")) and t.get("tourism")=="viewpoint" and latmin<=nodes[i][1]<=latmax and lonmin<=nodes[i][0]<=lonmax]
        if len(candidates)!=1:raise ValueError("Mirador no inequívoco "+str((word,candidates)))
        return poi(candidates[0])
    def shortest(a,b):
        q=[(0,a)];dist={a:0};prev={}
        while q:
            d,n=heapq.heappop(q)
            if d!=dist[n]:continue
            if n==b:break
            for m,w,wid in graph[n]:
                nd=d+w
                if nd<dist.get(m,math.inf):dist[m]=nd;prev[m]=(n,wid);heapq.heappush(q,(nd,m))
        if b not in dist:raise ValueError("Sin enlace OSM "+str((a,b)))
        seq=[b];ids=[]
        while seq[-1]!=a:
            p,w=prev[seq[-1]];seq.append(p);ids.append(w)
        return seq[::-1],ids[::-1],dist[b]
    return nodes,ways,graph,snap,poi,shore,named_view,shortest

def generar(data,out):
    nodes,ways,graph,snap,poi,shore,named_view,shortest=construir(data)
    # Coordenadas/IDs cartográficos: municipio, OSM/Mapcarta y EIA RP41.
    points={
      "inicio":snap((-72.88791,-49.33241),.5),
      "aguilas":poi(568391373),
      "condores":named_view("condor",-49.35,-49.335,-72.90,-72.87),
      "pliegue":poi(1698400060),
      "capri":poi(598214635),
      "tres":snap((-73.0080556,-49.275),.5),
      "madre":shore(313591918),
      "hija":shore(51755787),
      "torre":poi(4753539121),
      "maestri":poi(568240369),
      "chorrillo":poi(1237892708),
      "fraile":poi(6196963939),
      "huemul":shore(472795473),
      "meta":snap((-72.88789707391498,-49.08042216908235),.35)
    }
    # Asegurar ida y vuelta de Piedra del Fraile por el corredor vial:
    # localizar su acceso RP41 por el camino mínimo desde el refugio.
    road=set()
    for w in ways.values():
        t=w.get("tags",{});ref=canon(t.get("ref",""))
        if "41" in ref and t.get("highway") in ("secondary","tertiary","primary","unclassified"):
            road.update(n for n in w["nodes"] if n in graph)
    if not road:raise ValueError("No se encontró RP41")
    # Los nodos próximos al refugio en carretera se comparan por distancia de red.
    near=sorted(road,key=lambda n:km(nodes[n],nodes[points["fraile"][0]]))[:40]
    possible=[]
    for n in near:
        try: possible.append((shortest(points["fraile"][0],n)[2],n))
        except ValueError:pass
    if not possible:raise ValueError("Sin enlace Piedra del Fraile/RP41")
    d,bridge=min(possible)
    if not 4<=d<=9:raise ValueError("Acceso Piedra del Fraile inesperado "+str(d))
    points["electrico"]=(bridge,0)
    # El pueblo es retorno de los desvíos; el camino al norte no cruza montaña.
    # Hitos repetidos quedan diferenciados por índice de visita, no coordenada.
    base=["inicio","condores","aguilas","inicio","pliegue","inicio","capri","tres","madre","hija","torre","inicio","electrico","fraile","electrico","meta","huemul","meta"]
    variants=[]
    for maestri in (False,True):
        for chorrillo in (False,True):
            order=base.copy()
            if maestri:order.insert(order.index("torre")+1,"maestri")
            if chorrillo:order.insert(order.index("electrico"),"chorrillo")
            chain=[];edgeids=[];visits=[];dist=0
            for i,name in enumerate(order):
                a=points[name][0]
                if i==0:chain=[a]
                else:
                    seq,ids,d=shortest(chain[-1],a)
                    chain.extend(seq[1:]);edgeids.extend(ids);dist+=d
                visits.append({"id":name,"index":len(chain)-1,"kmReal":round(dist,3),"osmNode":a,"snapKm":points[name][1],"coordinates":nodes[a]})
            variants.append((abs(dist-127),dist,order,chain,edgeids,visits))
    variants.sort(key=lambda v:v[0])
    _,dist,order,chain,edges,visits=variants[0]
    if not 95<=dist<=150:raise ValueError("Longitud incompatible con el itinerario: "+str(dist))
    for v in visits:v["kmVirtual"]=round(v["kmReal"]/dist*127,3)
    visits[-1]["kmVirtual"]=127
    report={"status":"candidato_pendiente_revision_visual","kmGeograficos":round(dist,3),"kmVirtuales":127,"alternativas":[{"km":round(v[1],3),"orden":v[2]} for v in variants],"visitas":visits,"sources":SOURCES,"licencia":"ODbL 1.0","attribution":"© OpenStreetMap contributors","no_navigation":True}
    feature={"type":"Feature","properties":{"source":"https://www.openstreetmap.org/","license":"ODbL 1.0","attribution":"© OpenStreetMap contributors","edgeWayIds":edges,"visits":visits,"no_navigation":True},"geometry":{"type":"LineString","coordinates":[nodes[n] for n in chain]}}
    out.mkdir(parents=True,exist_ok=True)
    (out/"recorrido.geojson").write_text(json.dumps(feature,ensure_ascii=False,separators=(",",":")))
    (out/"reporte.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
    print(json.dumps(report,ensure_ascii=False,indent=2))
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("out",type=Path);p.add_argument("--osm",type=Path);args=p.parse_args()
    data=json.loads(args.osm.read_text()) if args.osm else descargar()
    args.out.mkdir(parents=True,exist_ok=True)
    (args.out/"osm-snapshot.json").write_text(json.dumps(data,separators=(",",":")))
    generar(data,args.out)
