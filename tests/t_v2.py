"""Bibbia Studio (v2, cartella /v2/): il lettore. Stesso servizio e stessi dati dell'app «A margine», quindi i test verificano anche che i dati scritti dalla v2 li legga la vecchia app e viceversa."""
import harness
from urllib.parse import quote
from harness import test, check, eq, ls, lsj, shot, tab, open_ref, DESK, PHONE, GAS_URL, KEY

# La v2 sta nella cartella /v2/ della copia: il servidore di test serve index.html per le cartelle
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


def start(env, dev, **kw):
    """Apre la v2 sul lettore: all'avvio si apre la Home, quindi si tocca Bibbia (un tocco)"""
    kw.pop('wait', None)
    pg = env.new(dev, wait=None, **kw)
    # un capitolo non raggiungibile (rete assente, niente in cache) mostra l'avviso «.missing», mai testo di esempio
    pg.wait_for_selector('#text .v, #text .missing', state='attached')
    pg.click('#tabs [data-sec="bibbia"]')
    pg.wait_for_selector('#text .v, #text .missing')
    pg.wait_for_timeout(250)
    return pg

def v2(env, dev, storage=None, **kw):
    return start(env, dev, storage=storage, url='/v2/', **kw)

def tap_verse(pg, n):
    """Tocco al centro del primo rettangolo del versetto n (i versetti vanno a capo)"""
    pg.evaluate('n=>document.querySelector(`.v[data-n="${n}"]`).scrollIntoView({block:"center"})', n)
    pg.wait_for_timeout(120)
    x, y = pg.evaluate('n=>{const b=document.querySelector(`.v[data-n="${n}"]`).getClientRects()[0];return [b.left+Math.min(b.width/2,40),b.top+b.height/2]}', n)
    pg.mouse.click(x, y); pg.wait_for_timeout(150)

def selected(pg): return pg.evaluate('[...document.querySelectorAll(".v.sel")].map(e=>Number(e.dataset.n))')
def ref(pg): return pg.inner_text('#ref-txt')
def until(pg, expr, timeout=4000):
    """Attende che l'espressione JavaScript diventi vera (controllando ogni 30 ms; la CSP vieta le stringhe da valutare)"""
    import time
    end = time.time() + timeout / 1000
    while not pg.evaluate(expr):
        if time.time() > end: raise AssertionError('scaduto in attesa di: ' + expr)
        pg.wait_for_timeout(30)

def settle(pg):
    """Attende la fine di tutte le transizioni e animazioni (niente attese fisse)"""
    until(pg, 'document.getAnimations().every(a => a.playState !== "running")')

def close_sheet(pg):
    """Chiude il foglio con Esc e attende che sia nascosto"""
    pg.keyboard.press('Escape')
    until(pg, 'document.getElementById("sheet").hidden', timeout=4000)
    settle(pg)

def keys(pg, prefix): return pg.evaluate('p=>Object.keys(localStorage).filter(k=>k.startsWith(p))', prefix)


@test()
def test_v2_lettura_base(env, dev):
    pg = v2(env, dev)
    eq(ref(pg), 'Giovanni 1', 'riferimento di partenza')
    check(pg.evaluate('document.querySelectorAll("#text .v").length') >= 2, 'versetti resi')
    check(pg.evaluate('!!document.querySelector("#text .chap-head .bk") && !!document.querySelector("#text .cap")'), 'intestazione del capitolo e capolettera')
    check(pg.evaluate('getComputedStyle(document.querySelector("#text .txt")).fontFamily').lower().find('iowan') >= 0, 'carattere del testo')
    shot(pg, 'v2-lettura')


