"""Bibbia Studio (v2): la sezione Studio. Ogni strumento si apre; atlante tavola carica e zooma; mappa con scheda;
etichette di affidabilità; «Misure e monete» (convertitore, elenco, scheda); «Approfondisci in Studio» dal lettore."""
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
    for label in ['Atlante tradizionale', 'Atlante interattivo', 'Luoghi', 'Personaggi', 'Misure e monete', 'Contesto dei libri']:
        check(pg.is_visible(f'#pane .st-li:has-text("{label}")'), 'voce: ' + label)
    eq(pg.evaluate('[...document.querySelectorAll("#pane .st-li")].filter(e => e.textContent.includes("Dizionario biblico")).length'), 0, 'dizionario «In preparazione» nascosto dall\'elenco')
    eq(pg.evaluate('[...document.querySelectorAll("#pane .st-li")].filter(e => e.textContent.includes("In preparazione")).length'), 0, 'nessuna voce «In preparazione» nell\'elenco')
    shot(pg, 'v2-studio-elenco-' + dev)
    pg.screenshot(path=str(harness.ROOT / 'demo' / ('studio-elenco-' + ('telefono' if dev == 'phone' else 'pc') + '.png')))
    eq(h1(pg), 'Studio', 'titolo grande')


@test()
def test_studio_atlante_tavola_zoom(env, dev):
    pg = studio(env, dev)
    row(pg, 'Atlante tradizionale')
    eq(pg.evaluate('document.querySelectorAll("#pane .f-atl-row").length'), 12, 'dodici tavole')
    pg.click('#pane .f-atl-row >> nth=0'); pg.wait_for_timeout(300)
    check(pg.is_visible('#pane .f-atl-tv'), 'tavola aperta')
    pg.wait_for_function('document.querySelector("#pane .f-atl-img") && document.querySelector("#pane .f-atl-img").naturalWidth > 0', timeout=8000)
    eq(pg.evaluate('document.querySelector("#pane .f-atl-stage").dataset.zoom'), '2.00', 'la tavola si apre a 2x, centrata (Fase 2)')
    pg.click('#pane .f-atl-round[aria-label="Ingrandisci"]'); pg.wait_for_timeout(200)
    check(float(pg.evaluate('document.querySelector("#pane .f-atl-stage").dataset.zoom')) > 2.2, 'ingrandita con il +')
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


# ---- Misure e monete: convertitore ----
def misure(env, dev, **kw):
    pg = studio(env, dev, **kw)
    row(pg, 'Misure e monete')
    pg.wait_for_selector('#pane .st-mc', state='visible')
    return pg
def flat(t): return ' '.join(t.split())
def big(pg): return flat(pg.inner_text('#pane .st-mc-big'))
def cmp_(pg): return flat(pg.inner_text('#pane .st-mc-cmp'))
def altre(pg): return flat(pg.inner_text('#pane .st-mc-rows'))
def main_of(label): return f'#pane .st-mc-main:has(.st-li-t:text-is("{label}"))'
def num(pg, s):
    pg.fill('#pane .st-mc-n', s); pg.wait_for_timeout(120)
def pill(pg, label):
    pg.click(f'#pane .st-mc-pill:text-is("{label}")'); pg.wait_for_timeout(120)
def cat(pg, label):
    pg.click(f'#pane .st-mc-seg button:text-is("{label}")'); pg.wait_for_timeout(120)
def pressed(pg): return pg.inner_text('#pane .st-mc-pill[aria-pressed="true"]')


@test()
def test_studio_misure_convertitore(env, dev):
    pg = misure(env, dev)
    eq(h1(pg), 'Misure e monete', 'titolo della pagina')
    eq(pg.evaluate('document.querySelector("#pane .st-mc-n").type'), 'text', 'campo di testo, non type=number')
    eq(pg.evaluate('document.querySelector("#pane .st-mc-n").getAttribute("inputmode")'), 'decimal', 'tastiera decimale')
    eq(pressed(pg), 'talento', 'unità di partenza: talento')
    check('≈ 34 kg' in big(pg), 'un talento ≈ 34 kg: ' + big(pg))
    check('circa' in pg.inner_text('#pane .st-mc-res').lower(), 'etichetta «Circa»')
    for bad in ['data/', 'measures.json', 'undefined', 'NaN']:
        check(bad not in pg.inner_text('#pane'), 'testo tecnico visibile: ' + bad)
    shot(pg, 'v2-misure-' + dev)


