import {correctDate,dateKey,done,rank,scheduled,shift,type Item,type Plan,type Project} from './planner.ts'
import {adjustmentFor,adjustments,hasRule} from './feedback.ts'

export const clean=(s:string)=>s.toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/\p{Diacritic}/gu,'')
export const wellbeingText=(s:string)=>/\b(?:tired|exhausted|frustrat\w*|frustrac\w*|irytac\w*|zirytowan\w*|gniew\w*|smut\w*|sad|angry|mood|nastroj|samopoczuc\w*|fatigue|worn out|low energy|zmeczon\w*|wykonczon\w*|brak mi energii|wellbeing|well-being|mental|health|zdrow\w*|psych\w*|stres\w*|leki|lekow\w*|depres\w*|anxi\w*|panic\w*|panik\w*|terapi\w*|therap\w*|burnout|wypalon\w*|bezsenn\w*|insomnia|sleep\w*|sen|snem|snu|spie|spac|sypiam|zasnac|zasyp\w*|wysp(?:a|i|ywa)\w*|oddech\w*|breathing|lekarz\w*|doctor|diagnos\w*)\b/.test(clean(s))
// CAD is also a common subject, so it only counts as money next to a number.
export const foreignCurrency=(s:string)=>/[$€¥₹₽]|(?:^|[\s\d])(?:zl(?:ot\w*)?|pln|eur|euro|usd|dollars?|dolar\w*|chf|jpy|aud|cny|czk|inr|uah|rub|sek|nok|dkk|huf)(?=\b|\d)|\d ?cad\b|\bcad ?\d/.test(clean(s))
export const sensitiveText=(s:string)=>wellbeingText(s)||foreignCurrency(s)||/\bbills?\b|rachun(?:ek|k\w*)|medic|pill|\blek(?:i|ow|u)?\b|tablet|dawk|drugs|prescription|haslo|\bhas(?:l(?:a|em|ami|ach|u)|el)\b|password|passcode|api[ _-]?key|£|\bincome\b|zarab|wydat|saved|konto|salary|bank|zarob|pensj|dochod|oszczed|wyda[lm]|\b(?:token|secret|sekret|pin|private key|klucz api|iban|card number|numer karty)\b|\S+@\S+\.\S+|(?:\d[ -]?){13,}/.test(clean(s))
export const withoutMemory=(s:string)=>/\b(?:bez pamieci|bez moich danych|without memory|ignore my preferences)\b/.test(clean(s))
export const memoryRequest=(s:string)=>/^(?:co (?:o mnie )?(?:pamietasz|wiesz o mnie)|co mi ostatnio (?:dodales|zaplanowales)|nad czym pracujemy|co planowalismy|do czego wracamy|co masz w pamieci|kim jestem|who am i|jaki jest moj cel|czy pamietasz|do you remember|o czym (?:rozmawialismy|mowilismy)|co ustalilismy|jakie (?:mam|sa moje) cele|pokaz moje cele|what do you (?:know about me|remember)|what did we (?:discuss|agree|talk about)|what are my goals|show my goals)/.test(clean(s))
export const requestsMemory=(s:string)=>/^(?:zapamietaj\b|remember\b)/.test(clean(s))
export function profileName(memory:string[]){
 return memory.map(m=>m.match(/^(?:mam na imi[ęe]|nazywam si[ęe]|my name is|call me|mów mi|mow mi)\s+([\p{L}'-]+)/iu)?.[1]).filter(Boolean).at(-1)
}
// The approved sentence is the only stored source for each link.
export function readLink(note:string){
 if(isEpisode(note)||lifeKey(note))return
 const text=note.trim().replace(/[.!]+$/,'')
 if(text.length>300||/[\r\n?]/.test(text)||!/(?:pracuje nad|pracuje przy|zajmuje si[eę] projektem|works on|lubi |likes |interesuje|interested in|dotyczy |is about )/i.test(text))return
 const s=clean(text)
 if(sensitiveText(s)||/\b(?:nie|maybe|perhaps|chyba|moze|not|jednak|dzis|today|tomorrow|jutro|albo|lub|or|i dodaj|and add)\b/.test(s))return
 const match=text.match(/^([\p{L}\d][\p{L}\d '-]{0,49}?) (pracuje nad projektem|pracuje przy projekcie|zajmuje si[eę] projektem|pracuje nad|works on (?:the )?project|works on|lubi|likes|interesuje si[eę]|is interested in|dotyczy|is about) ([\p{L}\d][\p{L}\d '+#-]{0,74})$/iu)
 if(!match)return
 const verb=clean(match[2])
 const kind=/dotyczy|is about/.test(verb)?'subject':/pracuje nad|pracuje przy|zajmuje sie projektem|works on/.test(verb)?'member':'interest'
 const from=match[1].replace(/^(projekt|project) /i,'').trim(),to=match[3].trim()
 if(/^(?:i|ja|who|kto|co|czy|what|on|ona|he|she|zapamietaj|remember|dodaj|add|przypomnij|remind|zaplanuj|schedule|usun|forget|zapomnij)\b/.test(clean(from)))return
 return {kind,from,to,note}
}
export function linkKey(link:NonNullable<ReturnType<typeof readLink>>){
 return [link.kind,clean(link.from),clean(link.to)].join('/')
}
function preferenceDomain(text:string){
 const s=clean(text)
 return /nauk|ucz[eiy]|study|studying|revision/.test(s)?'study':/pracow|pracuj|work/.test(s)?'work':'general'
}
function timeOfDay(entry:string){
 if(isEpisode(entry)||lifeKey(entry)||briefKey(entry)||readLink(entry)||/\b(?:nie|never|not|don.t|no longer)\b/.test(clean(entry)))return
 const s=clean(entry)
 if(/wieczor|evening/.test(s))return 'evening'
 if(/po poludniu|afternoon/.test(s))return 'afternoon'
 if(/\brano\b|porank|morning/.test(s))return 'morning'
}
export function preferredStart(period:ReturnType<typeof preferredTime>){
 return period==='evening'?1020:period==='afternoon'?720:540
}
export function preferredTime(memory:string[],activity?:'study'|'work'){
 const ordered=memory.slice().reverse()
 if(activity){
  const match=ordered.find(x=>preferenceDomain(x)===activity&&timeOfDay(x))
  if(match)return timeOfDay(match)
 }
 for(const entry of ordered){
  if(activity&&preferenceDomain(entry)!=='general')continue
  const time=timeOfDay(entry)
  if(time)return time
 }
}
export const isEpisode=(note:string)=>/^(?:Wydarzenie|Event) · \d{4}-\d{2}-\d{2} · /.test(note)
export function briefKey(note:string){
 const name=note.match(/^(?:Ustalenia|Decisions) · ([^\n]+)\n/i)?.[1]?.trim()
 return name?clean(name):undefined
}
// A confirmed review is a readable, editable preference scoped to one subject.
function sessionRule(note:string){
 const parts=note.match(/^(?:Sesje|Sessions) · (.+?) · (\d{1,3}) min$/)
 if(parts&&+parts[2]>=5&&+parts[2]<=180)return {subject:clean(parts[1]),minutes:+parts[2]}
}
export function savedLength(p:Plan,subject:string){
 for(let n=p.memory.length-1;n>=0;n--){
  const rule=sessionRule(p.memory[n])
  if(rule&&rule.subject===clean(subject))return rule.minutes
 }
 return undefined
}
export const sessionLength=(p:Plan,subject:string)=>savedLength(p,subject)??studyMinutes(p)
const categories:Record<string,string>={deser:'dessert',kolor:'colour',color:'colour',napoj:'drink',film:'film',movie:'film',jedzenie:'food',danie:'dish',ksiazka:'book',sport:'sport',muzyka:'music'}
export function favourite(category:string){
 const key=clean(category.trim())
 return 'favourite-'+(Object.hasOwn(categories,key)?categories[key]:key)
}
export function lifeKey(note:string){
 const [label,person,value]=note.split(' · ')
 if(!person)return ''
 if(label==='Relacja'||label==='Relationship')return value?'life-person-'+clean(person):''
 if(label==='Główny cel'||label==='Main goal')return 'life-goal'
 if(label==='Nawyk'||label==='Habit')return 'life-habit'
 return ''
}
// Only explicit opinions about a single subject can supersede each other.
// Keep unrelated likes separate and retain the original wording for review.
export function opinion(note:string){
 const match=note.trim().replace(/[.!]+$/,'').match(/^(?:(?:ju[zż] )?nie (?:lubi[eę]|uwielbiam)|uwielbiam|(?:najbardziej )?lubi[eę]|i (?:(?:no longer |don['’]t |do not )?(?:like|enjoy|love)))\s+(.{1,120})$/iu)
 if(!match)return
 const value=match[1].trim().replace(/^„(.+)”$/,'$1'),negative=/^(?:(?:juz )?nie |i (?:no longer|don.t|do not) )/.test(clean(note))
 const key=clean(value)
 if(/[,;?!]|\b(?:ale|lub|albo|but|or|maybe|chyba|moze|dzis|today|tomorrow|jutro)\b/.test(key))return
 return {key,value,negative}
}
export function topic(note:string){
 const definition=note.match(/^Glossary · (.+?) = /)
 if(definition)return 'definition-'+clean(definition[1])
 const like=opinion(note)
 if(like)return 'opinion-'+like.key
 const personal=lifeKey(note)
 if(personal)return personal
 if(isEpisode(note))return ''
 const s=clean(note.trim()).replace(/^(?:(?:od teraz|teraz|jednak|now|actually)[, ]+)+/,'')
 const fav=s.match(/^(?:moj[ae]? ulubion\w+ |my favou?rite )(.+?) (?:to|jest|is) .+/)??s.match(/^(.+?) · (?:teraz )?(?:wole |lubie |i prefer )/)
 if(/^(?:moje (?:glowne )?zainteresowanie to |my (?:main )?interest is )/.test(s))return 'main-interest'
 if(fav)return favourite(fav[1])
 if(/^(?:mieszkam w |i live in |(?:(?:wlasnie|niedawno|nareszcie|od niedawna) )?przeprowadzil[ae]m sie do )/.test(s))return 'home-city'
 if(/^(?:pracuje jako |i work as )/.test(s))return 'occupation'
 const link=readLink(note)
 if(link)return 'link-'+linkKey(link)
 const rule=sessionRule(note)
 if(rule)return 'sessions-'+rule.subject
 const project=briefKey(note)
 if(project)return 'brief-'+project
 const key=adjustmentFor(note)
 if(key)return adjustments[key][0]
 if(profileName([s]))return 'name'
 if(timeOfDay(note)&&/wole|najlepiej|prefer|work best|study best|best in/.test(s))return 'time-'+preferenceDomain(note)
 return ''
}
export function remember(notes:string[],entry:string){
 const note=entry.trim()
 const key=topic(note)
 const keep=notes.filter(m=>clean(m)!==clean(note)&&(!key||key!==topic(m)))
 return [...keep,note]
}
// Dates follow the approved note order. Legacy entries keep an unknown date.
export function writeNote(p:Plan,entry?:string,forget?:string,today=dateKey()):Plan{
 const keep=p.memory.filter(note=>note!==forget)
 const memory=entry?remember(keep,entry):keep
 const stamps=new Map(p.memory.map((note,i)=>[note,p.memoryDates?.[i]||'']))
 if(entry)stamps.set(entry.trim(),today)
 const next={...p,memory,memoryDates:memory.map(note=>stamps.get(note)||'')}
 if(p.past){
  // Correcting or forgetting a note also removes its historical versions.
  const erase=forget&&topic(forget)
  const past=erase?p.past.filter(row=>topic(row.note)!==erase):p.past.slice()
  const key=entry&&topic(entry)
  if(!forget&&entry&&key&&/^(?:opinion-|life-|main-interest|brief-|time-|home-city|occupation|favourite-)/.test(key)&&!sensitiveText(entry)){
   const previous=p.memory.filter(note=>topic(note)===key&&!sensitiveText(note))
   if(previous.length===1&&clean(previous[0])!==clean(entry.trim()))
    past.push({note:previous[0],from:stamps.get(previous[0])||'',until:today})
  }
  next.past=past.slice(-500)
 }
 return next
}
export function replacedNotes(p:Plan,entry:string){
 const key=topic(entry)
 return key?p.memory.filter(x=>topic(x)===key&&clean(x)!==clean(entry)):[]
}
export function reviewReason(p:Plan,i:number,today=dateKey()){
 return reasonFor(p,i,today,topic(p.memory[i]))
}
function reasonFor(p:Plan,i:number,today:string,key:string){
 const note=p.memory[i]
 const deadline=briefKey(note)&&clean(note).match(/\b(?:termin|deadline)\b[^\n]*?(\d{4}-\d\d-\d\d)/)?.[1]
 if(deadline&&deadline<today)return 'past'
 const day=p.memoryDates?.[i]
 if(day&&/^(?:opinion-|time-|home-city|occupation|favourite-|main-interest|life-|link-)/.test(key)&&shift(day,90)<=today)return 'old'
}
// Several routes consult the same notes per turn. Keep one snapshot per plan.
// Compare contents too, since an importer may have edited an array in place.
const activeSnapshots=new WeakMap<Plan,{day:string,notes:string[],dates:string[],result:string[]}>()
const unchanged=(a:string[],b:string[])=>a.length===b.length&&a.every((value,i)=>value===b[i])
export function activeMemory(p:Plan,today=dateKey()){
 const cached=activeSnapshots.get(p)
 if(cached?.day===today&&unchanged(cached.notes,p.memory)&&unchanged(cached.dates,p.memoryDates||[]))return cached.result.slice()
 const keys=p.memory.map(topic),seen=new Set<string>(),ambiguous=new Set<string>()
 for(const key of keys){
  if(key&&seen.has(key))ambiguous.add(key)
  seen.add(key)
 }
 const result=p.memory.filter((note,i)=>!isEpisode(note)&&!ambiguous.has(keys[i])&&!reasonFor(p,i,today,keys[i]))
 activeSnapshots.set(p,{day:today,notes:p.memory.slice(),dates:p.memoryDates?.slice()||[],result})
 return result.slice()
}
export function projectProgress(p:Plan,project:Project){
 const tasks=p.items.filter(i=>project.steps.includes(i.id))
 const open=tasks.filter(i=>!done(i,i.date)).sort((a,b)=>a.date.localeCompare(b.date)||rank(a)-rank(b))
 return {total:tasks.length,completed:tasks.length-open.length,next:open[0]}
}
export function activeProjects(p:Plan){
 return (p.projects||[]).filter(project=>projectProgress(p,project).next).sort((a,b)=>a.due.localeCompare(b.due))
}
export function lastTasks(p:Plan){
 if(!p.lastTasks?.length)return []
 const ids=new Set(p.lastTasks)
 return p.items.filter(i=>ids.has(i.id)&&scheduled(i)&&!i.private&&i.kind!=='Medication'&&!sensitiveText(i.title+' '+i.group))
}
export function recall(p:Plan,pl:boolean,onlyProjects=false){
 const current=new Set(activeMemory(p))
 const lines=onlyProjects?[]:p.memory.map(n=>current.has(n)?n:(pl?'Do sprawdzenia · ':'Needs review · ')+n)
 if(!onlyProjects&&p.openTopics?.length)lines.push((pl?'Do omówienia':'To revisit')+'\n'+p.openTopics.join('\n'))
 for(const project of (p.projects||[])){
  const {total,completed,next}=projectProgress(p,project)
  const status=next?(pl?'Następny krok — ':'Next step — ')+(next.private||next.kind==='Medication'?'Private reminder':next.title)
   :total?(pl?'Gotowe':'Complete'):(pl?'Brak zadań':'No tasks')
  lines.push(project.title+' · '+project.due+' · '+completed+'/'+total+'\n'+status)
 }
 const tasks=lastTasks(p)
 if(!onlyProjects&&tasks.length){
  lines.push((pl?'Ostatnio ustaliliśmy':'Recently planned')+'\n'+tasks.map(i=>
   [i.title,i.date,i.time,done(i,i.date)?'✓':''].filter(Boolean).join(' · ')).join('\n'))
 }
 return lines.join('\n\n')||(pl?'Nie mam jeszcze zapisanych ustaleń.':'No saved plans or preferences yet.')
}

export const noise=new Set('the for this that with about when what which and have does can from your could please will should jak sie mam dla jest mnie moje co czy kto lub tym przy tylko ten teraz jeszcze jaki jaka kiedy prosze oraz'.split(' '))
export function terms(text:string){
 return new Set((clean(text).match(/[a-z0-9]{2,}/g)||[]).filter(w=>!noise.has(w)&&!(/^\d+$/.test(w))))
}
export function relevance(text:string,query:Set<string>){
 let score=0
 for(const word of terms(text))if(query.has(word))score+=word.length>=5?3:2
 return score
}
// Match whole names, keeping short names and numbers that general keyword
// ranking drops. Prefer the longest matching name at each position.
export function namedTopics(text:string,names:string[]){
 return topicMatcher(names)(text)
}
export function topicMatcher(names:string[]){
 const words=(s:string)=>clean(s).match(/[\p{L}\p{N}]+/gu)||[]
 const candidates=names.map(name=>({name,parts:words(name)})).filter(x=>x.parts.length)
  .sort((a,b)=>b.parts.length-a.parts.length)
 return (text:string)=>{
  const tokens=words(text),matches=new Set<string>()
  for(let pos=0;pos<tokens.length;pos++){
   const match=candidates.find(({parts})=>parts[0]===tokens[pos]&&parts.every((part,n)=>part===tokens[pos+n])&&
    !/^\d+$/.test(tokens[pos+parts.length]||''))
   if(match){matches.add(match.name);pos+=match.parts.length-1}
  }
  return matches
 }
}
// Compact offline vocabulary for common planner topics on devices without the encoder.
export function offlineWord(word:string){
 for(const [tag,re] of concepts)if(re.test(word))return tag
 return word
}
const concepts:[string,RegExp][]=[
 ['bike',/^(?:rower\w*|cycle|cycling|bike|bicycle|biking)$/],
 ['exercise',/^(?:silown\w*|trening\w*|cwicz\w*|gym|workout\w*|exercis\w*|fitness)$/],
 ['trip',/^(?:podroz\w*|urlop\w*|wakacj\w*|wyjazd\w*|travel\w*|holidays?|trip|vacation)$/],
 ['exam',/^(?:egzamin\w*|kolokwi\w*|zaliczeni\w*|exams?|assessments?)$/],
 ['study',/^(?:nauk\w*|studying|study|learning|revision|powtork\w*|uczy\w*)$/],
 ['car',/^(?:samoch\w*|autem|auto|car|vehicle)$/]
]
function keywords(s:string){
 return (clean(s).match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>!noise.has(w)).map(w=>
  /^(nauk\w*|study|learning)$/.test(w)?'study':/^(prac[ayąe]|work)$/.test(w)?'work':
  /^(sesj\w*|sessions?)$/.test(w)?'session':/^(wiecz\w*|evenings?)$/.test(w)?'evening':
  /^(rano|rankiem|mornings?)$/.test(w)?'morning':offlineWord(w))
}
// Only the current plan is indexed. An edit replaces that plan and invalidates its index.
const indexes=new WeakMap<Plan,{entries:string[],index:Map<string,Set<string>>}>()
export function searchMemory(p:Plan,query:string){
 const cached=indexes.get(p)
 const entries=[...p.memory,...p.openTopics||[],...p.projects?.map(x=>x.title)||[]]
 const reuse=cached&&unchanged(cached.entries,entries)
 const index=reuse?cached.index:new Map<string,Set<string>>()
 if(!reuse){
  for(const entry of entries){
   for(const key of keywords(entry)){
    if(!index.has(key))index.set(key,new Set())
    index.get(key)!.add(entry)
   }
  }
  indexes.set(p,{entries,index})
 }
 const keys=keywords(query)
 const initial=index.get(keys[0])
 if(!initial)return []
 return [...initial].reverse().filter(entry=>{
  if(!keys.every(k=>index!.get(k)?.has(entry)))return false
  const name=briefKey(entry)
  if(name&&name!==clean(query)&&name.startsWith(clean(query)+' ')&&/^\d/.test(name.slice(query.length+1)))return false
  return true
 })
}
// Only a small, relevant selection of previously approved notes reaches a model.
export function relevantNotes(notes:string[],query:string,followUp=''){
 const names=notes.map(briefKey).filter((key):key is string=>!!key)
 let matches=namedTopics(query,names)
 if(!matches.size&&!/\b(?:projekt\w*|project)\b/.test(clean(query)))matches=namedTopics(followUp,names)
 const focus=(query+' '+followUp).trim()
 const words=terms(focus)
 return notes.filter(note=>!sensitiveText(note)&&!profileName([note])&&!readLink(note)&&!isEpisode(note)&&!lifeKey(note)).map((note,i)=>{
  const key=briefKey(note),rule=sessionRule(note)
  if(rule&&!namedTopics(focus,[rule.subject]).size)return {note,i,score:0}
  const score=key?(matches.has(key)?15:0):relevance(note,words)+(topic(note).startsWith('time-')?4:0)+(adjustmentFor(note)?10:0)
  return {note,i,score}
 }).filter(x=>!focus||x.score>0).sort((a,b)=>b.score-a.score||b.i-a.i).slice(0,5).reverse().map(x=>x.note)
}
export function planningContext(p:Plan,query=''){
 const today=dateKey()
 const words=terms(query)
 return activeProjects(p).filter(x=>(x.due>=today||relevance(x.title,words))&&!sensitiveText(x.title))
  .map(project=>({project,score:relevance(project.title,words)})).sort((a,b)=>b.score-a.score).slice(0,4)
  .map(({project,score})=>{
   const {title,due}=project
   const {next}=projectProgress(p,project)
   return {title,due,...score&&next&&!next.private&&next.kind!=='Medication'&&!sensitiveText(next.title+' '+next.group)?{next:next.title}:{}}
  })
}

// One small summary per eligible task. Moving, reopening or deleting a task
// updates the same record. No separate history or transcript is kept.
export function eligible(i:Item){
 return (i.kind==='Task'||i.kind==='Study')&&i.repeat==='Once'&&!i.private&&!sensitiveText([i.title,i.group,i.notes].join(' '))
}
function withoutPattern({pattern,...item}:Item){return item}
export function setLearning(p:Plan,on:boolean):Plan{
 return {...p,learnPatterns:on,planChoices:on?p.planChoices||[]:undefined,items:on?p.items:p.items.map(withoutPattern)}
}
export function observeChanges(p:Plan,next:Plan,now=new Date()):Plan{
 const previous=new Map(p.items.map(i=>[i.id,i]))
 const hour=now.getHours()
 return {...next,items:next.items.map(i=>{
  const old=previous.get(i.id)
  i=correctDate(old,i)
  if(!p.learnPatterns||!next.learnPatterns)return i
  if(!old||!eligible(old)||!eligible(i)||old.kind!==i.kind)return i.pattern?withoutPattern(i):i
  if(old===i)return i
  const wasDone=done(old,old.date),isDone=done(i,i.date)
  const pattern={...i.pattern}
  if(!wasDone&&!isDone&&(i.date>old.date||i.date===old.date&&!!old.time&&i.time>old.time)){
   pattern.moved=(old.pattern?.moved||0)+1
  }
  if(!wasDone&&isDone)pattern.checked=hour<5?'night':hour<12?'morning':hour<17?'afternoon':hour<22?'evening':'night'
  if(!isDone){delete pattern.checked;delete pattern.actual}
  return Object.keys(pattern).length?{...i,pattern}:withoutPattern(i)
 })}
}
export function patterns(p:Plan,today=dateKey()){
 const tasks=p.learnPatterns?p.items.filter(eligible):[]
 const due=tasks.filter(i=>i.date<=today||done(i,i.date))
 const completed=due.filter(i=>done(i,i.date))
 const delayed=tasks.filter(i=>!done(i,i.date)&&(i.pattern?.moved||0)>=2)
  .sort((a,b)=>b.pattern!.moved!-a.pattern!.moved!)[0]
 const counts={morning:0,afternoon:0,evening:0,night:0}
 for(const i of completed)if(i.pattern?.checked)counts[i.pattern.checked]++
 const leading=Object.keys(counts).find(k=>{
  const n=counts[k as keyof typeof counts]
  return n>=3&&n>Object.values(counts).reduce((a,b)=>a+b,0)/2
 })
 const times=completed.filter(i=>i.kind==='Study'&&i.pattern?.actual).map(i=>i.pattern!.actual!).sort((a,b)=>a-b)
 const middle=Math.floor(times.length/2)
 const typical=times.length>=3?Math.round((times[middle]+times[times.length-1-middle])/2):undefined
 return {total:due.length,completed:completed.length,leading,delayed,typical,samples:times.length}
}
export function studyMinutes(p:Plan){
 if(hasRule(p.memory,'shortStudy'))return 25
 if(hasRule(p.memory,'regularStudy'))return 45
 const typical=patterns(p).typical
 return typical?Math.min(180,Math.max(10,typical)):45
}

// A check-off is only evidence of a possible preference. Ask before using it.
export function studySuggestion(p:Plan,pl=false){
 if(!p.learnPatterns||preferredTime(activeMemory(p),'study'))return
 const sample=p.items.filter(i=>i.kind==='Study'&&eligible(i)&&done(i,i.date)&&i.pattern?.checked)
  .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,12)
 for(const period of ['morning','evening'] as const){
  const count=sample.filter(i=>i.pattern?.checked===period).length
  if(count<3||count/sample.length<0.7)continue
  const when=period==='morning'?(pl?'rano':'in the morning'):(pl?'wieczorem':'in the evening')
  const memory=(pl?'Wolę się uczyć ':'I prefer to study ')+when+'.'
  const text=pl?'Odhaczasz '+count+' z '+sample.length+' ostatnich sesji nauki '+when+'. Czy planować naukę o tej porze?':
   'You ticked off '+count+' of your last '+sample.length+' study sessions '+when+'. Prefer that time for study plans?'
  return {text,change:{memory}}
 }
}
