# A margine — architettura

App statica (HTML + CSS + moduli ES, nessuna build, nessuna libreria) per leggere la Riveduta 2020 e tenere meditazioni.
Funziona da GitHub Pages e da iPhone con «Aggiungi a Home». Il servizio Google (Apps Script) è facoltativo: senza, l'app lavora in locale.

## Mappa dei file

```
index.html            guscio: meta iOS, CSP, script del tema (con hash), 4 CSS, #screens, #tabs, #toast
css/tokens.css        TUTTI i token (colori, temi light/paper/dark, tinte dei 5 colori, ombre, raggi, spazi)
css/base.css          barra scheda, barra alta, toast, foglio (sheet), popover
css/components.css    pulsanti, card, righe, segmenti, chip, palette colori
css/screens.css       stili delle singole schermate
js/main.js            avvio: tema, router, schermate, feature, sincronizzazione, service worker
js/core/              il NUCLEO (vedi sotto)
js/components/        pezzi di interfaccia condivisi (topbar, palette, seg, entry, conflitti, aspetto)
js/screens/           una schermata per file (oggi, libreria, libro, leggi, nota, quaderno, cerca, impostazioni, collega)
js/features/          funzioni aggiuntive: UN file per funzione + la riga in index.js
backend/Code.gs       backend Apps Script (un solo file, include legacy/protocol.js identico)
backend/appsscript.json
sw.js                 service worker (rete prima, cache di riserva, versione automatica)
tests/                Playwright + backend vero eseguito in Node (python3 tests/run.py)
legacy/ legacy-tests/ design-demo/   materiale di riferimento, non fa parte dell'app
```

### Fogli, popover e navigazione

`ui.sheet()` aggiunge un livello alla cronologia (`pushOverlay`); chiuderlo con `close()` fa un `history.back()` il cui `popstate` arriva dopo. Per questo il router tiene un contatore (`popsPending`): finché un popstate di chiusura è atteso, ogni `router.go()` viene messa in coda e parte appena il popstate è stato gestito (rete di sicurezza: 600 ms). Quindi `sheet.close(); nav.openRef(...)` o `router.go(...)` subito dopo la chiusura funziona, senza ritardi artificiali.
`ui.popover()` registra subito i suoi ascoltatori (tocco fuori ed Esc) e ignora il tocco che l'ha aperto confrontando `event.timeStamp`: niente `setTimeout`, che con la pagina occupata poteva far perdere il primo tocco «fuori».

### Parametri delle schermate delle feature

- `mondo`: `{luogo: '<id in data/places.json>'}` mappa centrata sul luogo con la sua scheda, `{misura: '<id in data/measures.json>'}` scheda di una misura, moneta, ora, mese o festa, `{personaggio: '<id in data/people.json>'}` scheda di un personaggio, `{sezione: 'luoghi'|'misure'|'tempo'|'personaggi'|'mappa'}` apre direttamente la sezione, `{from: '<id schermata>'}` dove torna la freccia indietro (es. `oggi`, `impostazioni`). Senza parametri: la home di Mondo.
- `progressi`, `memoria`: senza parametri.

### Velocità di navigazione

- Prefetch anticipato: la pagina di un libro, Oggi e il tocco su un capitolo chiamano `chapters.warm(libro, cap)` (no-op se non collegati/offline o già in cache; deduplicato con `fetchChapter`) prima di `openRef`.
- `router`: la sfumatura di ingresso è di 80 ms (nota 100 ms), nessun ritardo per le schede; `focusScreen` sposta il focus nel frame successivo (mai layout forzato durante il cambio). La pillola delle schede scivola in .22 s.
- `libreria`: le copertine si costruiscono una sola volta in `build`; `show()` aggiorna solo il puntino «in lettura».
- `leggi`: capitoli con più di 100 versetti si disegnano a pezzi: i primi 40 subito (o fino al versetto da raggiungere), il resto nei tempi morti (`requestIdleCallback`). `#verses` ha `data-complete="0|1"` (1 = tutti i versetti nel DOM). Gli operatori che hanno bisogno di tutto il DOM (salto a un versetto, ripristino dello scorrimento) chiamano `flushRender()`; `trackPos` e il segno «letto» aspettano la fine del disegno. Chi legge `.verse` dal DOM subito dopo `chapter:loaded` in un capitolo lungo può trovarne solo una parte: aspettare `data-complete="1"`.

### Avvio e offline

