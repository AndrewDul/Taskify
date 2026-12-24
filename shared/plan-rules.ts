import {budgetAt,dateKey,done,monthStart,scheduled,shift,type Item,type Plan} from './planner.ts'
import {clean,sensitiveText,topic} from './memory.ts'
import {layoutOf} from './workspace.ts'
import type {Change} from './tasky.ts'

// What a stored plan may look like after one approved change. Every field of a
// plan has its own rule. The compiler asks for a rule when a field is added, so
// nothing can stay outside the check without a decision.
export type Setting={before:Plan,change:Change,after:Plan,days:string[]}

// The order of fields can differ after a save. Their values may not.
const sorted=(v:unknown):unknown=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).filter(([,x])=>x!==undefined).sort(([a],[b])=>a<b?-1:1).map(([k,x])=>[k,sorted(x)])):v
export const same=(a:unknown,b:unknown)=>a===b||JSON.stringify(sorted(a))===JSON.stringify(sorted(b))
const flag=(a?:boolean,b?:boolean)=>!!a===!!b
export const goneIds=(c:Change)=>new Set([...c.remove?[c.remove]:[],...c.removals||[],...c.removeDay?.ids||[]])
export const placeOf=(c:Change)=>(g:string)=>g===c.rename?.from?c.rename.to:g===c.removeGroup?'Personal':g
export const newNotes=(c:Change)=>[...c.facts||[],...c.memory?[c.memory]:[]].map(n=>n.trim())
const touchesNotes=(c:Change)=>!!(c.facts?.length||c.memory||c.forget)

// A new note replaces an equal one and an older one on the same subject.
export function expectedNotes(before:string[],c:Change){
 let notes=before.slice()
 for(const note of newNotes(c)){
  if(note===c.memory?.trim())notes=notes.filter(n=>n!==c.forget)
  const key=topic(note)
  notes=[...notes.filter(n=>clean(n)!==clean(note)&&(!key||key!==topic(n))),note]
 }
 return c.forget&&!c.memory?notes.filter(n=>n!==c.forget):notes
}
// Earlier versions of notes grow only by a replaced note and shrink only when
// the person corrects or forgets that subject.
function history({before,change:c,after,days}:Setting){
 const base=c.history===undefined?before.past:c.history?before.past||[]:undefined
 if(!base||!after.past)return base===after.past||!base&&!after.past
 if(!touchesNotes(c))return same(base,after.past)
 const erased=c.forget?topic(c.forget):'',subjects=new Set(newNotes(c).map(topic).filter(Boolean))
 const kept=base.filter(row=>!erased||topic(row.note)!==erased)
 const fresh=after.past.filter(row=>!kept.some(k=>same(k,row)))
 return kept.length+fresh.length-after.past.length<=(after.past.length>=500?kept.length:0)&&
  fresh.length<=newNotes(c).length&&fresh.every(row=>before.memory.includes(row.note)&&subjects.has(topic(row.note))&&days.includes(row.until))
}
function noteDates({before,change:c,after,days}:Setting){
 if(!touchesNotes(c))return same(before.memoryDates,after.memoryDates)
 const known=new Map(before.memory.map((n,i)=>[n,before.memoryDates?.[i]||''])),fresh=new Set(newNotes(c))
 return after.memoryDates?.length===after.memory.length&&after.memory.every((n,i)=>fresh.has(n)?days.includes(after.memoryDates![i]):after.memoryDates![i]===(known.get(n)??''))
}
// With learning on, one accepted draft adds one row without a title or an hour.
function choices({before,change:c,after,days}:Setting){
 if(c.learn===false)return after.planChoices===undefined
 const base=before.planChoices||(c.learn?[]:undefined)
 if(same(base,after.planChoices))return true
 const last=after.planChoices?.at(-1)
 if(!before.learnPatterns||!base||!last||!c.items?.length)return false
 const rows=after.planChoices!.slice(0,-1),dropped=base.slice(0,base.length-rows.length)
 return last.accepted&&last.kind===c.items[0].kind&&days.includes(last.day)&&same(base.slice(base.length-rows.length),rows)&&
  (rows.length>=39||dropped.every(row=>row.day<shift(days[0],-88)))
}
function lastTasks({before,change:c,after}:Setting){
 const own=c.items?.filter(i=>scheduled(i)&&!i.private&&i.kind!=='Medication'&&!sensitiveText(i.title+' '+i.group))
 if(!c.project&&own?.length)return same(after.lastTasks,own.slice(0,5).map(i=>i.id))
 const gone=goneIds(c)
 return same(after.lastTasks,before.lastTasks?.filter(id=>!gone.has(id)))
}
function projects({before,change:c,after}:Setting){
 const gone=goneIds(c)
 const kept=before.projects?.map(x=>({...x,steps:x.steps.filter(id=>!gone.has(id)),due:c.projectDue?.title===x.title?c.projectDue.due:x.due}))
 return same(after.projects,c.project?[...kept||[],c.project]:kept)
}
function groups({before,change:c,after}:Setting){
 const place=placeOf(c),wanted=new Set([...before.groups.filter(g=>g!==c.removeGroup).map(place),...c.groups||[],...(c.items||[]).map(i=>i.group)])
 return after.groups.length===new Set(after.groups).size&&after.groups.length===wanted.size&&after.groups.every(g=>wanted.has(g))
}
function layout({before,change:c,after}:Setting){
 if(c.layout)return same(after.layout,c.layout)
 if(!c.removeGroup)return same(after.layout,before.layout)
 const base=layoutOf(before)
 return same(after.layout,{...base,spaces:base.spaces.filter(s=>s.name!==c.removeGroup)})
}
function budgets({before,change:c,after,days}:Setting){
 if(!c.budget)return same(after.budgets,before.budgets)
 return (c.budgetDate?[c.budgetDate]:days).some(d=>same(after.budgets,{...before.budgets,[monthStart(d)]:{...budgetAt(before,d),...c.budget}}))
}
const kept=(key:keyof Plan)=>({before,after}:Setting)=>same(before[key],after[key])
export const planRules:Record<Exclude<keyof Plan,'items'>,(s:Setting)=>boolean>={
 // Nothing in the chat changes these.
 checkins:kept('checkins'),skipCheck:kept('skipCheck'),focus:kept('focus'),
 // Amounts of a month live in "budgets". The first four are the older defaults.
 income:kept('income'),costs:kept('costs'),reserve:kept('reserve'),estimate:kept('estimate'),budgets,
 memory:({before,change,after})=>same(after.memory,expectedNotes(before.memory,change)),memoryDates:noteDates,past:history,
 openTopics:({before,change:c,after})=>same(after.openTopics,c.topic?[...before.openTopics||[],c.topic]:before.openTopics),
 groups,layout,projects,lastTasks,planChoices:choices,
 learnPatterns:({before,change:c,after})=>flag(after.learnPatterns,c.learn??before.learnPatterns),
 health:({before,change:c,after})=>after.health===(before.health||!!c.grantHealth&&!!c.items?.some(i=>i.kind==='Medication')),
 travel:({before,change:c,after})=>same(after.travel,c.travel??before.travel),
 rest:({before,change:c,after})=>same(after.rest,c.rest??before.rest),
 muteCheck:({before,change:c,after})=>flag(after.muteCheck,c.muteCheck??before.muteCheck),
 outreach:({before,change:c,after})=>same(after.outreach,c.nudges?.mode==='off'?undefined:c.outreach===undefined?before.outreach:c.outreach??undefined),
 suggestions:({before,change:c,after})=>after.suggestions===(c.nudges?c.nudges.mode:before.suggestions),
 snoozeUntil:({before,change:c,after})=>after.snoozeUntil===(c.nudges?c.nudges.until:before.snoozeUntil)
}

