"""Bibbia Studio (v2) · fase 5: traduzioni. Cambio di traduzione, note visibili in tutte, confronto sul telefono e affiancato su PC,
crediti, prototipo dell'interlineare. Le traduzioni libere stanno in v2/data/bibbie/<sigla>/ (file locali, nessuna rete)."""
import harness
from harness import test, check, eq, shot, ls, DESK, PHONE

SHOT_DIR = harness.ROOT / 'demo'


def v2(env, dev, storage=None, **kw):
    import t_v2 as base          # all'avvio si apre la Home: si tocca Bibbia, come nei test del lettore
    return base.v2(env, dev, storage=storage, **kw)


def tap_verse(pg, n):
    pg.evaluate('n=>document.querySelector(`.v[data-n="${n}"]`).scrollIntoView({block:"center"})', n)
    pg.wait_for_timeout(120)
    x, y = pg.evaluate('n=>{const b=document.querySelector(`.v[data-n="${n}"]`).getClientRects()[0];return [b.left+Math.min(b.width/2,40),b.top+b.height/2]}', n)
    pg.mouse.click(x, y); pg.wait_for_timeout(150)


def selected(pg): return pg.evaluate('[...document.querySelectorAll(".v.sel")].map(e=>Number(e.dataset.n))')


def demo(pg, name):
    SHOT_DIR.mkdir(exist_ok=True)
    pg.screenshot(path=str(SHOT_DIR / f'{name}.png'))


def open_aa(pg):
    pg.click('#btn-aa'); pg.wait_for_selector('#sheet .panel')


def sheet_title(pg):
    return pg.inner_text('#sheet h2')


def verse_text(pg, n):
    return pg.evaluate('n=>{const e=document.querySelector(`.v[data-n="${n}"]`);return e?e.textContent:null}', n)


@test()
def test_v2_trad_cambio_traduzione_nota_visibile(env, dev):
    pg = v2(env, dev)
    check('versetto 1 di prova' in verse_text(pg, 1), 'testo di partenza: Riveduta 2020 (testo di prova del banco di test)')
    # meditazione sul versetto 1 con la Riveduta 2020
    tap_verse(pg, 1)
    pg.click('#act-med'); pg.wait_for_selector('#editor:not([hidden])')
    pg.fill('#ed-text', 'Nota sul Verbo'); pg.wait_for_timeout(120)
    pg.click('#ed-done'); pg.wait_for_timeout(120)
    # Aa › Traduzione › Diodati
    open_aa(pg)
    pg.click('#sheet .row:has-text("Traduzione")'); pg.wait_for_selector('#sheet .panel')
    eq(sheet_title(pg), 'Traduzione', 'elenco delle traduzioni')
    pg.click('#sheet .row:has-text("Diodati 1885")'); pg.wait_for_timeout(500)
    check(pg.evaluate('document.querySelector(".v[data-n=\'1\']").textContent.includes("Nel principio la Parola era")'), 'versetto 1 in Diodati')
    check(pg.evaluate('!document.querySelector(".v[data-n=\'1\']").textContent.includes("versetto 1 di prova")'), 'il testo della Riveduta 2020 non c’è più')
    check(pg.evaluate('!!document.querySelector(".v[data-n=\'1\'] > .mn")'), 'il segno della nota resta sul versetto 1')
    eq(ls(pg, 'margine.v2.trans'), 'dio', 'la scelta è salvata')
    eq(pg.inner_text('#ref-txt'), 'Giovanni 1', 'il riferimento non cambia')
    # la nota si rivede con la traduzione cambiata
    pg.evaluate('()=>document.querySelector(".v[data-n=\'1\']").scrollIntoView({block:"center"})')
    shot(pg, 'v2-trad-diodati')
    demo(pg, 'diodati-telefono' if dev == 'phone' else 'diodati-desk-1280')
    check(pg.evaluate('document.querySelectorAll("#text .v").length') >= 2, 'versetti resi')


@test()
def test_v2_trad_tenendo_premuto_il_riferimento(env, dev):
    pg = v2(env, dev)
    pg.dispatch_event('#ref', 'pointerdown')
    pg.wait_for_timeout(700)
    pg.wait_for_selector('#sheet .panel')
    eq(sheet_title(pg), 'Traduzione', 'tenendo premuto il riferimento si apre l’elenco delle traduzioni')
    pg.dispatch_event('#ref', 'pointerup')
    check(pg.evaluate('document.querySelectorAll("#sheet .row").length') == 3, 'tre traduzioni nell’elenco')
    pg.click('#sheet .row:has-text("Riveduta 1927")'); pg.wait_for_timeout(500)
    eq(ls(pg, 'margine.v2.trans'), 'riv27', 'scelta salvata')
    check(pg.evaluate('document.querySelector(".v[data-n=\'1\']").textContent.includes("Nel principio era la Parola")'), 'Riveduta 1927 letta')


