"""Bibbia Studio (v2) · Bibbia offline: download in sottofondo di tutti i capitoli (1.189) nella cache dei capitoli
(«margine-cache») e dei titoli («margine-v2-titoli»); avanzamento, pausa/ripresa, ricarica a metà, rete persa, quota,
tentativi, lettura e ricerca offline, eliminazione. Backend finto (tests/gas_host.js). Parametri di prova via
globalThis.__offlineTest {limit, gap, retry}: il download reale è sempre di tutti i capitoli."""
import json, re, time
from urllib.parse import quote
import harness
from harness import test, check, eq, ls, Srv, tab, PHONE
import t_v2 as base

SHOT_DIR = harness.ROOT / 'demo'
TOTAL = 1189
FAST = {'limit': 12, 'gap': [10, 20], 'retry': [20, 40, 80]}
# Il lettore parte da Apocalisse 22: il precaricamento dei capitoli vicini non tocca la Genesi, dove lavorano i download di prova
DARK = {'margine.theme': 'dark', 'margine.pos': '[65,22,1]'}
_bible = (harness.ROOT / 'v2' / 'core' / 'bible.js').read_text(encoding='utf-8')
COUNTS = [int(x) for x in re.search(r'counts = \[([\d,]+)\]', _bible).group(1).split(',')]
ALLKEYS = [f'{b}.{c}' for b, n in enumerate(COUNTS) for c in range(1, n + 1)]

# Riveduta di prova per Genesi 1: sopratitolo al versetto 1, testo con «luce» al versetto 5 (per la ricerca offline)
GEN_HTML = (
    '<div id="brano"><h1>Genesi 1</h1>'
    '<h3>La creazione</h3>'
    '<p><strong>1</strong>&nbsp;Nel principio Dio creò i cieli e la terra. <strong>2</strong>&nbsp;La terra era informe e vuota.</p>'
    '<p><strong>3</strong>&nbsp;E Dio disse: Sia la luce; e la luce fu.</p>'
    '<p><strong>4</strong>&nbsp;Dio vide che la luce era buona.</p>'
    '<p><strong>5</strong>&nbsp;E la luce splende nelle tenebre.</p>'
    '</div>'
)


def fixture_srv(env):
    srv = Srv(); env.srvs.append(srv)
    srv.host.call(cmd='fixture', sub=quote('"riferimento":"Genesi 1"', safe=''), body=json.dumps(GEN_HTML))
    return srv


def open_sheet(pg):
    """Aa › «Bibbia offline» (il foglio si apre anche da Home › Impostazioni, stesso contenuto)"""
    pg.click('#btn-aa'); pg.wait_for_selector('#sheet .panel')
    pg.click('#sheet .row:has-text("Bibbia offline")'); pg.wait_for_selector('#sheet .of-status')
    pg.wait_for_timeout(150)


def status(pg): return pg.inner_text('#sheet .of-status')
def click_btn(pg, label): pg.click(f'#sheet .of-actions button:has-text("{label}")'); pg.wait_for_timeout(120)
def has_btn(pg, label): return pg.evaluate(f'[...document.querySelectorAll("#sheet .of-actions button")].some(b=>b.textContent==="{label}")')
def wait_status(pg, text, timeout=30000):
    pg.wait_for_function('t=>{const e=document.querySelector("#sheet .of-status");return e&&e.textContent.includes(t)}', arg=text, timeout=timeout)


def idb_keys(pg, db, store):
    return pg.evaluate('''([db,store])=>new Promise((res,rej)=>{const r=indexedDB.open(db,1);r.onerror=()=>rej(r.error);
        r.onsuccess=()=>{const d=r.result;const q=d.transaction(store).objectStore(store).getAllKeys();
        q.onsuccess=()=>{d.close();res(q.result)};q.onerror=()=>rej(q.error)}})''', [db, store])
