"""Bibbia Studio (v2): ripresa della lettura (all'avvio si apre il lettore se l'ultima lettura è di meno di 20 minuti, altrimenti la Home;
«Riprendi» mostra capitolo e versetto e apre lì) e barra del versetto (riga fissa con quattro azioni, il resto in «Altro»)."""
import time
import harness
from harness import test, check, eq, lsj, ls, shot, PHONE
import t_v2 as base                      # avvio del lettore, selezione di un versetto, versetti selezionati


def boot(env, dev, storage=None):
    """Apre la v2 così com'è all'avvio (senza toccare nulla)"""
    pg = env.new(dev, wait=None, url='/v2/', storage=storage)
    pg.wait_for_selector('#tabs', state='attached')
    pg.wait_for_timeout(500)
    return pg

def minutes_ago(m): return str(int(time.time() * 1000) - m * 60 * 1000)

def in_view(pg, n, lo=30, hi=150):
    """Il versetto n è in vista, sotto la barra alta (che sta sopra i primi ~44 px)"""
    top = pg.evaluate('n=>{const e=document.querySelector(`#text .v[data-n="${n}"]`);return e?e.getBoundingClientRect().top:-9999}', n)
    return lo <= top <= hi, top

def box(pg, sel): return pg.evaluate('s=>{const r=document.querySelector(s).getBoundingClientRect();return {t:r.top,b:r.bottom,w:r.width,h:r.height}}', sel)


# ---- Avvio: lettore o Home ----

@test()
def test_riprendi_avvio_lettore_se_lettura_recente(env, dev):
    pg = boot(env, dev, storage={'margine.pos': '[41,3,7]', 'margine.v2.last': minutes_ago(3)})
    eq(pg.evaluate('document.body.dataset.sec'), 'bibbia', 'lettura di 3 minuti fa: si apre il lettore')
    check(pg.is_visible('#reader') and pg.is_hidden('#pane'), 'lettore a vista, Home nascosta')
    eq(pg.inner_text('#ref-txt'), 'Luca 3', 'capitolo salvato')
    pg.wait_for_selector('#text .v[data-n="7"]', state='attached')
    pg.wait_for_timeout(300)
    ok, top = in_view(pg, 7)
    check(ok, 'versetto 7 in vista all\'avvio: ' + str(top))


@test()
def test_riprendi_avvio_home_se_lettura_vecchia(env, dev):
    pg = boot(env, dev, storage={'margine.pos': '[41,3,7]', 'margine.v2.last': minutes_ago(25)})
    eq(pg.evaluate('document.body.dataset.sec'), 'home', 'lettura di 25 minuti fa: si apre la Home')
    eq(pg.inner_text('#pane .hm-title'), 'Home', 'titolo della Home')


@test()
def test_riprendi_avvio_home_senza_registro(env, dev):
    pg = boot(env, dev, storage={'margine.pos': '[41,3,7]'})
    eq(pg.evaluate('document.body.dataset.sec'), 'home', 'senza margine.v2.last: Home')


@test()
def test_riprendi_ricarica_stesso_punto(env, dev):
    pg = boot(env, dev, storage={'margine.pos': '[41,3,1]', 'margine.v2.last': minutes_ago(1)})
    pg.wait_for_selector('#text .v', state='attached'); pg.wait_for_timeout(300)
    pg.mouse.move(200, 400); pg.mouse.wheel(0, 700); pg.wait_for_timeout(900)     # scorrimento dell'utente: salva il versetto in cima
    v = lsj(pg, 'margine.pos')[2]
    check(int(ls(pg, 'margine.v2.last')) > int(time.time() * 1000) - 10000, 'lo scorrimento aggiorna anche il momento dell’ultima lettura')
    check(v > 1, 'il versetto in cima è stato salvato: ' + str(v))
    pg.reload(); pg.wait_for_selector('#text .v', state='attached'); pg.wait_for_timeout(400)
    eq(pg.evaluate('document.body.dataset.sec'), 'bibbia', 'dopo la ricarica si riapre il lettore')
    ok, top = in_view(pg, v)
    check(ok, f'dopo la ricarica il versetto {v} è in vista: {top}')


@test()
def test_riprendi_avvio_a_freddo_dopo_tocco_su_riprendi(env, dev):
    """Lettura ripresa dalla Home: il tocco conta come lettura, quindi la riapertura a freddo va nel lettore"""
    pg = boot(env, dev, storage={'margine.pos': '[41,3,7]'})
    pg.click('.hm-resume'); pg.wait_for_selector('#text .v[data-n="7"]', state='attached'); pg.wait_for_timeout(300)
    check(ls(pg, 'margine.v2.last'), 'lettura registrata')
    pg.reload(); pg.wait_for_selector('#text .v', state='attached'); pg.wait_for_timeout(400)
    eq(pg.evaluate('document.body.dataset.sec'), 'bibbia', 'riavvio entro 20 minuti: lettore')


