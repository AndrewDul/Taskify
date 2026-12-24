import {once} from 'node:events'
import {mkdirSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {basename,join} from 'node:path'
import {BudgetStop,readUsage,requestBudget} from './request-budget.mjs'
import {openUsage} from './cloud-usage.mjs'
import {blocked,goOffline} from './offline.mjs'
import {readException,readFailure,withoutContent} from './provider-errors.mjs'

// Runs fictional conversations through the real interface, server, prompt and
// decoder. Live or rehearsed, every provider request passes the budget guard.
// Only the credentials come from the owner's folder. Plans, accounts and
// conversations live in a new temporary folder and separate browser profiles.
// "judge" gives a verdict for a message, "after" may end the run with a reason.
export async function openRun({live,out,ledger,limits,answer,judge:verdictOf,after,pause=ms=>new Promise(done=>setTimeout(done,ms))}){
 mkdirSync(out,{recursive:true})
 const {model,getCloudConfig}=await import('../server/cloud.mjs')
 const config=live?getCloudConfig(process.env.TASKIFY_DATA||'.taskify'):{account:'0'.repeat(32),token:'rehearsal-only'}
 if(!config)throw Error('Cloud AI is not configured')
 // Without the owner's confirmation of a free account nothing starts.
 if(live&&config.free!==true)throw Error('The profile does not confirm a free account')
 const folder=mkdtempSync(join(tmpdir(),'taskify-model-check-'))
 Object.assign(process.env,{TASKIFY_DATA:folder,TASKIFY_TEST:'yes',CF_ACCOUNT:config.account,CF_TOKEN:config.token,CF_FREE_ONLY:'yes'})
 const network=globalThis.fetch,online=live?undefined:goOffline()
 let script=[],turnRequests=[],stop,attempt=1,sends=0
 // One ledger holds all live runs and is never cleared. A rehearsal gets its own.
 const register=live?openUsage({source:join(basename(out),ledger)}):undefined,budget=requestBudget({file:join(out,ledger),model,...limits,register,send:live?network:(url,options)=>answer(script,sends++,url,JSON.parse(options.body))})
 // Keep what each request asked for and returned. All content is fictional.
 globalThis.fetch=async(url,options)=>{
  const body=JSON.parse(options.body),chat=!!body.messages,guide=chat?body.messages[0].content:body.instructions,input=JSON.parse(chat?body.messages[1].content:body.input)
  const refused=guide.split('Your last answer was refused and nothing ran.')[1]
  // A read after the retry has another guide, but it is still the second attempt.
  if(refused)attempt=2
  const record={attempt,kind:chat&&body.messages.length>2?'next call':refused?'retry':input.data?'after read':'answer',bytes:Buffer.byteLength(options.body)}
  if(refused&&record.kind==='retry')record.reason=refused.trim()
  if(input.data)record.data=input.data
  turnRequests.push(record)
  const started=Date.now()
  try{
   let response=await budget.fetch(url,options)
   // A busy provider gets one more try after a pause. It is a request like any
   // other for the budget, and its waiting time is kept apart from the answer.
   const failure=response.ok?undefined:await readFailure(response),wait=Math.max(failure?.retryAfter??20,1)
   if(failure?.kind==='out of capacity'&&wait<=60){
    record.refused=failure;await pause(wait*1000);record.waited=Date.now()-started
    response=await budget.fetch(url,{...options,signal:AbortSignal.timeout(45000)})
   }
   record.ms=Date.now()-started-(record.waited||0);record.status=response.status
   if(!response.ok)record.failure=await readFailure(response)
   const data=await response.clone().json().catch(()=>({})),result=data.result||data,choice=result.choices?.[0]
   record.output=choice?choice.message?.content||'':result.output_text||result.output?.filter(p=>p.type==='message').flatMap(p=>p.content||[]).map(p=>p.text).join('')||''
   if(choice){record.finish=choice.finish_reason;record.calls=(choice.message?.tool_calls||[]).map(c=>[c.function?.name,c.function?.arguments])}
   record.usage=readUsage(data)
   if(response.ok&&!choice&&!record.output&&!record.usage)record.failure=withoutContent(response)
   return response
  }catch(error){
   if(error instanceof BudgetStop){if(record.refused)record.failure=record.refused;else turnRequests.pop();stop=error.message}
   else{record.error=error.name;record.failure=readException(error)}
   throw error
  }
 }
 const {server}=await import('../server/main.mjs')
 server.listen(0,'127.0.0.1');await once(server,'listening')
 const url='http://127.0.0.1:'+server.address().port
 const {chromium}=await import('playwright-core'),browser=await chromium.launch()
 // The server accepts thirty messages a minute from one guest. Stay below that.
 const sentAt=[]
 async function pace(){
  while(sentAt.filter(t=>Date.now()-t<61000).length>=28)await new Promise(done=>setTimeout(done,1000))
  sentAt.push(Date.now())
 }
 const stable=p=>JSON.stringify([p.items,p.memory,p.groups,p.budgets,p.projects])
 async function converse(test){
  const context=await browser.newContext({locale:test.en?'en-GB':'pl-PL',serviceWorkers:'block',reducedMotion:'reduce',viewport:{width:1280,height:860}})
  await context.route(u=>!['127.0.0.1','localhost'].includes(u.hostname),route=>{blocked.push(new URL(route.request().url()).hostname);return route.abort()})
  const page=await context.newPage(),log=[],replies=[],texts=[],broken=[]
  page.on('pageerror',error=>broken.push(error.message.slice(0,200)))
  page.setDefaultTimeout(live?160000:9000)
  try{
   await page.addInitScript(({plan,ui})=>{
    if(localStorage.started)return
    Object.assign(localStorage,{guest:JSON.stringify(plan),started:'yes',taskifyUI:ui,appearance:'dark'})
    sessionStorage.setItem('taskify.chat.all.v2.guest','on')
   },{plan:test.plan,ui:test.en?'en':'pl'})
   await page.goto(url)
   const box=page.locator('form.ask textarea'),preview=page.locator('.preview')
   await box.waitFor()
   if(test.start){
    // Open the module beside the chat with a local command, so it costs no request.
    const cloud=on=>page.evaluate(v=>sessionStorage.setItem('taskify.chat.all.v2.guest',v),on?'on':'off')
    await cloud(false)
    await box.fill(test.en?'open '+test.start.toLowerCase():{Calendar:'otwórz kalendarz',Finance:'pokaż finanse'}[test.start])
    await box.press('Enter')
    await page.locator('.commandBoard').waitFor()
    await cloud(true)
   }
   const view=async()=>({texts,text:texts.at(-1)||'',views:replies.at(-1)?.views||[],plan:await page.evaluate(()=>JSON.parse(localStorage.guest)),
    draft:await preview.count()?drafted:undefined,board:await page.locator('.commandBoard').isVisible().catch(()=>false),
    ...await page.evaluate(()=>({light:document.documentElement.classList.contains('pearl'),lang:document.documentElement.lang}))})
   const judge=(check,state)=>{state.unchanged=stable(state.plan)===stable(test.plan);try{return !!check(state)}catch(error){log.push({check:error.message});return false}}
   const total=test.steps.filter(s=>s.say).length
   let drafted
   for(const step of test.steps){
    if(step.save){
     if(!await preview.count()){log.push({save:'no draft'});continue}
     await preview.locator('.line > button.white').last().click()
     const question=page.locator('dialog.question button.white')
     await Promise.race([preview.waitFor({state:'hidden'}),question.waitFor()])
     if(await question.count()){log.push({save:'asked for consent'});await question.click();await preview.waitFor({state:'hidden'})}
     log.push({save:'saved',shown:await page.locator('.taskyMessage').last().innerText()})
     drafted=undefined
     continue
    }
    try{budget.message(test.id)}catch(error){if(!(error instanceof BudgetStop))throw error;stop=error.message;break}
    await pace()
    script=step.model;turnRequests=[];attempt=1;sends=0
    const pending=drafted?.items||[]
    const answered=page.waitForResponse(r=>r.url().endsWith('/api/chat'))
    // The step below reports a missing answer. Without this the whole run would end.
    answered.catch(()=>{})
    const started=Date.now()
    await box.fill(step.say);await box.press('Enter')
    const response=await answered
    await page.locator('.taskyMessage.pending').waitFor({state:'hidden'})
    const ms=Date.now()-started,reply=await response.json(),text=await page.locator('.taskyMessage').last().innerText()
    replies.push(reply);texts.push(text)
    if(reply.change)drafted=reply.change
    const message=log.filter(x=>x.user).length+1,row={user:step.say,message,ms:ms-turnRequests.reduce((n,r)=>n+(r.waited||0),0),waited:turnRequests.reduce((n,r)=>n+(r.waited||0),0),pageErrors:broken.splice(0),status:response.status(),shown:text,invalid:reply.invalid===true,hint:reply.hint,views:reply.views,change:reply.change,said:reply.said,local:!!reply.local,missed:reply.missed,requests:turnRequests,...verdictOf?{pending}:{}}
    log.push(row)
    if(verdictOf&&response.status()===200)row.verdict=verdictOf(step,{...await view(),...reply.change?{draft:reply.change}:{},said:reply.said,local:!!reply.local,missed:reply.missed,invalid:reply.invalid===true})
    if(verdictOf&&row.verdict)row.ok=row.verdict.verdict!=='fail'
    // Decided before the next message is typed, so nothing more can be sent.
    const end=after?.(step,row,test)
    if(end){budget.halt(end.reason,end.block);stop=end.reason;break}
    if(stop||response.status()!==200)break
    if(!verdictOf&&(step.check||message<total))row.ok=judge(step.check||(()=>true),await view())
   }
   const state=await view(),refused=log.some(x=>x.status&&x.status!==200)
   const ok=judge(test.check,state)
   const last=log.findLast(x=>x.user)
   if(last&&last.message===total)last.ok=last.ok===undefined?ok:ok===null?ok:ok&&last.ok
   const outcome={light:state.light,lang:state.lang,board:state.board,draft:!!state.draft,items:state.plan.items,memory:state.plan.memory,groups:state.plan.groups,budgets:state.plan.budgets,projects:state.plan.projects}
   return {id:test.id,area:test.area,en:test.en,expected:test.expected,started:true,ok:stop||refused?null:ok,log,outcome,before:{items:test.plan.items,memory:test.plan.memory}}
  }catch(error){return {id:test.id,area:test.area,en:test.en,expected:test.expected,started:true,ok:stop?null:false,runner:error.message.slice(0,400),log}}
  finally{await context.close()}
 }
 return {converse,budget,model,browser,blocked,stopped:()=>stop,
  async close(){await browser.close();await new Promise(done=>server.close(done));rmSync(folder,{recursive:true,force:true});budget.close();globalThis.fetch=network;online?.()}}
}
