import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {clean,readException,readFailure,retryAfter,withoutContent} from '../scripts/provider-errors.mjs'
import {readLedger,requestBudget} from '../scripts/request-budget.mjs'
import {scoreMessage,stopReason} from '../scripts/format-score.mjs'
import {judge} from '../scripts/format-judge.mjs'
import {cases,criteria,messagesOf} from '../scripts/format-cases.mjs'
import {refuse,scriptFor,summarise} from '../scripts/compare-formats.mjs'

const now=new Date('2031-02-03T10:00'),day='2031-02-03',m=messagesOf(cases(now)).find(x=>x.id.startsWith('07')),model='@cf/openai/gpt-oss-120b',url='https://api.cloudflare.com/client/v4/accounts/0/ai/v1/chat/completions'
const day0=await readFailure(refuse(3036,'You have used up your daily free allocation of 10,000 neurons.')),busy=await readFailure(refuse(3040,'Capacity temporarily exceeded, please try again.',{'retry-after':'7'})),odd=await readFailure(new Response('Too Many Requests',{status:429}))
const calls=scriptFor(m,'tools')[0].map(([n,a])=>[n,JSON.stringify(a)]),good={attempt:1,status:200,finish:'tool_calls',output:'',calls,usage:{input:3000,output:100}}
const expense={items:[{id:'1',kind:'Expense',title:'Bilet do kina',date:day,time:'',duration:30,group:'Personal',priority:'Medium',repeat:'Once',end:'',checks:[],remind:false,value:840,saved:0,notes:''}]}
const right=judge(m.want,{draft:expense,views:[],plan:m.plan,text:'Proponuję zmianę.'}),score=row=>scoreMessage(m,{ms:900,...row},{plan:m.plan,now,selected:day,pl:true,format:'tools'})