# ---- Home: «Riprendi» con capitolo e versetto ----

@test()
def test_riprendi_card_con_capitolo_e_versetto(env, dev):
    pg = boot(env, dev, storage={'margine.pos': '[41,3,7]'})
    pg.wait_for_selector('#pane .hm-title', state='attached'); pg.wait_for_timeout(200)
    eq(pg.inner_text('#pane .hm-resume-t'), 'Luca 3,7', 'riferimento preciso')
    check(pg.get_attribute('#pane .hm-resume', 'aria-label') == 'Riprendi da Luca 3,7', 'etichetta accessibile con il versetto')
    check(pg.evaluate('document.querySelectorAll("#pane .hm-resume").length') == 1, 'una sola scheda «Riprendi», in cima')
    check(pg.evaluate('document.querySelector("#pane .hm-sec").contains(document.querySelector("#pane .hm-resume"))'), 'la scheda è nella prima sezione')


@test()
def test_riprendi_un_tocco_apre_il_versetto(env, dev):
    pg = boot(env, dev, storage={'margine.pos': '[41,3,7]'})
    pg.wait_for_selector('#pane .hm-title', state='attached'); pg.wait_for_timeout(200)
    pg.click('.hm-resume')
    pg.wait_for_selector('#text .v[data-n="7"]', state='attached'); pg.wait_for_timeout(300)
    eq(pg.inner_text('#ref-txt'), 'Luca 3', 'si apre il capitolo giusto')
    eq(pg.evaluate('document.body.dataset.sec'), 'bibbia', 'si passa al lettore')
    ok, top = in_view(pg, 7)
    check(ok, 'versetto 7 in vista dopo il tocco: ' + str(top))


# ---- Barra del versetto: riga fissa + «Altro» ----

FIXED = ['act-med', 'act-copy', 'act-altro']

@test()
def test_barra_riga_fissa_con_tre_azioni(env, dev):
    pg = base.v2(env, dev)
    base.tap_verse(pg, 1)
    check(pg.is_visible('#actions'), 'barra visibile con un versetto')
    ids = pg.evaluate('[...document.querySelectorAll(".act-row > button")].map(b => b.id)')
    eq(ids, FIXED, 'le tre azioni in ordine')
    for i in FIXED:
        b = box(pg, '#' + i)
        check(b['w'] >= 44 and b['h'] >= 44, f'{i} tocco di almeno 44 px: {b}')
        check(pg.get_attribute('#' + i, 'aria-label'), f'{i} con aria-label')
        eq(pg.evaluate(f'document.getElementById("{i}").tagName'), 'BUTTON', f'{i} è un pulsante vero')
    eq(pg.get_attribute('#act-altro', 'aria-expanded'), 'false', 'Altro chiuso')
    check(pg.evaluate('!document.getElementById("act-share") && !document.getElementById("act-bm")'), 'segnalibro e condividi non nella riga')
    check(not pg.evaluate('document.getElementById("act-more").offsetParent'), 'pannello chiuso')
    v1 = box(pg, '#text .v.sel'); bar = box(pg, '#actions')
    check(v1['b'] <= bar['t'] + 1, f'il versetto selezionato non sta sotto la barra: {v1} {bar}')
    shot(pg, 'v2-barra-un-versetto-' + dev)


@test()
def test_barra_altro_apre_la_parte_espansa(env, dev):
    pg = base.v2(env, dev)
    base.tap_verse(pg, 1)
    pg.click('#act-altro'); pg.wait_for_timeout(200)
    check(pg.is_visible('#act-more'), 'Altro apre il pannello')
    eq(pg.get_attribute('#act-altro', 'aria-expanded'), 'true', 'aria-expanded su Altro')
    eq(pg.get_attribute('#act-grab', 'aria-expanded'), 'true', 'la maniglia segue lo stato')
    check(pg.is_visible('#act-bm') and pg.is_visible('#act-share'), 'segnalibro e condividi nel pannello')
    check(pg.is_visible('#act-more .nuova-med'), '«Nuova meditazione» nel pannello')
    bar = box(pg, '#actions'); v1 = box(pg, '#text .v.sel')
    check(bar['h'] <= 844 * 0.72 + 1, 'la parte espansa resta sotto il 72% dello schermo: ' + str(bar['h']))
    check(v1['b'] <= bar['t'] + 1, f'il versetto resta sopra la barra espansa: {v1} {bar}')
    check(pg.is_visible('#act-med') and pg.is_visible('#act-copy'), 'la riga fissa resta visibile con il pannello aperto')
    shot(pg, 'v2-barra-espansa-' + dev)
    pg.click('#act-altro'); pg.wait_for_timeout(120)
    check(pg.is_hidden('#act-more'), 'Altro richiude il pannello')


