import {blank,busyIntervals,clock,dateKey,freeSlots,minutes,rank,shift,type Item,type Plan} from './planner.ts'
import {clean,eligible,sensitiveText} from './memory.ts'
import {overlaps} from './schedule.ts'
import type {Reply} from './tasky.ts'

// A new commitment and all displaced entries form a single reviewable draft.
export function disruption(raw:string,p:Plan,now=new Date()):(Reply&{pl:boolean})|undefined{
 const s=clean(raw.trim()).replace(/[.!]+$/,'').replace(/[’]/g,"'").replace(/\s+/g,' ')
 const pl=/^(?:wypadlo mi|wyskoczylo mi|nie mam czasu|jestem zajet[ay]|spotkanie sie przedluzylo|spotkanie mi sie przedluzylo|przedluzylo mi sie spotkanie)\b/.test(s)
 if(!pl&&!/^(?:something came up|i(?:'m| am) (?:unavailable|busy)|(?:my |the )?meeting (?:ran over|is running over))\b/.test(s))return
 const t=(a:string,b:string)=>pl?a:b
 const today=dateKey(now),minute=now.getHours()*60+now.getMinutes()
 const error=(a:string,b:string)=>({pl,text:t(a,b)})
 const clarify=()=>error('Podaj jeden przedział, np. „Nie mam czasu jutro od 14:00 do 15:00”.','Give me one time range, e.g. “I’m busy tomorrow from 14:00 to 15:00”.')
 const extension=s.match(/^(?:spotkanie (?:mi )?sie przedluzylo o|przedluzylo mi sie spotkanie o|(?:my |the )?meeting (?:ran over|is running over) (?:by|for)) (\d{1,3}) (?:min(?:ut[ay]?|utes?)?)$/)
 let event:Item
 if(extension){
  const candidates=busyIntervals(p,today).filter(b=>b.item.kind==='Event'&&b.start<=minute&&minute<=b.end)
  const item=candidates[0]?.item
  if(candidates.length!==1||!item||item.private||item.repeat!=='Once'||item.date!==today||sensitiveText([item.title,item.group,item.notes].join(' ')))
   return error('Nie mogę jednoznacznie wskazać trwającego spotkania. Sprawdź je w kalendarzu.','I can’t identify a single editable meeting in progress. Check the calendar.')
  if(+extension[1]<1||candidates[0].end+Number(extension[1])>1440)return clarify()
  event={...item,duration:item.duration+Number(extension[1])}
 }else{
  const match=s.match(/^(?:wypadlo mi(?: (?:spotkanie|cos))?|wyskoczylo mi(?: (?:spotkanie|cos))?|nie mam czasu|jestem zajet[ay]|something came up|i(?:'m| am) (?:unavailable|busy))(?: (dzis(?:iaj)?|jutro|pojutrze|today|tomorrow|day after tomorrow))? (?:od |from )?([01]?\d|2[0-3])(?::([0-5]\d))?(?: do | to | ?[-–] ?)([01]?\d|2[0-3])(?::([0-5]\d))?$/)
  if(!match)return clarify()
  const day=shift(today,/pojutrze|day after/.test(match[1])?2:/jutro|tomorrow/.test(match[1])?1:0)
  const start=Number(match[2])*60+Number(match[3]||0),end=Number(match[4])*60+Number(match[5]||0)
  if(end<=start||day===today&&start<minute)return clarify()
  event={...blank('Event',day),title:/spotkanie/.test(s)?'Spotkanie':t('Zajęty termin','Unavailable'),time:clock(start),duration:end-start}
 }
 const day=event.date,start=minutes(event.time),end=start+event.duration
 const conflicts=busyIntervals(p,day).filter(b=>b.item.id!==event.id&&b.start<end&&b.end>start)
 if(conflicts.some(b=>b.date!==day||!eligible(b.item)||day===today&&b.start<minute))
  return error('Ten termin koliduje ze stałym lub rozpoczętym wpisem. Wybierz inną godzinę.','A fixed or ongoing entry overlaps. Choose another time.')
 if(conflicts.length>14)return error('Podziel zmianę na mniejsze części.','Split this change into smaller parts.')
 const due=new Set(p.projects?.filter(project=>project.due<=day).flatMap(project=>project.steps))
 const weight=(i:Item)=>rank(i)+(due.has(i.id)?-4:0)
 const tasks=conflicts.map(b=>b.item).sort((a,b)=>weight(a)-weight(b)||minutes(a.time)-minutes(b.time))
 const replacing=new Set([event.id,...tasks.map(i=>i.id)])
 const trial={...p,items:[...p.items.filter(i=>!replacing.has(i.id)),event]}
 const items=[event],earliest=Math.max(480,day===today?minute+1:0)
 const noSpace=()=>error('Nie znalazłem miejsca na cały plan do 21:00. Skróć przedział lub wybierz inny dzień.','I couldn’t fit the whole plan before 9 pm. Try a shorter interruption or another day.')
 for(const task of tasks){
  const slot=freeSlots(trial,day,Math.max(earliest,end),1260,task.duration,1,5)[0]||
   freeSlots(trial,day,earliest,Math.min(start,1260),task.duration,1,5)[0]
  if(!slot)return noSpace()
  const moved={...task,time:slot}
  items.push(moved)
  trial.items.push(moved)
 }
 if(overlaps(p,items,today))return noSpace()
 const changes=tasks.map((task,n)=>task.title+' · '+task.time+' → '+items[n+1].time)
 const text=[t('Sprawdź nowy termin i zatwierdź cały plan.','Review the new time and confirm the whole plan.'),...changes].join('\n')
 return {pl,text,change:{items},explanation:t('Przenoszę tylko kolidujące zadania. Najpierw uwzględniam terminy projektów i priorytety. Zostawiam pięć minut przerwy.','Only overlapping tasks move. Project deadlines and priorities come first. I leave a five-minute break.')}
}
