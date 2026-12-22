import {ordered,windowFor,busyIntervals,clock,dateKey,done,minutes,rank,shift,type Item,type Plan} from './planner.ts'
import {activeMemory,clean,eligible,preferredStart,preferredTime} from './memory.ts'
import {pace,type Pulse} from './day.ts'
import {overlaps} from './schedule.ts'
import type {Reply} from './tasky.ts'

const numbers:Record<string,number>={dwa:2,dwie:2,trzy:3,cztery:4,piec:5,szesc:6,siedem:7,two:2,three:3,four:4,five:5,six:6,seven:7}
const count=(value:string)=>Object.hasOwn(numbers,value)?numbers[value]:Number(value)
type Slot={date:string,start:number,end:number}
type Pending={item:Item,by:string,from:string,preferred:number}

function allocate(open:Slot[],tasks:Pending[],compact:boolean,fixed:Plan,today:string,light:boolean){
 const slots=open.map(gap=>({...gap})),items:Item[]=[]
 const load=new Map<string,number>()
 for(const {item,from,by,preferred} of tasks){
  const placed=fixed.items.concat(items)
  const candidates=slots.flatMap(slot=>{
   if(slot.date<from||slot.date>by)return []
   const gap=Math.max(fixed.rest||0,light&&slot.date===today?15:5)
   const window=windowFor(placed,item,slot.date,gap)
   if(!window)return []
   const start=Math.max(window.start,slot.start),end=Math.min(window.end,slot.end)
   return end-start<item.duration?[]:[{...slot,start,end,original:slot,gap}]
  })
  const score=(slot:Slot)=>(load.get(slot.date)||0)+(slot.end<preferred+item.duration?30:0)
  if(!compact)candidates.sort((a,b)=>score(a)-score(b))
  const gap=candidates[0]
  if(!gap)return
  const at=compact||preferred+item.duration>gap.end?gap.start:Math.max(gap.start,preferred)
  if(at-gap.original.start>gap.gap)slots.splice(slots.indexOf(gap.original),0,{...gap.original,end:at-gap.gap})
  items.push({...item,date:gap.date,time:clock(at)})
  load.set(gap.date,(load.get(gap.date)||0)+item.duration)
  gap.original.start=at+item.duration+gap.gap
 }
 return items
}

