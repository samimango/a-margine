"""Bibbia Studio v2 · accessibilità e robustezza: cache di /v2/ al sicuro dal worker della vecchia app, versetti da tastiera,
focus dei pannelli, contrasto delle scritte attenuate, «Riduci movimento» nello swipe indietro."""
import threading, http.server, functools
from harness import *
import t_v2 as base


@test('phone')
def test_a11y_worker_vecchia_app_non_cancella_cache_v2(env, dev):
    """Il worker di «/» (vecchia app) pulisce solo le sue cache «margine-…»: quella di /v2/ resta e /v2/ si riapre senza rete"""
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(s, *a): pass
        def end_headers(s): s.send_header('Cache-Control', 'no-cache'); super().end_headers()
    H.extensions_map = {**H.extensions_map, '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.json': 'application/json'}
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    root = f'http://localhost:{srv.server_address[1]}/'
    try:
        c = env.br.new_context(service_workers='allow', locale='it-IT', **PHONE); env.ctxs.append(c)
        pg = c.new_page(); pg.set_default_timeout(10000); errs = []; env.errs.append(errs)
        c.route('**/fonts.g*/**', lambda r, q: r.fulfill(status=200, content_type='text/css', body=''))
        c.route('https://script.google.com/**', lambda r, q: r.fulfill(status=200, content_type='application/json', body='{"ok":false,"code":"auth","error":"x"}'))
        pg.goto(root + 'v2/'); pg.wait_for_selector('#tabs')
        pg.evaluate("navigator.serviceWorker.ready.then(()=>0)"); pg.reload(); pg.wait_for_selector('#tabs')
        pg.wait_for_function("caches.keys().then(k=>k.some(n=>n.startsWith('bibbia-studio-')))", timeout=15000)
        pg.wait_for_timeout(1500)
        before = pg.evaluate("caches.keys().then(async ks=>{const o={};for(const k of ks)o[k]=(await (await caches.open(k)).keys()).length;return o})")
        v2name = [k for k in before if k.startswith('bibbia-studio-')][0]
        # attiva il worker della vecchia app (scope «/»)
        pg.evaluate("navigator.serviceWorker.register('/sw.js', {scope: '/'}).then(r => new Promise(res => { const w = r.installing || r.waiting || r.active; if (w.state === 'activated') return res(); w.addEventListener('statechange', () => { if (w.state === 'activated') res(); }); }))")
        pg.wait_for_timeout(1500)
        after = pg.evaluate("caches.keys().then(async ks=>{const o={};for(const k of ks)o[k]=(await (await caches.open(k)).keys()).length;return o})")
        check(v2name in after, 'la cache di /v2/ è stata cancellata: ' + str(list(after)))
        check(after[v2name] >= before[v2name] * 0.9, f'file in cache di /v2/: {before[v2name]} → {after[v2name]}')
        c.set_offline(True)
        pg.goto(root + 'v2/'); pg.wait_for_selector('#tabs'); pg.wait_for_selector('#text .v, #text .missing', state='attached')
        check(pg.evaluate('!!document.querySelector("#tabs [data-sec=bibbia]")'), '/v2/ si riapre senza rete')
        c.set_offline(False)
    finally: srv.shutdown(); srv.server_close()


@test('phone')
def test_a11y_versetti_da_tastiera(env, dev):
    """Un solo versetto nella sequenza di Tab; frecce per spostarsi; Invio/Spazio selezionano; Esc toglie la selezione"""
    pg = base.v2(env, dev)
    eq(pg.evaluate('document.querySelectorAll("#text .v:not(.cmp)[tabindex=\\"0\\"]").length'), 1, 'un solo versetto con tabindex 0')
    check(pg.evaluate('document.querySelectorAll("#text .v:not(.cmp)[tabindex=\\"-1\\"]").length') > 5, 'gli altri fuori dalla sequenza di Tab')
    eq(pg.evaluate('document.querySelector("#text .v").getAttribute("role")'), 'button', 'ruolo del versetto')
    pg.focus('#text .v[tabindex="0"]')
    n0 = pg.evaluate('Number(document.activeElement.dataset.n)')
    pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(80)
    eq(pg.evaluate('Number(document.activeElement.dataset.n)'), n0 + 1, 'freccia giù: versetto seguente')
    eq(pg.evaluate('document.querySelectorAll("#text .v:not(.cmp)[tabindex=\\"0\\"]").length'), 1, 'sempre un solo tabindex 0')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(120)
    eq(selected(pg), [n0 + 1], 'Invio seleziona')
    eq(pg.evaluate('document.activeElement.getAttribute("aria-pressed")'), 'true', 'aria-pressed')
    pg.keyboard.press('Space'); pg.wait_for_timeout(120)
    eq(selected(pg), [], 'Spazio deseleziona')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(100); pg.keyboard.press('Escape'); pg.wait_for_timeout(120)
    eq(selected(pg), [], 'Esc toglie la selezione')