`loadFeatures` mette `<link rel="modulepreload">` per tutte le feature (scaricate in parallelo, eseguite in ordine). I dati pesanti (`data/*.json`) si caricano solo al bisogno o a riposo (`requestIdleCallback`): all'avvio parte soltanto `measures.json` (parole sottolineate di serie). `sw.js` salva a riposo, dopo il caricamento, anche i file caricati al bisogno (`LAZY`: `css/f-*.css`, `data/*.json`, moduli di Mondo, compresi `mondo-terra.js` e `mondo-terra-levante.js`): se si aggiunge una feature con CSS o dati propri, aggiungerli a quell'elenco.

### Nucleo (`js/core`)

| modulo | compito |
|---|---|
| `store.js` | localStorage sicuro (`K` = le chiavi) |
| `bus.js` | eventi: `screen:before`, `screen:show`, `notes:changed`, `data:changed`, `sync:state`, `sync:conflict`, `chapter:loaded`, `selection:changed`, `config:changed`, `theme:changed` |
| `api.js` | indirizzo e chiave del servizio, `call(method, data)`, `checkConfig`, link `#setup=` |
| `sync.js` | modifiche in attesa, revisioni, conflitti, istantanea; formato identico al vecchio servizio |
| `notes.js` | note, colori, segnalibri, posizione, recenti, giorni e statistiche |
| `chapters.js` | cache dei capitoli (IndexedDB), recupero con deduplica, precaricamento (`prefetchAround`: +1, −1, +2; `warm(b, c)`: prefetch immediato e silenzioso di un capitolo che sta per aprirsi), testo importato |
| `bible.js` | nomi, sigle, conteggi, sezioni, tavolozze dei libri, `parseRef` / `findBook` / `fmtRef` |
| `router.js` | schermate, cronologia del browser, fogli, transizioni |
| `ui.js` | `toast`, `sheet`, `popover`, `copyToClipboard` |
| `icons.js` | `icon`, `iconSvg`, `registerIcons`, `fleuron` |
| `features.js` | registro delle feature e hook |
| `theme.js`, `nav.js`, `dom.js`, `covers.js` | tema/carattere, `openRef/openBook/openNote`, `h()`, copertine SVG |

## Dati: non cambiano

- localStorage: `margine.pos`, `margine.nota.<id>`, `margine.bm`, `margine.labels`, `margine.theme`, `margine.font`, `margine.lead`, `margine.recent`, `margine.recentsearch`, `margine.lastmed`, `margine.pending.v1`, `margine.snapshot.v1`, `margine.notes.sync`, `margine.bm.sync`.
  Nuove, solo locali: `margine.api` ({url,key}), `margine.days`, `margine.read`. Le note hanno un campo locale `t` (data) mai inviato al servizio.
- IndexedDB: `margine-cache` / `chapters` e `margine-bibbia` / `testo`.
- Servizio: UserProperties, una voce per campo `{"rev":n,"value":v}` (id come `42.3.16.note`, `.color`, `bm.<l>.<c>.<v>`, `label.<i>`).
  Un file nuovo che salva dati NON deve usare queste chiavi: usi `margine.<nome-feature>.*`.

## Come si aggiunge una funzione

1. Crea `js/features/<nome>.js` che chiama `registerFeature({id: '<nome>', ...})`.
2. Aggiungi UNA riga `'<nome>',` in `js/features/index.js`.
3. Fine. Un modulo che dà errore viene saltato (console), l'app parte lo stesso.

Un agente che aggiunge una funzione tocca soltanto il proprio file e quella riga.

### Contratto di `registerFeature`

```js
import {registerFeature} from '../core/features.js';
registerFeature({
  id: 'esempio',                      // unico
  screens:        [{id, title, tab?, tabbar?, build(root, ctx, params), show?(params, ctx, prev), hide?}],
  settings:       [{id, section?, label, value?(ctx), icon?, order?, onTap?(ctx), href?, render?(rowEl, ctx)}],
  verseActions:   [{id, label, icon, order?, when?(sel, ctx), run(sel, ctx)}],      // barra azioni sulla selezione
  textDecorators: [{id, order?, decorate(textEl, {book,ch,n,id,text}, ctx)}],       // dopo il disegno di ogni versetto
  homeCards:      [{id, order?, render(ctx) -> Node|null}],                         // schermata Oggi
  bookCards:      [{id, order?, render(book, ctx) -> Node|null}],                   // pagina di un libro
  readerSettings: [{id, order?, render(container, ctx)}],                           // foglio «Aspetto della lettura»
  chapterHeader:  [{id, order?, render({book,ch,text}, ctx) -> Node|null}],
  chapterFooter:  [{id, order?, render({book,ch,text}, ctx) -> Node|null}],
  heroActions:    [{id, label, icon, order?, run(ctx)}],                            // accanto a «Continua»
  readerTopActions: [{id, label, icon, order?, when?(info), run(info, ctx)}],       // pulsanti icona (≥44px) nella barra in alto di Leggi; info = {book, ch, v, anchor}
  noteEditor:     {id, priority?, mount(box, api) -> {setText?, focus?, destroy?}}, // vince la priorità più alta
  onReady(ctx) {},
});
```

