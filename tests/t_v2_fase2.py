"""Bibbia Studio (v2) · Fase 2: scrittura, Home, lettore, Studio e mappe, capitolo non raggiungibile.
Verificano il comportamento (conferma di eliminazione, niente testo di esempio offline, crediti della mappa, bersagli >= 44 px)."""
import json
import harness
import t_v2 as base
from harness import test, check, eq, lsj, ls

v2 = base.v2
NOTE = 'margine.nota.42.1.1.1.aaaa-1'


def open_editor_from_quaderno(pg, row=0):
    pg.click('#tabs [data-sec="quaderno"]'); pg.wait_for_selector('#pane .q-row')
    pg.locator('#pane .q-row').nth(row).click(); pg.wait_for_selector('#editor:not([hidden])'); pg.wait_for_timeout(300)


def stored(pg, key=NOTE): return lsj(pg, key, None)


# ---------- A) scrittura ----------
@test('phone')
def test_f2_editor_svuotare_e_fine_chiede_conferma(env, dev):
    pg = v2(env, dev, storage={NOTE: json.dumps({'note': 'Testo da non perdere', 't': 1700000000000})})
    open_editor_from_quaderno(pg)
    pg.fill('#ed-text', ''); pg.wait_for_timeout(150)
    eq(stored(pg)['note'], 'Testo da non perdere', 'svuotando il campo il testo salvato non sparisce in silenzio')
    pg.click('#ed-done'); pg.wait_for_selector('.dlg')
    check('Elimina questa meditazione?' in pg.inner_text('.dlg'), 'domanda di conferma')
    pg.click('.dlg-no'); pg.wait_for_timeout(150)
    check(pg.is_visible('#editor'), 'Annulla lascia l\'editor aperto')
    eq(stored(pg)['note'], 'Testo da non perdere', 'dopo Annulla il testo c\'è ancora')
    pg.fill('#ed-text', ''); pg.wait_for_timeout(120)
    pg.click('#ed-done'); pg.wait_for_selector('.dlg'); pg.click('.dlg-yes'); pg.wait_for_timeout(250)
    check(pg.is_hidden('#editor'), 'editor chiuso')
    check(stored(pg) is None, 'dopo la conferma la meditazione è eliminata')


@test('phone')
def test_f2_editor_menu_copia_ed_elimina_con_conferma(env, dev):
    pg = v2(env, dev, storage={NOTE: json.dumps({'note': 'Titolo\nCorpo del testo', 't': 1700000000000})})
    open_editor_from_quaderno(pg)
    pg.click('.ed-more'); check(pg.is_visible('.ed-menu'), 'menu «…» aperto')
    check('Copia testo' in pg.inner_text('.ed-menu') and 'Elimina' in pg.inner_text('.ed-menu'), 'voci Copia testo ed Elimina')
    pg.click('.ed-menu button:has-text("Copia testo")'); pg.wait_for_timeout(200)
    eq(pg.evaluate('navigator.clipboard.readText()'), 'Titolo\nCorpo del testo', 'testo copiato')
    pg.click('.ed-more'); pg.click('.ed-menu .del'); pg.wait_for_selector('.dlg')
    pg.click('.dlg-no'); pg.wait_for_timeout(120)
    check(stored(pg) is not None, 'Annulla: niente è stato eliminato')
    pg.click('.ed-more'); pg.click('.ed-menu .del'); pg.wait_for_selector('.dlg'); pg.click('.dlg-yes'); pg.wait_for_timeout(250)
    check(stored(pg) is None and pg.is_hidden('#editor'), 'Elimina dopo conferma')


@test('phone')
def test_f2_editor_intestazione_citazione_stato_e_contatore(env, dev):
    pg = v2(env, dev, storage={NOTE: json.dumps({'note': 'Ciao', 't': 1700000000000})})
    open_editor_from_quaderno(pg)
    eq(pg.inner_text('#ed-ref'), 'Giovanni 1,1', 'riferimento in intestazione')
    check(pg.is_visible('.ed-status') and pg.inner_text('.ed-status') == 'Salvato', 'stato «Salvato» discreto')
    check(pg.is_visible('.ed-count') and 'KB di 8' in pg.inner_text('.ed-count'), 'contatore sempre visibile')
    pg.fill('#ed-text', 'Ciao mondo'); pg.wait_for_timeout(120)
    check(pg.is_visible('.ed-fmt'), 'barra di formattazione visibile')
    for lab in ('Grassetto', 'Corsivo', 'Elenco', 'Citazione', 'Annulla'):
        box = pg.locator(f'.ed-fmt [aria-label="{lab}"]').bounding_box()
        check(box['width'] >= 44 and box['height'] >= 44, f'{lab}: bersaglio {box}')


