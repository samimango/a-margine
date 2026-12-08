"""Bibbia Studio (v2) · collegamento a Google più semplice e stato sempre visibile:
- foglio «Collega Google»: «Incolla dagli appunti», un solo campo per il link intero (#setup=…) o per indirizzo e chiave;
  il link intero si collega da solo;
- Aa › Account: «Copia link di collegamento» (solo se collegato), la chiave non compare mai sullo schermo;
- Home: riga di stato in alto nei quattro stati (non collegato, sincronizzato, in attesa di rete, conflitti).
Backend finto (tests/gas_host.js, indirizzo e chiave di prova). Screenshot in /tmp/ga/shots/ (cartella di consegna)."""
import json
from urllib.parse import quote
import harness
from harness import test, check, eq, ls, lsj, Srv, GAS_URL, KEY
import t_v2 as base

OUT = harness.ROOT / 'shots'
OUT.mkdir(exist_ok=True)
OLD_LINK = 'https://samimango.github.io/a-margine/#setup=' + quote(GAS_URL + '|' + KEY)
TOAST_COPIED = 'Link copiato. Non condividerlo: dà accesso alle tue note.'


def new_srv(env, fail=False):
    """Il servizio di prova: chiuso alla fine del test insieme all'ambiente"""
    srv = Srv(); srv.fail = fail; env.srvs.append(srv)
    return srv


def sheet_title(pg): return pg.inner_text('#sheet .sheet-head h2')
def open_connect(pg):
    pg.click('#conn'); pg.wait_for_selector('.panel input[aria-label="Link di collegamento"]')
def link_field(pg): return '.panel input[aria-label="Link di collegamento"]'
def set_clip(pg, text): pg.evaluate('t=>navigator.clipboard.writeText(t)', text); pg.wait_for_timeout(80)
def get_clip(pg): return pg.evaluate('()=>navigator.clipboard.readText()')
def msg_text(pg): return pg.inner_text('.panel [role=status]')
def open_aa_row(pg, label):
    pg.click('#btn-aa'); pg.wait_for_selector('#sheet .panel')
    pg.click(f'#sheet .row:has-text("{label}")'); pg.wait_for_timeout(200)
def home_row(pg): return pg.query_selector('#pane .hm-syncrow')


# ---------- Foglio «Collega Google»: incolla dagli appunti ----------

@test()
def test_google_incolla_dagli_appunti_collega_da_solo(env, dev):
    """Link intero negli appunti: «Incolla dagli appunti» lo legge, lo mette nel campo e collega senza altri passaggi"""
    pg = base.start(env, dev, configured=False, url='/v2/', srv=new_srv(env))
    set_clip(pg, OLD_LINK)
    open_connect(pg)
    check(pg.is_visible('.panel button:has-text("Incolla dagli appunti")'), 'pulsante «Incolla dagli appunti»')
    check('Copia il link di collegamento dal dispositivo già collegato' in pg.inner_text('#sheet'), 'testo di aiuto')
    pg.click('.panel button:has-text("Incolla dagli appunti")')
    pg.wait_for_selector('#conn', state='hidden', timeout=8000)
    eq(lsj(pg, 'margine.api', {}).get('url'), GAS_URL, 'indirizzo salvato dal link negli appunti')
    eq(lsj(pg, 'margine.api', {}).get('key'), KEY, 'chiave salvata dal link negli appunti')
    check(KEY not in pg.evaluate('document.body.innerText'), 'la chiave non compare sullo schermo')
    check(len(pg.srv.chapters()) >= 1, 'collegato: capitolo letto dal servizio')


