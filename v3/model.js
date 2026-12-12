import * as notes from '../v2/core/notes.js';
import * as chapters from '../v2/core/chapters.js';
import * as api from '../v2/core/api.js';
import * as store from '../v2/core/store.js';
import {names, counts, isBook} from '../v2/core/bible.js';
export const versions=[['riv27','Riveduta 1927'],['dio','Diodati 1885'],['rv2020','Riveduta 2020']];
const base=new URL('../v2/data/',import.meta.url);
const cache=new Map();
export function data(path){if(!cache.has(path))cache.set(path,fetch(new URL(path,base)).then(r=>{if(!r.ok)throw Error('Risorsa non disponibile');return r.json()}).catch(e=>{cache.delete(path);throw e}));return cache.get(path)}
export async function chapter(id,b,c){if(id!=='rv2020'){const a=await data('bibbie/'+id+'/'+b+'.json');return (a[c-1]||[]).map((t,i)=>[i+1,t]).filter(x=>typeof x[1]==='string'&&x[1])}
let m=await chapters.cached(b,c);if(!m&&api.isConfigured()&&navigator.onLine){try{m=await chapters.fetchChapter(b,c)}catch{}}
if(!m){m={};for(const [k,v] of Object.entries(chapters.passages))if(k.startsWith(b+'.'+c+'.'))m[k]=v}return Object.entries(m||{}).map(([k,t])=>[Number(k.split('.')[2]),t]).sort((a,b)=>a[0]-b[0])}
export const normalize=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('it').trim();
export function validId(id){if(typeof id!=='string')return false;if(/^free\.[\w-]{1,100}$/.test(id))return true;const m=id.match(/^(\d+)\.(\d+)\.(\d+)(?:\.(\d+)(?:\.[\w-]{1,100})?)?$/);if(!m)return false;const [b,c,f]=m.slice(1,4).map(Number),t=m[4]===undefined?f:Number(m[4]);return isBook(b)&&c>=1&&c<=counts[b]&&f>=1&&t>=f&&t<=176}
export function noteRef(id){if(id.startsWith('free.'))return 'Meditazione libera';return notes.ref(id)}
const hist='margine.v3.history.';
export const history=id=>store.getJson(hist+id,[],'array');
export function checkpoint(id,text){if(!id||!text)return true;const h=history(id);if(h[0]?.text===text)return true;return store.setJson(hist+id,[{time:Date.now(),text},...h].slice(0,25))}
export function backup(){return {format:'a-margine-notes-v3',created:new Date().toISOString(),notes:notes.annotated().filter(validId).map(id=>({id,...notes.record(id)})),bookmarks:notes.bookmarks(),history:Object.fromEntries(notes.noteIds().filter(validId).map(id=>[id,history(id)])),tags:Object.fromEntries(notes.noteIds().filter(validId).map(id=>[id,tags(id)])),reading:{position:notes.pos(),recent:notes.recents(),read:notes.readMap(),labels:notes.labels(),translation:store.get('margine.v3.translation','riv27'),font:store.get('margine.v3.font','21'),leading:store.get('margine.v3.leading','1.8'),face:store.get('margine.v3.face','serif')}}}
export function importBackup(obj){if(obj?.format!=='a-margine-notes-v3'||!Array.isArray(obj.notes)||obj.notes.length>100000)throw Error('Formato non valido');let added=0,skipped=0;for(const r of obj.notes){if(!validId(r?.id)||notes.annotated().includes(r.id)||typeof r.note!=='string'&&r.color==null){skipped++;continue}const fields={};if(typeof r.note==='string'&&r.note.length<=100000)fields.note=r.note;if(Number.isInteger(r.color)&&r.color>=0&&r.color<=4)fields.color=r.color;if(!Object.keys(fields).length||notes.saveNote(r.id,fields)!=='ok'){skipped++;continue}const versions=obj.history?.[r.id];if(Array.isArray(versions))store.setJson(hist+r.id,versions.filter(v=>Number.isFinite(v?.time)&&typeof v.text==='string'&&v.text.length<=100000).slice(0,25));if(Array.isArray(obj.tags?.[r.id]))setTags(r.id,obj.tags[r.id]);added++}
for(const m of Array.isArray(obj.bookmarks)?obj.bookmarks:[]){if(Array.isArray(m)&&isBook(m[0])&&Number.isInteger(m[1])&&m[1]>=1&&m[1]<=counts[m[0]]&&Number.isInteger(m[2])&&m[2]>=1&&m[2]<=176&&!notes.isBm(...m.slice(0,3)))notes.toggleBm(...m.slice(0,3))}return {added,skipped}}
export const eras=[
['Origini',[['La creazione','Genesi 1,1','Genesi 2,1-3'],['La caduta','Genesi 3,1','Genesi 3,23-24'],['Il diluvio','Genesi 6,5-8','Genesi 9,8-17'],['Babele','Genesi 11,1-9']]],
['Patriarchi',[['La chiamata di Abramo','Genesi 12,1-3'],['Isacco','Genesi 21,1-7'],['Giacobbe','Genesi 28,10-22'],['Giuseppe in Egitto','Genesi 37,28','Genesi 46,1-7']]],
['Esodo e terra promessa',[['La chiamata di Mosè','Esodo 3,1-10'],['Uscita dall’Egitto','Esodo 12,31-42'],['Il Sinai','Esodo 19,1-6'],['Passaggio del Giordano','Giosuè 3,14-17'],['I giudici','Giudici 2,16-19']]],
['Regno e esilio',[['Saul re','1 Samuele 10,17-24'],['Davide re','2 Samuele 5,1-5'],['Il tempio di Salomone','1 Re 8,1-11'],['Divisione del regno','1 Re 12,16-20'],['Caduta di Samaria','2 Re 17,5-6'],['Caduta di Gerusalemme','2 Re 25,8-12'],['Ritorno dall’esilio','Esdra 1,1-4']]],
['Gesù Cristo',[['Nascita di Gesù','Luca 2,1-7'],['Battesimo','Matteo 3,13-17'],['Crocifissione','Giovanni 19,16-30'],['Risurrezione','Giovanni 20,1-18'],['Ascensione','Atti 1,6-11']]],
['La Chiesa negli Atti',[['Pentecoste','Atti 2,1-4'],['Conversione di Saulo','Atti 9,1-19'],['Cornelio','Atti 10,34-48'],['Paolo a Roma','Atti 28,16-31']]]];

