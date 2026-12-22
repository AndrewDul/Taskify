import {clean,sensitiveText} from './memory.ts'
import {knowledge} from './knowledge.ts'
import {dateKey,done,freeSlots,minutes,onDay,shift,type Item,type Plan} from './planner.ts'
import {conversationOnly,spokenHours} from './polish.ts'
import {repairInput} from './languages.ts'
import {dueDate} from './organiser.ts'
import {overlaps} from './schedule.ts'
import {revise,talk,type Change,type Reply} from './tasky.ts'

// Keep only the question and cursor. Read the current calendar again on each turn.
export type Thread={date:string,pl:boolean,mode:'next'|'gap'|'agenda',after?:string,length:number}
export function calendarTurn(raw:string,p:Plan,previous?:Thread,now=new Date()){
 const s=clean(raw.trim()).replace(/[?!.]+$/,'')
 const today=dateKey(now)
 const next=/^(?:co (?:jest dalej|dalej|mam teraz|jest nastepne)|what(?:'s| is) next)(?: dzis(?:iaj)?| today| jutro| tomorrow)?$/.test(s)
 const gap=/^(?:kiedy (?:mam|znajde) (?:czas|wolne|\d+ min)|znajdz (?:mi )?(?:okienko|wolne)|when (?:am i free|do i have (?:time|a gap|\d+ min))|find (?:me )?a gap)/.test(s)
 const agenda=/^(?:(?:co mnie czeka|jak wyglada (?:moj )?plan na|pokaz mi plan na|co mam do zrobienia|co mam zaplanowane na) (?:dzis(?:iaj)?|jutro|pojutrze)|co mam (?:w planie |zaplanowane )?(?:na )?(?:dzis(?:iaj)?|jutro|pojutrze)|what (?:is on my agenda|do i have) (?:today|tomorrow))$/.test(s)
 const later=previous&&/^(?:a potem|co potem|a pozniej|cos pozniej|and then|what after that|later)$/.test(s)
 const another=previous&&/^(?:a |a moze |and |what about |how about )?(?:jutro|pojutrze|dzis(?:iaj)?|tomorrow|today|day after tomorrow|\d+ min\w*)$/.test(s)
 if(!next&&!gap&&!agenda&&!later&&!another)return
 const pl=later||another?previous!.pl:!/^(what|when|find)/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const mode:Thread['mode']=next?'next':gap?'gap':agenda?'agenda':previous!.mode
 const length=Number(s.match(/(\d+) min/)?.[1]||((later||another)&&previous?.length)||30)
 const date=dueDate(s,today)||((later||another)&&previous?.date)||today
 const thread:Thread={mode,date,length,pl}
 const start=date===today?now.getHours()*60+now.getMinutes():0
 if(mode==='gap'){
  const from=later&&previous.after?minutes(previous.after)+length:Math.max(480,start)
  const time=freeSlots(p,date,Math.max(start,from),1260,length,1,0)[0]
  if(!time)return {pl,text:t('Nie widzę takiej przerwy do 21:00.','No such gap before 9 pm.'),thread}
  return {pl,text:date+' · '+time+' · '+length+' min',thread:{...thread,after:time}}
 }
 const describe=(item:Item)=>[item.time,item.private||item.kind==='Medication'?t('Prywatne przypomnienie','Private reminder'):item.title].filter(Boolean).join(' · ')
 if(mode==='agenda'){
  const rows=onDay(p,date).filter(i=>!done(i,date))
  return {pl,text:date+'\n'+(rows.map(describe).join('\n')||t('Brak otwartych zadań.','Nothing pending.')),thread}
 }
 const span=dueDate(s,today)?1:7
 for(let n=0;n<span;n++){
  const d=shift(date,n)
  const rows=onDay(p,d).filter(i=>i.time&&!done(i,d)&&(d>today||minutes(i.time)>=start))
  const at=later&&n===0?rows.findIndex(i=>i.id===previous.after)+1:0
  const item=rows[at]
  if(item)return {pl,text:d+' · '+describe(item),thread:{...thread,date:d,after:item.id}}
 }
 return {pl,text:t('Nie widzę kolejnych wpisów z godziną w tym okresie.','No more timed entries in that period.'),thread}
}

export type MissingTime={draft?:Change,parts:string[],index:number,pl:boolean,choices?:string[]}
type Turn=Reply&{pl:boolean,missing?:MissingTime}
const ordinals=[/^(?:pierwsz[yae]|first)$/, /^(?:drug(?:i|a|ie|iego)|second)$/, /^(?:trzec(?:i|ia|ie)|third)$/, /^(?:czwart[yae]|fourth)$/, /^(?:piat[yae]|fifth)$/]
const ordinal=(s:string)=>ordinals.findIndex(re=>re.test(s))
const day=/\b(?:dzis(?:iaj)?|jutro|pojutrze|today|tomorrow|day after tomorrow|\d{4}-\d\d-\d\d)\b/
const command=/^(?:dodaj|ustaw|zaplanuj|przypomnij|add|set|schedule|remind|zapamietaj|remember)\b/
const casual=/^(?:(?:o |at )?\d\d?(?::\d\d)? (?:mam |i have )|mam (?:spotkanie|wizyte|rozmowe|trening|wyklad|zajecia)\b|i have (?:a |an )?(?:meeting|appointment|lecture)\b|musze |mam jeszcze |potrzebuje |chcial(?:a)?bym |i (?:need|have|want) to |i.d like to )/
const sequence=/\s*(?:[;,]?\s+(?:a potem|i potem|potem|a nast[eę]pnie|nast[eę]pnie|p[oó][zź]niej|do tego|i jeszcze|oraz jeszcze|and then|then|also|and also)\s+|[.;\n,]\s*(?=(?:i |a |and )?(?:dodaj|przypomnij|ustaw|zaplanuj|zapami[eę]taj,?|musz[eę]|add|set|schedule|remind|remember|i need) )|\s+(?:i|and)\s+(?=(?:dodaj|przypomnij|ustaw|zaplanuj|zapami[eę]taj,?|musz[eę]|add|set|schedule|remind|remember|i need) ))/iu

export function spokenTime(input:string){
 return input.replace(/\b(?:na |przez |for )?(?:p[oó][łl]torej godziny|an hour and a half|one and a half hours)\b/giu,'90 min')
  .replace(/\b(?:na |przez |for )?(?:p[oó][łl] godziny|half an hour)\b/giu,'30 min')
  .replace(/\b(?:na |przez |for )?(?:kwadrans|a quarter of an hour)\b/giu,'15 min')
  .replace(/(?<!\d )\b(?:na |przez |for )?(?:godzin[eę]|an hour)(?![\p{L}]| (?:p[oó][zź]niej|wcze[sś]niej|later|earlier))/giu,'60 min')
  .replace(/\b(dwie|dwa|trzy|cztery|pi[eę][cć]|two|three|four|five) (?=godzin|hours)/giu,(_,w:string)=>({dwie:2,dwa:2,trzy:3,cztery:4,piec:5,two:2,three:3,four:4,five:5}[clean(w)]+' '))
  .replace(/(\d\d?(?::\d\d)?),? (?:a )?(?:nie,? jednak|w[łl]a[sś]ciwie|jednak|actually|no,? make it) (?:o |at )?(\d\d?(?::\d\d)?)(?=\s|$)/iu,'$2')
}
function normalise(part:string,pl:boolean){
 const when=part.match(/^(jutro|pojutrze|dzi[sś](?:iaj)?|tomorrow|today|day after tomorrow)[, ]+/i)
 const rest=part.slice(when?.[0].length||0)
 let text=repairInput(rest).replace(/^((?:o |at )?\d\d?(?::\d\d)?) (?:mam|i have) (?:a |an )?(.+)$/i,(_,time:string,title:string)=>title+' '+(/^\d/.test(time)?pl?'o ':'at ':'')+time)
  .replace(/^(?:mam (?=spotkanie|wizyt|rozmow|trening|wyk[łl]ad|zaj[eę]cia)|i have (?:a |an )?(?=meeting|appointment|lecture))/iu,'').replace(/^(?:musz[eę]|mam jeszcze|potrzebuj[eę]|chcia[łl](?:a)?bym|i (?:need|have|want) to|i.d like to) (?:zrobi[cć] |doda[cć] )?/iu,'')
  .replace(/^(?:si[eę] (?:po)?uczy[cć]|(?:po)?uczy[cć] si[eę]|pouczy[cć]) /iu,'naukę ')
  .replace(/^(?:zaplanowa[cć]|wpisa[cć]|dorzuci[cć]|schedule|add) /iu,pl?'Dodaj ':'Add ')
 if(!command.test(clean(text)))text=(pl?'Dodaj ':'Add ')+text
 return spokenTime(spokenHours(text+(when?' '+when[1]:'')))
}
const compatible=(item:Item)=>!item.private&&item.repeat==='Once'&&['Task','Study','Event','Alarm'].includes(item.kind)
const simple=(draft:Change)=>draft.items?.length&&draft.items.every(compatible)&&Object.keys(draft).every(k=>['items','groups','memory'].includes(k))
function draftEdit(raw:string,p:Plan,now:Date,draft:Change,pl:boolean):Turn|undefined{
 const items=draft.items!,t=(a:string,b:string)=>pl?a:b
 const s=clean(raw).replace(/^(?:nie,? |a |jednak |actually,? |but )+/,'').replace(/[.!?]+$/,'')
 const keep=(text:string,rows=items)=>({pl,text,change:{...draft,items:rows}})
 if(/^(?:bez notatki|bez pamieci|tylko zadania|just the tasks|without the note)$/.test(s)&&draft.memory)
  return {...keep(t('Zostają same wpisy.','Just the entries.')),change:{items,groups:draft.groups}}
 const strip=s.match(/^(tylko|zostaw tylko|pomin|usun|bez|only|keep only|skip|remove) (?:the )?(\w+)(?: punkt| wpis| zadanie| one| item)?$/)
 if(strip&&ordinal(strip[2])>=0){
  const k=ordinal(strip[2])
  if(!items[k])return keep(t('Nie ma takiego punktu.','No such item.'))
  const only=/tylko|only/.test(strip[1])
  const rows=items.filter((_,n)=>(n===k)===only)
  if(!rows.length)return {pl,text:t('Odrzucam szkic.','Draft discarded.')}
  if(draft.memory)return keep(t('Najpierw wybierz „tylko zadania”, żeby odłączyć notatkę.','Say “just the tasks” to detach the note first.'))
  return keep(t('Sprawdź pozostałe wpisy.','Check the remaining entries.'),rows)
 }
 const edits=s.split(/\s*(?:,|;| i | a | and )\s*(?=(?:the )?(?:pierwsz|drug|trzec|czwart|piat|first|second|third|fourth|fifth))/)
 const rows=[...items]
 for(const edit of edits){
  const text=edit.replace(/^(?:przesun |przeloz |zmien |move |change )?(?:the )?/,'')
  const word=text.split(' ')[0]
  let k=ordinal(word),arg=text.slice(word.length).trim().replace(/^(?:zadanie|wpis|punkt|item|one|block) /,'')
  if(k<0){
   const named=items.filter(i=>text.startsWith(clean(i.title)+' ')&&/^(?:na |o |jutro|pojutrze|at |to |tomorrow|for )/.test(text.slice(i.title.length+1)))
   if(named.length>1)return keep(t('Który wpis? Podaj numer.','Which entry? Give its number.'))
   if(!named.length)return
   k=items.indexOf(named[0]);arg=text.slice(named[0].title.length+1)
  }
  if(!rows[k]||!arg)return keep(t('Podaj punkt i zmianę, np. „drugi na 16:00”.','Give an item and change, e.g. “second at 16:00”.'))
  const result=revise((pl?'Zmień ':'Change ')+spokenTime(arg),{items:[rows[k]]},now)
  if(!result?.change?.items||result.change.items[0]===rows[k])return keep(result?.text||t('Która godzina?','Which time?'))
  rows[k]=result.change.items[0]
 }
 if(overlaps(p,rows,dateKey(now)))return keep(t('Godziny się nakładają. Szkic zostawiam bez zmian.','Times overlap. I kept the original draft.'))
 const result=keep(t('Sprawdź poprawiony szkic.','Check the revised draft.'),rows)
 if(draft.memory&&/^(Sesje|Sessions) · /.test(draft.memory)&&rows.some((i,n)=>i.duration!==items[n].duration))delete result.change.memory
 return result
}

export function requestTurn(input:string,p:Plan,now=new Date(),draft?:Change,pending?:MissingTime):Turn|undefined{
 const raw=input.trim().replace(/[.!?]+$/,'').replace(/^(?:no dobra|dobra|kurcz[eę]|wiesz|mam sporo na g[łl]owie|mam kilka spraw|mam kilka rzeczy do zrobienia|mam troch[eę] chaosu|pom[oó][żz] mi to ogarn[aą][ćc]|well|i.ve got a lot on my plate)[,.:! ]+/iu,'')
 const s=clean(raw)
 const pl=pending?.pl??!/(?:^| )(?:please|then|tomorrow|today|add|schedule|remind|remember|i need|i have|i want|at \d|i.d like|set|also|actually|only|skip|remove|first|second|third|fourth|fifth|move|change|just the tasks|without the note)\b/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 draft=pending?.draft??draft
 if(draft&&!simple(draft))return
 const stop=(text:string):Turn=>({pl,text,change:draft})
 let parts:string[]
 if(pending){
  if(/^(?:nie|anuluj|stop|cancel|no)$/.test(s))return stop(t('Nic nie zapisuję.','Nothing saved.'))
  const index=ordinal(s)
  const time=pending.choices?.[index]||spokenHours(s.replace(/^(?:jednak |actually )/,'')).replace(/^(?:o |at )/,'')
  if(!/^(?:[01]?\d|2[0-3])(?::[0-5]\d)?$/.test(time))
   return {pl,missing:pending,choices:pending.choices,text:t('Podaj godzinę albo napisz „anuluj”.','Give a time or say “cancel”.')}
  parts=pending.parts.slice()
  parts[pending.index]=parts[pending.index].replace('{time}',(pl?'o ':'at ')+time)
 }else{
  if(sensitiveText(raw)&&sequence.test(raw)&&/^(?:dodaj|zapamietaj|remember|add|musze|i need)\b/.test(s))return stop(t('Podaj prywatną sprawę oddzielnie. Niczego nie zapisuję.','Please handle private details separately. Nothing saved.'))
  if(sensitiveText(raw)||/^(?:zapamietaj|remember) /.test(s)&&!sequence.test(raw))return
  const append=/^(?:i jeszcze|a jeszcze|dorzuc|dopisz|dodaj jeszcze|and also|also add|and add) /.test(s)
  if(draft&&!append)return draftEdit(raw,p,now,draft,pl)
  const value=append?raw.slice(s.match(/^(?:i jeszcze|a jeszcze|dorzuc|dopisz|dodaj jeszcze|and also|also add) /)?.[0].length||4):raw
  const start=clean(value).replace(/^(?:jutro|pojutrze|dzis(?:iaj)?|tomorrow|today|day after tomorrow)[, ]+/,'')
  if(conversationOnly.test(start))return
  const loose=casual.test(start)
  if(/^(?:musze skonczyc|i need to complete|i want to finish|chcialbym (?:pojechac|poleciec))\b/.test(start)&&!sequence.test(value))return
  if(!append&&!command.test(start)&&!loose)return
  if(/\b(?:projekt|project|grup\w*|group|sesj[aei]|sessions?|blocks?|bloki|zakup\w*|shopping|cel|goal|daily|codziennie)\b/.test(s)&&!loose)return
  parts=value.split(sequence).map(x=>x.trim().replace(/^(?:i |a |and )/i,'')).filter(Boolean)
  if(!append&&!loose&&parts.length<2&&!/\b(?:albo|lub|or|jednak|actually|wlasciwie|godzine|kwadrans|poltorej|pol godziny|half an hour|an hour|dwie|trzy|cztery|two hours|three hours)\b/.test(s))return
  if(/\b(?:nie dodawaj|nie zapisuj|nie zapamietuj|do not|don.t|zamiast|instead|usun|delete|odwolaj|cancel)\b/.test(s))return stop(t('Które wpisy mam zostawić? Podaj je osobno.','Which entries should I keep? List them separately.'))
  parts=parts.map(x=>normalise(x,pl))
 }
 const reject=()=>stop(t('Nie jestem pewien wszystkich części. Podaj je osobno.','I’m unsure about part of this. Please split the request.'))
 if(!parts.length||parts.length>6)return reject()
 const items=[...draft?.items||[]]
 let memory=draft?.memory
 const today=dateKey(now)
 for(const [index,part] of parts.entries()){
  if(/^(?:zapamietaj|remember)\b/.test(clean(part))){
   const note=knowledge(part,p)?.change?.memory
   if(memory||!note)return reject()
   memory=note;continue
  }
  const either=part.match(/(?:o |at )?(\d\d?(?::\d\d)?) (?:albo|lub|or) (?:o |at )?(\d\d?(?::\d\d)?)/i)
  const ask=(line:string,choices?:string[]):Turn=>({pl,choices,missing:{draft,pl,index,parts:parts.map((x,k)=>k===index?line:x),choices},
   text:t('O której godzinie?','At what time?')+' '+part.replace(either?.[0]||'','').trim()})
  if(either)return ask(part.replace(either[0],'{time}'),either.slice(1))
  if(/\b(?:albo|lub|or)\b/.test(clean(part))||part.includes('{time}'))return reject()
  const last=items.at(-1)
  const inherited=last&&!day.test(clean(part))&&!dueDate(clean(part),today)&&!(/poniedzial|wtorek|srod[ae]|czwartek|piatek|sobot|niedziel|monday|tuesday|wednesday|thursday|friday|saturday|sunday/.test(clean(part)))
  const result=talk(part,p,now)
  if(result?.follow&&/^(?:przypomnij|remind|ustaw budzik|set (?:an )?alarm)/.test(clean(part)))return ask(part+' {time}')
  const change=result?.change
  if(change?.items?.length!==1||change.memory||change.project||change.budget||change.groups?.length||!compatible(change.items[0]))return reject()
  const item=change.items[0]
  if(last&&inherited)item.date=last.date
  if(!item.title||/\b(?:nie wiem|albo|czy moze|not sure|perhaps|zobaczymy)\b/.test(clean(item.title))||item.title.length>=160||item.time&&new Date(item.date+'T'+item.time)<=now)return reject()
  items.push(item)
 }
 if(!items.length||items.length>5)return reject()
 const clash=overlaps(p,items,today)
 const text=clash?t('Godziny się nakładają. Sprawdź szkic.','Times overlap. Check the draft.'):t('Sprawdź, czy dobrze Cię rozumiem.','Have I got that right?')
 return {pl,text,change:{...draft,items,...memory?{memory}:{}}}
}