def idb_get(pg, db, store, key):
    return pg.evaluate('''([db,store,key])=>new Promise((res,rej)=>{const r=indexedDB.open(db,1);r.onerror=()=>rej(r.error);
        r.onsuccess=()=>{const d=r.result;const q=d.transaction(store).objectStore(store).get(key);
        q.onsuccess=()=>{d.close();res(q.result)};q.onerror=()=>rej(q.error)}})''', [db, store, key])
def cached_chapters(pg): return idb_keys(pg, 'margine-cache', 'chapters')
def chapter_refs(srv): return srv.chapters()
def dl_refs(srv): return [r for r in srv.chapters() if r.startswith('Genesi')]   # i capitoli di prova del download
def planned(pg, n): keys = set(ALLKEYS[:n]); return [k for k in cached_chapters(pg) if k in keys]
def demo(pg, name):
    SHOT_DIR.mkdir(exist_ok=True)
    pg.screenshot(path=str(SHOT_DIR / f'{name}.png'))


@test('phone')
def test_offline_scarica_titoli_e_cache(env, dev):
    """Download di 12 capitoli: una richiesta per capitolo (testo e titoli dalla stessa risposta), stessa cache dei capitoli letti, stato a fine download, persist() e stima dello spazio"""
    srv = fixture_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/', storage=DARK, init='globalThis.__offlineTest=' + json.dumps(FAST))
    pg.evaluate('()=>{window.__persist=0;const s=navigator.storage;if(s&&s.persist){const o=s.persist.bind(s);s.persist=()=>{window.__persist++;return o()}}}')
    open_sheet(pg)
    eq(status(pg), 'Non scaricata', 'stato iniziale')
    check(has_btn(pg, 'Scarica tutta la Bibbia'), 'pulsante di avvio')
    click_btn(pg, 'Scarica tutta la Bibbia')
    wait_status(pg, 'Pronta offline')
    refs = dl_refs(srv)
    eq(len(refs), 12, 'una richiesta per capitolo (12)')
    eq(len(set(refs)), 12, 'nessun capitolo chiesto due volte')
    eq(refs[0], 'Genesi 1', 'si parte dalla Genesi 1')
    eq(pg.evaluate('window.__persist'), 1, 'navigator.storage.persist() chiamato all’avvio')
    keys = cached_chapters(pg)
    eq(len(planned(pg, 12)), 12, 'capitoli del download nella cache dei capitoli letti')
    check('0.1' in keys, 'Genesi 1 nella stessa cache')
    row = idb_get(pg, 'margine-cache', 'chapters', '0.1')
    check(row and row['text'].get('0.1.1', '').startswith('Nel principio'), 'testo salvato nel formato della cache')
    tit = idb_get(pg, 'margine-v2-titoli', 'titoli', '0.1')
    eq(tit['titoli'], {'0.1.1': ['La creazione']}, 'titoli presi dalla stessa risposta')
    check(pg.inner_text('#sheet .of-status').startswith('Pronta offline · '), 'stato finale con dimensione')
    check('MB' in pg.inner_text('#sheet .of-status'), 'dimensione in MB')
    check('Spazio usato' in pg.inner_text('#sheet'), 'stima dello spazio (navigator.storage.estimate)')
    # la riga «Bibbia offline» in Home › Impostazioni mostra lo stesso stato
    pg.keyboard.press('Escape'); pg.wait_for_timeout(350)
    pg.click('#tabs [data-sec="home"]'); pg.wait_for_timeout(200)
    pg.click('#pane .hm-settings-btn'); pg.wait_for_selector('#sheet .hm-group')
    pg.wait_for_function('()=>{const r=[...document.querySelectorAll(".hm-row")].find(x=>x.textContent.includes("Bibbia offline"));return r&&r.querySelector(".hm-row-v").textContent.startsWith("Pronta")}', timeout=8000)
    pg.evaluate('()=>[...document.querySelectorAll(".hm-row")].find(x=>x.textContent.includes("Bibbia offline")).click()')
    pg.wait_for_selector('#sheet .of-status', timeout=5000)
    check('Pronta offline' in pg.inner_text('#sheet .of-status'), 'il foglio si apre anche da Home › Impostazioni')
    demo(pg, 'offline-fine-390x844')


