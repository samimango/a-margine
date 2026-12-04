"""Bibbia Studio (v2): Quaderno (meditazioni, evidenziati, segnalibri) e editor a schermo intero.
Le note create nella vecchia app compaiono, e quelle create qui hanno lo stesso formato."""
import json
import harness
import t_v2 as base
from harness import test, check, eq, lsj, ls, shot

v2 = base.v2
tap_verse = base.tap_verse
keys = base.keys

def open_quaderno(pg):
    pg.click('#tabs [data-sec="quaderno"]'); pg.wait_for_selector('#pane .sec-title'); pg.wait_for_timeout(150)

def titles(pg):
    return pg.evaluate('[...document.querySelectorAll("#pane .q-row .q-title")].map(e=>e.textContent)')

def write_med(pg, text):
    """Crea una meditazione dal lettore: selezione del versetto 1, «Nota», testo, «Fine»"""
    tap_verse(pg, 1)
    pg.click('#act-med'); pg.wait_for_selector('#editor:not([hidden])')
    pg.fill('#ed-text', text); pg.wait_for_timeout(120)
    pg.click('#ed-done'); pg.wait_for_timeout(150)
    pg.click('#text .chap-head'); pg.wait_for_timeout(100)     # tocco fuori dai versetti: la selezione si toglie


@test()
def test_v2_quaderno_meditazione_creata_nel_lettore(env, dev):
    pg = v2(env, dev)
    write_med(pg, 'Il principio è la Parola\nSeconda riga')
    open_quaderno(pg)
    eq(titles(pg), ['Il principio è la Parola'], 'titolo = prima riga del testo')
    check(pg.evaluate('!!document.querySelector("#pane .q-meta")') and 'Giovanni 1,1' in pg.inner_text('#pane .q-row'), 'riferimento della meditazione')
    eq(pg.evaluate('[...document.querySelectorAll("#pane .sec-body .q-row")].length'), 1, 'una sola riga')
    # stesso formato della vecchia app: chiave margine.nota.<id> con {note, t}
    k = keys(pg, 'margine.nota.42.1.1.1.')
    check(len(k) == 1, 'chiave della meditazione nel formato della vecchia app: ' + str(k))
    eq(lsj(pg, k[0]).get('note'), 'Il principio è la Parola\nSeconda riga', 'testo salvato come stringa')
    check('t' in lsj(pg, k[0]), 'data dell\'ultima modifica')


@test()
def test_v2_quaderno_legge_note_della_vecchia_app(env, dev):
    storage = {
        'margine.nota.42.1.3.3.aaaa-1': json.dumps({'note': 'Nota della vecchia app su Giovanni 1,3', 'color': 3}),
        'margine.nota.44.8.28.28.bbbb-2': json.dumps({'note': 'Tutto concorre al bene', 't': 1700000000000}),
        'margine.nota.42.1.5.5.cccc-3': json.dumps({'color': 1}),                     # solo colore: non è una meditazione
    }
    pg = v2(env, dev, storage=storage)
    open_quaderno(pg)
    got = titles(pg)
    eq(sorted(got), sorted(['Nota della vecchia app su Giovanni 1,3', 'Tutto concorre al bene']), 'meditazioni della vecchia app')
    eq(got[0], 'Tutto concorre al bene', 'per data: la più recente per prima')
    pg.click('#pane .seg button:has-text("Per libro")'); pg.wait_for_timeout(120)
    eq(pg.evaluate('[...document.querySelectorAll("#pane .sub")].map(e=>e.textContent)'), ['Giovanni', 'Romani'], 'per libro: raggruppate in ordine biblico')
    pg.click('#pane .seg button:has-text("Per colore")'); pg.wait_for_timeout(120)
    eq(pg.evaluate('[...document.querySelectorAll("#pane .sub")].map(e=>e.textContent)')[:2], ['Rosa · Preghiera', 'Senza colore'], 'per colore: colore e significato dalla vecchia app')
    base.shot(pg, 'v2-quaderno-colore')


