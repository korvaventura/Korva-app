"""Auditoría de expedición virtual, nunca guía de montaña."""
import json, argparse
from pathlib import Path
import auditarChalten as base
base.BBOX="-32.88,-70.09,-32.60,-69.73"
# Coordenadas lon, lat: UIAA, 7summits y Adventure Alternative.
anchors={
"penitentes":(-69.83898,-32.84041),"vacas":(-69.76088,-32.85070),
"pampa":(-69.80757,-32.75198),"piedra":(-69.83818,-32.63480),
"argentina":(-69.94472,-32.64582),"camp1":(-69.97793,-32.63833),
"guanacos":(-69.99252,-32.63828),"colera":(-70.0185,-32.6375),
"independencia":(-70.01603,-32.64520),"cumbre":(-70.01198,-32.65313),
"nido":(-70.030167,-32.637333),"canada":(-70.043667,-32.645167),
"mulas":(-70.0575,-32.648667),"confluencia":(-69.9715,-32.759333),
"horcones":(-69.942222,-32.811111),"puente":(-69.9115,-32.8245)}
sources=["https://www.theuiaa.org/mountain-medicine/aconcagua/","https://7summits.com/aconcagua/vacas-valley","https://www.adventurealternative.com/argentina/climb-mount-aconcagua/horcones-route-trek/","https://aconcaguaultratrail.com/wp-content/uploads/2026/02/AUT-2026-50k-v3.pdf"]
def run(data,out):
    # Permitir vías alpinas y conectores viales únicamente para representación virtual.
    clean=[]
    for e in data["elements"]:
        e=dict(e); t=dict(e.get("tags",{}))
        if e["type"]=="way":
            t.pop("sac_scale",None)
            if t.get("highway")=="trunk":t["highway"]="primary"
            if t.get("highway")=="primary":t.pop("foot",None)
        e["tags"]=t;clean.append(e)
    nodes,ways,graph,snap,poi,shore,named,shortest=base.construir({"elements":clean})
    points={};errors=[]
    for name,p in anchors.items():
        try:points[name]=snap(p,.5)
        except ValueError as e:errors.append((name,str(e)))
    named_candidates=[]
    for e in clean:
        t=e["tags"]
        if e["type"]=="node" and "plazafrancia" in base.canon(t.get("name","")):
            named_candidates.append({"id":e["id"],"tags":t,"coordinates":[e["lon"],e["lat"]]})
    print("Plaza Francia:",json.dumps(named_candidates,ensure_ascii=False),flush=True)
    # Plaza Francia real (localidad/base), no el mirador anterior.
    viewpoints=[c for c in named_candidates if c["id"]==1504741402]
    if len(viewpoints)==1:
        try:points["francia"]=poi(viewpoints[0]["id"])
        except ValueError as e:errors.append(("francia",str(e)))
    else:errors.append(("francia","Plaza Francia no identificada inequívocamente"))
    print("Anclajes:",points,"Errores:",errors,flush=True)
    order=["penitentes","vacas","pampa","piedra","argentina","camp1","guanacos","colera","independencia","cumbre","independencia","colera","nido","canada","mulas","confluencia","francia","confluencia","horcones","puente","penitentes"]
    legs=[];chain=[];edges=[];visits=[];total=0
    for i,name in enumerate(order):
        if name not in points:continue
        a=points[name][0]
        if i==0:chain=[a]
        elif order[i-1] in points:
            try:
                seq,ids,d=shortest(points[order[i-1]][0],a)
                legs.append({"from":order[i-1],"to":name,"km":round(d,3)})
                chain.extend(seq[1:]);edges.extend(ids);total+=d
            except ValueError as e:errors.append((order[i-1]+"->"+name,str(e)))
        visits.append({"id":name,"index":len(chain)-1,"kmReal":round(total,3),"coordinates":nodes[a],"snapKm":points[name][1]})
    for v in visits:
        v["kmVirtual"]=round(v["kmReal"]/total*125,3) if not errors else None
    if not errors:visits[-1]["kmVirtual"]=125
    report={"kmVirtuales":125,"status":"incompleto" if errors else "candidato_pendiente_revision_visual","errors":errors,"legs":legs,"visits":visits,"kmGeograficos":None if errors else round(total,3),"kmReferenciaMedalla":133,"sources":sources,"no_navigation":True,"attribution":"© OpenStreetMap contributors","license":"ODbL 1.0","plazaFranciaCandidates":named_candidates}
    (out/"reporte.json").write_text(json.dumps(report,indent=2,ensure_ascii=False))
    print(json.dumps(report,indent=2,ensure_ascii=False),flush=True)
    if errors:raise ValueError("Auditoría incompleta; revisar snapshot, sin publicar trazado")
    assert len(edges)==len(chain)-1
    assert chain[0]==chain[-1]
    feature={"type":"Feature","properties":{**report,"edgeWayIds":edges},"geometry":{"type":"LineString","coordinates":[nodes[n] for n in chain]}}
    (out/"recorrido.geojson").write_text(json.dumps(feature,separators=(",",":")))
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("out",type=Path);p.add_argument("--osm",type=Path);a=p.parse_args()
    a.out.mkdir(parents=True,exist_ok=True)
    data=json.loads(a.osm.read_text()) if a.osm else base.descargar()
    (a.out/"osm-snapshot.json").write_text(json.dumps(data,separators=(",",":")))
    run(data,a.out)

