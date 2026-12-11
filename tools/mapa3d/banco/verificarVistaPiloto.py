#!/usr/bin/env python3
"""Control visual mínimo basado en una regresión real del visor de El Chaltén.

En el primer render el relieve se veía casi uniformemente gris.
Se comprobó con las capturas que la diversidad de colores del mapa
era insuficiente. Esta prueba falla si ese defecto reaparece.

No reemplaza la revisión artística ni autoriza publicar el desafío.
"""
from pathlib import Path
import sys
from PIL import Image

def verificar(archivo):
    im=Image.open(archivo).convert("RGB")
    w,h=im.size
    # Centro del visor sin los controles ni el encabezado (tamaño CI 1080x950+).
    # Extraer el 75% central evita cabecera y bordes de la captura.
    left,right=int(w*.11),int(w*.88)
    top,bottom=int(h*.22),int(h*.69)
    if right-left<300 or bottom-top<200:
        raise AssertionError("Captura demasiado pequeña para revisión visual")
    recorte=im.crop((left,top,right,bottom)).resize((180,110))
    grupos=set(tuple(v//32 for v in pixel) for pixel in recorte.getdata())
    if len(grupos)<40:
        raise AssertionError(
            f"Posible mapa plano/sin relieve visual: solo {len(grupos)} grupos de color (mínimo 40)"
        )
    print(f"Vista con relieve distinguible: {len(grupos)} grupos de color")
    return len(grupos)

if __name__=="__main__":
    verificar(Path(sys.argv[1]))