const TAGS='margine.v3.tags.';
export const tags=id=>store.getJson(TAGS+id,[],'array').filter(x=>typeof x==='string');
export function setTags(id,list){return validId(id)&&store.setJson(TAGS+id,[...new Set(list.map(x=>String(x).trim()).filter(Boolean))].slice(0,20).map(x=>x.slice(0,60)))}

export function restoreReading(data){const r=data?.reading;if(!r)return false;const p=r.position;if(Array.isArray(p)&&p.length===3&&isBook(p[0])&&Number.isInteger(p[1])&&p[1]>=1&&p[1]<=counts[p[0]]&&Number.isInteger(p[2])&&p[2]>=1&&p[2]<=176)notes.setPos(...p);if(versions.some(x=>x[0]===r.translation))store.set('margine.v3.translation',r.translation);if(Number.isFinite(+r.font)&&+r.font>=16&&+r.font<=30)store.set('margine.v3.font',r.font);if(Number.isFinite(+r.leading)&&+r.leading>=1.4&&+r.leading<=2.1)store.set('margine.v3.leading',r.leading);if(['serif','system'].includes(r.face))store.set('margine.v3.face',r.face);if(Array.isArray(r.labels)&&r.labels.length===5&&r.labels.every(x=>typeof x==='string'&&x.length<=80))notes.setLabels(r.labels);return true}
