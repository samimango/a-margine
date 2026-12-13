"""Bibbia Studio (v2) · chiudere i fogli e la barra del versetto col dito (tocchi veri via CDP):
dalla maniglia, dal titolo, dal contenuto quando è in cima; «Fine», fuori dal foglio; la barra segue il dito."""
import harness
import t_v2 as base
from harness import test, check, eq


def drag(pg, x, y0, y1, steps=8, pause=16):
    s = pg.context.new_cdp_session(pg)                 # una sola sessione per tutto il gesto
    send = lambda kind, y: s.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if kind == 'touchEnd' else [{'x': x, 'y': y}]})
    send('touchStart', y0)
    for i in range(1, steps + 1):
        pg.wait_for_timeout(pause); send('touchMove', y0 + (y1 - y0) * i / steps)
    pg.wait_for_timeout(pause); send('touchEnd', y1)
    s.detach()


def rect(pg, sel):
    return pg.evaluate('s => { const r = document.querySelector(s).getBoundingClientRect(); return {x: r.x, y: r.y, w: r.width, h: r.height}; }', sel)


def open_aa(pg):
    pg.click('#btn-aa'); pg.wait_for_selector('#sheet.open .panel'); pg.wait_for_timeout(420)


def closed(pg):
    pg.wait_for_timeout(420)
    return pg.evaluate('document.getElementById("sheet").hidden')


@test('phone')
def test_chiudi_foglio_dalla_maniglia_e_dal_titolo(env, dev):
    pg = base.v2(env, dev)
    for sel in ('#sheet .sheet-grab', '#sheet .sheet-head h2'):
        open_aa(pg)
        r = rect(pg, sel)
        drag(pg, r['x'] + r['w'] / 2, r['y'] + r['h'] / 2, r['y'] + r['h'] / 2 + 260)
        check(closed(pg), 'trascinando giù da ' + sel + ' il foglio si chiude')
    open_aa(pg)
    r = rect(pg, '#sheet .sheet-grab')
    check(r['h'] >= 28, 'zona della maniglia alta almeno 28 px: ' + str(r['h']))
    drag(pg, r['x'] + r['w'] / 2, r['y'] + 10, r['y'] + 40, steps=4, pause=60)      # tiro corto e lento: torna su
    check(not closed(pg), 'un tiro corto non chiude')
    eq(pg.evaluate('document.querySelector("#sheet .panel").style.transform'), '', 'il foglio torna al suo posto')


@test('phone')
def test_chiudi_foglio_dal_contenuto_in_cima_ma_non_se_scorre(env, dev):
    pg = base.v2(env, dev)
    open_aa(pg)
    b = rect(pg, '#sheet .sheet-body')
    x = b['x'] + 24
    # contenuto in cima: tirare giù chiude
    drag(pg, x, b['y'] + 30, b['y'] + 330)
    check(closed(pg), 'dal contenuto in cima, tirando giù, il foglio si chiude')
    # contenuto scorso: lo stesso gesto fa scorrere, non chiude
    open_aa(pg)
    pg.evaluate('document.querySelector("#sheet .sheet-body").scrollTop = 200'); pg.wait_for_timeout(80)
    check(pg.evaluate('document.querySelector("#sheet .sheet-body").scrollTop') > 100, 'il foglio Aa ha contenuto da scorrere')
    drag(pg, x, b['y'] + 60, b['y'] + 200)
    check(not closed(pg), 'se il contenuto non è in cima il gesto non chiude il foglio')
    # tirare su dal contenuto in cima scorre soltanto
    pg.evaluate('document.querySelector("#sheet .sheet-body").scrollTop = 0'); pg.wait_for_timeout(80)
    drag(pg, x, b['y'] + 300, b['y'] + 80)
    check(not closed(pg), 'tirare su non chiude')


@test('phone')
def test_chiudi_foglio_con_fine_e_toccando_fuori(env, dev):
    pg = base.v2(env, dev)
    open_aa(pg)
    pg.tap('#sheet .sh-done'); check(closed(pg), '«Fine» chiude')
    open_aa(pg)
    p = rect(pg, '#sheet .panel')
    pg.touchscreen.tap(195, max(8, p['y'] - 30)); check(closed(pg), 'un tocco fuori dal foglio chiude')
    check(pg.evaluate('!document.querySelector("#app, main, body > *[inert]")?.inert'), 'lo sfondo torna toccabile')
    # impostazioni dalla Home (ingranaggio)
    pg.tap('#tabs [data-sec="home"]'); pg.wait_for_selector('#pane .hm-settings-btn'); pg.wait_for_timeout(300)
    pg.tap('#pane .hm-settings-btn'); pg.wait_for_selector('#sheet.open .panel'); pg.wait_for_timeout(420)
    r = rect(pg, '#sheet .sheet-head h2')
    drag(pg, r['x'] + r['w'] / 2, r['y'] + r['h'] / 2, r['y'] + 300)
    check(closed(pg), 'anche le Impostazioni si chiudono trascinando il titolo')
    pg.tap('#tabs [data-sec="studio"]'); pg.wait_for_timeout(500)
    eq(pg.evaluate('document.body.dataset.sec'), 'studio', 'dopo la chiusura le sezioni rispondono')