@test('phone')
def test_v2_trad_confronto_verticale_telefono(env, dev):
    pg = v2(env, dev)
    open_aa(pg)
    pg.click('#sheet .row:has-text("Confronta con")'); pg.wait_for_selector('#sheet .panel')
    eq(sheet_title(pg), 'Confronta con…', 'foglio del confronto')
    pg.click('#sheet .row:has-text("Diodati 1885")'); pg.wait_for_timeout(500)
    # la traduzione principale è la Riveduta 2020, il confronto è Diodati: va sotto ogni versetto
    eq(pg.evaluate('document.querySelectorAll(".cmp-grid").length'), 0, 'niente colonne sul telefono')
    tag = pg.inner_text('.v[data-n="1"] .cmp-line .cmp-tag')
    eq(tag, 'DIO', 'sigla della seconda traduzione sotto il versetto 1')
    check(pg.evaluate('document.querySelector(".v[data-n=\'1\'] .cmp-line").textContent.includes("Nel principio la Parola")'), 'testo della seconda traduzione')
    color = pg.evaluate('getComputedStyle(document.querySelector(".v[data-n=\'1\'] .cmp-line")).fontSize')
    main = pg.evaluate('getComputedStyle(document.querySelector("#text .txt")).fontSize')
    check(float(color[:-2]) < float(main[:-2]), 'la seconda traduzione è più piccola')
    pg.evaluate('()=>document.querySelector(".v[data-n=\'2\']").scrollIntoView({block:"center"})')
    pg.wait_for_timeout(150)
    demo(pg, 'confronto-telefono')
    shot(pg, 'v2-trad-confronto-telefono')


@test('desk')
def test_v2_trad_confronto_affiancato_pc(env, dev):
    pg = v2(env, dev)
    pg.set_viewport_size({'width': 1440, 'height': 900})
    pg.wait_for_timeout(200)
    open_aa(pg)
    pg.click('#sheet .row:has-text("Confronta con")'); pg.wait_for_selector('#sheet .panel')
    pg.click('#sheet .row:has-text("Riveduta 1927")'); pg.wait_for_timeout(500)
    check(pg.evaluate('!!document.querySelector("#text .cmp-grid")'), 'colonne affiancate su schermo largo')
    # allineamento: primo versetto e versetto di confronto sulla stessa riga
    tops = pg.evaluate('''()=>{const a=document.querySelector('.v[data-n="3"]:not(.cmp)').getBoundingClientRect().top;
      const b=document.querySelector('.v.cmp[data-n="3"]').getBoundingClientRect().top;return [a,b]}''')
    check(abs(tops[0] - tops[1]) < 2, 'versetto 3 allineato tra le colonne: ' + str(tops))
    lefts = pg.evaluate('''()=>{const a=document.querySelector('.v[data-n="3"]:not(.cmp)').getBoundingClientRect().left;
      const b=document.querySelector('.v.cmp[data-n="3"]').getBoundingClientRect().left;return [a,b]}''')
    check(lefts[1] > lefts[0] + 100, 'seconda colonna a destra della prima')
    # tocco su un versetto della colonna di confronto seleziona il versetto
    pg.evaluate('()=>document.querySelector(".v.cmp[data-n=\'4\']").scrollIntoView({block:"center"})')
    pg.wait_for_timeout(120)
    x, y = pg.evaluate('()=>{const r=document.querySelector(".v.cmp[data-n=\'4\']").getBoundingClientRect();return [r.left+10,r.top+r.height/2]}')
    pg.mouse.click(x, y); pg.wait_for_timeout(150)
    eq(sorted(set(selected(pg))), [4], 'il versetto della colonna di confronto si seleziona (evidenziato in entrambe le colonne)')
    shot(pg, 'v2-trad-affiancato-pc')
    demo(pg, 'confronto-pc-1440')


@test()
def test_v2_trad_crediti_e_licenze(env, dev):
    pg = v2(env, dev)
    open_aa(pg)
    demo(pg, 'aa-traduzione-' + ('telefono' if dev == 'phone' else 'desk'))
    pg.click('#sheet .row:has-text("Crediti e licenze")'); pg.wait_for_selector('#sheet .panel')
    demo(pg, 'crediti-' + ('telefono' if dev == 'phone' else 'desk'))
    eq(sheet_title(pg), 'Crediti e licenze', 'foglio dei crediti')
    body = pg.inner_text('#sheet .panel')
    for s in ['Diodati 1885', 'Riveduta 1927', 'Pubblico dominio', 'Riveduta 2020 ©', 'STEPBible', 'CC BY 4.0']:
        check(s in body, 'nei crediti: ' + s)


@test()
def test_v2_trad_interlineare_prototipo(env, dev):
    pg = v2(env, dev)
    out = pg.evaluate('''async()=>{const m=await import('./studio/interlineare.js');
      const d=await m.loadInterlinear(); const el=m.buildInterlinear(d,{translit:true});
      document.body.append(el); return {versi: el.querySelectorAll('.il-verse').length, parole: el.querySelectorAll('.il-w').length,
        primo: el.querySelector('.il-w').dataset.strong}}''')
    eq(out['versi'], 51, 'Giovanni 1: 51 versetti')
    eq(out['parole'], 852, 'Giovanni 1: 852 parole')
    eq(out['primo'], 'G1722', 'Strong della prima parola')
