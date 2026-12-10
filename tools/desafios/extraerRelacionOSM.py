#!/usr/bin/env python3
"""Reconstruye una LineString de una relación OSM route=hiking con licencia ODbL.

Solo ofrece trazas cuando TODOS los miembros way forman una única cadena continua,
sin ramales, bucles ambiguos, segmentos faltantes ni saltos. No inventa uniones.
No es un planificador ni sirve para navegar por montaña. Fuente OSM y créditos en salida.
"""
import argparse
import json
import urllib.request
import xml.etree.ElementTree as ET
from collections import defaultdict


def cadena_geografica(xml_bytes, relation_id):
    root = ET.fromstring(xml_bytes)
    nodes = {}
    ways = {}
    for element in root:
        if element.tag == "node":
            nodes[element.attrib["id"]] = (
                float(element.attrib["lon"]), float(element.attrib["lat"])
            )
        elif element.tag == "way":
            ways[element.attrib["id"]] = [
                nd.attrib["ref"] for nd in element.findall("nd")
            ]
    relation = next(
        (e for e in root.findall("relation") if e.attrib.get("id") == str(relation_id)),
        None,
    )
    if relation is None:
        raise ValueError("Relación no encontrada en fuente")
    tags = {e.attrib["k"]: e.attrib["v"] for e in relation.findall("tag")}
    if tags.get("type") != "route" or tags.get("route") not in ("hiking", "foot"):
        raise ValueError("La relación no es una ruta de senderismo")
    members = [
        e.attrib["ref"] for e in relation.findall("member")
        if e.attrib.get("type") == "way" and e.attrib.get("role", "") in ("", "forward", "backward")
    ]
    if not members:
        raise ValueError("Relación sin ways")
    if len(set(members)) != len(members):
        raise ValueError("Relación contiene un mismo way varias veces: requiere revisión")
    endpoint_to_ways = defaultdict(list)
    for ref in members:
        sequence = ways.get(ref)
        if sequence is None or len(sequence) < 2:
            raise ValueError(f"Falta way OSM {ref}")
        if any(n not in nodes for n in sequence):
            raise ValueError(f"Faltan nodos de way {ref}")
        endpoint_to_ways[sequence[0]].append(ref)
        endpoint_to_ways[sequence[-1]].append(ref)
    if any(len(incident) > 2 for incident in endpoint_to_ways.values()):
        raise ValueError("La ruta tiene ramales: no se puede ordenar automáticamente")
    ends = [endpoint for endpoint, incident in endpoint_to_ways.items() if len(incident) == 1]
    if len(ends) != 2:
        raise ValueError("La ruta no es una cadena abierta simple (circuito o fragmentos)")
    current = sorted(ends)[0]
    remaining = set(members)
    chain = []
    while remaining:
        candidates = [ref for ref in endpoint_to_ways[current] if ref in remaining]
        if len(candidates) != 1:
            raise ValueError("La ruta está desconectada: falta enlace entre ways")
        ref = candidates[0]
        sequence = ways[ref]
        if sequence[-1] == current:
            sequence = list(reversed(sequence))
        elif sequence[0] != current:
            raise ValueError("El way no conecta con el extremo anterior")
        chain.extend(sequence if not chain else sequence[1:])
        remaining.remove(ref)
        current = sequence[-1]
    if current not in ends or current == ends[0] == ends[1]:
        raise ValueError("El recorrido no finaliza en el extremo opuesto")
    coordinates = [list(nodes[n]) for n in chain]
    return {
        "type": "Feature",
        "properties": {
            "source": f"https://www.openstreetmap.org/relation/{relation_id}",
            "attribution": "© OpenStreetMap contributors",
            "license": "ODbL 1.0",
            "route_name": tags.get("name", ""),
            "route_ref": tags.get("ref", ""),
            "no_navigation": True,
            "ways": len(members),
            "vertices": len(coordinates),
        },
        "geometry": {"type": "LineString", "coordinates": coordinates},
    }


def main():
    p = argparse.ArgumentParser()
    p.add_argument("relation", type=int)
    p.add_argument("output")
    args = p.parse_args()
    url = f"https://api.openstreetmap.org/api/0.6/relation/{args.relation}/full"
    request = urllib.request.Request(
        url, headers={"User-Agent": "KorvaAventuras-2027-map-research/0.1 (OSM ODbL)"}
    )
    with urllib.request.urlopen(request, timeout=35) as response:
        content = response.read()
    feature = cadena_geografica(content, args.relation)
    with open(args.output, "w", encoding="utf-8") as f:
        json.dump(feature, f, ensure_ascii=False, separators=(",", ":"))
    print(json.dumps(feature["properties"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
