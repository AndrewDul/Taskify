import {budgetAt,done,gbp,type Item,type Plan} from './planner.ts'
import {clockDays,draftedItem,equalItem,goneIds,keptItem,newNotes,placeOf,planRules,same,storedAsDrafted,type Setting} from './plan-rules.ts'
import {budgetLabel} from './languages.ts'
import type {Change} from './tasky.ts'

// The proof of an approved change. The conditions come from the draft that the
// person approved and are checked against the plan read back from storage.
export type Kind='added'|'changed'|'done'|'reopened'|'removed'|'noted'|'forgotten'|'budget'|'group'|'renamed'|'setting'|'project'
export type Condition={kind:Kind,label:string,item?:Item,old?:Item,value?:number|boolean|string,gone?:boolean}
export type Outcome={state:'verified'|'partial'|'failed',met:Condition[],missing:Condition[],unexpected:string[]}

// Every kind of change needs a condition below. A new one does not compile
// until it is listed here.
const conditions:Record<keyof Change,string>={
 items:'entries',remove:'entries',removals:'entries',removeDay:'entries',order:'entries',journey:'entries',facts:'notes',memory:'notes',forget:'notes',history:'notes',topic:'notes',
 budget:'money',budgetDate:'money',groups:'groups',rename:'groups',removeGroup:'groups',layout:'groups',project:'projects',projectDue:'projects',
 travel:'settings',rest:'settings',learn:'settings',nudges:'settings',outreach:'settings',muteCheck:'settings',grantHealth:'settings'
}
export function verify(before:Plan,change:Change,after:Plan,days=clockDays()):Outcome{
 const met:Condition[]=[],missing:Condition[]=[],unexpected:string[]=[],setting:Setting={before,change,after,days}
 const expect=(ok:boolean,condition:Condition)=>{(ok?met:missing).push(condition)}
 const old=new Map(before.items.map(i=>[i.id,i])),now=new Map(after.items.map(i=>[i.id,i]))
 const counts=new Map<string,number>(),copies=(id:string)=>counts.get(id)||0
 for(const i of after.items)counts.set(i.id,copies(i.id)+1)
 const gone=goneIds(change),drafted=new Set((change.items||[]).map(i=>i.id)),place=placeOf(change)
 for(const key of Object.keys(change))if(!Object.hasOwn(conditions,key))unexpected.push(key)

 for(const item of change.items||[]){
  const was=old.get(item.id),stored=now.get(item.id)
  const kind:Kind=!was?'added':item.checks.length>was.checks.length?'done':item.checks.length<was.checks.length?'reopened':'changed'
  const right=copies(item.id)===1&&!!stored&&storedAsDrafted(item,was,stored,setting)
  // A drafted entry that already looked like this was not a change.
  if(was&&equalItem(was,draftedItem(item,was,change))){if(!right)unexpected.push(item.title);continue}
  expect(right,{kind,label:item.title,item,old:was})
 }
 for(const id of gone)if(!drafted.has(id)&&old.has(id))expect(!now.has(id),{kind:'removed',label:old.get(id)!.title,item:old.get(id)})
 for(const note of newNotes(change))if(!before.memory.includes(note)||!after.memory.includes(note))expect(after.memory.filter(n=>n===note).length===1,{kind:'noted',label:note})
 if(change.forget)expect(!after.memory.includes(change.forget)&&before.memory.includes(change.forget),{kind:'forgotten',label:change.forget})
 if(change.budget)for(const [key,value] of Object.entries(change.budget)){
  const get=(p:Plan)=>change.budgetDate?budgetAt(p,change.budgetDate)[key as 'income']:budgetAt(p,days[1])[key as 'income']
  if(get(before)!==value||get(after)!==value)expect(get(after)===value,{kind:'budget',label:key,value,old:undefined})
 }
 for(const name of change.groups||[])if(!before.groups.includes(name))expect(after.groups.includes(place(name)),{kind:'group',label:name})
 if(change.rename)expect(after.groups.includes(change.rename.to)&&!after.groups.includes(change.rename.from)&&!after.items.some(i=>i.group===change.rename!.from),{kind:'renamed',label:change.rename.from+' → '+change.rename.to})
 if(change.removeGroup)expect(!after.groups.includes(change.removeGroup)&&before.groups.includes(change.removeGroup),{kind:'group',label:change.removeGroup,gone:true})
 const set=(name:string,key:Exclude<keyof Plan,'items'>,value?:number|boolean|string)=>expect(planRules[key](setting),{kind:'setting',label:name,value})
 if(change.travel!==undefined)set('travel','travel',change.travel)
 if(change.rest!==undefined)set('rest','rest',change.rest)
 if(change.learn!==undefined)set('patterns','learnPatterns',change.learn)
 if(change.nudges)set('suggestions','suggestions',change.nudges.mode==='on')
 if(change.history!==undefined)set('history','past',change.history)
 if(change.muteCheck!==undefined)set('check-in','muteCheck',!change.muteCheck)
 if(change.outreach!==undefined)set('outreach','outreach',!!change.outreach)
 if(change.layout)set('layout','layout')
 if(change.topic)set('topic','openTopics')
 if(change.order)expect(now.get(change.order.id)?.after===change.order.after,{kind:'setting',label:'order'})
 if(change.journey)expect(same(now.get(change.journey.id)?.journey,change.journey.samples),{kind:'setting',label:'journey'})
 if(change.project)expect(planRules.projects(setting),{kind:'project',label:change.project.title,value:change.project.due})
 if(change.projectDue)expect((after.projects||[]).some(x=>x.title===change.projectDue!.title&&x.due===change.projectDue!.due),{kind:'project',label:change.projectDue.title,value:change.projectDue.due})

 // Every other difference needs a rule that explains it.
 for(const i of before.items){
  if(drafted.has(i.id)||gone.has(i.id))continue
  const kept=now.get(i.id)
  if(!kept||copies(i.id)!==1||!keptItem(i,kept,setting))unexpected.push(i.title)
 }
 for(const i of after.items)if(!old.has(i.id)&&!drafted.has(i.id))unexpected.push(i.title)
 for(const key of Object.keys(after))if(key!=='items'&&!Object.hasOwn(planRules,key))unexpected.push(key)
 for(const [key,rule] of Object.entries(planRules))if(!rule(setting))unexpected.push(key)
 return {state:!met.length&&missing.length?'failed':missing.length||unexpected.length?'partial':'verified',met,missing,unexpected}
}

