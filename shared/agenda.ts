import {busyIntervals,blank,clock,dateKey,minutes,shift,type Item,type Plan,type Pulse} from './planner.ts'
import {clean,sensitiveText} from './memory.ts'
import {dueDate} from './organiser.ts'
import {pace} from './day.ts'
import {marker,hours,pause,study,trim,workDate,normalise,windowMinutes,rhythm} from './calendar-words.ts'
import {readTiming} from './timing.ts'
import type {Reply} from './tasky.ts'

type Window={start:number,end:number}
type Deadline={name:string,dates:string[],duration?:number,study:boolean,time?:string}
type Assignment={date:string,slot?:number,name:string,study:boolean,duration?:number}
export type Agenda={
 pl:boolean,windows:Record<string,Window[]>,tasks:Assignment[],deadlines:Deadline[],block:number,rest:number
}
type Result=Reply&{pl:boolean,agenda?:Agenda}
const englishMonth='january|february|march|april|may|june|july|august|september|october|november|december'
const month='stycznia|lutego|marca|kwietnia|maja|czerwca|lipca|sierpnia|wrzesnia|pazdziernika|listopada|grudnia|'+englishMonth
const calendarDate=new RegExp('\\b(?:\\d{4}-\\d\\d-\\d\\d|\\d{1,2}[./]\\d{1,2}[./]\\d{4}|\\d{1,2}(?:st|nd|rd|th)? (?:'+month+')(?: \\d{4})?|(?:'+englishMonth+') \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?)\\b','g')
const event=/\b(?:egzamin\w*|zaliczeni\w*|kolokwium|termin\w*|oddani[ae]|deadline|assess?ment\w*|exams?|test|submission|due)\b/
const school=/\b(?:egzamin\w*|zaliczeni\w*|kolokwium|assess?ment\w*|exams?|test)\b/
const command=/\b(?:plan\w*|zaplanu\w*|zaplanowa\w*|rozplanu\w*|rozpis\w*|rozloz\w*|uloz\w*|ogarn\w*|pomoz\w*|zorganiz\w*|organiz\w*|chce|musze|mam czas|schedule|help|fit|need|available|free)\b/
const join=/^(?:a nie|nie|lub|albo|czy|badz|or|not|rather than|actually|instead|correction|poprawka|jednak|wlasciwie)(?: jednak)?$/
const correction=/\b(?:jednak|poprawka|wlasciwie|instead|actually|correction)\b/
const ranges=(s:string)=>[...s.matchAll(new RegExp(hours,'g'))]
const tidy=(s:string)=>trim(s).replace(/^(?:(?:a|i|oraz|potem|a potem|and|then|also|plus|but|ale|tylko|mam|chce|musze|moge|mam czas|mam wolne|zaplanuj|zaplanuj mi|rozplanuj|please|plan|schedule|need to|have|i'm|i am|free|available|to|my|the)\s+)+/iu,'').replace(/\s+(?:i|oraz|a|and|then|ale|but|on|w|we|do|na|by|due|due on|at|jest|is|mam|mam czas|mam wolne|moge|mogę|od|między|miedzy|from|between|tylko|only|until|and then)$/iu,'').trim()
const cleanDate=(raw:string,today:string)=>{
 const s=raw.replace(/(\d)(?:st|nd|rd|th)\b/g,'$1').replace(/([a-z]+) (\d\d?),?(?= |$)/,'$2 $1')
 return dueDate(s,today)||''
}
const fmt=(day:string,pl:boolean)=>new Date(day+'T12:00').toLocaleDateString(pl?'pl-PL':'en-GB',{day:'numeric',month:'long'})
const dayLabel=(day:string,pl:boolean)=>new Date(day+'T12:00').toLocaleDateString(pl?'pl-PL':'en-GB',{weekday:'short',day:'numeric',month:'short'})

function describe(raw:string,today:string,pl:boolean){
 const timing=readTiming(raw,today,pl)
 if('error' in timing||timing.time)return
 const name=tidy(timing.text)
 if(!name||name.length>128||/\b(?:o|at)\s*\d/.test(clean(name)))return
 return {name,duration:timing.duration,study:school.test(clean(name))||study.test(clean(name))}
}

function clarify(a:Agenda,text:string,choices?:string[]):Result{
 return {pl:a.pl,text,choices,agenda:a}
}

export function readDays(raw:string,today:string,pl:boolean){
 const {s,slice}=normalise(raw)
 const marks=[...s.matchAll(marker)]
 const windows:Record<string,Window[]>={},tasks:Assignment[]=[]
 let date=today
 for(const [i,m] of marks.entries()){
  const relative=/kolejn|nastepn|following|next/.test(m[0])
  date=workDate(m[0],today,relative?date:today)
  const from=m.index+m[0].length
  const to=marks[i+1]?.index??s.length
  const body=s.slice(from,to)
  const intervals=ranges(body)
  const parts:string[]=[]
  let cursor=0
  for(const range of intervals){
   const {start,end}=windowMinutes(range)
   if(!(end>start))return {problem:dayLabel(date,pl)}
   const windowsForDate=windows[date]??=[]
   windowsForDate.push({start,end})
   parts.push(slice(from+cursor,from+range.index))
   cursor=range.index+range[0].length
  }
  parts.push(slice(from+cursor,to))
  const text=trim(parts.join(' ')).replace(/\s+/g,' ')
  const left=clean(text)
  if(/^(?:mam (?:czas|wolne)|wolne|bez pracy|odpoczywam|nic|nie moge|nie mam czasu|day off|off|unavailable|busy|free|i.m free|available|only|tylko)?(?:[ ,]*(?:i|a|and|but|oraz|ale))?$/.test(left)){
   if(!intervals.length&&/odpoczywam|nic|nie moge|nie mam czasu|day off|off|unavailable|busy|bez pracy/.test(left))windows[date]=[]
   continue
  }
  const groups=parts.map(part=>part.replace(/\b(?:wolne mam|mam czas|jestem dost[eę]pn[ay]|i am free|i'm available|availability|i have time)\b/gi,' ')
   .split(/[;,]|\s+(?:oraz|and then|a potem)\s+/i).map(tidy)
   .filter(name=>name&&!/^(?:a|i|oraz|potem|mam czas|czas|moge|only|and|then|free|available|i.m free|i am free|tylko|mam wolne|jestem woln[ay])$/.test(clean(name))))
  const paired=intervals.length>1&&groups.filter(g=>g.length).length===intervals.length
  for(const [j,names] of groups.entries()){
   for(const name of names){
    const task=describe(name,today,pl)
    if(!task)return {problem:dayLabel(date,pl)}
    const slot=paired?(windows[date].length-intervals.length)+j-(groups[0].length?0:1):undefined
    tasks.push({date,slot,...task})
   }
  }
 }
 return {windows,tasks}
}

function requestedTime(s:string){
 const time=s.match(/^[, ]*(?:o|at|by)\s+(\d{1,2})(?::(\d\d))?\s*(am|pm)?\b/)
 if(!time)return
 let h=+time[1]
 if(time[3])h=h%12+(time[3]==='pm'?12:0)
 return {length:time[0].length,time:h>23||Number(time[2])>59||time[3]&&(+time[1]>12||+time[1]<1)?'':clock(h*60+Number(time[2]||0))}
}

// A new label starts a separate deadline. Bare alternatives stay attached to one label.
function readDeadlines(raw:string,today:string,pl:boolean){
 const {s,slice}=normalise(raw)
 const dates=[...s.matchAll(calendarDate)]
 const sections:Deadline[]=[]
 const consumed:[number,number][]=[]
 let cursor=0
 for(const [i,m] of dates.entries()){
  const end=m.index+m[0].length
  const time=requestedTime(s.slice(end))
  if(time?.time==='')return
  const date=cleanDate(m[0],today)
  const between=trim(s.slice(cursor,m.index))
  const previous=sections.at(-1)
  if(previous&&join.test(between)){
   if(correction.test(between))previous.dates=[date]
   else if(!previous.dates.includes(date))previous.dates.push(date)
   if(time)previous.time=time.time
   cursor=end+(time?.length||0)
   consumed.at(-1)![1]=cursor
   continue
  }
  const prefix=s.slice(cursor,m.index)
  const separators=[...prefix.matchAll(/[.,;!?\n]|\b(?:a do tego|do tego|poza tym|jeszcze|oraz|i|a|and|plus|also|mam|i have|bo mam|then)\s+(?=(?:mam |an? |the |my )?(?:egzamin|zaliczenie|kolokwium|termin|oddanie|deadline|assessment|exam|test|submission))/g)]
  let start=cursor+(separators.at(-1)?.index??-1)+1
  const last=separators.at(-1)
  if(last)start=cursor+last.index+last[0].length
  const token=s.slice(start,m.index)
  const head=token.search(event)
  if(head>0&&token.slice(0,head).match(marker))start+=head
  const lead=s.slice(start,m.index).match(/^(?:[\s,:-]|(?:zaplanuj(?: mi)?|prosze|rozplanuj|pomoz mi(?: zaplanowac)?|mam|musze|chce|i have|please|schedule|plan|help me plan|i need|my|i|oraz|a|an|the|and|plus|also)\b\s*)+/)
  start+=lead?.[0].length||0
  const label=trim(slice(start,m.index)).replace(/(?:^|\s+)(?:do|na|by|due|due on|on|is|is on|jest|mam|termin|deadline)$/i,'').trim()
  const info=describe(label||((i===0||previous)&&dates.length===1?(pl?'Zaliczenie':'Assessment'):''),today,pl)
  if(!info)return
  const same=sections.find(d=>clean(d.name)===clean(info.name))
  if(same){
   if(!same.dates.includes(date))same.dates.push(date)
  }else sections.push({...info,dates:[date],time:time?.time})
  cursor=end+(time?.length||0)
  consumed.push([start,cursor])
 }
 let rest='',at=0
 for(const [start,end] of consumed){
  rest+=slice(at,start)+' '
  at=end
 }
 return {deadlines:sections,rest:rest+slice(at,s.length)}
}

// Reserve dated tasks first. Undated preparation uses the earliest deadline first.
// Every interval, including those after midnight, is checked against the live calendar.
export function build(a:Agenda,p:Plan,now:Date,pulse?:Pulse):Result{
 const {pl,windows,deadlines,tasks}=a
 const t=(x:string,y:string)=>pl?x:y
 const today=dateKey(now)
 const pending=deadlines.find(d=>d.dates.length!==1||!d.dates[0]||d.dates[0]<today)
 if(pending){
  const valid=pending.dates.filter(d=>d>=today)
  return clarify(a,t('Doprecyzujmy termin dla „','Which date should I use for “')+pending.name+t('”. ','”? ')+
   (valid.length>1?valid.map(d=>fmt(d,pl)).join(t(' czy ',' or '))+'?':t('Podaj dzień i miesiąc.','Please give the day and month.')),valid.length>1?valid:undefined)
 }
 const days=Object.keys(windows).sort()
 if(days.length>60||tasks.length+deadlines.length>80||days.some(d=>d>shift(today,60)||d<today))return {pl,text:t('Podzielmy ten plan na krótsze okresy obejmujące najbliższe 60 dni.','Let’s split this plan into shorter periods within the next 60 days.')}
 if(!days.length)return clarify(a,t('W które dni i w jakich godzinach masz czas? Możesz napisać „jutro 9–12, pojutrze 15–18”.','When are you free? Try “tomorrow 9–12, the following day 15–18”.'))
 const missing=tasks.find(task=>!windows[task.date]?.length)
 if(missing)return clarify(a,dayLabel(missing.date,pl)+t(' · Kiedy masz czas na „',' · When are you free for “')+missing.name+t('”?','”?'))
 const events:Item[]=[]
 for(const d of deadlines){
  const date=d.dates[0],label=d.study?t('Zaliczenie','Assessment'):t('Termin','Deadline')
  const title=event.test(clean(d.name))?d.name:label+' · '+d.name
  const item={...blank('Event',date,d.study?'University':'Work'),title,time:d.time||''}
  if(item.time){
   const m=minutes(item.time)
   if(date===today&&m<=now.getHours()*60+now.getMinutes()||busyIntervals({...p,items:p.items.concat(events)},date).some(b=>m<b.end&&m+item.duration>b.start))
    return clarify(a,t('Termin jest zajęty lub minął. Podaj nową datę dla ','That time is past or occupied. Give a new date for ')+d.name+'.')
  }
  events.push(item)
 }
 const rest=Math.max(p.rest||0,a.rest)
 const block=pace(pulse)===10?Math.min(a.block,25):a.block
 if(rest<1||rest>120||block<5||block>240)return clarify(a,t('Podaj długość pracy i przerwy w minutach.','Give the work and break times in minutes.'))
 const sorted=days.flatMap(date=>windows[date].map((w,slot)=>({...w,date,slot}))).sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start)
 const items:Item[]=[]
 const base={...p,items:p.items.concat(events)}
 const blocked=new Map(days.map(d=>[d,busyIntervals(base,d,rest)]))
 const summaries=new Map<string,number>()
 const jobs=tasks.map(task=>({...task,by:''}))
 for(const d of deadlines.slice().sort((x,y)=>x.dates[0].localeCompare(y.dates[0]))){
  if(!d.duration&&tasks.length)continue
  jobs.push({date:'',name:d.name,by:d.dates[0],duration:d.duration,study:d.study})
 }
 for(const job of jobs){
  let left=job.duration||block
  let count=0
  for(const win of sorted){
   const date=win.date
   if(job.date&&date!==job.date||job.slot!==undefined&&win.slot!==job.slot||job.by&&date>=job.by)continue
   let cursor=Math.max(win.start,date===today?now.getHours()*60+now.getMinutes()+1:0)
   const prior=busyIntervals({...p,items},date,rest)
   const stop=job.by&&shift(date,1)===job.by?Math.min(win.end,1440):win.end
   for(const b of [...blocked.get(date)!,...prior,{start:stop,end:stop}].sort((a,b)=>a.start-b.start)){
    const until=Math.min(b.start,stop)
    while(left>0&&cursor<until){
     const duration=Math.min(block,left,until-cursor)
     if(duration<Math.min(left,block,15))break
     const day=shift(date,Math.floor(cursor/1440))
     const task=blank(job.study?'Study':'Task',day,job.study?'University':'Work')
     const title=(job.by?t('Przygotowanie · ','Prepare · '):'')+job.name
     items.push({...task,title:title+(++count>1?' · '+count:''),duration,time:clock(cursor)})
     if(items.length>80)return {pl,text:t('Plan przekracza 80 bloków. Podzielmy go na tygodnie.','That needs over 80 sessions. Let’s plan one week at a time.')}
     summaries.set(day,(summaries.get(day)||0)+duration)
     left-=duration
     cursor+=duration+rest
    }
    cursor=Math.max(cursor,b.end)
    if(!left||cursor>=stop)break
   }
   if(!left)break
  }
  if(left){
   const when=job.by?t(' przed ',' before ')+fmt(job.by,pl):' · '+fmt(job.date,pl)
   return clarify(a,t('Brakuje ','I still need ')+left+t(' min na „',' minutes for “')+job.name+'”'+when+'. '+t('W jakich jeszcze godzinach możesz pracować?','What other hours work for you?'))
  }
 }
 if(!items.length&&!events.length)return clarify(a,t('Znam godziny. Co chcesz wtedy zrobić?','I have the hours. What should we fit in?'))
 items.sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time))
 const daily=[...summaries].sort().map(([day,n])=>dayLabel(day,pl)+' · '+n+' min')
 const due=events.map(i=>i.title+' · '+fmt(i.date,pl)+(i.time?' '+i.time:''))
 const text=[t('Tak możesz rozłożyć pracę.','Here’s how you could split the work.'),daily.join(', '),
  t('Między blokami masz co najmniej ','I left at least ')+rest+t(' min przerwy.',' minutes between sessions.'),...due,
  t('Zapisujemy czy coś przesunąć?','Shall we save this or move something?')].filter(Boolean).join('\n')
 return {pl,text,agenda:a,change:{items:items.concat(events)}}
}

function update(a:Agenda,raw:string,p:Plan,now:Date,pulse?:Pulse):Result|undefined{
 const today=dateKey(now),s=clean(raw),pl=a.pl
 const t=(x:string,y:string)=>pl?x:y
 if(sensitiveText(raw)||/^(?:anuluj|cancel|nie|no|stop|nowy temat|new topic)[.!? ]*$/.test(s))return
 const date=s.match(calendarDate)?.[0]
 const pending=a.deadlines.filter(d=>d.dates.length>1||!d.dates[0]||d.dates[0]<today)
 if(date&&(/\b(?:zapamietaj|przypomnij|wydalem|kupilem|remember|remind|bought|paid|spent)\b/.test(s)||s.endsWith('?')||s.match(calendarDate)!.length>1))
  return clarify(a,t('Czy chcesz zmienić termin w szkicu? Podaj jego nazwę i jedną datę.','Do you want to change a deadline in this draft? Give its name and one date.'))
 if(date||/^\d\d?[.!]?$/.test(s)){
  const words=new Set(s.split(/\W+/))
  const named=a.deadlines.filter(d=>clean(d.name).split(/\W+/).some(word=>word.length>=3&&words.has(word)&&(!event.test(word)||words.has(clean(d.name)))))
  const bare=date&&/^(?:(?:to|na|przyjmij|wybieram|wez|use|choose|jednak|actually|zmien|przesun|move|change|poprawka|instead)\s+)*$/.test(s.slice(0,s.indexOf(date)).trimStart())
  const target=named.length===1?named[0]:!named.length&&(!date||bare)?(pending.length===1?pending[0]:a.deadlines.length===1?a.deadlines[0]:undefined):undefined
  if(!target)return clarify(a,t('Który termin zmienić? ','Which deadline should I change? ')+a.deadlines.map(d=>d.name).join(', '))
  const choices=target.dates.filter(d=>d&&+d.slice(-2)===parseInt(s))
  const value=date?cleanDate(date,today):choices.length===1?choices[0]:''
  if(!value||value<today)return clarify(a,t('Podaj poprawną datę dla ','Please give a valid date for ')+target.name+'.')
  const time=date?requestedTime(s.slice(s.indexOf(date)+date.length)):undefined
  if(time?.time==='')return clarify(a,t('Sprawdź godzinę.','Please check the time.'))
  return build({...a,deadlines:a.deadlines.map(d=>d===target?{...d,dates:[value],time:time?.time??d.time}:d)},p,now,pulse)
 }
 if(ranges(s).length||s.match(marker)&&/\b(?:odpoczywam|day off|unavailable|nie mam czasu)\b/.test(s)){
  const days=readDays(raw,today,pl)
  if(!days.windows||!Object.keys(days.windows).length)return clarify(a,t('Którego dnia dotyczą te godziny?','Which day are these hours for?'))
  const windows={...a.windows}
  for(const [d,slots] of Object.entries(days.windows))windows[d]=/\b(?:dodatkowo|jeszcze|also|extra|additionally)\b/.test(s)?(windows[d]||[]).concat(slots):slots
  return build({...a,windows},p,now,pulse)
 }
 if(pause.test(s)&&/\d/.test(s))return build({...a,...rhythm(s)},p,now,pulse)

}

export function agendaTurn(raw:string,p:Plan,now:Date,pulse?:Pulse,previous?:Agenda):Result|undefined{
 const today=dateKey(now)
 const {s}=normalise(raw)
 const dates=s.match(calendarDate)||[]
 const count=ranges(s).length
 const days=s.match(marker)||[]
 const distinct=dates.length>1&&s.split(calendarDate).slice(1,-1).some(segment=>!join.test(trim(segment)))
 const multi=count>=2&&days.length>=1||distinct&&(event.test(s)||/\b(?:do|by|due)\b/.test(s))
 if(previous&&/^((a )?dlaczego|czemu|why)\b/.test(s)){
  const plan=build(previous,p,now,pulse)
  const reason=previous.pl?'Najpierw rezerwuję zadania na konkretne dni. Resztę układam przed najbliższymi terminami, z czasem na przerwy.':'I reserve dated tasks first, then fit preparation before the earliest deadlines, leaving time for breaks.'
  return {...plan,text:reason+'\n'+plan.text}
 }
 if(previous&&raw.length<240&&(!multi||!command.test(s)||!dates.length&&!/\b(?:zaplanuj|plan|schedule)\b/.test(s)))return update(previous,raw,p,now,pulse)
 if(!multi||!command.test(s)&&!event.test(s))return
 const pl=/\b(?:od|jutro|pojutrze|mam|zaplanuj|chce|musze|rozplanuj|uloz|pomoz|egzamin\w*|termin\w*|przerw\w*)\b/.test(s)
 const t=(x:string,y:string)=>pl?x:y
 if(sensitiveText(raw))return {pl,text:t('Oddziel proszę prywatne szczegóły od planu pracy.','Please keep private details separate from the work plan.')}
 if(dates.length>24||count>60||days.length>80)return {pl,text:t('Zacznijmy od krótszej listy.','Let’s start with a shorter list.')}
 const parsed=readDeadlines(raw,today,pl)
 if(!parsed)return {pl,text:t('Podaj nazwę przy każdym terminie, np. „raport do 4 maja, egzamin 6 maja”.','Please name each deadline, e.g. “report by 4 May, exam on 6 May”.')}
 const split=clean(parsed.rest).search(pause)
 const after=split<0?'':clean(parsed.rest).slice(split)
 const next=after.search(marker)
 const details=split<0?parsed.rest:parsed.rest.slice(0,split)+(next<0?'':parsed.rest.slice(split+next))
 const timing=split<0?{block:60,rest:10}:rhythm(next<0?after:after.slice(0,next))
 const daily=readDays(details,today,pl)
 if(!daily.windows)return {pl,text:daily.problem+t(' · Sprawdź godziny i zadania na ten dzień.',' · Please check the times and tasks for this day.')}
 if(!daily.tasks.length&&!parsed.deadlines.length)return {pl,text:t('Podaj proszę zadania przy dniach lub nazwij ich terminy.','Please put each task beside a day or name its deadline.')}
 return build({pl,deadlines:parsed.deadlines,...daily,...timing},p,now,pulse)
}
