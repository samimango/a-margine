/* Titolo grande iOS (34 / 700) per le schermate di primo livello. Il titolo scorre con la pagina;
   una barra fissa con il titolo compatto (17 / 600) compare quando si scorre. extra: nodi a destra del titolo. */
import {h} from '../core/dom.js';

export function largeTitle(title, {id} = {}, extra = []) {
  const big = h('h1', {class: 'big', id, text: title});
  const head = h('div', {class: 'big-head'}, big, ...extra);
  const bar = h('div', {class: 'navbar glass', 'aria-hidden': 'true'}, h('span', {class: 'navbar-t', text: title}));
  window.addEventListener('scroll', () => bar.classList.toggle('on', window.scrollY > 44), {passive: true});
  return {head, big, bar};
}
