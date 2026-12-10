"""Standalone v3 smoke tests. Run from repository root: python tests/v3_smoke.py."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os, json, tempfile

ROOT=Path(__file__).resolve().parents[1]
os.chdir(ROOT)
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/v3/'
out=ROOT/'test-results-v3';out.mkdir(exist_ok=True)
def run(engine):
    browser=engine.launch()
    context=browser.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True,service_workers='block',accept_downloads=True)
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(url)
    expect(page.get_by_role('heading',name='Il tuo spazio')).to_be_visible()
    page.screenshot(path=str(out/f'{engine.name}-home.png'))
    page.get_by_role('button',name='Riprendi',exact=True).click()
    expect(page.locator('.verse').first).to_be_visible(timeout=15000)
    page.screenshot(path=str(out/f'{engine.name}-reader.png'))
    page.locator('.verse').first.click()
    expect(page.get_by_role('dialog')).to_be_visible()
    page.get_by_role('button',name='Nota',exact=True).click()
    area=page.get_by_role('textbox',name='Testo della meditazione')
    area.fill('Fede — prova automatica')
    page.get_by_role('button',name='Versetto',exact=True).click()
    page.get_by_role('textbox',name='Riferimento biblico').fill('Romani 8,28')
    page.get_by_role('button',name='Inserisci',exact=True).click()
    expect(area).to_have_value(__import__('re').compile('Fede'))
    page.get_by_role('button',name='Leggi',exact=True).click()
    expect(page.locator('.preview .ref-link')).to_be_visible()
    page.get_by_role('button',name='Fine',exact=True).click()
    expect(page.locator('.note-card').first).to_be_visible()
    page.get_by_role('button',name='Cerca',exact=True).click()
    page.get_by_role('button',name='Note',exact=True).click()
    page.get_by_role('searchbox',name='Ricerca universale').fill('prova automatica')
    expect(page.locator('.found .row').first).to_be_visible(timeout=10000)
    page.locator('#nav button').filter(has_text='Studio').click()
    page.locator('.timeline-hero').click()
    expect(page.locator('.event').first).to_be_visible()
    page.locator('.event summary').first.click()
    expect(page.locator('.event-refs .ref-link').first).to_be_visible()
    page.get_by_role('button',name='Torna allo Studio',exact=True).click()
    # Real corpus is tested in the separate Node job. Avoid external download in UI smoke.
    page.route('https://raw.githubusercontent.com/STEPBible/**',lambda route: route.fulfill(status=200,headers={'access-control-allow-origin':'*','content-type':'text/plain; charset=utf-8'},body="Gen.1.1#01=L\tבְּ/רֵאשִׁ֖ית\tbe./re.Shit\tin/ beginning\tH9003/{H7225G}\tHR/Ncfsa\t\t\tH7225G"))
    page.get_by_role('button',name='Lingue originali',exact=False).first.click()
    expect(page.get_by_label('Libro originale')).to_be_visible()
    page.get_by_label('Libro originale').select_option('0')
    expect(page.locator('.word').first).to_be_visible(timeout=15000)
    page.locator('.word').first.click()
    expect(page.get_by_role('heading',name='Parola originale')).to_be_visible()
    page.get_by_role('button',name='Chiudi',exact=True).click()
    page.get_by_role('button',name='Oggi',exact=True).click()
    page.get_by_role('button',name='Impostazioni',exact=True).click()
    expect(page.get_by_text('Riveduta 2020 offline',exact=True)).to_be_visible()
    with page.expect_download() as d:
        page.get_by_role('button',name='Esporta backup',exact=False).click()
    data=json.loads(Path(d.value.path()).read_text())
    assert data['format']=='a-margine-notes-v3'
    assert any('prova automatica' in n.get('note','') for n in data['notes'])
    assert not errors, errors
    context.close();browser.close()

try:
    with sync_playwright() as p:
        for engine in (p.chromium,p.webkit):
            run(engine)
            print(engine.name+' passed')
finally:
    server.shutdown()