@test()
def test_v2_colore_meditazione_segnalibro_e_vecchia_app(env, dev):
    pg = v2(env, dev)
    tap_verse(pg, 1); tap_verse(pg, 2)
    eq(selected(pg), [1, 2], 'due versetti selezionati')
    check(pg.is_visible('#actions'), 'barra azioni visibile')
    pg.click('#dots .dot.k1')            # i colori sono già in vista; colore 2 («Blu»)
    pg.wait_for_timeout(150)
    eq(lsj(pg, 'margine.nota.42.1.1', {}).get('color'), 1, 'colore salvato con la chiave della vecchia app')
    eq(lsj(pg, 'margine.nota.42.1.2', {}).get('color'), 1, 'colore del secondo versetto')
    # meditazione sul selezionato
    pg.click('#act-med'); pg.wait_for_selector('#editor:not([hidden])')
    pg.fill('#ed-text', 'Meditazione scritta dalla v2')
    pg.wait_for_timeout(120)
    pg.click('#ed-done'); pg.wait_for_timeout(120)
    med = keys(pg, 'margine.nota.42.1.1.2.')
    check(len(med) == 1, 'meditazione salvata con la chiave di sempre: ' + str(med))
    eq(lsj(pg, med[0]).get('note'), 'Meditazione scritta dalla v2', 'testo della meditazione')
    # segnalibro su due versetti
    pg.click('#act-altro'); pg.click('#act-more #act-bm'); pg.wait_for_timeout(120)   # segnalibro dal pannello «Altro»
    bm = lsj(pg, 'margine.bm', [])
    check(any(m[:3] == [42, 1, 1] for m in bm) and any(m[:3] == [42, 1, 2] for m in bm), 'segnalibri salvati: ' + str(bm))
    shot(pg, 'v2-azioni')
    # la vecchia app legge gli stessi dati
    pg.goto('http://localhost/'); pg.wait_for_selector('#greet'); pg.wait_for_timeout(400)
    open_ref(pg, 42, 1, 1)                                   # la vecchia app: lettore di Giovanni 1
    eq(pg.evaluate('document.getElementById("v1")?.dataset.c'), '2', 'la vecchia app mostra il colore')
    old = pg.evaluate('''async()=>{const n=await import('/js/core/notes.js'); return {notes:n.noteIds(), bm:n.bookmarks().map(m=>m.slice(0,3).join('.')), col:n.record('42.1.1').color}}''')
    check(any(x.startswith('42.1.1.2.') for x in old['notes']), 'la vecchia app vede la meditazione: ' + str(old))
    check('42.1.1' in old['bm'], 'la vecchia app vede il segnalibro')
    eq(old['col'], 1, 'colore letto dalla vecchia app')


@test()
def test_v2_dati_della_vecchia_app(env, dev):
    """Dati scritti dalla vecchia app (chiavi margine.*): la v2 li mostra"""
    storage = {'margine.nota.42.1.3': '{"color":3,"t":1}', 'margine.nota.42.1.4.4.aaaa-1': '{"note":"Nota vecchia"}',
               'margine.bm': '[[42,1,5,1700000000000]]', 'margine.pos': '[42,1,3]'}
    pg = v2(env, dev, storage=storage)
    eq(pg.evaluate('document.querySelector(".v[data-n=\\"3\\"]").classList.contains("k3")'), True, 'colore della vecchia app')
    tap_verse(pg, 4)
    pg.click('#actions .grab-btn'); pg.wait_for_timeout(120)
    check(pg.is_visible('#act-more'), 'pannello espanso')
    check('Nota vecchia' in pg.inner_text('#act-more'), 'meditazione della vecchia app nel pannello')


@test()
def test_v2_selezione_non_contigua_e_chiusura(env, dev):
    pg = v2(env, dev)
    tap_verse(pg, 2); tap_verse(pg, 5)
    eq(selected(pg), [2, 5], 'selezione non contigua')
    tap_verse(pg, 2)
    eq(selected(pg), [5], 'un tocco tolge il versetto')
    pg.click('#text .chap-head'); pg.wait_for_timeout(150)     # tocco sul testo fuori dai versetti: chiude la barra
    eq(selected(pg), [], 'tocco fuori chiude la selezione')
    check(not pg.is_visible('#actions'), 'barra azioni nascosta')


