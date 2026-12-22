import {namedRelative} from './life.ts'
import {activeMemory,briefKey,clean,linkKey,namedTopics,topicMatcher,readLink,sensitiveText,withoutMemory} from './memory.ts'
import {dateKey,done,scheduled,type Plan} from './planner.ts'
import type {Reply} from './tasky.ts'

import {connectionTurn,graph,personNames,topicName,type Reference} from './connections.ts'
type Link=NonNullable<ReturnType<typeof readLink>>
export type {Reference} from './connections.ts'
type Result=Reply&{pl:boolean,reference?:Reference,note?:string}
const same=(a:string,b:string)=>clean(a)===clean(b)
const links=(notes:string[])=>notes.map(readLink).filter((r):r is Link=>!!r)
const person=(r:Link)=>r.kind!=='subject'
const projects=(rows:Link[])=>rows.flatMap(r=>r.kind==='member'?[r.to]:r.kind==='subject'?[r.from]:[])

// Match a whole entity first. Expand only a person's projects or a project's
// contributors. Sharing a hobby never proves that two people know each other.
function neighbourhood(rows:Link[],ref:Reference){
 const direct=rows.filter(r=>ref.kind==='person'?person(r)&&same(r.from,ref.name):
  ref.kind==='project'?r.kind==='member'&&same(r.to,ref.name)||r.kind==='subject'&&same(r.from,ref.name):
  r.kind!=='member'&&topicName(r.to)===topicName(ref.name))
 const names=ref.kind==='project'?[direct.find(r=>r.kind==='member')?.to||direct[0]?.from||ref.name]:projects(direct)
 const linked=new Set(names.map(clean))
 const contributors=new Set(direct.filter(d=>d.kind==='member').map(d=>clean(d.from)))
 const via=rows.filter(r=>r.kind==='subject'&&linked.has(clean(r.from))||
  ref.kind==='project'&&r.kind==='interest'&&contributors.has(clean(r.from)))
 return {direct,names,notes:[...new Set([...direct,...via].map(r=>r.note))]}
}
function relatedPlan(p:Plan,names:string[],today:string,notes:string[]){
 const keys=new Set(names.map(clean))
 const ids=new Set(p.projects?.filter(x=>keys.has(clean(x.title))).flatMap(x=>x.steps))
 const match=topicMatcher([...new Set([...keys,...p.projects?.map(x=>clean(x.title))||[],...projects(links(notes)).map(clean)])])
 const tasks=p.items.filter(i=>!i.private&&i.kind!=='Medication'&&scheduled(i)&&i.repeat==='Once'&&i.date>=today&&!done(i,i.date)&&
  !sensitiveText([i.title,i.notes,i.group].join(' '))&&(ids.has(i.id)||keys.has(clean(i.group))||[...match(i.title)].some(n=>keys.has(n))))
  .sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time)).slice(0,5)
 const briefs=notes.filter(n=>!sensitiveText(n)&&keys.has(briefKey(n)||''))
 return [...briefs,...tasks.map(i=>[i.date,i.time,i.title].filter(Boolean).join(' · '))]
}