@test('phone')
def test_f2_editor_incolla_oltre_il_limite_messaggio_corretto(env, dev):
    pg = v2(env, dev, storage={NOTE: json.dumps({'note': 'Inizio', 't': 1700000000000})})
    open_editor_from_quaderno(pg)
    pg.evaluate('()=>{const t=document.getElementById("ed-text");t.focus();t.setSelectionRange(t.value.length,t.value.length);}')
    pg.evaluate('()=>{const t=document.getElementById("ed-text");const d=new DataTransfer();d.setData("text/plain","x".repeat(9000));t.dispatchEvent(new ClipboardEvent("paste",{clipboardData:d,bubbles:true,cancelable:true}));}')
    pg.evaluate('()=>{const t=document.getElementById("ed-text");t.focus();document.execCommand("insertText",false,"y".repeat(9000));}')
    pg.wait_for_timeout(200)
    st = pg.inner_text('.ed-status')
    check('8 KB' in st and ('troppo lungo' in st or 'Limite' in st), 'messaggio sul limite: ' + st)
    eq(pg.input_value('#ed-text'), 'Inizio', 'il testo già scritto resta')


@test('phone')
def test_f2_quaderno_righe_ricerca_eliminazione_stati_vuoti(env, dev):
    n2 = 'margine.nota.44.8.28.28.bbbb-2'
    pg = v2(env, dev, storage={NOTE: json.dumps({'note': 'Primo titolo\nUna riga di anteprima lunga', 't': 1700000000000}),
                               n2: json.dumps({'note': 'Tutto concorre\nAl bene', 't': 1699000000000})})
    pg.click('#tabs [data-sec="quaderno"]'); pg.wait_for_selector('#pane .q-row')
    eq(pg.evaluate('document.querySelectorAll("#pane .q-row").length'), 2, 'due righe')
    check('Una riga di anteprima' in pg.inner_text('#pane .q-prev') and 'Giovanni 1,1' in pg.inner_text('#pane .q-meta'), 'anteprima e riferimento')
    check(pg.is_visible('#pane .q-search'), 'ricerca in alto')
    pg.fill('#pane .q-search', 'concorre'); pg.wait_for_timeout(150)
    eq(pg.evaluate('document.querySelectorAll("#pane .q-row").length'), 1, 'la ricerca filtra')
    pg.fill('#pane .q-search', 'zzzz'); pg.wait_for_timeout(150)
    check(pg.is_visible('#pane .empty-state') and 'Nessun risultato' in pg.inner_text('#pane .empty-state'), 'nessun risultato: stato vuoto')
    pg.fill('#pane .q-search', ''); pg.wait_for_timeout(150)
    box = pg.locator('#pane .q-more').first.bounding_box(); check(box['width'] >= 44 and box['height'] >= 44, 'menu «…» da 44 px')
    pg.locator('#pane .q-more').first.click(); pg.click('#sheet .q-danger'); pg.wait_for_selector('.dlg')
    pg.click('.dlg-no'); pg.wait_for_timeout(150)
    eq(pg.evaluate('document.querySelectorAll("#pane .q-row").length'), 2, 'Annulla non elimina')
    pg.locator('#pane .q-more').first.click(); pg.click('#sheet .q-danger'); pg.wait_for_selector('.dlg'); pg.click('.dlg-yes'); pg.wait_for_timeout(250)
    eq(pg.evaluate('document.querySelectorAll("#pane .q-row").length'), 1, 'eliminata dopo la conferma')
    pg.locator('#pane .q-more').first.click(); pg.click('#sheet .q-danger'); pg.wait_for_selector('.dlg'); pg.click('.dlg-yes'); pg.wait_for_timeout(250)
    check(pg.is_visible('#pane .empty-state') and pg.is_visible('#pane .empty-state .btn'), 'quaderno vuoto: .empty-state con azione')


