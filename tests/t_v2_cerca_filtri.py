"""Bibbia Studio (v2): Cerca con filtri a pillole («Tutta la Bibbia», «Antico Testamento», «Nuovo Testamento», «Libro…»),
risultati raggruppati per libro con conteggio («Genesi · 12») in ordine biblico, gruppi comprimibili al tocco.
Il servizio online (fake, tests/gas_host.js) restituisce per «luce» Giovanni 1,5 (NT) e Salmi 27,1 (AT)."""
import harness
import t_v2 as base
from harness import test, check, eq

v2 = base.v2
SHOTS = harness.ROOT / 'shots'
SHOTS.mkdir(exist_ok=True)


def cerca(env, dev, term='luce'):
    """Apre Cerca, cerca un termine e attende la fine della ricerca online"""
    pg = v2(env, dev)
    pg.click('#tabs [data-sec="cerca"]'); pg.wait_for_selector('#pane .sec-input'); pg.wait_for_timeout(150)
    pg.fill('#pane .sec-input', term); pg.press('#pane .sec-input', 'Enter')
    pg.wait_for_function('()=>/nella Bibbia/.test(document.querySelector("#pane .sec-status").textContent)', timeout=8000)
    return pg

def refs(pg):
    return pg.evaluate('[...document.querySelectorAll("#pane .sec-hits .sec-row .sec-ref")].map(e=>e.textContent)')

def heads(pg):
    return pg.evaluate('[...document.querySelectorAll("#pane .sec-gh")].map(e=>[e.querySelector(".sec-gh-t").textContent, e.getAttribute("aria-expanded")])')

def pills(pg):
    return pg.evaluate('[...document.querySelectorAll("#pane .sec-pill")].map(e=>[e.textContent, e.classList.contains("on"), e.getAttribute("aria-pressed")])')

def wait_refs(pg, expected):
    """Attende che l'elenco dei riferimenti sia quello atteso (la ricerca si rifà in background)"""
    pg.wait_for_function('expected=>JSON.stringify([...document.querySelectorAll("#pane .sec-hits .sec-row .sec-ref")].map(e=>e.textContent))===JSON.stringify(expected)',
                         arg=expected, timeout=8000)

def tap_pill(pg, label):
    pg.evaluate('label=>[...document.querySelectorAll("#pane .sec-pill")].find(e=>e.textContent===label).click()', label)
    pg.wait_for_timeout(120)


@test()
def test_v2_cerca_pillole_ambito_predefinito(env, dev):
    pg = v2(env, dev)
    pg.click('#tabs [data-sec="cerca"]'); pg.wait_for_selector('#pane .sec-pill')
    eq([p[0] for p in pills(pg)], ['Tutta la Bibbia', 'Antico Testamento', 'Nuovo Testamento', 'Libro…'], 'quattro pillole, in quest\'ordine')
    eq([p[1] for p in pills(pg)], [True, False, False, False], 'all\'inizio è attiva solo «Tutta la Bibbia»')
    eq(pg.evaluate('document.querySelector("#pane .sec-scope").getAttribute("role")'), 'group', 'le pillole formano un gruppo')


@test()
def test_v2_cerca_filtro_antico_e_nuovo_testamento(env, dev):
    pg = cerca(env, dev)
    eq(refs(pg), ['Salmi 27:1', 'Giovanni 1:5'], 'tutta la Bibbia: AT e NT')
    tap_pill(pg, 'Antico Testamento')
    wait_refs(pg, ['Salmi 27:1'])
    eq(pills(pg)[1][1], True, 'pillola Antico Testamento attiva')
    eq(pills(pg)[0][1], False, 'pillola Tutta la Bibbia spenta')
    tap_pill(pg, 'Nuovo Testamento')
    wait_refs(pg, ['Giovanni 1:5'])
    eq(pg.evaluate('document.querySelector("#pane .sec-status").textContent.includes("nella Bibbia")'), True, 'stato aggiornato dopo il filtro')
    tap_pill(pg, 'Tutta la Bibbia')
    wait_refs(pg, ['Salmi 27:1', 'Giovanni 1:5'])
    eq(pills(pg)[0][1], True, 'torna Tutta la Bibbia')


@test()
def test_v2_cerca_selettore_libro(env, dev):
    pg = cerca(env, dev)
    tap_pill(pg, 'Libro…')
    pg.wait_for_selector('.panel .sec-books', timeout=5000)
    eq(pg.inner_text('#sheet .sheet-head h2'), 'Libro', 'foglio «Libro»')
    eq(pg.evaluate('document.querySelectorAll(".panel .sec-books .row").length'), 67, 'Tutti i libri più 66 libri')
    eq(pg.evaluate('[...document.querySelectorAll(".panel .sec-books .pk-sep")].map(e=>e.textContent)'), ['Antico Testamento', 'Nuovo Testamento'], 'separatori dei testamenti')
    pg.evaluate('()=>[...document.querySelectorAll(".panel .sec-books .row")].find(e=>e.textContent.trim()==="Giovanni").click()')
    pg.wait_for_timeout(300)
    wait_refs(pg, ['Giovanni 1:5'])
    eq(pills(pg)[3][0], 'Giovanni', 'la pillola porta il nome del libro')
    eq(pills(pg)[3][1], True, 'pillola Libro attiva')
    eq(pills(pg)[0][1], False, 'nessuna pillola di testamento attiva')
    # scegliere di nuovo il libro dal foglio e tornare a tutti i libri
    tap_pill(pg, 'Giovanni')
    pg.wait_for_selector('.panel .sec-books', timeout=5000)
    pg.evaluate('()=>[...document.querySelectorAll(".panel .sec-books .row")].find(e=>e.textContent.trim()==="Tutti i libri").click()')
    pg.wait_for_timeout(300)
    wait_refs(pg, ['Salmi 27:1', 'Giovanni 1:5'])
    eq(pills(pg)[3][0], 'Libro…', 'la pillola torna «Libro…»')