@test('phone')
def test_offline_avanzamento_pausa_ripresa(env, dev):
    """Durante il download il foglio mostra l'avanzamento; Pausa ferma le richieste, Riprendi continua senza duplicati"""
    srv = fixture_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/', storage=DARK,
                    init='globalThis.__offlineTest=' + json.dumps({'limit': 40, 'gap': [120, 160], 'retry': [20, 40, 80]}))
    open_sheet(pg)
    click_btn(pg, 'Scarica tutta la Bibbia')
    deadline = time.time() + 20
    while len(dl_refs(srv)) < 5 and time.time() < deadline: pg.wait_for_timeout(100)
    check('Scaricamento' in status(pg), 'stato «Scaricamento» durante il download')
    check(pg.get_attribute('#sheet .of-bar', 'aria-valuenow') not in (None, '0'), 'barra di avanzamento sopra zero')
    check(pg.evaluate('!!document.querySelector("#sheet .of-detail").textContent.match(/Tempo stimato/)'), 'stima del tempo')
    demo(pg, 'offline-download-390x844')
    click_btn(pg, 'Pausa')
    wait_status(pg, 'in pausa')
    pg.wait_for_timeout(300)
    n1 = len(dl_refs(srv))
    pg.wait_for_timeout(1500)
    n2 = len(dl_refs(srv))
    eq(n2, n1, 'in pausa nessuna richiesta nuova')
    check(has_btn(pg, 'Riprendi'), 'pulsante Riprendi')
    click_btn(pg, 'Riprendi')
    wait_status(pg, 'Pronta offline', timeout=60000)
    refs = dl_refs(srv)
    eq(len(set(refs)), 40, 'tutti i 40 capitoli, uno per volta')
    eq(len(refs), 40, 'nessuna richiesta ripetuta dopo la pausa')
    eq(len(planned(pg, 40)), 40, 'capitoli in cache')


@test('phone')
def test_offline_ricarica_a_meta(env, dev):
    """Ricarica a metà download: al ritorno l'app riprende da sola (Home) e non richiede i capitoli già in cache"""
    srv = fixture_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/', storage=DARK,
                    init='globalThis.__offlineTest=' + json.dumps({'limit': 40, 'gap': [120, 160], 'retry': [20, 40, 80]}))
    open_sheet(pg)
    click_btn(pg, 'Scarica tutta la Bibbia')
    deadline = time.time() + 20
    while len(dl_refs(srv)) < 6 and time.time() < deadline: pg.wait_for_timeout(100)
    pg.reload()
    pg.wait_for_selector('#text .v', state='attached', timeout=20000)
    deadline = time.time() + 60
    while len(planned(pg, 40)) < 40 and time.time() < deadline: pg.wait_for_timeout(300)
    eq(len(planned(pg, 40)), 40, 'dopo la ricarica il download finisce da solo')
    refs = dl_refs(srv)
    check(len(set(refs)) == 40, 'ogni capitolo chiesto una volta, anche con la ricarica')
    check(len(refs) <= 41, 'al più la richiesta in volo al momento della ricarica si ripete')


