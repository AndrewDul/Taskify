import {budgetLabel} from '../shared/languages.ts'
import {blank,budgetAt,clock,dateKey,done,freeSlots,gbp,kinds,minutes,occurs,onDay,planSchema,report,scheduled,shift} from '../shared/planner.ts'
import {clean,preferredStart,preferredTime,sensitiveText,topic} from '../shared/memory.ts'
import {merge} from '../shared/tasky.ts'
import {conflictCount,itemIssue,planIssue} from '../shared/schedule.ts'
import {workspaceCommand} from '../shared/workspace.ts'
import {removable} from '../shared/day-actions.ts'
import {interfaceCodes} from '../shared/control.ts'
import {multiDay} from '../shared/multiday.ts'
import {editBill,billDraft,transfer} from '../shared/finance.ts'
import {alike,wordsOf} from '../shared/words.ts'
import {falseClaim,honestText} from '../shared/draft.ts'
import {changeTopics} from '../shared/history.ts'
import {dueDate} from '../shared/organiser.ts'

// A refused action names its reason. The model gets the English instruction for
// one retry. The person sees the short hint if the second answer also fails.
const reasons={
 format:['Use only the listed tools with valid arguments.','',''],
 time:['A reminder or alarm needs an exact HH:mm time from the user. Ask for it instead of guessing.','Podaj dokładną godzinę.','Please give an exact time.'],
 past:['That time has already passed. Ask for a future time.','Ta godzina już minęła. Podaj przyszły termin.','That time has passed. Choose a future time.'],
 date:['A date is invalid. Use a real YYYY-MM-DD date.','Sprawdź datę.','Check the date.'],
 missing:['No open entry has that name. Use the exact title from schedule or ask which entry.','Nie widzę takiego wpisu. Podaj jego dokładną nazwę.','I cannot see that entry. Give its exact name.'],
 ambiguous:['Several entries match. Ask which one and add its date.','Pasuje kilka wpisów. Który mam zmienić?','Several entries match. Which one should I change?'],
 group:['Unknown group. Use an existing group or add ["group",name] before the entry.','Nie ma takiej grupy. Podaj istniejącą albo poproś o utworzenie nowej.','There is no such group. Name an existing one or ask me to create it.'],
 money:['The amount is missing or invalid. Ask for a positive amount in GBP.','Sprawdź kwotę w GBP.','Check the amount in GBP.'],
 contradiction:['Two actions contradict each other. Keep one or ask.','Te polecenia się wykluczają. Które wybrać?','Those instructions contradict each other. Which one should I use?'],
 private:['Do not store health, financial or security details in memory. Say so briefly.','Nie zapisuję w pamięci danych o zdrowiu, finansach ani haseł.','I do not keep health, financial or security details in memory.'],
 series:['That entry repeats. ["edit",title,{...}] changes the whole series. One date cannot move alone, so ask.','To powtarzający się wpis. Mogę zmienić całą serię albo dodać osobny wpis na ten dzień.','That entry repeats. I can change the whole series or add a separate entry for that day.'],
 order:['The new times break a task dependency. Ask for a later time.','Nowa godzina wypada przed zadaniem, od którego to zależy.','The new time falls before a task it depends on.'],
 space:['The work does not fit those limits. Ask to extend the window or the deadline.','Nie mieści się w podanych godzinach i terminie. Co wydłużyć?','It does not fit those hours and that deadline. What should I extend?'],
 read:['That read is not available. Use a listed topic, ["list"] for expenses and bills, or answer without it.','',''],
 reread:['You already have the data. Answer now.','',''],
 claim:['Never state that something was saved, opened or changed. Use a tool or ask.','',''],
 tool:['A call was not valid:','',''],
 cut:['The answer ended in the middle, so none of it was used. Keep it short.','',''],
 leak:['The message held internal notation. The first element is only what the user reads.','',''],
 empty:['There was neither a message nor an action.','',''],
 title:['An entry has no title. The order is [kind,title,date,time,minutes,group].','Podaj nazwę wpisu.','Give the entry a name.'],
 priority:['Priority is "High", "Medium" or "Low".','Jaki ma być priorytet: wysoki, średni czy niski?','Which priority: high, medium or low?'],
 promise:['There was no action, but the message sounds like a finished change. Add the action, ask what is missing, or end with ["talk"] if the user wanted no change.','',''],
 missed:['These parts of the request are not fulfilled:','',''],
 elsewhere:['That entry is on another day. Ask if it is the one.','Taki wpis jest zapisany na inny dzień. O niego chodzi?','That entry is saved on another day. Is it the one you mean?']
}
export class TurnError extends Error{
 constructor(reason='format',detail=''){
  super('Invalid Tasky action')
  this.reason=Object.hasOwn(reasons,reason)?reason:'format'
  this.detail=detail
 }
 get retry(){return reasons[this.reason][0]+(this.detail?' '+this.detail:'')}
 question(pl){return reasons[this.reason][pl?1:2]}
 // A reason without words for the person is internal, and so is its detail.
 hint(pl){const text=reasons[this.reason][pl?1:2];return text?[text,this.detail].filter(Boolean).join(' '):''}
}
const requireValue=(ok,reason,detail)=>{if(!ok)throw new TurnError(reason,detail)}
function label(v,max=160){
 requireValue(typeof v==='string'&&v.trim()&&v.length<=max&&!/[\u0000-\u001f]/.test(v))
 return v.trim()
}
function day(d){
 requireValue(typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&dateKey(new Date(d+'T12:00'))===d,'date')
 return d
}
function hour(v){
 if(typeof v==='string')v=padded(v)
 requireValue(typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v),'time')
 return v
}
function pennies(amount){
 amount=number(amount)
 requireValue(Number.isFinite(amount)&&amount>=0&&amount<=1e8&&Math.abs(amount*100-Math.round(amount*100))<0.00001,'money')
 return Math.round(amount*100)
}
function length(v){
 v=number(v)
 requireValue(Number.isInteger(v)&&v>=1&&v<=1440)
 return v
}
const same=(a,b)=>clean(a)===clean(b)
// Models often write 8:00, "30" or "£12.50". The value itself is unambiguous.
const number=v=>typeof v==='string'&&/^£?\d+(?:\.\d{1,2})?$/.test(v.trim())?Number(v.trim().replace('£','')):v
const padded=v=>/^\d:[0-5]\d$/.test(v)?'0'+v:v
function unique(values,key,reason){
 const hits=values.filter(v=>same(v,key))
 requireValue(hits.length===1,reason)
 return hits[0]
}
const names=['Today','Calendar','Tasks','Study','Shopping','Goals','Finance','Routines','Insights','Health','Work','Chat']
const panels={Settings:'Settings',Reminders:'Reminders',Search:'Search',Memory:'Tasky memory',Privacy:'Privacy',Workspace:'Customise workspace',Focus:'Focus',Budget:'Monthly budget',Account:'Account',Install:'Install Taskify'}
// Accept a listed value in any letter case. Anything else is refused.
const listed=(values,v)=>typeof v==='string'?values.find(x=>x.toLowerCase()===v.trim().toLowerCase())??v:v
const repeats=['Once','Daily','Weekdays','Weekly','Monthly'],priorities=['High','Medium','Low']
const uiTools=['open','form','theme','search','timer','language','menu','undo','play']
const gifts=['heart','sweet','flower','balloon','kiss','tour']
function navigation([op,key,a,b,c],group,selected){
 if(op==='timer'&&typeof a==='string'&&/^\d+$/.test(a))a=Number(a)
 if(op==='search'&&!key)return {mode:'panel',target:'Search'}
 if(op==='undo')return {mode:op,target:''}
 let target=label(key)
 target=op==='form'?listed([...kinds,'Bill'],target):op==='open'?listed([...names,...Object.keys(panels),'CheckIn'],target):op==='search'?target:target.toLowerCase()
 if(op==='form'&&[...kinds,'Bill'].includes(target))return {mode:op,target}
 if(op==='search')return {mode:op,target}
 if(op==='theme'&&['light','dark'].includes(target))return {mode:op,target:target==='light'?'pearl':'dark'}
 if(op==='play'&&gifts.includes(target))return {mode:op,target}
 if(op==='menu'&&['open','close'].includes(target))return {mode:op,target}
 if(op==='language'){
  const code=interfaceCodes.find(c=>c.toLowerCase()===target||c==='zh-CN'&&/^zh\b/.test(target))
  requireValue(code)
  return {mode:op,target:code}
 }
 if(op==='timer'&&['start','pause','reset'].includes(target)&&
    (a==null||Number.isInteger(a)&&a>=1&&a<=180))return {mode:op,target,minutes:a??undefined}
 requireValue(op==='open')
 if(target==='Calendar')return {mode:'calendar',target:day(a||selected),view:b?unique(['Day','Week','Month'],b):undefined,group:c?group(c):undefined}
 if(target==='CheckIn')return {mode:'check',target:''}
 if(Object.hasOwn(panels,target))return {mode:'panel',target:panels[target]}
 // Tasks open on one of their three lists, Finance on a chosen month.
 if(target==='Tasks'&&a)return {mode:'tasks',target:unique(['Open','Done','All'],a)}
 if(target==='Finance'&&a)return {mode:'page',target,month:day(a)}
 if(names.includes(target))return {mode:'page',target:target==='Chat'?'Tasky':target}
 return {mode:'group',target:group(target)}
}
const closes=v=>v.mode==='page'&&v.target==='Tasky'
const settles=v=>['theme','language','menu','timer','undo','play'].includes(v.mode)
const floats=v=>['panel','form','search','check'].includes(v.mode)
// One page and one window fit on screen, so the last request of each stays.
// A return to chat after opening a module is redundant. After a setting or a
// timer it is a request of its own.
function arrangeViews(steps){
 const views=[]
 for(const step of steps){
  if(views.some(v=>JSON.stringify(v)===JSON.stringify(step)))continue
  requireValue(!settles(step)||!views.some(v=>v.mode===step.mode),'contradiction')
  if(closes(step)&&views.some(v=>!settles(v)))continue
  views.push(step)
 }
 const page=views.findLastIndex(v=>!settles(v)&&!floats(v)),popup=views.findLastIndex(floats)
 const kept=views.filter((v,i)=>settles(v)||i===page||i===popup&&popup>page)
 return {views:kept,hidden:views.some(v=>!kept.includes(v)&&!closes(v))}
}
function normaliseCall(cmd){
 requireValue(Array.isArray(cmd)&&cmd.length<=10&&typeof cmd[0]==='string')
 if(cmd[0]==='Plan'&&cmd.length===2&&Array.isArray(cmd[1])&&kinds.includes(cmd[1][0]))cmd=cmd[1]
 const [name,...args]=cmd
 const kind=[...kinds,'Bill'].find(k=>same(k,name))
 if(!kind)return cmd
 if(typeof args[2]==='string')args[2]=padded(args[2])
 args[3]=number(args[3]);args[5]=number(args[5])
 const [title,date,time,minutes,group]=args
 // Accept omitted monetary placeholder for non-financial appointments.
 if(repeats.includes(listed(repeats,args[5]))&&args.length<=8)args.splice(5,0,null)
 // An empty text means an omitted field. Only an empty time has a meaning.
 for(const n of [1,3,4,5,6,7,8])if(args[n]==='')args[n]=null
 args[6]=listed(repeats,args[6]);args[7]=listed(priorities,args[7])
 const [amount,...more]=args.slice(5)
 const space=group==='Study'?'University':group==='Shopping'?'Home':group
 const type=kind==='Task'&&group==='Shopping'?'Shopping':kind
 return [type,title,date,time,minutes===0||minutes==='0'?null:minutes,space,amount,...more]
}
const entryTools=['move','edit','remove','done','reopen','deposit','withdraw','shift','replan','order']
const known=[...kinds,'Bill',...uiTools,...entryTools,'remind','sessions','budget','reserve','costs','estimate','group','remember','replace','forget','rename','moveGroup','removeGroup','removeDay','list','afford','cancel','keep','setting','area','section','groupType','project','deadline','editBill']
export const tools=[...known,'read','wants','screen']
const kindWords={Task:'zadania',Event:'spotkania',Study:'nauke',Shopping:'zakupy',Habit:'nawyki',Expense:'wydatki',Goal:'cele'}
const amountOnly=['Expense','Shopping','Goal']

