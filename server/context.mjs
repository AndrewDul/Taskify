import {busyIntervals,clock,dateKey,done,gbp,itemSchema,listDate,occurs,shift} from '../shared/planner.ts'
import {activeProjects,sensitiveText,withoutMemory} from '../shared/memory.ts'
import {financeTotals} from '../shared/finance.ts'
import {contextNotes,replyStyle} from '../shared/context-notes.ts'
import {alike,kin,maskCodes,wordsOf} from '../shared/words.ts'

// What the provider may see. One rule covers the calendar, drafts, projects,
// groups and notes: the base context says when the user is busy and repeats only
// names that the message itself contains. Everything else needs one narrow read
// by the model. Single expenses, bills and private reminders have no read at all.
const standard=['Personal','University','Work','Health','Home']
const visible=i=>!i.private&&i.kind!=='Medication'&&i.kind!=='Expense'
const significant=text=>wordsOf(text).filter(w=>w.length>=3||/\d/.test(w))
// Every significant word must occur, so one shared word reveals nothing.
function named(title,words){
 const parts=significant(title)
 return parts.length>0&&parts.every(w=>words.some(v=>kin(v,w)))
}
const shownTitle=(title,words)=>named(title,words)?title:sensitiveText(title)?'Private entry':maskCodes(title)
const knownGroups=(p,words)=>p.groups.filter(g=>standard.includes(g)||named(g,words))

