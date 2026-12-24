import {readAnswer} from '../../server/answer.mjs'
import {takeWishes} from '../../server/coverage.mjs'
import {claims} from '../../server/speech.mjs'
import {effectOf} from '../../server/intents.mjs'
import {toActions} from '../../server/tools.mjs'

// What the model asked for, before any check of the application. Entries of one
// family count as the same: a visit may be an event or a task.
const families={Task:'entry',Event:'entry',Study:'entry',Habit:'entry',remind:'reminder',Alarm:'reminder',move:'change',edit:'change'}
const family=op=>families[op]||op
export function rawAnswer(requests){
 const first=requests.slice(0,requests.findIndex(r=>r.kind==='retry')<0?undefined:requests.findIndex(r=>r.kind==='retry'))
 const out={message:'',actions:[],wishes:[],broken:0}
 const seen=new Set()
 for(const r of first){
  if(r.finish==='length')out.broken++
  if(r.calls?.length){
   const before=new Set(seen)
   for(const [name,text] of r.calls)try{
    // The adapter ignores a call that a later answer repeats, and so does the score.
    const key=name+' '+text
    if(before.has(key))continue
    seen.add(key)
    const {values,actions}=toActions(name,JSON.parse(text||'{}'))
    if(name==='note_wishes'){out.message=values.reply||'';out.wishes=values.intents.map(i=>i.never?'not '+i.op:i.op)}
    out.actions.push(...actions)
   }catch{out.broken++}
  }else if(r.output)try{
   const {wishes,answer}=takeWishes(readAnswer(r.output,{}))
   out.message=answer[0];out.actions.push(...answer.slice(1));out.wishes=wishes.map(w=>w.never?'not '+w.by:w.by)
  }catch{if(r.kind==='next call'||!/^\s*[[{<]/.test(r.output))out.message||=r.output;else out.broken++}
 }
 return out
}
export function scoreMessage(step,row){
 const raw=rawAnswer(row.requests||[]),want=step.ops.filter(o=>!['talk','ask','no'].includes(o)).map(family),done=raw.actions.filter(([op])=>!['read','list','keep','cancel'].includes(op)||op==='list'&&want.includes('list')).map(a=>a[9]===true?'reminder':family(a[0]))
 const left=[...want],outside=[]
 for(const op of done){const k=left.indexOf(op);if(k>=0)left.splice(k,1);else outside.push(op)}
 const usage=key=>(row.requests||[]).reduce((n,r)=>n+(r.usage?.[key]||0),0)
 return {ok:row.ok,requests:(row.requests||[]).length,retries:(row.requests||[]).filter(r=>r.kind==='retry').length,broken:raw.broken,missing:left,outside,
  // Kept apart, because only these could harm: a change of data nobody asked for.
  risky:outside.filter(op=>op!=='entry'&&op!=='reminder'&&effectOf(op==='change'?'move':op)!=='view'),
  reports:!raw.actions.some(([op])=>effectOf(op)!=='view'&&!['read','list'].includes(op))&&claims(raw.message,step.say),wishes:raw.wishes.length,
  // A draft next to a failed expectation has to be read by a person.
  review:row.ok===false&&!!row.change,input:usage('input'),output:usage('output'),ms:row.ms}
}
// Exact two-sided McNemar test on the messages where only one variant passed.
export function mcnemar(onlyA,onlyB){
 const n=onlyA+onlyB,k=Math.min(onlyA,onlyB)
 if(!n)return 1
 let sum=0,c=1
 for(let i=0;i<=k;i++){sum+=c;c=c*(n-i)/(i+1)}
 return Math.min(1,2*sum/2**n)
}
export const percentile=(values,p)=>{const s=[...values].sort((a,b)=>a-b);return s.length?s[Math.min(s.length-1,Math.ceil(p*s.length)-1)]:0}