@test()
def test_v2_aspetto_tema_modalita(env, dev):
    pg = v2(env, dev)
    pg.click('#btn-aa'); settle(pg)
    pg.click('.panel .seg button:has-text("Seppia")'); pg.wait_for_timeout(100)
    eq(pg.evaluate('document.documentElement.dataset.theme'), 'paper', 'tema seppia')
    eq(ls(pg, 'margine.theme'), 'paper', 'tema salvato nella chiave condivisa')
    pg.click('.panel .seg button:has-text("Scuro")'); pg.wait_for_timeout(60)
    eq(ls(pg, 'margine.theme'), 'dark', 'tema scuro')
    pg.click('.panel .seg button:has-text("Studio")'); pg.wait_for_timeout(60)
    check(pg.evaluate('document.body.classList.contains("mode-studio")'), 'modalità studio')
    eq(ls(pg, 'margine.v2.mode'), 'studio', 'modalità salvata')
    shot(pg, 'v2-aa')
    close_sheet(pg)
    check(pg.evaluate('document.getElementById("sheet").hidden'), 'foglio chiuso con Esc')


@test()
def test_v2_barre_allo_scorrimento(env, dev):
    pg = v2(env, dev, storage={'margine.pos': '[18,119,1]'})   # Salmo 119: 176 versetti
    pg.wait_for_timeout(300)
    pg.evaluate('window.scrollTo(0, 900)'); pg.wait_for_timeout(350)
    check(pg.evaluate('document.body.classList.contains("bars-off")'), 'barre nascoste scorrendo in basso')
    pg.evaluate('window.scrollBy(0, -300)'); pg.wait_for_timeout(350)
    check(not pg.evaluate('document.body.classList.contains("bars-off")'), 'barre tornano scorrendo in alto')


@test()
def test_v2_capitoli_continui(env, dev):
    pg = v2(env, dev, storage={'margine.v2.cont': '1', 'margine.pos': '[42,1,1]'})
    check(pg.evaluate('document.querySelectorAll(".chap").length') >= 1, 'parte con il capitolo di partenza')
    pg.evaluate('window.scrollTo(0, document.body.scrollHeight)'); pg.wait_for_timeout(900)
    cs = pg.evaluate('[...document.querySelectorAll(".chap")].map(s=>s.dataset.c)')
    eq(cs[:2], ['1', '2'], 'il capitolo seguente è stato aggiunto sotto con la sua intestazione')


@test()
def test_v2_ripristino_posizione(env, dev):
    pg = v2(env, dev, storage={'margine.pos': '[39,2,15]'})
    eq(ref(pg), 'Matteo 2', 'ripristina il capitolo')
    top = pg.evaluate('document.querySelector(".v[data-n=\\"15\\"]").getBoundingClientRect().top')
    check(-20 < top < 260, 'il versetto 15 è in vista: ' + str(top))


@test()
def test_v2_riferimenti_e_torna(env, dev):
    pg = v2(env, dev, storage={'margine.v2.mode': 'rif', 'margine.pos': '[42,1,1]'})
    pg.wait_for_selector('#text .xr', timeout=8000)
    pg.click('#text .xr'); pg.wait_for_selector('.panel .row', timeout=5000)
    pg.click('.panel .row >> nth=0'); pg.wait_for_timeout(500)
    check(pg.is_visible('#back'), 'pulsante Torna visibile')
    check(ref(pg) != 'Giovanni 1', 'siamo andati al riferimento: ' + ref(pg))
    pg.click('#back'); pg.wait_for_timeout(500)
    eq(ref(pg), 'Giovanni 1', 'Torna riporta al punto di partenza')


@test()
def test_v2_parole_luoghi(env, dev):
    pg = v2(env, dev, storage={'margine.parole.luoghi': '1'})
    pg.wait_for_timeout(200)
    got = pg.evaluate('''async()=>{const p=await import('/v2/parole.js'); await p.ensure(); return p.segments('Andò a Gerusalemme.').map(x=>typeof x==='string'?x:x.type)}''')
    check('luoghi' in got, 'Gerusalemme riconosciuta come luogo: ' + str(got))


@test()
def test_v2_editor_salva_e_riapre(env, dev):
    pg = v2(env, dev)
    tap_verse(pg, 6)
    pg.click('#act-med'); pg.wait_for_selector('#editor:not([hidden])')
    pg.fill('#ed-text', 'Prima versione'); pg.wait_for_timeout(100)
    pg.click('#ed-done'); pg.wait_for_timeout(120)
    pg.click('#act-med'); pg.wait_for_selector('#editor:not([hidden])')
    eq(pg.input_value('#ed-text'), 'Prima versione', 'la meditazione si riapre col testo salvato')
    pg.click('#ed-done')


