/* Accento dell'app = colore del libro letto per ultimo: stessa tinta della copertina (covers.js), più viva.
   Luminosità regolata perché il testo d'accento abbia almeno 4,5:1 sui fondi del tema; i pulsanti hanno testo bianco o scuro (4,5:1).
   Il valore del libro è in localStorage (margine.accent) e lo script inline di index.html lo applica prima del primo disegno. */
import {tintOf} from './covers.js';
import * as notes from './notes.js';
import {on} from './bus.js';
import * as theme from './theme.js';

const KEY = 'margine.accent';
const LIGHT_BGS = ['#ffffff', '#f2f2f7'];
const DARK_BGS = ['#1c1c1e', '#000000'];
const INK_DARK = '#1a0f08', INK_WHITE = '#ffffff';

const hexToRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const rgbToHex = rgb => '#' + rgb.map(c => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')).join('');
function rgbToHsl([r, g, b]) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function hslToRgb([h, s, l]) {
  if (s === 0) return [l, l, l];
  const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
}
const lum = hex => { const c = hexToRgb(hex).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

/* accentFor(libro) → {light:{fill,text,ink}, dark:{fill,text,ink}}; fill = testo d'accento = colore dei pulsanti */
export function accentFor(book) {
  const [h, s0, l0] = rgbToHsl(hexToRgb(tintOf(book)));
  const s = s0 < .08 ? s0 : Math.min(1, s0 * 1.5 + .1);          // più viva, stessa tinta
  const at = l => rgbToHex(hslToRgb([h, s, l]));
  const minC = (c, bgs) => Math.min(...bgs.map(b => contrast(c, b)));
  let l = l0; while (minC(at(l), LIGHT_BGS) < 4.5 && l > 0) l -= .005;   // chiaro: più scuro finché regge
  const lightFill = at(l);
  let d = l0; while (minC(at(d), DARK_BGS) < 4.5 && d < 1) d += .005;     // scuro: più chiaro finché regge
  const darkFill = at(d);
  const ink = fill => contrast(INK_WHITE, fill) >= contrast(INK_DARK, fill) ? INK_WHITE : INK_DARK;
  return {
    light: {fill: lightFill, text: lightFill, ink: ink(lightFill)},
    dark: {fill: darkFill, text: darkFill, ink: ink(darkFill)},
  };
}

function setVars(pal) {
  const v = theme.currentTheme() === 'dark' ? pal.dark : pal.light;
  const st = document.documentElement.style;
  st.setProperty('--accent', v.fill); st.setProperty('--accent-text', v.text); st.setProperty('--accent-ink', v.ink);
}
let lastBook = null;
/* applica l'accento del libro letto per ultimo (o di quello dato); senza libri letti: Genesi */
export function applyAccent(book) {
  /* senza posizione salvata (nessun libro letto) vale la Genesi; notes.pos() darebbe Giovanni di default */
  const raw = (() => { try { return localStorage.getItem('margine.pos'); } catch { return null; } })();
  const p = raw ? notes.pos() : null;
  const b = Number.isInteger(book) ? book : (p ? p[0] : 0);
  if (b === lastBook && book === undefined) return;
  lastBook = b;
  const pal = accentFor(b);
  setVars(pal);
  try { localStorage.setItem(KEY, JSON.stringify(pal)); } catch { /* memoria piena: resta l'ultimo valore */ }
}
export function initAccent() {
  applyAccent();
  on('screen:show', ({id}) => { if (id === 'leggi') applyAccent(); });
  on('chapter:loaded', () => applyAccent());
  on('theme:changed', () => { if (lastBook !== null) setVars(accentFor(lastBook)); });
}
