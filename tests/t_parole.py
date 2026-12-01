"""Parole toccabili (misure, luoghi, personaggi), schede a foglio, conversione numerica e interruttori «Parole spiegate»."""
from harness import *
from urllib.parse import quote

MT25 = {
    15: 'E a uno diede cinque talenti, a un altro due, a un altro uno; a ciascuno secondo la sua capacità; e partì. Talentoso non conta.',
    16: 'Quello dei cinque talenti andò a Gerusalemme e a Betania, poi scese a Gerico presso Abramo.',
    17: 'Maria e Giovanni parlarono con Giacomo ed Erode; Giuda ascoltò. Mosè e Davide, Pietro e Paolo.',
    18: 'Pagò cento denari per una misura di grano e un cubito di stoffa. Il mare era calmo e il dito indicava il cielo.',
    19: 'Dopo molto tempo, il padrone di quei servitori tornò.',
}
CARD = '.sheet .f-parole-sheet'


def fixture(srv, book, ch, verses):
    html = '<div id="brano"><h1>%s %d</h1><p>' % (book, ch) + ''.join('<strong>%d</strong>&nbsp;%s ' % (n, t) for n, t in verses.items()) + '</p></div>'
    srv.host.call(cmd='fixture', sub=quote('"riferimento":"%s %d"' % (book, ch), safe=''), body=json.dumps(html))


def page(env, dev, verses=None, book='Matteo', b=39, ch=25, **kw):
    srv = Srv(); env.srvs.append(srv)
    fixture(srv, book, ch, verses or MT25)
    pg = env.new(dev, srv=srv, **kw)
    open_ref(pg, b, ch, 15)
    pg.wait_for_selector('#v15'); pg.wait_for_timeout(300)
    return pg


def words(pg, kind): return pg.eval_on_selector_all('.f-parole-w.f-parole-' + kind, 'els=>els.map(e=>e.textContent)')
def set_switch(pg, key, on):
    pg.click('#typoBtn'); pg.wait_for_selector('.f-aspetto-row')
    cur = pg.get_attribute(f'.f-aspetto-row[data-key={key}]', 'aria-checked') == 'true'
    if cur != on: pg.click(f'.f-aspetto-row[data-key={key}]')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250)
def open_settings(pg):
    pg.evaluate("import('/js/core/router.js').then(r=>r.go('impostazioni'))"); pg.wait_for_selector('.f-parole-srow'); pg.wait_for_timeout(200)


@test()
def parole_misure_sottolineate_per_impostazione_predefinita(env, dev):
    pg = page(env, dev)
    w = words(pg, 'misura'); eq(w, ['talenti', 'talenti', 'denari', 'cubito'], 'solo misure intere; «misura», «dito», «Talentoso» no')
    eq(pg.locator('.f-parole-luogo, .f-parole-persona').count(), 0, 'luoghi e personaggi spenti di serie')
    eq(pg.evaluate("document.querySelector('#v15 .t').textContent"), MT25[15], 'il testo non cambia')
    check(pg.evaluate("getComputedStyle(document.querySelector('.f-parole-w')).textDecorationLine") == 'underline')
    # tocco: foglio, e il versetto NON si seleziona
    pg.click('.f-parole-misura >> nth=0'); pg.wait_for_selector(CARD)
    eq(pg.locator('.verse.sel').count(), 0, 'il tocco sulla parola non seleziona il versetto'); check(not pg.is_visible('#actions'))
    txt = pg.inner_text('.sheet-box')
    check('Talento' in txt and '34 kg' in txt and 'Oggi' in txt and 'Mt 25,15' in txt, txt)
    check(pg.is_visible('.sheet .grab'), 'il foglio ha la maniglia')
    shot(pg, f'parole_misura_{dev}')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    eq(pg.locator('.sheet').count(), 0); check(pg.evaluate("document.activeElement.classList.contains('f-parole-w')"), 'il focus torna sulla parola')
    # tastiera: Invio apre il foglio
    pg.keyboard.press('Enter'); pg.wait_for_selector(CARD); eq(pg.locator('.verse.sel').count(), 0)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    # il tocco sul resto del versetto continua a selezionare
    tap_verse(pg, 19); eq(pg.evaluate("[...document.querySelectorAll('.verse.sel')].map(e=>Number(e.dataset.n))"), [19])


