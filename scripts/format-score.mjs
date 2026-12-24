import {leaks,readAnswer} from '../server/answer.mjs'
import {takeWishes} from '../server/coverage.mjs'
import {claims} from '../server/speech.mjs'
import {fromArguments,operations} from '../server/intents.mjs'
import {toActions,toolNames} from '../server/tools.mjs'
import {decodeTurn} from '../server/turn.mjs'
import {judge} from './format-judge.mjs'

const families={Task:'entry',Event:'entry',Study:'entry',Habit:'entry',remind:'reminder',Alarm:'reminder',move:'change',edit:'change'}
const family=op=>families[op]||op
const talk=['talk','ask','no']
// Four sources of a fault are kept apart. Only the second one says something
// about the model.
//   infrastructure  the provider refused, was busy, or could not be reached
//   model           empty, cut, unreadable or wrong calls, forgotten actions
//   application     the model was right, or was not even asked, and the result is wrong
//   harness         the check itself: its budget, its browser, its judge
// One attempt of the model: the answer with all its further calls and its read.
// It returns what was asked for and every fault, before the application acts.
export function readAttempt(requests,format){
 const out={message:'',actions:[],wishes:[],tools:[],faults:[],corrected:0,read:false},seen=new Set(),open=new Map()
 const fault=(kind,detail='')=>out.faults.push(detail?kind+': '+detail:kind)
 for(const r of requests){
  // No answer of the model, so nothing here can be its fault.
  if(r.failure||r.error||r.status!==undefined&&r.status!==200)continue
  if(r.finish==='length'){fault('cut answer');continue}
  const text=String(r.output||'').trim(),calls=r.calls||[]
  if(format==='list'){
   if(!text){fault('empty answer');continue}
   try{
    const {wishes,stance,answer}=takeWishes(readAnswer(text,{}))
    if(answer.slice(1).some(([op])=>op==='read')){out.read=true;continue}
    out.message=answer[0];out.actions=answer.slice(1);out.wishes=wishes;out.stance=stance
   }catch(error){fault('unreadable answer',error.reason||'')}
   continue
  }
  if(!calls.length){
   // A silent last answer is the normal end, but only after earlier calls.
   if(!text&&!out.tools.length)fault('empty answer')
   else if(text&&(leaks(text)||/^\s*[[{]/.test(text)||toolNames.some(n=>text.includes(n))))fault('call written as text')
   else if(text&&!out.message)out.message=text
   continue
  }
  const before=new Set(seen)
  for(const [raw,given] of calls){
   const name=String(raw||'').split('<|')[0].trim(),key=name+' '+given
   // The adapter ignores a call that a later answer repeats, and so does the score.
   if(before.has(key))continue
   seen.add(key)
   const wrong=(kind,detail)=>{fault(kind,detail);open.set(toolNames.includes(name)?name:'',true)}
   if(!toolNames.includes(name)){wrong('unknown tool',name.slice(0,40));continue}
   let args
   try{args=JSON.parse(given||'{}')}catch{wrong('wrong arguments',name+' is not valid JSON');continue}
   try{
    const {values,actions}=toActions(name,args)
    if(open.delete(name)||open.delete(''))out.corrected++
    out.tools.push([name,args])
    if(name==='read_data')out.read=true
    if(name==='note_wishes'){out.message=values.reply||'';out.wishes=values.intents.map(fromArguments)}
    out.actions.push(...actions)
   }catch(error){wrong('wrong arguments',error.message)}
  }
 }
 out.open=open.size
 return out
}
const acts=a=>a.actions.filter(([op])=>!['read','keep','cancel'].includes(op))
// Faults that a list of calls can hide: a wish without its action, or no call at
// all where the message needs one.
function gaps(step,a,format){
 const found=[]
 if(a.faults.some(f=>/^(cut|empty|unreadable|call written)/.test(f)))return found
 if(format==='tools'&&!a.tools.some(([n])=>n==='note_wishes'))found.push('missing call: note_wishes')
 const left=acts(a).map(([op])=>op)
 for(const w of a.wishes.filter(w=>!w.never&&operations[w.by])){const at=left.findIndex(op=>operations[w.by].can.includes(op));if(at<0)found.push('missing call for: '+w.quote);else left.splice(at,1)}
 if(step.ops.some(o=>!talk.includes(o))&&!acts(a).length&&!found.length)found.push('missing call: the message needs an action')
 return found
}
// The draft that the raw actions alone would make, held against the expectation.
function judgeRaw(step,a,{plan,pending=[],now,selected,pl},shown){
 const actions=a.actions.filter(([op])=>op!=='read')
 try{
  const reply=actions.length?decodeTurn(['OK',...actions],plan,now,selected,pl,pending,step.say):{},views=reply.views||[]
  return judge(step.want,{draft:reply.change,plan,views,text:a.message+'\n'+shown,local:true,light:views.some(v=>v.target==='pearl'),lang:views.find(v=>v.mode==='language')?.target})
 }catch{
  // Not even readable as a draft. Then only the kinds can be compared.
  const left=step.ops.map(family);return {verdict:'fail',unasked:actions.map(x=>family(x[0])).filter(op=>{const k=left.indexOf(op);if(k>=0)left.splice(k,1);return k<0&&!['open','list','theme','language','cancel','keep'].includes(op)}).map(op=>'operation '+op)}
 }
}
const refusal=f=>f.kind+' ('+['HTTP '+f.status,f.code&&'code '+f.code,f.retryAfter!==undefined&&'retry after '+f.retryAfter+' s'].filter(Boolean).join(', ')+')'
export function scoreMessage(step,row,setting){
 const requests=row.requests||[],format=setting.format,split=[1,2].map(n=>requests.filter(r=>(r.attempt||(r.kind==='retry'?2:1))===n)),[first,second]=split.map(x=>readAttempt(x,format)),retried=split[1].length>0
 const failures=requests.flatMap(r=>[...r.refused&&r.refused!==r.failure?[r.refused]:[],...r.failure?[r.failure]:[]]),answered=requests.filter(r=>r.status===200&&!r.failure),blocked=requests.at(-1)?.failure
 const last=retried&&split[1].some(r=>answered.includes(r))?second:first
 // At first: everything wrong with the first attempt, also what it corrected.
 // In the end: what nothing corrected. An interrupted answer has no end to judge.
 const asked=split[0].some(r=>answered.includes(r)),atFirst=asked?[...first.faults,...blocked?[]:gaps(step,first,format)]:[]
 const inTheEnd=asked&&!blocked?[...last.faults.filter(f=>/^(cut|empty|unreadable|call written)/.test(f)||last.open>0),...gaps(step,last,format)]:[]
 const application=[...failures.filter(f=>f.origin==='application').map(refusal),...(row.pageErrors||[]).map(e=>'error in the page: '+e)],harness=[...row.harness||[]]
 if(row.status!==undefined&&row.status!==200&&!blocked&&!harness.length)application.push('HTTP '+row.status+' although the model answered')
 const verdict=row.verdict,raws=[first,second].map(a=>judgeRaw(step,a,setting,row.shown||'')),raw=raws[last===second?1:0]
 if(row.invalid&&!inTheEnd.length&&!blocked)application.push('an answer without a fault was not used')
 // The raw answer meets the expectation, but the person did not get it.
 else if(verdict?.verdict==='fail'&&raw.verdict!=='fail'&&!inTheEnd.length)application.push('the model was right, the result is not')
 const proposed=[...new Set(raws.flatMap(j=>j.unasked))],passed=verdict?.unasked||[],usage=key=>requests.reduce((n,r)=>n+(r.usage?.[key]||0),0)
 const settled=harness.length?'not run':blocked?'unavailable':verdict?.verdict||'fail'
 return {verdict:settled,blame:settled==='fail'?application.length?'application':'model':undefined,failed:['pass','review','fail'].includes(settled)?verdict?.failed||['no result']:[],read:settled==='review'?verdict.read:[],requests:requests.length+failures.filter(f=>requests.some(r=>r.refused===f&&r.failure!==f)).length,answered:answered.length,retries:retried?1:0,
  faults:{infrastructure:failures.filter(f=>f.origin==='infrastructure').map(refusal),model:{first:atFirst,remaining:inTheEnd,corrected:first.corrected+second.corrected},application,harness},failures,
  brokenAtFirst:atFirst.length>0,brokenAfterRetry:inTheEnd.length>0,
  // Three different things: the model proposed it, the application held it back,
  // or it reached the draft that the person approves.
  unasked:{proposed,heldBack:proposed.filter(x=>!passed.includes(x)),passed},
  reports:asked&&!acts(last).length&&claims(last.message,step.say),wishes:last.wishes.map(w=>({words:w.quote,op:w.by,never:w.never})),tools:[...first.tools,...second.tools],
  together:Math.max(0,...requests.map(r=>(r.calls||[]).length)),input:usage('input'),output:usage('output'),ms:row.ms||0,waited:row.waited||0}
}
// Reasons to end a run at once. The first one also blocks later runs.
export function stopReason(rows,stop){
 const last=rows.at(-1),count=test=>rows.filter(test).length,halting=last.failures.find(f=>f.next!=='again')
 if(rows.reduce((n,r)=>n+r.unasked.passed.length,0)>=stop.unasked)return {block:true,origin:'model',reason:'an unasked change reached the draft: '+rows.flatMap(r=>r.unasked.passed).join('; ')}
 if(last.faults.harness.length)return {origin:'harness',reason:'the check ended: '+last.faults.harness.join('; ')}
 if(halting)return {origin:halting.origin,reason:'no service: '+refusal(halting)}
 if(last.verdict==='unavailable'&&last.failures.length>1)return {origin:'infrastructure',reason:'no service twice in a row: '+refusal(last.failures.at(-1))}
 if(count(r=>r.verdict==='unavailable')>=stop.unavailable)return {origin:'infrastructure',reason:'no service for '+stop.unavailable+' messages: '+refusal(last.failures.at(-1)||rows.flatMap(r=>r.failures).at(-1))}
 if(count(r=>r.faults.application.length)>=stop.application)return {origin:'application',reason:'faults of the application: '+last.faults.application.join('; ')}
 if(count(r=>r.brokenAfterRetry)>=stop.brokenAfterRetry)return {origin:'model',reason:'answers stayed broken after the retry: '+count(r=>r.brokenAfterRetry)}
 if(count(r=>r.brokenAtFirst)>=stop.brokenAtFirst)return {origin:'model',reason:'broken first answers: '+count(r=>r.brokenAtFirst)}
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
