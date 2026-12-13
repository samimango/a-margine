"""Bibbia Studio (v2) · A memoria: aggiungere un versetto dal lettore, ripasso con parole nascoste, intervalli, elenco.
Stessa chiave e stesso formato della vecchia app: margine.memoria.cards."""
import json, datetime
import harness
import t_v2 as base
from harness import test, check, eq, lsj

v2 = base.v2
KEY = 'margine.memoria.cards'
TODAY = datetime.date.today().isoformat()


def card(id_='42.1.1.1', ref='Giovanni 1,1', text='Nel principio era la Parola, la Parola era con Dio, e la Parola era Dio.', due=None, **kw):
    b, c, f, t = (int(x) for x in id_.split('.'))
    return {'id': id_, 'b': b, 'c': c, 'from': f, 'to': t, 'ref': ref, 'text': text, 'added': 1700000000000, 'due': due or TODAY, 'iv': 0, 'lvl': 0, 'reps': 0, 'last': 0, **kw}


def open_mem(pg):
    pg.click('#tabs [data-sec="studio"]'); pg.wait_for_selector('#pane .st-li')
    pg.click('#pane .st-li:has-text("A memoria")'); pg.wait_for_selector('#pane .mem')


@test()
def test_memoria_impara_dal_lettore(env, dev):
    pg = v2(env, dev)
    base.tap_verse(pg, 2); pg.wait_for_timeout(250)
    pg.click('#act-altro'); pg.wait_for_selector('#act-mem')
    pg.click('#act-mem'); pg.wait_for_timeout(250)
    cards = lsj(pg, KEY, [])
    eq(len(cards), 1, 'una scheda salvata')
    c = cards[0]
    eq([c['id'], c['b'], c['c'], c['from'], c['to'], c['due'], c['iv'], c['lvl'], c['reps']], ['42.1.2.2', 42, 1, 2, 2, TODAY, 0, 0, 0], 'formato della vecchia app, da ripassare oggi')
    check(c['ref'].startswith('Giovanni 1') and len(c['text']) > 5, 'riferimento e testo del versetto: ' + c['ref'])
    check('imparare' in pg.inner_text('#toast'), 'conferma a schermo: ' + pg.inner_text('#toast'))
    check(pg.evaluate('!document.body.classList.contains("sel-on")'), 'la selezione si chiude')
    # una seconda volta non duplica
    base.tap_verse(pg, 2); pg.wait_for_timeout(250); pg.click('#act-altro'); pg.click('#act-mem'); pg.wait_for_timeout(250)
    eq(len(lsj(pg, KEY, [])), 1, 'niente doppioni')
    check('già' in pg.inner_text('#toast'), 'lo dice: ' + pg.inner_text('#toast'))


@test('phone')
def test_memoria_vuoto_spiega_come_iniziare(env, dev):
    pg = v2(env, dev)
    open_mem(pg)
    t = pg.inner_text('#pane .mem')
    check('Nessun versetto da imparare' in t and 'Impara a memoria' in t, 'stato vuoto con le istruzioni')
    pg.click('#pane .mem .btn'); pg.wait_for_timeout(300)
    check(pg.is_visible('#text .v'), '«Apri la Bibbia» porta al lettore')


@test()
def test_memoria_ripasso_parole_nascoste_e_voti(env, dev):
    pg = v2(env, dev, storage={KEY: json.dumps([card(), card('44.8.28.28', 'Romani 8,28', 'Or sappiamo che tutte le cose cooperano al bene di quelli che amano Dio.')])})
    open_mem(pg)
    check('2' in pg.inner_text('#pane .mem-n') and 'da ripassare oggi' in pg.inner_text('#pane .mem-today'), 'due versetti da ripassare')
    pg.click('#mem-start'); pg.wait_for_selector('#pane .mem-card')
    eq(pg.inner_text('#pane .mem-count'), '1 di 2', 'contatore')
    gaps = pg.locator('#pane .mem-gap').count()
    check(gaps >= 1, 'alcune parole sono nascoste: ' + str(gaps))
    check(pg.evaluate('[...document.querySelectorAll("#pane .mem-gap")].every(g => !g.textContent)'), 'le parole nascoste non stanno nel testo della pagina')
    check(pg.is_hidden('#pane .mem-grades'), 'i voti arrivano solo dopo aver controllato')
    pg.click('#pane .mem-gap >> nth=0'); pg.wait_for_timeout(100)
    check(pg.evaluate('document.querySelector("#pane .mem-gap").textContent.length >= 4'), 'un tocco rivela la parola')
    pg.click('#mem-show'); pg.wait_for_timeout(100)
    eq(pg.locator('#pane .mem-gap:not(.shown)').count(), 0, '«Mostra tutto» rivela tutte le parole')
    full = pg.evaluate('document.querySelector("#pane .mem-text").textContent.replace(/\\s+/g," ").trim()')
    first = pg.evaluate('JSON.parse(localStorage.getItem("margine.memoria.cards")).find(c => c.ref === document.querySelector("#pane .mem-cref").textContent).text')
    eq(full, first, 'il testo rivelato è identico a quello salvato')
    for g in ('hard', 'good', 'easy'):
        b = pg.evaluate(f'(()=>{{const r=document.querySelector("#pane .mem-grade.{g}").getBoundingClientRect();return [r.width,r.height]}})()')
        check(b[0] >= 44 and b[1] >= 44, f'voto {g} da almeno 44 px: {b}')
    ref1 = pg.inner_text('#pane .mem-cref')
    pg.click('#pane .mem-grade.good'); pg.wait_for_timeout(150)
    c1 = next(c for c in lsj(pg, KEY, []) if c['ref'] == ref1)
    eq([c1['iv'], c1['lvl'], c1['reps'], c1['due']], [3, 1, 1, (datetime.date.today() + datetime.timedelta(days=3)).isoformat()], '«Bene»: tra 3 giorni')
    eq(pg.inner_text('#pane .mem-count'), '2 di 2', 'seconda scheda')
    ref2 = pg.inner_text('#pane .mem-cref')
    pg.click('#mem-show'); pg.click('#pane .mem-grade.hard'); pg.wait_for_timeout(150)
    c2 = next(c for c in lsj(pg, KEY, []) if c['ref'] == ref2)
    eq([c2['iv'], c2['lvl'], c2['due']], [1, 0, (datetime.date.today() + datetime.timedelta(days=1)).isoformat()], '«Difficile»: domani')
    check('Ripasso finito' in pg.inner_text('#pane .mem'), 'fine del ripasso')
    pg.click('#mem-done'); pg.wait_for_selector('#pane .mem-today')
    check('Per oggi hai finito' in pg.inner_text('#pane .mem-today'), 'niente più da ripassare oggi')