@test()
def parole_conversione_numero_nel_versetto(env, dev):
    pg = page(env, dev)
    eq(pg.evaluate("[...document.querySelectorAll('.f-parole-misura')].map(e=>[e.textContent,e.dataset.num||''])"),
       [['talenti', '5'], ['talenti', '5'], ['denari', '100'], ['cubito', '1']], 'numero letto prima dell’unità')
    pg.click('.f-parole-misura >> nth=0'); pg.wait_for_selector(CARD)
    txt = pg.inner_text('.sheet-box')
    check('Cinque talenti ≈ 170 kg' in txt, txt)
    check('30.000 giornate di paga' in txt and 'circa 100 anni di lavoro' in txt, txt)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.click('.f-parole-misura >> nth=2'); pg.wait_for_selector(CARD)
    check('Cento denari ≈ 100 giornate di paga' in pg.inner_text('.sheet-box'), 'denari con numero')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    pg.click('.f-parole-misura >> nth=3'); pg.wait_for_selector(CARD)
    check('Un cubito ≈ 45 cm' in pg.inner_text('.sheet-box'), 'cubito: equivalenza in cm')
    check(pg.locator('.f-parole-cmp').count() >= 1, 'barre di confronto per la lunghezza')
    check('Persona adulta' in pg.inner_text('.sheet-box') and '1,75 m' in pg.inner_text('.sheet-box'), 'unità confrontata con una persona adulta')


@test()
def parole_conversione_numeri_parole(env, dev):
    pg = page(env, dev)
    r = pg.evaluate("""import('/js/features/parole.js').then(m => ({
        cento: m.parseNumber(['cento']), centoVenti: m.parseNumber(['cento', 'venti']), tre: m.parseNumber(['tre']),
        trecento: m.parseNumber(['trecento']), duemila: m.parseNumber(['duemila']), dueMila: m.parseNumber(['due', 'mila']),
        diecimila: m.parseNumber(['diecimila']), cifre: m.parseNumber(['2.000']), nulla: m.parseNumber(['pietra']), vuoto: m.parseNumber([]),
        cubiti300: m.convert('cubito', 300, '300 cubiti'), campi: m.convert('cubito', 300, '300 cubiti').cmp,
        canne: m.convert('canna', 1, '1 canna').main,
        talenti5: m.convert('talento', 5, '5 talenti').main, paga: m.convert('denaro', 3, '3 denari').main,
        nessuna: m.convert('tempo-inesistente', 3, 'x')}))""")
    eq(r['cento'], 100); eq(r['centoVenti'], 120); eq(r['tre'], 3); eq(r['trecento'], 300); eq(r['duemila'], 2000); eq(r['dueMila'], 2000)
    eq(r['diecimila'], 10000); eq(r['cifre'], 2000, 'il punto è separatore delle migliaia'); eq(r['nulla'], None); eq(r['vuoto'], None)
    eq(r['cubiti300']['main'], '300 cubiti ≈ 135 m'); eq(r['cubiti300']['cmp'], 'Più di un campo da calcio')
    eq(r['cubiti300']['bar']['value'], 135, 'la barra porta il valore in metri'); eq(r['cubiti300']['money'], None)
    eq(r['canne'], '1 canna ≈ 3 m'); eq(r['talenti5'], '5 talenti ≈ 170 kg'); eq(r['paga'], '3 denari ≈ 3 giornate di paga')
    eq(r['nessuna'], None, 'unità sconosciuta: nessuna conversione')