# ---------- B) Home ----------
@test('phone')
def test_f2_home_copertine_tipografiche_e_carta_senza_buco(env, dev):
    pg = env.new(dev, url='/v2/', wait=None, storage={'margine.pos': '[41,3,7]'}, sample=False)
    pg.wait_for_selector('#pane .hm-title', state='attached'); pg.wait_for_timeout(300)
    eq(pg.evaluate('document.querySelectorAll("#pane .hm-cov .bk-cover").length'), 66, 'copertine CSS')
    eq(pg.evaluate('document.querySelectorAll("#pane .hm-cov img").length'), 0, 'nessuna immagine')
    cols = pg.evaluate('[...new Set([...document.querySelectorAll("#pane .hm-cov .bk-cover")].map(e=>getComputedStyle(e).backgroundColor))].length')
    check(cols >= 7, f'un colore per gruppo: {cols}')
    check(pg.evaluate('document.querySelector(".bk-name").textContent') == 'Genesi' and pg.evaluate('document.querySelector(".bk-spine").textContent') == 'Gn', 'nome sul piatto, abbreviazione sul dorso')
    r = pg.evaluate('()=>{const a=document.querySelector(".hm-resume").getBoundingClientRect();const v=document.querySelector(".hm-resume-v");return [a.height, v.hidden||v.offsetHeight===0]}')
    check(r[1], 'senza testo del versetto non c\'è il buco vuoto')


# ---------- C) lettore ----------
@test('phone')
def test_f2_lettore_prec_succ_non_coprono_e_colori_44px(env, dev):
    pg = v2(env, dev)
    pg.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)'); pg.wait_for_timeout(300)
    last = pg.evaluate('()=>{const v=[...document.querySelectorAll("#text .v")].pop().getBoundingClientRect();const t=document.querySelector(".turn button").getBoundingClientRect();return [v.bottom,t.top]}')
    check(last[0] <= last[1], f'l\'ultimo versetto sta sopra a Prec./Succ.: {last}')
    check(pg.evaluate('parseFloat(getComputedStyle(document.querySelector(".vn")).fontSize)') >= 13, 'numeri dei versetti >= 13 px')
    base.tap_verse(pg, 1)
    pg.wait_for_selector('#dots:not([hidden])'); pg.wait_for_timeout(250)
    for i in range(5):
        b = pg.locator(f'#dots .dot.k{i}').bounding_box()
        check(b['width'] >= 44 and b['height'] >= 44, f'pallino {i}: {b}')
    names = pg.evaluate('[...document.querySelectorAll("#dots .dot .dn")].map(e=>e.textContent)')
    eq(names, pg.evaluate("import('/v2/core/notes.js').then(n=>n.labels())"), 'il significato di ogni colore è scritto sotto il disco')


@test('phone')
def test_f2_cerca_non_apre_tastiera_e_stato_vuoto(env, dev):
    pg = v2(env, dev)
    pg.click('#tabs [data-sec="cerca"]'); pg.wait_for_selector('#pane .sec-input'); pg.wait_for_timeout(400)
    check(pg.evaluate('document.activeElement && document.activeElement.tagName') != 'INPUT', 'la ricerca non prende il fuoco da sola')
    check(pg.is_visible('#pane .sec-help .empty-state'), 'stato vuoto con .empty-state')
    box = pg.locator('#pane .sec-help .empty-state').bounding_box(); vw = pg.viewport_size['width']
    check(abs((box['x'] + box['width'] / 2) - vw / 2) < 20, 'stato vuoto centrato')


@test('phone')
def test_f2_selettore_libri_quadrati_colorati_per_gruppo(env, dev):
    pg = v2(env, dev)
    pg.click('#ref'); pg.wait_for_selector('#sheet .pk-book'); pg.wait_for_timeout(300)
    cols = pg.evaluate('[...new Set([...document.querySelectorAll("#sheet .pk-ic")].map(e=>getComputedStyle(e).backgroundColor))].length')
    check(cols >= 4, f'quadrati-icona colorati per gruppo: {cols}')