const nextDate=(i,today)=>i.repeat==='Once'?i.date:listDate(i,today)||i.date
const active=(i,today)=>i.repeat==='Once'?!done(i,i.date):!i.end||i.end>=today
function row(i,date,words,groups){
 const cells=[i.kind,shownTitle(i.title,words),date,i.time,i.duration,groups.includes(i.group)?i.group:'Other group',i.repeat]
 if(i.priority==='High')cells.push('High')
 if(i.remind)cells.push('alert')
 return cells
}
const hhmm=n=>n>=1440?'24:00':clock(n)
// Taken time as [date,from,to]. Overlapping entries form one block, so not even
// their number shows. Alarms take no time and private reminders are left out.
export function busyBlocks(p,from,days){
 const open={...p,items:p.items.filter(i=>visible(i)&&i.kind!=='Alarm'&&!!i.time)},blocks=[]
 for(let n=0,date=from;n<days;n++,date=shift(date,1)){
  const own=[]
  for(const b of busyIntervals(open,date)){
   const start=Math.max(0,b.start),end=Math.min(1440,b.end),last=own.at(-1)
   if(end<=start)continue
   if(last&&start<=last[1])last[1]=Math.max(last[1],end)
   else own.push([start,end])
  }
  blocks.push(...own.map(([a,b])=>[date,hhmm(a),hhmm(b)]))
 }
 return blocks
}
// The browser sends its unsaved draft to this local server. Ids and notes stay
// here. The provider sees short rows and only a count of private reminders.
export function readDraft(raw){
 if(typeof raw!=='string'||!raw)return {items:[]}
 try{
  const value=JSON.parse(raw)
  const items=(Array.isArray(value.items)?value.items:[]).map(i=>itemSchema.safeParse(i)).filter(r=>r.success).map(r=>r.data)
   .filter(i=>!i.private&&i.kind!=='Medication').slice(0,60)
  return {...value,items}
 }catch{return {items:[]}}
}
// Draft entries are numbered, so the model can correct "#2" without its title.
// An explicit read returns names and amounts.
function draftContext(draft,words,exact=false){
 const fields=draft.budgetPennies&&typeof draft.budgetPennies==='object'?draft.budgetPennies:undefined,count=list=>Array.isArray(list)&&list.length||undefined
 const known={
  entries:draft.items.map((i,n)=>['#'+(n+1),i.bill?'Bill':i.kind,i.date,i.time,i.duration,...exact||named(i.title,words)?[maskCodes(i.title)]:[],...exact?[i.group,i.repeat,...i.value?[gbp(i.value)]:[],...i.priority==='High'?['High']:[]]:[]]),
  ...fields?exact?{budgetGBP:Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v/100]))}:{budget:Object.keys(fields)}:{},
  remember:exact?draft.memory&&maskCodes(draft.memory):draft.memory?true:undefined,forget:draft.forget?true:undefined,
  groups:exact?draft.groups:count(draft.groups),removes:exact?draft.removes?.map(maskCodes):count(draft.removes),hiddenPrivateReminders:draft.hidden||undefined
 }
 const used=Object.entries(known).filter(([,v])=>Array.isArray(v)?v.length:v!==undefined)
 return used.length?Object.fromEntries(used):undefined
}
export function turnInput(p,body,now=new Date()){
 const today=dateKey(now),query=body.prompt,open=withoutMemory(query)
 const history=!open&&Array.isArray(body.history)?body.history.slice(-12).filter(x=>typeof x==='string').map(s=>s.slice(0,700)):[]
 const notes=open?[]:contextNotes(p,query,'',[],today),style=open?[]:replyStyle(p)
 const selected=/^\d{4}-\d{2}-\d{2}$/.test(body.selected||'')&&dateKey(new Date(body.selected+'T12:00'))===body.selected?body.selected:today
 const words=significant(query),groups=knownGroups(p,words)
 const rows=p.items.filter(i=>visible(i)&&i.kind!=='Goal'&&active(i,today)&&named(i.title,words)).map(i=>({i,date:nextDate(i,today)}))
  .sort((a,b)=>a.date.localeCompare(b.date)||a.i.time.localeCompare(b.i.time)).slice(0,12)
 const projects=open?[]:activeProjects(p).filter(x=>named(x.title,words)).slice(0,4).map(x=>({title:x.title,due:x.due}))
 // A window or page name may repeat a private title or the name of an own group.
 const page=typeof body.view==='string'?body.view.slice(0,90):'Chat'
 const own=[...p.groups.filter(g=>!standard.includes(g)),...(p.layout?.areas||[]).filter(a=>a.name!==a.key).map(a=>a.name)]
 const view=own.includes(page)&&!named(page,words)?'Group':/[„”“"]/.test(page)?'Window':page
 return {
  today,weekday:now.toLocaleDateString('en-GB',{weekday:'long'}),time:clock(now.getHours()*60+now.getMinutes()),selected,view,form:body.form===true,
  language:typeof body.language==='string'?body.language.slice(0,12):'auto',...style.length?{style}:{},
  busy:busyBlocks(p,today,7),
  groups,...p.groups.length>groups.length?{otherGroups:p.groups.length-groups.length}:{},
  notes,projects,schedule:rows.map(({i,date})=>row(i,date,words,groups)),
  history,draft:draftContext(readDraft(body.draft),words)||'',request:query
 }
}

const topics=['finance','goals','schedule','entry','notes','projects','groups','draft']
// A read stands alone. Other actions wait for the answer that follows it.
export const readRequests=value=>Array.isArray(value)?(value[0]==='read'?[value]:value.length===2&&Array.isArray(value[1])&&Array.isArray(value[1][0])?value[1]:value).filter(a=>Array.isArray(a)&&a[0]==='read'):[]
const isDay=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&dateKey(new Date(d+'T12:00'))===d
// Returns undefined for anything outside the closed list of topics. A read is
// narrow: two topics, titles for one week at most, and search words that nobody
// used in the conversation find no more than two exact matches.
export function readData(requests,p,body,now=new Date(),related=[]){
 const today=dateKey(now),data={},asked=significant(body.prompt),draft=readDraft(body.draft)
 if(!requests.length||requests.length>2)return
 const spoken=significant([body.prompt,...(Array.isArray(body.history)?body.history:[]).filter(l=>typeof l==='string'&&l.startsWith('User: ')).map(l=>l.slice(6)),...draft.items.map(i=>i.title)].join(' '))
 const close=text=>significant(text).some(w=>spoken.some(v=>kin(v,w)))
 for(const [,topic,a,b] of requests){
  if(!topics.includes(topic)||withoutMemory(body.prompt)&&['notes','projects'].includes(topic))return
  const text=typeof a==='string'?a.slice(0,160):''
  if(topic==='finance'){
   if(a!=null&&a!==''&&!isDay(a))return
   data.finance=financeTotals(p,a||today)
  }else if(topic==='goals'){
   const all=p.items.filter(i=>i.kind==='Goal'&&!i.private),exact=all.filter(i=>wordsOf(i.title).join(' ')===wordsOf(text).join(' '))
   const rows=!text?all:exact.length?exact:all.filter(i=>alike(text,i.title))
   data.goals=rows.slice(0,12).map(i=>({title:shownTitle(i.title,asked),due:i.date,...i.value?{targetGBP:i.value/100,savedGBP:i.saved/100,leftGBP:Math.max(0,i.value-i.saved)/100}:{done:done(i,i.date)}}))
  }else if(topic==='schedule'){
   const from=a||today,to=b||from
   if(!isDay(from)||!isDay(to)||to<from||to>shift(from,31))return
   if(to>shift(from,6)){
    let days=1
    while(shift(from,days)<=to)days++
    data.busy=busyBlocks(p,from,days)
    data.hint='Titles need a span of seven days or a read of one entry.'
    continue
   }
   const groups=knownGroups(p,asked),rows=[]
   for(let d=from;d<=to;d=shift(d,1))for(const i of p.items.filter(i=>visible(i)&&i.kind!=='Goal'&&occurs(i,d)).sort((x,y)=>x.time.localeCompare(y.time)))rows.push([...row(i,d,asked,groups),...done(i,d)?['done']:[]])
   data.schedule=rows.slice(0,40)
  }else if(topic==='entry'){
   if(!significant(text).length)return
   const groups=knownGroups(p,asked)
   data.schedule=p.items.filter(i=>visible(i)&&i.kind!=='Goal'&&alike(text,i.title)).slice(0,close(text)?12:2).map(i=>[...row(i,nextDate(i,today),asked,groups),...done(i,i.date)?['done']:[]])
  }else if(topic==='notes'){
   if(!significant(text).length)return
   const known=close(text)
   data.notes=contextNotes(p,text,'',known?related:[],today,true).filter(n=>known||alike(text,n[0])).slice(0,known?6:2)
  }else if(topic==='projects')data.projects=activeProjects(p).slice(0,12).map(x=>({title:shownTitle(x.title,asked),due:x.due}))
  else if(topic==='groups')data.groups=p.groups.filter(g=>!sensitiveText(g)||named(g,asked)).slice(0,60).map(maskCodes)
  else data.draft=draftContext(draft,asked,true)||''
 }
 return data
}