@test('phone')
def test_memoria_elenco_togli_con_conferma_e_apri(env, dev):
    pg = v2(env, dev, storage={KEY: json.dumps([card(), card('44.8.28.28', 'Romani 8,28', 'Or sappiamo che tutte le cose cooperano al bene.', due='2099-01-01')])})
    open_mem(pg)
    eq(pg.locator('#pane .mem-row').count(), 2, 'due versetti in elenco')
    b = pg.evaluate('(()=>{const r=document.querySelector("#pane .mem-del").getBoundingClientRect();return [r.width,r.height]})()')
    check(b[0] >= 44 and b[1] >= 44, f'«Togli» da almeno 44 px: {b}')
    pg.click('#pane .mem-row:has-text("Romani") .mem-del'); pg.wait_for_selector('.dlg')
    pg.click('.dlg-no'); pg.wait_for_timeout(150)
    eq(len(lsj(pg, KEY, [])), 2, 'Annulla non toglie nulla')
    pg.click('#pane .mem-row:has-text("Romani") .mem-del'); pg.wait_for_selector('.dlg'); pg.click('.dlg-yes'); pg.wait_for_timeout(200)
    eq([c['id'] for c in lsj(pg, KEY, [])], ['42.1.1.1'], 'tolto solo quello scelto')
    pg.click('#pane .mem-open'); pg.wait_for_timeout(500)
    check(pg.is_visible('#text .v') and 'Giovanni 1' in pg.inner_text('#ref-txt'), 'un tocco sul versetto lo apre nella Bibbia')


@test('phone')
def test_memoria_home_mostra_i_ripassi_di_oggi(env, dev):
    pg = env.new(dev, url='/v2/', wait=None, storage={KEY: json.dumps([card()])})
    pg.wait_for_selector('#pane .hm-mem'); pg.wait_for_timeout(200)
    check('Un versetto da ripassare' in pg.inner_text('#pane .hm-mem'), 'riga in Home: ' + pg.inner_text('#pane .hm-mem'))
    pg.click('#pane .hm-mem'); pg.wait_for_selector('#pane .mem-today')
    check(pg.is_visible('#mem-start'), 'apre «A memoria» in Studio')
    pg2 = env.new(dev, url='/v2/', wait=None, storage={KEY: json.dumps([card(due='2099-01-01')])})
    pg2.wait_for_selector('#pane .hm-resume', state='attached'); pg2.wait_for_timeout(300)
    eq(pg2.locator('#pane .hm-mem').count(), 0, 'niente riga quando non c\'è nulla da ripassare')


@test('phone')
def test_memoria_dati_rovinati_non_rompono(env, dev):
    pg = v2(env, dev, storage={KEY: '{"non":"una lista"'})
    open_mem(pg)
    check('Nessun versetto da imparare' in pg.inner_text('#pane .mem'), 'dati illeggibili: elenco vuoto, nessun errore')
    eq([e for l in env.errs for e in l], [], 'nessun errore in console')


@test('phone')
def test_nomi_dei_colori_si_cambiano_dal_versetto(env, dev):
    pg = v2(env, dev)
    base.tap_verse(pg, 2); pg.wait_for_timeout(250)
    pg.click('#act-altro'); pg.click('#act-names'); pg.wait_for_selector('#sheet .cn-list')
    eq(pg.locator('#sheet .cn-row input').count(), 5, 'cinque campi, uno per colore')
    pg.fill('#sheet .cn-row >> nth=1 >> input', 'Comando'); pg.fill('#sheet .cn-row >> nth=4 >> input', '   ')
    pg.click('#cn-save'); pg.wait_for_timeout(400)
    labels = pg.evaluate("import('/v2/core/notes.js').then(n=>n.labels())")
    eq(labels[1], 'Comando', 'nome nuovo salvato')
    check(labels[4] and labels[4].strip(), 'un campo vuoto non cancella il nome di prima: ' + repr(labels[4]))
    eq(pg.inner_text('#dots .dot.k1 .dn'), 'Comando', 'il nome nuovo compare subito sotto il colore')
    eq(lsj(pg, 'margine.pending.v1', {}).get('label.1', {}).get('value'), 'Comando', 'il nome va in coda per la sincronizzazione (stesso dato di prima)')
