"""Accento = colore del libro letto per ultimo (stessa tinta della copertina, più vivo): Genesi di partenza, poi Giovanni e Giosuè.
Il testo d'accento e i pulsanti devono avere 4,5:1; nessun blu iniziale."""
from harness import *

def _lum(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in c]
    return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]
def _cr(a, b):
    x, y = _lum(a), _lum(b); return (max(x, y) + .05) / (min(x, y) + .05)
def _acc(pg, name='--accent'):
    return pg.evaluate("n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim().toLowerCase()", name)
def _check_pair(v, theme, label):
    bgs = ['#ffffff', '#f2f2f7'] if theme == 'light' else ['#1c1c1e', '#000000']
    c = min(_cr(v['text'], b) for b in bgs)
    check(c >= 4.5, f'{label}: testo d’accento {v["text"]} {c:.2f}:1')
    check(max(_cr(v['ink'], v['fill']), 0) >= 4.5, f'{label}: testo sui pulsanti {v["ink"]} su {v["fill"]}')

@test()
def accento_segue_il_libro_letto(env, dev):
    pg = env.new(dev, storage={'margine.theme': 'light'})
    genesi = _acc(pg); check(genesi == '#0e235a', 'Genesi di partenza ' + genesi); check(genesi != '#007aff', 'nessun blu iniziale')
    open_ref(pg, 0, 1, 1); g = _acc(pg)
    open_ref(pg, 42, 3, 16); gv = _acc(pg)
    open_ref(pg, 5, 1, 1); gs = _acc(pg)
    check(len({g, gv, gs}) == 3, f'tre valori diversi: {g} {gv} {gs}')
    eq(g, genesi, 'Genesi riletta'); eq(_acc(pg, '--accent-ink'), '#ffffff')
    for val, nome in [(g, 'Genesi'), (gv, 'Giovanni'), (gs, 'Giosuè')]:
        ink = _acc(pg, '--accent-ink')
        _check_pair({'text': val, 'fill': val, 'ink': ink}, 'light', nome)
    # tutti i 66 libri, chiaro e scuro: stessi vincoli
    res = pg.evaluate("import('/js/core/accent.js').then(m=>Array.from({length:66},(_,i)=>[i,m.accentFor(i)]))")
    for i, p in res:
        _check_pair({'text': p['light']['text'], 'fill': p['light']['fill'], 'ink': p['light']['ink']}, 'light', f'libro {i}')
        _check_pair({'text': p['dark']['text'], 'fill': p['dark']['fill'], 'ink': p['dark']['ink']}, 'dark', f'libro {i} scuro')
    d = env.new(dev, storage={'margine.theme': 'dark'})
    open_ref(d, 42, 3, 16); dv = _acc(d); ddi = _acc(d, '--accent-ink')
    _check_pair({'text': dv, 'fill': dv, 'ink': ddi}, 'dark', 'Giovanni scuro')
    shot(d, f'accento_giovanni_scuro_{dev}')
