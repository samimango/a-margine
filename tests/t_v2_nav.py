"""Bibbia Studio (v2): navigazione e ricerca. Selettore libro dall'alto, libreria con le 66 copertine,
sezione Cerca (parole, frasi, riferimenti, filtri, stato vuoto). Usa il lettore e gli helper di t_v2."""
import harness
import t_v2 as base
from harness import test, check, eq, lsj

v2 = base.v2
ref = base.ref

def picker_open(pg):
    pg.click('#ref'); pg.wait_for_selector('.panel.bottom .pk-book', timeout=5000); pg.wait_for_timeout(250)

def sheet_top(pg):
    return pg.evaluate('(()=>{const p=document.querySelector(".panel");return p?Math.round(p.getBoundingClientRect().top):null})()')


@test()
def test_v2_selettore_si_apre_dall_alto_sul_libro_attuale(env, dev):
    pg = v2(env, dev)
    picker_open(pg)
    check('tall' in pg.evaluate('document.querySelector(".panel").className') and 'bottom' in pg.evaluate('document.querySelector(".panel").className'), 'il foglio sale dal basso, quasi a schermo intero')
    eq(pg.evaluate('document.querySelector(".pk-book.on").dataset.book'), '42', 'Giovanni è il libro attuale')
    eq(pg.get_attribute('.pk-book.on', 'aria-expanded'), 'true', 'il libro attuale è già espanso')
    eq(pg.evaluate('document.querySelectorAll(".pk-chips .chip").length'), 21, 'griglia dei 21 capitoli di Giovanni')
    eq(pg.get_attribute('.pk-chips .chip[aria-current]', 'aria-label'), 'Giovanni 1', 'capitolo corrente evidenziato')
    eq(pg.evaluate('document.querySelector(".pk-sep").textContent'), 'Antico Testamento', 'separatore in ordine canonico')
    eq(pg.evaluate('[...document.querySelectorAll(".pk-sep")].map(e=>e.textContent)'), ['Antico Testamento', 'Nuovo Testamento'], 'due separatori')
    eq(pg.evaluate('document.querySelectorAll(".pk-book").length'), 66, 'sessantasei libri')
    check(pg.evaluate('(()=>{const r=document.querySelector(".pk-book.on").getBoundingClientRect();return r.top>=0&&r.top<innerHeight})()'), 'scorre fino al libro attuale')
    base.shot(pg, 'v2-selettore')


@test()
def test_v2_selettore_espande_e_va_al_capitolo(env, dev):
    pg = v2(env, dev)
    picker_open(pg)
    pg.click('.pk-book[data-book="44"]'); pg.wait_for_timeout(150)      # Romani: si espande, Giovanni si chiude
    eq(pg.get_attribute('.pk-book[data-book="44"]', 'aria-expanded'), 'true', 'Romani espanso')
    eq(pg.evaluate('document.querySelectorAll(".pk-chips .chip").length'), 16, 'capitoli di Romani')
    pg.click('.pk-chips .chip >> text="8"'); pg.wait_for_timeout(350)
    eq(ref(pg), 'Romani 8', 'tocco sul capitolo apre subito il testo')
    check(not pg.is_visible('.panel.bottom'), 'il selettore si chiude')


@test()
def test_v2_selettore_gv_3_va_diretto(env, dev):
    pg = v2(env, dev)
    picker_open(pg)
    pg.fill('.pk-input', 'gv 3'); pg.wait_for_timeout(150)
    eq(pg.inner_text('.pk-go'), 'Vai a Giovanni 3', 'riga di salto diretto')
    pg.press('.pk-input', 'Enter'); pg.wait_for_timeout(350)
    eq(ref(pg), 'Giovanni 3', '«gv 3» apre Giovanni 3')


@test()
def test_v2_selettore_riferimento_con_versetto(env, dev):
    pg = v2(env, dev)
    picker_open(pg)
    pg.fill('.pk-input', 'Giovanni 3,16'); pg.press('.pk-input', 'Enter'); pg.wait_for_timeout(400)
    eq(ref(pg), 'Giovanni 3', '«Giovanni 3,16» apre il capitolo')
    check(pg.evaluate('!!document.querySelector(".chap .v[data-n=\\"16\\"]")'), 'il versetto 16 è nel testo')


