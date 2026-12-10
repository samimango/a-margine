"""Bibbia Studio (v2): la Home. Si apre all'avvio; Riprendi apre il capitolo giusto; meditazioni recenti; libreria; impostazioni."""
import json, time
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


def start_home(env, dev, **kw):
    """Apre la v2 all'avvio: resta sulla Home (non si tocca nulla)"""
    kw.pop('wait', None)
    pg = env.new(dev, wait=None, url='/v2/', **kw)
    pg.wait_for_selector('#pane .hm-title', state='attached')
    pg.wait_for_timeout(200)
    return pg

def text_of(pg, sel): return pg.evaluate('s=>{const e=document.querySelector(s);return e?e.innerText:""}', sel)


@test()
def test_home_all_avvio(env, dev):
    pg = start_home(env, dev, storage={'margine.pos': '[39,2,15]'})
    eq(pg.evaluate('document.body.dataset.sec'), 'home', 'la Home si apre per prima')
    check(pg.is_visible('#pane') and pg.is_hidden('#reader'), 'lettore nascosto, Home visibile')
    eq(text_of(pg, '#pane .hm-title'), 'Home', 'titolo grande')
    check(len(text_of(pg, '#pane .hm-date')) > 6, 'data in piccolo sopra al titolo')
    check('Matteo 2' in text_of(pg, '.hm-resume'), 'Riprendi: il capitolo salvato')
    check('capitoli letti' in text_of(pg, '.hm-resume'), 'Riprendi: avanzamento del libro')
    check('versetto del giorno' not in pg.content().lower(), 'nessun versetto del giorno')
    check(pg.is_visible('#tabs [data-sec="home"]') or pg.is_visible('#tabs'), 'barra delle sezioni')
    eq(pg.evaluate('document.querySelector("#tabs [aria-current]").dataset.sec'), 'home', 'voce Home attiva')
    shot(pg, 'v2-home-' + dev)
    pg.screenshot(path=str(harness.ROOT / 'demo' / ('home-' + ('telefono' if dev == 'phone' else 'pc') + '.png')))


@test()
def test_home_riprendi_apre_il_capitolo(env, dev):
    pg = start_home(env, dev, storage={'margine.pos': '[39,2,15]'})
    pg.click('.hm-resume')
    pg.wait_for_selector('#text .v', state='visible')
    pg.wait_for_timeout(300)
    eq(pg.inner_text('#ref-txt'), 'Matteo 2', 'si apre il capitolo salvato')
    top = pg.evaluate('document.querySelector(".v[data-n=\\"15\\"]").getBoundingClientRect().top')
    check(-20 < top < 260, 'il versetto 15 è in vista: ' + str(top))
    eq(pg.evaluate('document.body.dataset.sec'), 'bibbia', 'si è passati al lettore')


@test()
def test_home_meditazioni_recenti(env, dev):
    now = int(time.time() * 1000)
    storage = {
        'margine.nota.39.1.1.1.aaa': json.dumps({'note': 'Prima meditazione', 't': now - 5000}),
        'margine.nota.42.1.1.1.bbb': json.dumps({'note': 'Più recente su Giovanni', 't': now}),
        'margine.nota.40.1.1.1.ccc': json.dumps({'note': 'Marco di mezzo', 't': now - 2000}),
        'margine.nota.41.1.1.1.ddd': json.dumps({'note': 'Quarta, non deve comparire', 't': now - 9000}),
    }
    pg = start_home(env, dev, storage=storage)
    sec = '[...document.querySelectorAll("#pane .hm-sec")].find(s=>s.innerText.startsWith("Ultime meditazioni"))'
    eq(pg.evaluate(f'()=>{sec}.querySelectorAll(".hm-row").length'), 3, 'tre meditazioni')
    eq(pg.evaluate(f'()=>{sec}.querySelector(".hm-row-t").textContent'), 'Giovanni 1,1', 'la più recente è in cima')
    check('Quarta' not in pg.inner_text('#pane'), 'la quarta non compare')
    pg.evaluate('[...document.querySelectorAll("#pane .hm-row")].find(r=>r.innerText.includes("Più recente"))?.click()')
    pg.wait_for_selector('#editor:not([hidden])')
    eq(pg.input_value('#ed-text'), 'Più recente su Giovanni', 'tocco apre la meditazione nell\'editor')
    eq(pg.inner_text('#ed-ref'), 'Giovanni 1,1', 'riferimento nell\'editor')


