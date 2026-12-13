"""Bibbia Studio (v2) · Atlante interattivo: viaggi (Abramo, Esodo, Paolo) con tappe numerate, anni «circa» e passi."""
import json
import harness
import t_v2 as base
import t_v2_studio as st
from harness import test, check, eq

V = json.loads((harness.ROOT / 'v2' / 'data' / 'viaggi.json').read_text())
PLACES = {p['id']: p for p in json.loads((harness.ROOT / 'v2' / 'data' / 'places.json').read_text())}


def atlas(env, dev):
    pg = st.studio(env, dev); pg.wait_for_timeout(200)
    st.row(pg, 'Atlante interattivo'); pg.wait_for_selector('#pane .st-viaggio'); pg.wait_for_timeout(700)
    return pg


@test('phone')
def test_viaggi_dati_coerenti(env, dev):
    """Ogni tappa ha un luogo esistente con coordinate, un passo che l'app sa aprire e un testo; gli anni dicono «circa»"""
    pg = base.v2(env, dev)
    eq([v['id'] for v in V], ['abramo', 'esodo', 'paolo-1', 'paolo-2', 'paolo-3', 'paolo-roma'], 'sei viaggi')
    refs = [t['rif'] for v in V for t in v['tappe']]
    parsed = pg.evaluate("refs => import('/v2/core/bible.js').then(b => refs.map(r => { const p = b.parseRef(r); return p ? [p.book, p.ch, p.v1] : null; }))", refs)
    check(all(p and p[1] and p[2] for p in parsed), 'tutti i passi si aprono: ' + str([r for r, p in zip(refs, parsed) if not p]))
    for v in V:
        check('circa' in v['anni'] and v.get('nota_anni'), v['id'] + ': anni segnati «circa» con una nota')
        check(len(v['tappe']) >= 8, v['id'] + ': almeno otto tappe')
        for t in v['tappe']:
            p = PLACES.get(t['luogo'])
            check(p and isinstance(p['lat'], (int, float)) and isinstance(p['lon'], (int, float)), v['id'] + ': luogo con coordinate: ' + t['luogo'])
            check(len(t['testo']) > 8, 'tappa con una riga di testo')
    check(next(v for v in V if v['id'] == 'esodo').get('incerto') is True, 'il percorso dell\'Esodo è dichiarato incerto')


@test()
def test_viaggi_linea_tappe_ed_elenco(env, dev):
    pg = atlas(env, dev)
    eq(pg.locator('#pane .st-viaggio').count(), 7, '«Luoghi» più sei viaggi')
    eq(pg.get_attribute('#pane .st-viaggio[data-viaggio="luoghi"]', 'aria-pressed'), 'true', 'all\'inizio: tutti i luoghi')
    eq(pg.locator('#pane .f-mondo-stop').count(), 0, 'nessuna tappa senza viaggio')
    pg.click('#pane .st-viaggio[data-viaggio="paolo-roma"]'); pg.wait_for_timeout(900)
    v = next(x for x in V if x['id'] == 'paolo-roma')
    eq(pg.locator('#pane .st-tappa').count(), len(v['tappe']), 'una riga per tappa')
    d = pg.get_attribute('#pane .f-mondo-route', 'd')
    eq(d.count('L') + 1, len(v['tappe']), 'la linea passa per tutte le tappe')
    eq(pg.locator('#pane .f-mondo-stop').count(), len({t['luogo'] for t in v['tappe']}), 'un segno per luogo')
    t = pg.inner_text('#pane .st-viaggio-card')
    check('Paolo verso Roma' in t and 'circa 59–60 d.C.' in t and 'Roma' in t and 'At 28,16' in t, 'titolo, anni e tappe nella scheda')
    check('non è la strada percorsa' in t, 'la scheda dice che la linea è indicativa')
    hits = pg.evaluate('[...document.querySelectorAll("#pane .st-tappa-main, #pane .st-tappa-ref, #pane .st-viaggio")].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })')
    check(all(w >= 44 and hh >= 44 for w, hh in hits), 'tutti i bersagli da almeno 44 px: ' + str([x for x in hits if x[0] < 44 or x[1] < 44]))
    # una tappa dall'elenco: si accende sulla mappa
    pg.click('#pane .st-tappa >> nth=3 >> .st-tappa-main'); pg.wait_for_timeout(700)
    check(pg.evaluate('document.querySelectorAll("#pane .st-tappa")[3].classList.contains("on")'), 'riga accesa')
    eq(pg.inner_text('#pane .f-mondo-stop.on'), '4', 'segno 4 acceso sulla mappa')
    # torna ai luoghi
    pg.click('#pane .st-viaggio[data-viaggio="luoghi"]'); pg.wait_for_timeout(500)
    eq(pg.locator('#pane .f-mondo-stop').count(), 0, 'tappe tolte')
    eq(pg.get_attribute('#pane .f-mondo-route', 'd'), '', 'linea tolta')
    eq(pg.locator('#pane .st-viaggio-card').count(), 0, 'scheda del viaggio chiusa')


@test('phone')
def test_viaggi_esodo_tratteggiato_e_luogo_ripetuto(env, dev):
    pg = atlas(env, dev)
    pg.click('#pane .st-viaggio[data-viaggio="esodo"]'); pg.wait_for_timeout(700)
    check(pg.evaluate('document.querySelector("#pane .f-mondo-route").classList.contains("incerto")'), 'percorso incerto: linea tratteggiata')
    check('incerto' in pg.inner_text('#pane .st-viaggio-n') and '1446' in pg.inner_text('#pane .st-viaggio-s'), 'la scheda dice che data e percorso sono discussi')
    pg.click('#pane .st-viaggio[data-viaggio="paolo-1"]'); pg.wait_for_timeout(700)
    check(not pg.evaluate('document.querySelector("#pane .f-mondo-route").classList.contains("incerto")'), 'linea piena per un viaggio documentato')
    labels = pg.evaluate('[...document.querySelectorAll("#pane .f-mondo-stop")].map(e => e.textContent)')
    check('1·11' in labels, 'Antiochia, partenza e arrivo, ha un solo segno con i due numeri: ' + str(labels))


@test('phone')
def test_viaggi_passo_apre_il_lettore_e_tocco_sulla_mappa(env, dev):
    pg = atlas(env, dev)
    pg.click('#pane .st-viaggio[data-viaggio="abramo"]'); pg.wait_for_timeout(900)
    # tocco su un segno della mappa: si accende la riga
    r = pg.evaluate('(() => { const m = [...document.querySelectorAll("#pane .f-mondo-stop")].find(e => e.textContent === "1"); const b = m.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()')
    pg.mouse.click(r[0], r[1]); pg.wait_for_timeout(500)
    check(pg.evaluate('document.querySelectorAll("#pane .st-tappa")[0].classList.contains("on")'), 'toccando il segno 1 si accende la prima tappa')
    pg.click('#pane .st-tappa >> nth=0 >> .st-tappa-ref'); pg.wait_for_timeout(700)
    check(pg.is_visible('#text') and 'Genesi 11' in pg.inner_text('#ref-txt'), 'il passo apre Genesi 11: ' + pg.inner_text('#ref-txt'))
    pos = harness.lsj(pg, 'margine.pos', None)
    eq(pos[:2], [0, 11], 'la posizione salvata è Genesi 11 (non il capitolo che c\'era prima): ' + str(pos))
    eq([e for l in env.errs for e in l], [], 'nessun errore in console')