@test()
def test_barra_non_copre_il_versetto_selezionato(env, dev):
    """Un versetto nel punto in cui la barra chiusa comincerebbe a coprirlo: alla selezione il testo scorre in su"""
    pg = base.v2(env, dev)
    # si scorre fino al primo versetto che sta nella zona della barra chiusa (circa gli ultimi 94 px dello schermo)
    n = pg.evaluate("()=>{for(let k=0;k<30;k++){const vs=[...document.querySelectorAll('#text .v:not(.cmp)')];const e=vs.find(x=>x.getBoundingClientRect().top>=innerHeight-94);if(e){window.scrollBy(0,e.getBoundingClientRect().top-(innerHeight-94));return Number(e.dataset.n);}window.scrollBy(0,400);}return null;}")
    check(n is not None, 'versetto in basso trovato')
    pg.wait_for_timeout(250)
    # un punto del versetto che non sia coperto dai pulsanti Precedente/Successivo (sotto la barra delle sezioni)
    r = pg.evaluate('''n=>{const sp=document.querySelector(`#text .v[data-n="${n}"]`);
        for (const q of sp.getClientRects()) for (let x=q.left+4; x<q.right-4; x+=6) {
          const y=q.top+q.height/2, e=document.elementFromPoint(x,y); if (e && sp.contains(e)) return [x,y]; }
        return null;}''', n)
    check(r is not None, 'punto del versetto visibile')
    pg.mouse.click(r[0], r[1]); pg.wait_for_timeout(500)          # la barra finisce la sua comparsa (320 ms)
    eq(base.selected(pg), [n], 'versetto selezionato')
    bar = box(pg, '#actions'); vn = box(pg, '#text .v.sel')
    check(vn['b'] <= bar['t'] + 1, f'il versetto selezionato non è coperto dalla barra: {vn} {bar}')


@test()
def test_barra_colori_sempre_in_vista(env, dev):
    """I colori stanno sopra le azioni appena si seleziona un versetto: un tocco colora, un altro toglie"""
    pg = base.v2(env, dev)
    base.tap_verse(pg, 2)
    check(pg.is_visible('#dots'), 'colori visibili appena c\'è una selezione')
    check(pg.evaluate('!document.getElementById("act-hl")'), 'niente pulsante «Evidenzia»: i colori sono già lì')
    labels = pg.evaluate('[...document.querySelectorAll("#dots .dot .dn")].map(e=>e.textContent)')
    eq(len(labels), 5, 'cinque colori'); check(all(labels), 'ogni colore ha il suo significato scritto sotto: ' + str(labels))
    for i in range(5):
        b = box(pg, f'#dots .dot.k{i}'); check(b['w'] >= 44 and b['h'] >= 44, f'colore {i} da almeno 44 px: {b}')
    pg.click('#dots .dot.k2'); pg.wait_for_timeout(120)
    eq(lsj(pg, 'margine.nota.42.1.2', {}).get('color'), 2, 'colore applicato al versetto')
    eq(pg.get_attribute('#dots .dot.k2', 'aria-pressed'), 'true', 'il colore attivo è segnato')
    v = box(pg, '#text .v.sel'); bar = box(pg, '#actions')
    check(v['b'] <= bar['t'] + 1, f'il versetto resta sopra la barra: {v} {bar}')
    pg.click('#dots .dot.k2'); pg.wait_for_timeout(120)
    check(lsj(pg, 'margine.nota.42.1.2', {}).get('color') is None, 'un secondo tocco toglie il colore')


@test()
def test_barra_segnalibro_e_condividi_in_altro(env, dev):
    pg = base.v2(env, dev)
    base.tap_verse(pg, 1)
    pg.click('#act-altro'); pg.wait_for_timeout(120)
    pg.click('#act-more #act-bm'); pg.wait_for_timeout(150)
    bm = lsj(pg, 'margine.bm', [])
    check(any(m[:3] == [42, 1, 1] for m in bm), 'segnalibro salvato da Altro: ' + str(bm))
    eq(pg.get_attribute('#act-more #act-bm', 'aria-pressed'), 'true', 'stato del segnalibro nel pannello')
    check('Togli segnalibro' in pg.inner_text('#act-more'), 'etichetta che cambia')


@test()
def test_barra_tastiera(env, dev):
    pg = base.v2(env, dev)
    base.tap_verse(pg, 1)
    pg.focus('#act-altro'); pg.keyboard.press('Enter'); pg.wait_for_timeout(150)
    check(pg.is_visible('#act-more'), 'Invio su Altro apre il pannello (tastiera)')
    pg.focus('#act-altro'); pg.keyboard.press(' '); pg.wait_for_timeout(150)
    check(pg.is_hidden('#act-more'), 'Spazio su Altro chiude il pannello (tastiera)')
    pg.focus('#dots .dot.k0'); pg.keyboard.press('Enter'); pg.wait_for_timeout(120)
    eq(lsj(pg, 'margine.nota.42.1.1', {}).get('color'), 0, 'Invio su un colore lo applica (tastiera)')