@test()
def test_studio_misure_virgola_e_punto(env, dev):
    pg = misure(env, dev)
    num(pg, '0,5')
    check('≈ 17 kg' in big(pg), '0,5 talenti ≈ 17 kg: ' + big(pg))
    check('= 30' in altre(pg) and 'mine' in altre(pg), '0,5 talenti = 30 mine: ' + altre(pg).replace('\n', ' | '))
    num(pg, '0.5')
    check('= 30' in altre(pg), 'il punto è accettato come decimale')
    num(pg, '3')
    check('= 180 mine' in altre(pg) and '= 9.000 sicli' in altre(pg), '3 talenti = 180 mine = 9.000 sicli: ' + altre(pg))
    num(pg, 'abc')
    check('Scrivi una quantità' in cmp_(pg), 'testo non numerico: messaggio sobrio')
    check('= 180' in altre(pg), 'il risultato precedente resta finché il numero non è valido')
    pg.click('#pane .st-mc-rb[aria-label="Diminuisci"]'); pg.wait_for_timeout(120)
    eq(pg.input_value('#pane .st-mc-n'), '2', 'il − toglie un\'unità')
    pg.click('#pane .st-mc-rb[aria-label="Aumenta"]'); pg.wait_for_timeout(120)
    eq(pg.input_value('#pane .st-mc-n'), '3', 'il + aggiunge un\'unità')


@test()
def test_studio_misure_confronti_piccoli(env, dev):
    pg = misure(env, dev)
    cat(pg, 'Lunghezze'); pill(pg, 'cubito'); num(pg, '1')
    check('≈ 45 cm' in big(pg) and '= 6 palmi' in altre(pg), 'un cubito: 6 palmi esatti: ' + altre(pg))
    num(pg, '300')
    check('≈ 135 m' in big(pg), '300 cubiti ≈ 135 m: ' + big(pg))
    cat(pg, 'Lunghezze'); pill(pg, 'palmo'); num(pg, '1')
    check('carta di credito (8,6 cm)' in cmp_(pg) and 'banconot' not in cmp_(pg), 'palmo confrontato con una carta di credito: ' + cmp_(pg))
    pill(pg, 'dito')
    check('larghezza di un dito' in cmp_(pg), 'dito: larghezza di un dito: ' + cmp_(pg))
    cat(pg, 'Pesi'); pill(pg, 'gera')
    check('centesimo' in cmp_(pg) and '0,6' not in cmp_(pg), 'gera (sotto 1 g): niente frazioni di banconota: ' + cmp_(pg))
    cat(pg, 'Lunghezze'); pill(pg, 'cubito'); num(pg, '1')
    check('banconote' in cmp_(pg) or 'carte di credito' in cmp_(pg) or 'metro' in cmp_(pg), 'cubito: confronto con oggetti di misura standard')


@test()
def test_studio_misure_monete_giornate(env, dev):
    pg = misure(env, dev)
    cat(pg, 'Monete'); pill(pg, 'siclo'); num(pg, '1')
    check('≈ 4 giornate di paga' in big(pg), 'siclo: 4 giornate di paga: ' + big(pg))
    check('Paga giornaliera' in cmp_(pg), 'siclo: paga di un bracciante: ' + cmp_(pg))
    pill(pg, 'denaro')
    check('≈ 1 giornata di paga' in big(pg), 'denaro: una giornata di paga: ' + big(pg))
    pill(pg, 'asse')
    check('≈ 1/16 di giornata di paga' in big(pg), 'asse: 1/16 di giornata (esatto da 16 assi = 1 denaro): ' + big(pg))
    pill(pg, 'lepton')
    check('≈ 1/128 di giornata di paga' in big(pg), 'lepton: 1/128 di giornata: ' + big(pg))
    cat(pg, 'Pesi'); pill(pg, 'talento'); num(pg, '3')
    check('≈ 18.000 giornate di paga di un bracciante' in altre(pg) and 'circa 60 anni di lavoro' in altre(pg), 'talento: giornate e anni dal dato (300 giorni): ' + altre(pg))
    check('≈ 102 kg' in big(pg), '3 talenti ≈ 102 kg: ' + big(pg))
    cat(pg, 'Monete'); pill(pg, 'siclo'); num(pg, '300')
    check('≈ 1.200 giornate di paga' in big(pg) and '≈ 4 anni di lavoro' in altre(pg), '300 sicli: ' + big(pg) + ' / ' + altre(pg))


@test()
def test_studio_misure_elenco_tocco_e_scheda(env, dev):
    pg = misure(env, dev)
    pill(pg, 'talento'); num(pg, '3')
    pg.evaluate('window.scrollTo(0, 900)'); pg.wait_for_timeout(120)
    pg.click(main_of('cubito')); pg.wait_for_timeout(200)
    eq(pressed(pg), 'cubito', 'il tocco carica il cubito nel convertitore')
    eq(pg.evaluate('window.scrollY'), 0, 'il tocco riporta in alto')
    pg.click('#pane .st-mc-open[aria-label="Scheda completa: talento"]'); pg.wait_for_selector('#pane .st-entry-title', state='visible')
    eq(h1(pg), 'talento', 'la freccia apre la scheda completa')
    check('Equivalenze' in pg.inner_text('#pane .st-entry') and 'Oggi' in pg.inner_text('#pane .st-entry'), 'la scheda ha equivalenze e oggi')
    back(pg)
    eq(pressed(pg), 'cubito', 'tornando indietro l’unità resta quella scelta')
    eq(pg.input_value('#pane .st-mc-n'), '3', 'e il numero pure')
    pg.dispatch_event(main_of('mina'), 'pointerdown'); pg.wait_for_timeout(750)
    pg.wait_for_selector('#pane .st-entry-title', state='visible')
    eq(h1(pg), 'mina', 'tocco lungo: apre la scheda completa')
    back(pg)
    check(pg.evaluate('[...document.querySelectorAll("#pane .st-mc-main")].every(b => b.getBoundingClientRect().height >= 44)'), 'righe dell\'elenco alte almeno 44 px')