@test()
def test_v2_quaderno_editor_aa_e_fine(env, dev):
    storage = {'margine.nota.42.1.2.2.dddd-4': json.dumps({'note': 'Essa era nel principio', 't': 1700000000000})}
    pg = v2(env, dev, storage=storage)
    open_quaderno(pg)
    pg.click('#pane .q-row >> nth=0'); pg.wait_for_selector('#editor:not([hidden])')
    eq(pg.inner_text('.ed-ref'), 'Giovanni 1,2', 'riferimento in alto')
    check(pg.is_hidden('.ed-fmt'), 'formattazione nascosta')
    pg.click('.ed-aa'); pg.wait_for_timeout(60)
    check(pg.is_visible('.ed-fmt'), 'il pulsante Aa mostra la formattazione')
    pg.fill('#ed-text', 'Essa era nel principio'); pg.wait_for_timeout(60)
    pg.click('#ed-text'); pg.keyboard.press('Control+a')
    pg.click('.ed-fmt button:has-text("Grassetto")'); pg.wait_for_timeout(60)
    eq(pg.input_value('#ed-text'), '**Essa era nel principio**', 'grassetto come markdown semplice')
    pg.click('#ed-text'); pg.keyboard.press('Control+End'); pg.keyboard.press('Enter')
    pg.click('.ed-fmt button:has-text("Elenco")'); pg.wait_for_timeout(60)
    check('- ' in pg.input_value('#ed-text'), 'elenco')
    pg.wait_for_timeout(100)
    eq(lsj(pg, 'margine.nota.42.1.2.2.dddd-4', {}).get('note'), pg.input_value('#ed-text'), 'salvataggio automatico con lo stesso formato')
    check(pg.inner_text('.ed-status') != '', 'stato di salvataggio visibile')
    base.shot(pg, 'v2-editor-aa')
    pg.click('#ed-done'); pg.wait_for_timeout(150)
    check(pg.is_hidden('#editor'), 'Fine chiude l\'editor')
    eq(lsj(pg, 'margine.nota.42.1.2.2.dddd-4').get('note'), '**Essa era nel principio**\n- ', 'la meditazione ha il testo formattato anche dopo «Fine»')


@test()
def test_v2_quaderno_editor_riferimento_apre_il_lettore(env, dev):
    storage = {'margine.nota.42.1.2.2.dddd-4': json.dumps({'note': 'Essa era nel principio'})}
    pg = v2(env, dev, storage=storage)
    open_quaderno(pg)
    pg.click('#pane .q-row >> nth=0'); pg.wait_for_selector('#editor:not([hidden])')
    pg.click('.ed-ref'); pg.wait_for_timeout(450)
    check(pg.is_hidden('#editor') and pg.is_visible('#reader'), 'il riferimento apre il lettore')
    eq(ref_of(pg), 'Giovanni 1', 'al capitolo della meditazione')


def ref_of(pg): return pg.inner_text('#ref-txt')


@test()
def test_v2_quaderno_evidenziati_per_colore_e_significato(env, dev):
    storage = {'margine.nota.42.1.1.1.eeee-5': json.dumps({'color': 1}), 'margine.nota.42.1.2.2.ffff-6': json.dumps({'color': 1})}
    pg = v2(env, dev, storage=storage)
    open_quaderno(pg)
    pg.click('#pane .segwrap .seg button:has-text("Evidenziati")'); pg.wait_for_timeout(200)
    check(pg.evaluate('document.querySelectorAll("#pane .q-colhead").length') == 5, 'cinque colori')
    head = pg.inner_text('#pane .q-colhead >> nth=1')
    check('Blu' in head and 'Evento' in head, 'nome del colore e significato: ' + head)
    eq(pg.evaluate('[...document.querySelectorAll("#pane .q-row")].length'), 2, 'due versetti blu')
    check('Giovanni 1 versetto 1' in pg.inner_text('#pane .q-snip'), 'testo del versetto (se in cache o di prova)')
    pg.click('#pane .q-colhead >> nth=1 >> text=Rinomina'); pg.wait_for_selector('.panel input[aria-label="Significato del colore"]')
    pg.fill('.panel input[aria-label="Significato del colore"]', 'Storia della salvezza'); pg.click('.panel button:has-text("Salva")')
    pg.wait_for_timeout(250)
    eq(lsj(pg, 'margine.labels'), ['Com’è Dio', 'Storia della salvezza', 'Promessa', 'Preghiera', 'Insegnamento'], 'significato salvato nelle etichette esistenti')
    check('Storia della salvezza' in pg.inner_text('#pane .q-colhead >> nth=1'), 'nuovo significato mostrato')
    pg.click('#pane .q-row >> nth=0'); pg.wait_for_timeout(450)
    eq(ref_of(pg), 'Giovanni 1', 'tocco su un evidenziato apre il lettore')


