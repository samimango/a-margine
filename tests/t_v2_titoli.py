"""Bibbia Studio (v2) · titoli di sezione (sopratitoli): estrazione dall'HTML di LaParola (finto, con h3, h4 e span.titolo),
posizione davanti al versetto giusto, interruttore «Titoli di sezione» in Aa, Diodati dai dati, Riveduta 1927 senza titoli.
Il formato reale dell'HTML di LaParola NON è verificabile qui: il test usa un HTML costruito a mano."""
import json
from urllib.parse import quote
import harness
from harness import test, check, eq, ls, Srv
import t_v2 as base

SHOT_DIR = harness.ROOT / 'demo'

# HTML finto di LaParola: titoli come h3, h4 e span.titolo; un'intestazione di capitolo (h1) e un titolo vuoto da ignorare
FAKE_HTML = (
    '<div id="brano"><h1>Giovanni 1</h1>'
    '<h3>La Parola eterna fatta carne</h3>'
    '<p><strong>1</strong>&nbsp;Nel principio era la Parola, e la Parola era con Dio, e la Parola era Dio. '
    '<strong>2</strong>&nbsp;Essa era nel principio con Dio.</p>'
    '<h4></h4>'
    '<h4>Testimonianze di Giovanni</h4>'
    '<p><strong>3</strong>&nbsp;Ogni cosa è stata fatta per mezzo di lei; e senza di lei neppure una delle cose fatte è stata fatta.</p>'
    '<p><span class="titolo">I primi discepoli</span><strong>4</strong>&nbsp;In lei era la vita; e la vita era la luce degli uomini.</p>'
    '<p><strong>5</strong>&nbsp;E la luce splende nelle tenebre, e le tenebre non l’hanno ricevuta.</p>'
    '</div>'
)
# Diodati (dati locali) e Riveduta 1927 (nessun titolo nella fonte) per il confronto
DIO_SECTION = 'La Parola eterna fatta carne'


def fake_srv(env):
    srv = Srv(); env.srvs.append(srv)
    srv.host.call(cmd='fixture', sub=quote('"riferimento":"Giovanni 1"', safe=''), body=json.dumps(FAKE_HTML))
    return srv


def open_aa(pg):
    pg.click('#btn-aa'); pg.wait_for_selector('#sheet .panel')


def sopra(pg):
    return pg.evaluate('[...document.querySelectorAll("#text .sopra")].map(e=>e.textContent)')


def demo(pg, name):
    SHOT_DIR.mkdir(exist_ok=True)
    pg.screenshot(path=str(SHOT_DIR / f'{name}.png'))


@test()
def test_titoli_estrazione_html_finto(env, dev):
    """parseTitles: h3/h4/span.titolo, titolo davanti al versetto giusto, niente intestazione e niente titoli vuoti"""
    pg = base.v2(env, dev)
    res = pg.evaluate('h=>import("/v2/titoli.js").then(m=>m.parseTitles(h, 42, 1))', FAKE_HTML)
    eq(res, {'42.1.1': ['La Parola eterna fatta carne'], '42.1.3': ['Testimonianze di Giovanni'], '42.1.4': ['I primi discepoli']},
       'titoli associati al primo versetto che seguono')
    eq(pg.evaluate('h=>import("/v2/titoli.js").then(m=>m.parseTitles(h, 42, 1))', '<p><strong>1</strong> testo</p>'), {},
       'nessun #brano o nessun titolo → vuoto')
    eq(pg.evaluate('h=>import("/v2/titoli.js").then(m=>m.parseTitles(h, 42, 1))', '<div id="brano"><h3>Un titolo</h3></div>'), {},
       'un titolo senza versetto che segue non viene assegnato')


@test('phone')
def test_titoli_davanti_al_versetto_giusto(env, dev):
    """Nel lettore: i sopratitoli stanno prima del versetto, il testo continuo si chiude prima del titolo"""
    srv = fake_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/')
    pg.wait_for_selector('#text .sopra'); pg.wait_for_timeout(200)
    eq(sopra(pg), ['La Parola eterna fatta carne', 'Testimonianze di Giovanni', 'I primi discepoli'], 'tre titoli, nell’ordine')
    # ogni titolo è seguito dal paragrafo che inizia con il suo versetto
    eq(pg.evaluate('''()=>{const out=[];for(const h of document.querySelectorAll("#text .sopra")){
        const nx=h.nextElementSibling; out.push(nx && nx.querySelector(".v")? Number(nx.querySelector(".v").dataset.n) : null);}return out}'''),
       [1, 3, 4], 'il titolo sta davanti al versetto 1, 3 e 4')
    # il paragrafo dei versetti 1–2 si chiude prima del titolo del versetto 3
    eq(pg.evaluate('''()=>{const h=[...document.querySelectorAll("#text .sopra")][1];return h.previousElementSibling.querySelectorAll(".v").length}'''), 2,
       'il testo continuo si va a capo prima del titolo')
    check(pg.evaluate('''()=>{const h=document.querySelector("#text .sopra");const cs=getComputedStyle(h);
        return cs.textAlign==="center" && cs.fontVariantCaps==="all-small-caps" && parseFloat(cs.marginTop)>0}'''), 'stile: centrato, maiuscoletto, spazio sopra')
    check(pg.evaluate('document.querySelectorAll("#text .v").length') >= 5, 'i versetti restano tutti')
    demo(pg, 'titoli-chiaro-390x844')