# ---- Collegamento a Google (come l'app «A margine») ----
OLD_LINK = 'https://samimango.github.io/a-margine/#setup=' + quote(GAS_URL + '|' + KEY)

@test()
def test_v2_collega_da_link_setup(env, dev):
    """Link «#setup=» della vecchia app: salvato, indirizzo ripulito, capitolo dal servizio"""
    pg = start(env, dev, configured=False, url='/v2/' + OLD_LINK[OLD_LINK.index('#'):], wait='#text .v')
    check(ls(pg, 'margine.api') is not None, 'configurazione salvata dal link')
    eq(lsj(pg, 'margine.api', {}).get('key'), KEY, 'chiave salvata come nella vecchia app')
    eq(pg.evaluate('location.hash'), '', 'l’indirizzo è ripulito')
    check(pg.is_hidden('#conn'), 'la riga «Non collegato» non c’è più')
    check(len(pg.srv.chapters()) >= 1, 'il capitolo è stato letto dal servizio')


@test()
def test_v2_collega_incolla_link(env, dev):
    pg = start(env, dev, configured=False, url='/v2/', wait='#text .v')
    check(pg.is_visible('#conn'), 'riga «Non collegato a Google» in cima')
    pg.click('#conn'); pg.wait_for_selector('.panel input[aria-label="Link di collegamento"]')
    pg.fill('.panel input[aria-label="Link di collegamento"]', OLD_LINK)
    pg.click('.panel button:has-text("Collega")')
    pg.wait_for_selector('#conn', state='hidden', timeout=8000)
    eq(lsj(pg, 'margine.api', {}).get('url'), GAS_URL, 'indirizzo salvato')
    pg.wait_for_timeout(300)
    check(pg.evaluate('document.getElementById("sheet").hidden'), 'foglio chiuso dopo il collegamento')
    check(KEY not in pg.evaluate('document.body.innerText'), 'la chiave non compare sullo schermo')
    check(len(pg.srv.chapters()) >= 1, 'capitolo ricaricato dal servizio')


@test()
def test_v2_collega_campi_separati_e_chiave_errata(env, dev):
    pg = start(env, dev, configured=False, url='/v2/', wait='#text .v')
    pg.click('#conn'); pg.wait_for_selector('.panel input[aria-label="Chiave"]')
    pg.fill('.panel input[aria-label="Indirizzo del Web App"]', GAS_URL)
    pg.fill('.panel input[aria-label="Chiave"]', 'chiave-sbagliata-000')
    pg.click('.panel button:has-text("Collega")')
    pg.wait_for_selector('.panel [role=status]:has-text("La chiave non è accettata")', timeout=8000)
    check(not ls(pg, 'margine.api'), 'con la chiave sbagliata non si salva')
    check(pg.is_visible('#conn'), 'resta non collegato')
    pg.fill('.panel input[aria-label="Chiave"]', KEY)
    pg.click('.panel button:has-text("Collega")')
    pg.wait_for_selector('#conn', state='hidden', timeout=8000)
    eq(lsj(pg, 'margine.api', {}).get('key'), KEY, 'con la chiave giusta si salva')


@test()
def test_v2_collega_link_non_valido(env, dev):
    pg = start(env, dev, configured=False, url='/v2/', wait='#text .v')
    pg.click('#conn'); pg.wait_for_selector('.panel input[aria-label="Link di collegamento"]')
    pg.fill('.panel input[aria-label="Link di collegamento"]', 'https://example.com/pagina')
    pg.click('.panel button:has-text("Collega")')
    pg.wait_for_selector('.panel [role=status]:has-text("Il link non sembra valido")', timeout=3000)
    check(not ls(pg, 'margine.api'), 'nulla salvato')


@test()
def test_v2_account_google_nel_foglio_aa(env, dev):
    pg = start(env, dev, configured=False, url='/v2/', wait='#text .v')
    pg.click('#btn-aa'); settle(pg)
    pg.click('.panel .row:has-text("Account Google")'); settle(pg)
    eq(pg.inner_text('#sheet .sheet-head h2'), 'Collega Google', 'dal foglio Aa si apre «Collega Google»')
    pg.keyboard.press('Escape')


