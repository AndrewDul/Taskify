// Forty fictional conversations through the real interface, server, prompt and decoder.
//   node scripts/model-check.mjs              shows the plan and the limits, no network
//   node scripts/model-check.mjs --rehearse   runs everything against scripted answers
//   node scripts/model-check.mjs --live --confirm=100-requests-8000-neurons
// The live form needs the owner's permission. It never prints or stores credentials.
import {writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {areas,cases} from './model-check-cases.mjs'
import {openRun} from './conversation-run.mjs'
import {rates} from './request-budget.mjs'

const limits={maxRequests:100,maxNeurons:8000}
const confirmation='--confirm='+limits.maxRequests+'-requests-'+limits.maxNeurons+'-neurons'
// The environment can lower a limit, never raise it.
for(const [key,name] of [['maxRequests','TASKIFY_CHECK_REQUESTS'],['maxNeurons','TASKIFY_CHECK_NEURONS']]){
 const value=Number(process.env[name])
 if(value>0)limits[key]=Math.min(limits[key],value)
}
// Take one conversation from each area in turn, so an early stop still leaves a broad result.
function spread(all){
 const queues=areas.map(a=>all.filter(c=>c.area===a)),order=[]
 while(queues.some(q=>q.length))for(const q of queues)if(q.length)order.push(q.shift())
 return order
}
const live=process.argv.includes('--live'),rehearse=process.argv.includes('--rehearse')
const now=new Date(),list=spread(cases(now)),messages=list.flatMap(c=>c.steps).filter(s=>s.say).length
console.log('Conversations',list.length,'messages',messages,'areas',areas.length,'limits',limits.maxRequests,'requests and',limits.maxNeurons,'neurons')
if(!live&&!rehearse)process.exit(0)
if(live&&!process.argv.includes(confirmation))throw Error('Live requests need '+confirmation)
if(live&&now.getHours()*60+now.getMinutes()>23*60+30)throw Error('Start before 23:30, so that all conversations use the same date')
const out=resolve(process.env.TASKIFY_CHECK_OUT||'artifacts/model-check',live?'live':'rehearsal')
const stamp=now.toISOString().replace(/\D/g,'').slice(0,14)
const scripted=async(script,n)=>Response.json({output_text:JSON.stringify(script[Math.min(n,script.length-1)]),usage:{input_tokens:2700,total_tokens:3100}})
const run=await openRun({live,out,ledger:live?'ledger.jsonl':'ledger-'+stamp+'.jsonl',limits,answer:scripted}),{budget,model}=run,rows=[]
if(live&&budget.count())console.log('Already used in earlier runs:',budget.count(),'requests',Math.round(budget.used()),'neurons')
try{
 for(const test of list){
  if(run.stopped()||budget.stopped())break
  rows.push(await run.converse(test))
  const row=rows.at(-1)
  console.log(row.ok===null?'not finished':row.ok?'pass':'FAIL',row.id,'| requests',budget.count(),'neurons',Math.round(budget.used()))
 }
}finally{
 await run.close()
 const done=rows.filter(r=>r.ok!==null),all=budget.rows(),sum=key=>all.reduce((n,r)=>n+(r[key]||0),0)
 const summary={kind:live?'real model':'rehearsal with scripted answers',model,planned:list.length,started:rows.length,finished:done.length,passed:done.filter(r=>r.ok).length,
  requests:all.length,neurons:Math.round(budget.used()),input:sum('input'),output:sum('output'),unsettled:all.filter(r=>!r.settled).length,stopped:run.stopped()||(rows.length<list.length?'Request limit or two provider errors in a row':''),rates,
  areas:Object.fromEntries(areas.map(a=>[a,done.filter(r=>r.area===a&&r.ok).length+'/'+list.filter(c=>c.area===a).length]))}
 writeFileSync(join(out,stamp+'.json'),JSON.stringify({summary,rows},null,1))
 console.log(JSON.stringify(summary,null,1))
}