@test()
def test_home_libreria_e_tutti_i_libri(env, dev):
    pg = start_home(env, dev, configured=False)
    eq(pg.evaluate('document.querySelectorAll("#pane .hm-cov").length'), 66, 'sessantasei copertine')
    pg.click('#pane .hm-cov[aria-label="Giovanni"]')
    pg.wait_for_selector('#text .v', state='visible')
    eq(pg.inner_text('#ref-txt'), 'Giovanni 1', 'copertina apre il libro')
    pg.click('#tabs [data-sec="home"]')
    pg.wait_for_selector('#pane .hm-title', state='visible')
    pg.click('#pane .hm-all')
    pg.wait_for_selector('.sheet .panel')
    check(pg.evaluate('document.querySelectorAll(".sheet .hm-row").length') == 66, 'tutti i libri nel foglio')
    pg.keyboard.press('Escape')


@test()
def test_home_impostazioni_e_approfondimenti(env, dev):
    pg = start_home(env, dev, configured=False)
    check('Nessuna meditazione ancora' in pg.inner_text('#pane'), 'senza meditazioni, messaggio sobrio')
    check('compaiono qui' in pg.inner_text('#pane'), 'senza approfondimenti, messaggio sobrio')
    pg.click('#pane .hm-settings-btn')
    pg.wait_for_selector('#sheet .hm-group')
    check('Non collegato' in text_of(pg, '#sheet .hm-group'), 'account: non collegato')
    pg.click('#sheet .hm-row:has-text("Tema")')
    pg.wait_for_selector('.sheet .seg')
    pg.click('.sheet .seg button:has-text("Scuro")')
    pg.wait_for_timeout(150)
    eq(pg.evaluate('document.documentElement.dataset.theme'), 'dark', 'il tema si cambia dal foglio')
    pg.keyboard.press('Escape')
    pg.click('#pane .hm-settings-btn')
    pg.click('#sheet .hm-row:has-text("Account Google")')
    pg.wait_for_selector('.sheet .connect')
    check(pg.is_visible('.sheet .connect'), 'collegamento Google dal Home')
    pg.keyboard.press('Escape')
    shot(pg, 'v2-home-impostazioni-' + dev)


@test()
def test_home_ultimi_approfondimenti(env, dev):
    pg = start_home(env, dev, configured=False)
    pg.click('#tabs [data-sec="studio"]'); pg.wait_for_selector('#pane input.st-search', state='visible')
    pg.fill('#pane input.st-search', 'Adamo'); pg.wait_for_timeout(350)
    pg.click('#pane .st-results .st-li:has-text("Adamo")'); pg.wait_for_selector('#pane .st-entry-title', state='visible')
    pg.click('#tabs [data-sec="home"]'); pg.wait_for_selector('#pane .hm-title', state='visible')
    check('Adamo' in pg.inner_text('#pane .hm-sec:nth-of-type(4)') or 'Adamo' in pg.inner_text('#pane'), 'la scheda consultata compare in Home')
    eq(pg.evaluate('JSON.parse(localStorage.getItem("margine.v2.studio.recenti"))[0].id'), 'adamo', 'registrata in margine.v2.studio.recenti')
    pg.evaluate('[...document.querySelectorAll("#pane .hm-row")].find(r=>r.innerText.includes("Adamo"))?.click()')
    pg.wait_for_selector('#pane .st-entry-title', state='visible')
    eq(pg.inner_text('#pane .st-entry-title'), 'Adamo', 'tocco riapre la scheda in Studio')


@test()
def test_home_meditazione_contestuale_e_impostazioni_separate(env, dev):
    now = int(time.time() * 1000)
    pg = start_home(env, dev, storage={
        'margine.pos': '[44,8,28]',
        'margine.nota.42.1.1.1.aaa': json.dumps({'note': 'Recente Giovanni', 't': now}),
        'margine.nota.44.8.28.28.bbb': json.dumps({'note': 'Contestuale Romani', 't': now - 10000}),
    })
    eq(pg.inner_text('#pane .hm-sec:nth-of-type(2) .hm-row-t').splitlines()[0], 'Romani 8,28', 'prima la meditazione del libro in lettura')
    eq(pg.locator('#pane .hm-row:has-text("Account Google")').count(), 0, 'le impostazioni non occupano la Home')
    pg.click('#pane .hm-settings-btn')
    pg.wait_for_selector('#sheet .hm-row:has-text("Account Google")')