- `sel` = `{book, ch, from, to, ref, text, verses: [{n, text}]}` (capitolo a indici 0-based per il libro, versetti 1-based).
- Editor: `api = {id, text, changed(testo), setStatus(t), ctx}`. Chiama `changed` a ogni modifica: il nucleo salva, mette in coda e sincronizza. Senza editor registrato si usa la textarea predefinita.
- `ctx` (ultimo argomento di ogni hook) = `{router, store, api, bible, chapters, notes, sync, ui, bus, dom, icons, covers, nav, theme}`. Una feature importa i moduli del nucleo solo tramite `ctx` o `../core/...`, mai da altre feature.
- Un errore dentro un hook viene registrato in console e l'hook viene ignorato.
- Icone proprie: `ctx.icons.registerIcons({'<prefisso>-nome': '<path/circle viewBox 24>'})` (mai `Object.assign(ICONS, …)`); si consiglia un prefisso per feature (`asc-`, `mem-`).
- `chapterFooter` può restituire una propria card «Capitolo dopo»: se l'elemento ha `data-next` il nucleo nasconde la sua card e dà l'id `#bottomNext` a quella della feature (così c'è sempre UNA sola card, con lo stesso id per test e navigazione). Se nessuna feature la porta, resta quella del nucleo (disabilitata in Apocalisse 22).
- `readerTopActions`: il pulsante ha `id="topAct-<id>"` e `data-top-action`. «Ascolta» ne usa uno (cuffie): all'inizio del capitolo parte subito, altrimenti un popover `#ascoltaChoice` offre «Dall'inizio» / «Da qui».
- Ascolta: la PRIMA `speechSynthesis.speak()` deve partire sincrona nel gesto (iOS): è l'annuncio «Libro, capitolo N»; i versetti si caricano nel frattempo. Mai `await`/`setTimeout` prima. Se `onstart` non arriva in ~2 s: toast sul tasto del silenzioso (una volta per sessione).
- Atlante biblico (`mondo-atlante.js`, stile CSS `css/f-atlante.css`, caricato al bisogno da Mondo, tavola «Atlante» nella home di Mondo): otto tavole disegnate da zero, costa da `mondo-terra.js`, aree da `mondo-geo.js`, luoghi da `data/places.json`. Colori della carta fissi nel JS (una stampa non cambia tema). Le aree nuove e i percorsi sono indicativi e vanno marcati così.
- Mappa «Mondo della Bibbia» (`mondo-mappa.js`, dati in `mondo-geo.js`, `mondo-terra.js`, `mondo-terra-levante.js`): la costa è quella vera. `mondo-terra.js` è Natural Earth 1:50m (dominio pubblico) per tutto il riquadro −30…80 E, 2…62 N, tolleranza 0,025°. `mondo-terra-levante.js` è Natural Earth 1:10m (npm `world-atlas`) per il Levante 32…40,5 E, 27…36,5 N, tolleranza 0,003°; si carica in modo pigro solo da zoom 7,5 e copre il riquadro 50m (sfondo di mare sotto). Le aree delle tribù e dei regni sono ritagliate con una maschera (terra meno laghi) e i vertici vicini al Giordano o alle rive si allineano alla riva (`snapPunto` in `mondo-geo.js`). Anteprima in Oggi: `COSTA_ANTEPRIMA` in `mondo-geo.js` (10m, piccola). Mari e laghi sono contorni da coordinate note: non sono dati di costa.
  Regole di zoom: importanza 1–5 per luogo (5 Gerusalemme, 4 le sette città principali e i mari di base, 3–1 da zoom 7,6 / 8,6 / 9,4). Etichette di mare: se l'ancora è fuori vista si riporta dentro; altre etichette fuori vista restano nascoste. Filtri: periodo e tipo sono nel foglio «Filtri» (`openFiltri`), i livelli regionali restano in una riga sopra la mappa.
- Mappa (`mondo-mappa.js`): piastrelle senza etichette. CARTO `voyager_nolabels`/`dark_nolabels` ora richiedono una chiave gratuita (senza, ogni piastrella porta «API KEY REQUIRED»): di serie Esri World Shaded Relief; con `localStorage['margine.mondo.cartokey']` si usano le CARTO. Nomi solo nostri (`NAME`, `LABEL_AT`, `TIER1/2` in cima al file). Attribuzione e avviso offline stanno in una riga SOTTO la mappa.
- `heroActions`: il pulsante in Oggi ha `data-hero-action="<id>"`; le azioni sul versetto hanno `data-action="<id>"`.
- Le cifre di Oggi (giorni di fila, capitoli, libri) sono una sola riga di testo sotto «Riprendi»: si mostrano solo le cifre maggiori di zero (senza nessuna, la riga è nascosta); ogni cifra è un pulsante che apre la schermata `progressi` se esiste (altrimenti resta testo).

## Stile

- Mai colori, raggi, ombre o spazi scritti a mano in un file diverso da `css/tokens.css`: si usano le variabili (`--bg`, `--ink`, `--dim`, `--card`, `--chip`, `--line`, `--accent`, `--accent-text`, `--d1..5` e `--c1..5` per i colori dei versetti, `--bk` / `--accent-book` per il libro corrente).
- Raggi: `--r-xs` 4 (cover, barre), `--r-ctl` 10 (controlli), `--r-sm` 12, `--r-md` 14 (pannelli piccoli, segmenti), `--r-card` 16 (card), `--r-panel` 20 (fogli, pannelli grandi), `--r-pill`. Il raggio interno è quello esterno meno il padding. Solo i cerchi usano `50%`.
- Testo piccolo in accento: `--accent-text` (scuro sul tema carta; ≥4,5:1 su tutti i fondi). `--accent` resta per superfici e pulsanti.
- Etichette (`.eyebrow`): frase normale, tracking ≤ .04em. Il maiuscolo spaziato è solo `.eyebrow.caps` (hero «Riprendi da qui») e nelle intestazioni di sezione (`.testament`, `.sh .eyebrow`, `.libro-title .eyebrow`).
- Icone: `icon(nome, size)` ha due sole misure, 16 o 18 px (le altre si arrotondano), tratto 1.8 fisso. Ombre: `var(--shadow-card)` / `var(--shadow-tab)`, niente ombre colorate.
- Stili di una nuova feature: classe con prefisso (`.f-<nome>-...`) e regole in un `<style>` creato dal modulo o in un nuovo file CSS caricato dal modulo con `<link>` (consentito dalla CSP: `style-src 'self' 'unsafe-inline'`).
- Testo dell'interfaccia in italiano, tono semplice, accenti corretti.
- Ambito scuro locale: la classe `.theme-dark-scope` (in `tokens.css`) ridefinisce su un solo elemento gli stessi token del tema scuro, qualunque sia il tema dell'app. Il foglio di «Ascolta» la usa (`sh.el.classList.add('theme-dark-scope')`) invece di colori scritti a mano; dentro l'ambito basta usare `var(--bg)`, `var(--ink)` ecc. e impostare `background`/`color` dell'elemento.

## File che NON si toccano (salvo incarico esplicito sul nucleo)

`index.html`, `sw.js` (salvo la riga LAZY per i file di costa di Mondo), `css/tokens.css`, `css/base.css`, `js/main.js`, tutto `js/core/`, `js/screens/leggi.js`, `js/screens/nota.js`, `backend/`, `legacy/`, `tests/harness.py`, `tests/gas_host.js`, `manifest.webmanifest`.
In particolare: `sync.js` e `backend/Code.gs` (compreso `protocol.js` incluso, che deve restare identico a `legacy/protocol.js`) definiscono il formato dei dati; cambiarli rompe i dispositivi già in uso.
I test nuovi si aggiungono come `tests/t_<nome>.py` (e un nome in `tests/run.py`).

## Backend

`backend/Code.gs` serve sia `google.script.run` (vecchie funzioni `chapter`, `sync`, `wordSearch`, con chiave o solo per il proprietario) sia `doPost` (JSON in `text/plain`, per evitare il preflight CORS):
`{key, method, data}` con `method` = `sync | chapter | wordSearch | ping`; risposta `{ok, data}` oppure `{ok:false, error, code}` (`auth`, `setup`, `invalid`, `server`).
La chiave sta in ScriptProperties `MARGINE_KEY` (si crea con `setupKey()`), confronto a tempo costante. `doGet` mostra solo una pagina di cortesia.

## Sicurezza e CSP

La CSP è nel `<meta>` di `index.html`: `script-src 'self'` + l'hash dell'unico script inline del tema. Se si modifica quello script, ricalcolare l'hash (sha256, base64). `connect-src` ammette solo l'origine dell'app e `https://script.google.com`.
Il testo che arriva dal servizio o dall'utente entra sempre con `textContent` / `h()`, mai con `innerHTML` (l'unica eccezione sono le copertine SVG generate dal codice).

## Test

`python3 tests/run.py [filtro]` — Chrome di sistema, telefono 390x844 con tocco e desktop 1280x800. Il backend vero gira in Node (`tests/gas_host.js`) dietro `page.route`; nessun server di sviluppo. Zero errori in console è parte del test. Gli screenshot finiscono in `tests/shots/`.