// How far a reminder has come. "unknown" means that nobody has confirmed it.
export type Delivery='push'|'email'|'native'|'open'|'unknown'
type Words=(polish:string,english:string)=>string
export function describe(result:Outcome,{pl,delivery,locale,today,words}:{pl:boolean,delivery?:Delivery,locale?:string,today?:string,words?:Words}){
 const t:Words=words||((a,b)=>pl?a:b)
 if(result.state==='failed')return t('Nie udało się. Niczego nie zapisałem.','That did not work. Nothing was saved.')
 const secret=(i?:Item)=>!!i&&(!!i.private||i.kind==='Medication')
 const day=(d:string)=>d===today?t('dziś','today'):new Date(d+'T12:00').toLocaleDateString(locale||(pl?'pl-PL':'en-GB'),{weekday:'short',day:'numeric',month:'short'})
 const name=(c:Condition)=>secret(c.item)?t('Prywatne przypomnienie','Private reminder'):c.label
 const when=(i:Item)=>[i.repeat==='Once'?day(i.date):'',i.time].filter(Boolean).join(' ')
 const silent=(i:Item)=>['Task','Event','Study'].includes(i.kind)&&!!i.time&&!i.remind
 const entries=result.met.filter(c=>c.item&&c.kind!=='removed')
 // An hour in the calendar does not ring. Say so once instead of leaving it open.
 const fresh=entries.filter(c=>c.kind==='added'&&silent(c.item!)).length
 const quiet=!fresh||entries.some(c=>c.item!.remind)?'':fresh===1?t('Bez przypomnienia.','No reminder is set.'):t('Bez przypomnień.','No reminders are set.')
 // Results that are not entries. A forgotten note is not repeated.
 const state=(on:unknown)=>on?t('włączone','on'):t('wyłączone','off')
 const settings:Record<string,()=>string>={travel:()=>t('Domyślny dojazd w jedną stronę','Default travel each way'),rest:()=>t('Przerwa między zadaniami','Break between tasks'),patterns:()=>t('Wzorce planowania','Planning patterns'),suggestions:()=>t('Propozycje Tasky’ego','Suggestions from Tasky'),
  history:()=>t('Historia pamięci','Memory history'),'check-in':()=>t('Codzienne pytanie o samopoczucie','Daily check-in'),outreach:()=>t('Zaproszenia do rozmowy','Conversation invitations'),layout:()=>t('Układ przestrzeni','Workspace layout'),order:()=>t('Kolejność zadań','Task order'),journey:()=>t('Czas dojazdu','Journey time'),topic:()=>t('Temat na później','Topic for later')}
 const other=(c:Condition)=>{
  if(c.kind==='budget')return t(budgetLabel(c.label,true),budgetLabel(c.label,false))+': '+gbp(Number(c.value))
  if(c.kind==='noted')return t('Zapamiętane','Remembered')+': '+c.label
  if(c.kind==='forgotten')return result.met.some(x=>x.kind==='noted')?'':t('Notatka usunięta.','Note forgotten.')
  if(c.kind==='group')return t('Grupa','Group')+': '+c.label+(c.gone?', '+t('usunięte','removed'):'')
  if(c.kind==='renamed')return t('Grupa','Group')+': '+c.label
  if(c.kind==='project')return t('Projekt','Project')+': '+c.label+(c.value?', '+day(String(c.value)):'')
  if(c.kind==='setting'){
   const label=settings[c.label]?.()||c.label
   return label+': '+(typeof c.value==='number'?c.value+' min':typeof c.value==='boolean'?state(c.value):t('zapisane','saved'))
  }
  return ''
 }
 const line=(c:Condition)=>{
  const i=c.item
  if(c.kind==='done')return name(c)+': '+t('wykonane','done')
  if(c.kind==='reopened')return name(c)+': '+t('znów otwarte','open again')
  if(c.kind==='removed')return name(c)+': '+t('usunięte','removed')
  if(!i)return other(c)
  const facts=[when(i)]
  if(i.kind==='Goal'&&i.value)facts[0]=gbp(i.saved)+' / '+gbp(i.value)+' · '+day(i.date)
  else if(['Expense','Shopping'].includes(i.kind)&&i.value)facts.push(gbp(i.value))
  if(i.remind)facts.push(t('z przypomnieniem','with a reminder'))
  else if(silent(i)&&entries.some(c=>c.item!.remind))facts.push(t('bez przypomnienia','no reminder'))
  return name(c)+': '+facts.filter(Boolean).join(', ')
 }
 // One result of one kind is told by the headline alone. Everything else is listed.
 const alone=result.met.length===1&&['noted','forgotten'].includes(result.met[0].kind),told=result.met.map(c=>({c,text:alone?'':line(c)})).filter(x=>x.text)
 // A long list stays short, but no result is left out.
 const shown=told.slice(0,12).map(x=>x.text),more=told.slice(12).map(x=>x.c.item?name(x.c):x.text)
 if(more.length)shown.push('+ '+more.join(', '))
 const rings=entries.filter(c=>c.item!.remind&&!done(c.item!,c.item!.date)&&(c.kind==='added'||!c.old?.remind||c.old.time!==c.item!.time||c.old.date!==c.item!.date))
 const alert=!rings.length||!delivery?'':{
  push:t('Powiadomienie push jest zaplanowane.','The push notification is scheduled.'),
  email:t('Ogólne przypomnienie e-mail jest zaplanowane.','A generic reminder email is scheduled.'),
  native:t('Przypomnienie trafiło do telefonu. Sprawdź, czy alerty są włączone.','The reminder is on your phone. Check that alerts are on.'),
  open:t('Przypomnę, gdy Taskify będzie otwarte. Powiadomienia w tle są wyłączone.','I will remind you while Taskify is open. Background alerts are off.'),
  unknown:t('Przypomnienie jest zapisane, ale nie mam potwierdzenia, że powiadomienie zostało zaplanowane.','The reminder is saved, but I have no proof that a notification is scheduled.')
 }[delivery]
 const intro=result.state==='partial'?t('Udało się tylko częściowo.','This worked only in part.'):headline(result,t)
 const lost=result.missing.length?t('Nie zapisało się:','Not saved:')+' '+result.missing.slice(0,6).map(c=>c.kind==='budget'?budgetLabel(c.label,pl):name(c)).join(', ')+'.':''
 const extra=result.unexpected.length?t('Zmieniło się też coś, czego nie było w szkicu. Sprawdź plan.','Something outside the draft has changed too. Check your plan.'):''
 return [intro,...shown,quiet,alert,lost,extra].filter(Boolean).join('\n')
}
function headline({met}:Outcome,t:Words){
 const kinds=new Set(met.map(c=>c.kind)),only=(...k:Kind[])=>[...kinds].every(x=>k.includes(x))
 if(only('noted'))return met.length>1?t('Zapamiętane wpisy:','Notes remembered:')+' '+met.length:t('Zapamiętam to przy planowaniu.','I’ll use this when planning.')
 if(only('forgotten'))return t('Notatka usunięta.','Note forgotten.')
 if(only('noted','forgotten'))return t('Notatka poprawiona.','Note updated.')
 if(only('budget'))return t('Budżet zapisany w Finansach.','Budget saved in Finance.')
 if(only('removed'))return t('Usunięte z planu.','Removed from your plan.')
 if(only('done'))return t('Odhaczone.','Ticked off.')
 if(only('added','changed','budget')&&met.filter(c=>c.item).length===1&&met.some(c=>c.item?.kind==='Goal'))return t('Cel zapisany w Celach.','Goal saved in Goals.')
 if(only('setting'))return t('Ustawienie zapisane.','Setting saved.')
 return t('Plan zapisany w Taskify.','Saved in Taskify.')
}