# ---- Barra delle sezioni ----
@test()
def test_v2_barra_sezioni(env, dev):
    pg = v2(env, dev)
    eq(pg.evaluate('document.querySelectorAll("#tabs [data-sec]").length'), 5, 'cinque sezioni')
    eq(pg.evaluate('[...document.querySelectorAll("#tabs .tl")].map(e=>e.textContent)'), ['Home', 'Bibbia', 'Cerca', 'Quaderno', 'Studio'], 'etichette')
    eq(pg.evaluate('document.querySelector("#tabs [aria-current]").dataset.sec'), 'bibbia', 'Bibbia attiva')
    eq(pg.evaluate('getComputedStyle(document.querySelector("#tabs .ti svg")).width'), '25px' if dev == 'phone' else '22px', 'icone di linea')
    check(pg.is_visible('#tabs') and pg.is_visible('#reader'), 'lettore con barra visibile')
    pg.click('#tabs [data-sec="quaderno"]'); pg.wait_for_timeout(120)
    pg.wait_for_selector('#pane .sec-title'); 
    eq(pg.inner_text('#pane .sec-title'), 'Quaderno', 'titolo grande della sezione')
    check(pg.is_visible('#pane') and pg.is_hidden('#reader'), 'la sezione Quaderno è costruita (fase 3)')
    check(pg.is_hidden('#reader') and pg.is_hidden('#turn'), 'il lettore non si vede')
    eq(pg.evaluate('document.querySelector("#tabs [aria-current]").dataset.sec'), 'quaderno', 'voce attiva')
    pg.click('#tabs [data-sec="bibbia"]'); pg.wait_for_timeout(120)
    eq(ref(pg), 'Giovanni 1', 'tornando in Bibbia si riapre il lettore')
    check(pg.is_visible('#reader') and pg.is_hidden('#pane'), 'lettore visibile')


@test()
def test_v2_barra_sezioni_si_nasconde(env, dev):
    pg = v2(env, dev, storage={'margine.pos': '[18,119,1]'})
    pg.wait_for_timeout(300)
    pg.evaluate('window.scrollTo(0, 900)'); pg.wait_for_timeout(350)
    if dev == 'phone':
        check(pg.evaluate('document.body.classList.contains("bars-off")'), 'telefono: barre nascoste')
        check(pg.evaluate('getComputedStyle(document.getElementById("tabs")).transform') != 'none', 'telefono: barra sezioni nascosta')
        pg.evaluate('window.scrollBy(0, -300)'); pg.wait_for_timeout(350)
        eq(pg.evaluate('getComputedStyle(document.getElementById("tabs")).transform'), 'none', 'telefono: torna scorrendo in alto')
    else:
        check(pg.evaluate('getComputedStyle(document.getElementById("tabs")).transform') == 'none', 'PC: la colonna resta fissa')


@test()
def test_v2_selezione_barra_azioni_a_colonne(env, dev):
    pg = v2(env, dev)
    tap_verse(pg, 1)
    check(pg.is_visible('#actions'), 'barra azioni')
    check(pg.is_hidden('#tabs'), 'la barra delle sezioni lascia il posto alla selezione')
    eq(pg.inner_text('#act-med').strip().split('\n')[-1], 'Nota', 'etichetta «Nota»')
    widths = pg.evaluate('[...document.querySelectorAll(".act-row .act")].map(e=>e.getBoundingClientRect().width)')
    check(len(widths) == 3 and max(widths) - min(widths) < 1.5, 'tre colonne uguali: ' + str(widths))


