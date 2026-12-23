import {lexical,combineRanks} from './recall-index.ts'
import {timeline} from './timeline.ts'
import {withoutMemory,isEpisode,activeMemory,briefKey,clean,namedTopics,profileName,remember,searchMemory,sensitiveText} from './memory.ts'
import type {Reply} from './tasky.ts'
import type {Plan} from './planner.ts'

// Semantic recall is advisory. Never complete a named decision with a similar project's data.
export function memoryEntries(p:Plan){
 return [...new Set([...activeMemory(p),...p.openTopics||[],...(p.projects||[]).map(x=>x.title)])]
  .filter(x=>!sensitiveText(x)&&!briefKey(x)&&!/^(Sessions|Sesje) · /.test(x))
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
 if(withoutMemory(raw)||sensitiveText(raw))return
 const s=clean(raw.trim()).replace(/^(?:hej|sluchaj|tasky|hey)[, !]+/,'').replace(/[?.!]+$/,'')
 const match=s.match(/^(?:znajdz w pamieci|szukaj w pamieci|przeszukaj pamiec|search (?:my |your )?memory(?: for)?|find in memory|co (?:o mnie )?pamietasz (?:o|na temat)|(?:czy )?pamietasz(?: moze)?|przypomnij mi co|what do you remember about|do you remember|remind me what)[, :]+(.+)$/)
 const natural=/^(?:co (?:lubie|robie|zwykle|najchetniej)|kiedy (?:lubie|najlepiej mi|zwykle)|jaki jest moj ulubiony|jak spedza[m]|gdzie (?:jade|zwykle|lubie)|what (?:do i (?:like|usually|prefer)|is my favou?rite)|when do i (?:usually|prefer|like)|where do i usually)\b/.test(s)
 const query=match?.[1]||(natural?s:'')
 if(/^(?:zeby |aby |by |to |ustaw|dodaj|zaplan|jutro\b|pojutrze\b|tomorrow\b)/.test(query))return
 if(!query||/^(?:mnie|me|o mnie|about me)$/.test(query)||/^(?:projekcie|project|ustalenia|decyzje)\b/.test(query))return
 const pl=!/^(search|find|what|where|when|do you|remind)/.test(s)
 return {query,pl}
}
export function matches(p:Plan,query:string,neural:string[]=[]){
 if(sensitiveText(query)||withoutMemory(query))return {exact:[],more:[]}
 const active=new Set(activeMemory(p))
 const exact=searchMemory(p,query).filter(n=>!sensitiveText(n)&&(!p.memory.includes(n)||active.has(n)))
 if(exact.length)return {exact,more:[]}
 const entries=memoryEntries(p)
 const valid=new Set(entries)
 const more=combineRanks(lexical(p,entries,query),neural.filter(x=>valid.has(x)))
 return {exact,more}
}
export function recalledNote(p:Plan,query:string,hits:string[]){
 const {exact,more}=matches(p,query,hits)
 const rows=exact.length?exact:more.filter(x=>hits.includes(x))
 const single=rows.length===1&&(!more.length||more.length===1)?rows[0]:undefined
 return single&&p.memory.includes(single)&&!briefKey(single)&&!sensitiveText(single)?single:undefined
}
// Only one preceding answer may resolve a pronoun. Never edit an approximate match silently.
export function followMemory(raw:string,p:Plan,old?:string):(Reply&{pl:boolean})|undefined{
 const s=clean(raw.trim()).replace(/[.!?]+$/,'')
 const drop=/^(?:zapomnij (?:to|o tym|te notatke)|usun te notatke|forget (?:it|that|that note))$/.test(s)
 const prefix=s.match(/^(?:juz nie[, ]+|nie[, ]+teraz |wlasciwie |zmien (?:to|te notatke) na |popraw (?:to|te notatke) na |actually[, ]+|replace (?:it|that) with |not anymore[, ]+)/)?.[0]
 if(prefix&&/^(?:wlasciwie|actually)/.test(s)&&!/^(?:teraz |wole |lubie |i prefer |now |it.s |moj|my )/.test(s.slice(prefix.length)))return
 const fact=/^(?:moj[ae]? ulubion\w+ .+ (?:to|jest) |my favou?rite .+ is |uwielbiam |najbardziej lubie |i love |i enjoy )/.test(s)
 if(!drop&&!fact&&(!prefix||!old))return
 const pl=!/^(?:forget|actually|not anymore|replace|my |i )/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const refuse={pl,text:t('Podaj jedną konkretną notatkę do zmiany.','Please identify one note to change.')}
 if(drop||prefix){
  if(!old||!p.memory.includes(old)||briefKey(old)||sensitiveText(old))return refuse
  if(drop)return {pl,text:t('Usunąć tę notatkę z pamięci?','Forget this note?'),change:{forget:old}}
 }
 if(/\b(?:nie zapisuj|nie zapamietuj|do not remember|don.t remember|do not save)\b/.test(s))return {pl,text:t('Zostawiam to w rozmowie.','I’ll keep this in the chat.')}
 let memory=raw.slice(prefix?.length||0).trim()
 if(prefix&&old){
  const head=old.match(/^((?:M[oó]j|Moja|Moje) ulubion\S+ .+? (?:to|jest) |My favou?rite .+? is )/i)?.[1]
  if(head&&!fact&&!/^(moj|my )/.test(clean(memory))){
   const preference=/^(?:teraz )?(?:wole |lubie )/.test(clean(memory))
   const category=head.match(/ulubion\S+ (.+?) (?:to|jest) /i)?.[1]
   memory=preference&&category?category+' · '+memory:head+memory.replace(/^(?:teraz |now )?(?:i prefer |it.s )?/iu,'')
  }
 }
 if(!memory||memory.length>300||sensitiveText(memory)||briefKey(memory)||/[\n\r]/.test(memory))
  return {pl,text:t('Zostawię to poza pamięcią. Możesz podać krótszą, niepoufną wersję.','I’ll keep that out of memory. Try a short, non-sensitive version.')}
 const rest=prefix?p.memory.filter(n=>n!==old):p.memory
 if(remember(rest,memory).length!==rest.length+1)return refuse
 return {pl,text:prefix?t('Tak mam poprawić zapisaną informację?','Replace the saved note like this?'):t('Czy chcesz, żebym to zapamiętał?','Would you like me to remember that?'),
  change:{memory,...prefix?{forget:old}:{}}}
}
// Supplement only the local model, with approved notes from the current plan.
export function localNotes(p:Plan,hits:string[]){
 const safe=new Set(memoryEntries(p))
 return hits.filter(x=>safe.has(x)&&p.memory.includes(x)&&!isEpisode(x)&&!profileName([x])).slice(0,2)
}
export function recallAnswer(p:Plan,request:NonNullable<ReturnType<typeof lookup>>,neural:string[]=[]){
 const {pl,query}=request
 const {exact,more}=matches(p,query,neural)
 if(exact.length)return exact.slice(0,8).join('\n')
 if(!withoutMemory(query)&&!sensitiveText(query)&&query.length>=3){
  const exactNames=new Set(searchMemory(p,query))
  const events=timeline(p).filter(row=>!row.until&&isEpisode(row.note)&&exactNames.has(row.note)).reverse().slice(0,5)
  if(events.length)return (pl?'Z zapisanej historii:':'From your history:')+'\n'+events.map(r=>r.note).join('\n')
 }
 if(more.length)return (pl?'To może pasować do Twojego pytania.':'This might be what you meant.')+'\n'+more.join('\n')
 return pl?'Nie widzę takiego wpisu w zapisanej pamięci.':'No matches in saved memory.'
}