@test('phone')
def test_offline_rete_persa_e_ritorno(env, dev):
    """Rete persa durante il download: il download si ferma («In attesa della rete»), al ritorno riprende da solo"""
    srv = fixture_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/', storage=DARK,
                    init='globalThis.__offlineTest=' + json.dumps({'limit': 30, 'gap': [100, 150], 'retry': [20, 40, 80]}))
    open_sheet(pg)
    click_btn(pg, 'Scarica tutta la Bibbia')
    deadline = time.time() + 20
    while len(dl_refs(srv)) < 3 and time.time() < deadline: pg.wait_for_timeout(100)
    pg.context.set_offline(True)
    pg.wait_for_function('()=>document.querySelector("#sheet .of-msg").textContent.includes("rete")', timeout=15000)
    pg.wait_for_timeout(400)
    n1 = len(dl_refs(srv))
    pg.wait_for_timeout(1200)
    eq(len(dl_refs(srv)), n1, 'offline: nessuna richiesta')
    pg.context.set_offline(False)
    wait_status(pg, 'Pronta offline', timeout=60000)
    eq(len(planned(pg, 30)), 30, 'tutti i capitoli dopo il ritorno della rete')


@test('phone')
def test_offline_quota_si_ferma(env, dev):
    """Quota giornaliera del servizio: si ferma subito con un messaggio chiaro, senza ritentare; «Riprendi» resta disponibile"""
    srv = fixture_srv(env)
    orig = srv.handle
    def quota_after_3(body):
        req = json.loads(body)
        if req.get('method') == 'chapter' and len(dl_refs(srv)) >= 3:
            srv.reqs.append(req)
            return json.dumps({'ok': False, 'error': 'Service invoked too many times for one day: urlfetch.', 'code': 'server'})
        return orig(body)
    srv.handle = quota_after_3
    pg = base.start(env, dev, srv=srv, url='/v2/', storage=DARK, init='globalThis.__offlineTest=' + json.dumps(FAST))
    open_sheet(pg)
    click_btn(pg, 'Scarica tutta la Bibbia')
    pg.wait_for_function('()=>document.querySelector("#sheet .of-msg").textContent.includes("limite")', timeout=20000)
    pg.wait_for_timeout(1000)
    eq(len(dl_refs(srv)), 4, '3 capitoli e una sola richiesta respinta: nessun tentativo in più')
    check('in pausa' not in status(pg) and 'Scarica' not in status(pg), 'stato fermo')
    check(has_btn(pg, 'Riprendi'), 'Riprendi disponibile dopo lo stop')


@test('phone')
def test_offline_errori_ritenta(env, dev):
    """Errori di rete: fino a 3 nuovi tentativi con attesa crescente; poi il capitolo riesce e il download finisce"""
    srv = fixture_srv(env)
    orig = srv.handle
    fails = {'n': 0}
    def flaky(body):
        req = json.loads(body)
        if req.get('method') == 'chapter' and 'Genesi' in req.get('data', '') and fails['n'] < 2:
            fails['n'] += 1
            srv.reqs.append(req)
            return None   # rete caduta: la richiesta viene interrotta
        return orig(body)
    srv.handle = flaky
    pg = base.start(env, dev, srv=srv, url='/v2/', storage=DARK, init='globalThis.__offlineTest=' + json.dumps({'limit': 5, 'gap': [10, 20], 'retry': [20, 40, 80]}))
    open_sheet(pg)
    click_btn(pg, 'Scarica tutta la Bibbia')
    wait_status(pg, 'Pronta offline', timeout=30000)
    eq(fails['n'], 2, 'due richieste interrotte')
    eq(len(planned(pg, 5)), 5, 'tutti i 5 capitoli nonostante gli errori')
    eq(len(set(dl_refs(srv))), 5, 'capitoli distinti')