@test()
def test_v2_selettore_filtra_mentre_scrivi(env, dev):
    pg = v2(env, dev)
    picker_open(pg)
    pg.fill('.pk-input', 'ro'); pg.wait_for_timeout(120)
    names = pg.evaluate('[...document.querySelectorAll(".pk-book .grow")].map(e=>e.textContent)')
    check(names and all(n.lower().startswith('ro') for n in names), 'solo libri che iniziano per «ro»: ' + str(names))
    pg.fill('.pk-input', 'zzz'); pg.wait_for_timeout(100)
    check('Nessun libro' in pg.inner_text('.pk-list'), 'messaggio se nessun libro')


@test()
def test_v2_libreria_copertine_e_categorie(env, dev):
    pg = v2(env, dev)
    picker_open(pg)
    pg.click('.pk-lib'); pg.wait_for_selector('.lib-tile', timeout=5000); pg.wait_for_timeout(200)
    eq(pg.evaluate('document.querySelectorAll(".lib-tile").length'), 66, '66 copertine')
    eq(pg.evaluate('document.querySelectorAll(".lib-tile .bk-cover").length'), 66, "ogni libro ha la sua copertina tipografica in CSS")
    pg.click('.lib .seg button:has-text("Categorie")'); pg.wait_for_timeout(120)
    eq(pg.evaluate('[...document.querySelectorAll(".lib-sep")].map(e=>e.textContent)'), ['Pentateuco', 'Libri storici', 'Libri poetici', 'Profeti', 'Vangeli e Atti', 'Lettere', 'Apocalisse'], 'sette gruppi')
    eq(pg.evaluate('document.querySelectorAll(".lib-tile").length'), 66, 'ancora 66 libri per categoria')
    base.shot(pg, 'v2-libreria-categorie')
    pg.click('.lib-tile[aria-label="Salmi"]'); pg.wait_for_timeout(350)
    eq(ref(pg), 'Salmi 1', 'tocco su una copertina apre il primo capitolo')


@test()
def test_v2_cerca_parola_e_risultato_apre_il_versetto(env, dev):
    pg = v2(env, dev)
    pg.click('#tabs [data-sec="cerca"]'); pg.wait_for_selector('#pane .sec-input'); pg.wait_for_timeout(150)
    eq(pg.inner_text('#pane .sec-title'), 'Cerca', 'titolo della sezione')
    check('Cerca una parola' in pg.inner_text('#pane .sec-help'), 'stato vuoto: prima riga')
    check('Rm 8,28' in pg.inner_text('#pane .sec-help'), 'stato vuoto: seconda riga con l\'esempio di riferimento')
    pg.fill('#pane .sec-input', 'di prova'); pg.press('#pane .sec-input', 'Enter'); pg.wait_for_timeout(400)
    rows = pg.evaluate('[...document.querySelectorAll("#pane .sec-hits .sec-row")].map(e=>e.querySelector(".sec-ref").textContent)')
    check('Giovanni 1,1' in rows, 'risultato con riferimento: ' + str(rows))   # testo di prova del capitolo
    check(pg.evaluate('!!document.querySelector("#pane .sec-snip mark.hit-mark")'), 'frase con la parola evidenziata')
    # i risultati sono raggruppati per libro (Salmi prima di Giovanni): si tocca il versetto di Giovanni
    pg.click('#pane .sec-hits .sec-row:has(.sec-ref:text-is("Giovanni 1,1"))'); pg.wait_for_timeout(450)
    check(pg.is_visible('#reader') and pg.is_hidden('#pane'), 'il tocco apre il lettore')
    eq(ref(pg), 'Giovanni 1', 'al passo giusto')
    check(pg.evaluate('!!document.querySelector(".chap .v.flash")'), 'versetto evidenziato dopo il salto')
    base.shot(pg, 'v2-cerca-passo')


