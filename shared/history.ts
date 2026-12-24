import {maskCodes} from './words.ts'
import {forgetTurns} from './conversation.ts'
import type {Change} from './tasky.ts'

export type Topic='finance'|'private'|'entries'|'notes'
// One exchange as the browser remembers it. The provider receives lines made
// from it, never this record.
export type Exchange={user:string,reply:string,topics:Topic[],about:string[],saved?:string}
type Settled={remembered:string,topics:Topic[],about:string[]}

// A reply can quote totals. Dates and times stay useful, amounts do not.
const amounts=(text:string)=>text.replace(/\d{4}-\d{2}-\d{2}|\d{1,2}:\d{2}|£?\s?\d+(?:[ .,]\d+)*(?:\s?(?:£|gbp\b|funt\p{L}*|pounds?\b))?/giu,
 part=>/^\d{4}-\d{2}-\d{2}$|^\d{1,2}:\d{2}$/.test(part)?part:' [amount]').replace(/ {2,}/g,' ')
export function recordTurn(turns:Exchange[],user:string,settled:Settled):Exchange[]{
 const said=maskCodes(settled.remembered),reply=settled.topics.includes('finance')?amounts(said):said
 return [...turns,{user,reply,topics:settled.topics,about:settled.about}].slice(-6)
}
const labels:Record<string,string>={income:'monthly income',costs:'fixed costs',reserve:'reserve',estimate:'predicted spending'}
// Name what a change is about without an amount, a private title or a note.
export function changeTopics(change?:Change){
 const about=new Set<string>(),topics=new Set<Topic>()
 for(const key of Object.keys(change?.budget||{})){about.add(labels[key]);topics.add('finance')}
 for(const i of change?.items||[]){
  if(i.kind==='Medication'||i.private){about.add('a private reminder');topics.add('private')}
  else if(i.kind==='Expense'){about.add(i.bill?'a bill':'an expense');topics.add('finance')}
  else if(i.kind==='Goal'&&i.value){about.add('a savings goal');topics.add('finance')}
  else{about.add('an entry');topics.add('entries')}
 }
 if(change?.remove||change?.removals||change?.removeDay){about.add('a removed entry');topics.add('entries')}
 if(change?.groups||change?.rename||change?.removeGroup||change?.layout){about.add('a group');topics.add('entries')}
 if(change?.project||change?.projectDue){about.add('a project');topics.add('entries')}
 if(change?.memory||change?.facts||change?.forget){about.add('a note');topics.add('notes')}
 return {about:[...about],topics:[...topics]}
}
// The next message may refer to what was just saved. The user's own words are one
// line above, so counts, dates and hours are enough here.
export function recordSave(turns:Exchange[],change:Change):Exchange[]{
 if(!turns.length)return turns
 const entries=(change.items||[]).filter(i=>!i.private&&!['Medication','Expense','Goal'].includes(i.kind))
 const when=entries.slice(0,3).map(i=>[i.date,i.time].filter(Boolean).join(' ')).join(', ')
 const parts=changeTopics(change).about.filter(x=>x!=='an entry'&&x!=='a removed entry')
 if(entries.length)parts.push(entries.length+(entries.length===1?' entry (':' entries (')+when+(entries.length>3?', …':'')+')')
 const removed=(change.removals?.length||0)+(change.remove?1:0)+(change.removeDay?.ids.length||0)
 if(removed)parts.push(removed+' removed')
 if(change.forget&&!change.memory)parts.push('one note forgotten')
 return [...turns.slice(0,-1),{...turns.at(-1)!,saved:'Taskify: user approved, saved: '+(parts.join('; ')||'the draft')+'.'}]
}
export const recordCancel=(turns:Exchange[]):Exchange[]=>turns.length?[...turns.slice(0,-1),{...turns.at(-1)!,saved:'Taskify: draft cancelled.'}]:turns
// The latest exchange stays whole for a natural follow-up. One step back only the
// user's words remain if the exchange used saved data, so "change it to 3000"
// still has its subject. Older ones shrink to what they were about.
export function historyLines(turns:Exchange[]){
 return turns.flatMap((turn,n)=>{
  const age=turns.length-1-n,about=turn.about.join(', ')||'saved data',saved=turn.saved?[turn.saved]:[]
  if(!turn.topics.length||!age)return ['User: '+turn.user,'Tasky: '+turn.reply,...saved]
  return age===1?['User: '+turn.user,'Tasky: [answer about '+about+']',...saved]:['Earlier: '+about+'.']
 }).slice(-12)
}
export function forgetHistory(turns:Exchange[],removed:string[],added:string[]):Exchange[]{
 return turns.filter(turn=>{
  const lines=[turn.user,turn.reply,...turn.saved?[turn.saved]:[]]
  return forgetTurns(lines,removed,added).length===lines.length
 })
}
