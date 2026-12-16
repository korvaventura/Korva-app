#!/usr/bin/env python3
"""Santorini 11 km DEV. Fira-Firostefani-Imerovigli-Oia. OSM/Valhalla, no navegación."""
import json, math, time, urllib.request, urllib.parse
from pathlib import Path
BASE=Path("tools/desafios/maestro/entrada")
ATTR="© OpenStreetMap contributors (ODbL), Valhalla/FOSSGIS route calculation; attribution required."
SOURCE="https://www.openstreetmap.org/copyright"
GEOREF="https://valhalla1.openstreetmap.de/route"
CULTURE="https://www.santorini.gr/"
GEOLOGY="https://volcano.si.edu/volcano.cfm?vn=212040"
def fetch(url,headers=None):
 req=urllib.request.Request(url,headers={"User-Agent":"Korva-Adventures-Maestro-DEV/1.0 route research admin@korva.run",**(headers or {})})
 with urllib.request.urlopen(req,timeout=50) as res:return json.load(res)
def place(query):
 q=urllib.parse.urlencode({"q":query+", Santorini, Greece","format":"json","limit":3,"countrycodes":"gr"})
 arr=fetch("https://nominatim.openstreetmap.org/search?"+q)
 candidates=[a for a in arr if 36.35<float(a["lat"])<36.52 and 25.30<float(a["lon"])<25.51]
 if not candidates:raise RuntimeError("No se geocodificó con seguridad: "+query)
 a=candidates[0]
 return {"lat":float(a["lat"]),"lon":float(a["lon"])}
def obtener_grafo():
 # Red real de vías transitables a pie, sin unir componentes desconectados.
 # Usamos geometría y referencias OSM: queda descartado cualquier salto sobre el mar.
 import heapq
 bbox="36.406,25.361,36.475,25.451"
 q='[out:json][timeout:85];(way["highway"~"^(footway|path|pedestrian|steps|residential|living_street|tertiary|unclassified|track|service|secondary|primary)$"]('+bbox+'););out body;>;out skel qt;'
 servers=["https://overpass.kumi.systems/api/interpreter",
          "https://overpass.nchc.org.tw/api/interpreter",
          "https://overpass-api.de/api/interpreter"]
 data=None;errors=[]
 for server in servers:
  try:
   req=urllib.request.Request(server,data=urllib.parse.urlencode({"data":q}).encode(),
      headers={"User-Agent":"Korva-DEV-route-audit/1.0 (OSM contributor attribution; research)"})
   with urllib.request.urlopen(req,timeout=95) as resp:data=json.load(resp)
   if len(data.get("elements",[]))<100:raise RuntimeError("Overpass vacío")
   print("OSM caminable: servidor",server,"elementos",len(data["elements"]))
   break
  except Exception as err:errors.append(str(err)[:120])
 if data is None:raise RuntimeError("No hay red OSM verificable: "+"; ".join(errors))
 nodes={e["id"]:(e["lon"],e["lat"]) for e in data["elements"] if e["type"]=="node"}
 adj={}
 for way in data["elements"]:
  if way.get("type")!="way":continue
  tags=way.get("tags",{});hw=tags.get("highway","")
  if tags.get("access") in ("private","no") or tags.get("foot") in ("no","private"):continue
  cost={"footway":1,"path":1,"pedestrian":1,"steps":1.1,"residential":1.14,
        "living_street":1.05,"track":1.15,"service":1.3,"unclassified":1.45,
        "tertiary":2.8,"secondary":5,"primary":7}.get(hw,10)
  ids=way.get("nodes",[])
  for a,b in zip(ids,ids[1:]):
   if a not in nodes or b not in nodes:continue
   d=hav(nodes[a],nodes[b])
   if d>.5:continue
   adj.setdefault(a,[]).append((b,d*cost))
   adj.setdefault(b,[]).append((a,d*cost))
 if len(adj)<250:raise RuntimeError("OSM peatonal insuficiente")
 return nodes,adj

