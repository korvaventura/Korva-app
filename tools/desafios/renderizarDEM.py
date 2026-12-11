#!/usr/bin/env python3
"""Render técnico 2D de elevaciones: hillshade y traza exacta OSM, sin inventar caminos.
No pretende ser captura de la app 3D ni mapa de navegación.
"""
import argparse
import json
import math
from PIL import Image, ImageDraw, ImageFont


def mezcla(a,b,t):
    return tuple(int(x*(1-t)+y*t) for x,y in zip(a,b))


def dibujar(dem_path,output,geo_path=None):
    with open(dem_path, encoding="utf-8") as f:
        d=json.load(f)
    nx,nz=d["nx"],d["nz"]
    vals=d["heightsM"]
    low=min(vals); high=max(vals)
    def elev(i,j):
        return vals[max(0,min(nz-1,j))*nx+max(0,min(nx-1,i))]
    factor=7
    im=Image.new("RGB",(nx,nz))
    for j in range(nz):
        for i in range(nx):
            h=elev(i,j)
            t=max(0,min(1,(h-low)/max(1,high-low)))
            if t < .25:
                base=mezcla((28,63,66),(67,100,97),t/.25)
            elif t < .65:
                base=mezcla((67,100,97),(137,145,140),(t-.25)/.4)
            else:
                base=mezcla((137,145,140),(229,232,229),(t-.65)/.35)
            dx=(elev(i+1,j)-elev(i-1,j))
            dz=(elev(i,j+1)-elev(i,j-1))
            shade=max(.47,min(1.15,.82+(-dx-dz)*.0009))
            rgb=tuple(max(0,min(255,int(c*shade))) for c in base)
            im.putpixel((i,j),rgb)
    im=im.resize((nx*factor,nz*factor),Image.Resampling.BICUBIC)
    draw=ImageDraw.Draw(im)
    def xy(lon,lat):
        x=(lon-d["centro"]["lon"])*111.2*math.cos(math.radians(d["centro"]["lat"]))
        z=-(lat-d["centro"]["lat"])*111.2
        return ((x-d["minX"])/(d["maxX"]-d["minX"])*(nx-1)*factor,
                (z-d["minZ"])/(d["maxZ"]-d["minZ"])*(nz-1)*factor)
    if geo_path:
        with open(geo_path,encoding="utf-8") as f:
            g=json.load(f)
        coords=g["geometry"]["coordinates"]
        if g["geometry"]["type"]=="LineString":
            points=[xy(lon,lat) for lon,lat,*rest in coords]
            draw.line(points,fill=(9,21,25),width=6,joint="curve")
            draw.line(points,fill=(242,106,42),width=3,joint="curve")
            for point in (points[0],points[-1]):
                x,y=point
                draw.ellipse((x-6,y-6,x+6,y+6),fill=(242,106,42),
                             outline=(255,255,255),width=2)
        elif g["geometry"]["type"]=="MultiPoint":
            for lon,lat,*rest in coords:
                x,y=xy(lon,lat)
                draw.ellipse((x-4,y-4,x+4,y+4),
                             fill=(255,151,67),outline=(15,21,27),width=2)
        else:
            raise ValueError("Sólo LineString o MultiPoint")
    w,h=im.size
    overlay=Image.new("RGBA",(w,h),(0,0,0,0))
    o=ImageDraw.Draw(overlay)
    o.rectangle((0,0,w,64),fill=(9,18,24,222))
    o.text((18,12),"KORVA | VISTA TECNICA DE ELEVACIONES",fill=(255,255,255,255),
           stroke_width=0)
    o.text((18,32),"DATOS REALES - BORRADOR - NO NAVEGACION",fill=(255,152,82,255))
    o.rectangle((0,h-44,w,h),fill=(9,18,24,220))
    o.text((18,h-33),f"Alturas muestreadas: {low:,.0f} a {high:,.0f} m".replace(",","."),fill="white")
    o.text((18,h-17),"Fuente: Mapzen Terrain Tiles / AWS Open Data",fill=(210,215,218,255))
    im=Image.alpha_composite(im.convert("RGBA"),overlay).convert("RGB")
    im.save(output,quality=93)
    print(output)


if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("dem_json")
    p.add_argument("output_jpg")
    p.add_argument("--geojson",default=None)
    a=p.parse_args()
    dibujar(a.dem_json,a.output_jpg,a.geojson)
