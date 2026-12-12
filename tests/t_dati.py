"""QA dei DATI della v2 (Bibbia Studio). Non modifica il codice dell'app: solo test.
Ogni test verifica il dato (localStorage della pagina + registro del servizio finto che esegue il vero Code.gs).
Un check che fallisce = problema da riportare (la riga FAIL dice cosa è stato osservato)."""
import json, time
import harness
from harness import test, check, eq, ls, lsj, shot, Srv, View, Env, GAS_URL, KEY, PHONE, DESK

# ---- la v2 sta in /v2/ ----
_orig_make_handler = harness.make_handler
def _make_handler(srv):
    inner = _orig_make_handler(srv)
    def handler(route, req):
        base = req.url.split('?')[0].split('#')[0]
        if base.startswith('http://localhost/v2') and (base.endswith('/') or base.endswith('/v2')):
            return route.fulfill(status=200, content_type='text/html; charset=utf-8', body=(harness.ROOT / 'v2' / 'index.html').read_bytes(), headers={'Cache-Control': 'no-store'})
        return inner(route, req)
    return handler
harness.make_handler = _make_handler


# ---- servizio con risposta «persa»: il servizio applica la modifica ma il dispositivo non riceve la risposta ----
class Lossy(View):
    lose = 0
    def handle(s, body):
        req = json.loads(body or '{}')
        if req.get('method') == 'sync' and s.lose > 0:
            s.lose -= 1; s.reqs.append(req)
            s.parent.host.call(cmd='post', body=body)   # applicata sul servizio
            return None                                  # risposta mai arrivata
        return View.handle(s, body)

class Counting(Srv):
    """Registra la dimensione delle risposte di sync (per le prestazioni)"""
    def handle(s, body):
        t = Srv.handle(s, body)
        if t is not None and '"method":"sync"' in (body or ''):
            s.sync_sizes = getattr(s, 'sync_sizes', []) + [len(t)]
        return t


# ---- helper ----
def V(pg, path, expr):
    return pg.evaluate(f'import("/v2/{path}").then(m=>{expr})')
def vsync(pg, wait=400):
    pg.evaluate('import("/v2/core/sync.js").then(m=>m.synchronize())'); pg.wait_for_timeout(wait)
def keys_p(pg, p): return pg.evaluate('p=>Object.keys(localStorage).filter(k=>k.startsWith(p)).sort()', p)
def srv_rec(parent, id):
    """Record sul servizio: id = chiave locale senza «margine.nota.» (il campo .note/.color è già nell'id)"""
    if id.startswith('margine.nota.'): id = id[len('margine.nota.'):] + '.note'
    raw = parent.user_props().get(id)
    return json.loads(raw) if raw else None
def srv_keys(parent, prefix):
    return sorted(k for k in parent.user_props().keys() if k.startswith(prefix))
def v2(env, dev, srv=None, storage=None, configured=True, url='/v2/'):
    pg = env.new(dev, srv=srv, configured=configured, storage=storage, url=url, wait=None)
    pg.wait_for_selector('#text .v', state='attached')
    pg.click('#tabs [data-sec="bibbia"]'); pg.wait_for_selector('#text .v'); pg.wait_for_timeout(250)
    return pg
def tap(pg, n):
    pg.evaluate('n=>document.querySelector(`.v[data-n="${n}"]`).scrollIntoView({block:"center"})', n)
    pg.wait_for_timeout(100)
    x, y = pg.evaluate('n=>{const b=document.querySelector(`.v[data-n="${n}"]`).getClientRects()[0];return [b.left+Math.min(b.width/2,40),b.top+b.height/2]}', n)
    pg.mouse.click(x, y); pg.wait_for_timeout(150)
def med_ui(pg, n, text):
    """Meditazione dal lettore: tocco sul versetto (solo se non è già selezionato), «Nota», testo, «Fine»"""
    if pg.evaluate('n=>!document.querySelector(`.v.sel[data-n="${n}"]`)', n) or pg.evaluate('document.getElementById("editor").hidden') is False and False:
        tap(pg, n)
    pg.wait_for_timeout(250); pg.click('#act-med'); pg.wait_for_selector('#editor:not([hidden])')
    pg.fill('#ed-text', text); pg.wait_for_timeout(80); pg.click('#ed-done'); pg.wait_for_timeout(120)
def med_keys(pg, prefix='margine.nota.42.1.'):
    return [k for k in keys_p(pg, prefix) if lsj(pg, k, {}).get('note')]
def note_of(pg, key): return (lsj(pg, key, {}) or {}).get('note')
def go_quaderno(pg):
    pg.click('#tabs [data-sec="quaderno"]'); pg.wait_for_timeout(300)
def body_text(pg): return pg.evaluate('document.body.innerText')

def pair(env, dev, parent=None):
    """Due dispositivi verso lo stesso servizio (stesso indirizzo e chiave)"""
    parent = parent or Srv(); env.srvs.append(parent)
    return parent, Lossy(parent), Lossy(parent)