@test('phone')
def test_offline_lettura_e_ricerca(env, dev):
    """Capitoli scaricati letti senza rete; la ricerca locale li trova anche offline"""
    srv = fixture_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/', storage=DARK, init='globalThis.__offlineTest=' + json.dumps({'limit': 3, 'gap': [10, 20], 'retry': [20, 40, 80]}))
    open_sheet(pg)
    click_btn(pg, 'Scarica tutta la Bibbia')
    wait_status(pg, 'Pronta offline', timeout=30000)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(350)
    pg.context.set_offline(True)
    pg.click('#tabs [data-sec="home"]'); pg.click('.hm-cov[aria-label="Genesi"]'); pg.wait_for_selector('#text .v', timeout=8000)   # Genesi 1: letto dalla copia offline
    check(pg.evaluate('document.querySelectorAll("#text .v").length') >= 5, 'Genesi 1 letto senza rete')
    check(pg.evaluate('document.querySelector("#text").textContent.includes("Sia la luce")'), 'testo del capitolo scaricato')
    pg.click('#tabs [data-sec="cerca"]'); pg.wait_for_timeout(250)
    pg.fill('.sec-cerca .sec-input', 'luce'); pg.press('.sec-cerca .sec-input', 'Enter')
    pg.wait_for_function('()=>document.querySelector(".sec-cerca .sec-status").textContent.includes("sul dispositivo")', timeout=10000)
    check(pg.evaluate('[...document.querySelectorAll(".sec-cerca .sec-row .sec-ref")].some(e=>e.textContent.startsWith("Genesi 1"))'), 'la ricerca offline trova Genesi 1')
    pg.context.set_offline(False)


@test('phone')
def test_offline_elimina_copia(env, dev):
    """Elimina copia offline: conferma in due tocchi, svuota la cache dei capitoli e dei titoli, lo stato torna «Non scaricata»"""
    srv = fixture_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/', storage=DARK, init='globalThis.__offlineTest=' + json.dumps({'limit': 4, 'gap': [10, 20], 'retry': [20, 40, 80]}))
    open_sheet(pg)
    click_btn(pg, 'Scarica tutta la Bibbia')
    wait_status(pg, 'Pronta offline', timeout=30000)
    eq(len(planned(pg, 4)), 4, 'prima: 4 capitoli')
    click_btn(pg, 'Elimina copia offline')
    check(has_btn(pg, 'Sì, elimina') and has_btn(pg, 'Annulla'), 'chiede conferma')
    click_btn(pg, 'Annulla')
    eq(len(planned(pg, 4)), 4, 'annullato: resta tutto')
    click_btn(pg, 'Elimina copia offline'); click_btn(pg, 'Sì, elimina')
    pg.wait_for_timeout(400)
    check(not status(pg).startswith('Pronta'), 'stato dopo l’eliminazione')
    eq(len(planned(pg, 4)), 0, 'capitoli eliminati')
    check(len(idb_keys(pg, 'margine-v2-titoli', 'titoli')) <= 2, 'titoli scaricati eliminati (restano solo quelli letti online)')


@test('phone')
def test_offline_non_collegato(env, dev):
    """Senza collegamento a Google il foglio lo spiega e non offre il download"""
    pg = env.new(dev, configured=False, url='/v2/', storage=DARK, wait=None)
    pg.wait_for_timeout(400)
    pg.click('#tabs [data-sec="bibbia"]'); pg.wait_for_selector('#text', state='attached')
    open_sheet(pg)
    check('collegato a Google' in pg.inner_text('#sheet .of-msg'), 'spiegazione')
    check(not has_btn(pg, 'Scarica tutta la Bibbia'), 'nessun pulsante di download')


