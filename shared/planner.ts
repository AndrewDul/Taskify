import * as z from 'zod/mini'
export const id=()=>{
 if(crypto.randomUUID)return crypto.randomUUID() as string
 const bytes=crypto.getRandomValues(new Uint8Array(16))
 bytes[6]=bytes[6]&15|64;bytes[8]=bytes[8]&63|128
 return Array.from(bytes,(b,j)=>([4,6,8,10].includes(j)?'-':'')+b.toString(16).padStart(2,'0')).join('')
}
export const pad=(n:number)=>String(n).padStart(2,'0')
export const dateKey=(d=new Date())=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())
export const shift=(day:string,n:number)=>{const d=new Date(day+'T12:00'); d.setDate(d.getDate()+n);return dateKey(d)}
export const monday=(d:string)=>shift(d,-((new Date(d+'T12:00').getDay()+6)%7))
export const clock=(num:number)=>pad(Math.floor(num/60)%24)+':'+pad(num%60)
export const minutes=(v:string)=>Number(v.slice(0,2))*60+Number(v.slice(-2))
export const gbp=(p:number)=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(p/100)
export const formatDay=(d:string,opts:Intl.DateTimeFormatOptions={day:'numeric',month:'short'})=>new Date(d+'T12:00').toLocaleDateString(typeof document!=='undefined'&&document.documentElement.lang&&document.documentElement.lang!=='en'?document.documentElement.lang:'en-GB',opts)
export const kinds=['Task','Event','Alarm','Medication','Study','Habit','Shopping','Expense','Goal'] as const
const day=z.string().check(z.regex(/^\d{4}-\d\d-\d\d$/),z.refine(v=>dateKey(new Date(v+'T12:00'))===v))
const time=z.string().check(z.regex(/^([01]\d|2[0-3]):[0-5]\d$/))
const integer=(min:number,max:number)=>z.int().check(z.gte(min),z.lte(max))
const label=(max:number)=>z.string().check(z.trim(),z.minLength(1),z.maxLength(max))
const money=integer(0,10000000000)
const group=label(42)
const flag=z.optional(z.literal(true))
const days=z.array(day).check(z.maxLength(4000))
export const itemSchema=z.object({
 journey:z.optional(z.object({out:z.array(integer(0,240)).check(z.maxLength(5)),back:z.array(integer(0,240)).check(z.maxLength(5))})),
 after:z.optional(z.uuid()),id:z.uuid(),kind:z.enum(kinds),title:label(160),date:day,time:z.union([z.literal(''),time]),
 duration:integer(1,1440),group,priority:z.enum(['High','Medium','Low']),
 repeat:z.enum(['Once','Daily','Weekdays','Weekly','Monthly']),end:z.union([z.literal(''),day]),checks:days,
 private:flag,ring:flag,remind:z.boolean(),value:money,saved:money,notes:z.string().check(z.maxLength(1200)),
 bill:flag,purchase:z.optional(z.uuid()),billingDay:z.optional(integer(1,31)),skipped:z.optional(days),
 objective:flag,links:z.optional(z.array(z.uuid()).check(z.maxLength(150))),
 deposits:z.optional(z.array(z.object({date:day,amount:integer(-1e10,1e10).check(z.refine(n=>n!==0))})).check(z.maxLength(4000))),
 pattern:z.optional(z.object({
  moved:z.optional(z.int().check(z.gte(0))),checked:z.optional(z.enum(['morning','afternoon','evening','night'])),
  actual:z.optional(integer(1,1440))
 }))
}).check(
 z.refine(i=>!i.end||i.end>=i.date),
 z.refine(i=>!i.remind||!!i.time),
 z.refine(i=>!['Alarm','Medication'].includes(i.kind)||!!i.time),
 z.refine(i=>!i.bill||i.kind==='Expense'&&i.value>0&&['Once','Weekly','Monthly'].includes(i.repeat)),
 z.refine(i=>!i.skipped||i.bill&&i.skipped.every(d=>!i.checks.includes(d))),
 z.refine(i=>i.kind==='Goal'?!i.deposits||!i.objective&&i.deposits.reduce((n,d)=>n+d.amount,0)<=i.saved:!i.deposits&&!i.links&&!i.objective)
)
export type Item=z.infer<typeof itemSchema>
export type Kind=Item['kind']
// Follow each chain once. Imported plans must also have no cycles or missing links.
export function validOrder(items:Item[]){
 const entries=new Map(items.map(i=>[i.id,i])),visited=new Set<string>()
 for(const item of items){
  const path=new Set<string>()
  let at=item
  while(at.after&&!visited.has(at.id)){
   if(path.has(at.id))return false
   path.add(at.id)
   const first=entries.get(at.after)
   if(!first||[first,at].some(i=>i.repeat!=='Once'||!['Study','Task'].includes(i.kind)))return false
   at=first
  }
  for(const id of path)visited.add(id)
 }
 return true
}
const projectSchema=z.object({
 kind:z.enum(['Trip','Goal']),title:label(120),due:day,
 steps:z.array(z.uuid()).check(z.maxLength(15))
})
export type Project=z.infer<typeof projectSchema>
export const sections=['Today','Calendar','Tasks','Study','Finance','Shopping','Goals','Routines','Insights'] as const
export const spaceTypes=['Task','Event','Study','Habit','Shopping','Goal','Expense'] as const
const layoutSchema=z.object({
 areas:z.optional(z.array(z.object({key:group,name:group})).check(z.maxLength(100),z.refine(a=>new Set(a.map(x=>x.key)).size===a.length))),
 sections:z.array(z.enum(sections)).check(z.maxLength(sections.length),z.refine(v=>new Set(v).size===v.length)),
 spaces:z.array(z.object({area:z.optional(z.union([group,z.literal('')])),name:group,kind:z.enum(spaceTypes),visible:z.boolean(),colour:integer(0,5)})).check(z.maxLength(150))
})
export type Layout=z.infer<typeof layoutSchema>
export const scales=['energy','mood','drive','sleep','rest','tired','happy','sad','neutral','irritated','angry','frustrated','calm'] as const
const scores=z.partialRecord(z.enum(scales),integer(1,10)).check(z.refine(v=>Object.keys(v).length>0))
export type Pulse=z.infer<typeof scores>
export const planSchema=z.object({
 checkins:z.optional(z.array(z.object({id:z.uuid(),day,time,scores})).check(z.maxLength(10000))),
 skipCheck:z.optional(day),muteCheck:z.optional(z.boolean()),
 outreach:z.optional(z.object({
  id:z.uuid(),adaptive:z.boolean(),period:z.optional(z.enum(['morning','afternoon','evening'])),
  every:z.optional(integer(1,30)),last:z.optional(day),
  responses:z.array(z.object({day,hour:integer(8,20),accepted:z.boolean()})).check(z.maxLength(12))
 })),
 suggestions:z.optional(z.enum(['on','off'])),snoozeUntil:z.optional(day),
 budgets:z.optional(z.record(day.check(z.refine(d=>d.endsWith('-01'))),z.object({income:money,costs:money,reserve:money,estimate:money}))),
 layout:z.optional(layoutSchema),
 lastTasks:z.optional(z.array(z.uuid()).check(z.maxLength(5))),projects:z.optional(z.array(projectSchema).check(z.maxLength(150))),
 items:z.array(itemSchema).check(z.maxLength(5000)),groups:z.array(group).check(z.maxLength(150)),income:money,costs:money,estimate:z.optional(money),
 reserve:money,focus:z.record(day,z.number().check(z.gte(0),z.lte(1e7))),health:z.boolean(),
 travel:z.optional(integer(0,180)),rest:z.optional(integer(0,60)),
 past:z.optional(z.array(z.object({note:label(300),from:z.union([day,z.literal('')]),until:day})).check(z.maxLength(500))),
 memoryDates:z.optional(z.array(z.union([day,z.literal('')]))),
 memory:z.array(z.string().check(z.maxLength(300))),openTopics:z.optional(z.array(label(300))),
 planChoices:z.optional(z.array(z.object({day,kind:z.enum(['Study','Task']),period:z.enum(['morning','afternoon','evening']),accepted:z.boolean()})).check(z.maxLength(40))),
 learnPatterns:z.optional(z.boolean())
}).check(
 z.refine(p=>p.learnPatterns||!p.planChoices),
 z.refine(p=>!p.memoryDates||p.memoryDates.length===p.memory.length),
 z.refine(p=>p.health||!p.items.some(i=>i.kind==='Medication')),
 z.refine(p=>validOrder(p.items)),
 z.refine(p=>new Set(p.items.map(i=>i.id)).size===p.items.length)
)
export type Plan=z.infer<typeof planSchema>
// Keep a project or a recorded cost when its last linked task is removed.
// A restored snapshot brings back both the task and its links.
export function removeItem(p:Plan,id:string):Plan{
 const without=(ids:string[])=>ids.filter(key=>key!==id)
 return {...p,
  items:p.items.filter(i=>i.id!==id).map(i=>{
   if(i.after===id)i={...i,after:undefined}
   if(i.links?.includes(id))return {...i,links:without(i.links)}
   if(i.purchase!==id)return i
   const {purchase,...expense}=i
   return expense
  }),
  ...(p.lastTasks?{lastTasks:without(p.lastTasks)}:{}),
  ...(p.projects?{projects:p.projects.map(project=>({...project,steps:without(project.steps)}))}:{})
 }
}
export function blank(kind:Kind='Task',when=dateKey(),group='Personal'):Item{
 return {id:id(),kind,title:'',date:when,time:'',duration:30,group,priority:'Medium',repeat:kind==='Habit'?'Daily':'Once',end:'',checks:[],remind:false,value:0,saved:0,notes:''}
}
export const empty=():Plan=>({groups:['Personal','University','Work','Health','Home'],items:[],income:0,costs:0,reserve:0,focus:{},memory:[],health:false})
export function sample(today=dateKey()){
 const p=empty()
 const add=(kind:Kind,title:string,group:string,time='',duration=30,priority:Item['priority']='Medium',extras:Partial<Item>={})=>p.items.push({...blank(kind,today,group),title,time,duration,priority,...extras})
 add('Habit','Morning walk','Health','08:00',30,'Low',{checks:[today]})
 add('Study','Robotics lab','University','09:30',90,'High',{notes:'Feedback control · Room 2.14'})
 add('Event','Project catch-up','Work','12:00',45)
 add('Study','Library study session','University','15:00',90)
 add('Task','Pick up groceries','Home','18:00',30,'Low')
 add('Task','Review the lab report','University','',45,'High')
 add('Task','Send project notes','Work','',15,'High')
 add('Task','Book a service','Personal','',20)
 add('Task','Read the assessment brief','University','',25,'Medium',{checks:[today]})
 add('Event','Design review','Work','10:00',45,'High',{date:shift(today,1)})
 add('Study','English practice','University','14:00',60,'Medium',{date:shift(today,2),repeat:'Weekly'})
 add('Event','Coffee with Alex','Personal','11:30',30,'Low',{date:shift(today,4)})
 add('Shopping','Fresh vegetables','Home','',5,'Low',{value:450})
 add('Shopping','Coffee beans','Home','',5,'Low',{value:880})
 add('Expense','Groceries','Home','',1,'Low',{value:2480})
 add('Goal','Motorcycle','Personal','',1,'Low',{value:540000,saved:90000})
 p.income=120000;p.costs=90000;p.reserve=10000
 return p
}
export const scheduled=(i:Item)=>!['Shopping','Expense','Goal'].includes(i.kind)
export function occurs(i:Item,d:string){
 if(i.date>d||(i.end&&d>i.end)||i.skipped?.includes(d))return false
 switch(i.repeat){
 case 'Once':return d===i.date
 case 'Daily':return true
 case 'Weekly':return new Date(i.date+'T12:00').getDay()===new Date(d+'T12:00').getDay()
 case 'Weekdays':return ![0,6].includes(new Date(d+'T12:00').getDay())
 case 'Monthly':{
  const target=i.bill&&i.billingDay||Number(i.date.slice(8))
  return Number(d.slice(8))===target||!!i.bill&&Number(d.slice(8))<target&&shift(d,1).slice(8)==='01'
 }
 }
}
export const done=(i:Item,d:string)=>i.checks.includes(i.repeat==='Once'?i.date:d)
// A corrected one-off date moves its completion. Only an explicit reopen
// removes the check. Recurring checks always belong to their own dates.
export function correctDate(old:Item|undefined,item:Item):Item{
 if(!old||old.kind!==item.kind||old.repeat!=='Once'||item.repeat!=='Once'||old.date===item.date||
    !done(old,old.date)||!item.checks.includes(old.date))return item
 return {...item,checks:[item.date]}
}
export function listDate(i:Item,today:string){
 if(i.repeat==='Once')return i.date
 if(i.end&&i.end<today)return ''
 let day=i.date>today?i.date:today
 // A monthly task on the 31st may skip a short month.
 for(let n=0;n<=62&&(!i.end||day<=i.end);n++,day=shift(day,1))if(occurs(i,day))return day
 return ''
}
export function onDay(p:Plan,d:string){return p.items.filter(i=>scheduled(i)&&occurs(i,d)).sort((a,b)=>(a.time||'z').localeCompare(b.time||'z')||rank(a)-rank(b))}
export const rank=(i:Item)=>['High','Medium','Low'].indexOf(i.priority)
// Show the end of a night session without counting a second completion.
export function carried(p:Plan,day:string){
 const date=shift(day,-1)
 return onDay(p,date).filter(i=>i.time&&finishAt(date,i.time,i.duration).date===day&&finishAt(date,i.time,i.duration).time!=='00:00')
}
export const monthStart=(d:string)=>d.slice(0,8)+'01'
export function moveMonth(d:string,n:number){
 const dt=new Date(monthStart(d)+'T12:00')
 dt.setMonth(dt.getMonth()+n)
 return dateKey(dt)
}
export function billsInMonth(p:Plan,d=dateKey()){
 const first=monthStart(d),stop=moveMonth(d,1)
 const rows:{item:Item,date:string,paid:boolean}[]=[]
 for(const item of p.items){
  if(!item.bill||item.date>=stop||item.end&&item.end<first)continue
  for(let day=first;day<stop;day=shift(day,1)){
   if(occurs(item,day))rows.push({item,date:day,paid:done(item,day)})
  }
 }
 return rows.sort((a,b)=>a.date.localeCompare(b.date)||a.item.title.localeCompare(b.item.title))
}
export function budgetAt(p:Plan,d:string){
 const month=Object.keys(p.budgets||{}).filter(k=>k<=d).sort().at(-1)
 return month?p.budgets![month]:{income:p.income,costs:p.costs,reserve:p.reserve,estimate:p.estimate||0}
}
export function setBudget(p:Plan,d:string,patch:Partial<ReturnType<typeof budgetAt>>):Plan{
 return {...p,budgets:{...p.budgets,[monthStart(d)]:{...budgetAt(p,d),...patch}}}
}
export function report(p:Plan,d=dateKey()){
 const budget=budgetAt(p,d)
 const transferred=p.items.reduce((sum,i)=>sum+(i.deposits||[]).filter(x=>monthStart(x.date)===monthStart(d)).reduce((n,x)=>n+x.amount,0),0)
 const spent=p.items.filter(i=>i.kind==='Expense'&&!i.bill&&i.date.startsWith(d.slice(0,7))).reduce((a,b)=>a+b.value,0)
 const bills=billsInMonth(p,d)
 const billed=bills.reduce((a,b)=>a+b.item.value,0)
 const unpaid=bills.reduce((a,b)=>a+(b.paid?0:b.item.value),0)
 const recorded=budget.costs+billed+spent
 const outgoings=Math.max(recorded,budget.estimate)
 const free=budget.income-budget.reserve-outgoings-transferred
 return {budget,transferred,spent,free,outgoings,billed,unpaid,recorded,bills}
}
// Median observed times absorb an occasional unusually slow trip.
export function journeyTime(item:Item,side:'out'|'back',fallback=0){
 if(item.kind!=='Event')return 0
 const values=item.journey?.[side].slice().sort((a,b)=>a-b)
 if(!values?.length)return fallback
 const n=values.length
 return Math.ceil((values[Math.floor((n-1)/2)]+values[Math.floor(n/2)])/2)
}
// Boundaries are inclusive for the start, exclusive for the end. The buffer
// belongs to the appointment, so a session can finish exactly at its edge.
export function busyIntervals(p:Plan,day:string,buffer=0){
 return [-1,0,1].flatMap(offset=>{
  const date=shift(day,offset)
  return onDay(p,date).filter(i=>i.time&&!done(i,date)).map(i=>{
   const at=offset*1440+minutes(i.time)
   const before=journeyTime(i,'out',p.travel),after=journeyTime(i,'back',p.travel)
   return {start:at-buffer-before,end:at+i.duration+buffer+after,item:i,date}
  })
 }).sort((a,b)=>a.start-b.start)
}
export function freeSlots(p:Plan,day:string,start:number,end:number,duration:number,count:number,buffer:number){
 if(start<0||end>1440||end<=start||duration<1||count<1||buffer<0)return []
 buffer=Math.max(buffer,p.rest||0)
 const blocked=busyIntervals(p,day,buffer)
 const slots:string[]=[]
 let cursor=start
 for(const stop of [...blocked,{start:end,end}]){
  while(cursor+duration<=Math.min(stop.start,end)&&slots.length<count){
   slots.push(clock(cursor))
   cursor+=duration+buffer
  }
  cursor=Math.max(cursor,stop.end)
  if(slots.length===count||cursor>=end)break
 }
 return slots
}
// Keep priority order among independent tasks, placing each prerequisite first.
export function ordered(queue:Item[]){
 const remaining=new Map(queue.map(i=>[i.id,i])),result:Item[]=[]
 for(const task of queue){
  const chain:Item[]=[]
  let at:Item|undefined=task
  while(at&&remaining.delete(at.id)){
   chain.push(at)
   at=at.after?remaining.get(at.after):undefined
  }
  result.push(...chain.reverse())
 }
 return result
}

