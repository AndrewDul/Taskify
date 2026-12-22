import {hasRule} from './feedback.ts'
import {billsDueSoon} from './bills.ts'
import {ordered,windowFor,blank,busyIntervals,dateKey,done,freeSlots,minutes,onDay,rank,shift,type Item,type Plan} from './planner.ts'
import {activeMemory,clean,eligible,preferredStart,preferredTime,sensitiveText} from './memory.ts'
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
// Count gaps directly. Generating one-minute tasks would add a rest after every minute.
export function freeMinutes(p:Plan,day:string,start:number,end=1260){
 let cursor=Math.max(480,start),total=0
 for(const interval of busyIntervals(p,day,p.rest||0)){
  if(interval.start>=end)break
  total+=Math.max(0,interval.start-cursor)
  cursor=Math.max(cursor,interval.end)
 }
 return total+Math.max(0,end-cursor)
}
export function overview(p:Plan,now=new Date()){
 const today=dateKey(now),start=now.getHours()*60+now.getMinutes()
 const all=onDay(p,today),left=all.filter(i=>!done(i,today))
 const next=busyIntervals(p,today).find(i=>i.start<1440&&i.end>start)?.item
 const deadlines=(p.projects||[]).filter(project=>project.due>=today&&project.due<=shift(today,7)&&
  p.items.some(i=>project.steps.includes(i.id)&&!done(i,i.date)))
 const late=start>=1260
 const free=freeMinutes(p,today,start,late?1440:1260)
 return {all,left,next,deadlines,free,late,evening:start>=17*60}
}
// A rough effort estimate for ordering, never a stored judgement about the user.
export function effort(i:Item){
 const text=clean(i.title+' '+i.notes)
 if(/\b(?:proste|latwe|lekkie|rutynowe|easy|light|routine)\b/.test(text))return 0
 if(/\b(?:trudne|wymaga skupienia|ciezkie|deep work|difficult|hard|exam|egzamin)\b/.test(text))return 2
 return i.duration>=60||i.kind==='Study'&&i.duration>=30?2:i.duration<=15?0:1
}
function order(p:Plan,day:string,pulse?:Pulse){
 const due=new Set(p.projects?.filter(x=>x.due<=day).flatMap(x=>x.steps))
 const goals=new Set(p.items.filter(i=>i.kind==='Goal'&&!i.private&&i.date<=shift(day,6)&&
  (i.objective||i.saved<i.value)&&!done(i,i.date)).flatMap(i=>i.links||[]))
 const target=pace(pulse)
 return (i:Item)=>(due.has(i.id)?-50:0)+(goals.has(i.id)?-4:0)+rank(i)*8+(target===10?effort(i)*10:target===45?-effort(i)*5:0)
}
// Keep the review local. Only a direct planning request can open a proposed schedule.
export function dayReview(raw:string,p:Plan,now=new Date(),current?:Pulse):(Reply&{pl:boolean})|undefined{
 const s=clean(raw.trim()).replace(/[.!?]+$/,'')
 const plan=/^(?:(?:pomoz mi |pomoz mi prosze )?ogarnac (?:dzisiaj|dzisiejszy dzien|dzien)|ogarnijmy (?:dzisiaj|dzien)|uloz mi plan dnia|help me (?:organise|organize|plan) (?:today|my day))$/.test(s)
 if(!plan&&!/^(?:jak wyglada moj dzien|co mam dzis na glowie|co jest dzis najwazniejsze|what does my day look like|what should i focus on today)$/.test(s))return
 const pl=!/^(?:help|what)/.test(s),t=(a:string,b:string)=>pl?a:b
 const today=dateKey(now),pulse=current??p.checkins?.findLast(c=>c.day===today)?.scores
 const energy=pace(pulse)
 const {free,late}=overview(p,now)
 const bills=billsDueSoon(p,today).filter(b=>!b.item.private)
 const tasks=p.items.filter(i=>eligible(i)&&!done(i,i.date)&&i.date<=today)
 const open=new Set(tasks.map(i=>i.id))
 const linked=p.items.filter(i=>i.kind==='Goal'&&!i.private&&!done(i,i.date)&&i.links?.some(key=>open.has(key)))
 const study=tasks.filter(i=>i.kind==='Study').reduce((n,i)=>n+i.duration,0)
 const lines=[t('Masz ','You have ')+free+t(' min wolnego czasu',' free minutes')+
  (late?t(' do północy.',' before midnight.'):t(' do 21:00.',' before 9 pm.')),
  t('Otwarte zadania do dziś','Open tasks due by today')+' · '+tasks.length]
 if(study)lines.push(t('W tym nauka','Study time included')+' · '+study+' min')
 if(linked.length)lines.push(t('Powiązane cele','Linked goals')+' · '+linked.length)
 if(bills.length)lines.push(t('Rachunki do opłacenia w ciągu tygodnia','Unpaid bills due within a week')+' · '+bills.length+' · '+t('najbliższy','next')+' '+bills[0].date)
 if(pulse&&energy===10)lines.push(t('Przy tej energii warto zacząć od 10 minut i zrobić przerwę.','With this energy level, try ten minutes and then take a break.'))
 const draft=plan?balancedDay(p,now,today,pl,pulse):undefined
 if(draft)lines.push(draft.text)
 else{
  const {item,minutes}=suggestTask(p,now,pulse)
  if(item&&minutes)lines.push(t('Na początek','Start with')+' · '+item.title+' · '+minutes+' min')
 }
 return {...draft,pl,text:lines.join('\n')}
}
export function suggestTask(p:Plan,now=new Date(),pulse?:Pulse,limit=pace(pulse)){
 const today=dateKey(now),start=now.getHours()*60+now.getMinutes()
 const available=Math.max(0,Math.min(limit,1440-start))
 const busy=busyIntervals(p,today)
 const remaining=busy.reduce((n,i)=>i.end<=start?n:Math.max(0,Math.min(n,i.start-start)),available)
 const finished=new Set(p.items.filter(i=>done(i,i.date)).map(i=>i.id))
 const candidates=p.items.filter(i=>eligible(i)&&(!i.after||finished.has(i.after))&&!done(i,i.date)&&i.date<=today&&
  (!i.time||i.date<today||minutes(i.time)+i.duration<=start))
 const priority=order(p,today,pulse)
 const score=(i:Item)=>(i.duration>remaining?100:0)+priority(i)+Math.min(i.duration,120)/30
 const item=candidates.sort((a,b)=>score(a)-score(b)||a.date.localeCompare(b.date))[0]
 return {item,minutes:remaining>0?Math.min(remaining,item?.duration||available):0,partial:!!item&&item.duration>remaining}
}
export function balancedDay(p:Plan,now:Date,day:string,pl:boolean,pulse?:Pulse):Reply{
 const today=dateKey(now)
 const t=(a:string,b:string)=>pl?a:b
 const priority=order(p,day,pulse)
 const notes=activeMemory(p,today)
 const queue=onDay(p,day).filter(i=>!i.time&&eligible(i)&&!done(i,day))
  .sort((a,b)=>priority(a)-priority(b))
 const limit=hasRule(notes,'single')?1:15
 const start=day===today?Math.max(480,Math.ceil((now.getHours()*60+now.getMinutes()+1)/5)*5):480
 const items:Item[]=[]
 const light=pace(pulse)===10
 let long=false
 for(const task of ordered(queue).slice(0,40)){
  const period=preferredTime(notes,task.kind==='Study'?'study':'work')
  const buffer=light||long||effort(task)===2?15:5
  const trial={...p,items:[...items,...p.items.filter(i=>!items.some(v=>v.id===i.id))]}
  const window=windowFor(trial.items,task,day,Math.max(p.rest||0,buffer))
  if(!window)continue
  const at=(from:number)=>freeSlots(trial,day,Math.max(from,start,window.start),Math.min(window.end,1260),task.duration,1,buffer)[0]
  const time=at(preferredStart(period))||at(480)
  if(!time)continue
  items.push({...task,time})
  long=effort(task)===2
  if(items.length===limit)break
 }
 if(!items.length)return {text:queue.length?t('Nie ma miejsca na cały blok z przerwą przed 21:00.','No whole block fits with a break before 9 pm.'):t('Brak elastycznych zadań bez godziny na ten dzień.','No flexible untimed tasks for that day.')}
 items.sort((a,b)=>a.time.localeCompare(b.time))
 const text=light?t('Zostawiam co najmniej 15 minut przerwy między zadaniami.','I’ve left at least 15 minutes between tasks.'):
 t('Uwzględniłem terminy, priorytety i przerwy.','I’ve allowed for deadlines, priorities and breaks.')
 const rest=queue.length-items.length
 const explanation=[
  t('Najpierw szukam czasu na zadania z terminem projektu i wysokim priorytetem.','I look for slots for project deadlines and high priorities first.'),
  light?t('Przy małej energii daję pierwszeństwo lżejszym zadaniom.','With low energy I favour lighter tasks.'):
  pace(pulse)===45?t('Przy większej energii daję pierwszeństwo pracy wymagającej skupienia.','With more energy I favour demanding work.'):t('Po trudniejszych zadaniach zostawiam więcej czasu na odpoczynek.','I leave extra time after demanding work.'),
  t('Uwzględniam zajęte godziny. Kolejność w szkicu zależy od wolnych miejsc.','I leave existing bookings alone. The available gaps determine the final order.')
 ].join(' ')
 return {explanation,text:text+(rest?t(' Poza szkicem · ',' Left out of the draft · ')+rest:'')+t(' Zapisać?',' Save?'),change:{items}}
}