@test('phone')
def test_chiudi_barra_del_versetto_col_dito(env, dev):
    pg = base.v2(env, dev)
    base.tap_verse(pg, 2); pg.wait_for_timeout(350)
    check(pg.evaluate('document.body.classList.contains("sel-on")'), 'barra aperta')
    # dal riferimento a sinistra (non solo dalla maniglia): giù chiude
    r = rect(pg, '#act-ref')
    drag(pg, r['x'] + 20, r['y'] + r['h'] / 2, r['y'] + 140)
    pg.wait_for_timeout(350)
    check(not pg.evaluate('document.body.classList.contains("sel-on")'), 'trascinando giù la riga alta la barra si chiude')
    eq(pg.locator('#text .v.sel').count(), 0, 'e la selezione è tolta')
    # espansa: il primo tiro richiude «Altro», il secondo chiude la barra
    base.tap_verse(pg, 3); pg.wait_for_timeout(350)
    pg.tap('#act-altro'); pg.wait_for_timeout(350)
    eq(pg.get_attribute('#act-grab', 'aria-expanded'), 'true', '«Altro» aperto')
    g = rect(pg, '#act-grab')
    drag(pg, g['x'] + g['w'] / 2, g['y'] + g['h'] / 2, g['y'] + 160); pg.wait_for_timeout(350)
    eq(pg.get_attribute('#act-grab', 'aria-expanded'), 'false', 'il primo tiro richiude la parte espansa')
    check(pg.evaluate('document.body.classList.contains("sel-on")'), 'la barra resta')
    eq(pg.evaluate('document.getElementById("actions").style.transform'), '', 'la barra torna al suo posto dopo il gesto')
    g = rect(pg, '#act-grab')
    drag(pg, g['x'] + g['w'] / 2, g['y'] + g['h'] / 2, g['y'] + 160); pg.wait_for_timeout(350)
    check(not pg.evaluate('document.body.classList.contains("sel-on")'), 'il secondo tiro chiude la barra')
    # tiro corto: resta; «Annulla» chiude; tocco sulla maniglia espande
    base.tap_verse(pg, 2); pg.wait_for_timeout(350)
    g = rect(pg, '#act-grab')
    drag(pg, g['x'] + g['w'] / 2, g['y'] + g['h'] / 2, g['y'] + g['h'] / 2 + 12, steps=3, pause=70); pg.wait_for_timeout(300)
    check(pg.evaluate('document.body.classList.contains("sel-on")'), 'un tiro corto non chiude')
    pg.tap('#act-grab'); pg.wait_for_timeout(300)
    eq(pg.get_attribute('#act-grab', 'aria-expanded'), 'true', 'un tocco sulla maniglia espande')
    pg.tap('#act-cancel'); pg.wait_for_timeout(300)
    check(not pg.evaluate('document.body.classList.contains("sel-on")'), '«Annulla» chiude sempre')
    eq([e for l in env.errs for e in l], [], 'nessun errore in console')


def swipe(pg, x0, x1, y, steps=8, pause=16):
    s = pg.context.new_cdp_session(pg)
    send = lambda kind, x: s.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if kind == 'touchEnd' else [{'x': x, 'y': y}]})
    send('touchStart', x0)
    for i in range(1, steps + 1):
        pg.wait_for_timeout(pause); send('touchMove', x0 + (x1 - x0) * i / steps)
    pg.wait_for_timeout(pause); send('touchEnd', x1)
    s.detach()


@test('phone')
def test_dito_vero_cambia_capitolo_e_torna_dal_bordo(env, dev):
    """Gli stessi gesti con tocchi veri (non il mouse): capitolo successivo e precedente, ritorno dal bordo in Studio"""
    pg = base.v2(env, dev)
    eq(pg.inner_text('#ref-txt'), 'Giovanni 1', 'si parte da Giovanni 1')
    swipe(pg, 320, 60, 420); pg.wait_for_timeout(900)
    eq(pg.inner_text('#ref-txt'), 'Giovanni 2', 'dito verso sinistra: capitolo successivo')
    swipe(pg, 80, 340, 420); pg.wait_for_timeout(900)
    eq(pg.inner_text('#ref-txt'), 'Giovanni 1', 'dito verso destra: capitolo precedente')
    eq(pg.evaluate('document.getElementById("text").style.transform'), '', 'il testo è al suo posto')
    pg.tap('#tabs [data-sec="studio"]'); pg.wait_for_selector('#pane .st-li')
    pg.tap('#pane .st-li:has-text("Misure e monete")'); pg.wait_for_selector('#pane .st-back'); pg.wait_for_timeout(400)
    swipe(pg, 6, 300, 420); pg.wait_for_timeout(700)
    check(pg.locator('#pane .st-search').count() == 1, 'dal bordo sinistro si torna all\'elenco di Studio')
