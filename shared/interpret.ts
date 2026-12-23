import * as z from 'zod/mini'
import {clean,sensitiveText,withoutMemory} from './memory.ts'
import {hours,marker,windowMinutes,normalise,workDate,rhythm,pause} from './calendar-words.ts'
import {build,type Agenda} from './agenda.ts'
import {dateKey,type Plan,type Pulse} from './planner.ts'
import {dueDate} from './organiser.ts'
import {readTiming} from './timing.ts'
import {overlaps} from './schedule.ts'

// The model may quote a request. It has no vocabulary for saving, deleting,
// changing accounts, editing memory or calling arbitrary tools.
const literal=z.string().check(z.maxLength(128))
export const extraction=z.strictObject({
 entries:z.array(z.strictObject({
  kind:z.enum(['task','study','availability','deadline','unclear']),
  title:literal,day:literal,range:literal,duration:literal
 })).check(z.minLength(1),z.maxLength(60))
})
export type Extraction=z.infer<typeof extraction>
const blocked=/\b(?:nie moge|nie jestem|nie mam czasu|zajet\w*|oprocz|z wyjatkiem|busy|except|unavailable|cannot|can.t|not free|not available|don.t|do not|nie (?:dodawaj|planuj|zapisuj)|delete|remove|usun|skasuj|forget|remember|zapamietaj|zapomnij|przenies|przesun|zalegl\w*|overdue|reschedule|move|cancel|odwolaj|alarm|remind\w*|przypomn\w*|budget|budzet|koszt\w*|paid|spent|kupilem|daily|codziennie|every week|co tydzien)\b/
export function canInterpret(input:string){
 const s=clean(input)
 return input.length<=16000&&!sensitiveText(input)&&!withoutMemory(input)&&!blocked.test(s)&&
  !/https?:|@|[{}]/.test(s)&&!!s.match(marker)&&
  /\b(?:rozpis\w*|zorganiz\w*|zaplan\w*|organiz\w*|ogarn\w*|plan\w*|uloz\w*|pomoz\w*|chc\w*|musz\w*|potrzeb\w*|zdaz\w*|zmies\w*|wcis\w*|moge|dam rade|mam czas|fit|arrange|free|need|schedule|help|want|squeeze|organise|organize)\b/.test(s)
}
export function needsInterpretation(input:string){
 return canInterpret(input)&&(input.length>900||hours.test(clean(input))||input.length>65&&/[,;]|\b(?:and|oraz|potem|then)\b/i.test(input))
}
function requireMatch(value:unknown):asserts value{
 if(!value)throw Error('Incomplete or ungrounded plan')
}
const norm=(s:string)=>clean(s).trim().replace(/\s+/g,' ')
export function interpretPlan(input:string,data:unknown,p:Plan,now=new Date(),pulse?:Pulse){
 requireMatch(canInterpret(input))
 const {entries}=extraction.parse(data)
 const today=dateKey(now),{s}=normalise(input)
 const pl=/\b(?:jutro|pojutrze|dzis|musze|mam|moge|od|potrzebuje|pomoz)\b/.test(s)
 const agenda:Agenda={pl,windows:{},tasks:[],deadlines:[],...pause.test(s)?rhythm(s):{block:60,rest:10}}
 const source=norm(input)
 const available=[...s.matchAll(new RegExp(hours,'g'))]
 const used=new Set<string>()
 const days=new Map<string,string>()
 let last=today
 for(const mark of s.matchAll(marker)){
  const relative=/kolejn|nastepn|following|next/.test(mark[0])
  const date=workDate(mark[0],today,relative?last:today)
  const label=mark[0].replace(/^(?:w |we |on |the )/,'')
  requireMatch(!days.has(label)||days.get(label)===date)
  days.set(label,date)
  last=date
 }
 const seen=new Set<string>()
 for(const row of entries){
  requireMatch(row.kind!=='unclear')
  const key=norm(row.day).replace(/^(?:w |we |on |the )/,'')
  const date=days.get(key)??(source.includes(key)?dueDate(key,today):undefined)
  requireMatch(date&&date>=today&&key)
  const range=norm(row.range)
  if(range){
   const parsed=range.match(hours)
   requireMatch(parsed&&parsed[0]===range)
   const bounds=windowMinutes(parsed)
   const m=available.find(x=>windowMinutes(x).start===bounds.start&&windowMinutes(x).end===bounds.end)
   requireMatch(m)
   const w=windowMinutes(m)
   requireMatch(w.start<w.end)
   if(!(agenda.windows[date]||=[]).some(old=>old.start===w.start&&old.end===w.end))agenda.windows[date].push(w)
   used.add(m[0])
  }
  if(row.kind==='availability'){requireMatch(range&&!row.title&&!row.duration);continue}
  if(row.kind==='deadline'&&!row.title&&!row.duration&&!range&&days.has(key)&&!/(?:exam|termin|deadline|egzamin|zaliczen|due|assesment|assessment)/.test(source))continue
  const literalTitle=row.title.trim().replace(/^(?:wcisn[aą][cć]|zmie[sś]ci[cć]|squeeze in|fit in)\s+/iu,'')
  const name=norm(literalTitle)
  const title=input.trim().replace(/\s+/g,' ').slice(source.indexOf(name),source.indexOf(name)+name.length)
  requireMatch(name&&norm(title)===name&&source.includes(name)&&!sensitiveText(title)&&!hours.test(name)&&!/[\n\r]|https?:/.test(title))
  const id=date+' '+name
  requireMatch(!seen.has(id))
  seen.add(id)
  let duration:number|undefined
  if(row.duration){
   requireMatch(source.includes(norm(row.duration)))
   const timing=readTiming(row.duration,date,pl)
   requireMatch(!('error' in timing)&&!timing.time&&timing.duration&&!timing.text.trim())
   duration=timing.duration
  }
  const study=row.kind==='study'&&/\b(?:learn\w*|study\w*|revision|nauk\w*|ucz\w*|powtork\w*|exam\w*|egzamin\w*)\b/.test(source)
  if(row.kind==='deadline')requireMatch(/\b(?:deadline|exam\w*|termin\w*|oddani\w*|egzamin\w*|zaliczen\w*|due|assess?ment\w*)\b/.test(source))
  if(row.kind==='deadline')agenda.deadlines.push({name:title,dates:[date],study:false,duration})
  else agenda.tasks.push({name:title,date,study,duration})
 }
 requireMatch(agenda.tasks.length+agenda.deadlines.length>0)
 requireMatch(available.every(m=>used.has(m[0])))
 const quoted=norm(entries.map(row=>[row.title,row.day,row.range,row.duration].join(' ')).join(' '))
 const timed=pause.test(s)?s.replace(/\b(?:co|every|after|po|na|for) \d+ (?:min\w*|godzin\w*|hours?)\b/g,''):s
 requireMatch((timed.match(/\d+/g)||[]).every(n=>quoted.match(/\d+/g)?.includes(n)))
 for(const date of days.values())requireMatch(agenda.windows[date]||agenda.tasks.some(t=>t.date===date)||agenda.deadlines.some(d=>d.dates.includes(date)))
 const outcome=build(agenda,p,now,pulse)
 if(outcome.change?.items)requireMatch(!overlaps(p,outcome.change.items,today))
 return outcome
}