// The day in the person's own words, if there is one.
const namedDay=(text,today)=>dueDate(clean(text),today)||(/\b(?:dzis\w*|today\w*)\b/.test(clean(text))?today:undefined)
export function decodeTurn(value,p,now=new Date(),selected=dateKey(now),pl=true,draft=[],request=''){
 requireValue(Array.isArray(value)&&value.length>=1&&value.length<=42)
 if(known.includes(value[0])&&(value.length===1||['string','number'].includes(typeof value[1])))value=['',value]
 // Providers sometimes wrap all calls in a single list.
 const [response,...tail]=value
 // An empty form next to a ready entry of the same kind has no purpose.
 const calls=(tail.length===1&&Array.isArray(tail[0])&&tail[0].every(Array.isArray)?tail[0]:tail).map(normaliseCall)
 const actions=calls.filter((a,n,all)=>!(a[0]==='form'&&all.slice(n+1).some(b=>b[0]===a[1])))
 // What each action really did. The check of wishes reads this, not the words.
 const trace=[]
 let step={}
 requireValue(typeof response==='string'&&response.length<=5000)
 const pending=(Array.isArray(draft)?draft:draft?.items||[]).map(i=>({...i}))
 const today=dateKey(now),minute=now.getHours()*60+now.getMinutes()
 const t=(a,b)=>pl?a:b
 const change={},steps=[],notes=[],facts=[],removals=new Set(),skipped=[],lists=[]
 let items=[],screen=false,cancel=false,keep=false,discarded=false,previous
 const groups=()=>[...p.groups,...change.groups||[]]
 // The model repeats the user's words, so one group with a longer or inflected
 // name is enough. Several candidates become a question.
 function group(name){
  const key=label(name,42),all=groups(),exact=all.filter(g=>same(g,key)),near=exact.length?exact:all.filter(g=>alike(key,g))
  requireValue(near.length>0,'group')
  requireValue(near.length===1,'ambiguous',near.slice(0,4).join(', '))
  if(!exact.length&&wordsOf(near[0]).length>wordsOf(key).length)notes.push('„'+key+'” · '+t('grupa „','group “')+near[0]+t('”.','”.'))
  return near[0]
 }
 const editable=i=>!i.private&&i.kind!=='Medication'
 const where=i=>'„'+i.title+'” '+i.date+(i.time?' '+i.time:'')
 // The model does not see draft titles, so a reply adds to the draft or changes
 // part of it. Only an explicit cancel starts again.
 const restart=actions.some(a=>a[0]==='cancel'&&a.length===1)
 function useDraft(){
  if(keep)return
  keep=true
  items=[...pending.map(i=>items.find(n=>n.id===i.id)||i),...items.filter(n=>!pending.some(i=>i.id===n.id))]
 }
 function put(item){
  step.ids?.add(item.id)
  items=items.some(i=>i.id===item.id)?items.map(i=>i.id===item.id?item:i):[...items,item]
  return item
 }
 // Find one entry in the draft or the saved plan. Ask when more than one fits.
 function find(title,date,allowed=editable,removing=false){
  const latest=typeof title==='string'&&title.match(/^last:(\w+)$/)
  const current=new Map([...pending,...items].map(i=>[i.id,i]))
  const number=typeof title==='string'&&title.match(/^#(\d+)$/)
  if(number){
   const own=pending[Number(number[1])-1]
   requireValue(own&&items.some(i=>i.id===own.id)&&allowed(own),'missing')
   return current.get(own.id)
  }
  const pool=[...p.items.map(i=>current.get(i.id)||i),...[...current.values()].filter(i=>!p.items.some(x=>x.id===i.id))]
   .filter(i=>editable(i)&&allowed(i)&&!removals.has(i.id))
  if(latest){
   const rows=pool.filter(i=>latest[1]==='Bill'?i.bill:i.kind===latest[1]&&!i.bill)
   requireValue(rows.length,'missing')
   return rows.reduce((a,b)=>b.date>=a.date?b:a)
  }
  const wanted=label(title)
  requireValue(!same(wanted,'Private entry'),'missing')
  if(date)day(date)
  const onDate=i=>!date||i.date===date||occurs(i,date)
  let rows=pool.filter(i=>same(i.title,wanted)&&onDate(i))
  const exact=rows.length>0
  // An entry with exactly this name that does not fit, or a private one, is not a reason to take another.
  if(!exact&&![...p.items,...current.values()].some(i=>same(i.title,wanted)))rows=pool.filter(i=>alike(wanted,i.title)&&onDate(i))
  // Models tend to give today as the current date. A single entry with exactly
  // this name is taken and pointed out, unless the person named a day.
  if(!rows.length&&date){
   const other=pool.filter(i=>same(i.title,wanted)&&!done(i,i.date))
   if(other.length===1){
    const [i]=other,named=namedDay(request,today)
    if(removing||(named?named!==i.date:date!==today))throw new TurnError('elsewhere',i.date)
    notes.push(t('Biorę wpis ','Taking ')+where(i)+'.')
    return i
   }
  }
  const open=rows.filter(i=>!done(i,i.date)&&(i.repeat!=='Once'||!scheduled(i)||i.date>=today))
  if(rows.length>1&&open.length)rows=open
  requireValue(rows.length>0,'missing',wanted)
  requireValue(rows.length===1,'ambiguous',rows.slice(0,4).map(where).join(', '))
  if(!exact&&wordsOf(rows[0].title).length>wordsOf(wanted).length)notes.push('„'+wanted+'” · '+t('wybieram „','taking “')+rows[0].title+t('”. Popraw, jeśli chodzi o inny wpis.','”. Correct me if you mean another entry.'))
  return rows[0]
 }
 const inDraft=i=>pending.some(x=>x.id===i.id)
 function patch(old,values){
  if(inDraft(old))useDraft()
  return put({...old,...values})
 }
 // Reuse the draft entry when the reply repeats it, so an omitted field or a
 // link to the saved original survives a correction.
 const used=new Set()
 function adopt(kind,title,date,time){
  if(keep||restart||!pending.length)return
  const rows=pending.filter(i=>!used.has(i.id)&&i.kind===kind&&same(i.title,title))
  const hit=rows.find(i=>i.date===date&&i.time===time)||rows.find(i=>i.time===time)||rows[0]
  if(hit)used.add(hit.id)
  return hit
 }
 // Notes can hold titles and amounts, so they stay on this device. The history
 // only gets these neutral remarks.
 const memos=new Set(),remarks={time:'An exact reminder time is still missing.',money:'An amount is still missing.',past:'One entry was left out because its time has passed.'}
 const skip=(reason,text)=>{step.skipped=reason;skipped.push(reason);notes.push(text);if(remarks[reason])memos.add(remarks[reason])}
 const patches=actions.some(([op,title,...rest])=>{
  if(op==='keep')return true
  if(!['move','edit','remove','order','done'].includes(op)||typeof title!=='string')return false
  return /^#\d+$/.test(title)||pending.some(i=>same(i.title,title)||alike(title,i.title))&&!actions.some(([k,name])=>kinds.includes(k)&&name===title)
 })
 if(patches)useDraft()
 for(let cmd of actions){
  step={op:cmd[0],cmd,at:calls.indexOf(cmd),ids:new Set(),removed:[]}
  trace.push(step)
  if(cmd[0]==='remind'){
   requireValue(cmd.length<=4)
   const old=reminded(cmd)
   if(old==='time'){skip('time',t('Podaj dokładną godzinę przypomnienia. Nie dodałem go do szkicu.','Give an exact reminder time. I left it out of the draft.'));continue}
   if(old)continue
   cmd=['Task',cmd[1],cmd[2],cmd[3],null,null,null,null,null,true]
  }
  const [op,key,a,b,c,g,money,repeat,priority,alert]=cmd
  if(uiTools.includes(op)){
   requireValue(cmd.length<=5)
   steps.push(navigation(cmd,group,selected))
   continue
  }
  if(op==='keep'){requireValue(cmd.length===1);continue}
  if(op==='screen'){requireValue(actions.length===1&&cmd.length===1);screen=true;continue}
  if(op==='cancel'){
   requireValue(cmd.length===1||key==='private')
   if(key==='private')discarded=true
   else cancel=true
   continue
  }
  if(kinds.includes(op)||op==='Bill'){
   const kind=op==='Bill'?'Expense':op
   requireValue(typeof key!=='string'||!/^\d{4}-\d{2}-\d{2}$|^\d{1,2}:\d{2}$/.test(key.trim()),'title')
   const title=key==null&&['Alarm','Medication'].includes(op)?t(op==='Alarm'?'Pobudka':'Przypomnienie',op==='Alarm'?'Wake up':'Reminder'):label(key)
   requireValue(b==null||b===''||b==='after'||hour(b))
   if(a)day(a)
   const old=op==='Medication'?undefined:adopt(kind,title,a,b)
   const space=g?group(g):old?.group||(op==='Study'?'University':op==='Medication'?'Health':'Personal')
   const i=old?{...old,group:space}:blank(kind,a||today,space)
   i.title=title
   if(a)i.date=a
   if(b!=null)i.time=b
   if(b==='after'){
    if(op==='Medication'||op==='Alarm'){skip('time',t('Podaj dokładną godzinę przypomnienia. Nie ustalam jej na podstawie innych punktów.','Give an exact reminder time. I do not work it out from other entries.'));continue}
    requireValue(previous?.time&&Number.isInteger(previous.duration))
    // Leave a few minutes after an alarm, which has no length of its own.
    const end=minutes(previous.time)+(previous.kind==='Alarm'?5:previous.duration)
    i.date=shift(previous.date,Math.floor(end/1440))
    i.time=clock(end)
   }
   if(c!=null&&c!=='')i.duration=length(c)
   if(repeat)i.repeat=repeat
   if(priority){requireValue(priorities.includes(priority),'priority');i.priority=priority}
   if(alert!=null){requireValue(typeof alert==='boolean');i.remind=alert}
   if(money!=null){requireValue(op==='Bill'||amountOnly.includes(op),'money');i.value=pennies(money)}
   if(op==='Bill'){i.bill=true;i.repeat=repeat||old?.repeat||'Monthly'}
   if(op==='Goal'){
    if(i.value)delete i.objective
    else i.objective=true
   }
   if(op==='Expense'&&!i.value||op==='Bill'&&!i.value){skip('money','„'+i.title+'” · '+t('Podaj kwotę w GBP.','Give the amount in GBP.'));continue}
   if(op==='Alarm'||op==='Medication'){
    if(!i.time){skip('time',(op==='Alarm'?'„'+i.title+'” · ':'')+t('Podaj dokładną godzinę przypomnienia. Nie dodałem go do szkicu.','Give an exact reminder time. I left it out of the draft.'));continue}
    i.duration=1;i.remind=true
    if(op==='Medication')i.private=true
   }
   const twin=x=>x.kind===i.kind&&(i.kind==='Alarm'||same(i.title,x.title))&&x.time===i.time&&(x.date===i.date||x.repeat!=='Once'&&i.repeat==='Once'&&scheduled(x)&&occurs(x,i.date))&&
    (i.kind==='Alarm'||x.group===i.group)&&(!amountOnly.includes(i.kind)||x.value===i.value)
   if(i.time)previous=i
   if(items.some(x=>x.id!==i.id&&twin(x))){
    // Two coffees at the same price are two costs. Any other exact repeat is one entry.
    if(i.kind!=='Expense'){step.same=items.find(x=>x.id!==i.id&&twin(x));continue}
    notes.push(t('Dwa takie same wydatki: „','Two equal expenses: “')+i.title+t('”. Usuń jeden, jeśli to pomyłka.','”. Remove one if that is a mistake.'))
   }
   if(i.kind==='Goal'&&!a&&!old)notes.push('„'+i.title+'” · '+t('Nie podano terminu, więc szkic ma dzisiejszą datę. Podaj inną, jeśli trzeba.','No due date given, so the draft uses today. Give another one if needed.'))
   const stored=!amountOnly.includes(i.kind)&&p.items.find(x=>x.id!==i.id&&twin(x)&&(x.repeat!=='Once'||!done(x,x.date)))
   if(stored){
    notes.push(t('Już zapisane, bez powielania: ','Already saved, not repeated: ')+(editable(stored)?'„'+stored.title+'” ':'')+i.date+' '+stored.time)
    if(!i.time)previous=undefined
    step.same=stored
    skipped.push('')
    continue
   }
   const stale=i.remind&&!!i.time&&i.repeat==='Once'&&(i.date<today||i.date===today&&minutes(i.time)<=minute)
   if(stale&&['Alarm','Medication'].includes(i.kind)){
    skip('past',(i.kind==='Alarm'?'„'+i.title+'” ':t('Przypomnienie ','Reminder '))+i.time+' · '+t('ta godzina już minęła, więc pomijam ten punkt.','that time has passed, so I left it out.'))
    continue
   }
   if(stale&&!old){
    i.remind=false
    notes.push('„'+i.title+'” '+i.time+' · '+t('godzina minęła, więc wpis jest bez przypomnienia.','the time has passed, so this entry has no reminder.'))
   }
   if(op==='Medication')change.grantHealth=true
   put(i)
   continue
  }
  if(['budget','reserve','costs','estimate'].includes(op)){
   // The income may carry the month in the place of a field, as the guide says.
   const month=typeof a==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(a),field=op==='budget'?(month?'income':a||'income'):op
   requireValue(['income','costs','estimate','reserve'].includes(field)&&cmd.length<=4)
   const date=day((op==='budget'&&!month?b:a)||today)
   requireValue(!change.budget||change.budget[field]===undefined&&change.budgetDate.slice(0,7)===date.slice(0,7),'contradiction')
   change.budgetDate=date
   change.budget={...change.budget,[field]:pennies(key)}
   step.field=field;step.pennies=pennies(key)
   notes.push(date.slice(0,7)+' · '+budgetLabel(field,pl)+' · '+gbp(budgetAt(p,date)[field])+' → '+gbp(change.budget[field]))
   continue
  }
  if(op==='remember'){
   const fact=label(key,240)
   requireValue(!sensitiveText(fact),'private')
   facts.push(fact)
  }else if(op==='forget'||op==='replace'){
   const wanted=label(key,300)
   let rows=p.memory.filter(n=>same(n,wanted))
   if(!rows.length)rows=p.memory.filter(n=>alike(wanted,n))
   requireValue(rows.length>0,'missing',wanted)
   requireValue(rows.length===1,'ambiguous',rows.slice(0,3).map(n=>'„'+n+'”').join(', '))
   requireValue(!change.forget,'contradiction')
   change.forget=rows[0]
   if(op==='replace'){
    const fact=label(a,240)
    requireValue(!sensitiveText(fact),'private')
    facts.push(fact)
   }
  }else if(op==='group'){
   const name=label(key,42)
   requireValue(!groups().some(x=>same(x,name)),'group')
   if(a!=null){
    const result=workspaceCommand('dodaj grupe '+name+' do '+label(a,42),merge(p,change))
    requireValue(result?.change?.layout,'group')
    change.layout=result.change.layout
   }
   change.groups=[...change.groups||[],name]
  }else if(['rename','moveGroup','removeGroup','area','section','groupType'].includes(op)){
   // Reuse the reviewed workspace rules. The names come from checked values.
   const layouts=['area','section','groupType'].includes(op)
   if(op==='area'&&key==='rename')label(b,42)
   const target=layouts?label(op==='area'?a:key,42):group(label(key,42))
   requireValue(layouts||!change.rename&&!change.removeGroup,'contradiction')
   const phrase={area:()=>({add:'dodaj sfere '+target,remove:'usun sfere '+target,rename:'zmien nazwe sfery '+target+' na '+b,position:'ustaw sfere '+target+' na pozycje '+b})[key],
    section:()=>({show:'pokaz ',hide:'ukryj '})[a]+target,groupType:()=>'ustaw grupe '+group(target)+' na '+kindWords[a]}
   const q=layouts?phrase[op]():op==='rename'?'zmien nazwe grupy '+target+' na '+label(a,42):op==='moveGroup'?'przenies grupe '+target+' do '+label(a,42):'usun grupe '+target
   requireValue(q&&!q.includes('undefined'))
   const result=workspaceCommand(q,merge(p,change))
   requireValue(result?.change,'group')
   const {groups:added,...rest}=result.change
   Object.assign(change,rest)
   if(added?.length)change.groups=[...new Set([...change.groups||[],...added])]
  }else if(op==='removeDay'){
   const date=day(key)
   requireValue(!change.removeDay,'contradiction')
   const ids=p.items.filter(i=>removable(i,date)).map(i=>i.id)
   requireValue(ids.length>0,'missing')
   change.removeDay={date,ids}
  }else if(op==='move'){
   // The optional last value names the current date when titles repeat.
   const i=find(key,c||undefined,i=>['Task','Study','Event','Alarm'].includes(i.kind))
   const date=a?day(a):i.date,time=b==null?i.time:b===''?'':hour(b)
   requireValue(i.repeat==='Once','series')
   patch(i,{date,time})
  }else if(op==='edit'){
   const i=find(key,b||undefined)
   requireValue(a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length)
   const values={}
   for(const [name,v] of Object.entries(a)){
    if(name==='title')values.title=label(v)
    else if(name==='date'){requireValue(i.repeat==='Once','series');values.date=day(v)}
    else if(name==='time')values.time=v===''||v===null?'':hour(v)
    else if(name==='minutes'||name==='duration')values.duration=length(v)
    else if(name==='group')values.group=group(v)
    else if(name==='GBP'){requireValue(amountOnly.includes(i.kind),'money');values.value=pennies(v);if(i.kind==='Goal')values.objective=undefined}
    else if(name==='repeat')values.repeat=listed(repeats,v)
    else if(name==='priority'){values.priority=listed(priorities,v);requireValue(priorities.includes(values.priority),'priority')}
    else if(name==='alert'){requireValue(typeof v==='boolean');values.remind=v}
    else if(name==='until')values.end=v===''||v===null?'':day(v)
    else if(name==='notes'){requireValue(typeof v==='string'&&v.length<=1200);values.notes=v}
    else requireValue(false)
   }
   if(i.repeat!=='Once'&&!inDraft(i))notes.push('„'+i.title+'” · '+t('zmiana dotyczy całej serii.','this changes the whole series.'))
   patch(i,values)
  }else if(op==='remove'){
   const i=find(key,a||undefined,editable,true)
   step.removed.push(i)
   if(inDraft(i)){
    useDraft();items=items.filter(x=>x.id!==i.id)
    if(p.items.some(x=>x.id===i.id))notes.push('„'+i.title+'” · '+t('zmiana znika ze szkicu, zapisany wpis zostaje.','the change leaves the draft, the saved entry stays.'))
   }
   else{
    items=items.filter(x=>x.id!==i.id)
    removals.add(i.id)
    if(i.repeat!=='Once')notes.push('„'+i.title+'” · '+t('usunięcie obejmie całą serię.','this removes the whole series.'))
   }
  }else if(op==='done'||op==='reopen'){
   const i=find(key,a||undefined,i=>i.kind!=='Expense'&&(i.kind!=='Goal'||!!i.objective)||!!i.bill)
   const date=i.repeat==='Once'?i.date:day(a||today)
   requireValue(i.repeat==='Once'||occurs(i,date),'missing',key+' '+date)
   if(done(i,date)===(op==='done')){
    step.same=i
    skipped.push('')
    notes.push('„'+i.title+'” · '+(op==='done'?t('ten wpis jest już oznaczony jako wykonany.','this entry is already done.'):t('ten wpis jest już otwarty.','this entry is already open.')))
    continue
   }
   patch(i,{checks:op==='done'?[...i.checks,date]:i.checks.filter(d=>d!==date)})
   notes.push('„'+i.title+'” '+date+' · '+(op==='done'?t('do oznaczenia jako wykonane','to mark as done'):t('do ponownego otwarcia','to reopen')))
  }else if(op==='deposit'||op==='withdraw'){
   const goals=i=>i.kind==='Goal'&&!i.objective
   const single=[...pending,...p.items].filter(goals)
   const i=key==null&&single.length===1?single[0]:find(key,undefined,goals)
   const amount=pennies(a)*(op==='deposit'?1:-1)
   requireValue(amount&&i.saved+amount>=0,'money')
   step.pennies=Math.abs(amount)
   patch(i,transfer(i,amount,today,today))
   notes.push('„'+i.title+'” · '+gbp(i.saved)+' → '+gbp(i.saved+amount)+' / '+gbp(i.value))
  }else if(op==='order'){
   const later=find(key,undefined,i=>['Task','Study'].includes(i.kind)&&i.repeat==='Once')
   const first=a==null?undefined:find(a,undefined,i=>['Task','Study'].includes(i.kind)&&i.repeat==='Once')
   patch(later,{after:first?.id})
   notes.push(first?'„'+later.title+'” '+t('po','after')+' „'+first.title+'”':'„'+later.title+'” · '+t('bez zależności','no dependency'))
  }else if(op==='setting'){
   if(key==='travel'||key==='rest'){
    requireValue(Number.isInteger(a)&&a>=0&&a<=(key==='travel'?180:60))
    change[key]=a
    notes.push((key==='travel'?t('Domyślny dojazd w jedną stronę','Default travel each way'):t('Przerwa między zadaniami','Break between tasks'))+' · '+(p[key]||0)+' → '+a+' min')
   }else{
    requireValue(typeof a==='boolean'&&['patterns','suggestions'].includes(key))
    if(key==='patterns')change.learn=a
    else change.nudges={mode:a?'on':'off'}
    notes.push((key==='patterns'?t('Wzorce planowania','Planning patterns'):t('Propozycje Tasky’ego','Suggestions from Tasky'))+' · '+(a?t('włączone','on'):t('wyłączone','off'))+(key==='patterns'&&!a?'. '+t('Zebrane pomiary zostaną usunięte.','Collected measurements will be erased.'):''))
   }
  }else if(op==='project'){
   const title=label(key,120),due=day(a)
   requireValue(!change.project&&['Goal','Trip'].includes(b??'Goal')&&!(p.projects||[]).some(x=>same(x.title,title)),'contradiction')
   change.project={kind:b??'Goal',title,due,steps:[]}
   if(c)for(const step of c)change.project.steps.push(find(step,undefined,scheduled).id)
  }else if(op==='deadline'){
   const rows=(p.projects||[]).filter(x=>same(x.title,label(key,120))||alike(key,x.title))
   requireValue(rows.length>0,'missing',key)
   requireValue(rows.length===1,'ambiguous',rows.map(x=>'„'+x.title+'” '+x.due).join(', '))
   change.projectDue={title:rows[0].title,due:day(a)}
   notes.push('„'+rows[0].title+'” · '+rows[0].due+' → '+a)
   const late=p.items.filter(i=>rows[0].steps.includes(i.id)&&!done(i,i.date)&&i.date>a&&editable(i))
   if(late.length)notes.push(t('Po nowym terminie zostają: ','Still planned after the new deadline: ')+late.slice(0,4).map(where).join(', '))
  }else if(op==='editBill'){
   const i=find(key,undefined,i=>!!i.bill&&i.repeat!=='Once'),when=day(a)
   requireValue(['once','future'].includes(b)&&c&&typeof c==='object'&&occurs(i,when)&&!inDraft(i),'date')
   const fresh=c.remove===true?undefined:{...billDraft(i,when,b),...c.GBP!=null?{value:pennies(c.GBP)}:{},...c.date?{date:day(c.date)}:{}}
   let next
   try{next=editBill(p,i,when,b,fresh)}catch(error){throw new TurnError('contradiction',error.message)}
   for(const item of next.items)if(!p.items.includes(item))put(item)
   notes.push('„'+i.title+'” '+when+' · '+(fresh?gbp(i.value)+' → '+gbp(fresh.value):t('bez tej płatności','without this payment'))+(b==='future'?t(' · od tej daty',' · from this date on'):''))
  }else if(op==='shift')shiftDay(cmd)
  else if(op==='replan'){
   const from=day(key),when=[today,shift(today,1),shift(today,2)].indexOf(from)
   requireValue(when>=0&&(a==null||Number.isInteger(a)&&a>=2&&a<=7),'date')
   if(pending.length)useDraft()
   const result=multiDay('nie mam czasu '+['dzis','jutro','pojutrze'][when]+', przeplanuj zadania na kolejne '+(a||3)+' dni',merge(p,{items}),now)
   requireValue(result?.change?.items?.length,'space',result&&!result.change?result.text:'')
   for(const item of result.change.items)put(item)
   const left=onDay(p,from).filter(i=>editable(i)&&!done(i,from)&&!items.some(x=>x.id===i.id))
   if(left.length)notes.push(t('Bez zmian: ','Left in place: ')+left.map(i=>'„'+i.title+'”'+(i.time?' '+i.time:'')).join(', '))
  }else if(op==='sessions')spread(cmd)
  else if(op==='list')lists.push(listing(key,a,b))
  else if(op==='afford'){
   const price=pennies(key),free=report(p,today).free
   requireValue(price>0,'money')
   lists.push(t('Dostępne w tym miesiącu: ','Available this month: ')+gbp(free)+'\n'+t('Po zakupie za ','After spending ')+gbp(price)+': '+gbp(free-price))
  }else requireValue(false)
 }
 // A reminder rings. It joins the entry it is about, if there is exactly one.
 function reminded([,title,date,time]){
  const wanted=label(title)
  if(date)day(date)
  const at=time?hour(time):''
  const current=new Map([...pending,...items].map(i=>[i.id,i]))
  const pool=[...p.items.map(i=>current.get(i.id)||i),...[...current.values()].filter(i=>!p.items.some(x=>x.id===i.id))]
   .filter(i=>editable(i)&&scheduled(i)&&!removals.has(i.id)&&!done(i,i.date)&&(!date||i.date===date)&&(!at||!i.time||i.time===at)&&(i.repeat!=='Once'||i.date>=today))
  const exact=pool.filter(i=>same(i.title,wanted)),rows=exact.length?exact:at?[]:pool.filter(i=>alike(wanted,i.title))
  if(rows.length===1&&(at||rows[0].time)){
   patch(rows[0],{remind:true,...at?{time:at}:{}})
   notes.push('„'+rows[0].title+'” '+(at||rows[0].time)+' · '+t('z przypomnieniem','with a reminder'))
   return rows[0]
  }
  requireValue(rows.length<2,'ambiguous',rows.slice(0,4).map(where).join(', '))
  return at?undefined:'time'
 }
 // Move every flexible entry of a day together. Anything left in place is named.
 function shiftDay([,from,delta,options={}]){
  const date=day(from)
  requireValue(Number.isInteger(delta)&&Math.abs(delta)<=1440&&options&&typeof options==='object')
  const {to,only,except=[],start}=options
  const target=to?day(to):date
  requireValue(delta!==0||target!==date)
  requireValue(target>=today,'past')
  requireValue((!only||Array.isArray(only)&&only.every(k=>['Task','Study','Event'].includes(k)))&&Array.isArray(except))
  if(start)hour(start)
  if(pending.some(i=>i.date===date))useDraft()
  const pool=[...items,...p.items.filter(i=>!items.some(x=>x.id===i.id)&&!removals.has(i.id))].filter(i=>(i.date===date||i.repeat!=='Once'&&occurs(i,date))&&!done(i,date)&&scheduled(i))
  const fixed=new Set(except.map(title=>{
   const rows=pool.filter(i=>editable(i)&&(same(i.title,label(title))||alike(title,i.title)))
   requireValue(rows.length>0,'missing',title)
   return rows.map(i=>i.id)
  }).flat())
  const moving=pool.filter(i=>editable(i)&&i.repeat==='Once'&&['Task','Study','Event'].includes(i.kind)&&(!only||only.includes(i.kind))&&!fixed.has(i.id)&&(!start||i.time>=start)&&(i.time||target!==date)&&(start||date!==today||!i.time||minutes(i.time)>minute))
  requireValue(moving.length>0,'missing')
  for(const i of moving){
   const at=i.time?minutes(i.time)+delta:0
   const moved={...i,date:shift(target,i.time?Math.floor(at/1440):0),time:i.time?clock((at+1440)%1440):''}
   requireValue(moved.date>today||moved.date===today&&(!moved.time||minutes(moved.time)>minute||!!start),'past')
   put(moved)
  }
  const left=pool.filter(i=>!moving.includes(i)&&i.time)
  const open=left.filter(editable)
  if(left.length)notes.push(t('Bez zmian: ','Left in place: ')+[...open.map(i=>'„'+i.title+'” '+i.time),...left.length>open.length?[t('prywatne wpisy','private entries')]:[]].join(', '))
 }
 // Split a workload into sessions before a deadline, inside the daily window.
 function spread([,title,total,session,until,options={}]){
  const name=label(title),last=day(until)
  total=number(total);session=number(session)
  requireValue(Number.isInteger(total)&&total>=5&&total<=6000&&Number.isInteger(session)&&session>=5&&session<=480&&options&&typeof options==='object')
  // Without given hours the app applies a saved preference itself.
  const usual=preferredTime(p.memory,options.kind==='Task'?'work':'study')
  const {from=today,start=usual?clock(preferredStart(usual)):'09:00',end='21:00',group:space,kind='Study',perDay=1,after,days}=options
  requireValue(['Study','Task'].includes(kind)&&Number.isInteger(perDay)&&perDay>=1&&perDay<=8)
  requireValue(!days||Array.isArray(days)&&days.every(d=>Number.isInteger(d)&&d>=1&&d<=7))
  const opens=minutes(hour(start)),closes=minutes(hour(end))
  requireValue(closes>opens&&last>=today,'date')
  const place=space?group(space):kind==='Study'?'University':'Personal'
  const before=after?find(after,undefined,i=>['Task','Study'].includes(i.kind)&&i.repeat==='Once'):undefined
  const plan=()=>merge({...p,items:p.items.filter(i=>!removals.has(i.id))},{items})
  let date=[day(from),today,before?.date||today].sort().at(-1),left=total,count=0
  while(left>0&&date<=last&&count<40){
   const weekday=(new Date(date+'T12:00').getDay()+6)%7+1
   if(!days||days.includes(weekday)){
    for(let n=0;n<perDay&&left>0;n++){
     const size=Math.min(session,left)
     let earliest=opens
     if(date===today)earliest=Math.max(earliest,minute+1)
     if(before?.date===date)earliest=Math.max(earliest,before.time?minutes(before.time)+before.duration:1440)
     const time=earliest<closes&&freeSlots(plan(),date,Math.ceil(earliest/5)*5,closes,size,1,count?10:0)[0]
     if(!time)break
     put({...blank(kind,date,place),title:name,time,duration:size,...before&&!count?{after:before.id}:{}})
     left-=size;count++
    }
   }
   date=shift(date,1)
  }
  requireValue(count>0,'space')
  if(left>0)notes.push('„'+name+'” · '+t('do ','by ')+last+t(' mieści się ',' there is room for ')+(total-left)+t(' z ',' of ')+total+' min. '+t('Wydłuż godziny albo termin.','Extend the hours or the deadline.'))
 }
 // The application writes these lists. The provider never receives their content.
 function listing(what,date,name){
  const pick=rows=>{
   if(name==null||name==='')return rows
   const exact=rows.filter(i=>same(i.title,label(name)))
   return exact.length?exact:rows.filter(i=>alike(name,i.title))
  }
  const at=date?day(date):today
  const row=(i,d=i.date)=>[d,i.time,i.private||i.kind==='Medication'?t('Prywatne przypomnienie','Private reminder'):i.title].filter(Boolean).join(' · ')
  const wrap=(title,rows)=>title+'\n'+(rows.join('\n')||t('Brak wpisów.','No entries.'))
  const month=at.slice(0,7),stats=report(p,at)
  if(what==='day')return wrap(at,onDay(p,at).filter(i=>!done(i,at)).map(i=>row(i,at)))
  if(what==='week')return wrap(at+' – '+shift(at,6),Array.from({length:7},(_,n)=>shift(at,n)).flatMap(d=>onDay(p,d).filter(i=>!done(i,d)).map(i=>row(i,d))))
  if(what==='bills')return wrap(t('Rachunki ','Bills ')+month,stats.bills.filter(b=>pick(stats.bills.map(x=>x.item)).includes(b.item)).map(b=>b.date+' · '+b.item.title+' · '+gbp(b.item.value)+' · '+(b.paid?t('opłacony','paid'):t('do zapłaty','to pay'))))
  if(what==='expenses')return wrap(t('Wydatki ','Expenses ')+month+(name?'':' · '+gbp(stats.spent)),pick(p.items.filter(i=>i.kind==='Expense'&&!i.bill&&i.date.startsWith(month))).map(i=>i.date+' · '+i.title+' · '+gbp(i.value)))
  if(what==='spending'){
   const sums=new Map()
   for(const i of p.items)if(i.kind==='Expense'&&!i.bill&&i.date.startsWith(month))sums.set(i.group,(sums.get(i.group)||0)+i.value)
   return wrap(t('Wydatki według grup ','Spending by group ')+month,[...sums].sort((x,y)=>y[1]-x[1]).map(([g,v])=>g+' · '+gbp(v)))
  }
  if(what==='goals')return wrap(t('Cele','Goals'),pick(p.items.filter(i=>i.kind==='Goal')).map(i=>i.title+(i.objective?done(i,i.date)?' · ✓':'':' · '+gbp(i.saved)+' / '+gbp(i.value))+' · '+i.date))
  if(what==='shopping')return wrap(t('Do kupienia','To buy'),p.items.filter(i=>i.kind==='Shopping'&&!done(i,i.date)).map(i=>i.title+(i.value?' · '+gbp(i.value):'')))
  if(what==='reminders')return wrap(t('Przypomnienia','Reminders'),p.items.filter(i=>i.remind&&(i.repeat!=='Once'||i.date>=today&&!done(i,i.date))).map(i=>row(i)+(i.repeat==='Once'?'':' · '+i.repeat)))
  if(what==='memory')return wrap(t('Zapisana pamięć','Saved memory'),p.memory)
  requireValue(false)
 }
 if(pending.length&&items.length&&!restart)useDraft()
 // Decide the result only after every action has been checked.
 if(facts.length===1)change.memory=facts[0]
 else if(facts.length){requireValue(!change.forget,'contradiction');change.facts=facts}
 const drops=facts.length?p.memory.filter(n=>n!==change.forget&&!topic(n)&&!sensitiveText(n)&&!facts.some(f=>same(f,n))&&facts.some(f=>related(f,n))):[]
 for(const n of drops.slice(0,2))notes.push(t('Podobna notatka zostaje: „','A similar note stays: “')+n+t('”. Napisz, jeśli mam ją zastąpić.','”. Tell me if I should replace it.'))
 if(removals.size===1)change.remove=[...removals][0]
 else if(removals.size)change.removals=[...removals]
 if(change.removeDay)requireValue(!items.some(i=>change.removeDay.ids.includes(i.id)),'contradiction')
 if(change.removeGroup)requireValue(!items.some(i=>i.group===change.removeGroup),'contradiction')
 if(change.rename)items=items.map(i=>i.group===change.rename.from?{...i,group:change.rename.to}:i)
 if(items.length)change.items=items
 // A project groups the entries drafted with it unless it names its own steps.
 if(change.project&&!change.project.steps.length)change.project.steps=items.filter(i=>scheduled(i)&&editable(i)).slice(0,15).map(i=>i.id)
 const emptied=keep&&pending.length>0&&!items.length
 const hasDraft=Object.keys(change).length>0
 requireValue(hasDraft||emptied||!skipped.length||skipped.some(s=>!s),skipped.find(Boolean))
 const {views,hidden}=arrangeViews(steps)
 if(hidden)notes.push(t('Mogę pokazać jeden widok naraz. Otwieram ostatni z nich.','I can show one view at a time. Opening the last one.'))
 requireValue(!cancel||!keep,'contradiction')
 // An undo waits for its own confirmation, so a new draft could not match the plan.
 requireValue(!hasDraft||!views.some(v=>v.mode==='undo'),'contradiction')
 requireValue(!screen||!views.length)
 if(items.some(i=>i.remind&&!i.time))throw new TurnError('time')
 if(hasDraft){
  const parsed=planSchema.safeParse(merge(p,change))
  requireValue(parsed.success)
  for(const i of items){
   const issue=itemIssue(i,p.items.find(x=>x.id===i.id),now)
   requireValue(!issue,/future|przysz/i.test(issue)?'past':'money')
  }
  requireValue(!planIssue(p,parsed.data,now),'order')
  scheduleNotes()
 }
 function related(a,b){
  const words=s=>(clean(s).match(/[\p{L}]{4,}/gu)||[])
  const left=words(a),right=words(b)
  const shared=left.filter(w=>right.some(v=>alike(w,v)))
  return shared.length>=2&&shared.length*2>=Math.min(left.length,right.length)
 }
 function scheduleNotes(){
  const clashes=conflictCount(p,items,today)
  if(clashes){
   const pairs=[]
   for(const [n,i] of items.entries())for(const other of [...p.items.filter(x=>!items.some(y=>y.id===x.id)&&!removals.has(x.id)),...items.slice(0,n)]){
    if(pairs.length<3&&other.time&&i.time&&conflictCount({...p,items:[other]},[i],today))pairs.push('„'+i.title+'” ↔ '+(editable(other)?'„'+other.title+'” '+other.time:t('prywatny wpis','a private entry')))
   }
   memos.add('The app warned about overlapping times.')
   notes.push(t('Uwaga, nakładające się terminy: ','Overlapping times: ')+clashes+(pairs.length?' · '+pairs.join(', '):''))
  }
  const added=items.filter(i=>scheduled(i)&&!p.items.some(x=>x.id===i.id))
  for(const i of added){
   const near=p.items.filter(x=>editable(x)&&x.kind===i.kind&&x.repeat==='Once'&&x.date===i.date&&!done(x,x.date)&&!removals.has(x.id)&&!items.some(y=>y.id===x.id)&&x.time!==i.time&&(i.kind==='Alarm'||same(x.title,i.title)))
   if(near.length)notes.push(t('Tego dnia masz już: ','That day already has: ')+near.slice(0,2).map(where).join(', ')+t('. Dodam osobny wpis.','. This adds a separate entry.'))
  }
  // An hour that jumps back after a run of later entries is often a 12-hour slip.
  for(let n=2;n<added.length;n++){
   const i=added[n],last=added.slice(0,n).filter(x=>x.date===i.date&&x.time).at(-1)
   if(!i.time||!last||added.slice(0,n).filter(x=>x.date===i.date&&x.time).length<2)continue
   const at=minutes(i.time),end=minutes(last.time)+last.duration
   if(at<minutes(last.time)&&at<720&&at+720>=end)notes.push('„'+i.title+'” '+i.time+' · '+t('ta godzina wypada przed wcześniejszymi punktami. Czy chodzi o ','this is earlier than the entries before it. Did you mean ')+clock(at+720)+'?')
  }
 }
 // An action was understood but had nothing to change. The note explains why, so a claim is only left out.
 const idle=skipped.length>0&&!hasDraft&&!emptied&&!views.length&&!lists.length
 requireValue(hasDraft||emptied||screen||cancel||views.length||lists.length||idle||!falseClaim(response),'claim')
 // A setting or a closed window opens nothing, so a plain word is enough.
 const plain=!response.trim()&&!hasDraft&&!emptied&&views.length>0&&views.every(v=>settles(v)||closes(v))
 const text=idle&&falseClaim(response)?'':plain?t('Gotowe.','Done.'):honestText(response.trim(),hasDraft||emptied,views.length>0,pl)
 requireValue(hasDraft||emptied||screen||cancel||views.length||lists.length||text||notes.length)
 if(hasDraft)notes.push(t('Sprawdź szkic przed zapisaniem.','Check the draft before saving.'))
 const {topics,about}=changeTopics(hasDraft?change:undefined)
 if(lists.length&&actions.some(([op,what])=>op==='afford'||['bills','expenses','spending','goals'].includes(what))&&!topics.includes('finance')){topics.push('finance');about.push('a finance list')}
 return {said:text,notes:[...new Set(notes)],trace,memo:[...memos].join(' '),topics,about,text:[text,...new Set(notes)].filter(Boolean).join('\n'),views,view:views[0],screen,cancel,
  change:hasDraft?change:emptied?{items:[]}:undefined,...keep?{keep:true}:{},...discarded?{dropPrivate:true}:{},...lists.length?{local:lists.join('\n\n')}:{}}
}