@test()
def parole_riferimenti_tappabili_e_chiusura(env, dev):
    pg = page(env, dev)
    pg.click('.f-parole-misura >> nth=0'); pg.wait_for_selector(CARD)
    pg.click('.sheet .f-parole-ref >> text=Es 38,25'); pg.wait_for_selector('#scr-leggi:not([hidden]) .verse'); pg.wait_for_timeout(400)
    eq(lsj(pg, 'margine.pos'), [1, 38, 25]); eq(pg.locator('.sheet').count(), 0, 'il foglio si chiude aprendo un passo')
    # tocco fuori (sopra il foglio) chiude
    open_ref(pg, 39, 25, 15); pg.click('.f-parole-misura >> nth=1'); pg.wait_for_selector(CARD)
    pg.mouse.click(5, 20); pg.wait_for_timeout(250); eq(pg.locator('.sheet').count(), 0)


@test()
def parole_interruttori_luoghi_personaggi_e_ambigui(env, dev):
    pg = page(env, dev)
    pg.click('#typoBtn'); pg.wait_for_selector('.f-aspetto-row')
    eq(pg.locator('.f-aspetto-row').count(), 6)
    state = {k: pg.get_attribute(f'.f-aspetto-row[data-key={k}]', 'aria-checked') for k in ['parole', 'numeri', 'titoletto', 'misure', 'luoghi', 'personaggi']}
    eq(state, {'parole': 'true', 'numeri': 'true', 'titoletto': 'true', 'misure': 'true', 'luoghi': 'false', 'personaggi': 'false'})
    check(all(pg.get_attribute(f'.f-aspetto-row[data-key={k}]', 'aria-labelledby') for k in state), 'etichette accessibili')
    shot(pg, f'aspetto_nel_testo_{dev}')
    pg.click('.f-aspetto-row[data-key=luoghi]'); pg.click('.f-aspetto-row[data-key=personaggi]'); pg.wait_for_timeout(500)
    eq(ls(pg, 'margine.parole.luoghi'), '1'); eq(ls(pg, 'margine.parole.personaggi'), '1')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    eq(words(pg, 'luogo'), ['Gerusalemme', 'Betania', 'Gerico'])
    eq(words(pg, 'persona'), ['Abramo', 'Mosè', 'Davide', 'Pietro', 'Paolo'], 'Maria, Giovanni, Giacomo, Erode, Giuda sono ambigui: non sottolineati')
    eq(pg.evaluate("document.querySelector('#v17 .t').textContent"), MT25[17])
    # scheda luogo: regione dai poligoni, mini-mappa, nessun pulsante «mappa» se la schermata 'mondo' non c'è
    pg.click('.f-parole-luogo >> nth=0'); pg.wait_for_selector(CARD)
    t = pg.inner_text('.sheet-box'); check('Gerusalemme' in t and 'Luogo' in t and '2Sam 5,6' in t, t)
    pg.wait_for_selector('.sheet .f-parole-mini', timeout=5000)
    eq(pg.locator('.sheet .f-parole-mini').count(), 1, 'mini-mappa con il punto')
    check(pg.locator('.sheet .f-parole-dot').count() == 1)
    regione = pg.evaluate("[...document.querySelectorAll('.sheet .f-parole-row')].find(r=>r.textContent.startsWith('Regione'))?.lastChild.textContent")
    check(regione and regione != '…', f'regione calcolata: {regione!r}')
    shot(pg, f'parole_luogo_{dev}')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(250)
    if not pg.evaluate("import('/js/core/router.js').then(r=>r.hasScreen('mondo'))"):
        eq(pg.locator('.f-parole-open').count(), 0)
    else:
        pg.click('.f-parole-luogo >> nth=0'); pg.wait_for_selector('.f-parole-open')
        pg.click('.f-parole-open'); pg.wait_for_timeout(300); eq(screen(pg), 'mondo')
        eq(pg.evaluate("import('/js/core/router.js').then(r=>r.currentParams_().luogo)"), 'gerusalemme')
        pg.evaluate("import('/js/core/nav.js').then(n=>n.openRef(39,25,15))"); pg.wait_for_selector('.f-parole-persona'); pg.wait_for_timeout(300)
    # scheda personaggio: chi è, famiglia, primi passi
    pg.click('.f-parole-persona >> nth=0'); pg.wait_for_selector(CARD)
    pg.wait_for_selector('.sheet .f-parole-hd'); pg.wait_for_timeout(250)
    t = pg.inner_text('.sheet-box'); check('Abraamo' in t and 'Famiglia' in t and 'Primi passi' in t, t); shot(pg, f'parole_persona_{dev}')
    pg.keyboard.press('Escape')
    # spegnere misure: spariscono; riaccendere: tornano; persiste dopo il ricaricamento
    set_switch(pg, 'misure', False); eq(pg.locator('.f-parole-misura').count(), 0)
    pg.reload(); pg.wait_for_selector('#greet'); open_ref(pg, 39, 25, 15); pg.wait_for_timeout(500)
    eq(pg.locator('.f-parole-misura').count(), 0); eq(len(words(pg, 'luogo')), 3)


