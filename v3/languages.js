/* Source: STEPBible.org / Tyndale House Cambridge, CC BY 4.0.
   Source rows are preserved with their textual variant markers. */
export const SOURCE='https://stepbible.github.io/STEPBible-Data/';
const ROOT='https://raw.githubusercontent.com/STEPBible/STEPBible-Data/5de0a47f35f0fc13dfe1430d104e5db8a4285f9c/Translators%20Amalgamated%20OT%2BNT/';
export const codes='Gen Exo Lev Num Deu Jos Jdg Rut 1Sa 2Sa 1Ki 2Ki 1Ch 2Ch Ezr Neh Est Job Psa Pro Ecc Sng Isa Jer Lam Ezk Dan Hos Jol Amo Oba Jon Mic Nam Hab Zep Hag Zec Mal Mat Mrk Luk Jhn Act Rom 1Co 2Co Gal Eph Php Col 1Th 2Th 1Ti 2Ti Tit Phm Heb Jas 1Pe 2Pe 1Jn 2Jn 3Jn Jud Rev'.split(' ');
export const groups=[['Gen-Deu',0,4],['Jos-Est',5,16],['Job-Sng',17,21],['Isa-Mal',22,38],['Mat-Jhn',39,42],['Act-Rev',43,65]];
const urls=groups.map(([range,b])=>ROOT+encodeURIComponent((b<39?'TAHOT ':'TAGNT ')+range+(b<39?' - Translators Amalgamated Hebrew OT - STEPBible.org CC BY.txt':' - Translators Amalgamated Greek NT - STEPBible.org CC-BY.txt')));
export const sourceURL=b=>urls[groups.findIndex(([,a,z])=>b>=a&&b<=z)];
const CACHE='amargine-v3-languages-v1',aliases={Joe:'Jol',Nah:'Nam',Song:'Sng',Jam:'Jas',Phil:'Php'};
export function parseLine(line){
 const a=line.split('\t'),m=a[0]?.match(/^([1-3]?[A-Za-z]{2,4})\.(\d+)\.(\d+)[^#\t]*#([^=\t]+)=([^\t]+)$/);
 if(!m||!a[1])return null;
 const [,raw,c,v,word,type]=m,b=codes.indexOf(aliases[raw]||raw);
 if(b<0)return null;
 if(b<39){if(!a[4]&&!a[5])return null;return {b,c:+c,v:+v,word,type,form:a[1],tr:a[2]||'',gloss:a[3]||'',code:(a[8]||a[4]||'').replace(/_[A-Za-z]+$/,''),morph:a[5]||'',lemma:a[11]||'',variant:a[6]||'',spelling:a[7]||'',primary:/^[LQR]/i.test(type)}}
 const match=a[1].match(/^(.*?)\s*\(([^()]*)\)\s*$/),tag=(a[3]||'').split('='),dict=(a[4]||'').split('=');
 if(!tag[0])return null;return {b,c:+c,v:+v,word,type,form:match?match[1]:a[1],tr:match?match[2]:'',gloss:a[2]||'',code:tag[0],morph:tag.slice(1).join('='),lemma:dict[0]||'',definition:dict.slice(1).join('='),editions:a[5]||'',variant:a[6]||'',spelling:a[7]||'',primary:/^n/i.test(type)};
}
async function response(b,save=false){
 const url=sourceURL(b);if(!url)throw Error('Libro non valido');
 const cache=await caches.open(CACHE);let r=await cache.match(url);if(r)return r;
 r=await fetch(url,{mode:'cors',credentials:'omit'});if(!r.ok)throw Error('Fonte STEPBible non disponibile: '+r.status);
 if(save){await cache.put(url,r);return cache.match(url)}return r
}
async function scan(r,visit){
 if(!r.body?.getReader){for(const line of (await r.text()).split(/\r?\n/)){if(visit(line)===false)break}return}
 const reader=r.body.getReader(),decoder=new TextDecoder();let tail='';
 try{while(true){const {done,value}=await reader.read();if(done){tail+=decoder.decode();if(tail)visit(tail);break}const lines=(tail+decoder.decode(value,{stream:true})).split('\n');tail=lines.pop();for(const line of lines){if(visit(line.replace(/\r$/,''))===false){await reader.cancel();return}}}}finally{reader.releaseLock()}
}
const mem=new Map();
export async function originalChapter(b,c){
 const key=b+'.'+c;if(mem.has(key))return mem.get(key);
 const cache=await caches.open(CACHE),chapterURL=new URL('original-cache/'+key+'.json',import.meta.url).href;
 const cached=await cache.match(chapterURL);if(cached){const out=await cached.json();if(mem.size>=4)mem.delete(mem.keys().next().value);mem.set(key,out);return out}
 const out={};await scan(await response(b,true),line=>{const x=parseLine(line);if(x&&x.b===b&&x.c===c)(out[x.v]??=[]).push(x)});
 if(!Object.keys(out).length)throw Error('Nessun dato riconosciuto per questo capitolo: verifica la fonte e la numerazione.');
 try{await cache.put(chapterURL,new Response(JSON.stringify(out),{headers:{'Content-Type':'application/json'}}))}catch{}
 if(mem.size>=4)mem.delete(mem.keys().next().value);mem.set(key,out);return out
}
export async function occurrences(code,b,onProgress=()=>{},cancel=()=>false){
 const simple=s=>(String(s).match(/[HG]\d{1,5}/)||[])[0]?.replace(/^([HG])0+/,'$1'),wanted=simple(code);if(!wanted)return [];
 const out=[],seen=new Set();
 for(const [label,first] of groups.filter(x=>(x[1]<39)===(b<39))){if(cancel())break;onProgress(label);await scan(await response(first,true),line=>{if(cancel())return false;const x=parseLine(line);if(x&&x.primary&&simple(x.code)===wanted){const k=x.b+'.'+x.c+'.'+x.v;if(!seen.has(k)){seen.add(k);out.push(x)}}})}return out
}
export async function downloadAll(onProgress=()=>{},cancel=()=>false){const cache=await caches.open(CACHE);let done=0,failed=0;for(const [label,b] of groups){if(cancel())break;try{const r=await response(b,true);if(!r||!await cache.match(sourceURL(b)))throw Error();await r.body?.cancel();done++}catch{failed++}onProgress({done,failed,label,total:groups.length})}return{done,failed,total:groups.length}}
export async function status(){const c=await caches.open(CACHE);return (await Promise.all(urls.map(u=>c.match(u)))).filter(Boolean).length}