@test()
def test_titoli_interruttore_aa(env, dev):
    """Aa › «Titoli di sezione»: spegne e riaccende; la scelta resta salvata; in «Lettura» restano se accesi"""
    srv = fake_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/')
    pg.wait_for_selector('#text .sopra'); pg.wait_for_timeout(150)
    open_aa(pg)
    sw = '#sheet button[role="switch"]:has-text("Mostra i titoli nel testo")'
    pg.wait_for_selector(sw)
    eq(pg.get_attribute(sw, 'aria-checked'), 'true', 'acceso di serie')
    pg.click(sw); pg.wait_for_timeout(150)
    eq(pg.get_attribute(sw, 'aria-checked'), 'false', 'spento')
    eq(ls(pg, 'margine.v2.titoli'), '0', 'scelta salvata')
    eq(sopra(pg), [], 'spenti: nessun titolo nel testo')
    check(pg.evaluate('document.querySelectorAll("#text .v").length') >= 5, 'i versetti restano')
    pg.click(sw); pg.wait_for_timeout(150)
    eq(len(sopra(pg)), 3, 'riacceso: di nuovo tre titoli')
    eq(ls(pg, 'margine.v2.titoli'), '1', 'scelta salvata come acceso')
    # modalità Lettura: i titoli restano
    pg.keyboard.press('Escape'); pg.wait_for_timeout(120)
    open_aa(pg); pg.click('#sheet .grp:has-text("Modalità") button:has-text("Lettura")'); pg.wait_for_timeout(120)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(120)
    check(pg.evaluate('document.body.classList.contains("mode-lettura")'), 'modalità Lettura attiva')
    eq(len(sopra(pg)), 3, 'in Lettura i titoli restano se accesi')


@test()
def test_titoli_spenti_da_storage(env, dev):
    """Con la scelta salvata (spenti) il testo non ha titoli e la v2 non legge nulla di più"""
    srv = fake_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/', storage={'margine.v2.titoli': '0'})
    pg.wait_for_selector('#text .v'); pg.wait_for_timeout(250)
    eq(sopra(pg), [], 'nessun titolo con l’interruttore spento')


@test()
def test_titoli_diodati_e_riveduta_1927(env, dev):
    """Diodati 1885 ha titoli nei dati (USFM \\s1); Riveduta 1927 no (la fonte non li ha): nessun titolo inventato"""
    srv = fake_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/')
    pg.wait_for_selector('#text .sopra'); pg.wait_for_timeout(150)
    open_aa(pg)
    pg.click('#sheet .row:has-text("Traduzione")'); pg.wait_for_selector('#sheet .panel')
    pg.click('#sheet .row:has-text("Diodati 1885")'); pg.wait_for_timeout(600)
    check(DIO_SECTION in sopra(pg), 'Diodati: il titolo del brano c’è (dai dati USFM)')
    pg.wait_for_timeout(300)
    pg.evaluate('document.getElementById("btn-aa").click()'); pg.wait_for_selector('#sheet .panel')
    pg.click('#sheet .row:has-text("Traduzione")'); pg.wait_for_selector('#sheet .panel')
    pg.click('#sheet .row:has-text("Riveduta 1927")'); pg.wait_for_timeout(600)
    eq(sopra(pg), [], 'Riveduta 1927: nessun titolo (la fonte non ne ha)')
    check(pg.evaluate('document.querySelectorAll("#text .v").length') >= 5, 'il testo c’è')


@test('phone')
def test_titoli_tema_scuro(env, dev):
    """Screenshot in tema scuro (390x844 @2x)"""
    srv = fake_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/', dark=True)
    pg.wait_for_selector('#text .sopra'); pg.wait_for_timeout(200)
    eq(len(sopra(pg)), 3, 'tre titoli anche in scuro')
    demo(pg, 'titoli-scuro-390x844')


LC3 = ('<div id="brano"><!-- RESULT ITEM START --><h1>Luca 3</h1><p><i>La predicazione di Giovanni il battista</i><br />'
       '(Matteo 3:1-12; Marco 1:1-8)<br /><strong>1</strong>&nbsp;Nel quindicesimo anno <br /><strong>4</strong>&nbsp;come sta scritto: <i>«Voce di uno che grida»</i> <br />'
       '<strong>20</strong>&nbsp;aggiunse questo. <br /></p><p><i>Il battesimo di Gesù</i><br />(Matteo 3:13-17)<br /><strong>21</strong>&nbsp;Or avvenne.<br /></p></div>')


@test()
def test_titoli_riveduta_2020_corsivo_a_inizio_paragrafo(env, dev):
    """Riveduta 2020 (LaParola): il titolo è un <i> a inizio <p> seguito da <br>; il corsivo di una citazione dentro il versetto non è un titolo"""
    pg = base.v2(env, dev)
    res = pg.evaluate('h=>import("/v2/titoli.js").then(m=>m.parseTitles(h, 41, 3))', LC3)
    eq(res, {'41.3.1': ['La predicazione di Giovanni il battista'], '41.3.21': ['Il battesimo di Gesù']}, 'due titoli, nessuna citazione')