@test()
def test_google_incolla_appunti_vuoti_e_link_sbagliato(env, dev):
    """Appunti vuoti o con un testo che non è un link: messaggio chiaro in italiano, nulla salvato"""
    pg = base.start(env, dev, configured=False, url='/v2/', srv=new_srv(env))
    open_connect(pg)
    set_clip(pg, '')
    pg.click('.panel button:has-text("Incolla dagli appunti")'); pg.wait_for_timeout(200)
    check('Negli appunti non c’è nulla' in msg_text(pg), 'appunti vuoti: ' + msg_text(pg))
    set_clip(pg, 'https://example.com/pagina')
    pg.click('.panel button:has-text("Incolla dagli appunti")'); pg.wait_for_timeout(200)
    eq(pg.input_value(link_field(pg)), 'https://example.com/pagina', 'il testo va nel campo')
    check(not ls(pg, 'margine.api'), 'nulla salvato')
    pg.click('.panel button:has-text("Collega")'); pg.wait_for_timeout(200)
    check('Il link non sembra valido' in msg_text(pg), 'messaggio per link sbagliato: ' + msg_text(pg))
    check(not ls(pg, 'margine.api'), 'ancora nulla salvato')


@test()
def test_google_campo_unico_indirizzo_e_chiave(env, dev):
    """Un solo campo: «indirizzo|chiave» oppure «indirizzo» e «chiave: …» su righe diverse, puliti come gli altri campi"""
    pg = base.start(env, dev, configured=False, url='/v2/', srv=new_srv(env))
    open_connect(pg)
    pg.fill(link_field(pg), GAS_URL + ' chiave: ' + KEY)
    pg.click('.panel button:has-text("Collega")')
    pg.wait_for_selector('#conn', state='hidden', timeout=8000)
    eq(lsj(pg, 'margine.api', {}).get('key'), KEY, 'chiave presa dalla riga «chiave: …»')
    eq(lsj(pg, 'margine.api', {}).get('url'), GAS_URL, 'indirizzo preso dal campo unico')


@test()
def test_google_link_incollato_nel_campo_collega_da_solo(env, dev):
    """Incollato direttamente nel campo, un link intero si collega senza toccare «Collega»"""
    pg = base.start(env, dev, configured=False, url='/v2/', srv=new_srv(env))
    open_connect(pg)
    pg.evaluate('''([sel, v]) => { const f = document.querySelector(sel); f.value = v; f.dispatchEvent(new Event('paste', {bubbles: true})); }''',
                [link_field(pg), OLD_LINK])
    pg.wait_for_selector('#conn', state='hidden', timeout=8000)
    eq(lsj(pg, 'margine.api', {}).get('key'), KEY, 'collegato dal solo incolla')


# ---------- Aa › Account: copia link di collegamento ----------

@test()
def test_google_copia_link_negli_appunti(env, dev):
    """Collegato: «Copia link di collegamento» mette negli appunti il #setup=… con indirizzo e chiave; toast; la chiave non è nel DOM"""
    pg = base.start(env, dev, url='/v2/', srv=new_srv(env))
    open_aa_row(pg, 'Copia link di collegamento')
    pg.wait_for_selector('#toast:not([hidden])', timeout=3000)
    eq(pg.inner_text('#toast'), TOAST_COPIED, 'toast di avviso')
    text = get_clip(pg)
    check('#setup=' in text, 'negli appunti c’è il link #setup=: ' + text[:40])
    # il link copiato, aperto in una pagina nuova (come un altro dispositivo), viene riconosciuto all’avvio
    other = base.start(env, dev, configured=False, url=text[text.index('/v2/'):], srv=new_srv(env))
    eq(lsj(other, 'margine.api', {}).get('url'), GAS_URL, 'indirizzo salvato dal link copiato')
    eq(lsj(other, 'margine.api', {}).get('key'), KEY, 'chiave salvata dal link copiato')
    eq(other.evaluate('location.hash'), '', 'l’indirizzo è ripulito')
    dom = pg.evaluate('document.documentElement.outerHTML')
    check(KEY not in dom and 'setup=' not in pg.evaluate('document.body.innerText'), 'la chiave non compare nel DOM né nel testo visibile')
    check(KEY not in pg.evaluate('document.getElementById("sheet").innerHTML'), 'la chiave non compare nel foglio')
    check('<svg' not in pg.inner_text('#sheet'), 'le righe dell’Account non mostrano markup SVG come testo')


