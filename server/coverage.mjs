import {dateKey,minutes,occurs,shift} from '../shared/planner.ts'
import {spoken} from './intent.mjs'
import {answers,fromRow} from './intents.mjs'
import {valuesIn} from './values.mjs'
import {tools} from './turn.mjs'

// The model lists the separate wishes of a message itself, in any language, and
// says what kind of answer it gives when it changes nothing. The application only
// checks this. No wish is guessed here from the words of the person.
const talk=answers
export function takeWishes(value){
 const lists=value.filter(a=>Array.isArray(a)&&a[0]==='wants'),kinds=value.filter(a=>Array.isArray(a)&&a.length===1&&talk.includes(a[0]))
 const wishes=lists.flatMap(a=>a.slice(1)).filter(w=>Array.isArray(w)&&typeof w[0]==='string'&&typeof w[1]==='string').slice(0,30).map(fromRow)
 return {wishes,stance:kinds[0]?.[0],answer:value.filter(a=>!lists.includes(a)&&!kinds.includes(a))}
}
// Wishes that need words: a question, a reason or an answer.
export function unmetWords(wishes,message,notes,request,actions=0){
 const asked=[message,...notes].some(s=>s.includes('?'))
 // A name that is no tool cannot be compared. It needs words or an action.
 const served=w=>!talk.includes(w.by)&&w.by!=='read'&&actions>=wishes.filter(w=>!w.never).length
 return wishes.filter(w=>!w.never&&!served(w)&&(talk.includes(w.by)||w.by==='read'||!tools.includes(w.by))&&spoken(w.quote,request)&&!(w.by==='ask'?asked:message.trim())).map(w=>w.quote)
}
export const needsAction=w=>!talk.includes(w.by)&&w.by!=='read'&&tools.includes(w.by)

const numbers=text=>[...text.matchAll(/\d+/g)].map(m=>Number(m[0]))
const amounts=text=>[...text.matchAll(/\d+[.,]\d{1,2}(?!\d)/g)].map(m=>Number(m[0].replace(',','.')))
// A full date or a number that the person wrote and that no part of the draft
// explains. End hours, hours as minutes, relative days, counts and differences
// from the earlier value are known.
export function lostValues(request,answer,items,earlier=[],now=new Date()){
 if(!items?.length)return []
 // Only the actions count, and a question about a value. A statement of the
 // model is no evidence.
 const asked=String(answer[0]||'').split(/(?<=[.!?…])\s+|\n+/).filter(s=>s.trim().endsWith('?')).join(' ')
 const said=JSON.stringify(answer.slice(1))+' '+asked,known=new Set([...numbers(said),...amounts(said)])
 const today=new Date(dateKey(now)+'T12:00')
 const add=(...values)=>{for(const n of values){known.add(n);if(Number.isInteger(n)&&n<24)known.add(n<12?n+12:n-12)}}
 add(...known,items.length)
 for(const i of items){
  const old=earlier.find(x=>x.id===i.id),at=i.time?minutes(i.time):0,end=at+i.duration,days=Math.round((new Date(i.date+'T12:00')-today)/864e5)
  add(end/60%24,Math.floor(end/60)%24,end%60,i.duration/60,Math.floor(i.duration/60),i.duration%60,days,days/7,i.value/100,i.saved/100,...numbers(i.date),...numbers(i.title))
  if(old)add(...numbers(old.time),...numbers(old.date),old.duration,old.duration/60,old.value/100)
  if(i.repeat!=='Once'&&i.end){
   let count=0
   for(let d=i.date;d<=i.end&&count<400;d=shift(d,1))count+=occurs(i,d)?1:0
   add(count)
  }
  if(old)for(const n of [i.duration-old.duration,(i.value-old.value)/100,(i.saved-old.saved)/100,i.time&&old.time?at-minutes(old.time):0])add(Math.abs(n),Math.abs(n)/60)
 }
 const total=items.reduce((n,i)=>n+i.duration,0)
 add(total,total/60)
 const dates=request.match(/\b\d{4}-\d{2}-\d{2}\b/g)||[]
 // "not 15 but 17" names a value that must not be there.
 // A last day leaves room before it, and a goal keeps its own date.
 const limits=valuesIn(request,dateKey(now)).dates.filter(d=>d.limit&&items.some(i=>i.kind!=='Goal'&&i.date<=d.date)).flatMap(d=>numbers(d.text))
 add(...limits)
 const rest=request.replace(/(\d)[\u00a0 ,.](?=\d{3}(?!\d))/g,'$1').replace(/\b\d{4}-\d{2}-\d{2}\b/g,' ').replace(/(?<=^|\s)(?:nie|not|zamiast|instead of|rather than)\s+(?:(?:o|na|at)\s+)?\d+(?:[.,:]\d+)*/gi,' ').match(/\d+(?:[.,:]\d+)*/g)||[]
 const explained=n=>known.has(Number(n.replace(',','.')))||numbers(n).every(x=>known.has(x))
 return [...new Set([...dates.filter(d=>!said.includes(d)&&!items.some(i=>i.date===d||i.end===d)),...rest.filter(n=>!explained(n))])].slice(0,6)
}
// A plain statement that gives an hour or a date of the request, while nothing
// was prepared, sounds like a finished job. Questions do not count, and neither
// do other numbers, which are common in small talk.
const sentences=text=>text.split(/(?<=[.!?…])\s+|\n+/).filter(s=>s.trim())
function restates(request){
 const wanted=request.includes('?')?new Set():new Set(numbers(request).filter(n=>n>0))
 return s=>wanted.size>0&&!s.trim().endsWith('?')&&(s.match(/\b\d{1,2}:\d{2}\b|\b\d{4}-\d{2}-\d{2}\b/g)||[]).some(v=>v.includes('-')?request.includes(v):[Number(v.split(':')[0]),Number(v.split(':')[0])-12].some(n=>wanted.has(n)))
}
export const soundsDone=(request,text)=>sentences(text).some(restates(request))