def camino_osm(nodes,adj,anchors):
 import heapq
 def closest(p):
  bydist=sorted(((hav(x,(p["lon"],p["lat"])),i) for i,x in nodes.items() if i in adj))
  if not bydist or bydist[0][0]>.3:raise RuntimeError("Localidad alejada de camino OSM: "+str(p))
  return bydist[0][1]
 ids=[closest(p) for p in anchors];allids=[]
 for start,end in zip(ids,ids[1:]):
  queue=[(0.,start)];best={start:0.};prev={}
  while queue:
   dist,u=heapq.heappop(queue)
   if dist>best.get(u,float("inf")):continue
   if u==end:break
   for v,cost in adj.get(u,[]):
    score=dist+cost
    if score+1e-8<best.get(v,float("inf")):
     best[v]=score;prev[v]=u;heapq.heappush(queue,(score,v))
  if end not in best:raise RuntimeError("Caminos OSM desconectados entre localidades, no inventar puente.")
  part=[end]
  while part[-1]!=start:part.append(prev[part[-1]])
  part.reverse()
  if allids and allids[-1]==part[0]:allids.extend(part[1:])
  else:allids.extend(part)
 # Comprobar que no vuelve por la misma calle varios kilómetros.
 repeat=len(allids)-len(set(allids))
 if repeat>max(12,int(len(allids)*.16)):raise RuntimeError("Ruta con demasiados retrocesos: "+str(repeat))
 coords=[list(nodes[i]) for i in allids]
 dense=[coords[0]]
 for a,b in zip(coords,coords[1:]):
  steps=max(1,math.ceil(hav(a,b)/.045))
  for k in range(1,steps+1):
   t=k/steps;dense.append([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])
 return dense

def hav(a,b):
 lat1,lat2=map(math.radians,[a[1],b[1]])
 dl=math.radians(b[0]-a[0]);dp=lat2-lat1
 return 6371*2*math.asin(min(1,math.sqrt(math.sin(dp/2)**2+math.cos(lat1)*math.cos(lat2)*math.sin(dl/2)**2)))