@test()
def test_google_copia_link_solo_se_collegato(env, dev):
    """Non collegato: la riga «Copia link di collegamento» non c’è"""
    pg = base.start(env, dev, configured=False, url='/v2/', srv=new_srv(env))
    pg.click('#btn-aa'); pg.wait_for_selector('#sheet .panel'); pg.wait_for_timeout(150)
    check(pg.is_visible('#sheet .row:has-text("Account Google")'), 'riga Account Google presente')
    check(pg.query_selector('#sheet .row:has-text("Copia link di collegamento")') is None, 'nessuna copia del link se non collegato')


# ---------- Home: riga di stato in alto, quattro stati ----------

@test()
def test_google_home_stato_non_collegato(env, dev):
    """Non collegato: «Non collegato · Collega Google» in alto; toccandola si apre «Collega Google»"""
    pg = base.start(env, dev, configured=False, url='/v2/', srv=new_srv(env), wait='#text .v')
    pg.click('#tabs [data-sec="home"]'); pg.wait_for_selector('#pane .hm-syncrow')
    row = home_row(pg)
    eq(row.inner_text(), 'Non collegato · Collega Google', 'testo')
    eq(row.get_attribute('data-kind'), 'local', 'stato')
    pg.click('#pane .hm-syncrow'); pg.wait_for_selector('#sheet .sheet-head h2')
    eq(sheet_title(pg), 'Collega Google', 'tocco → foglio collega')


@test()
def test_google_home_stato_sincronizzato(env, dev):
    """Collegato e sincronizzato: «Sincronizzato · …»; tocco → foglio «Sincronizzazione» con «Sincronizza ora»"""
    pg = base.start(env, dev, url='/v2/', srv=new_srv(env), wait='#text .v')
    pg.click('#tabs [data-sec="home"]'); pg.wait_for_selector('#pane .hm-syncrow')
    pg.wait_for_function('()=>document.querySelector("#pane .hm-syncrow").dataset.kind==="ok"', timeout=8000)
    check(home_row(pg).inner_text().startswith('Sincronizzato'), 'testo: ' + home_row(pg).inner_text())
    check(pg.evaluate('document.querySelector("#pane .hm-syncrow").getBoundingClientRect().top < document.querySelector("#pane .hm-resume").getBoundingClientRect().top'),
          'la riga è sopra «Riprendi la lettura»')
    pg.click('#pane .hm-syncrow'); pg.wait_for_selector('#sheet .sheet-head h2')
    eq(sheet_title(pg), 'Sincronizzazione', 'tocco → foglio stato')
    check(pg.is_visible('#sheet button:has-text("Sincronizza ora")'), 'pulsante «Sincronizza ora»')


@test()
def test_google_home_stato_in_attesa_di_rete(env, dev):
    """Senza rete con una modifica in coda: «In attesa di rete · 1 modifica da inviare»"""
    srv = new_srv(env, fail=True)
    pend = {'42.1.1.note': {'rev': 0, 'value': 'prova offline'}}
    pg = base.start(env, dev, url='/v2/', srv=srv, wait='#text .v',
                    storage={'margine.pending.v1': json.dumps(pend)})
    pg.click('#tabs [data-sec="home"]'); pg.wait_for_selector('#pane .hm-syncrow')
    pg.wait_for_function('()=>document.querySelector("#pane .hm-syncrow").dataset.kind==="offline"', timeout=8000)
    eq(home_row(pg).inner_text(), 'In attesa di rete · 1 modifica da inviare', 'testo')
    pg.click('#pane .hm-syncrow'); pg.wait_for_selector('#sheet .sheet-head h2')
    eq(sheet_title(pg), 'Sincronizzazione', 'tocco → foglio stato')


