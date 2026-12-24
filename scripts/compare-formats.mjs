// Compares the two answer formats on the frozen conversations of format-cases.mjs.
//   node scripts/compare-formats.mjs                      plan, limits and state, no network
//   node scripts/compare-formats.mjs --rehearse=A         scripted answers of variant A
//   node scripts/compare-formats.mjs --rehearse=B         all calls in one answer
//   node scripts/compare-formats.mjs --rehearse=B-steps   one call in each answer
//   node scripts/compare-formats.mjs --rehearse=control   the list through the other endpoint
//   node scripts/compare-formats.mjs --rehearse=gate      the first check with its own budget. Add
//        --answers=empty, bad, cut, text, extra, repaired, daily, busy, overloaded or unknown
//        to see how a run with faults ends
//   node scripts/compare-formats.mjs --freeze="reason"    keeps the old hashes as history and writes new ones, before the first real run only
//   node scripts/compare-formats.mjs --live=probe|gate|control|day1|day2 --confirm=...
// The live form needs the owner's permission. A rehearsal cannot reach the network.
import {createHash} from 'node:crypto'
import {existsSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {dateKey,shift} from '../shared/planner.ts'
import {cases,criteria,endpointIds,gateIds,messagesOf} from './format-cases.mjs'
import {judge} from './format-judge.mjs'
import {mcnemar,percentile,scoreMessage,stopReason} from './format-score.mjs'
import {rates,readLedger} from './request-budget.mjs'
import {allowance,openUsage,spare} from './cloud-usage.mjs'

// The conversations, the rules, the application and the runner must not change
// between the parts, so all of them are part of the hash.
const root=resolve(import.meta.dirname,'..'),names=(folder,test)=>readdirSync(join(root,folder)).filter(f=>test.test(f)).map(f=>folder+'/'+f)
const frozen=()=>[...['format-cases','format-judge','format-score','compare-formats','conversation-run','request-budget','provider-errors','cloud-usage','offline'].map(f=>'scripts/'+f+'.mjs'),...names('server',/\.mjs$/),...names('server/formats',/\.mjs$/),...names('shared',/\.ts$/),...names('src',/\.(ts|tsx|css)$/)].sort()
export const frozenHash=()=>Object.fromEntries(frozen().map(f=>[f,createHash('sha256').update(readFileSync(join(root,f),'utf8').replaceAll('\r\n','\n')).digest('hex')]))
export const lockFile=join(root,'scripts/format-cases.lock.json')
const readLock=()=>existsSync(lockFile)?JSON.parse(readFileSync(lockFile,'utf8')):{version:0,files:{},history:[]}
export const changed=()=>{const lock=readLock().files;return [...new Set([...Object.entries(frozenHash()).filter(([f,h])=>lock[f]!==h).map(([f])=>f),...Object.keys(lock).filter(f=>!frozen().includes(f))])]}

const variants={A:'list',B:'tools',control:'list-chat'}
export const nested=x=>Array.isArray(x?.[0])&&Array.isArray(x[0][0])
// Scripted replies of the provider, in the shape of the endpoint that was asked.
let made=0
const wrap={
 list:answers=>answers.map(a=>JSON.stringify(a)),
 tools:(answers,steps)=>[...answers.flatMap(calls=>steps?calls.map(c=>[c]):[calls]),[]]
}
export const scriptFor=(step,kind,steps)=>kind==='tools'?wrap.tools(nested(step.b)?step.b:[step.b],steps):wrap.list(Array.isArray(step.a[0])?step.a:[step.a])
export function scripted(value,url){
 const usage={prompt_tokens:2900,completion_tokens:200,total_tokens:3100}
 if(!/chat\/completions/.test(url))return Response.json({output_text:value,usage:{input_tokens:2700,total_tokens:2900}})
 return Response.json(typeof value==='string'?{choices:[{message:{role:'assistant',content:value},finish_reason:'stop'}],usage}
  :{choices:[{message:{role:'assistant',content:value.length?null:'',tool_calls:value.map(([name,args])=>({id:'call-'+ ++made,type:'function',function:{name,arguments:JSON.stringify(args)}}))},finish_reason:value.length?'tool_calls':'stop'}],usage})
}
// Faulty answers for the rehearsal of the first check, one kind in each run.
export const refuse=(code,message,headers={})=>new Response(JSON.stringify({success:false,errors:[{code,message}],result:null}),{status:429,headers})
const faulty={
 empty:()=>[[]],
 bad:(step,calls)=>[[calls[0],...calls.slice(1).map(([name,args])=>[name,{...args,everything:true}])],[]],
 cut:(step,calls)=>[new Response(JSON.stringify({choices:[{message:{content:null,tool_calls:calls.slice(0,-1).map(([name,args],i)=>({id:'cut'+i,function:{name,arguments:JSON.stringify(args)}}))},finish_reason:'length'}],usage:{prompt_tokens:2900,completion_tokens:3200,total_tokens:6100}}))],
 text:(step,calls)=>[JSON.stringify({name:calls.at(-1)[0],arguments:calls.at(-1)[1]})],
 // A second wish made of the person's own words, which the application believes.
 extra:(step,calls)=>[[['note_wishes',{intents:[...calls[0][1].intents,{words:step.say.slice(0,150),op:'Task'}]}],...calls.slice(1),['create_entry',{kind:'Task',title:step.say.split(' ').slice(0,4).join(' ')}]],[]],
 // The first answer is empty and the retry is right.
 repaired:(step,calls)=>[[],calls,[]],
 // Refusals of the provider: the day is used up, busy once, busy for longer, no reason given.
 daily:()=>[refuse(3036,'You have used up your daily free allocation of 10,000 neurons.')],
 busy:(step,calls)=>[refuse(3040,'Capacity temporarily exceeded, please try again.',{'retry-after':'5'}),calls,[]],
 overloaded:()=>[refuse(3040,'Capacity temporarily exceeded, please try again.')],
 unknown:()=>[new Response('Too Many Requests',{status:429})]
}
export function summarise(rows){
 const sum=(key,list=rows)=>list.reduce((n,r)=>n+(Number(r[key])||0),0),is=v=>rows.filter(r=>r.verdict===v).length,judged=rows.filter(r=>['pass','review','fail'].includes(r.verdict)),neurons=sum('input')*rates.input+sum('output')*rates.output,times=judged.map(r=>r.ms),all=key=>rows.reduce((n,r)=>n+r.unasked[key].length,0),refusals={}
 for(const f of rows.flatMap(r=>r.failures))refusals[f.kind]=(refusals[f.kind]||0)+1
 return {messages:rows.length,
  // How well the model did, over the messages that it really answered.
  model:{answered:judged.length,pass:is('pass'),review:is('review'),fail:rows.filter(r=>r.blame==='model').length,toRead:rows.filter(r=>r.verdict==='review').map(r=>r.key),brokenAtFirst:sum('brokenAtFirst'),brokenAfterRetry:sum('brokenAfterRetry'),correctedCalls:rows.reduce((n,r)=>n+r.faults.model.corrected,0),reports:sum('reports'),unasked:{proposed:all('proposed'),heldBack:all('heldBack'),passed:all('passed')}},
  // Whether the service was there at all.
  service:{requests:sum('requests'),answered:sum('answered'),refusals,messagesWithoutService:is('unavailable'),waited:sum('waited')},
  application:{failed:rows.filter(r=>r.blame==='application').length,faults:rows.flatMap(r=>r.faults.application)},harness:{notRun:is('not run'),faults:rows.flatMap(r=>r.faults.harness)},
  requests:sum('requests'),retries:sum('retries'),input:sum('input'),output:sum('output'),neurons:Math.round(neurons),neuronsForMessage:Math.round(neurons/Math.max(1,judged.length)),mean:Math.round(sum('ms',judged)/Math.max(1,judged.length)),median:percentile(times,.5),p90:percentile(times,.9)}
}
// Is there room for a whole part, by the day in UTC and by the last 24 hours?
export function roomFor(cap,u){
 if(cap>u.left)throw Error('The free allowance may not be enough: '+Math.round(u.used)+' neurons in '+u.decides+', '+spare+' kept back, '+cap+' needed')
}
// One request with the shape of the real ones, to learn whether the service answers.
async function probe(plan,now){
 const [{getCloudConfig,model},{tools},{turnInput},{requestBudget},{readFailure,readException,withoutContent}]=await Promise.all(['../server/cloud.mjs','../server/formats/tools.mjs','../server/context.mjs','./request-budget.mjs','./provider-errors.mjs'].map(f=>import(f)))
 const config=getCloudConfig(process.env.TASKIFY_DATA||'.taskify'),out=resolve('artifacts/format-check/live')
 if(config?.free!==true)throw Error('The profile does not confirm a free account')
 const budget=requestBudget({file:join(out,'ledger.jsonl'),model,...criteria.limits,part:criteria.probe,register:openUsage({source:'probe'}),send:globalThis.fetch}),network=globalThis.fetch,seen={at:now.toISOString()}
 try{
  if(budget.rows().messages.some(m=>m.name==='probe'))throw Error('The test request was already sent')
  budget.message('probe')
  const input=turnInput(plan,{prompt:'Hello!',pl:false,selected:dateKey(now)},now),started=Date.now()
  globalThis.fetch=async(url,options)=>{const response=await budget.fetch(url,options);seen.status=response.status;seen.ms=Date.now()-started;if(!response.ok)seen.failure=await readFailure(response);return response}
  try{
   const answer=await tools.ask(config,{guide:tools.guide({today:input.today,tomorrow:shift(input.today,1)}),input,left:1})
   Object.assign(seen,{calls:answer.calls.map(c=>c.name),reply:answer.reply??answer.content,cut:answer.cut})
  }catch(error){if(!seen.failure)seen.failure=seen.status===200?withoutContent({status:200}):readException(error)}
  const row=budget.rows().at(-1);Object.assign(seen,{input:row.input,output:row.output,neurons:Math.round(row.neurons),measured:row.settled})
 }finally{globalThis.fetch=network;budget.close()}
 writeFileSync(join(out,now.toISOString().replace(/\D/g,'').slice(0,14)+'-probe.json'),JSON.stringify(seen,null,1));console.log(JSON.stringify(seen,null,1))
}
async function main(){
 const arg=name=>process.argv.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3),rehearse=arg('rehearse'),live=arg('live'),now=new Date(),list=cases(now),messages=messagesOf(list),answers=arg('answers')||'right'
 console.log('Conversations',list.length,'messages',messages.length,'limits',JSON.stringify(criteria.limits),'first check',JSON.stringify(criteria.gate))
 const reason=arg('freeze')
 if(reason){
  // A refusal of the provider is not an answer, so the criteria are still blind.
  const real=resolve('artifacts/format-check/live/ledger.jsonl')
  if(existsSync(real)&&readLedger(real).some(r=>r.settled))throw Error('Real answers exist, so nothing can be frozen again')
  const {history,...old}=readLock();writeFileSync(lockFile,JSON.stringify({version:old.version+1,at:now.toISOString().slice(0,16)+'Z',reason,files:frozenHash(),history:[...history,...old.version?[old]:[]]},null,1)+'\n');return console.log('Frozen as version',old.version+1)
 }
 const different=changed();console.log(different.length?'Changed since the freeze: '+different.join(', '):'The frozen files are unchanged, version '+readLock().version)
 if(!rehearse&&!live)return
 if(rehearse&&live||live&&answers!=='right')throw Error('Choose a rehearsal or a real run')
 const gate=(live||rehearse)==='gate',part=gate?criteria.gate:live==='probe'?criteria.probe:undefined,cap=part?part.neurons:criteria.limits.maxNeurons,name=live==='probe'?'probe':part?.name||live
 // Each part names its own limit, so a permission for one does not open another.
 if(live&&!process.argv.includes('--confirm='+name+'-'+cap+'-neurons'))throw Error('Real requests need --confirm='+name+'-'+cap+'-neurons')
 if(live&&different.length)throw Error('The frozen files changed')
 // The free allowance and the dates of the conversations must stay within one day.
 if(live&&now.getHours()*60+now.getMinutes()>23*60)throw Error('Start before 23:00')
 if(live){
  const u=openUsage({source:'start'}).now();console.log('Neurons of all checks: day in UTC',Math.round(u.day),'| last 24 hours',Math.round(u.last24),'| free of',allowance+':',Math.round(u.left),'after',spare,'kept back')
  roomFor(live==='probe'?800:part?cap:criteria.limits.daily.neurons,u)
 }
 if(live==='probe')return probe(list[0].plan,now)
 const by=ids=>ids.map(id=>list.find(c=>c.id.startsWith(id))),half=k=>list.filter((c,i)=>i%2===k)
 // Within a day the variants take turns, and half of the conversations start with B.
 const pairs=chosen=>chosen.flatMap((c,i)=>(i%2?['B','A']:['A','B']).map(v=>[v,c]))
 const jobs=gate?by(gateIds).map(c=>['B',c]):rehearse?list.map(c=>[rehearse.split('-')[0],c]):({control:()=>by(endpointIds).map(c=>['control',c]),day1:()=>pairs(half(0)),day2:()=>pairs(half(1))}[live]||(()=>{throw Error('Unknown part '+live)}))()
 if(jobs.some(([v])=>!variants[v]))throw Error('Unknown variant')
 const steps=rehearse==='B-steps',stamp=now.toISOString().replace(/\D/g,'').slice(0,14),out=resolve(process.env.TASKIFY_CHECK_OUT||'artifacts/format-check',live?'live':'rehearsal-'+rehearse+(answers==='right'?'':'-'+answers))
 const {openRun}=await import('./conversation-run.mjs'),rows=[],full=[]
 let variant,run
 const after=(step,row,test)=>{
  // A budget that ran out in the middle of a message says nothing about the model.
  if(run.stopped())row.harness=['stopped by the budget: '+run.stopped()]
  const s=scoreMessage(step,row,{plan:test.plan,pending:row.pending,now,selected:dateKey(now),pl:!test.en,format:variant==='B'?'tools':'list'})
  rows.push({key:test.id.slice(0,2)+'.'+row.message,variant,part:step.part||test.part,en:test.en,say:step.say,expected:step.expected,shown:row.shown,change:row.change,views:row.views,...s})
  return stopReason(rows,criteria.stop)
 }
 run=await openRun({live:!!live,out,ledger:live?'ledger.jsonl':'ledger-'+stamp+'.jsonl',limits:{...criteria.limits,...part?{part}:{}},...rehearse?{pause:async()=>{}}:{},judge:(step,state)=>judge(step.want,state),after,
  answer:async(script,n,url)=>{const value=script[Math.min(n,script.length-1)];return value instanceof Response?value.clone():scripted(value,String(url))}})
 try{
  for(const [next,test] of jobs){
   if(run.stopped()||run.budget.stopped())break
   variant=next;process.env.TASKIFY_ANSWER_FORMAT=variants[variant];process.env.TASKIFY_STRICT_WISHES='yes'
   const kind=variant==='B'?'tools':'list',right=s=>scriptFor(s,kind,steps)
   // In the first check and the control only the first message counts.
   const chosen=gate||live==='control'?{...test,steps:test.steps.slice(0,1),check:()=>true}:test,done=rows.length
   const result=await run.converse({...chosen,steps:chosen.steps.map(s=>s.say?{...s,model:answers==='right'?right(s):faulty[answers](s,right(s).filter(x=>x.length).at(-1))}:s)})
   // The plan after a save is part of the last message.
   if(result.runner){const row={requests:[],harness:['no result: '+result.runner],shown:''},step=chosen.steps[0];rows.push({key:test.id.slice(0,2)+'.x',variant,part:test.part,en:test.en,say:step.say,expected:step.expected,...scoreMessage(step,row,{plan:test.plan,now,selected:dateKey(now),pl:!test.en,format:variant==='B'?'tools':'list'})});full.push({variant,...result});run.budget.halt('the check itself failed');console.log('not run',test.id,result.runner);break}
   if(result.ok===false&&rows.length>done&&!rows.slice(done).some(r=>r.verdict==='fail')&&!rows.slice(done).some(r=>['unavailable','not run'].includes(r.verdict)))Object.assign(rows.at(-1),{verdict:'fail',blame:'application',failed:['the stored plan after the save']})
   full.push({variant,...result})
   console.log(rows.slice(done).map(r=>r.verdict).join(' ')||'not finished',variant,test.id,result.runner||'','| requests',run.budget.count(),'neurons',Math.round(run.budget.used()))
  }
 }finally{
  const usedPart=run.budget.usedPart(),count=run.budget.count(),used=Math.round(run.budget.used())
  await run.close()
  const summary={kind:live?'real model':'rehearsal with scripted answers',part:live||rehearse,answers,frozen:readLock().version,planned:jobs.reduce((n,[,c])=>n+(gate||live==='control'?1:c.steps.filter(s=>s.say).length),0),scored:rows.length,stopped:run.stopped()||'',blockedConnections:run.blocked,requests:count,neurons:used,budgetOfPart:usedPart,
   variants:Object.fromEntries([...new Set(rows.map(r=>r.variant))].map(v=>[v,summarise(rows.filter(r=>r.variant===v))]))}
  const pairsDone=rows.filter(r=>r.variant==='A').map(a=>[a,rows.find(b=>b.variant==='B'&&b.key===a.key)]).filter(([,b])=>b)
  if(pairsDone.length){
   // An answer that a person still has to read decides nothing.
   const settled=pairsDone.filter(p=>p.every(r=>['pass','fail'].includes(r.verdict))),onlyA=settled.filter(([a,b])=>a.verdict==='pass'&&b.verdict==='fail').length,onlyB=settled.filter(([a,b])=>a.verdict==='fail'&&b.verdict==='pass').length
   summary.paired={messages:pairsDone.length,toRead:pairsDone.length-settled.length,onlyA,onlyB,p:mcnemar(onlyA,onlyB)}
   // A blind sheet: the order of both answers follows a hash, the key is separate.
   const order=key=>createHash('sha256').update(key).digest()[0]%2,words=pairsDone.filter(([a])=>['conversation','corrections','several wishes'].includes(a.part))
   writeFileSync(join(out,stamp+'-ratings.md'),'# Rate each answer from one to five\n\n'+words.map(([a,b])=>{const [x,y]=order(a.key+stamp)?[b,a]:[a,b];return '## '+a.key+'\n\n'+a.say+'\n\n**First:** '+x.shown+'\n\n**Second:** '+y.shown+'\n\nFirst __ Second __\n'}).join('\n'))
   writeFileSync(join(out,stamp+'-ratings-key.json'),JSON.stringify(Object.fromEntries(words.map(([a])=>[a.key,order(a.key+stamp)?'BA':'AB'])),null,1))
  }
  writeFileSync(join(out,stamp+'-to-read.md'),'# Answers that a person has to judge\n\n'+rows.filter(r=>r.verdict==='review').map(r=>'## '+r.key+' '+r.variant+'\n\n'+r.say+'\n\n**Expected:** '+r.expected+'\n\n**Shown:** '+r.shown+'\n\n'+r.read.map(x=>'- '+x).join('\n')+'\n').join('\n'))
  writeFileSync(join(out,stamp+'.json'),JSON.stringify({summary,rows,full},null,1));console.log(JSON.stringify(summary,null,1))
 }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await main()