@test()
def parole_interruttore_generale_parole_spiegate(env, dev):
    pg = page(env, dev, storage={'margine.parole.luoghi': '1'})
    eq(len(words(pg, 'misura')), 4, 'acceso di serie')
    pg.click('#typoBtn'); pg.wait_for_selector('.f-aspetto-row')
    pg.click('.f-aspetto-row[data-key=parole]'); pg.wait_for_timeout(400)
    eq(ls(pg, 'margine.parole.on'), '0', 'salvato in localStorage')
    eq(pg.get_attribute('.f-aspetto-row[data-key=misure]', 'aria-disabled'), 'true', 'le sotto-opzioni non rispondono')
    pg.click('.f-aspetto-row[data-key=misure]', force=True); pg.wait_for_timeout(150)
    eq(pg.get_attribute('.f-aspetto-row[data-key=misure]', 'aria-checked'), 'true', 'spento il generale, la sottolineatura resta com’è')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    eq(pg.locator('.f-parole-w').count(), 0, 'nessuna sottolineatura')
    check(pg.evaluate("getComputedStyle(document.querySelector('#v15 .t')).textDecorationLine") == 'none')
    # nessun tocco: il tocco sulla parola ora seleziona il versetto e non apre nulla
    tap_verse(pg, 15); eq(pg.locator('.sheet').count(), 0)
    eq(pg.evaluate("[...document.querySelectorAll('.verse.sel')].map(e=>Number(e.dataset.n))"), [15], 'il versetto è selezionato come sempre')
    # in Impostazioni lo stesso interruttore è spento
    open_settings(pg)
    eq(pg.get_attribute('.f-parole-srow', 'aria-checked'), 'false', 'Impostazioni mostra lo stato')
    shot(pg, f'impostazioni_parole_{dev}')
    pg.click('.f-parole-srow'); pg.wait_for_timeout(150)
    eq(ls(pg, 'margine.parole.on'), '1', 'riacceso da Impostazioni')
    eq(pg.get_attribute('.f-parole-srow', 'aria-checked'), 'true')
    open_ref(pg, 39, 25, 15); pg.wait_for_timeout(300)
    eq(len(words(pg, 'misura')), 4, 'le sottolineature tornano'); eq(len(words(pg, 'luogo')), 3)
    # persiste dopo il ricaricamento
    pg.reload(); pg.wait_for_selector('#greet'); open_ref(pg, 39, 25, 15); pg.wait_for_timeout(300)
    eq(len(words(pg, 'misura')), 4)


@test()
def parole_numeri_e_intestazione(env, dev):
    pg = page(env, dev)
    check(pg.is_visible('#v15 sup')); check(pg.is_visible('.chap-num'))
    set_switch(pg, 'numeri', False); check(not pg.is_visible('#v15 sup'), 'numeri nascosti'); eq(ls(pg, 'margine.parole.numeri'), '0')
    set_switch(pg, 'titoletto', False); check(not pg.is_visible('.chap-num') and not pg.is_visible('.chap-fleuron'), 'intestazione nascosta')
    pg.reload(); pg.wait_for_selector('#greet'); open_ref(pg, 39, 25, 15); pg.wait_for_timeout(300)
    check(not pg.is_visible('#v15 sup') and not pg.is_visible('.chap-num'), 'persistono')
    set_switch(pg, 'numeri', True); set_switch(pg, 'titoletto', True); check(pg.is_visible('#v15 sup') and pg.is_visible('.chap-num'))


