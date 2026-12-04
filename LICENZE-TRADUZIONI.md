# Bibbia Studio · traduzioni: licenze e fonti (fase 5)

Verificato il 2026-12-04 con ricerca web e lettura diretta delle pagine. Dove una fonte non è stata letta, è scritto.

## Incluse nell'app

| Sigla | Traduzione | Fonte del testo | Licenza (come dichiarata dalla fonte) | File nel repository |
|---|---|---|---|---|
| RV20 | Riveduta 2020 | LaParola.net, dal servizio Google dell'utente | © ADI-Media. Non inclusa nei file: resta nel servizio dell'utente | (nessuno) |
| DIO | Diodati 1885 (testo di Giovanni Diodati 1641, rivisto nel 1821) | eBible.org, modulo `ita1885`, file USFM `ita1885_usfm.zip`, contributo United Bible Societies | «Public Domain» (pagina eBible.org) | `v2/data/bibbie/dio/<indice>.json` |
| RIV27 | Riveduta 1927 (Luzzi) | eBible.org, modulo `ita1927`, file USFM `ita1927_usfm.zip`, contributo Bible Society in Italy | «Public Domain» (pagina eBible.org) | `v2/data/bibbie/riv27/<indice>.json` |
| — | Interlineare greco Giovanni 1 (prototipo in Studio) | STEPBible.org, TAGNT Mat-Jhn (file `TAGNT Mat-Jhn` del repository STEPBible-Data) | CC BY 4.0 (README di STEPBible-Data) | `v2/data/interlineare/jhn-1.json` |

Fonti lette:
- https://ebible.org/study/content/texts/ita1927/about.html: «Public Domain», contributo «Bible Society in Italy», «Riveduta Bibbia 1927».
- https://ebible.org/Bible/details.php?id=ita1885: «Public Domain», contributo «United Bible Societies», titolo «Diodati Bibbia 1885».
- https://ebible.org/study/content/texts/ita1885/about.html: traduttore Giovanni Diodati, «translated … in 1641», «revised in 1821».
- https://ebible.org/Bible/details.php?id=itadio: stesso testo Diodati (1641, rivisto 1821), «Public Domain». Non usato: è lo stesso testo del modulo `ita1885` già scaricato.
- https://raw.githubusercontent.com/STEPBible/STEPBible-Data/master/README.md: «CC BY 4.0» per i dati STEPBible-Data.

## Motivazione della licenza Riveduta 1927