# ---------- D) Studio e mappe ----------
@test('phone')
def test_f2_mappa_altezza_controlli_e_crediti(env, dev):
    pg = v2(env, dev)
    pg.click('#tabs [data-sec="studio"]'); pg.wait_for_selector('#pane .st-li')
    pg.click('#pane .st-li:has-text("Atlante interattivo")'); pg.wait_for_selector('#pane .f-mondo-map', state='visible', timeout=8000); pg.wait_for_timeout(500)
    h = pg.evaluate('document.querySelector("#pane .f-mondo-map").getBoundingClientRect().height'); vh = pg.viewport_size['height']
    check(320 <= h <= 520 and abs(h - min(520, max(320, vh * .5))) < 3, f'altezza mappa clamp(320px,50dvh,520px): {h}')
    check('Luoghi: OpenBible.info (CC BY 4.0)' in pg.inner_text('#pane .st-map-credit'), 'riga dei crediti fissa')
    cm = pg.evaluate('document.querySelector("#pane .st-map-credit").getBoundingClientRect().top >= document.querySelector("#pane .f-mondo-map").getBoundingClientRect().bottom - 1')
    check(cm, 'i crediti stanno sotto la mappa')
    for sel in ('.f-mondo-btn.plus', '.f-mondo-btn.minus', '.f-mondo-rel'):
        b = pg.locator('#pane ' + sel).first.bounding_box()
        check(b['width'] >= 44 and b['height'] >= 44, f'{sel}: {b}')
    check(pg.locator('#pane .f-mondo-btn').count() >= 3, 'controlli +, −, Tutta')


@test('phone')
def test_f2_atlante_tavola_a_2x_con_suggerimento(env, dev):
    pg = v2(env, dev)
    pg.click('#tabs [data-sec="studio"]'); pg.wait_for_selector('#pane .st-li')
    pg.click('#pane .st-li:has-text("Atlante tradizionale")'); pg.wait_for_selector('#pane .f-atl-row')
    pg.click('#pane .f-atl-row >> nth=0')
    for _ in range(80):                                   # niente wait_for_function: la pagina ha una CSP senza eval
        if pg.evaluate('(document.querySelector("#pane .f-atl-img") || {}).naturalWidth > 0'): break
        pg.wait_for_timeout(100)
    pg.wait_for_timeout(300)
    eq(pg.evaluate('document.querySelector("#pane .f-atl-stage").dataset.zoom'), '2.00', 'si apre a 2x')
    check('Pizzica per ingrandire' in pg.inner_text('#pane .f-atl-stage'), 'suggerimento visibile')
    b = pg.locator('#pane .f-atl-stage').bounding_box()
    pg.mouse.move(b['x'] + 50, b['y'] + 50); pg.mouse.down(); pg.mouse.move(b['x'] + 80, b['y'] + 60); pg.mouse.up(); pg.wait_for_timeout(500)
    eq(pg.locator('#pane .f-atl-hint').count(), 0, 'il suggerimento sparisce al primo gesto')
    for lab in ('Mostra tutta la tavola', 'Riduci', 'Ingrandisci'):
        bb = pg.locator(f'#pane [aria-label="{lab}"]').bounding_box(); check(bb['width'] >= 44 and bb['height'] >= 44, f'{lab}: {bb}')


# ---------- E) capitolo non in cache e offline ----------
@test('phone')
def test_f2_offline_mai_testo_di_esempio(env, dev):
    pg = env.new('phone', url='/v2/', wait=None, configured=False, sample=False, storage={'margine.pos': '[42,0,1]'})
    pg.wait_for_selector('#pane .hm-title', state='attached'); pg.wait_for_timeout(300)
    pg.click('#tabs [data-sec="bibbia"]'); pg.wait_for_selector('#text .missing, #text .v'); pg.wait_for_timeout(300)
    check(pg.locator('#text .v').count() == 0, 'nessun versetto: il campione di core/chapters.js non è mai un capitolo vero')
    txt = pg.inner_text('#text')
    check('Nel principio era la Parola' not in txt, 'niente testo di esempio')
    check(pg.is_visible('#text .missing') and pg.is_visible('#text .pill:has-text("Riprova")'), 'stato «non raggiungibile» con Riprova')


# ---------- Rifinitura finale ----------
@test('phone')
def test_f2_editor_annulla_su_testo_svuotato_ripristina(env, dev):
    pg = v2(env, dev, storage={NOTE: json.dumps({'note': 'Testo da non perdere', 't': 1700000000000})})
    open_editor_from_quaderno(pg)
    pg.fill('#ed-text', ''); pg.wait_for_timeout(120)
    pg.click('#ed-done'); pg.wait_for_selector('.dlg'); pg.click('.dlg-no'); pg.wait_for_timeout(200)
    eq(pg.input_value('#ed-text'), 'Testo da non perdere', 'Annulla riporta il testo salvato nel campo')
    pg.click('#ed-done'); pg.wait_for_timeout(250)
    check(pg.is_hidden('#editor') and stored(pg)['note'] == 'Testo da non perdere', 'poi «Fine» chiude senza perdere nulla')


