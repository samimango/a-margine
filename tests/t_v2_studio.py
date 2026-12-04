"""Bibbia Studio (v2): la sezione Studio. Ogni strumento si apre; atlante tavola carica e zooma; mappa con scheda;
etichette di affidabilità; convertitore delle misure; «Approfondisci in Studio» dal lettore."""
import harness
from harness import test, check, eq, shot, DESK, PHONE

_orig_make_handler = harness.make_handler
def _make_handler(srv):
    inner = _orig_make_handler(srv)
    def handler(route, req):
        base = req.url.split('?')[0].split('#')[0]
        if base.startswith('http://localhost/v2') and (base.endswith('/') or base.endswith('/v2')):
            return route.fulfill(status=200, content_type='text/html; charset=utf-8', body=(harness.ROOT / 'v2' / 'index.html').read_bytes(), headers={'Cache-Control': 'no-store'})
        return inner(route, req)
    return handler
harness.make_handler = _make_handler


def studio(env, dev, **kw):
    """Apre la v2 e va alla sezione Studio"""
    kw.pop('wait', None)
    pg = env.new(dev, wait=None, url='/v2/', **kw)
    pg.wait_for_selector('#pane .hm-title', state='attached')
    pg.click('#tabs [data-sec="studio"]')
    pg.wait_for_selector('#pane .st-h1', state='visible')
    pg.wait_for_timeout(150)
    return pg

def h1(pg): return pg.inner_text('#pane .st-h1, #pane .st-entry-title')
def row(pg, label): pg.click(f'#pane .st-li:has-text("{label}")'); pg.wait_for_timeout(250)
def back(pg): pg.click('#pane .st-back'); pg.wait_for_timeout(200)
def search(pg, q):
    pg.fill('#pane input.st-search', q)
    pg.wait_for_timeout(350)
def first_result(pg, label):
    pg.click(f'#pane .st-results .st-li:has-text("{label}")'); pg.wait_for_timeout(250)


@test()
def test_studio_elenco_e_pagine(env, dev):
    pg = studio(env, dev)
    eq(pg.evaluate('document.body.dataset.sec'), 'studio', 'sezione attiva')
    eq(h1(pg), 'Studio', 'titolo grande')
    for label in ['Atlante tradizionale', 'Atlante interattivo', 'Luoghi', 'Personaggi', 'Misure e monete', 'Contesto dei libri', 'Dizionario biblico']:
        check(pg.is_visible(f'#pane .st-li:has-text("{label}")'), 'voce: ' + label)
    shot(pg, 'v2-studio-elenco-' + dev)
    pg.screenshot(path=str(harness.ROOT / 'demo' / ('studio-elenco-' + ('telefono' if dev == 'phone' else 'pc') + '.png')))
    row(pg, 'Dizionario biblico')
    eq(h1(pg), 'Dizionario biblico', 'pagina del dizionario')
    check('In preparazione' in pg.inner_text('#pane'), 'dizionario: «In preparazione»')
    back(pg)
    eq(h1(pg), 'Studio', 'torna all\'elenco')


@test()
def test_studio_atlante_tavola_zoom(env, dev):
    pg = studio(env, dev)
    row(pg, 'Atlante tradizionale')
    eq(pg.evaluate('document.querySelectorAll("#pane .f-atl-row").length'), 12, 'dodici tavole')
    pg.click('#pane .f-atl-row >> nth=0'); pg.wait_for_timeout(300)
    check(pg.is_visible('#pane .f-atl-tv'), 'tavola aperta')
    pg.wait_for_function('document.querySelector("#pane .f-atl-img") && document.querySelector("#pane .f-atl-img").naturalWidth > 0', timeout=8000)
    eq(pg.evaluate('document.querySelector("#pane .f-atl-stage").dataset.zoom'), '1.00', 'zoom iniziale')
    pg.click('#pane .f-atl-round[aria-label="Ingrandisci"]'); pg.wait_for_timeout(200)
    check(float(pg.evaluate('document.querySelector("#pane .f-atl-stage").dataset.zoom')) > 1.2, 'ingrandita con il +')
    check('CC BY-SA 4.0' in pg.inner_text('#pane .f-atl-tv'), 'attribuzione Biblica CC BY-SA 4.0')
    pg.click('#pane .st-action'); pg.wait_for_timeout(150)
    check(pg.is_visible('#pane .f-atl-row'), 'torna all\'elenco delle tavole')
    shot(pg, 'v2-studio-atlante-' + dev)


@test()
def test_studio_mappa_luogo_e_scheda(env, dev):
    pg = studio(env, dev)
    row(pg, 'Atlante interattivo')
    pg.wait_for_selector('#pane .f-mondo-map', state='visible', timeout=8000)
    pg.wait_for_timeout(400)
    search_luogo = pg.evaluate('()=>!!document.querySelector("#pane .st-map-card")')
    check(search_luogo, 'contenitore della scheda sotto la mappa')
    back(pg)
    search(pg, 'Gerusalemme')
    first_result(pg, 'Gerusalemme')
    eq(h1(pg), 'Gerusalemme', 'scheda del luogo')
    pg.click('#pane .st-action:has-text("Vedi sulla mappa")'); pg.wait_for_timeout(500)
    pg.wait_for_selector('#pane .f-mondo-map', state='visible', timeout=8000)
    pg.wait_for_timeout(500)
    check('Gerusalemme' in pg.inner_text('#pane .st-map-card'), 'la mappa mostra la scheda di Gerusalemme')
    shot(pg, 'v2-studio-mappa-' + dev)
    pg.screenshot(path=str(harness.ROOT / 'demo' / ('mappa-' + ('telefono' if dev == 'phone' else 'pc') + '.png')))