// Split only newly requested work. Existing tasks keep their identities and full lengths.
export function focusPlan(raw:string,p:Plan,now:Date,pulse?:Pulse):Reply|undefined{
 const s=clean(raw).replace(/[?!.]+$/,'')
 const pl=!/^(?:plan|schedule|i have|i.m|i can|low energy)/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const today=dateKey(now),tomorrow=/\b(?:jutro|tomorrow)\b/.test(s)
 const day=tomorrow?shift(today,1):today
 const low=/^(?:mam malo energii|mam malo sil|trudno mi sie skupic|nie moge sie skupic|jestem zmeczon[ay]|i have low energy|i.m tired|i can.t focus|low energy)[, ]+/.exec(s)
 const high=/^(?:mam duzo energii|i have lots of energy)[, ]+/.exec(s)
 const current=tomorrow?undefined:low?{energy:2}:high?{energy:9}:pulse
 const text=s.slice(low?.[0].length||high?.[0].length||0)
 if(/^(?:uloz|zaplanuj|rozplanuj|plan|schedule) (?:mi |moj |my )?(?:dzien|day|jutro|tomorrow|dzis|today)(?: z przerwami| with breaks| wedlug energii)?$/.test(text))
  return balancedDay(p,now,day,pl,current)
 const m=text.match(/^(?:zaplanuj|rozloz|plan|schedule) (\d+) min\w* (?:nauki|pracy nad|study|work on) (.+?)(?: (?:jutro|tomorrow|dzis|today))? (?:z przerwami|with breaks)(?: (?:po|of) (\d+) min\w*)?$/)
 if(!m||sensitiveText(m[2]))return
 const total=+m[1],block=pace(current),gap=Math.max(p.rest||0,Number(m[3]??(block===10?10:5)))
 const offset=s.length-text.length+text.match(/^.*? min\w* (?:nauki|pracy nad|study|work on) /)![0].length
 const subject=raw.slice(offset,offset+m[2].length)
 if(!total||total>block*15||!gap||gap>60||subject.length>120||/\d+[:.]\d+|\b(?:od|from|at|o) \d+/.test(m[2]))
  return {text:t('Podaj krótszy temat, do 15 bloków i od 1 do 60 minut przerwy.','Use a short subject, up to 15 blocks and breaks of 1 to 60 minutes.')}
 const study=/ min\w* (?:nauki|study) /.test(text)
 const period=preferredTime(activeMemory(p,today),study?'study':'work')
 const items:Item[]=[]
 let cursor=Math.max(preferredStart(period),tomorrow?0:now.getHours()*60+now.getMinutes()+1)
 for(let left=total;left>0;left-=block){
  const duration=Math.min(block,left)
  const time=freeSlots(p,day,cursor,1260,duration,1,gap)[0]
  if(!time)return {text:t('Nie zmieszczę całości z przerwami do 21:00. Spróbuj krótszej sesji.','The full session with breaks won’t fit before 9 pm. Try a shorter session.')}
  const title=subject+' · '+(items.length+1)+'/'+Math.ceil(total/block)
  items.push({...blank(study?'Study':'Task',day,study?'University':'Work'),title,time,duration})
  cursor=minutes(time)+duration+gap
 }
 return {text:total+t(' min pracy. Bloki do ',' minutes of work. Blocks up to ')+block+t(' min, przerwy po ',' min, breaks of ')+gap+' min.',change:{items}}
}