@test()
def test_v2_cerca_libro_e_testamento_il_libro_prevale(env, dev):
    pg = cerca(env, dev)
    tap_pill(pg, 'Antico Testamento')
    wait_refs(pg, ['Salmi 27:1'])
    tap_pill(pg, 'Libro…')
    pg.wait_for_selector('.panel .sec-books', timeout=5000)
    pg.evaluate('()=>[...document.querySelectorAll(".panel .sec-books .row")].find(e=>e.textContent.trim()==="Giovanni").click()')
    pg.wait_for_timeout(300)
    wait_refs(pg, ['Giovanni 1:5'])
    eq(pills(pg)[1][1], False, 'scelto un libro, l\'Antico Testamento si spegne')


@test()
def test_v2_cerca_raggruppamento_con_conteggi(env, dev):
    pg = cerca(env, dev)
    eq(heads(pg), [['Salmi · 1', 'true'], ['Giovanni · 1', 'true']], 'gruppi in ordine biblico, con conteggio')
    eq(pg.evaluate('document.querySelectorAll("#pane .sec-grp").length'), 2, 'due gruppi')
    check('nella Bibbia' in pg.inner_text('#pane .sec-status'), 'il conteggio in alto resta')
    tap_pill(pg, 'Nuovo Testamento')
    wait_refs(pg, ['Giovanni 1:5'])
    eq(heads(pg), [['Giovanni · 1', 'true']], 'con il filtro resta solo il gruppo del libro')


@test()
def test_v2_cerca_gruppo_comprimi_espandi(env, dev):
    pg = cerca(env, dev)
    pg.click('#pane .sec-gh:has-text("Salmi")'); pg.wait_for_timeout(150)
    eq(heads(pg), [['Salmi · 1', 'false'], ['Giovanni · 1', 'true']], 'il gruppo Salmi si comprime')
    eq(refs(pg), ['Giovanni 1:5'], 'le righe del gruppo compresso scompaiono')
    pg.click('#pane .sec-gh:has-text("Salmi")'); pg.wait_for_timeout(150)
    eq(heads(pg), [['Salmi · 1', 'true'], ['Giovanni · 1', 'true']], 'il gruppo Salmi si espande di nuovo')
    eq(refs(pg), ['Salmi 27:1', 'Giovanni 1:5'], 'le righe tornano')
    if dev == 'phone':
        pg.click('#pane .sec-gh:has-text("Salmi")'); pg.wait_for_timeout(200)
        pg.screenshot(path=str(SHOTS / 'cerca-filtri-compresso-telefono.png'))
        pg.click('#pane .sec-gh:has-text("Salmi")'); pg.wait_for_timeout(150)
        pg.screenshot(path=str(SHOTS / 'cerca-filtri-telefono.png'))


@test()
def test_v2_cerca_unita_gruppi_per_libro_pura(env, dev):
    """groupByBook e inScopeOf: ordine biblico, conteggi e ambito, senza rete"""
    pg = v2(env, dev)
    out = pg.evaluate('''async()=>{const m=await import('./sections/cerca.js');
      const g=m.groupByBook([{b:42,c:1,v:5},{b:18,c:27,v:1},{b:42,c:1,v:2},{b:0,c:1,v:1},{b:42,c:2,v:1}]);
      return {nomi: g.map(x=>x.name), conti: g.map(x=>x.items.length), giovanni: g[2].items.map(x=>x.c+'.'+x.v),
        at: [0,38,39,65].map(b=>m.inScopeOf(b,{testament:'ot',book:-1})), nt: [0,38,39].map(b=>m.inScopeOf(b,{testament:'nt',book:-1})),
        libro: [42,41].map(b=>m.inScopeOf(b,{testament:'all',book:42})), tutti: m.inScopeOf(7,{testament:'all',book:-1})}}''')
    eq(out['nomi'], ['Genesi', 'Salmi', 'Giovanni'], 'gruppi in ordine biblico')
    eq(out['conti'], [1, 1, 3], 'conteggi per libro')
    eq(out['giovanni'], ['1.2', '1.5', '2.1'], 'dentro il gruppo: capitolo e versetto')
    eq(out['at'], [True, True, False, False], 'Antico Testamento: Genesi e Malachia sì, Matteo e Apocalisse no')
    eq(out['nt'], [False, False, True], 'Nuovo Testamento: da Matteo in poi')
    eq(out['libro'], [True, False], 'il libro scelto prevale')
    check(out['tutti'], 'senza filtri tutto è dentro')