def selected(pg): return pg.evaluate('[...document.querySelectorAll(".v.sel")].map(e=>Number(e.dataset.n))')


@test('phone')
def test_a11y_focus_nei_pannelli(env, dev):
    """Aprendo un pannello il focus va dentro e ci resta (resto inerte); chiudendo torna al pulsante di partenza"""
    pg = base.v2(env, dev)
    pg.focus('#btn-aa'); pg.keyboard.press('Enter'); pg.wait_for_selector('#sheet .panel'); pg.wait_for_timeout(300)
    check(pg.evaluate('!!document.activeElement.closest(".panel")'), 'il focus è dentro il pannello')
    eq(pg.evaluate('document.getElementById("reader").inert'), True, 'il resto della pagina è inerte')
    for _ in range(25):
        pg.keyboard.press('Tab')
        check(pg.evaluate('!document.activeElement || document.activeElement===document.body || !!document.activeElement.closest(".panel")'), 'il Tab esce dal pannello')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(450)
    eq(pg.evaluate('document.activeElement.id'), 'btn-aa', 'il focus torna al pulsante di partenza')
    eq(pg.evaluate('document.getElementById("reader").inert'), False, 'pagina di nuovo attiva')
    # pannello che ne apre un altro (selettore → libreria): alla fine il focus torna dove era partito
    pg.focus('#ref'); pg.keyboard.press('Enter'); pg.wait_for_selector('#sheet .pk-lib'); pg.wait_for_timeout(300)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(450)
    eq(pg.evaluate('document.activeElement.id'), 'ref', 'dal selettore: focus di nuovo su «riferimento»')


def lum(h):
    r, g, b = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    f = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    return .2126 * f(r) + .7152 * f(g) + .0722 * f(b)
def ratio(a, b):
    x, y = sorted([lum(a), lum(b)], reverse=True); return (x + .05) / (y + .05)


@test('phone')
def test_a11y_contrasto_scritte_attenuate(env, dev):
    """--dim (sigle, numeri dei versetti, didascalie) ≥ 4,5:1 su sfondo e pannello in tutti e tre i temi"""
    pg = base.v2(env, dev)
    for th in ('light', 'paper', 'dark'):
        v = pg.evaluate("""t=>{document.documentElement.dataset.theme=t;const s=getComputedStyle(document.documentElement);
          const hex=x=>{const c=document.createElement('canvas').getContext('2d');c.fillStyle=x.trim();return c.fillStyle};
          return [hex(s.getPropertyValue('--dim')),hex(s.getPropertyValue('--bg')),hex(s.getPropertyValue('--panel'))]}""", th)
        for bg in v[1:]:
            check(ratio(v[0], bg) >= 4.5, f'{th}: {v[0]} su {bg} = {ratio(v[0], bg):.2f}')


@test('phone')
def test_a11y_riduci_movimento_swipe_indietro_studio(env, dev):
    """Con «Riduci movimento» lo swipe dal bordo in Studio fa tornare indietro, ma senza lo scorrimento di 220 ms"""
    pg = base.v2(env, dev)
    pg.emulate_media(reduced_motion='reduce')
    pg.click('#tabs [data-sec="studio"]'); pg.wait_for_selector('#pane .st-li'); pg.wait_for_timeout(500)
    pg.click('#pane .st-li >> nth=0'); pg.wait_for_selector('#pane .st-back'); pg.wait_for_timeout(500)
    pg.evaluate("()=>{window.__anim=[];const o=Element.prototype.animate;Element.prototype.animate=function(k,op){window.__anim.push(op&&op.duration);return o.call(this,k,op)}}")
    pg.mouse.move(6, 400); pg.mouse.down()
    for i in range(1, 21): pg.mouse.move(6 + i * 12, 400)
    pg.mouse.up(); pg.wait_for_timeout(60)
    check(pg.evaluate('!document.querySelector("#pane .st-back")'), 'il gesto riporta indietro subito')
    check(220 not in pg.evaluate('window.__anim'), 'nessuno scorrimento di 220 ms: ' + str(pg.evaluate('window.__anim')))