@test('phone')
def test_bibbia_completa_scaricata(env, dev):
    """Download completo (1.189 capitoli): stato «Scaricata», ricerca offline su tutta la Bibbia"""
    srv = fixture_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/', storage=DARK, init='globalThis.__offlineTest=' + json.dumps({'gap': [0, 0], 'retry': [20, 40, 80]}))
    open_sheet(pg)
    click_btn(pg, 'Scarica tutta la Bibbia')
    wait_status(pg, 'Pronta offline', timeout=170000)
    eq(len(set(chapter_refs(srv))), TOTAL, 'ognuno dei 1.189 capitoli chiesto')
    check(len(chapter_refs(srv)) <= TOTAL + 2, 'al più le richieste di precaricamento del lettore in più')
    eq(len(planned(pg, TOTAL)), TOTAL, 'tutti in cache')
    check('MB' in status(pg), 'dimensione')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(350)
    pg.context.set_offline(True)
    pg.click('#tabs [data-sec="cerca"]'); pg.wait_for_timeout(250)
    # l'ultimo capitolo (Apocalisse 22) è nella ricerca locale: la frase di prova c'è solo lì
    # (la ricerca locale mostra al massimo 200 versetti, quindi si cerca una frase rara)
    pg.fill('.sec-cerca .sec-input', 'Apocalisse 22 versetto 30 di prova'); pg.press('.sec-cerca .sec-input', 'Enter')
    pg.wait_for_function('()=>/sul dispositivo/.test(document.querySelector(".sec-cerca .sec-status").textContent)', timeout=90000)
    eq(pg.inner_text('.sec-cerca .sec-status').split(' ')[0], '1', 'un solo versetto trovato offline')
    check(pg.evaluate('[...document.querySelectorAll(".sec-cerca .sec-row .sec-ref")].some(e=>e.textContent.startsWith("Apocalisse 22"))'), 'Apocalisse 22 trovato offline')


@test('phone')
def test_offline_elimina_solo_scaricati(env, dev):
    """Elimina copia offline toglie solo i capitoli scaricati da questa funzione: un capitolo già letto online resta"""
    srv = fixture_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/', storage=DARK, init='globalThis.__offlineTest=' + json.dumps({'limit': 4, 'gap': [10, 20], 'retry': [20, 40, 80]}))
    pg.evaluate("""() => new Promise((res, rej) => {
      const r = indexedDB.open('margine-cache', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('chapters');
      r.onsuccess = () => { const tx = r.result.transaction('chapters', 'readwrite');
        tx.objectStore('chapters').put({text: [], saved: 1}, '99.9'); tx.oncomplete = res; tx.onerror = rej; };
    })""")
    open_sheet(pg)
    click_btn(pg, 'Scarica tutta la Bibbia')
    wait_status(pg, 'Pronta offline', timeout=30000)
    click_btn(pg, 'Elimina copia offline'); click_btn(pg, 'Sì, elimina')
    pg.wait_for_timeout(400)
    eq(len(planned(pg, 4)), 0, 'scaricati eliminati')
    check('99.9' in idb_keys(pg, 'margine-cache', 'chapters'), 'il capitolo già letto resta')


@test('phone')
def test_offline_sospeso_e_ripreso(env, dev):
    """Uscire dall'app (pagina nascosta) sospende il download con un avviso; al rientro riprende da solo senza riscaricare i capitoli salvati"""
    srv = fixture_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/', storage=DARK, init='globalThis.__offlineTest=' + json.dumps({'limit': 12, 'gap': [300, 400], 'retry': [20, 40, 80]}))
    open_sheet(pg)
    click_btn(pg, 'Scarica tutta la Bibbia')
    pg.wait_for_function('()=>/Scaricamento · [1-9]/.test(document.body.innerText)', timeout=15000)
    pg.evaluate("()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))}")
    pg.wait_for_timeout(300)
    check('Sospeso' in pg.inner_text('body'), 'avviso di sospensione')
    n1 = len(chapter_refs(srv)); pg.wait_for_timeout(1500)
    eq(len(chapter_refs(srv)), n1, 'in sospensione non scarica')
    pg.evaluate("()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'))}")
    wait_status(pg, 'Pronta offline', timeout=40000)
    refs = chapter_refs(srv)
    from collections import Counter
    dup = [k for k, v in Counter(refs).items() if v > 1]
    check(len(dup) <= 1, 'riscaricati: ' + str(dup) + ' su ' + str(len(refs)))


