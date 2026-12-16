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
def decode6(encoded):
 # Valhalla polyline6 (lat/lon, delta coded)
 points=[];index=0;lat=lon=0
 while index<len(encoded):
  for axis in range(2):
   value=shift=0
   while True:
    b=ord(encoded[index])-63;index+=1;value|=(b&31)<<shift;shift+=5
    if b<32:break
   delta=~(value>>1) if value&1 else (value>>1)
   if axis==0:lat+=delta
   else:lon+=delta
  points.append([lon/1e6,lat/1e6])
 return points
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
 request={"locations":locations,"costing":"pedestrian","units":"kilometers","directions_options":{"units":"kilometers"}}
 url=GEOREF+"?"+urllib.parse.urlencode({"json":json.dumps(request,separators=(",",":"))})
 data=fetch(url)
 legs=data["trip"]["legs"];coords=[]
 for leg in legs:
  pts=decode6(leg["shape"])
  if coords and hav(coords[-1],pts[0])>.08:raise RuntimeError("Valhalla devolvió piernas desconectadas")
  coords+=pts if not coords else pts[1:]
 if len(coords)<80:raise RuntimeError("Ruta insuficiente para geografía")
 distances=[0.0]
 for a,b in zip(coords,coords[1:]):
  jump=hav(a,b)
  if jump>2.5:raise RuntimeError("Salto inválido en ruta: %.3f km"%jump)
  distances.append(distances[-1]+jump)
 total=distances[-1]
 if not 8.0<=total<=14.5:raise RuntimeError("La ruta no corresponde a Fira-Oia: %.2f km"%total)
 if coords[0][1]>=coords[-1][1]:raise RuntimeError("Sentido invertido")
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
 geo={"type":"Feature","properties":{"source":GEOREF,"attribution":ATTR,"pedestrian":True,"notNavigation":True,
       "origin":names[0],"destination":names[-1]},"geometry":{"type":"LineString","coordinates":coords}}
 (BASE/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n")
 (BASE/"recorrido.geojson").write_text(json.dumps(geo,ensure_ascii=False))
 print(json.dumps({"kmGeograficos":total,"kmVirtuales":11,"vertices":len(coords),"checkpoints":num,"source":GEOREF}))
if __name__=="__main__":main()
