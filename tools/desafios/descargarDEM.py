#!/usr/bin/env python3
"""Descarga un recorte de elevación auténtica Mapzen/AWS Terrarium para previsualizar 3D.
NO se utiliza para navegación. Capa de elevaciones con atribución Mapzen/Tilezen
y las fuentes de datos originales de Mapzen (consultar joerd attribution).
Guarda cuadrícula geográfica lon/lat/elevación y hashes SHA256 de las teselas.
"""
import argparse
import hashlib
import json
import math
import os
import time
import urllib.request
from io import BytesIO
from PIL import Image

ORIGEN = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium"
R = 6378137.0


def tile_xy(lon, lat, zoom):
    lat = max(-85.05112878, min(85.05112878, lat))
    size = 2**zoom
    x = (lon + 180) / 360 * size
    y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * size
    return x, y


def tile_pixel(lon, lat, zoom):
    x, y = tile_xy(lon, lat, zoom)
    tx, ty = int(math.floor(x)), int(math.floor(y))
    return tx, ty, (x - tx) * 256, (y - ty) * 256


def recuperar(tx, ty, zoom, cache):
    key = (zoom, tx, ty)
    if key not in cache:
        url = f"{ORIGEN}/{zoom}/{tx}/{ty}.png"
        req = urllib.request.Request(url, headers={"User-Agent": "KorvaAventuras-2027-DEM-research/0.1"})
        for intento in range(4):
            try:
                with urllib.request.urlopen(req, timeout=35) as response:
                    content = response.read()
                break
            except (OSError, urllib.error.URLError):
                if intento == 3: raise
                time.sleep(1 + intento)
        image = Image.open(BytesIO(content)).convert("RGB")
        if image.size != (256, 256):
            raise RuntimeError("Tesela DEM no mide 256x256")
        cache[key] = (image, hashlib.sha256(content).hexdigest(), url)
    return cache[key]


def decodificar(rgb):
    r, g, b = rgb
    return (r * 256 + g + b / 256) - 32768


def muestra(lon, lat, zoom, cache):
    tx, ty, px, py = tile_pixel(lon, lat, zoom)
    image, _, _ = recuperar(tx, ty, zoom, cache)
    return decodificar(image.getpixel((min(255, int(px)), min(255, int(py)))))


def preparar(recorrido, salida, zoom=11, paso_km=0.32, margen_km=7):
    geometry = recorrido["geometry"]
    if geometry.get("type") not in ("LineString", "MultiPoint"):
        raise ValueError("Se admite LineString para rutas o MultiPoint para DEM sin ruta")
    coordenadas = geometry["coordinates"]
    if len(coordenadas) < 2:
        raise ValueError("La traza requiere vértices")
    lon_min = min(p[0] for p in coordenadas)
    lon_max = max(p[0] for p in coordenadas)
    lat_min = min(p[1] for p in coordenadas)
    lat_max = max(p[1] for p in coordenadas)
    lat_centro = (lat_min + lat_max) / 2
    km_lon = 111.2 * math.cos(math.radians(lat_centro))
    centro = {"lat": lat_centro, "lon": (lon_min + lon_max) / 2}
    minx = (lon_min - centro["lon"]) * km_lon - margen_km
    maxx = (lon_max - centro["lon"]) * km_lon + margen_km
    minz = -(lat_max - lat_centro) * 111.2 - margen_km
    maxz = -(lat_min - lat_centro) * 111.2 + margen_km
    nx = math.ceil((maxx - minx) / paso_km) + 1
    nz = math.ceil((maxz - minz) / paso_km) + 1
    if nx * nz > 400000:
        raise ValueError("Extensión demasiado grande para este piloto")
    xs = [minx + (maxx - minx) * i / (nx - 1) for i in range(nx)]
    zs = [minz + (maxz - minz) * j / (nz - 1) for j in range(nz)]
    cache = {}
    alturas = []
    for z in zs:
        for x in xs:
            lon = centro["lon"] + x / km_lon
            lat = centro["lat"] - z / 111.2
            alturas.append(round(muestra(lon, lat, zoom, cache), 2))
    if not all(math.isfinite(h) for h in alturas):
        raise ValueError("DEM con alturas no finitas")
    result = {
        "version": 1, "source": ORIGEN, "zoom": zoom,
        "attribution": "Mapzen Terrain Tiles / Tilezen; fuentes originales y términos: https://github.com/tilezen/joerd/blob/master/docs/attribution.md",
        "centro": centro, "nx": nx, "nz": nz,
        "minX": xs[0], "maxX": xs[-1], "minZ": zs[0], "maxZ": zs[-1],
        "heightsM": alturas, "tiles": [
            {"url": url, "sha256": digest}
            for _, digest, url in cache.values()
        ],
        "previewOnly": True,
        "accuracyNote": "Elevación pública interpolada/mezclada, no precisión topográfica garantizada ni navegación."
    }
    os.makedirs(os.path.dirname(os.path.abspath(salida)), exist_ok=True)
    with open(salida, "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, separators=(",", ":"))
    print(json.dumps({"nx": nx, "nz": nz, "tiles": len(cache),
                      "minM": min(alturas), "maxM": max(alturas),
                      "output": salida}, indent=2))
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("geojson")
    parser.add_argument("output")
    parser.add_argument("--zoom", type=int, default=11)
    parser.add_argument("--paso-km", type=float, default=.32, choices=[.16,.32,.64,1.0])
    parser.add_argument("--margen-km", type=float, default=7)
    args = parser.parse_args()
    if not 7 <= args.margen_km <= 220:
        parser.error("Margen permitido 7..220 km")
    if args.zoom < 7 or args.zoom > 13:
        raise ValueError("Zoom permitido 7..13")
    with open(args.geojson, encoding="utf-8") as f:
        feature = json.load(f)
    preparar(feature, args.output, args.zoom, paso_km=args.paso_km, margen_km=args.margen_km)


if __name__ == "__main__":
    main()