# ---- PC e allineamento ----
@test('desk')
def test_v2_layout_pc(env, dev):
    pg = v2(env, dev)
    w = pg.evaluate('document.getElementById("text").getBoundingClientRect().width')
    check(500 <= w <= 700, 'colonna di lettura centrata e stretta: ' + str(w))
    eq(pg.evaluate('getComputedStyle(document.querySelector("#text .txt")).fontSize'), '21px', 'testo più grande su PC')
    eq(pg.evaluate('getComputedStyle(document.querySelector("#text .txt")).textAlign'), 'left', 'testo allineato a sinistra')
    eq(pg.evaluate('document.getElementById("tabs").getBoundingClientRect().width'), 220, 'sezioni a sinistra, 220 px')
    eq(pg.evaluate('getComputedStyle(document.getElementById("tabs")).position'), 'fixed', 'colonna fissa')
    check(pg.evaluate('(()=>{const a=document.querySelector(".bar-in").getBoundingClientRect(), t=document.getElementById("text").getBoundingClientRect(); return Math.abs(a.left-t.left)<1 && Math.abs(a.right-t.right)<1})()'), 'barra alta allineata alla colonna')
    check(pg.evaluate('(()=>{const t=document.getElementById("text"); return getComputedStyle(t).backgroundColor !== getComputedStyle(document.body).backgroundColor})()'), 'fondo diverso fuori dalla colonna')
    check(pg.evaluate('(()=>{const t=document.getElementById("text").getBoundingClientRect(), p=document.getElementById("btn-prev").getBoundingClientRect(), n=document.getElementById("btn-next").getBoundingClientRect(); return p.right<=t.left && n.left>=t.right})()'), 'capitoli come frecce ai lati')
    pg.click('#btn-aa'); settle(pg)
    pw = pg.evaluate('document.querySelector(".panel").getBoundingClientRect().width')
    check(pw <= 421, 'foglio Aa centrato, max 420 px: ' + str(pw))
    close_sheet(pg)


@test()
def test_v2_giustificato_nel_foglio_aa(env, dev):
    pg = v2(env, dev)
    pg.click('#btn-aa'); settle(pg)
    pg.click('.panel .seg button:has-text("Giustificato")'); pg.wait_for_timeout(100)
    eq(ls(pg, 'margine.v2.just'), '1', 'opzione salvata')
    eq(pg.evaluate('getComputedStyle(document.querySelector("#text .txt")).textAlign'), 'justify', 'testo giustificato')
    pg.keyboard.press('Escape')


@test()
def test_v2_icona_home_e_manifest(env, dev):
    """Icona per la Home (iPhone e Android): manifest della v2 con icone 180/192/512 raggiungibili"""
    pg = v2(env, dev)
    info = pg.evaluate('''async()=>{
      const m = await (await fetch('manifest.webmanifest', {cache: 'no-store'})).json();
      const ok = await Promise.all(m.icons.map(i => fetch(i.src, {cache: 'no-store'}).then(r => r.ok)));
      return {name: m.name, short: m.short_name, start: m.start_url, scope: m.scope, display: m.display, sizes: m.icons.map(i => i.sizes), ok,
              link: !!document.querySelector('link[rel="manifest"]'), apple: !!document.querySelector('link[rel="apple-touch-icon"][sizes="180x180"]'),
              appTitle: document.querySelector('meta[name="apple-mobile-web-app-title"]').content};
    }''')
    eq(info['name'], 'Bibbia Studio β', 'nome'); eq(info['short'], 'Studio β', 'nome sulla Home')
    eq(info['display'], 'standalone', 'a schermo intero'); eq(info['scope'], './', 'ambito')
    eq(info['sizes'], ['192x192', '512x512', '180x180'], 'icone')
    check(all(info['ok']), 'icone raggiungibili: ' + str(info['ok']))
    check(info['link'] and info['apple'], 'link manifest e apple-touch-icon nella pagina')
    eq(info['appTitle'], 'Studio β', 'titolo sulla Home iPhone')


# ---- Parole spiegate, pulsanti del capitolo, barra alta in standalone ----
EZ4 = {'margine.pos': '[25,4,1]', 'margine.v2.trans': 'riv27'}      # Ezechiele 4 nella Riveduta 1927 (testo vero nei dati dell'app)