- La fonte (eBible.org) la dichiara «Public Domain».
- Il curatore, Giovanni Luzzi, morì nel 1948 (https://www.rsi.ch/cultura/filosofia-e-religione/I-cento-anni-ben-portati-de-La-Bibbia-%E2%80%9CRiveduta%E2%80%9D-di-Giovanni-Luzzi--2485261.html). In Italia la durata del diritto d'autore è, di regola, la vita dell'autore più 70 anni (dato di legge, non verificato in questa ricerca): l'opera è di pubblico dominio dal 2019.
- Da verificare prima di una distribuzione commerciale: la Società Biblica potrebbe rivendicare diritti sulla revisione del 1927 (la fonte RSI non dice nulla in merito).

## Motivazione della licenza Diodati

- La fonte (eBible.org) dichiara «Public Domain». Il testo è del 1641, rivisto nel 1821: l'edizione 1885 è di pubblico dominio per età del testo, e la pagina eBible.org lo dichiara.
- Attenzione: il file incluso è l'edizione 1885 (base 1641/1821), NON il testo del 1649 richiesto all'inizio. Non ho trovato in questa ricerca un testo digitale del 1649 con licenza chiara (Wikisource italiano non è stato raggiungibile per la verifica).

## Esclusi, e perché

| Traduzione | Motivo |
|---|---|
| Diodati 1649 (testo del 1649 vero e proprio) | Nessun testo digitale con licenza verificata. Wikisource (it.wikisource.org) non raggiungibile dalla sandbox durante la ricerca. |
| Diodati revisione 1894 | Non trovata una fonte digitale con licenza verificata. |
| Riveduta Luzzi 1924 | Non separata dal 1927 nelle fonti; la sola fonte lette (RSI) dice che la versione di Luzzi è del 1924. Non inclusa come edizione distinta. |
| Martini (1769) | Pubblico dominio per età del testo, ma nessun testo digitale con licenza verificato. |
| CEI 1974 / CEI 2008 | BibleGateway riporta «This Bible is in the public domain in the United States» (solo USA) e nessun dato per l'Italia. Non basta: in Italia la CEI detiene i diritti. Esclusa. |
| Nuova Riveduta 2006 | https://dailyverses.net/it/traduzioni-bibliche/nr06: «Copyright © 2008 Società Biblica di Ginevra». Esclusa. |
| La Parola è Vita | https://www.bibleserver.com/PEV/Giovanni1 (piè di pagina): «copyright © 1981, 1994 by Biblica, Inc., used with permission». Esclusa. |
| Nuova Diodati | Non ricercata nel dettaglio: nessuna fonte libera trovata. Esclusa per prudenza. |

## Ricerca su archivi aperti

- https://github.com/scrollmapper/bible_databases: la lista delle traduzioni (140) non contiene nessun testo italiano (lettura della pagina del repository). Nessun file scaricato.
- CrossWire SWORD: i moduli eBible `ita1927eb.zip` (Riveduta 1927) e `itadio` / `ita1885eb` (Diodati) esistono, ma non li ho scaricati: il formato USFM bastava.

## Numerazione dei versetti (Diodati e Riveduta 1927 rispetto alla Riveduta 2020)

- Totale versetti: Riveduta 1927 = 31.102 (il totale standard). Diodati 1885 = 31.095 (7 in meno).
- Capitoli: 1.189, tutti coincidono con l'elenco dei capitoli dell'app.
- Non ho potuto leggere la Riveduta 2020 (LaParola.net non è raggiungibile dalla sandbox): l'allineamento è dunque per numero, con la Riveduta 1927 come riferimento più vicino.
- Capitoli con numerazione diversa da Riveduta 1927 (44 in totale, lista qui sotto): Diodati ha un numero di versetti diverso. Nell'app il confronto è per numero, e in quei capitoli compare la nota «numerazione diversa».

Capitoli in cui Diodati 1885 ha un numero di versetti diverso da Riveduta 1927 (libro, capitolo: Diodati/Riveduta 1927):
Genesi 35 (30/29); Esodo 35 (36/35), 36 (37/38); Numeri 8 (25/26), 12 (15/16), 13 (34/33); Deuteronomio 4 (48/49); Giudici 5 (32/31); 1 Samuele 20 (43/42), 23 (28/29), 24 (23/22), 30 (30/31); 2 Samuele 20 (25/26); 1 Re 22 (54/53); 1 Cronache 20 (7/8); Giobbe 38 (38/41), 39 (38/30), 40 (19/24); Salmi 18 (49/50); Ecclesiaste 11 (8/10), 12 (16/14); Isaia 8 (23/22), 9 (20/21), 21 (16/17), 50 (10/11); Geremia 16 (20/21), 20 (17/18); Ezechiele 16 (62/63), 20 (44/49), 21 (37/32); Osea 11 (11/12), 12 (15/14); Giona 1 (16/17), 2 (11/10); Marco 9 (51/50); Atti 19 (40/41); 2 Corinzi 1 (23/24), 13 (13/14); Galati 3 (30/29); Colossesi 3 (26/25), 4 (17/18); 3 Giovanni 1 (15/14); Apocalisse 7 (16/17), 12 (18/17).

## Pesi

- `v2/data/bibbie/dio/`: 66 file, 4,3 MB (non compressi), circa 1,4 MB compressi con gzip per tutta la Bibbia. Caricati uno libro alla volta.
- `v2/data/bibbie/riv27/`: 66 file, 4,25 MB (non compressi), circa 1,4 MB compressi.
- `v2/data/interlineare/jhn-1.json`: 54 KB, solo Giovanni 1.
- Nessun testo incluso nel repository per la Riveduta 2020.

## Formato

- Un file per libro: `<indice>.json` con l'indice 0–65 di `core/bible.js` (0 = Genesi, 42 = Giovanni, 65 = Apocalisse).
- Contenuto: array di capitoli; ogni capitolo è un array di versetti (stringhe). Il versetto n sta alla posizione n-1.
- Solo testo: nessuna nota, nessun apparato, nessun grassetto. Maiuscole iniziali del versetto (small caps USFM) riportate a minuscolo: «NEL» → «Nel».