@test()
def test_studio_misure_piccolo_schermo(env, dev):
    if dev != 'phone': return
    pg = misure(env, dev)
    for w in [390, 320]:
        pg.set_viewport_size({'width': w, 'height': 844}); pg.wait_for_timeout(150)
        eq(pg.evaluate('(()=>{const c=document.querySelector("#pane .st-mc");return c.scrollWidth<=c.clientWidth+1})()'), True, f'nessun taglio a {w} px')
        check(pg.evaluate('[...document.querySelectorAll("#pane .st-mc-rb, #pane .st-mc-open")].every(b => b.getBoundingClientRect().height >= 44 && b.getBoundingClientRect().width >= 44)'), f'pulsanti − + e freccia ≥ 44 px a {w} px')
        check(pg.evaluate('[...document.querySelectorAll("#pane .st-mc-seg button")].every(b => b.getBoundingClientRect().height >= 44)'), f'segmenti alti 44 px a {w} px')
        check(pg.evaluate('[...document.querySelectorAll("#pane .st-mc-pill")].every(b => b.getBoundingClientRect().height >= 44)'), f'capsule alte 44 px a {w} px')
        eq(pg.evaluate('(()=>{const a=document.querySelector("#pane .st-mc-rb").getBoundingClientRect(),b=document.querySelector("#pane .st-mc-numwrap").getBoundingClientRect();return a.right<=b.left+0.5})()'), True, f'− e campo affiancati a {w} px')
    pg.set_viewport_size({'width': 320, 'height': 568}); pg.wait_for_timeout(150)
    eq(pg.evaluate('(()=>{const c=document.querySelector("#pane .st-mc");return c.scrollWidth<=c.clientWidth+1})()'), True, 'nessun taglio a 320×568')
    pg.screenshot(path=str(harness.ROOT / 'demo' / 'misure-320x568.png'))
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.wait_for_timeout(150)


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
    env_pg.wait_for_selector('#pane .st-mc', state='visible')
    eq(env_pg.evaluate('document.body.dataset.sec'), 'studio', 'il pulsante apre Studio')
    eq(env_pg.inner_text('#pane .st-h1'), 'Misure e monete', 'si apre il convertitore, non la scheda')
    eq(env_pg.inner_text('#pane .st-mc-pill[aria-pressed="true"]'), 'talento', 'con l\'unità della parola già impostata')
    check('≈ 34 kg' in env_pg.inner_text('#pane .st-mc-big'), 'con il valore di partenza dell\'unità')
    shot(env_pg, 'v2-studio-da-lettore-' + dev)


@test()
def test_studio_misure_demo_schermate(env, dev):
    if dev != 'phone': return
    import os
    os.makedirs(harness.ROOT / 'demo', exist_ok=True)
    for theme in ['dark', 'light']:
        pg = misure(env, dev, storage={'margine.theme': theme})
        num(pg, '3')
        pg.evaluate('document.activeElement && document.activeElement.blur()')
        pg.wait_for_timeout(200)
        pg.screenshot(path=str(harness.ROOT / 'demo' / f'misure-390-{theme}.png'))




@test('phone')
def test_studio_siclo_anche_tra_i_pesi(env, dev):
    """Il siclo (e il bekà) stanno anche in «Pesi»: si sceglie lì, la scheda resta «Pesi»; il numero si scrive con la tastiera"""
    pg = misure(env, dev)
    cat(pg, 'Pesi')
    check(pg.locator('#pane .st-mc-pill:text-is("siclo")').count() == 1, 'siclo tra i pesi')
    pill(pg, 'siclo')
    eq(pressed(pg), 'siclo', 'siclo scelto')
    eq(pg.inner_text('#pane .st-mc-seg button[aria-pressed="true"]'), 'Pesi', 'la scheda resta Pesi')
    num(pg, '20')
    check('11,4' in big(pg).replace('.', ',') or '228' in big(pg), 'venti sicli ≈ 228 g: ' + big(pg))
    cat(pg, 'Monete')
    check(pg.locator('#pane .st-mc-pill:text-is("siclo")').count() == 1, 'siclo anche tra le monete')