@test('phone')
def test_f2_studio_la_ricerca_resta_tornando_indietro(env, dev):
    pg = v2(env, dev)
    pg.click('#tabs [data-sec="studio"]'); pg.wait_for_selector('#pane .st-li')
    pg.fill('#pane .st-search', 'gerus'); pg.wait_for_selector('#pane .st-results .st-li')
    pg.click('#pane .st-results .st-li >> nth=0'); pg.wait_for_selector('#pane .st-back'); pg.wait_for_timeout(200)
    pg.click('#pane .st-back'); pg.wait_for_selector('#pane .st-search'); pg.wait_for_timeout(300)
    eq(pg.input_value('#pane .st-search'), 'gerus', 'il testo cercato è ancora nel campo')
    check(pg.locator('#pane .st-results .st-li').count() >= 1, 'e i risultati sono ancora lì')


@test('phone')
def test_f2_atlante_elenco_con_miniature_leggere(env, dev):
    pg = v2(env, dev)
    big = []
    pg.on('request', lambda r: big.append(r.url) if '/img/atlante/' in r.url and '/thumb/' not in r.url else None)
    pg.click('#tabs [data-sec="studio"]'); pg.wait_for_selector('#pane .st-li')
    pg.click('#pane .st-li:has-text("Atlante tradizionale")'); pg.wait_for_selector('#pane .f-atl-row'); pg.wait_for_timeout(700)
    eq(big, [], 'l\'elenco non scarica le tavole grandi')
    srcs = pg.evaluate('[...document.querySelectorAll("#pane .f-atl-thumb img")].map(i=>i.getAttribute("src"))')
    check(len(srcs) == 12 and all('/thumb/' in x for x in srcs), 'dodici miniature dalla cartella thumb')
    import pathlib
    tot = sum(f.stat().st_size for f in (harness.ROOT / 'v2' / 'img' / 'atlante' / 'thumb').glob('*.webp'))
    check(tot < 150_000, f'miniature leggere: {tot} byte in tutto')
    r = pg.evaluate('()=>{const b=document.querySelector("#pane .f-atl-row b").getBoundingClientRect(), s=document.querySelector("#pane .f-atl-row small").getBoundingClientRect();return [b.bottom, s.top]}')
    check(r[1] >= r[0] - 1, f'titolo e sottotitolo su righe separate: {r}')


@test('phone')
def test_f2_guscio_offline_contiene_tutti_i_moduli(env, dev):
    """Ogni modulo importato dalla v2 deve stare nel guscio del service worker, altrimenti l'app non parte senza rete"""
    import re
    root = harness.ROOT / 'v2'
    sw = (root / 'sw.js').read_text()
    shell = set(re.findall(r"'([^']+\.(?:js|css))'", sw.split('const LAZY')[0]))
    missing = []
    for f in list(root.glob('*.js')) + list((root / 'sections').glob('*.js')) + list((root / 'studio').glob('*.js')):
        if f.name == 'sw.js': continue
        for imp in re.findall(r"from '(\.[^']+\.js)'|import\('(\.[^']+\.js)'\)", f.read_text()):
            rel = (f.parent / (imp[0] or imp[1])).resolve().relative_to(root.resolve()).as_posix()
            if rel not in shell: missing.append(rel)
    eq(sorted(set(missing)), [], 'moduli importati ma non nel guscio')


@test('phone')
def test_f2_avvio_non_perde_la_posizione_di_lettura(env, dev):
    """Aprendo l'app sulla Home la posizione salvata (Luca 3,7) resta quella: non torna a Giovanni 1,1"""
    pg = env.new(dev, url='/v2/', wait=None, storage={'margine.pos': '[41,3,7]'})
    pg.wait_for_selector('#pane .hm-resume', state='attached'); pg.wait_for_timeout(600)
    eq(lsj(pg, 'margine.pos', None), [41, 3, 7], 'margine.pos intatta dopo l\'avvio')
    check('Luca 3,7' in pg.inner_text('#pane .hm-resume'), '«Riprendi» mostra Luca 3,7: ' + pg.inner_text('#pane .hm-resume')[:40])