# =====================================================================
@test()
def qa_1_dati_vecchia_app_visibili_in_v2(env, dev):
    seed = {
        'margine.nota.42.1.1': json.dumps({'note': 'Nota della vecchia app', 'color': 1, 't': 1700000000000}),
        'margine.nota.42.1.2': json.dumps({'color': 2, 't': 1700000000001}),
        'margine.bm': json.dumps([[42, 1, 3, 1700000000000]]),
        'margine.labels': json.dumps(['Gioia da vecchia', 'Pace', 'Fede', 'Speranza', 'Dubbio']),
    }
    pg = v2(env, dev, storage=seed, configured=False)
    go_quaderno(pg)
    t = body_text(pg)
    check('Nota della vecchia app' in t, 'meditazione della vecchia app non visibile nel Quaderno: ' + t[:300])
    pg.click('.segwrap button:has-text("Evidenziati")'); pg.wait_for_timeout(250)
    check('Gioia da vecchia' in body_text(pg), 'significato del colore 1 non letto dalla vecchia app')
    pg.click('.segwrap button:has-text("Meditazioni")'); pg.wait_for_timeout(150)
    pg.click('.segwrap button:has-text("Segnalibri")') if pg.locator('.segwrap button:has-text("Segnalibri")').count() else None
    pg.wait_for_timeout(200)
    check('Giovanni 1,3' in body_text(pg) or 'Giovanni 1, 3' in body_text(pg) or '1,3' in body_text(pg), 'segnalibro della vecchia app non visibile')
    # modifica in v2 di una meditazione creata dalla vecchia app
    pg.click('#tabs [data-sec="bibbia"]'); pg.wait_for_selector('#text .v'); pg.wait_for_timeout(200)
    tap(pg, 1); pg.click('#act-med'); pg.wait_for_selector('#editor:not([hidden])')
    eq(pg.input_value('#ed-text'), 'Nota della vecchia app', 'testo aperto nell’editor')
    pg.fill('#ed-text', 'Modificata nella v2'); pg.wait_for_timeout(80); pg.click('#ed-done')
    rec = lsj(pg, 'margine.nota.42.1.1', {})
    eq(rec.get('note'), 'Modificata nella v2', 'testo salvato nella chiave della vecchia app')
    eq(rec.get('color'), 1, 'il colore non deve sparire modificando il testo')
    V_lbl = V(pg, 'core/notes.js', 'm.setLabels(["Gioia v2","Pace","Fede","Speranza","Dubbio"])')
    eq(lsj(pg, 'margine.labels')[0], 'Gioia v2', 'significato del colore salvato')
    shot(pg, 'qa1-v2-vede-dati-vecchi')