@test()
def test_v2_quaderno_segnalibri_elimina(env, dev):
    storage = {'margine.bm': json.dumps([[42, 1, 1, 1700000000000], [44, 8, 28, 1700000500000]])}
    pg = v2(env, dev, storage=storage)
    open_quaderno(pg)
    pg.click('#pane .segwrap .seg button:has-text("Segnalibri")'); pg.wait_for_timeout(150)
    eq(pg.evaluate('[...document.querySelectorAll("#pane .q-title")].map(e=>e.textContent)'), ['Romani 8,28', 'Giovanni 1,1'], 'più recente per prima, senza cartelle')
    pg.click('#pane .q-bar .link'); pg.wait_for_timeout(100)          # Modifica
    eq(pg.evaluate('document.querySelectorAll("#pane .q-del").length'), 2, 'pulsanti Elimina')
    pg.click('#pane .q-row-wrap >> nth=0 >> .q-del'); pg.wait_for_timeout(200)
    bm = lsj(pg, 'margine.bm', [])
    eq([m[:3] for m in bm], [[42, 1, 1]], 'il segnalibro è tolto dai dati condivisi')
    eq(pg.evaluate('document.querySelectorAll("#pane .q-row-wrap").length'), 1, 'sparito dall\'elenco')


@test()
def test_v2_quaderno_vuoto_spiega_come_si_scrive(env, dev):
    pg = v2(env, dev)
    open_quaderno(pg)
    check('Nessuna meditazione ancora' in pg.inner_text('#pane'), 'stato vuoto')
    check('tocca «Nota»' in pg.inner_text('#pane'), 'come si scrive una meditazione')
    check(pg.is_visible('#pane .q-add'), 'il «+» per scrivere da qui è visibile nella scheda Meditazioni')


@test()
def test_v2_due_meditazioni_stesso_versetto(env, dev):
    """Più meditazioni sullo stesso versetto: «Nota» apre l'unica, espande la barra se ce ne sono di più; visibili nel Quaderno e nella vecchia app"""
    pg = v2(env, dev)
    write_med(pg, 'Prima meditazione sul versetto')                 # nessuna prima: «Nota» ne crea una
    eq(len(keys(pg, 'margine.nota.42.1.1.1.')), 1, 'una meditazione creata')
    tap_verse(pg, 1)
    pg.click('#actions .grab-btn'); pg.wait_for_timeout(120)
    eq(pg.evaluate('!!document.querySelector("#act-more .nuova-med")'), True, 'voce «Nuova meditazione» nel pannello')
    pg.click('#act-more .nuova-med'); pg.wait_for_selector('#editor:not([hidden])')
    pg.fill('#ed-text', 'Seconda meditazione sullo stesso versetto'); pg.wait_for_timeout(120)
    pg.click('#ed-done'); pg.wait_for_timeout(150)
    med = keys(pg, 'margine.nota.42.1.1.1.')
    eq(len(med), 2, 'due meditazioni con id distinti: ' + str(med))
    check(all(lsj(pg, k).get('note') for k in med), 'entrambe con testo')
    pg.click('#text .chap-head'); pg.wait_for_timeout(100)
    # «Nota» con due meditazioni: non apre l'editor ma espande la barra sulla lista
    tap_verse(pg, 1)
    pg.click('#act-med'); pg.wait_for_timeout(150)
    check(not pg.is_visible('#editor'), '«Nota» con due meditazioni non apre l\'editor')
    check(pg.is_visible('#act-more'), 'la barra si espande sulla lista')
    eq(pg.evaluate('document.querySelectorAll("#act-more .row:has(.prev)").length'), 2, 'due meditazioni nella lista')
    shot(pg, 'v2-due-meditazioni')
    pg.click('#text .chap-head'); pg.wait_for_timeout(100)
    open_quaderno(pg)
    eq(pg.evaluate('[...document.querySelectorAll("#pane .q-meta")].filter(t=>t.textContent.includes("Giovanni 1,1")).length'), 2, 'due voci nel Quaderno')
    shot(pg, 'v2-quaderno-due-meditazioni')
    # la vecchia app vede entrambe
    pg.goto('http://localhost/'); pg.wait_for_selector('#greet'); pg.wait_for_timeout(400)
    old = pg.evaluate('''async()=>{const n=await import('/js/core/notes.js'); return n.noteIds().filter(id=>id.startsWith('42.1.1.1.'))}''')
    eq(len(old), 2, 'la vecchia app vede le due meditazioni')


