import {activeMemory,clean,readLink,sensitiveText} from './memory.ts'
import type {Plan} from './planner.ts'

type Kind='person'|'project'|'interest'
export type Reference={kind:Kind,name:string,question?:string}
type Edge={to:string,note:string}
type Row=NonNullable<ReturnType<typeof readLink>>

// Only known inflections share a topic. Arbitrary substrings can join unrelated people.
const vocabulary=['robotyka','matematyka','automatyka','informatyka','muzyka','fizyka','elektronika','logika','grafika','astronomia','biologia','chemia','fotografia','historia','geografia','ekonomia','programowanie','projektowanie','rysowanie','bieganie','gotowanie','wspinaczka','nauka']
const forms=new Map<string,string>()
for(const word of vocabulary){
 const endings=word.endsWith('nie')?['e','a','em','u']:word.endsWith('ia')?['a','i','e']:['a','i','e']
 for(const end of endings)forms.set(word.slice(0,-1)+end,word)
}
export const topicName=(name:string)=>forms.get(clean(name))||clean(name)
// Add only attested forms. Guessing a stem can conflate separate interests.
for(const group of [
 'teatr teatru teatrem teatrze','film filmu filmem filmy filmow filmami','sport sportu sportem',
 'kino kina kinem kinie','szachy szachow szachami','taniec tanca tancem','rower roweru rowerem',
 'ksiazki ksiazek ksiazkami','podroze podrozy podrozami','gry gier grami','gory gor gorami',
 'pilka nozna|pilki noznej|pilke nozna','gry planszowe|gier planszowych|grami planszowymi'
]){
 const words=group.split(group.includes('|')?'|':' ')
 for(const form of words)forms.set(form,words[0])
}
export function personNames(name:string){
 const full=clean(name),first=full.split(' ')[0]
 const stem=first.endsWith('a')?first.slice(0,-1):first.replace(/ek$/,'k')
 const forms=first.endsWith('a')?[stem+'i',stem+'y',stem+'e',stem+'ie']:
  [stem+'a',stem+'u',stem+'ie',stem+'em',stem+'iem',stem+'owi']
 return new Set([full,first,...first.length>=3?forms:[]])
}

export function graph(rows:Row[]){
 const nodes=new Map<string,Reference>(),arcs=new Map<string,Edge[]>(),aliases=new Map<string,Set<string>>()
 function node(kind:Kind,name:string){
  const key=kind+'/'+(kind==='interest'?topicName(name):clean(name))
  if(!nodes.has(key)){
   nodes.set(key,{kind,name})
   arcs.set(key,[])
  }
  const names=kind==='person'?personNames(name):new Set([clean(name)])
  if(kind==='interest')for(const [form,base] of forms)if(base===topicName(name))names.add(form)
  for(const alias of names){
   if(!aliases.has(alias))aliases.set(alias,new Set())
   aliases.get(alias)!.add(key)
  }
  return key
 }
 for(const r of rows){
  const a=node(r.kind==='subject'?'project':'person',r.from)
  const b=node(r.kind==='member'?'project':'interest',r.to)
  arcs.get(a)!.push({to:b,note:r.note})
  arcs.get(b)!.push({to:a,note:r.note})
 }
 function resolve(name:string,kind?:Kind){
  const key=clean(name).replace(/^(?:projektem|projekt|projektu|project) /,'')
  return [...aliases.get(key)||[]].filter(id=>!kind||nodes.get(id)?.kind===kind)
 }
 function path(start:string,end:string){
  if(start===end)return []
  const queue=[{id:start,notes:[] as string[]}],seen=new Set([start])
  for(const step of queue){
   if(step.notes.length>=4)continue
   for(const edge of arcs.get(step.id)||[]){
    if(seen.has(edge.to))continue
    const notes=[...step.notes,edge.note]
    if(edge.to===end)return notes
    seen.add(edge.to)
    queue.push({id:edge.to,notes})
   }
  }
  return []
 }
 return {nodes,arcs,aliases,resolve,path}
}

// Only the question survives a follow-up. Resolve it again after edits or forgetting.
export function connectionTurn(s:string,p:Plan,last:Reference|undefined,today:string,pl:boolean){
 const source=last?.question&&/^(?:skad (?:to )?wiesz|dlaczego|pokaz zrodla|why|how do you know)$/.test(s)
 if(source)s=last!.question!
 const pair=s.match(/^(?:co laczy|jakie (?:jest )?powiazanie (?:jest )?miedzy|czy jest (?:jakis )?zwiazek miedzy|what connects|what links) (.+?) (?:z|ze|i|a|and|to) (.+)$/)||
  s.match(/^co (.+?) i (.+?) maja wspolnego$/)||s.match(/^co maja wspolnego (.+?) i (.+?)$/)
 const suggest=s.match(/^(?:kogo (?:moze zainteresowac|zainteresuje) projekt|komu moze sie spodobac projekt|who might like project) (.+)$/)
 const team=s.match(/^(?:kto (?:pracuje|dziala) (?:przy projekcie zwiazanym|nad projektem zwiazanym) z|who works on a project about) (.+)$/)
 if(!pair&&!suggest&&!team||sensitiveText(s))return
 const t=(a:string,b:string)=>pl?a:b
 const none={pl,text:t('Nie widzę takiego związku w potwierdzonych notatkach.','I can’t find that link in confirmed notes.')}
 const rows=activeMemory(p,today).map(readLink).filter((r):r is Row=>!!r)
 const g=graph(rows)
 const left=g.resolve(pair?.[1]||suggest?.[1]||team![1],suggest?'project':team?'interest':undefined)
 const right=pair?g.resolve(pair[2]):[]
 for(const ids of [left,right])if(ids.length>1)return {pl,text:t('Doprecyzuj, o kogo lub o co chodzi. ','Which one do you mean? ')+ids.slice(0,5).map(id=>g.nodes.get(id)!.name).join(', ')}
 if(!left.length||pair&&!right.length)return none
 const id=left[0],reference={...g.nodes.get(id)!,question:s}
 const evidence:string[]=[],people=new Set<string>()
 if(pair)evidence.push(...g.path(id,right[0]))
 else for(const edge of g.arcs.get(id)!){
  if(g.nodes.get(edge.to)!.kind!==(suggest?'interest':'project'))continue
  for(const next of g.arcs.get(edge.to)!){
   const person=g.nodes.get(next.to)!
   if(person.kind!=='person'||people.size>=4)continue
   people.add(person.name)
   evidence.push(edge.note,next.note)
  }
 }
 if(!evidence.length)return none
 const facts=[...new Set(evidence)].join('\n')
 const list=[...people].join(', ')
 const lead=source?t('Opieram się na tych notatkach.','I used these notes.'):
  pair?t('Tak łączą się zapisane informacje.','Here is the link in your notes.'):
  suggest?t('Możliwe dopasowanie — ','Possible match — ')+list+'. '+t('Wskazują na to zapisane zainteresowania.','This is based on saved interests.'):
  t('Znalazłem powiązanie przez projekt — ','Connected through a project — ')+list+'.'
 return {pl,reference,text:lead+'\n'+facts}
}