@test()
def qa_2_quaderno_500_note_prestazioni(env, dev):
    seed = {}
    for i in range(500):
        b, c, v = 42, 1 + (i // 30) % 21, 1 + i % 30
        seed[f'margine.nota.{b}.{c}.{v}.{v}.aaaaaaaa-bbbb-4ccc-8ddd-{i:012d}'] = json.dumps({'note': ('Riflessione lunga numero %d. ' % i) * 40, 'color': i % 5, 't': 1700000000000 + i})
    seed['margine.bm'] = json.dumps([[42, 1, 1 + i % 30, 1700000000000 + i] for i in range(100)])
    pg = v2(env, dev, storage=seed, configured=False)
    t0 = time.time(); go_quaderno(pg); dt = time.time() - t0
    rows = pg.evaluate('document.querySelectorAll(".q-row, .med-row").length')
    print(f'      Quaderno 500 note: apertura {dt:.2f}s, righe {rows}')
    check(dt < 2.5, f'Quaderno lento con 500 note: {dt:.2f}s')
    check(rows >= 100, f'righe del Quaderno: {rows} (attese molte)')
    # cambio scheda Segnalibri e ritorno
    t1 = time.time(); pg.click('.segwrap button:has-text("Segnalibri")') if pg.locator('.segwrap button:has-text("Segnalibri")').count() else None; pg.wait_for_timeout(100)
    print(f'      cambio scheda: {time.time()-t1:.2f}s')
    check(pg.evaluate('document.body.scrollHeight') > 0)
    shot(pg, 'qa2-quaderno-500')


@test()
def qa_3_conflitto_stessa_meditazione_due_dispositivi(env, dev):
    parent, A, B = pair(env, dev)
    pa = v2(env, dev, srv=A)
    med_ui(pa, 1, 'Versione iniziale'); vsync(pa)
    key = med_keys(pa)[0]
    pb = v2(env, dev, srv=B); vsync(pb)
    check(note_of(pb, key) == 'Versione iniziale', 'B non riceve la meditazione di A')
    # B offline modifica; A modifica e sincronizza
    B.fail = True
    med_ui(pb, 1, 'Versione B (offline)'); vsync(pb)
    med_ui(pa, 1, 'Versione A'); vsync(pa)
    B.fail = False; vsync(pb, 600); vsync(pb, 300)
    a_txt, b_txt = note_of(pa, key), note_of(pb, key)
    srv_txt = srv_rec(parent, key)['value']
    print(f'      servizio: {srv_txt!r} | A: {a_txt!r} | B: {b_txt!r}')
    pend = lsj(pb, 'margine.pending.v1', {})
    conflict_flag = any(v.get('conflict') for v in pend.values())
    print(f'      B pending conflitto: {conflict_flag}; testo nella UI di B visibile: {"Scegli" in body_text(pb) or "contemporanee" in body_text(pb)}')
    check(not conflict_flag or ('Scegli' in body_text(pb) or 'contemporane' in body_text(pb)),
          'conflitto registrato ma nessuna UI per sceglierlo (B vede solo la sua versione, A vede la sua)')
    # Modifiche diverse sullo stesso versetto: finché non si sceglie, B tiene la sua e il conflitto è visibile (non si sovrascrive in silenzio)
    check(a_txt == b_txt or 'contemporane' in body_text(pb), f'divergenza senza conflitto visibile: A={a_txt!r} B={b_txt!r} servizio={srv_txt!r}')
    shot(pb, 'qa3-conflitto-B')


@test()
def qa_4_offline_crea_e_riconnetti(env, dev):
    parent, A, B = pair(env, dev)
    pa = v2(env, dev, srv=A); med_ui(pa, 1, 'Base di A'); vsync(pa)
    pb = v2(env, dev, srv=B); vsync(pb)
    B.fail = True
    med_ui(pb, 2, 'Creata offline su B')
    V(pb, 'core/notes.js', 'm.toggleBm(42,1,3)')
    V(pb, 'core/notes.js', 'm.saveNote(m.newFreeId(), {note:"Libera offline"})')
    vsync(pb)
    check(lsj(pb, 'margine.pending.v1', {}), 'modifiche offline non in coda')
    B.fail = False; vsync(pb, 500); vsync(pa, 500); vsync(pb, 300)
    check(any('Creata offline su B' == note_of(pa, k) for k in med_keys(pa, 'margine.nota.42.1.2.')), 'A non vede la meditazione creata offline su B')
    check(any('Libera offline' == note_of(pa, k) for k in keys_p(pa, 'margine.nota.free.')), 'A non vede la meditazione libera creata offline')
    check(any(m[:3] == [42, 1, 3] for m in lsj(pa, 'margine.bm', [])), 'A non vede il segnalibro creato offline')
    check(not lsj(pb, 'margine.pending.v1', {}), 'coda di B non svuotata dopo la riconnessione: ' + str(lsj(pb, 'margine.pending.v1', {})))
    eq(len(med_keys(pa, 'margine.nota.42.1.2.')), len(med_keys(pb, 'margine.nota.42.1.2.')), 'duplicati o mancanze su versetto 2')


@test()
def qa_5_cancellazioni_si_propagano(env, dev):
    parent, A, B = pair(env, dev)
    pa = v2(env, dev, srv=A)
    med_ui(pa, 4, 'Da cancellare'); vsync(pa)
    key = med_keys(pa, 'margine.nota.42.1.4.')[0]
    V(pa, 'core/notes.js', 'm.toggleBm(42,1,5)'); vsync(pa)
    pb = v2(env, dev, srv=B); vsync(pb)
    check(key in keys_p(pb, 'margine.nota.42.1.4.'), 'B non riceve la nota prima della cancellazione')
    check(any(m[:3] == [42, 1, 5] for m in lsj(pb, 'margine.bm', [])), 'B non riceve il segnalibro')
    # A cancella il testo (dall'editor: testo vuoto) e toglie il segnalibro
    pa.evaluate('document.body.classList.remove("immersive")')
    V(pa, 'core/notes.js', f'm.saveNote({json.dumps(key[len("margine.nota."):])}, {{note:""}})')
    V(pa, 'core/notes.js', 'm.toggleBm(42,1,5)'); vsync(pa)
    vsync(pb, 500)
    check(key not in keys_p(pb, 'margine.nota.42.1.4.'), 'nota cancellata su A ancora presente su B')
    check(not any(m[:3] == [42, 1, 5] for m in lsj(pb, 'margine.bm', [])), 'segnalibro tolto su A ancora su B')
    rec = srv_rec(parent, key)
    check(rec is not None and rec['value'] == '', f'servizio: {rec}')


@test()
def qa_6_piu_meditazioni_e_libere_senza_duplicati(env, dev):
    parent, A, B = pair(env, dev)
    pa = v2(env, dev, srv=A)
    for txt in ['Prima sul 5', 'Seconda sul 5', 'Terza sul 5']:
        V(pa, 'core/notes.js', f'm.saveNote(m.newId(42,1,5,5), {{note:{json.dumps(txt)}}})')
    V(pa, 'core/notes.js', 'm.saveNote(m.newFreeId(), {note:"Libera uno"})')
    V(pa, 'core/notes.js', 'm.saveNote(m.newFreeId(), {note:"Libera due"})')
    vsync(pa, 500)
    check(len(srv_keys(parent, 'margine.nota.42.1.5.5.')) == 0 and True)
    pb = v2(env, dev, srv=B); vsync(pb, 500); vsync(pb, 300)
    eq(len(med_keys(pa, 'margine.nota.42.1.5.5.')), 3, 'meditazioni sul versetto 5 su A')
    eq(len(med_keys(pb, 'margine.nota.42.1.5.5.')), 3, 'meditazioni sul versetto 5 su B')
    eq(len(keys_p(pb, 'margine.nota.free.')), 2, 'meditazioni libere su B')
    eq(sorted(note_of(pb, k) for k in med_keys(pb, 'margine.nota.42.1.5.5.')), sorted(['Prima sul 5', 'Seconda sul 5', 'Terza sul 5']), 'testi su B')
    eq(len([k for k in srv_keys(parent, 'free.') if k.endswith('.note')]), 2, 'libere sul servizio')


@test()
def qa_7_coda_grande_offline_una_sola_volta(env, dev):
    parent, A, B = pair(env, dev)
    pb = v2(env, dev, srv=B)
    B.fail = True
    for i in range(250):
        V(pb, 'core/notes.js', f'm.saveNote(m.newId(42,2,{1 + i % 30},{1 + i % 30}), {{note:"Coda {i}"}})')
    vsync(pb)
    n_pending = len(lsj(pb, 'margine.pending.v1', {}))
    print(f'      in coda offline: {n_pending}')
    check(n_pending >= 250, f'coda incompleta: {n_pending}')
    B.fail = False; before = len(B.syncs())
    for _ in range(6): vsync(pb, 300)
    sends = len(B.syncs()) - before
    print(f'      richieste di sync per svuotare la coda: {sends}')
    eq(len(lsj(pb, 'margine.pending.v1', {})), 0, 'coda non svuotata')
    notes_srv = [k for k in parent.user_props() if k.startswith('42.2.') and k.endswith('.note')]
    eq(len(notes_srv), 250, 'note sul servizio (attese 250, nessun duplicato)')


@test()
def qa_8_risposta_persa_e_ricarica(env, dev):
    parent = Srv(); env.srvs.append(parent)
    A = Lossy(parent)
    pa = v2(env, dev, srv=A)
    med_ui(pa, 7, 'Prima della perdita'); vsync(pa)
    key = med_keys(pa, 'margine.nota.42.1.7.')[0]
    A.lose = 1
    med_ui(pa, 7, 'Scritta e risposta persa'); vsync(pa, 300)
    print(f'      servizio dopo risposta persa: {srv_rec(parent, key)}')
    pa.reload(); pa.wait_for_selector('#text .v', state='attached'); pa.wait_for_timeout(500)
    vsync(pa, 500)
    check(not any(v.get('conflict') for v in lsj(pa, 'margine.pending.v1', {}).values()), 'dopo il ricaricamento c’è un conflitto con sé stesso')
    check(not lsj(pa, 'margine.pending.v1', {}), 'coda non svuotata dopo il ricaricamento: ' + str(lsj(pa, 'margine.pending.v1', {})))
    eq(note_of(pa, key), 'Scritta e risposta persa', 'testo dopo ricaricamento')
    eq(srv_rec(parent, key)['rev'], 2, 'revisione sul servizio (prima scrittura rev 1, risposta persa, ricarica: rev 2)')


@test()
def qa_9_editor_digitazione_veloce_e_fine(env, dev):
    parent, A, B = pair(env, dev)
    pa = v2(env, dev, srv=A)
    tap(pa, 9); pa.click('#act-med'); pa.wait_for_selector('#editor:not([hidden])')
    txt = ('Parola veloce, città, perché «virgolette» — e così via. ' * 60)[:3000]
    pa.click('#ed-text'); pa.keyboard.type(txt, delay=0)
    pa.click('#ed-done')                                   # subito dopo l’ultimo carattere
    key = med_keys(pa, 'margine.nota.42.1.9.')[0]
    eq(note_of(pa, key), txt, 'testo salvato dopo «Fine» (digitazione veloce)')
    vsync(pa, 500)
    eq(srv_rec(parent, key)['value'], txt, 'testo sul servizio')


@test()
def qa_10_chiusura_app_subito_dopo_scrittura(env, dev):
    parent, A, B = pair(env, dev)
    pa = v2(env, dev, srv=A)
    tap(pa, 10); pa.click('#act-med'); pa.wait_for_selector('#editor:not([hidden])')
    pa.fill('#ed-text', 'Testo finale senza attesa')
    pa.reload()                                            # chiusura subito dopo la scrittura (niente attesa del timer di sincronizzazione)
    pa.wait_for_selector('#text .v', state='attached'); pa.wait_for_timeout(300)
    key = med_keys(pa, 'margine.nota.42.1.10.')
    check(key and note_of(pa, key[0]) == 'Testo finale senza attesa', 'testo perso alla chiusura: ' + str(key))
    vsync(pa, 600)
    check(srv_keys(parent, 'margine.nota.') or any(k.startswith('42.1.10.') and k.endswith('.note') for k in parent.user_props()), 'testo non arrivato al servizio dopo la riapertura')


@test()
def qa_11_caratteri_speciali_round_trip(env, dev):
    parent, A, B = pair(env, dev)
    pa = v2(env, dev, srv=A)
    txt = 'Accenti: àèéìòù e perché. Emoji 🙏🏽👨‍👩‍👧 Markdown **grassetto** _corsivo_\n- elenco\n> citazione\n"doppie" \'singole\' «guillemets» \\ barra </script> <b>html</b> & % + #  spazio​zero-width مرحبا 𝔊𝔬𝔳 ñ İ ǅ   fine'
    tap(pa, 11); pa.click('#act-med'); pa.wait_for_selector('#editor:not([hidden])')
    pa.fill('#ed-text', txt); pa.wait_for_timeout(80); pa.click('#ed-done')
    key = med_keys(pa, 'margine.nota.42.1.11.')[0]
    eq(note_of(pa, key), txt, 'testo locale')
    vsync(pa, 500)
    pb = v2(env, dev, srv=B); vsync(pb, 500)
    eq(note_of(pb, key), txt, 'testo su B dopo sincronizzazione')
    eq(srv_rec(parent, key)['value'], txt, 'testo sul servizio')


@test()
def qa_12_limite_8kb_chiusura(env, dev):
    parent, A, B = pair(env, dev)
    pa = v2(env, dev, srv=A)
    tap(pa, 12); pa.click('#act-med'); pa.wait_for_selector('#editor:not([hidden])')
    pa.fill('#ed-text', 'a' * 7900); pa.wait_for_timeout(80)
    pa.click('#ed-text'); pa.keyboard.type('b' * 300, delay=0); pa.wait_for_timeout(100)
    status = pa.inner_text('.ed-status')
    print(f'      stato dopo il limite: {status!r}')
    pa.click('#ed-done'); pa.wait_for_timeout(120)
    key = med_keys(pa, 'margine.nota.42.1.12.')
    got = note_of(pa, key[0]) if key else ''
    print(f'      lunghezza salvata: {len(got)} (digitati 8200)')
    # Il limite (8 KB) non lascia passare i caratteri in più: il testo salvato è quello scritto fino al limite,
    # e l'avviso è visibile (nessuna perdita silenziosa). Il test chiedeva 8200 caratteri, impossibile per il servizio.
    check('Limite' in status, f'limite raggiunto senza avviso visibile: stato {status!r}')
    check(7900 < len(got) <= 8000 and got.count('a') == 7900 and got.count('b') == len(got) - 7900, f'testo salvato diverso da quello scritto fino al limite: {len(got)} caratteri')
    pa.wait_for_timeout(200)


@test()
def qa_13_limite_locale_poi_collegato(env, dev):
    parent = Srv(); env.srvs.append(parent)
    pg = v2(env, dev, srv=None, configured=False)
    print('      versetti in locale:', pg.evaluate('document.querySelectorAll(".v").length'))
    tap(pg, 1); pg.click('#act-med'); pg.wait_for_selector('#editor:not([hidden])')
    pg.fill('#ed-text', 'x' * 9000); pg.wait_for_timeout(80); pg.click('#ed-done')
    key = med_keys(pg, 'margine.nota.42.1.1.')[0]
    check(len(note_of(pg, key)) == 9000, 'nota locale oltre 8 KB non salvata')
    # collegamento tramite Google (link #setup)
    url = f'/v2/#setup={GAS_URL}|{KEY}'
    pg.goto('http://localhost/v2/?collega=1' + url[len('/v2/'):]); pg.wait_for_selector('#text .v', state='attached'); pg.wait_for_timeout(1200)
    vsync(pg, 500)
    print(f'      stato sync: {V(pg, "core/sync.js", "m.statusText()")!r}; pending: {list(lsj(pg, "margine.pending.v1", {}).keys())}')
    check(not any(k.startswith('42.1.1.') for k in parent.user_props()), 'nota oltre 8 KB accettata dal servizio (non atteso)')
    check('non è stata salvata su Google' in body_text(pg), 'nota rifiutata dal servizio ma nessun avviso visibile nell’app')
    check(len(note_of(pg, key)) == 9000, 'nota locale persa dopo il collegamento')


@test()
def qa_14_collegamento_setup_e_chiave_sbagliata(env, dev):
    parent = Srv(); env.srvs.append(parent)
    seed = {'margine.nota.42.1.14.14.aaaaaaaa-bbbb-4ccc-8ddd-000000000014': json.dumps({'note': 'Locale prima del collegamento', 't': 1})}
    pg = env.new(dev, srv=parent, configured=False, storage=seed, url='/v2/#setup=' + GAS_URL + '|' + KEY, wait=None)
    pg.wait_for_selector('#text .v', state='attached'); pg.wait_for_timeout(900)
    cfg = lsj(pg, 'margine.api', None)
    check(cfg and cfg.get('key') == KEY, 'link #setup non salvato')
    check('#setup' not in pg.evaluate('location.href'), 'il link con la chiave resta nella barra degli indirizzi')
    check(any('Locale prima' in (lsj(pg, k, {}) or {}).get('note', '') for k in keys_p(pg, 'margine.nota.')), 'dato locale perso al collegamento')
    check(any('Locale prima' in str(v) for v in parent.user_props().values()), 'dato locale non caricato dopo il collegamento via link')
    # link con chiave sbagliata
    pg2 = env.new(dev, srv=parent, configured=False, storage={}, url='/v2/#setup=' + GAS_URL + '|CHIAVEERRATA12345', wait=None)
    pg2.wait_for_selector('#text .v', state='attached'); pg2.wait_for_timeout(900)
    saved = lsj(pg2, 'margine.api', None)
    print(f'      link con chiave errata: salvato={bool(saved)}, toast={pg2.evaluate("document.getElementById(`toast`)?.textContent")!r}')
    check(not saved, 'link con chiave errata salvato come collegamento valido: la v2 dice «Collegato a Google» senza verificare la chiave')
    # chiave sbagliata in configurazione salvata: nessun dato perso
    pg3 = env.new(dev, srv=parent, configured=False, storage={'margine.api': json.dumps({'url': GAS_URL, 'key': 'CHIAVESBAGLIATA123456'}), 'margine.nota.42.1.14.14.bbbbbbbb-bbbb-4ccc-8ddd-000000000015': json.dumps({'note': 'Con chiave errata', 't': 2})}, url='/v2/', wait=None)
    pg3.wait_for_selector('#text .v', state='attached'); pg3.wait_for_timeout(600)
    check(any('Con chiave errata' in (lsj(pg3, k, {}) or {}).get('note', '') for k in keys_p(pg3, 'margine.nota.')), 'dato locale perso con chiave errata')


@test()
def qa_15_scollega_nota_poi_ricollega(env, dev):
    parent, A, _ = pair(env, dev)
    pa = v2(env, dev, srv=A)
    med_ui(pa, 15, 'Prima di scollegare'); vsync(pa)
    V(pa, 'core/api.js', 'm.clearConfig()')
    med_ui(pa, 15, 'Scritta mentre scollegato')                 # locale
    V(pa, 'core/api.js', f'm.setConfig({json.dumps(GAS_URL)},{json.dumps(KEY)})')
    vsync(pa, 700)
    texts = [(lsj(pa, k, {}) or {}).get('note') for k in keys_p(pa, 'margine.nota.42.1.15.')]
    print(f'      su dispositivo: {texts}')
    server_texts = [str(v) for k, v in parent.user_props().items() if k.startswith('42.1.15.') and k.endswith('.note')]
    print(f'      sul servizio: {server_texts}')
    check(any('Scritta mentre scollegato' in t for t in server_texts), 'nota scritta mentre scollegato mai caricata sul servizio dopo il ricollegamento')


@test()
def qa_16_chiave_sbagliata_poi_corretta(env, dev):
    parent = Srv(); env.srvs.append(parent)
    pg = v2(env, dev, srv=parent, configured=False, storage={'margine.api': json.dumps({'url': GAS_URL, 'key': 'CHIAVESBAGLIATA123456'})})
    V(pg, 'core/notes.js', 'm.saveNote(m.newId(42,1,16,16), {note:"Con chiave sbagliata"})')
    vsync(pg, 500)
    print(f'      stato: {V(pg, "core/sync.js", "m.statusText()")!r}')
    check(any('Con chiave sbagliata' in (lsj(pg, k, {}) or {}).get('note', '') for k in keys_p(pg, 'margine.nota.42.1.16.')), 'dato perso con chiave errata')
    V(pg, 'core/api.js', f'm.setConfig({json.dumps(GAS_URL)},{json.dumps(KEY)})'); pg.wait_for_timeout(700)
    check(any('Con chiave sbagliata' in str(v) for v in parent.user_props().values()), 'dopo la chiave corretta il dato non è stato caricato')


@test()
def qa_17_cambio_aspetto_e_traduzione_non_toccano_dati(env, dev):
    parent, A, B = pair(env, dev)
    pa = v2(env, dev, srv=A)
    med_ui(pa, 17, 'Dato da proteggere'); tap(pa, 18); pa.click('#act-altro'); pa.click('#act-more #act-bm'); pa.wait_for_timeout(120); vsync(pa, 500)
    prefixes = ('margine.nota.', 'margine.bm', 'margine.labels', 'margine.pending', 'margine.snapshot')
    snap = lambda: {k: ls(pa, k) for k in pa.evaluate('Object.keys(localStorage)') if k.startswith(prefixes)}
    before = snap()
    V(pa, 'core/theme.js', 'm.setTheme("dark")'); V(pa, 'core/theme.js', 'm.setSize(3)'); V(pa, 'core/theme.js', 'm.setLead(2)')
    V(pa, 'traduzioni.js', 'm.setPrimary(m.LIST[1].id)'); V(pa, 'traduzioni.js', 'm.setCompare(m.LIST[0].id)')
    pa.reload(); pa.wait_for_selector('#text .v', state='attached'); pa.wait_for_timeout(400)
    after = snap()
    diff = [k for k in set(before) | set(after) if before.get(k) != after.get(k)]
    check(not diff, 'cambi di aspetto/traduzione hanno modificato: ' + str(diff))
    eq(ls(pa, 'margine.theme'), 'dark', 'tema salvato')


@test()
def qa_18_offline_online_eventi_e_sync_timer(env, dev):
    """Scrittura senza rete, poi ritorno della rete: deve partire da solo (evento online / intervallo)"""
    parent, A, _ = pair(env, dev)
    pa = v2(env, dev, srv=A)
    A.fail = True
    V(pa, 'core/notes.js', 'm.saveNote(m.newId(42,1,18,18), {note:"Offline poi online"})'); pa.wait_for_timeout(900)
    st = V(pa, 'core/sync.js', 'm.statusText()')
    print(f'      stato offline: {st!r}')
    A.fail = False
    pa.evaluate('dispatchEvent(new Event("online"))'); pa.wait_for_timeout(900)
    check(any('Offline poi online' in str(v) for v in parent.user_props().values()), 'evento online non ha svuotato la coda')


@test()
def qa_19_due_schede_stesso_browser(env, dev):
    """Due schede della v2 aperte nello stesso browser (stesso localStorage), entrambe offline: nessuna modifica deve sparire dalla coda"""
    parent = Srv(); env.srvs.append(parent)
    A1 = View(parent); A2 = View(parent)
    p1 = v2(env, dev, srv=A1)
    p2 = p1.context.new_page(); p2.set_default_timeout(5000)
    p2.on('pageerror', lambda e: env.errs[-1].append('PAGEERROR ' + str(e)))
    p2.route('**/*', harness.make_handler(A2)) if False else None
    p2.context.route('**/*', harness.make_handler(A2))
    p2.goto('http://localhost/v2/'); p2.wait_for_selector('#text .v', state='attached'); p2.wait_for_timeout(400)
    A1.fail = True; A2.fail = True
    V(p1, 'core/notes.js', 'm.saveNote(m.newId(42,1,20,20), {note:"Scheda uno"})'); p1.wait_for_timeout(200)
    V(p2, 'core/notes.js', 'm.saveNote(m.newId(42,1,21,21), {note:"Scheda due"})'); p2.wait_for_timeout(200)
    pend = lsj(p1, 'margine.pending.v1', {})
    print('      coda nel browser dopo le due modifiche:', sorted(pend.keys()))
    check(any('.20.20.' in k for k in pend) and any('.21.21.' in k for k in pend), 'la seconda scheda ha sovrascritto la coda della prima (modifica persa): ' + str(sorted(pend.keys())))
    A1.fail = False; A2.fail = False
    vsync(p2, 800); vsync(p1, 500)
    txt = ' '.join(str(v) for v in parent.user_props().values())
    check('Scheda uno' in txt and 'Scheda due' in txt, 'sul servizio mancano modifiche delle due schede')


@test()
def qa_20_segnalibro_e_colore_contemporanei(env, dev):
    parent, A, B = pair(env, dev)
    pa = v2(env, dev, srv=A); pb = v2(env, dev, srv=B); vsync(pa); vsync(pb)
    B.fail = True
    V(pb, 'core/notes.js', 'm.toggleBm(42,1,6)')
    V(pa, 'core/notes.js', 'm.toggleBm(42,1,6)'); vsync(pa)
    V(pa, 'core/notes.js', 'm.setLabels(["Gioia A","Pace","Fede","Speranza","Dubbio"])'); vsync(pa)
    V(pb, 'core/notes.js', 'm.setLabels(["Gioia B","Pace","Fede","Speranza","Dubbio"])')
    B.fail = False; vsync(pb, 600); vsync(pa, 400); vsync(pb, 300)
    bms = [m for m in lsj(pb, 'margine.bm', []) if m[:3] == [42, 1, 6]]
    print('      segnalibri su B:', len(bms), ' etichetta 0 su B:', lsj(pb, 'margine.labels')[0], ' su A:', lsj(pa, 'margine.labels')[0])
    check(len(bms) == 1, f'segnalibro duplicato o mancante su B: {len(bms)}')
    # Due modifiche diverse dello stesso significato sono un conflitto: va mostrato e scelto, non scelto da solo.
    same = lsj(pb, 'margine.labels')[0] == lsj(pa, 'margine.labels')[0]
    check(same or 'contemporane' in body_text(pb), 'etichetta del colore diversa sui due dispositivi senza scelta visibile: A=' + lsj(pa, 'margine.labels')[0] + ' B=' + lsj(pb, 'margine.labels')[0])


# =====================================================================
# Test aggiunti con le correzioni di sincronizzazione (foglio conflitti, riga di stato, chiave, contatore 8 KB)
@test()
def dati_foglio_conflitti_tieni_l_altra(env, dev):
    parent, A, B = pair(env, dev)
    pa = v2(env, dev, srv=A); med_ui(pa, 1, 'Versione iniziale'); vsync(pa)
    key = med_keys(pa)[0]
    pb = v2(env, dev, srv=B); vsync(pb)
    B.fail = True
    med_ui(pb, 1, 'Versione B (offline)'); vsync(pb)
    med_ui(pa, 1, 'Versione A'); vsync(pa)
    B.fail = False; vsync(pb, 600); vsync(pb, 300)
    check('contemporane' in body_text(pb), 'avviso «Modifiche contemporanee» non visibile nel lettore')
    pb.click('.sy-alert button:has-text("Confronta")'); pb.wait_for_timeout(400)
    sheet = pb.inner_text('#sheet')
    check('Due versioni diverse' in sheet and 'Versione B (offline)' in sheet and 'Versione A' in sheet, 'foglio conflitti senza le due versioni: ' + sheet[:200])
    shot(pb, 'dati-foglio-conflitti')
    pb.click('#sheet button:has-text("Tieni l’altra")'); pb.wait_for_timeout(500)
    eq(note_of(pb, key), 'Versione A', 'testo dopo «Tieni l’altra»')
    check(not any(v.get('conflict') for v in lsj(pb, 'margine.pending.v1', {}).values()), 'conflitto ancora in coda dopo la scelta')


def apri_home(pg):
    """Apre la Home dopo un ricaricamento (con un versetto selezionato la barra delle sezioni è nascosta)"""
    pg.reload(); pg.wait_for_selector('#text .v', state='attached'); pg.wait_for_timeout(400)
    pg.click('#tabs [data-sec="home"]'); pg.wait_for_timeout(300)


@test()
def dati_riga_stato_rete_e_chiave_errata(env, dev):
    parent, A, _ = pair(env, dev)
    pa = v2(env, dev, srv=A)
    A.fail = True
    med_ui(pa, 3, 'Offline'); vsync(pa, 500)
    apri_home(pa)
    line = pa.inner_text('.hm-sync')
    check('In attesa di rete · 1 modifica' in line, 'riga di stato offline: ' + line)
    A.fail = False; vsync(pa, 600)
    apri_home(pa)
    check('Sincronizzato alle' in pa.inner_text('.hm-sync'), 'riga di stato dopo la sincronizzazione: ' + pa.inner_text('.hm-sync'))
    # chiave sbagliata: errore visibile, la modifica resta in coda e NON è marcata come rifiutata
    V(pa, 'core/api.js', 'm.setConfig(' + json.dumps(GAS_URL) + ',"CHIAVESBAGLIATA123456")')
    pa.click('#tabs [data-sec="bibbia"]'); pa.wait_for_selector('#text .v'); pa.wait_for_timeout(250)
    med_ui(pa, 3, 'Con chiave sbagliata'); vsync(pa, 500)
    apri_home(pa)
    line = pa.inner_text('.hm-sync')
    check(line.startswith('Errore: ') and 'chiave' in line, 'chiave errata non mostrata come errore: ' + line)
    pend = lsj(pa, 'margine.pending.v1', {})
    check(pend and not any(v.get('bad') for v in pend.values()), 'chiave errata ha marcato la modifica come rifiutata: ' + str(pend))
    # chiave giusta: la modifica in coda parte da sola
    V(pa, 'core/api.js', f'm.setConfig({json.dumps(GAS_URL)},{json.dumps(KEY)})'); pa.wait_for_timeout(800)
    check(any('Con chiave sbagliata' in str(v) for v in parent.user_props().values()), 'dopo la chiave giusta la modifica non è partita')


@test()
def dati_contatore_8kb_nell_editor(env, dev):
    parent, A, _ = pair(env, dev)
    pa = v2(env, dev, srv=A)
    tap(pa, 13); pa.click('#act-med'); pa.wait_for_selector('#editor:not([hidden])')
    pa.fill('#ed-text', 'b' * 500); pa.wait_for_timeout(80)
    check(pa.locator('.ed-count').is_visible() and pa.locator('.ed-count.near').count() == 0, 'il contatore è sempre in vista, discreto finché si è lontani dal limite')
    pa.fill('#ed-text', 'c' * 7600); pa.wait_for_timeout(120)
    count = pa.inner_text('.ed-count')
    check('KB di 8' in count and pa.locator('.ed-count.near').count() == 1, 'contatore vicino al limite assente: ' + repr(count))
    shot(pa, 'dati-contatore-8kb')
    pa.click('#ed-done'); pa.wait_for_timeout(120)