// A missed day shifts only that day's work. A general review fills untimed
// work and catches up on missed tasks without disturbing future bookings.
export function multiDay(raw:string,p:Plan,now=new Date(),pulse?:Pulse):(Reply&{pl:boolean})|undefined{
 const s=clean(raw.trim()).replace(/[.!?]+$/,'').replace(/[’]/g,"'").replace(/\s+/g,' ')
 const blocked=s.match(/^(?:nie mam czasu|jestem zajet[ay]|wypadlo mi cos|i am busy|i'm unavailable) (dzis(?:iaj)?|jutro|pojutrze|today|tomorrow)( i pojutrze| i jutro| and tomorrow)?(?:[, ]+(?:przeloz|przenies|rozloz|przeplanuj|move|spread|reschedule) (?:moje |wszystkie )?(?:zadania|plan|tasks) (?:na |over |to )(?:kolejne |nastepne |najblizsze |the next )?(\w+) (?:dni|days))?$/)
 const away=s.match(/^(?:nie mam czasu przez|wyjezdzam na|i'm away for) (?:najblizsze |the next )?(\w+) (?:dni|days)$/)
 const general=s.match(/^(?:przeplanuj|rozloz|rozplanuj|replan|reschedule|spread) (?:mi )?(?:(?:moje |zalegle )?(?:zadania|plan|tasks) )?(?:na |over |for )?(?:najblizsze |kolejne |nastepne |the next )?(\w+) (?:dni|days)( od jutra| starting tomorrow)?$/)
 if(!blocked&&!away&&!general&&!/^(?:przeplanuj|replan) .* (?:dni|days)\b/.test(s))return
 const pl=!/^(?:i |i'm|replan|reschedule|spread)/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const stop=(a:string,b:string)=>({pl,text:t(a,b)})
 const span=count(general?.[1]||blocked?.[3]||'3')
 const absent=away?count(away[1]):blocked?blocked[2]?2:1:0
 if(!Number.isInteger(span)||span<2||span>7||!Number.isInteger(absent)||absent>7||away&&absent<1||!general&&!blocked&&!away||
  blocked?.[2]&&!(blocked[1]==='jutro'&&blocked[2]===' i pojutrze'||/^(?:dzis|today)/.test(blocked[1])&&/jutro|tomorrow/.test(blocked[2])))
  return stop('Podaj od 2 do 7 dni, np. „Przeplanuj najbliższe trzy dni”.','Choose two to seven days, e.g. “Replan the next three days”.')
 const today=dateKey(now),minute=now.getHours()*60+now.getMinutes()
 const first=shift(today,general?.[2]||/^(?:jutro|tomorrow)$/.test(blocked?.[1]||'')?1:blocked?.[1]==='pojutrze'?2:0)
 const begin=shift(first,absent),last=shift(begin,span-1)
 const due=new Map<string,string>()
 for(const project of p.projects||[])for(const id of project.steps)if(project.due<(due.get(id)||'9999-12-31'))due.set(id,project.due)
 const notes=activeMemory(p,today)
 const tasks:Pending[]=[]
 for(const item of p.items){
  if(!eligible(item)||done(item,item.date)||item.date>last)continue
  const ongoing=item.date===today&&!!item.time&&minutes(item.time)<=minute&&minutes(item.time)+item.duration>minute
  if(ongoing)continue
  if(absent){
   if(item.date<first||item.date>=begin)continue
  }else if(item.time&&(item.date>today||item.date===today&&item.time>clock(minute))||s.includes('zalegle')&&item.date>=today)continue
  const by=[last,due.get(item.id)||last,item.end||last].sort()[0]
  const from=item.date>begin?item.date:begin
  const preference=preferredTime(notes,item.kind==='Study'?'study':'work')
  tasks.push({item,by,from,preferred:preference?preferredStart(preference):480})
 }
 if(!tasks.length)return stop('Nie ma elastycznych zadań do przeniesienia. Stałe wpisy zostają na miejscu.','No flexible work to move. Fixed entries stay in place.')
 if(tasks.length>15)return stop('To ponad 15 zadań. Wybierz krótszy okres.','More than 15 tasks. Try a shorter period.')
 tasks.sort((a,b)=>a.by.localeCompare(b.by)||rank(a.item)-rank(b.item)||b.item.duration-a.item.duration)
 const ids=new Set(tasks.map(t=>t.item.id)),fixed={...p,items:p.items.filter(i=>!ids.has(i.id))}
 const light=pace(pulse)===10
 const queue=ordered(tasks.map(t=>t.item)).map(i=>tasks.find(t=>t.item===i)!)
 const open:Slot[]=[]
 for(let date=begin;date<=last;date=shift(date,1)){
  let start=date===today?Math.max(480,minute+1):480
  for(const b of busyIntervals(fixed,date,Math.max(p.rest||0,light&&date===today?15:5))){
   if(start<Math.min(1260,b.start))open.push({date,start,end:Math.min(1260,b.start)})
   start=Math.max(start,b.end)
   if(start>=1260)break
  }
  if(start<1260)open.push({date,start,end:1260})
 }
 const items=allocate(open,queue,false,fixed,today,light)||allocate(open,queue,true,fixed,today,light)
 if(!items||overlaps(p,items,today))return stop('Nie znalazłem miejsca na wszystkie zadania przed terminami. Spróbuj zmienić zakres dni lub sprawdź terminy projektów.','I could not fit every task before its deadline. Check the dates or project deadlines.')
 const text=t('Proponuję terminy od ','Suggested times from ')+begin+t(' do ',' to ')+last+'. '+t('Stałe wpisy zostają na miejscu. Zapisać cały plan?','Fixed entries stay put. Save the whole plan?')
 const explanation=(p.travel||p.rest||tasks.some(t=>t.item.after)||light?
  t('Dojazd w każdą stronę','Travel each way')+' · '+(p.travel||0)+' min. '+t('Przerwa dzisiaj','Break today')+' · '+Math.max(p.rest||0,light?15:5)+' min. '+t('Zachowuję kolejność zależnych zadań. ','I keep dependent tasks in order. '):'')+t('Uwzględniam terminy projektów, priorytety i przerwy.','I use project deadlines, priorities and breaks.')
 return {pl,text,explanation,change:{items}}
}
