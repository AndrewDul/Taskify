import MiniSearch from 'minisearch'
import {clean,terms} from './memory.ts'
import {near} from './repair.ts'
import type {Plan} from './planner.ts'

// The key is an immutable plan snapshot. Also compare rows for in-place imports.
// Nothing from the index is written to local storage, SQLite or the cloud.
const cache=new WeakMap<Plan,{texts:string[],index:MiniSearch}>()
export function lexical(p:Plan,texts:string[],query:string){
 const words=[...terms(query)]
 if(!texts.length||!words.length||words.length>10||query.length>450)return []
 let entry=cache.get(p)
 if(!entry||texts.length!==entry.texts.length||texts.some((s,i)=>s!==entry!.texts[i])){
  const index=new MiniSearch({fields:['text'],tokenize:s=>[...terms(s)]})
  index.addAll(texts.map((text,id)=>({id,text})))
  entry={texts:texts.slice(),index}
  cache.set(p,entry)
 }
 const numbers=query.match(/\d+/g)||[]
 // A transposition costs two Levenshtein edits. Verify the actual edit afterwards.
 return entry.index.search(query,{combineWith:'AND',fuzzy:s=>s.length>=4?2:0})
  .map(hit=>texts[hit.id])
  .filter(text=>{
   const tokens=[...terms(text)]
   return words.every(w=>tokens.some(v=>w===v||near(w,v)))&&numbers.every(n=>text.match(/\d+/g)?.includes(n))
  }).slice(0,8)
}

// Combine ranks, not incomparable cosine and term scores. Agreeing sources rise first.
export function combineRanks(...sources:string[][]){
 const scores=new Map<string,number>()
 for(const source of sources)for(const [i,text] of [...new Set(source)].entries())
  scores.set(text,(scores.get(text)||0)+1/(12+i))
 return [...scores.keys()].sort((a,b)=>scores.get(b)!-scores.get(a)!).slice(0,4)
}