@test('phone')
def parole_salmo_119_resta_fluido(env, dev):
    verses = {n: f'Versetto {n}: un talento, Gerusalemme e Abramo; denari e cubiti, Betania. Parole abbastanza lunghe per andare a capo nel testo.' for n in range(1, 177)}
    pg = page(env, dev, verses, book='Salmi', b=18, ch=119, storage={'margine.parole.luoghi': '1', 'margine.parole.personaggi': '1'})
    pg.wait_for_selector('#v176', state='attached')
    eq(pg.locator('.f-parole-w').count(), 176 * 6)
    ms = pg.evaluate("""import('/js/core/features.js').then(f => { const t0 = performance.now(); for (let i = 0; i < 176; i++) { const el = document.createElement('span'); el.textContent = 'Versetto un talento, Gerusalemme e Abramo; denari e cubiti, Betania. Parole abbastanza lunghe.'; f.decorateVerse(el, {book: 18, ch: 119, n: i, id: 'x', text: ''}); } return performance.now() - t0; })""")
    check(ms < 250, f'176 versetti decorati in {ms:.0f} ms')


@test('phone')
def parole_tre_temi_con_scheda(env, dev):
    for theme in ['light', 'paper', 'dark']:
        pg = page(env, dev, storage={'margine.theme': theme, 'margine.parole.luoghi': '1', 'margine.parole.personaggi': '1'})
        shot(pg, f'parole_testo_{theme}')
        pg.click('.f-parole-misura >> nth=0'); pg.wait_for_selector(CARD); pg.wait_for_timeout(200)
        shot(pg, f'parole_scheda_{theme}')
        pg.keyboard.press('Escape')
        env.close()


@test('phone')
def parole_mappa_corinto_su_terra(env, dev):
    srv = Srv(); env.srvs.append(srv)
    fixture(srv, 'Atti', 19, {1: 'Mentre Apollo era a Corinto, Paolo giunse a Efeso.'})
    pg = env.new(dev, srv=srv, storage={'margine.parole.luoghi': '1'})
    open_ref(pg, NAMES.index('Atti'), 19, 1); pg.wait_for_selector('#v1'); pg.wait_for_timeout(300)
    pg.click('.f-parole-luogo >> nth=0'); pg.wait_for_selector('.sheet .f-parole-mini', timeout=6000); pg.wait_for_timeout(300)
    on_land = pg.evaluate("""(()=>{const svg=document.querySelector('.sheet .f-parole-mini'); const c=svg.querySelector('.f-parole-dot');
        const x=+c.getAttribute('cx'), y=+c.getAttribute('cy'); return [...svg.querySelectorAll('.f-parole-land')].some(p=>p.isPointInFill(new DOMPoint(x,y)));})()""")
    check(on_land, 'il punto di Corinto cade su terra')
    labels = pg.eval_on_selector_all('.sheet .f-parole-mini text', 'els=>els.map(e=>e.textContent)')
    check('Corinto' in labels and 'Atene' in labels, labels)
    check('Troas' not in labels, labels)
    eq(pg.locator('.sheet .f-parole-row', has_text='Regione').count(), 0, 'senza regione la riga non compare')
    eq(pg.locator('.sheet .f-parole-row', has_text='Certezza').count(), 0)


@test('phone')
def parole_mappa_betania_etichette(env, dev):
    pg = page(env, dev, storage={'margine.parole.luoghi': '1'})
    pg.click('.f-parole-luogo >> nth=1'); pg.wait_for_selector('.sheet .f-parole-mini', timeout=6000); pg.wait_for_timeout(300)
    labels = pg.eval_on_selector_all('.sheet .f-parole-mini text', 'els=>els.map(e=>e.textContent)')
    check('Betania' in labels and 'Gerusalemme' in labels, labels)
    check('Betlemme' not in labels, f'etichette in collisione: {labels}')
    eq(pg.locator('.sheet .f-parole-water').count(), 2, 'Mar Morto e Mar di Galilea con il contorno')
    check(pg.locator('.sheet .f-parole-row', has_text='Regione').count() == 1, 'Betania ha una regione')