@test()
def test_v2_parole_sottolineate_in_ogni_modalita(env, dev):
    pg = v2(env, dev, storage={**EZ4, 'margine.v2.mode': 'lettura'})
    words = pg.evaluate('[...document.querySelectorAll("#text .pw")].map(e=>e.textContent)')
    check('sicli' in words and 'hin' in words, 'sicli e hin riconosciuti in Lettura: ' + str(words))
    eq(pg.evaluate('getComputedStyle(document.querySelector("#text .pw")).textDecorationLine'), 'underline', 'sottolineatura in Lettura')
    pg.click('#text .pw:has-text("hin")'); pg.wait_for_timeout(300)
    check(pg.evaluate('!document.getElementById("sheet").hidden && document.querySelector("#sheet h2").textContent') == 'hin', 'tocco sulla parola apre la scheda in Lettura')
    close_sheet(pg)
    # interruttori spenti: nessuna parola in nessuna modalità
    pg2 = v2(env, dev, storage={**EZ4, 'margine.v2.mode': 'studio', 'margine.parole.misure': '0', 'margine.parole.monete': '0'})
    eq(pg2.evaluate('document.querySelectorAll("#text .pw").length'), 0, 'con Misure e Monete spenti non ci sono parole')

@test()
def test_v2_parole_riferimenti_per_modalita(env, dev):
    pg = v2(env, dev, storage={**EZ4, 'margine.v2.mode': 'lettura'})
    check(pg.evaluate('!document.querySelector("#text .xr") || getComputedStyle(document.querySelector("#text .xr")).display === "none"'), 'Lettura nasconde i riferimenti incrociati')
    pg.evaluate('document.body.dataset.mode = "rif"; document.body.className = "mode-rif"')
    check(pg.evaluate('!document.querySelector("#text .mn") || getComputedStyle(document.querySelector("#text .mn")).display === "none"'), 'Riferimenti nasconde i segni delle meditazioni')
    eq(pg.evaluate('getComputedStyle(document.querySelector("#text .pw")).textDecorationLine'), 'underline', 'in Riferimenti le parole restano sottolineate')

@test()
def test_v2_parole_forme_accento_plurale(env, dev):
    pg = v2(env, dev, storage=EZ4)
    res = pg.evaluate('''async () => {
      const p = await import('/v2/parole.js'); await p.ensure();
      const txt = 'del peso di venti sicli per giorno; la sesta parte d’un hin. Un Siclo e l’hin, la beka e il bekà.';
      return p.segments(txt).filter(x => typeof x !== 'string').map(x => x.t + ':' + x.type);
    }''')
    check('sicli:monete' in res and 'hin:misure' in res and 'Siclo:monete' in res, 'sicli, siclo maiuscolo e d’un hin: ' + str(res))
    check('beka:monete' in res and 'bekà:monete' in res, 'beka senza accento e bekà con accento: ' + str(res))

@test()
def test_v2_barre_nascoste_nascondono_anche_i_capitoli(env, dev):
    pg = v2(env, dev, storage=EZ4)
    pg.evaluate('window.scrollTo(0, 900)'); pg.wait_for_timeout(400)
    eq(pg.evaluate('document.body.classList.contains("bars-off")'), True, 'barre nascoste dopo lo scorrimento')
    eq(pg.evaluate('getComputedStyle(document.getElementById("btn-prev")).visibility'), 'hidden', 'Precedente nascosto con le barre')
    eq(pg.evaluate('getComputedStyle(document.getElementById("btn-next")).visibility'), 'hidden', 'Successivo nascosto con le barre')
    pg.evaluate('window.scrollTo(0, 500)'); pg.wait_for_timeout(400)
    eq(pg.evaluate('getComputedStyle(document.getElementById("btn-next")).visibility'), 'visible', 'tornano con le barre')
    if dev == 'phone':
        check(pg.evaluate('parseFloat(getComputedStyle(document.getElementById("reader")).paddingBottom) >= 115'), 'spazio in fondo al testo sopra barra sezioni e pulsanti')
        pg.evaluate('window.scrollTo(0, 0)'); pg.wait_for_timeout(300)
        eq(pg.evaluate('getComputedStyle(document.getElementById("btn-prev")).height'), '44px', 'pulsanti di 44 px (bersaglio minimo)')


