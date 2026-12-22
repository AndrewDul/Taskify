import {windowFor,dateKey,done,minutes,occurs,scheduled,shift,type Item,type Plan} from './planner.ts'

export const horizon=90
const active=(item:Item,date:string)=>occurs(item,date)&&!done(item,date)

// Compare pairs by the day on which the second activity starts. A one-off
// always has a known date. Two series are checked from their shared window.
function clash(a:Item,b:Item,today:string){
 if(a.repeat!=='Once'&&b.repeat==='Once')return clash(b,a,today)
 const start=minutes(a.time)
 for(const offset of [-1,0,1]){
  const other=offset*1440+minutes(b.time)
  if(other>=start+a.duration||start>=other+b.duration)continue
  if(a.repeat==='Once'){
   if(active(a,a.date)&&active(b,shift(a.date,offset)))return true
   continue
  }
  const first=[a.date,shift(b.date,-offset),offset===1?shift(today,-1):today].sort().at(-1)!
  let day=first
  for(let n=0;n<horizon;n++,day=shift(day,1)){
   const date=shift(day,offset)
   if(a.end&&day>a.end||b.end&&date>b.end)break
   if(active(a,day)&&active(b,date))return true
  }
 }
 return false
}
export function conflictCount(p:Plan,items:Item[],today=dateKey()){
 const replaced=new Set(items.map(i=>i.id))
 const timed=(i:Item)=>scheduled(i)&&!!i.time
 const others=p.items.filter(i=>!replaced.has(i.id)&&timed(i))
 let count=0
 for(const i of items.filter(timed)){
  for(const other of others)if(clash(i,other,today))count++
  others.push(i)
 }
 return count
}
export function overlaps(p:Plan,items:Item[],today=dateKey()){
 return conflictCount(p,items,today)>0
}

export function sameSchedule(a:Item,b:Item){
 return a.kind===b.kind&&a.date===b.date&&a.time===b.time&&a.end===b.end&&a.repeat===b.repeat
}

// Validate changes, not the passage of time. Yesterday's alerts and legacy
// entries must not prevent opening a plan or saving unrelated changes.
export function entryIssue(i:Item,pl=false){
 const t=(a:string,b:string)=>pl?a:b
 if((i.kind==='Expense'||i.kind==='Goal'&&!i.objective)&&!i.value)
  return t('Podaj dodatnią kwotę w GBP.','Enter a positive amount in GBP.')
 if(i.kind==='Alarm'&&!i.remind)return t('Włącz alert budzika.','Enable the alert for this alarm.')
 return ''
}
export function itemIssue(i:Item,old?:Item,now=new Date(),pl=false){
 const t=(a:string,b:string)=>pl?a:b
 const invalid=entryIssue(i,pl)
 if(invalid)return invalid
 if(old?.bill&&old.repeat!=='Once'&&old.checks.some(d=>occurs(old,d)&&(!occurs(i,d)||old.value!==i.value)))
  return t('Zachowaj opłacone terminy i kwoty. Zakończ serię i dodaj nowy rachunek.','Keep paid dates and amounts. End this series and add a new bill for future changes.')
 if(!i.remind)return ''
 if(!i.time||!scheduled(i)&&!i.bill&&i.kind!=='Goal')return t('Sprawdź godzinę i typ przypomnienia.','Check the reminder time and type.')
 if(old?.remind){
  const shortened=i.end&&(!old.end||i.end<old.end)&&sameSchedule({...old,end:i.end},i)
  if(sameSchedule(old,i)||shortened)return ''
 }
 if(i.repeat==='Once'&&done(i,i.date))return ''
 const today=dateKey(now)
 let date=i.date>today?i.date:today
 for(let n=0;n<=62&&(!i.end||date<=i.end);n++,date=shift(date,1)){
  if(!occurs(i,date))continue
  const at=new Date(date+'T'+i.time)
  if(at>now&&at.getHours()===Math.floor(minutes(i.time)/60)&&at.getMinutes()===minutes(i.time)%60)return ''
  if(i.repeat==='Once')break
 }
 return t('Wybierz przyszły termin przypomnienia lub wyłącz alert.','Choose a future reminder time or turn off the alert.')
}
export function planIssue(base:Plan,next:Plan,now=new Date()){
 const previous=new Map(base.items.map(i=>[i.id,i]))
 const moved=new Set(next.items.filter(i=>{
  const old=previous.get(i.id)
  return !old||!sameSchedule(old,i)||old.duration!==i.duration||old.after!==i.after
 }).map(i=>i.id))
 for(const item of next.items){
  const old=previous.get(item.id)
  if(item.after&&item.time&&!done(item,item.date)&&(moved.has(item.id)||moved.has(item.after))){
   const window=windowFor(next.items,item,item.date,next.rest||0)
   if(!window||minutes(item.time)<window.start)return 'Check the order of dependent tasks.'
  }
  if(old&&sameSchedule(old,item)&&old.remind===item.remind&&old.value===item.value&&old.bill===item.bill)continue
  const issue=itemIssue(item,old,now)
  if(issue)return issue
 }
 return ''
}