// Empty values and absent ones mean the same in an entry.
const filled=(v:unknown)=>v===undefined||v===false||v===''||Array.isArray(v)&&!v.length?undefined:v
export function equalItem(a:Item,b:Item,skip:string[]=[]){
 if(a===b||JSON.stringify(a)===JSON.stringify(b))return true
 const x=a as Record<string,unknown>,y=b as Record<string,unknown>
 return [...new Set([...Object.keys(x),...Object.keys(y)])].every(key=>skip.includes(key)||same(filled(x[key]),filled(y[key])))
}
// The learned summary of an entry may follow a save, but only in known steps.
function learned(old:Item|undefined,wanted:Item,stored:Item,{before,change:c}:Setting){
 if(c.learn===false)return !stored.pattern
 if(same(stored.pattern,wanted.pattern))return true
 if(!before.learnPatterns)return false
 const {moved,checked,actual,...rest}=stored.pattern||{},was=old?.pattern||{}
 return !Object.keys(rest).length&&
  (moved===undefined||moved===was.moved||!!old&&moved===(was.moved||0)+1&&(old.date!==stored.date||old.time!==stored.time))&&
  (checked===undefined||checked===was.checked||done(stored,stored.date))&&(actual===undefined||actual===was.actual||actual===wanted.pattern?.actual)
}
// An entry of the draft as it has to be stored.
export function draftedItem(item:Item,old:Item|undefined,c:Change):Item{
 // A new date moves the mark of a finished entry with it.
 const moved=old&&old.repeat==='Once'&&item.repeat==='Once'&&old.kind===item.kind&&old.date!==item.date&&done(old,old.date)&&item.checks.includes(old.date)
 return {...item,group:placeOf(c)(item.group),...moved?{checks:[item.date]}:{}}
}
export const storedAsDrafted=(item:Item,old:Item|undefined,stored:Item,s:Setting)=>{
 const wanted=draftedItem(item,old,s.change)
 return equalItem(stored,wanted,['pattern'])&&learned(old,wanted,stored,s)
}
// Any other entry changes only through a removed link, its group or an order.
export function keptItem(old:Item,stored:Item,s:Setting){
 const c=s.change,gone=goneIds(c),links=old.links?.filter(id=>!gone.has(id))
 const wanted:Item={...old,group:placeOf(c)(old.group),
  after:c.order?.id===old.id?c.order.after:old.after&&gone.has(old.after)?undefined:old.after,
  purchase:old.purchase&&gone.has(old.purchase)?undefined:old.purchase,...old.links?{links}:{},...c.journey?.id===old.id?{journey:c.journey.samples}:{}}
 return equalItem(stored,wanted,['pattern'])&&learned(old,wanted,stored,s)
}
export const clockDays=()=>{const today=dateKey();return [shift(today,-1),today]}
