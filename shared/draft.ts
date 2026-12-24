import {clean,topic} from './memory.ts'
import {gbp,type Item,type Plan} from './planner.ts'
import type {Topic} from './history.ts'
import type {Change} from './tasky.ts'

// Only the application can confirm a save. These sentences would do it early.
const saves=/\b(?:zapisal[ea]m|dodal[ea]m|przenioslem|przenioslam|przesunal[ea]m|przesunelam|usunal[ea]m|usunelam|zaplanowal[ea]m|utworzyl[ea]m|zapamietal[ea]m|oznaczyl[ea]m|wyslal[ea]m|zaktualizowal[ea]m|i(?:['’]ve| have)? (?:now |just |already )?(?:added|saved|scheduled|moved|removed|deleted|updated|created|booked|remembered|marked|sent)|(?:has|have) been (?:now |successfully )?(?:added|saved|scheduled|moved|removed|deleted|updated|created|booked|marked|sent)|successfully (?:added|saved|scheduled|moved|removed|deleted|updated))\b|^(?:zapisano|dodano|przeniesiono|przesunieto|usunieto|zaplanowano|utworzono|zapisane|dodane|saved|added|scheduled|moved|removed|deleted|updated)\b/
const steps=/\b(?:ustawil[ea]m|zmienil[ea]m|otworzyl[ea]m|zamknal[ea]m|zamknelam|wlaczyl[ea]m|wylaczyl[ea]m|wrocil[ea]m|i(?:['’]ve| have)? (?:now |just |already )?(?:set|changed|opened|closed|switched|started|stopped))\b|^(?:gotowe|zrobione|ustawiono|zmieniono|otwarto|zamknieto|done|all set|all done)\b/
// The same reports without a person: "marked done", "reminder set", "dodano".
// Only left out beside a draft. Alone they are often plain facts about the plan.
const reports=/(?<!\b(?:be|get|want|need|not|nie|bylo by|byc) )\b(?:added|saved|scheduled|moved|removed|deleted|updated|created|booked|marked|(?:reminder|alarm|alert|budget|goal|timer|theme|language)s? (?:is |are |was |has been |have been )?(?:now )?(?:set|changed|switched)|(?:dodan|zapisan|przeniesion|przesuniet|usuniet|zaplanowan|utworzon|oznaczon|ustawion|zmienion|zaktualizowan|wyslan|zapamietan)(?:[oeyia]|ych|ymi)?)\b/
const promises=/^(?:otwieram|zamykam|wracam|przelaczam|opening|closing|switching)\b|^back to chat\b/
const sentences=(text:string)=>text.split(/(?<=[.!?…])\s+|\n+/).map(s=>s.trim()).filter(Boolean)
const plain=(s:string)=>clean(s).replace(/^[^\p{L}]+/u,'')

export const reportsResult=(text:string)=>sentences(text).some(s=>!s.endsWith('?')&&reports.test(plain(s)))
// A reply without any action may not report or promise one.
export function falseClaim(text:string){
 return sentences(text).some(s=>saves.test(plain(s))||steps.test(plain(s))||promises.test(plain(s)))
}
// Keep questions and explanations from the model. Drop only a premature report.
export function honestText(text:string,draft:boolean,views:boolean,pl:boolean){
 if(!draft&&!views)return text
 const kept=sentences(text).filter(s=>s.endsWith('?')||!saves.test(plain(s))&&!(draft&&reports.test(plain(s)))&&!(draft&&!views&&steps.test(plain(s))))
 return kept.join(' ')||(draft?pl?'Proponuję zmianę.':'Here is my proposal.':pl?'Otwieram widok.':'Opening the view.')
}

const hidden=(i:Item)=>!!i.private||i.kind==='Medication'
const same=(a:Item,b:Item)=>a.id===b.id||a.kind===b.kind&&clean(a.title)===clean(b.title)
export type DraftReply={change?:Change,keep?:boolean,cancel?:boolean,dropPrivate?:boolean}
// A correction must not lose anything silently. Fields the reply does not
// mention stay, private reminders never left this browser, and any entry that
// disappears from a rewritten list is named.
export function combineDraft(previous:Change|undefined,reply:DraftReply,pl:boolean){
 const change=reply.change,notes:string[]=[]
 if(!previous||reply.cancel||!change&&!reply.dropPrivate)return {change:tidy(change),notes}
 const secret=reply.dropPrivate?[]:previous.items?.filter(hidden)||[]
 const open=previous.items?.filter(i=>!hidden(i))||[]
 let items:Item[]
 if(change?.items){
  const next=change.items
  items=[...next,...secret.filter(i=>!next.some(n=>n.id===i.id))]
  // Pair entries one by one, so one of two equal expenses is missed as well.
  const left=next.slice()
  const missing=reply.keep?[]:open.filter(i=>{
   const at=left.findIndex(n=>n.id===i.id),n=at<0?left.findIndex(n=>same(n,i)):at
   if(n>=0)left.splice(n,1)
   return n<0
  })
  if(missing.length)notes.push((pl?'Nie ma już w szkicu: ':'No longer in the draft: ')+missing.map(i=>'„'+i.title+'”'+(i.time?' '+i.time:'')).join(', ')+'.')
  if(secret.length)notes.push(pl?'Prywatne przypomnienie zostaje w szkicu bez zmian.':'The private reminder stays in the draft unchanged.')
 }else{
  items=[...open,...secret]
  if(items.length&&change)notes.push(pl?'Poprzednie punkty szkicu też zostają.':'The earlier draft entries stay too.')
 }
 const combined:Change={...previous,...change,items}
 const month=(c?:Change)=>c?.budgetDate?.slice(0,7)
 if(previous.budget&&change?.budget&&month(previous)!==month(change))
  notes.push(pl?'Zmiana budżetu na '+month(previous)+' wypada ze szkicu.':'The budget change for '+month(previous)+' leaves the draft.')
 // Two separate facts are kept. A new value for the same subject replaces the old one.
 const facts=[...previous.facts||[],...previous.memory?[previous.memory]:[]],fresh=[...change?.facts||[],...change?.memory?[change.memory]:[]]
 if(facts.length&&fresh.length&&!change?.forget&&!previous.forget){
  const merged=[...facts.filter(f=>!fresh.some(n=>clean(n)===clean(f)||!!topic(n)&&topic(n)===topic(f))),...fresh]
  delete combined.memory
  delete combined.facts
  if(merged.length===1)combined.memory=merged[0]
  else combined.facts=merged
 }
 if(previous.budget&&change?.budget&&previous.budgetDate?.slice(0,7)===change.budgetDate?.slice(0,7))combined.budget={...previous.budget,...change.budget}
 if(previous.groups?.length||change?.groups?.length)combined.groups=[...new Set([...previous.groups||[],...change?.groups||[]])]
 const removed=[...previous.removals||[],...previous.remove?[previous.remove]:[],...change?.removals||[],...change?.remove?[change.remove]:[]]
  .filter((id,n,all)=>all.indexOf(id)===n&&!items.some(i=>i.id===id))
 delete combined.remove
 delete combined.removals
 if(removed.length===1)combined.remove=removed[0]
 else if(removed.length)combined.removals=removed
 delete combined.grantHealth
 if(items.some(i=>i.kind==='Medication'))combined.grantHealth=true
 return {change:tidy(combined),notes}
}
function tidy(change?:Change){
 if(!change)return
 const next={...change}
 if(!next.items?.length)delete next.items
 if(next.groups&&!next.groups.length)delete next.groups
 for(const key of Object.keys(next) as (keyof Change)[])if(next[key]===undefined)delete next[key]
 return Object.keys(next).some(key=>key!=='budgetDate')?next:undefined
}
// A draft can survive an unrelated save. It is stale once a saved entry that
// it edits or removes has changed.
export function draftFits(change:Change,before:Plan,now:Plan){
 const ids=[...change.items?.map(i=>i.id)||[],...change.removals||[],...change.remove?[change.remove]:[],...change.removeDay?.ids||[]]
 const old=new Map(before.items.map(i=>[i.id,i])),current=new Map(now.items.map(i=>[i.id,i]))
 return ids.every(id=>old.get(id)===current.get(id)||JSON.stringify(old.get(id))===JSON.stringify(current.get(id)))&&
  // Removing a day is checked against its full list, so any new entry there makes it stale.
  (!change.removeDay||before.items===now.items)&&!change.layout&&!change.rename&&!change.removeGroup&&
  (!change.budget||JSON.stringify([before.budgets,before.income,before.costs,before.reserve])===JSON.stringify([now.budgets,now.income,now.costs,now.reserve]))&&
  (!(change.memory||change.forget||change.facts)||JSON.stringify(before.memory)===JSON.stringify(now.memory))&&
  !change.journey&&!change.order&&!change.project
}

// Show what a proposal changes in an entry that is already saved.
export function describeEdit(old:Item,item:Item,pl:boolean){
 const t=(a:string,b:string)=>pl?a:b,parts:string[]=[],extra:string[]=[]
 if(old.title!==item.title)parts.push('„'+old.title+'”')
 if(old.date!==item.date||old.time!==item.time)parts.push([old.date,old.time].filter(Boolean).join(' '))
 if(old.duration!==item.duration)parts.push(old.duration+' min')
 if(old.value!==item.value)parts.push(gbp(old.value))
 if(old.saved!==item.saved)extra.push(t('odłożone ','saved ')+gbp(old.saved)+' → '+gbp(item.saved))
 if(old.group!==item.group)parts.push(old.group)
 if(old.end!==item.end)extra.push(t('koniec serii ','series ends ')+(item.end||t('bez daty','open')))
 const skipped=item.skipped?.filter(d=>!old.skipped?.includes(d))
 if(skipped?.length)extra.push(t('bez terminu ','without ')+skipped.join(', '))
 const checked=item.checks.length-old.checks.length
 const change=checked>0?t('Do oznaczenia jako wykonane','To mark as done'):checked<0?t('Do ponownego otwarcia','To reopen'):t('Zmiana zapisanego wpisu','Change to a saved entry')
 return [change,...parts.length?[t('było ','was ')+parts.join(' · ')]:[],...extra].join(' · ')
}
// The unsaved draft as the local server receives it. Private entries are only counted.
export function draftPayload(change:Change|undefined,p:Plan){
 if(!change)return
 const items=change.items?.filter(i=>!hidden(i))||[]
 const removed=new Set([...change.removals||[],...change.removeDay?.ids||[],...change.remove?[change.remove]:[]])
 return JSON.stringify({items,budgetPennies:change.budget,memory:change.memory||change.facts?.join(' '),forget:change.forget,groups:change.groups,
  removes:p.items.filter(i=>!hidden(i)&&removed.has(i.id)).map(i=>i.title),hidden:(change.items?.length||0)-items.length})
}
export type ChatReply=DraftReply&{text:string,local?:string,said?:string,memo?:string,topics?:Topic[],about?:string[]}
// Work out what one reply leaves in the draft and what the user reads. The
// text that enters the history holds the model's own words and neutral remarks,
// never a title, an amount or a list that only the app has shown.
export function settleReply(previous:Change|undefined,reply:ChatReply,pl:boolean){
 const t=(a:string,b:string)=>pl?a:b
 const {change,notes}=combineDraft(previous,reply,pl)
 const touched=!!reply.change||!!reply.dropPrivate
 let text=[reply.text,...touched?notes:[]].filter(Boolean).join('\n')
 if(touched&&!change)text=[text,t('Szkic jest pusty. Nic nie zapisano.','The draft is empty. Nothing was saved.')].filter(Boolean).join('\n')
 else if(!touched&&reply.cancel)text=previous?t('Odrzuciłem szkic. Nic nie zapisano.','Draft discarded. Nothing saved.'):t('Nie ma otwartego szkicu.','There is no open draft.')
 // A tall draft can push the message out of view, so its question is repeated beside the buttons.
 const question=touched&&(change?.items?.length||0)>1?sentences(reply.text).filter(s=>s.endsWith('?')).slice(-2).join(' '):''
 return {question,change:touched?change:reply.cancel?undefined:previous,replaces:touched||!!reply.cancel,text,
  shown:[text,reply.local].filter(Boolean).join('\n\n'),topics:reply.topics||[],about:reply.about||[],
  remembered:[reply.said??reply.text,reply.memo,touched&&'[draft '+(change?'shown':'empty')+' in the app]',!touched&&reply.cancel&&'[draft discarded]',reply.local&&'[list shown in the app]'].filter(Boolean).join(' ')}
}
// A success message needs a real difference in the plan, not only an accepted request.
export function planChanged(before:Plan,after:Plan){
 const content=(p:Plan)=>JSON.stringify({...p,lastTasks:undefined,planChoices:undefined})
 return content(before)!==content(after)
}