@test()
def test_v2_quaderno_nuova_meditazione_libera_e_su_passo(env, dev):
    import re
    pg = v2(env, dev)
    open_quaderno(pg)
    pg.click('#pane .q-add'); pg.wait_for_selector('#sheet .panel')
    pg.click('#sheet button:has-text("Meditazione libera")'); pg.wait_for_selector('#editor:not([hidden])')
    check(pg.evaluate('document.getElementById("ed-ref").disabled'), 'riferimento della libera non è un link')
    pg.fill('#ed-text', 'Pensiero libero\nSeconda riga'); pg.wait_for_timeout(120)
    pg.click('#ed-done'); pg.wait_for_timeout(200)
    free = keys(pg, 'margine.nota.free.')
    eq(len(free), 1, 'una meditazione libera salvata')
    check(re.fullmatch(r'margine\.nota\.free\.[0-9a-f-]{36}', free[0]) is not None, 'id libero nel formato del backend: ' + free[0])
    open_quaderno(pg)
    check('Pensiero libero' in titles(pg), 'la libera compare nel Quaderno')
    pg.click('#pane .q-add'); pg.wait_for_selector('#sheet .panel')
    pg.click('#sheet button:has-text("Su un passo")'); pg.fill('#sheet input[name="passo"]', 'Gv 3,16')
    pg.press('#sheet input[name="passo"]', 'Enter'); pg.wait_for_selector('#editor:not([hidden])')
    eq(pg.inner_text('#ed-ref'), 'Giovanni 3,16', 'riferimento del passo nell\'editor')
    check(not pg.evaluate('document.getElementById("ed-ref").disabled'), 'sul passo il riferimento apre il lettore')
    pg.fill('#ed-text', 'Dio ha tanto amato il mondo'); pg.wait_for_timeout(120)
    pg.click('#ed-done'); pg.wait_for_timeout(200)
    open_quaderno(pg)
    check('Dio ha tanto amato il mondo' in titles(pg), 'la meditazione su un passo compare')
    pg.click('#pane .seg button:has-text("Per libro")'); pg.wait_for_timeout(120)
    subs = pg.evaluate('[...document.querySelectorAll("#pane .sub")].map(e=>e.textContent)')
    eq(subs[-1], 'Libere', 'per libro: le libere in fondo, nel gruppo «Libere»')
    # la vecchia app legge le stesse note
    ids = pg.evaluate('import("/js/core/notes.js").then(m=>({ids:m.noteIds(), ref:m.ref(m.noteIds().find(i=>i.startsWith("free.")))}))')
    check(any(i.startswith('free.') for i in ids['ids']), 'la vecchia app vede la meditazione libera: ' + str(ids))
    eq(ids['ref'], 'Meditazione libera', 'la vecchia app la chiama «Meditazione libera»')
    check(any(i.startswith('42.3.16.16.') for i in ids['ids']), 'la vecchia app vede la meditazione su Gv 3,16')
    shot(pg, 'v2-quaderno-nuova-' + dev)
    pg.screenshot(path=str(harness.ROOT / 'demo' / ('quaderno-piu-' + ('telefono' if dev == 'phone' else 'pc') + '.png')))
