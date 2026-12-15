#!/usr/bin/env python3
"""Descarga del GPX con el botón oficial. Solo piloto DEV, sin redistribución comercial."""
from pathlib import Path
from playwright.sync_api import sync_playwright

url = "https://cappadociamagictrails.com/en/race/ultra"
out = Path("/tmp/korva-capadocia-119.gpx")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True,
                                 args=["--no-sandbox"])
    context = browser.new_context(accept_downloads=True)
    page = context.new_page()
    page.goto(url, wait_until="domcontentloaded", timeout=60000)
    button = page.get_by_role("button", name="Download GPX", exact=False)
    button.wait_for(state="visible", timeout=35000)
    with page.expect_download(timeout=35000) as download_event:
        button.first.click()
    download = download_event.value
    download.save_as(str(out))
    browser.close()
if out.stat().st_size < 2000 or b"<gpx" not in out.read_bytes()[:2000].lower():
    raise RuntimeError("El botón no entregó un GPX real: se detiene sin inventar recorrido")
print("GPX oficial descargado para prueba DEV; bytes:", out.stat().st_size)