test('the refusals of Cloudflare are told apart by code, in every shape of the answer',async()=>{
 assert.deepEqual([day0.kind,day0.code,day0.next],['daily allowance used up',3036,'wait']);assert.deepEqual([busy.kind,busy.code,busy.next,busy.retryAfter],['out of capacity',3040,'again',7]);assert.deepEqual([odd.kind,odd.code,odd.next],['too many requests, cause unknown',undefined,'stop'])
 const read=(body,status=429,headers)=>readFailure(new Response(typeof body==='string'?body:JSON.stringify(body),{status,headers}))
 for(const body of [{errors:[{code:'3036',message:'x'}]},{error:{code:3036,message:'x'}},{error:{message:'AiError: 3036: account limited'}},{error:'you have used up your daily free allocation of 10,000 neurons'},{result:{error:{code:3036}}},{errors:[{message:'3036: limited'}]}])assert.equal((await read(body)).kind,'daily allowance used up',JSON.stringify(body))
 assert.equal((await read({errors:[{message:'Capacity temporarily exceeded, please try again.'}]})).kind,'out of capacity')
 // What the service really sent, with a code that the documentation does not list.
 const real=await read({errors:[{code:4006,message:"AiError: AiError: you have used up your daily free allocation of 10,000 neurons, please upgrade to Cloudflare's Workers Paid plan if you would like to continue usage."}]});assert.deepEqual([real.kind,real.code,real.next],['daily allowance used up',4006,'wait']);assert.equal((await read({errors:[{code:4006,message:''}]})).next,'wait')
 // A number in the text is not a code. "10,000 requests in 3036 ms" says nothing.
 assert.equal((await read({errors:[{message:'Slow down, 3036 ms'}]})).kind,'too many requests, cause unknown')
 const kinds=[[403,5035,'account or model not allowed','infrastructure'],[404,3042,'model not available','infrastructure'],[408,3007,'timeout','infrastructure'],[413,3006,'request not accepted','application'],[400,5004,'request not accepted','application']]
 for(const [status,code,kind,origin] of kinds){const f=await read({errors:[{code,message:'x'}]},status);assert.deepEqual([f.kind,f.origin],[kind,origin])}
 for(const [status,kind] of [[500,'fault of the provider'],[503,'fault of the provider'],[401,'account or model not allowed'],[400,'request not accepted'],[302,'unknown refusal']])assert.equal((await read('',status)).kind,kind)
 assert.equal(readException({name:'TimeoutError'}).kind,'timeout');assert.equal(readException({name:'TypeError',cause:{code:'ECONNRESET'}}).message,'ECONNRESET');assert.equal(withoutContent({status:200}).origin,'infrastructure')
})
test('Retry-After is read as seconds or a date, and nothing private is kept',()=>{
 const at=Date.parse('2031-02-03T10:00:00Z')
 assert.deepEqual([retryAfter('30'),retryAfter('Mon, 03 Feb 2031 10:01:30 GMT',at),retryAfter('Mon, 03 Feb 2031 09:00:00 GMT',at),retryAfter(null),retryAfter(''),retryAfter('soon')],[30,90,0,undefined,undefined,undefined])
 const text=clean('Account '+'a1'.repeat(16)+' of ola@example.org, Bearer abcdefghijklmnop12345 failed '+'x'.repeat(900));assert.doesNotMatch(text,/a1a1|ola@|abcdefghij/);assert.ok(text.length<=300)
})
test('a refusal counts for the service and never for the model',()=>{
 for(const failure of [day0,busy,odd,readException({name:'TimeoutError'})]){
  const s=score({status:429,requests:[{attempt:1,status:429,output:'',calls:[],failure}],shown:'…'})
  assert.equal(s.verdict,'unavailable');assert.deepEqual([s.brokenAtFirst,s.brokenAfterRetry,s.faults.model.first,s.faults.application],[false,false,[],[]]);assert.equal(s.faults.infrastructure.length,1)
 }
 // Cut off in the middle of a message: the first calls were fine, nothing is judged.
 const half=score({status:429,requests:[{...good,calls:calls.slice(0,1)},{attempt:1,status:429,failure:busy}]});assert.deepEqual([half.verdict,half.brokenAfterRetry,half.answered],['unavailable',false,1])
 // Busy once, then right: the message counts, and so does the refusal.
 const late=score({status:200,verdict:right,waited:7000,requests:[{...good,refused:busy}]});assert.deepEqual([late.verdict,late.requests,late.answered,late.brokenAtFirst],['pass',2,1,false])
 const sum=summarise([score({status:429,requests:[{attempt:1,status:429,failure:busy}]}),late,score({status:200,verdict:right,requests:[good]})])
 assert.deepEqual([sum.model.answered,sum.model.pass,sum.model.fail,sum.model.brokenAtFirst],[2,2,0,0]);assert.deepEqual([sum.service.requests,sum.service.answered,sum.service.refusals,sum.service.messagesWithoutService],[4,2,{'out of capacity':2},1]);assert.equal(sum.mean,900)
})
test('faults of the application and of the check have their own place',()=>{
 // The model was right. What reached the person was not.
 const wrong=judge(m.want,{draft:{items:[{...expense.items[0],value:8400}]},views:[],plan:m.plan,text:''}),app=score({status:200,verdict:wrong,requests:[good]})
 assert.deepEqual([app.verdict,app.blame,app.brokenAtFirst],['fail','application',false])
 assert.deepEqual([score({status:500,requests:[good]}).blame,score({status:200,invalid:true,verdict:judge(m.want,{invalid:true,views:[],plan:m.plan,text:''}),requests:[good]}).blame],['application','application'])
 assert.match(score({status:200,verdict:right,pageErrors:['x is not a function'],requests:[good]}).faults.application.join(),/error in the page/)
 const rejected={status:400,kind:'request not accepted',origin:'application',next:'stop'};assert.deepEqual([score({status:502,requests:[{attempt:1,status:400,failure:rejected}]}).faults.application.length,score({status:502,requests:[{attempt:1,status:400,failure:rejected}]}).faults.infrastructure.length],[1,0])
 // The model was wrong.
 const bad=[calls[0],['create_entry',JSON.stringify({kind:'Expense',title:'Bilet do kina',date:day,amount_gbp:84})]],own=score({status:200,verdict:wrong,requests:[{...good,calls:bad}]});assert.equal(own.blame,'model')
 const none=score({status:200,requests:[{attempt:1,status:200,output:'',calls:[]}],invalid:true});assert.deepEqual([none.blame,none.brokenAtFirst,none.faults.application],['model',true,[]])
 const halted=score({harness:['stopped by the budget: Neuron limit'],requests:[good]});assert.deepEqual([halted.verdict,halted.faults.application],['not run',[]])
 const sum=summarise([app,own,halted]);assert.deepEqual([sum.model.fail,sum.application.failed,sum.harness.notRun],[1,1,1])
})
test('each source of a fault ends a run for its own reason',()=>{
 const stop=criteria.stop,lost=f=>score({status:429,requests:[{attempt:1,status:429,failure:f}]}),fine=score({status:200,verdict:right,requests:[good]})
 assert.match(stopReason([fine,lost(day0)],stop).reason,/daily allowance used up.*3036/);assert.match(stopReason([lost(odd)],stop).reason,/cause unknown/)
 assert.equal(stopReason([lost(busy)],stop),undefined);assert.equal(stopReason([fine],stop),undefined)
 assert.match(stopReason([lost(busy),fine,lost(busy)],stop).reason,/no service for 2 messages.*3040, retry after 7 s/);assert.equal(stopReason([lost(busy),lost(busy)],stop).origin,'infrastructure')
 assert.equal(stopReason([score({status:500,requests:[good]}),score({status:500,requests:[good]})],stop).origin,'application');assert.equal(stopReason([score({harness:['x'],requests:[]})],stop).origin,'harness')
})
test('a used up day stays closed until midnight UTC, and the older ledger is still read',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'taskify-provider-')),file=join(folder,'ledger.jsonl');t.after(()=>rmSync(folder,{recursive:true}))
 // The two refusals of the first check were stored without a cause.
 writeFileSync(file,'{"type":"message","part":"gate","name":"07 cinema ticket","at":"2031-02-03T02:59:07.715Z"}\n{"type":"reserve","id":"a","at":"2031-02-03T02:59:07.784Z","neurons":750,"part":"gate"}\n{"type":"fail","id":"a","status":429}\n')
 let time=Date.parse('2031-02-03T12:00Z'),answer=()=>refuse(3036,'used up'),sent=0
 const make=part=>requestBudget({file,...criteria.limits,part,model,clock:()=>time,send:async()=>{sent++;return answer()}}),one=b=>b.fetch(url,{body:JSON.stringify({model,messages:[{role:'system',content:'g'}],max_tokens:100})})
 let b=make(criteria.probe);assert.deepEqual([b.usedPart().requests,b.usedPart().messages],[1,1]);await one(b);await assert.rejects(one(b),/allowance of today is used up/);b.close()
 b=make(criteria.gate);await assert.rejects(one(b),/allowance of today is used up/);assert.equal(b.usedPart().requests,0,'the second check has its own budget')
 time+=13*36e5;answer=()=>Response.json({choices:[{}],usage:{prompt_tokens:50,completion_tokens:5,total_tokens:55}});await one(b);b.close();assert.equal(sent,2)
 const rows=readLedger(file);assert.deepEqual(rows.map(r=>[r.part,r.status,r.failure?.code,r.settled]),[['gate',429,undefined,false],['gate',429,3036,false],['gate-2',undefined,undefined,true]]);assert.doesNotMatch(readFileSync(file,'utf8'),/Bearer|accounts/)
})
