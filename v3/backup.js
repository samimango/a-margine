import * as M from './model.js';
const DB='amargine-v3-backups';let connection;
function open(){return connection??=new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore('snapshots',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Backup bloccato'))})}
function tx(mode,fn){return open().then(db=>new Promise((resolve,reject)=>{const t=db.transaction('snapshots',mode),s=t.objectStore('snapshots');let result;try{const r=fn(s);if(r)r.onsuccess=()=>result=r.result}catch(e){t.abort();reject(e)}t.oncomplete=()=>resolve(result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error('Backup annullato'))}))}
export async function list(){return (await tx('readonly',s=>s.getAll())||[]).sort((a,b)=>b.time-a.time)}
export async function snapshot(force=false){const existing=await list(),now=new Date(),id=now.toISOString().slice(0,10);if(!force&&existing.some(x=>x.id===id))return false;
 const data=M.backup();if(!data.notes.length&&!data.bookmarks.length)return false;
 await tx('readwrite',s=>s.put({id:force?now.toISOString():id,time:now.getTime(),data}));
 const after=await list();for(const x of after.slice(14))await tx('readwrite',s=>s.delete(x.id));return true}
export function auto(){snapshot().catch(console.warn);document.addEventListener('visibilitychange',()=>{if(!document.hidden)snapshot().catch(console.warn)})}