// Bound a candidate by already placed work, including overnight predecessors.
export function windowFor(items:Item[],task:Item,date:string,gap:number){
 let start=0,end=1440
 if(task.after){
  const prev=items.find(i=>i.id===task.after)
  if(!prev)return
  if(!done(prev,prev.date)){
   if(!prev.time||prev.date>date)return
   if(prev.date>=shift(date,-1))start=minutes(prev.time)+prev.duration+gap-(prev.date===date?0:1440)
  }
 }
 for(const next of items){
  if(next.after!==task.id||!next.time||done(next,next.date))continue
  if(next.date<date)return
  if(next.date<=shift(date,1))end=Math.min(end,minutes(next.time)-gap+(next.date===date?0:1440))
 }
 return {start,end}
}

export function fit(p:Plan,d:string,start=540,finish=1260){
 const items=onDay(p,d).filter(i=>!done(i,d))
 const gap=Math.max(10,p.rest||0)
 const fixed=busyIntervals(p,d,p.rest||0).map(i=>[i.start,i.end])
 const result:Item[]=[]
 for(const i of ordered(items.filter(i=>!i.time&&i.repeat==='Once').sort((a,b)=>rank(a)-rank(b)))){
  const window=windowFor([...result,...p.items],i,d,gap)
  if(!window)continue
  for(let m=Math.max(window.start,start);m+i.duration<=Math.min(finish,window.end);m+=5){
   if(fixed.some(([a,b])=>m<b&&m+i.duration>a))continue
   fixed.push([m-gap,m+i.duration+gap]);result.push({...i,time:clock(m)});break
  }
 }
 return result
}
export function nextAlerts(p:Plan,now=Date.now(),limit=60,until=Infinity){
 const out:{id:string,at:number,kind:Kind,title:string}[]=[]
 const active=p.items.filter(i=>i.remind&&(scheduled(i)||i.bill||i.kind==='Goal'&&(i.objective||i.saved<i.value))&&i.time)
 if(!active.length)return out
 const day=dateKey(new Date(now))
 const last=Number.isFinite(until)?dateKey(new Date(until)):''
 for(let n=0;n<=90&&out.length<limit;n++){
  const d=shift(day,n)
  if(last&&d>last)break
  for(const i of active){
   if(!occurs(i,d)||done(i,d))continue
   const at=new Date(d+'T'+i.time).getTime()
   if(at>now&&at<=until)out.push({id:i.id+'-'+d,at,kind:i.kind,title:i.bill?'Bill due in Taskify':i.private||i.kind==='Medication'?'Private reminder':i.title})
  }
 }
 return out.sort((a,b)=>a.at-b.at).slice(0,limit)
}
const compact=(v:string)=>v.replace(/[-:]/g,'')
export function finishAt(date:string,time:string,duration:number){
 const end=new Date(new Date(date+'T'+time+':00').getTime()+duration*60000)
 return {date:dateKey(end),time:pad(end.getHours())+':'+pad(end.getMinutes())}
}
export function eventData(i:Item){
 const start=i.date+'T'+(i.time||'09:00')+':00'
 const end=finishAt(i.date,i.time||'09:00',i.duration)
 const stop=end.date+'T'+end.time+':00'
 const rules={Once:'',Daily:'FREQ=DAILY',Weekly:'FREQ=WEEKLY',Weekdays:'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',Monthly:'FREQ=MONTHLY'}
 const rule=rules[i.repeat]
 return {title:i.private||i.kind==='Medication'?'Private reminder':i.title,start,stop,rrule:rule&&'RRULE:'+rule+(i.end?';UNTIL='+compact(i.end)+'T235959':'')}
}
export function calendarItems(p:Plan){
 return p.items.filter(i=>!i.private&&['Task','Habit','Study','Event'].includes(i.kind)&&i.time)
  .map(i=>({id:i.id,...eventData(i)}))
}
export function ics(i:Item){
 const {title,start,stop,rrule}=eventData(i)
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Taskify//Planner//EN','BEGIN:VEVENT','UID:'+i.id+'@taskify.local','DTSTAMP:'+compact(new Date().toISOString().slice(0,19))+'Z','DTSTART:'+compact(start),'DTEND:'+compact(stop),rrule,'SUMMARY:'+title.replace(/\\/g,'\\\\').replace(/\r?\n|\r/g,'\\n').replace(/[,;]/g,'\\$&'),...(i.remind?['BEGIN:VALARM','TRIGGER:PT0S','ACTION:DISPLAY','DESCRIPTION:Taskify reminder','END:VALARM']:[]),'END:VEVENT','END:VCALENDAR',''].filter((v,j,a)=>v||j===a.length-1).join('\r\n')
}
