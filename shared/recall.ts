import {briefKey,clean,namedTopics,searchMemory,sensitiveText} from './memory.ts'
import type {Plan} from './planner.ts'

// Semantic recall is advisory. Never complete a named decision with a similar project's data.
export function memoryEntries(p:Plan){
 return [...new Set([...p.memory,...p.openTopics||[],...(p.projects||[]).map(x=>x.title)])]
  .filter(x=>!sensitiveText(x)&&!briefKey(x)&&!/^(Sessions|Sesje) · /.test(x)).slice(-512)
}
export function semanticMatches(query:string,texts:string[],scores?:number[]|null){
 if(!scores||scores.length!==texts.length||sensitiveText(query))return []
 const numbers=query.match(/\d+/g)||[]
 const ranked=texts.map((text,i)=>({text,score:scores[i]}))
  .filter(x=>Number.isFinite(x.score)&&x.score>=.48&&numbers.every(n=>namedTopics(x.text,[n]).has(n)))
  .sort((a,b)=>b.score-a.score)
 return ranked.filter(x=>x.score>=ranked[0].score-.09).slice(0,4).map(x=>x.text)
}
export function lookup(raw:string){
 const s=clean(raw.trim()).replace(/^(?:hej|sluchaj|tasky|hey)[, !]+/,'').replace(/[?.!]+$/,'')
 const match=s.match(/^(?:znajdz w pamieci|szukaj w pamieci|przeszukaj pamiec|search (?:my |your )?memory(?: for)?|find in memory|co (?:o mnie )?pamietasz (?:o|na temat)|(?:czy )?pamietasz(?: moze)?|przypomnij mi prosze|what do you remember about|do you remember|remind me what)[, :]+(.+)$/)
 const natural=/^(?:co (?:lubie|robie|zwykle|najchetniej)|kiedy (?:lubie|najlepiej mi|zwykle)|jaki jest moj ulubiony|jak spedza[m]|gdzie (?:jade|zwykle|lubie)|what (?:do i (?:like|usually|prefer)|is my favou?rite)|when do i (?:usually|prefer|like)|where do i usually)\b/.test(s)
 const query=match?.[1]||(natural?s:'')
 if(!query||/^(?:mnie|me|o mnie|about me)$/.test(query)||/^(?:projekcie|project|ustalenia|decyzje)\b/.test(query))return
 const pl=!/^(search|find|what|where|when|do you|remind)/.test(s)
 return {query,pl}
}
export function matches(p:Plan,query:string,neural:string[]=[]){
 const exact=searchMemory(p,query)
 const valid=new Set(memoryEntries(p))
 const more=neural.filter(x=>valid.has(x)&&!exact.includes(x))
 return {exact,more}
}
export function recallAnswer(p:Plan,request:NonNullable<ReturnType<typeof lookup>>,neural:string[]=[]){
 const {pl,query}=request
 const {exact,more}=matches(p,query,neural)
 if(exact.length)return exact.slice(0,8).join('\n')
 if(more.length)return (pl?'To może pasować do Twojego pytania.':'This might be what you meant.')+'\n'+more.join('\n')
 return pl?'Nie widzę takiego wpisu w zapisanej pamięci.':'No matches in saved memory.'
}