// Local model only. Resolve fresh edges against the current plan on every request.
export function relationContext(p:Plan,query:string){
 if(sensitiveText(query)||withoutMemory(query))return []
 const notes=activeMemory(p)
 const relatives=clean(query).match(/\b(?:moj|moja|mojego|mojej|my) [a-z]+\b/g)?.flatMap(part=>namedRelative(notes,part))||[]
 if(relatives.length>1)return []
 if(relatives.length===1)query+=' '+relatives[0].split(' · ')[1]
 const rows=links(notes)
 const g=graph(rows)
 const hits=namedTopics(query,[...g.aliases.keys()])
 const ids=[...hits].slice(0,3).map(name=>g.resolve(name))
 if(ids.some(group=>group.length!==1))return []
 const refs=[...new Set(ids.flat())]
 if(refs.length===2){
  const path=g.path(refs[0],refs[1])
  return path
 }
 return [...new Set(refs.flatMap(id=>neighbourhood(rows,g.nodes.get(id)!).notes))].slice(0,4)
}
export function relationTurn(raw:string,p:Plan,last?:Reference,today=dateKey()):Result|undefined{
 if(withoutMemory(raw))return
 const s=clean(raw.trim()).replace(/[?!.]+$/,'')
 const pl=!/^(?:who|what|which|how |tell |remember|forget|and |show |does |is )/.test(s)&&!/\b(?:likes|works on|is interested in|is about)\b/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const written=raw.trim().replace(/^(?:zapami[eę]taj|zapomnij|remember|forget)(?:,? (?:[żz]e|that))? +/iu,'')
 const target=readLink(written)
 const deny=/\b(?:nie zapisuj|nie zapamietuj|don.t save|do not save|do not remember)\b/.test(s)
 if(target&&!deny){
  const old=p.memory.find(n=>{const r=readLink(n);return r&&linkKey(r)===linkKey(target)})
  if(/^(?:zapomnij|forget) /.test(s)||/^(?:zapomnij|forget),/.test(s))
   return old?{pl,text:t('Usunąć to powiązanie?','Forget this connection?'),change:{forget:old}}:{pl,text:t('Nie mam takiego powiązania.','I don’t have that connection.')}
  if(old&&activeMemory(p,today).includes(old))return {pl,text:t('Już to pamiętam.','I already know that.'),note:old}
  return {pl,text:t('Zapamiętać to powiązanie?','Remember this connection?'),change:{memory:written}}
 }
 if(deny||sensitiveText(raw))return
 const indirect=connectionTurn(s,p,last,today,pl)
 if(indirect)return indirect
 const member=s.match(/^(?:kto (?:pracuje|pomaga) (?:nad|przy) (?:projektem |projekcie )?|who (?:works|is working) on (?:the )?(?:project )?)(.+)$/)
 const interest=s.match(/^(?:kto (?:lubi|interesuje sie)|who (?:likes|is interested in)) (.+)$/)
 const likes=s.match(/^(?:co lubi|czym interesuje sie|what does) (.+?)(?: like)?$/)
 const works=s.match(/^(?:nad czym pracuje |nad jakim projektem pracuje |what is )(.+?)(?: working on)?$/)
 const personQuery=s.match(/^(?:co (?:wiesz|pamietasz) o|what do you (?:know|remember) about|tell me about) (.+)$/)
 const connections=s.match(/^(?:pokaz powiazania|show connections (?:for|with)) (?:dla )?(.+)$/)
 const pronoun=/^(?:a )?(?:co (?:ona |on )?lubi|czym (?:ona |on )?sie interesuje|czym interesuje sie|nad czym (?:ona |on )?pracuje|what (?:does (?:he|she) like|do they like|is (?:she|he) working on|are they working on))$/.test(s)
 const follow=pronoun||/^(?:a (?:jakie ma projekty|jakie zadania|kto nad nim pracuje|jakie terminy)|and (?:their interests|their projects|the tasks|the deadlines))$/.test(s)
 if(pronoun&&last?.kind!=='person')return {pl,text:t('O kogo pytasz?','Who do you mean?')}
 if(!member&&!interest&&!likes&&!works&&!personQuery&&!connections&&!follow)return
 if(works&&s.startsWith('what is ')&&!s.endsWith(' working on')||likes&&s.startsWith('what does ')&&!s.endsWith(' like'))return
 const notes=activeMemory(p,today),rows=links(notes)
 const projectNames=projects(rows)
 const names=[...new Map(rows.filter(person).map(r=>[clean(r.from),r.from])).values()]
 const asked=member?.[1]||interest?.[1]||likes?.[1]||works?.[1]||connections?.[1]||personQuery?.[1]||''
 const relatives=likes||works||personQuery?namedRelative(notes,asked):[]
 if(relatives.length>1)return {pl,text:t('Kogo masz na myśli? ','Who do you mean? ')+relatives.map(n=>n.split(' · ')[1]).join(', ')}
 const targetName=relatives.length?clean(relatives[0].split(' · ')[1]):asked
 const name=targetName.replace(/^(?:projekcie |projektu |projekt |project )/,'')
 const possible=names.filter(n=>pl?personNames(n).has(name):same(name,n)||clean(n).split(' ')[0]===name)
 const project=member||projectNames.some(n=>same(name,n))||name!==targetName
 if(personQuery&&name!==targetName&&notes.some(n=>briefKey(n)===name))return
 if(personQuery&&!possible.length&&!projectNames.some(n=>same(name,n)))return
 if(last&&follow&&!rows.some(r=>same(r.from,last.name)||same(r.to,last.name)))return {pl,text:t('Nie widzę już tego powiązania.','I can no longer find that connection.')}
 if(!follow&&!project&&!interest&&possible.length>1)return {pl,text:t('O którą osobę pytasz? ','Which person do you mean? ')+possible.join(', ')}
 if(follow&&!last)return {pl,text:t('O kogo lub o który projekt pytasz?','Which person or project?')}
 const ref:Reference=follow?last!:{kind:interest?'interest':project?'project':'person',name:project||interest?name:possible[0]||name}
 const {direct,names:linked,notes:all}=neighbourhood(rows,ref)
 const onlyLikes=likes||/their interests/.test(s)||pronoun&&/lubi|interesuje| like$/.test(s)
 const onlyWork=works||/jakie ma projekty|their projects/.test(s)||pronoun&&/pracuje|working on/.test(s)
 const onlyPlan=follow&&/zadania|terminy|tasks|deadlines/.test(s)
 const plan=direct.length&&linked.length?relatedPlan(p,linked,today,notes):[]
 const result=onlyPlan?plan:member||interest||onlyLikes||onlyWork||/kto nad nim/.test(s)?
  direct.filter(r=>r.kind===(onlyLikes||interest?'interest':'member')).map(r=>r.note):[...all,...plan]
 const note=result.length===1&&direct.some(r=>r.note===result[0])?result[0]:undefined
 return {pl,reference:direct.length?ref:undefined,note,text:result.slice(0,10).join('\n')||t('Brak potwierdzonych powiązań dla tego pytania.','No confirmed connections for that question.')}
}