@test('phone')
def test_versione_e_novita(env, dev):
    """Aa › Account › «Versione e novità» apre il foglio con la versione e l'elenco delle novità"""
    srv = fixture_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/', storage=DARK)
    pg.click('#btn-aa'); pg.wait_for_selector('#sheet .panel')
    pg.click('#sheet .row:has-text("Versione e novità")'); pg.wait_for_selector('#sheet .sheet-body li')
    check(pg.locator('#sheet .sheet-body li').count() >= 3, 'novità elencate')
    check('Versione' in pg.inner_text('#sheet .sheet-body'), 'versione indicata')


def seed_idb(pg, db, store, key, value):
    """Scrive una voce in un database IndexedDB dell'app (stessa versione 1 e stesso store)"""
    pg.evaluate('''([db,store,key,value])=>new Promise((res,rej)=>{const r=indexedDB.open(db,1);
        r.onupgradeneeded=()=>r.result.createObjectStore(store);r.onerror=()=>rej(r.error);
        r.onsuccess=()=>{const d=r.result;const tx=d.transaction(store,'readwrite');tx.objectStore(store).put(value,key);
        tx.oncomplete=()=>{d.close();res(true)};tx.onerror=()=>rej(tx.error)}})''', [db, store, key, value])


def set_state(pg, state):
    """Scrive lo stato del download come lo avrebbe lasciato una versione precedente (senza il flag ok)"""
    pg.evaluate('s=>localStorage.setItem("margine.v2.offline", JSON.stringify(s))', state)


@test('phone')
def test_offline_titoli_vecchi_riscaricati(env, dev):
    """Capitolo con testo ma titoli di un parser precedente (p=1) viene riscaricato; uno con titoli p=2 no"""
    srv = fixture_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/', storage=DARK, init='globalThis.__offlineTest=' + json.dumps({'limit': 3, 'gap': [10, 20], 'retry': [20, 40, 80]}))
    seed_idb(pg, 'margine-cache', 'chapters', '0.1', {'text': {'0.1.1': 'Testo vecchio'}, 'saved': 1})
    seed_idb(pg, 'margine-v2-titoli', 'titoli', '0.1', {'titoli': {'0.1.1': ['Titolo vecchio']}, 'p': 1, 'salvato': 1})
    seed_idb(pg, 'margine-cache', 'chapters', '0.2', {'text': {'0.2.1': 'Testo'}, 'saved': 1})
    seed_idb(pg, 'margine-v2-titoli', 'titoli', '0.2', {'titoli': {}, 'p': 2, 'salvato': 1})
    open_sheet(pg)
    click_btn(pg, 'Scarica tutta la Bibbia')
    wait_status(pg, 'Pronta offline', timeout=30000)
    refs = dl_refs(srv)
    check('Genesi 1' in refs, 'testo con titoli p=1: riscaricato')
    check('Genesi 2' not in refs, 'testo con titoli p=2: non riscaricato')
    eq(sorted(refs), ['Genesi 1', 'Genesi 3'], 'solo i capitoli senza titoli aggiornati')
    eq(idb_get(pg, 'margine-v2-titoli', 'titoli', '0.1')['p'], 2, 'titoli di Genesi 1 aggiornati al parser attuale')
    eq(idb_get(pg, 'margine-v2-titoli', 'titoli', '0.1')['titoli'], {'0.1.1': ['La creazione']}, 'titoli nuovi di Genesi 1')