@test()
def test_v2_cerca_riferimento_vai_a(env, dev):
    pg = v2(env, dev)
    pg.click('#tabs [data-sec="cerca"]'); pg.wait_for_selector('#pane .sec-input')
    pg.fill('#pane .sec-input', 'Rm 8,28'); pg.wait_for_timeout(400)
    eq(pg.inner_text('#pane .sec-goto strong'), 'Vai a Romani 8,28', 'riconosce il riferimento')
    pg.click('#pane .sec-goto'); pg.wait_for_timeout(450)
    eq(ref(pg), 'Romani 8', 'apre il capitolo del riferimento')


@test()
def test_v2_cerca_accenti_e_maiuscole(env, dev):
    pg = v2(env, dev)
    pg.click('#tabs [data-sec="cerca"]'); pg.wait_for_selector('#pane .sec-input')
    pg.fill('#pane .sec-input', 'DI PROVA'); pg.press('#pane .sec-input', 'Enter'); pg.wait_for_timeout(350)
    check(pg.evaluate('[...document.querySelectorAll("#pane .sec-ref")].some(e=>e.textContent==="Giovanni 1,1")'), 'la ricerca ignora maiuscole')
    pg.fill('#pane .sec-input', 'versetto 2 di prova'); pg.press('#pane .sec-input', 'Enter'); pg.wait_for_timeout(350)
    check(pg.evaluate('[...document.querySelectorAll("#pane .sec-ref")].some(e=>e.textContent==="Giovanni 1,2")'), 'ricerca di una frase intera')


@test()
def test_v2_cerca_filtri_avanzati(env, dev):
    pg = v2(env, dev)
    pg.click('#tabs [data-sec="cerca"]'); pg.wait_for_selector('#pane .sec-filter')
    pg.click('#pane .sec-filter'); pg.wait_for_selector('.panel .row.sw', timeout=5000)
    eq(pg.inner_text('#sheet .sheet-head h2'), 'Filtri', 'foglio dei filtri')
    check(pg.evaluate('!!document.querySelector(".panel .row.sw")'), 'interruttore «Anche nelle mie meditazioni»')
    pg.click('.panel .row.sw'); pg.click('.panel button:has-text("Applica")'); pg.wait_for_timeout(250)
    check(pg.evaluate('document.querySelector("#pane .sec-filter").classList.contains("on")'), 'con un filtro attivo il segno si accende')


@test()
def test_v2_cerca_fuoco_sul_contenitore(env, dev):
    pg = v2(env, dev)
    pg.click('#tabs [data-sec="cerca"]'); pg.wait_for_selector('#pane .sec-input'); pg.wait_for_timeout(150)
    pg.click('#pane .sec-input'); pg.wait_for_timeout(150)
    eq(pg.evaluate('getComputedStyle(document.querySelector("#pane .sec-input")).outlineStyle'), 'none', 'nessun rettangolo sul campo')
    check(pg.evaluate('getComputedStyle(document.querySelector("#pane .sec-search")).boxShadow') != 'none', 'fuoco visibile sul contenitore')
    eq(pg.evaluate('getComputedStyle(document.querySelector("#pane .sec-search")).borderRadius'), '10px', 'raggio del contenitore (10px, stile sobrio)')
    if dev == 'phone':
        pg.screenshot(path=str(harness.ROOT / 'demo' / 'cerca-fuoco-telefono.png'))


@test()
def test_cerca_ritorno_mantiene_query(env, dev):
    pg = v2(env, dev)
    pg.click('#tabs [data-sec="cerca"]')
    pg.wait_for_selector('#pane .sec-input')
    pg.fill('#pane .sec-input', 'di prova')
    pg.press('#pane .sec-input', 'Enter')
    pg.click('#tabs [data-sec="home"]')
    pg.wait_for_selector('#pane .hm-title')
    pg.click('#tabs [data-sec="cerca"]')
    pg.wait_for_selector('#pane .sec-input')
    eq(pg.input_value('#pane .sec-input'), 'di prova', 'query conservata tornando a Cerca')