export function replan(p:Plan,now=new Date(),delay=0,pl=false):Reply{
 const today=dateKey(now),minute=now.getHours()*60+now.getMinutes()
 const from=Math.max(480,Math.ceil((minute+delay+1)/5)*5)
 const tasks=p.items.filter(i=>eligible(i)&&!done(i,today)&&i.date===today&&(!i.time||minutes(i.time)<from))
  .sort((a,b)=>rank(a)-rank(b)||a.time.localeCompare(b.time)).slice(0,15)
 const items:Item[]=[]
 for(const task of ordered(tasks)){
  const trial={...p,items:[...p.items.filter(i=>i!==task&&!items.some(done=>done.id===i.id)),...items]}
  const window=windowFor(trial.items,task,today,Math.max(p.rest||0,5))
  if(!window)continue
  const slot=freeSlots(trial,today,Math.max(from,window.start),Math.min(1260,window.end),task.duration,1,5)[0]
  if(slot)items.push({...task,time:slot})
 }
 const kept=tasks.length-items.length
 if(!items.length)return {text:pl?'Nie znalazłem zadań, które mogę przenieść przed 21:00.':'No flexible tasks fit before 9 pm.'}
 return {text:(pl?'Proponuję nowy plan. Spotkania i przypomnienia cykliczne zostają na miejscu.':'Here is a revised plan. Meetings and recurring reminders stay in place.')+
 (kept?(pl?' Bez nowego terminu: ':' No new slot for ')+kept:''),change:{items}}
}
export function dayCommand(raw:string,p:Plan,now:Date,pulse?:Pulse):Reply|null{
 const plan=focusPlan(raw,p,now,pulse)
 if(plan)return plan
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
  const {all,left,free,late}=overview(p,now)
  const titles=left.filter(i=>!i.private&&i.kind!=='Medication').slice(0,4).map(i=>[i.time,i.title].filter(Boolean).join(' '))
  return {text:[(pl?'Ukończone ':'Completed ')+(all.length-left.length)+' / '+all.length,
   free+(late?(pl?' min wolnych do północy':' min free before midnight'):(pl?' min wolnych do 21:00':' min free before 9 pm')),...titles].join('\n')}
 }
 return null
}
