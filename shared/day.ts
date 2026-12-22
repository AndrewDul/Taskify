import {busyIntervals,dateKey,done,freeSlots,minutes,onDay,rank,shift,type Item,type Plan} from './planner.ts'
import {clean,eligible} from './memory.ts'
import type {Reply} from './tasky.ts'

import type {Pulse} from './planner.ts'
export type {Pulse}
export function pace(pulse?:Pulse){
 if(!pulse)return 25
 const strain=Math.max(pulse.tired||0,pulse.frustrated||0,pulse.angry||0,pulse.irritated||0,pulse.sad||0)
 if(strain>=7||Math.min(pulse.energy??10,pulse.sleep??10,pulse.rest??10,pulse.mood??10)<=3)return 10
 const sample=[pulse.energy,pulse.drive,pulse.mood,pulse.sleep,pulse.rest].filter((n):n is number=>n!==undefined)
 if(!sample.length)return 25
 const score=sample.reduce((a,b)=>a+b,0)/sample.length
 return score<4?10:score>=7&&pulse.energy!==undefined&&strain<5?45:25
}
export function overview(p:Plan,now=new Date()){
 const today=dateKey(now),start=now.getHours()*60+now.getMinutes()
 const all=onDay(p,today),left=all.filter(i=>!done(i,today))
 const next=busyIntervals(p,today).find(i=>i.start<1440&&i.end>start)?.item
 const deadlines=(p.projects||[]).filter(project=>project.due>=today&&project.due<=shift(today,7)&&
  p.items.some(i=>project.steps.includes(i.id)&&!done(i,i.date)))
 const free=freeSlots(p,today,Math.max(480,start),1260,1,780,0).length
 return {all,left,next,deadlines,free,evening:start>=17*60}
}
export function suggestTask(p:Plan,now=new Date(),pulse?:Pulse,limit=pace(pulse)){
 const today=dateKey(now),start=now.getHours()*60+now.getMinutes()
 const available=Math.max(0,Math.min(limit,1440-start))
 const busy=busyIntervals(p,today)
 const remaining=busy.reduce((n,i)=>i.end<=start?n:Math.max(0,Math.min(n,i.start-start)),available)
 const candidates=p.items.filter(i=>eligible(i)&&!done(i,i.date)&&i.date<=today&&
  (!i.time||i.date<today||minutes(i.time)+i.duration<=start))
 const score=(i:Item)=>(i.duration>remaining?100:0)+rank(i)*8+Math.min(i.duration,120)/30
 const item=candidates.sort((a,b)=>score(a)-score(b)||a.date.localeCompare(b.date))[0]
 return {item,minutes:remaining>0?Math.min(remaining,item?.duration||available):0,partial:!!item&&item.duration>remaining}
}
export function replan(p:Plan,now=new Date(),delay=0,pl=false):Reply{
 const today=dateKey(now),minute=now.getHours()*60+now.getMinutes()
 const from=Math.max(480,Math.ceil((minute+delay+1)/5)*5)
 const tasks=p.items.filter(i=>eligible(i)&&!done(i,today)&&i.date===today&&(!i.time||minutes(i.time)<from))
  .sort((a,b)=>rank(a)-rank(b)||a.time.localeCompare(b.time)).slice(0,15)
 const items:Item[]=[]
 for(const task of tasks){
  const trial={...p,items:[...p.items.filter(i=>i!==task&&!items.some(done=>done.id===i.id)),...items]}
  const slot=freeSlots(trial,today,from,1260,task.duration,1,5)[0]
  if(slot)items.push({...task,time:slot})
 }
 const kept=tasks.length-items.length
 if(!items.length)return {text:pl?'Nie znalazłem zadań, które mogę przenieść przed 21:00.':'No flexible tasks fit before 9 pm.'}
 return {text:(pl?'Proponuję nowy plan. Spotkania i przypomnienia cykliczne zostają na miejscu.':'Here is a revised plan. Meetings and recurring reminders stay in place.')+
 (kept?(pl?' Bez nowego terminu: ':' No new slot for ')+kept:''),change:{items}}
}
export function dayCommand(raw:string,p:Plan,now:Date,pulse?:Pulse):Reply|null{
 const s=clean(raw),pl=/mam|minut spoznienia|spozni|co moge|przeplanuj|podsumuj|moj dzien|od czego|priorytet|zaczac|opoznieni|dzien/.test(s)
 const delay=s.match(/(\d{1,3})\s*min/)
 if(/replan|reschedule my day|running late|running \d+ min|minutes? (?:late|behind)|przeplanuj|przeloz moj dzien|spozni|mam .*opoznieni|opoznieni[eau] (?:o )?\d+/.test(s)){
  return replan(p,now,Math.min(720,Number(delay?.[1]||0)),pl)
 }
 if(/^(?:mam|i have|i've got|i only have) (?:tylko |only )?\d+ min|^help me prioritise|^od czego zaczac|^what can i do now|^co moge teraz zrobic/.test(s)){
  const limit=delay?Math.min(Number(delay[1]),pulse?pace(pulse):1440):pace(pulse)
  const {item,minutes,partial}=suggestTask(p,now,pulse,limit)
  if(!item||!minutes)return {text:pl?'Teraz nie ma wolnego zadania na ten czas.':'There is no flexible task for this gap.'}
  return {text:(partial?(pl?'Zacznij od małego kroku. ':'Start with a small step. '):'')+item.title+' · '+minutes+' min'}
 }
 if(/^(morning briefing|evening review|daily briefing|podsumuj dzien|poranny plan|podsumowanie dnia)/.test(s)){
  const {all,left,free}=overview(p,now)
  const titles=left.filter(i=>!i.private&&i.kind!=='Medication').slice(0,4).map(i=>[i.time,i.title].filter(Boolean).join(' '))
  return {text:[(pl?'Ukończone ':'Completed ')+(all.length-left.length)+' / '+all.length,
   free+(pl?' min wolnych do 21:00':' min free before 9 pm'),...titles].join('\n')}
 }
 return null
}
