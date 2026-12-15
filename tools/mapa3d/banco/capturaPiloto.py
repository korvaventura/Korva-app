"""Prueba real de navegador del visor 3D aislado.
Abre el paquete HTML compilado, prueba cámara, progreso, pines y exporta PNG.
No despliega nada ni llama a Supabase.
"""
import json
import os
import socket
import subprocess
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(sys.argv[1]).resolve()
OUT = Path(sys.argv[2]).resolve()
OUT.mkdir(parents=True,exist_ok=True)

try:
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"),
            headless=True,
            args=["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"],
        )
        page=browser.new_page(viewport={"width":1080,"height":950},device_scale_factor=1)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto((ROOT/"index.html").as_uri(),timeout=60000)
        page.wait_for_function(
            "document.body.dataset.ready === 'true' || document.body.dataset.ready === 'error'",
            timeout=90000
        )
        if errors:
            raise RuntimeError("JS errores: "+str(errors))
        if page.locator("body").get_attribute("data-ready") != "true":
            raise RuntimeError("Visor no inició: "+page.locator("#error").text_content())
        m=page.evaluate("window.KORVA_PREVIEW_METRICAS")
        assert m["listo"] is True, m
        assert m["triangulos"]>100, m
        assert m["totalHitos"]==int(os.environ.get("HITOS","14")), m
        assert m["kmMax"]==float(os.environ.get("KM","122")), m
        page.screenshot(path=str(OUT/"inicio.png"),full_page=True)
        page.locator("#progreso").evaluate("(el, v) => { el.value = String(v); el.dispatchEvent(new Event(\'input\', {bubbles:true})); }", float(os.environ.get("KM","122"))/2)
        page.wait_for_function("Math.abs(window.KORVA_PREVIEW_METRICAS?.km - "+str(float(os.environ.get("KM","122"))/2)+")<0.01")
        page.locator("#foco").select_option("hito")
        page.screenshot(path=str(OUT/"mitad.png"),full_page=True)
        page.locator("#hitos button").last.click()
        page.wait_for_function("window.KORVA_PREVIEW_METRICAS?.km === "+os.environ.get("KM","122"))
        page.screenshot(path=str(OUT/"llegada.png"),full_page=True)
        page.locator("#reset").click()
        page.wait_for_function("window.KORVA_PREVIEW_METRICAS?.km === 0")
        canvas=page.locator("#visor canvas")
        canvas.hover()
        for _ in range(9): page.mouse.wheel(0, 300)
        page.wait_for_timeout(500)
        page.screenshot(path=str(OUT/"zoom_exterior.png"),full_page=True)
        box=canvas.bounding_box()
        page.mouse.move(box["x"]+box["width"]*.5,box["y"]+box["height"]*.5)
        page.mouse.down()
        page.mouse.move(box["x"]+box["width"]*.85,box["y"]+box["height"]*.18,steps=12)
        page.mouse.up()
        page.screenshot(path=str(OUT/"orbita_exterior.png"),full_page=True)
        if os.environ.get('BOREAL')=='1' or os.environ.get('LIMITES')=='1':
            limites=page.evaluate('window.KORVA_PRUEBA_LIMITES ? window.KORVA_PRUEBA_LIMITES() : null')
            assert limites is not None, 'Falta la prueba de límites de cámara'
            if limites:
                assert limites['zoom']<=1.12 and limites['distanciaAlCorredor']<=1.46 and limites['nieblaNear']>=1000, limites
                if os.environ.get('LIMITES')=='1':
                    assert limites['zoom']<=1.12 and limites['distanciaAlCorredor']<=1.46 and abs(limites['giro']-10)<.001 and limites['margen']>2.6, limites
                print('Límites de cámara aprobados:',limites)
            page.locator('#reset').click()
            page.set_viewport_size({'width':430,'height':932})
            page.wait_for_timeout(500)
            page.locator('#visor').screenshot(path=str(OUT/'movil.png'))
            if os.environ.get('LIMITES')=='1':
                for i,angulo in enumerate([0,1.570796,3.141593,4.712389]):
                    page.evaluate('(a)=>window.KORVA_PRUEBA_ORBITA(a)',angulo)
                    page.locator('#visor').screenshot(path=str(OUT/f'orbita_movil_{i}.png'))
        assert not errors, errors
        with open(OUT/"metricas.json","w",encoding="utf-8") as f:
            json.dump({"inicio":m,"interacciones":"OK","erroresJS":errors},f,indent=2,ensure_ascii=False)
        print(json.dumps({"resultado":"APROBADO","metricas":m,"capturas":3},ensure_ascii=False))
        browser.close()
finally:
    pass
