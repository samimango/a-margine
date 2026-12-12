import assert from 'node:assert/strict';
import {parseLine,codes,groups,sourceURL} from '../v3/languages.js';
import {names,counts,parseRef} from '../v2/core/bible.js';
assert.equal(codes.length,names.length);
assert.equal(groups.reduce((n,[,a,z])=>n+z-a+1,0),66);
const h=parseLine("Gen.1.1#01=L\tבְּ/רֵאשִׁ֖ית\tbe./re.Shit\tin/ beginning\tH9003/{H7225G}\tHR/Ncfsa\t\t\tH7225G\t\t\tH9003=ב=in");
assert.equal(h.code,'H7225G');assert.equal(h.b,0);assert.equal(h.morph,'HR/Ncfsa');assert.equal(h.primary,true);
const g=parseLine("Mat.1.3#03=NKO\tἐγέννησεν (egennēsen)\tbegat\tG1080=V-AAI-3S\tγεννάω=to beget\tNA28+NA27");
assert.equal(g.b,39);assert.equal(g.tr,'egennēsen');assert.equal(g.lemma,'γεννάω');assert.equal(g.primary,true);
assert.equal(parseLine("Mat.1.3#03=K\tἐγέννησεν (egennēsen)\tbegat\tG1080=V-AAI-3S\tγεννάω=to beget\tTR").primary,false);
assert.equal(parseLine('# Mat.1.1\tfoo'),null);
for(let b=0;b<66;b++)assert.ok(sourceURL(b).includes('5de0a47'));
console.log('Source row and canonical book mapping tests passed');
if(process.env.VERIFY_CORPUS==='1'){
 const found=Array.from({length:66},()=>new Set());
 for(const [label,b] of groups){
  const res=await fetch(sourceURL(b));assert.ok(res.ok,label+' upstream response');
  const content=await res.text();
  for(const line of content.split(/\r?\n/)){const x=parseLine(line);if(x&&x.primary)found[x.b].add(x.c)}
  console.log(label+' parsed');
 }
 const gaps=[];
 for(let b=0;b<66;b++)for(let c=1;c<=counts[b];c++)if(!found[b].has(c))gaps.push(names[b]+' '+c);
 assert.deepEqual(gaps,[],'Unrecognized chapters (source mapping/versification)');
 console.log('All canonical chapter numbers recognized');
}