@test()
def test_studio_etichette_di_affidabilita(env, dev):
    pg = studio(env, dev)
    search(pg, 'Siloe'); first_result(pg, 'Siloe')
    check('Ipotesi (fonte)' in pg.inner_text('#pane .st-entry'), 'posizione approssimata: Ipotesi (fonte)')
    check('OpenBible' in pg.inner_text('#pane .st-entry'), 'fonte nominata')
    back(pg)
    search(pg, 'Gerusalemme'); first_result(pg, 'Gerusalemme')
    check('Nel testo biblico' in pg.inner_text('#pane .st-entry'), 'luogo con passi: Nel testo biblico')
    check('Ipotesi' not in pg.inner_text('#pane .st-entry'), 'nessuna ipotesi dove il dato non la dice')
    back(pg)
    search(pg, 'Adamo'); first_result(pg, 'Adamo')
    check('Non determinabile' in pg.inner_text('#pane .st-entry'), 'periodo non datato: Non determinabile')
    check(pg.evaluate('document.querySelectorAll("#pane .st-entry img").length') == 0, 'personaggio senza immagini')
    pg.click('#pane .st-entry .st-ref >> nth=0'); pg.wait_for_timeout(300)
    eq(pg.evaluate('document.body.dataset.sec'), 'bibbia', 'un passo biblico apre il lettore')
    eq(pg.inner_text('#ref-txt'), 'Genesi 1', 'il primo passo di Adamo: Genesi 1,26')
    shot(pg, 'v2-studio-personaggio-' + dev)
    pg.screenshot(path=str(harness.ROOT / 'demo' / ('personaggio-' + ('telefono' if dev == 'phone' else 'pc') + '.png')))


@test()
def test_studio_misure_convertitore(env, dev):
    pg = studio(env, dev)
    row(pg, 'Misure e monete')
    eq(h1(pg), 'Misure e monete', 'titolo della pagina delle misure')
    check(pg.is_visible('#pane .st-conv'), 'convertitore in cima alla pagina')
    pg.select_option('#pane .st-conv select', label='cubito · lunghezza')
    pg.fill('#pane .st-conv input[type="number"]', '1')
    pg.wait_for_timeout(150)
    out = pg.inner_text('#pane .st-conv-out')
    check('palmo' in out and '≈ 6' in out, 'un cubito (circa 45 cm) è circa 6 palmi (circa 7,5 cm): ' + out.replace('\n', ' | ')[:120])
    check('talento' not in out, 'nessuna conversione tra categorie diverse')
    shot(pg, 'v2-studio-misure-' + dev)
    pg.screenshot(path=str(harness.ROOT / 'demo' / ('misure-' + ('telefono' if dev == 'phone' else 'pc') + '.png')))


@test()
def test_studio_contesto_libro(env, dev):
    pg = studio(env, dev)
    row(pg, 'Contesto dei libri')
    eq(h1(pg), 'Contesto dei libri', 'titolo della lista dei libri')
    pg.wait_for_selector('#pane input[type="search"]')
    pg.fill('#pane input[type="search"]', 'Giovanni')
    pg.wait_for_timeout(200)
    check(pg.evaluate('document.querySelectorAll("#pane .st-li").length') >= 1, 'filtro della lista dei libri')
    pg.click('#pane .st-li-t:text-is("Giovanni")'); pg.wait_for_timeout(250)
    eq(h1(pg), 'Giovanni', 'scheda del libro')
    check('Studiosi' in pg.inner_text('#pane .st-entry') and 'Ipotesi (fonte)' in pg.inner_text('#pane .st-entry'), 'ipotesi degli studiosi etichettata')
    check('Tradizione' in pg.inner_text('#pane .st-entry'), 'la tradizione è dichiarata come tale')


@test()
def test_studio_approfondisci_dal_lettore(env, dev):
    env_pg = env.new(dev, wait=None, url='/v2/', storage={'margine.v2.mode': 'studio'})
    env_pg.wait_for_selector('#pane .hm-title', state='attached')
    env_pg.click('#tabs [data-sec="bibbia"]')
    env_pg.wait_for_selector('#text .v', state='visible')
    env_pg.wait_for_timeout(200)
    # una parola spiegata nel primo versetto (ci sono le misure di serie)
    env_pg.evaluate('''()=>{const sp=document.querySelector('#text .v'); const w=document.createElement('span'); w.className='pw pw-misure'; w.dataset.type='misure'; w.textContent='talento'; sp.append(' ', w);}''')
    env_pg.evaluate("document.querySelector('#text .pw[data-type=\"misure\"]').click()")
    env_pg.wait_for_selector('.sheet .panel')
    env_pg.click('.sheet .pill:has-text("Approfondisci in Studio")')
    env_pg.wait_for_selector('#pane .st-entry-head', state='visible')
    eq(env_pg.evaluate('document.body.dataset.sec'), 'studio', 'il pulsante apre Studio')
    eq(env_pg.inner_text('#pane .st-entry-title'), 'talento', 'sulla scheda della parola')
    shot(env_pg, 'v2-studio-da-lettore-' + dev)