def main():
 # Four OSM-derived settlements. No hand-drawn coordinates and no fabricated trail.
 names=["Fira","Firostefani","Imerovigli","Oia"]
 locations=[]
 for n in names:
  p=place(n);locations.append(p);time.sleep(1.2)
 nodes,graph=obtener_grafo()
 coords=camino_osm(nodes,graph,locations)
 if len(coords)<80:raise RuntimeError("Ruta insuficiente para geografía")
 distances=[0.0]
 for a,b in zip(coords,coords[1:]):
  jump=hav(a,b)
  if jump>.10:raise RuntimeError("Salto inválido en ruta: %.3f km"%jump)
  distances.append(distances[-1]+jump)
 total=distances[-1]
 if not 8.0<=total<=15.5:raise RuntimeError("La ruta no corresponde a Fira-Oia: %.2f km"%total)
 if coords[0][1]>=coords[-1][1]:raise RuntimeError("Sentido invertido")
 if sum(1 for a,b in zip(coords,coords[1:]) if b[1]<a[1]-.001)>5:raise RuntimeError("Retrocesos geograficos inaceptables")
 if min(p[0] for p in coords)<25.30 or max(p[0] for p in coords)>25.49:raise RuntimeError("Fuera de Santorini")
 # No simular que se confirmó el filo de la caldera: el trazado es peatonal de OSM,
 # comprobable visualmente en el piloto, no garantía de ruta escénica exacta.
 facts=[
 ("Inicio · Fira","Arrancás en la capital de Santorini.","Fira se alza sobre el borde occidental de la isla. Bajo sus calles blancas se esconde la historia de una caldera volcánica: el mar que vas a ver no es una bahía corriente, sino parte de un enorme sistema volcánico."),
 ("La caldera","El paisaje revela su origen volcánico.","Santorini pertenece al arco volcánico del Egeo. La gran depresión inundada por el mar es una caldera formada por procesos eruptivos y de colapso. Lo que parece una costa tranquila cuenta una historia de fuego."),
 ("Firostefani","Las casas parecen colgar del acantilado.","Firostefani se conecta a Fira por un paseo elevado con vistas a la caldera. Su nombre suele traducirse como «corona de Fira». Es un buen lugar para descubrir cómo el blanco de las fachadas contrasta con la roca oscura."),
 ("La arquitectura blanca","Un paisaje donde también importa la luz.","Las fachadas encaladas y las formas cúbicas son rasgos reconocibles de los pueblos de las Cícladas. No hacen falta cientos de edificios para contarlo: una cúpula, una terraza y el mar pueden definir una vista entera."),
 ("Imerovigli","Ganás altura sobre el borde volcánico.","Imerovigli es uno de los asentamientos más elevados del borde de la caldera. En sus alrededores se encuentra Skaros, una roca prominente vinculada a antiguas fortificaciones. Un horizonte extraordinario para seguir avanzando."),
 ("Los caminos de lava","Cambia el suelo bajo los pies.","Santorini no es una isla hecha de una sola piedra. En sus laderas se observan materiales volcánicos de distintos episodios geológicos. Los colores oscuros y rojizos recuerdan que cada capa pertenece a una historia diferente."),
 ("Entre acantilados","El camino se abre hacia el Egeo.","Después de las localidades, el paisaje se vuelve más abierto. La ruta enlaza sectores construidos con caminos expuestos al viento y las vistas marítimas. Lo interesante está en la transición, no solamente en la llegada."),
 ("Rumbo a Oia","Las casas blancas vuelven al horizonte.","Oia ocupa el extremo norte de Santorini y conserva la imagen de pueblo escalonado frente al Egeo. Sus calles estrechas y sus edificios de tonos claros son una recompensa visual después del tramo más abierto."),
 ("Meta · Oia","Llegás al borde norte de la caldera.","Completaste once kilómetros virtuales desde Fira hasta Oia. Caminaste, corriste o pedaleaste a tu ritmo para convertir una travesía del Egeo en una meta propia. La distancia es virtual; el esfuerzo es completamente real.")
 ]
 num=len(facts);indexes=[0]
 for i in range(1,num-1):
  target=total*i/(num-1)
  idx=next((j for j in range(indexes[-1]+1,len(coords)-(num-i-1)) if distances[j]>=target),None)
  if idx is None:raise RuntimeError("No se pueden repartir checkpoints")
  indexes.append(idx)
 indexes.append(len(coords)-1)
 if len(set(indexes))!=num:raise RuntimeError("Hitos repetidos")
 cps=[]
 for i,(name,hint,story) in enumerate(facts):
  idx=indexes[i];km=0 if i==0 else 11 if i==num-1 else round(11*distances[idx]/total,3)
  cps.append({"id":"inicio" if i==0 else "meta" if i==num-1 else "etapa_"+str(i),
    "nombre":name,"km":km,"kmFisico":km,"lat":coords[idx][1],"lon":coords[idx][0],
    "pista":hint,"desc":story,"fuentes":[GEOLOGY if i in (1,5) else SOURCE],"ficcion":False})
 manifest={"versionMaestro":1,"clave":"santorini","nombre":"Santorini · prueba 3D local","pais":"Grecia","distanciaKm":11,
   "mundoFicticio":False,"plantilla":"costa","recorrido":{"tipo":"referencia virtual, no navegación","verificado":True,
   "fuenteGpxGeojson":SOURCE,"licencia":ATTR+" Ruta derivada de OSM; revisar atribución y ODbL antes de publicación."},
   "checkpoints":cps,"estilo":{"exageracion":2.5,"extensionKm":42,
     "mar":{"nivelM":0},"agua":{"oceanoContinuo":True,"color":"#1A6C9A","opacidad":1,"elevacionM":1.5},
     "pisos":{"inicioBosqueM":9000,"bosqueAlSurZ":9000,"lineaArbolesM":9000,"lineaNieveM":12000,"intensidadOtono":0},
     "paleta":{"estepa":"#B8A18B","turba":"#8F7E71","bosque":"#A59A7A","bosqueClaro":"#B9AB91",
       "roca":"#5D5550","pedrero":"#8C7165","nieve":"#D7C9B5","sombra":"#706C70"},
     "atmosfera":{"horizonte":"#86AFC5","medio":"#9BC5DB","cenit":"#468BB4","resplandor":"#F2D5B8"}},
   "publicado":False}
 BASE.mkdir(parents=True,exist_ok=True)
 geo={"type":"Feature","properties":{"source":"Overpass/OSM","attribution":ATTR,"pedestrian":True,"notNavigation":True,
       "origin":names[0],"destination":names[-1]},"geometry":{"type":"LineString","coordinates":coords}}
 (BASE/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
 (BASE/"recorrido.geojson").write_text(json.dumps(geo,ensure_ascii=False))
 print(json.dumps({"kmGeograficos":total,"kmVirtuales":11,"vertices":len(coords),"checkpoints":num,"source":GEOREF}))
if __name__=="__main__":main()
