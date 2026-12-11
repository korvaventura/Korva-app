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

with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]

server = subprocess.Popen(
    [sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1", "--directory", str(ROOT)],
    stdout=subprocess.DEVNULL, stderr=subprocess.PIPE
)
try:
    time.sleep(0.6)
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"),
            headless=True,
            args=["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"],
        )
        page=browser.new_page(viewport={"width":1080,"height":950},device_scale_factor=1)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(f"http://127.0.0.1:{port}/index.html",timeout=60000)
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
        assert m["totalHitos"]==5, m
        assert m["kmMax"]==127, m
        page.screenshot(path=str(OUT/"inicio.png"),full_page=True)
        page.locator("#progreso").fill("63.5")
        page.wait_for_function("Math.abs(window.KORVA_PREVIEW_METRICAS?.km - 63.5)<0.01")
        page.locator("#foco").select_option("hito")
        page.screenshot(path=str(OUT/"mitad.png"),full_page=True)
        page.locator("#hitos button").last.click()
        page.wait_for_function("window.KORVA_PREVIEW_METRICAS?.km === 127")
        page.screenshot(path=str(OUT/"llegada.png"),full_page=True)
        page.locator("#reset").click()
        page.wait_for_function("window.KORVA_PREVIEW_METRICAS?.km === 0")
        with open(OUT/"metricas.json","w",encoding="utf-8") as f:
            json.dump({"inicio":m,"interacciones":"OK","erroresJS":errors},f,indent=2,ensure_ascii=False)
        print(json.dumps({"resultado":"APROBADO","metricas":m,"capturas":3},ensure_ascii=False))
        browser.close()
finally:
    server.terminate()
    try: server.wait(timeout=3)
    except subprocess.TimeoutExpired: server.kill()
