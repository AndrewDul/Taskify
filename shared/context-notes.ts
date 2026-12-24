import {adjustmentFor,type Adjustment} from './feedback.ts'
import {lifeContext} from './life.ts'
import {noise,offlineWord,sensitiveText} from './memory.ts'
import {dateKey,type Plan} from './planner.ts'
import {relationContext} from './relations.ts'
import {kin,maskCodes,wordsOf} from './words.ts'

type Row=[note:string,saved:string,state?:'past']
const tokens=(text:string)=>[...new Set(wordsOf(text).filter(w=>(w.length>=3||/\d/.test(w))&&!noise.has(w)).map(offlineWord))]
const share=(a:string[],b:string[])=>a.filter(w=>b.some(v=>w===v||kin(w,v)))

// An access code never leaves the device, even when the message asks for it.
const code=/\b(?:kod\w*|code|szyfr\w*|combination)\b/i
const sendable=(note:string)=>!sensitiveText(note)&&!adjustmentFor(note)&&!(code.test(note)&&/\d{3,}/.test(note))
// How to reply is a fixed list of choices, so the choice travels, not the note.
export const replyStyle=(p:Plan)=>[...new Set(p.memory.map(adjustmentFor).filter((a):a is Adjustment=>!!a))].slice(0,6)
const names=(note:string)=>new Set((note.match(/(?<=\S\s)\p{Lu}[\p{L}\d]{3,}/gu)||[]).flatMap(tokens))

// Choose a few approved notes for one request. By default a note must cover half of
// the words in the message or two of them, so "plan lunch" does not send every note
// about lunch. An explicit read by the model is wider. Rare shared words count more
// than common ones, known relations add their own evidence, and one further
// step follows a rare name. The provider never receives the whole memory.
export function contextNotes(p:Plan,query:string,followUp='',related:string[]=[],today=dateKey(),explicit=false,limit=6):Row[]{
 const saved=new Map(p.memory.map((note,i)=>[note,p.memoryDates?.[i]||'']))
 const rows=p.memory.filter(sendable).map((note,i)=>({note,i,words:tokens(note),score:0,shared:0}))
 const size=rows.length
 const ask=tokens(query),context=tokens(followUp).filter(w=>!ask.includes(w))
 for(const [words,weight] of [[ask,1],[context,.35]] as const)for(const word of words){
  const hits=rows.filter(r=>share([word],r.words).length)
  // A word found in most notes says nothing about this request.
  if(!explicit&&hits.length>Math.max(4,size*.2))continue
  const rarity=weight*Math.log(1+size/Math.max(1,hits.length))
  for(const hit of hits){hit.score+=rarity;if(weight===1)hit.shared++}
 }
 const proven=new Set([...relationContext(p,query),...lifeContext(p,query),...related])
 const best=Math.max(0,...rows.map(r=>r.score))
 for(const r of rows)if(proven.has(r.note))r.score+=best+1
 // Follow a rare proper name from the strongest matches to notes that share it.
 const leads=!explicit?[]:rows.filter(r=>r.score>0).sort((a,b)=>b.score-a.score).slice(0,3)
 for(const lead of leads)for(const word of [...names(lead.note)].filter(w=>!share([w],ask).length)){
  const hits=rows.filter(r=>r!==lead&&share([word],r.words).length)
  if(hits.length&&hits.length<=4)for(const hit of hits)hit.score+=lead.score*.3
 }
 const top=Math.max(0,...rows.map(r=>r.score))
 const close=(shared:number)=>explicit||shared>=2||shared>0&&shared*2>=ask.length
 const chosen=new Set<typeof rows[number]>()
 for(const r of rows.filter(r=>r.score>top*.35&&(proven.has(r.note)||close(r.shared))).sort((a,b)=>b.score-a.score||b.i-a.i))if(chosen.size<limit)chosen.add(r)
 const result:Row[]=[...chosen].sort((a,b)=>a.i-b.i).map(r=>[maskCodes(r.note),saved.get(r.note)||''])
 const past=(p.past||[]).filter(r=>sendable(r.note)&&close(share(ask,tokens(r.note)).length)&&share(ask,tokens(r.note)).length>0).slice(-2)
 for(const r of past)result.push([maskCodes(r.note),(r.from||'?')+' – '+r.until,'past'])
 return result
}