@test('phone')
def test_v2_foglio_si_trascina_e_chiude(env, dev):
    pg = v2(env, dev)
    pg.click('#btn-aa'); settle(pg)
    check(pg.is_visible('.panel.bottom'), 'foglio Aa aperto')
    gx, gy = pg.evaluate('(() => { const r = document.querySelector(".sheet-grab").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()')
    h = pg.evaluate('document.querySelector(".panel").offsetHeight')
    # tiro corto (meno del 30%): il foglio rimbalza e resta aperto, senza residui di trascinamento
    pg.mouse.move(gx, gy); pg.mouse.down()
    for i in range(1, 7): pg.mouse.move(gx, gy + i * 5)
    pg.mouse.up(); settle(pg)
    check(not pg.evaluate('document.getElementById("sheet").hidden'), 'tiro corto: il foglio resta aperto')
    eq(pg.evaluate('document.querySelector(".panel").style.transform'), '', 'nessun residuo di trascinamento')
    # oltre il 30% dell'altezza: il foglio segue il dito e si chiude
    pg.mouse.move(gx, gy); pg.mouse.down()
    for i in range(1, 21): pg.mouse.move(gx, gy + i * (h * 0.5 / 20))
    pg.mouse.up()
    until(pg, 'document.getElementById("sheet").hidden', timeout=4000); settle(pg)
    check(pg.evaluate('document.getElementById("sheet").hidden'), 'trascinato oltre il 30%: il foglio si chiude')


@test('phone')
def test_v2_swipe_capitolo_con_il_dito(env, dev):
    pg = v2(env, dev)
    eq(ref(pg), 'Giovanni 1', 'partenza')
    x, y = pg.evaluate('(() => { const r = document.getElementById("text").getBoundingClientRect(); return [r.left + r.width * 0.8, r.top + 200]; })()')
    pg.mouse.move(x, y); pg.mouse.down()                      # verso sinistra: capitolo successivo
    for i in range(1, 16): pg.mouse.move(x - i * 12, y)
    pg.mouse.up()
    until(pg, 'document.getElementById("ref-txt").textContent === "Giovanni 2"', timeout=4000); settle(pg)
    eq(ref(pg), 'Giovanni 2', 'swipe a sinistra: capitolo successivo')
    x, y = pg.evaluate('(() => { const r = document.getElementById("text").getBoundingClientRect(); return [r.left + r.width * 0.2, r.top + 200]; })()')
    pg.mouse.move(x, y); pg.mouse.down()                      # verso destra: torna al precedente
    for i in range(1, 16): pg.mouse.move(x + i * 12, y)
    pg.mouse.up()
    until(pg, 'document.getElementById("ref-txt").textContent === "Giovanni 1"', timeout=4000); settle(pg)
    eq(ref(pg), 'Giovanni 1', 'swipe a destra: capitolo precedente')
    eq(pg.evaluate('getComputedStyle(document.getElementById("text")).transform'), 'none', 'il testo torna nella posizione normale')


@test('phone')
def test_v2_studio_push_e_bordo_sinistro(env, dev):
    pg = v2(env, dev)
    pg.click('#tabs [data-sec="studio"]'); pg.wait_for_selector('#pane .st-li'); settle(pg)
    pg.click('#pane .st-li >> nth=0'); pg.wait_for_selector('#pane .st-back')
    check(pg.evaluate('document.querySelector("#pane .st-body").classList.contains("st-enter-forward")'), 'la scheda entra con lo scorrimento in avanti')
    settle(pg)
    pg.mouse.move(6, 400); pg.mouse.down()                    # bordo sinistro verso destra: indietro
    for i in range(1, 21): pg.mouse.move(6 + i * 12, 400)
    pg.mouse.up()
    until(pg, '!document.querySelector("#pane .st-back")', timeout=4000); settle(pg)
    check(pg.evaluate('!document.querySelector("#pane .st-back")'), 'il bordo sinistro riporta all elenco')


@test('phone')
def test_v2_sezione_ricorda_lo_scorrimento(env, dev):
    pg = v2(env, dev)
    pg.click('#tabs [data-sec="home"]'); pg.wait_for_selector('#pane .hm-title'); settle(pg)   # la Home è la pagina lunga (l'elenco di Studio ora può stare tutto nello schermo)
    pg.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)')
    y = pg.evaluate('Math.round(window.scrollY)')
    check(y > 0, 'elenco scorso in fondo: ' + str(y))
    pg.click('#tabs [data-sec="cerca"]'); pg.wait_for_selector('#pane'); settle(pg)
    pg.click('#tabs [data-sec="home"]'); settle(pg)
    eq(pg.evaluate('Math.round(window.scrollY)'), y, 'tornando alla Home la posizione è quella di prima')