@test()
def test_google_home_stato_conflitti(env, dev):
    """Conflitti da confrontare: «Conflitti da risolvere · …»; tocco → foglio «Due versioni diverse»"""
    srv = new_srv(env, fail=True)
    pend = {'42.1.1.note': {'rev': 0, 'value': 'versione del dispositivo', 'conflict': True}}
    pg = base.start(env, dev, url='/v2/', srv=srv, wait='#text .v',
                    storage={'margine.pending.v1': json.dumps(pend)})
    pg.click('#tabs [data-sec="home"]'); pg.wait_for_selector('#pane .hm-syncrow')
    pg.wait_for_function('()=>document.querySelector("#pane .hm-syncrow").dataset.kind==="conflict"', timeout=8000)
    eq(home_row(pg).inner_text(), 'Conflitti da risolvere · 1 modifica', 'testo')
    pg.click('#pane .hm-syncrow'); pg.wait_for_selector('#sheet .sheet-head h2')
    eq(sheet_title(pg), 'Due versioni diverse', 'tocco → foglio conflitti')


@test('phone')
def test_google_home_testi_delle_righe(env, dev):
    """Testi della riga Home per ogni stato, compreso il tempo trascorso («2 min fa»)"""
    import time
    pg = base.start(env, dev, url='/v2/', srv=new_srv(env), wait='#text .v')
    now = int(time.time() * 1000)
    cases = [
        ({'kind': 'local'}, 'Non collegato · Collega Google'),
        ({'kind': 'ok', 'at': now - 2 * 60000}, 'Sincronizzato · 2 min fa'),
        ({'kind': 'ok', 'at': now}, 'Sincronizzato · poco fa'),
        ({'kind': 'offline', 'queued': 3}, 'In attesa di rete · 3 modifiche da inviare'),
        ({'kind': 'offline', 'queued': 1}, 'In attesa di rete · 1 modifica da inviare'),
        ({'kind': 'conflict', 'conflicts': 2}, 'Conflitti da risolvere · 2 modifiche'),
    ]
    for info, want in cases:
        got = pg.evaluate('i=>import("/v2/syncui.js").then(m=>m.homeLine(Object.assign({conflicts:0,queued:0,rejected:0,at:0,msg:""},i)))', info)
        eq(got, want, 'testo per ' + str(info))


@test('phone')
def test_google_schermate_iphone(env, dev):
    """Screenshot 390x844 in /tmp/ga/shots: Home nei quattro stati, foglio «Collega Google», Aa › Account"""
    import time
    def home(name, kind, **kw):
        pg = base.start(env, dev, url='/v2/', srv=kw.pop('srv', None) or new_srv(env), wait='#text .v', **kw)
        pg.click('#tabs [data-sec="home"]'); pg.wait_for_selector('#pane .hm-syncrow')
        pg.wait_for_function('k=>document.querySelector("#pane .hm-syncrow").dataset.kind===k', arg=kind, timeout=8000)
        pg.wait_for_timeout(300)
        pg.screenshot(path=str(OUT / f'home-{name}-390x844.png'))
        return pg
    home('stato-non-collegato', 'local', configured=False)
    home('stato-sincronizzato', 'ok')
    home('stato-in-attesa-di-rete', 'offline', srv=new_srv(env, fail=True),
         storage={'margine.pending.v1': json.dumps({'42.1.1.note': {'rev': 0, 'value': 'prova offline'}})})
    home('stato-conflitti', 'conflict', srv=new_srv(env, fail=True),
         storage={'margine.pending.v1': json.dumps({'42.1.1.note': {'rev': 0, 'value': 'versione del dispositivo', 'conflict': True}})})
    pg = base.start(env, dev, configured=False, url='/v2/', srv=new_srv(env))
    open_connect(pg); pg.wait_for_timeout(200)
    pg.screenshot(path=str(OUT / 'foglio-collega-google-390x844.png'))
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg = base.start(env, dev, url='/v2/', srv=new_srv(env))
    pg.click('#btn-aa'); pg.wait_for_selector('#sheet .panel'); pg.wait_for_timeout(300)
    pg.evaluate('()=>[...document.querySelectorAll("#sheet .row")].find(r=>r.textContent.includes("Copia link di collegamento"))?.scrollIntoView({block:"center"})'); pg.wait_for_timeout(300)
    pg.screenshot(path=str(OUT / 'aa-account-copia-link-390x844.png'))
