/* Stato della sincronizzazione nell'interfaccia v2: una riga discreta (Home, Aa), gli avvisi (lettore, Quaderno, Home),
   il foglio «Due versioni diverse» per i conflitti. Legge solo da core/sync.js: nessuna logica di dati qui. */
import {h} from './core/dom.js';
import * as sync from './core/sync.js';
import {on} from './core/bus.js';
import {openSheet} from './ui.js';

const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const hhmm = t => new Date(t).toLocaleTimeString('it-CH', {hour: '2-digit', minute: '2-digit'});

/* Testo della riga di stato: «Sincronizzato alle 10:42», «In attesa di rete · 3 modifiche», «Errore: …» */
export function statusLine(info = sync.syncInfo()) {
  let line;
  switch (info.kind) {
    case 'local': return 'Non collegato · le note restano su questo dispositivo';
    case 'conflict': line = plural(info.conflicts, 'modifica da confrontare', 'modifiche da confrontare'); break;
    case 'error': return 'Errore: ' + (info.msg || 'sincronizzazione non riuscita');
    case 'offline': line = 'In attesa di rete · ' + plural(info.queued, 'modifica', 'modifiche'); break;
    case 'queued': line = 'In attesa di sincronizzazione · ' + plural(info.queued, 'modifica', 'modifiche'); break;
    default: line = info.at ? 'Sincronizzato alle ' + hhmm(info.at) : 'Sincronizzato nel tuo account Google';
  }
  if (info.rejected) line += ' · ' + plural(info.rejected, 'non salvata su Google', 'non salvate su Google');
  return line;
}

/* Testo della riga di stato in Home: «Sincronizzato · 2 min fa», «In attesa di rete · 3 modifiche da inviare»,
   «Non collegato · Collega Google», «Conflitti da risolvere · 2 modifiche» */
const ago = t => {
  const min = Math.round((Date.now() - t) / 60000);
  if (min < 1) return 'poco fa';
  return min < 60 ? min + ' min fa' : hhmm(t);
};
export function homeLine(info = sync.syncInfo()) {
  let line;
  switch (info.kind) {
    case 'local': return 'Non collegato · Collega Google';
    case 'conflict': line = 'Conflitti da risolvere · ' + plural(info.conflicts, 'modifica', 'modifiche'); break;
    case 'error': line = 'Errore di sincronizzazione'; break;
    case 'offline': line = info.queued ? 'In attesa di rete · ' + plural(info.queued, 'modifica da inviare', 'modifiche da inviare') : 'In attesa di rete'; break;
    case 'queued': line = 'In attesa di sincronizzazione · ' + plural(info.queued, 'modifica da inviare', 'modifiche da inviare'); break;
    default: line = info.at ? 'Sincronizzato · ' + ago(info.at) : 'Sincronizzato nel tuo account Google';
  }
  if (info.rejected) line += ' · ' + plural(info.rejected, 'non salvata su Google', 'non salvate su Google');
  return line;
}

/* Riga discreta che si aggiorna da sola finché è nel documento (fmt: testo della riga, di default statusLine) */
export function liveStatus(el, fmt = statusLine) {
  const paint = () => {
    const info = sync.syncInfo();
    el.textContent = fmt(info);
    el.dataset.kind = info.kind;
  };
  /* gli aggiornamenti successivi solo finché la riga è nel documento */
  for (const evt of ['sync:state', 'sync:done', 'config:changed', 'data:changed']) on(evt, () => { if (el.isConnected) paint(); });
  /* «2 min fa» va avanti col tempo: si ridisegna ogni minuto, e il timer si ferma quando la riga esce dal documento */
  const tick = setInterval(() => { if (el.isConnected) paint(); else clearInterval(tick); }, 60000);
  paint();
  return el;
}

/* Foglio «Sincronizzazione» (stato «sincronizzato», «in attesa», «errore»): testo e «Sincronizza ora» */
export function openSyncStatus() {
  openSheet({title: 'Sincronizzazione', build: ({body}) => {
    const line = liveStatus(h('p', {class: 'hint', role: 'status'}), statusLine);
    const btn = h('button', {class: 'pill', type: 'button', text: 'Sincronizza ora', on: {click: () => sync.synchronize()}});
    body.append(line, btn);
  }});
}

/* Avvisi: conflitti (con «Confronta») e note rifiutate (con «Apri», se è dato un modo per aprirle) */
export function alerts(openNote) {
  const box = h('div', {class: 'sy-alerts'});
  const paint = () => {
    box.replaceChildren();
    const info = sync.syncInfo();
    if (info.conflicts) {
      box.append(h('div', {class: 'sy-alert', role: 'status'},
        h('span', {class: 'grow', text: 'Modifiche contemporanee · ' + plural(info.conflicts, 'da confrontare', 'da confrontare')}),
        h('button', {class: 'link', type: 'button', text: 'Confronta', on: {click: () => openConflicts()}})));
    }
    for (const r of sync.rejected()) {
      box.append(h('div', {class: 'sy-alert warn', role: 'status'},
        h('span', {class: 'grow', text: 'Questa meditazione non è stata salvata su Google: ' + r.why + '.'}),
        openNote ? h('button', {class: 'link', type: 'button', text: 'Apri', on: {click: () => openNote(r.id)}}) : null));
    }
    box.hidden = !box.children.length;
  };
  for (const evt of ['sync:state', 'sync:done', 'data:changed']) on(evt, () => { if (box.isConnected) paint(); });
  paint();
  return box;
}

/* Foglio «Due versioni diverse»: per ogni conflitto le due versioni, una sotto l'altra, con «Tieni …».
   Nessuna scelta automatica: finché non si sceglie il conflitto resta in coda. */
export function openConflicts() {
  openSheet({title: 'Due versioni diverse', build: ({body}) => {
    const card = c => h('div', {class: 'cf-card'},
      h('p', {class: 'cf-title', text: c.field}),
      version('Questa (sul dispositivo)', c.mine, 'Tieni questa', () => { sync.resolveConflict(c.id, true); draw(); }),
      version('L’altra (sincronizzata)', c.theirs, 'Tieni l’altra', () => { sync.resolveConflict(c.id, false); draw(); }));
    const version = (label, text, btn, pick) => h('div', {class: 'cf-ver'},
      h('p', {class: 'cf-lab', text: label}),
      h('p', {class: 'cf-text', text}),
      h('button', {class: 'pill', type: 'button', text: btn, on: {click: pick}}));
    const draw = () => {
      body.replaceChildren();
      const list = sync.conflicts();
      if (!list.length) { body.append(h('p', {class: 'hint', text: 'Nessuna modifica da confrontare: tutto è in ordine.'})); return; }
      body.append(h('p', {class: 'hint', text: 'La stessa meditazione o lo stesso segno è stato cambiato su due dispositivi. Scegli quale versione conservare.'}));
      for (const c of list) body.append(card(c));
    };
    draw();
  }});
}