@test('phone')
def test_offline_done_senza_titoli_torna_idle(env, dev):
    """«Done» con capitoli senza titoli aggiornati: verify() torna a idle con il messaggio, mai «Pronta offline»; con i titoli p=2 torna pronta"""
    srv = fixture_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/', storage=DARK, init='globalThis.__offlineTest=' + json.dumps({'limit': 3, 'gap': [10, 20], 'retry': [20, 40, 80]}))
    for k in ['0.1', '0.2', '0.3']:
        seed_idb(pg, 'margine-cache', 'chapters', k, {'text': {k + '.1': 'Testo'}, 'saved': 1})
    set_state(pg, {'state': 'done', 'done': 3, 'total': 3, 'next': 3, 'bytes': 1000, 'msg': ''})
    pg.evaluate('()=>import("/v2/offline.js").then(m=>m.verify())')
    open_sheet(pg)
    msg = pg.inner_text('#sheet .of-msg')
    check('Aggiornamento: 3 capitoli senza titoli. Premi per completare.' in msg, 'messaggio di aggiornamento: ' + msg)
    check('Pronta offline' not in pg.inner_text('#sheet'), 'niente «Pronta offline» con titoli mancanti')
    check(has_btn(pg, 'Riprendi'), 'pulsante per completare')
    # ora i titoli ci sono, con il parser attuale: torna «Pronta offline» senza riscaricare
    for k in ['0.1', '0.2', '0.3']:
        seed_idb(pg, 'margine-v2-titoli', 'titoli', k, {'titoli': {}, 'p': 2, 'salvato': 1})
    set_state(pg, {'state': 'done', 'done': 3, 'total': 3, 'next': 3, 'bytes': 1000, 'msg': ''})
    pg.evaluate('()=>import("/v2/offline.js").then(m=>m.verify())')
    wait_status(pg, 'Pronta offline', timeout=5000)
    eq(dl_refs(srv), [], 'nessun capitolo riscaricato')


@test('phone')
def test_offline_rete_caduta_durante_attesa_riprende(env, dev):
    """Rete che cade mentre un capitolo aspetta di essere ritentato e torna prima della fine dell'attesa: il download riprende da solo"""
    srv = fixture_srv(env)
    failed = {'n': 0}
    orig = srv.handle
    def drop_once(body):
        req = json.loads(body)
        if req.get('method') == 'chapter' and req.get('data') == 'Genesi 1' and failed['n'] == 0:
            failed['n'] += 1; srv.reqs.append(req)
            return None   # richiesta interrotta
        return orig(body)
    srv.handle = drop_once
    pg = base.start(env, dev, srv=srv, url='/v2/', storage=DARK, init='globalThis.__offlineTest=' + json.dumps({'limit': 4, 'gap': [10, 20], 'retry': [1500, 1500, 1500]}))
    open_sheet(pg)
    click_btn(pg, 'Scarica tutta la Bibbia')
    deadline = time.time() + 20
    while failed['n'] < 1 and time.time() < deadline: pg.wait_for_timeout(50)
    pg.context.set_offline(True)          # il tentativo successivo è in attesa: la rete cade e torna prima che scada
    pg.wait_for_timeout(300)
    pg.context.set_offline(False)
    wait_status(pg, 'Pronta offline', timeout=40000)
    refs = dl_refs(srv)
    eq(len(set(refs)), 4, 'tutti i 4 capitoli')
    eq(len(refs), 5, 'solo il capitolo interrotto è stato ripetuto (5 richieste in tutto)')
    eq(len(planned(pg, 4)), 4, 'capitoli in cache')


@test('phone')
def test_offline_persist_rifiutato_avvisa(env, dev):
    """navigator.storage.persist() rifiutato: nel foglio compare la riga discreta sul possibile spazio liberato dal sistema"""
    srv = fixture_srv(env)
    pg = base.start(env, dev, srv=srv, url='/v2/', storage=DARK, init='globalThis.__offlineTest=' + json.dumps({'limit': 2, 'gap': [10, 20], 'retry': [20, 40, 80]}))
    pg.evaluate('()=>{navigator.storage.persist=()=>Promise.resolve(false)}')
    open_sheet(pg)
    click_btn(pg, 'Scarica tutta la Bibbia')
    wait_status(pg, 'Pronta offline', timeout=30000)
    pg.wait_for_function('()=>document.querySelector("#sheet").innerText.includes("Il sistema potrebbe liberare spazio se ne ha bisogno")', timeout=5000)
