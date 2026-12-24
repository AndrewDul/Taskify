import assert from 'node:assert/strict'
import {brain} from '../server/brain.mjs'
import {empty} from '../shared/planner.ts'

// Run the real request builder, decoder and interface against scripted model
// output. Nothing leaves this process, so the results say nothing about a model.
const config={account:'0'.repeat(32),token:'fake-only',free:true}
const network=globalThis.fetch
let provider
globalThis.fetch=(target,options)=>String(target).startsWith('https://api.cloudflare.com/')?provider(options):network(target,options)
let turn=Promise.resolve()
async function answer(plan,body,replies,now){
 // One scripted provider at a time, also when several pages run together.
 const run=turn.then(async()=>{
  const inputs=[]
  provider=async options=>{
   inputs.push(JSON.parse(JSON.parse(options.body).input))
   const value=replies[Math.min(inputs.length,replies.length)-1]
   return Response.json({output_text:value?.raw??JSON.stringify(value),usage:{total_tokens:10,input_tokens:8}})
  }
  const result=await brain(config,plan,body,now)
  return {reply:result.reply,inputs}
 })
 turn=run.catch(()=>{})
 return run
}
export async function openChat(browser,url,errors,{plan=empty(),mobile=false,locale='pl-PL',ui='pl',now,theme='dark',width,consent='on',signed=false}={}){
 const context=await browser.newContext({locale,serviceWorkers:'block',reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile,viewport:mobile?{width:width||390,height:844}:{width:width||1280,height:860}})
 const page=await context.newPage()
 page.setDefaultTimeout(8000)
 page.on('pageerror',e=>errors.push(e.message))
 if(now)await page.clock.setFixedTime(now)
 await page.addInitScript(({plan,ui,theme,consent})=>{
  if(localStorage.started)return
  Object.assign(localStorage,{guest:JSON.stringify(plan),started:'yes',appearance:theme})
  if(ui)localStorage.taskifyUI=ui
  if(consent==='on')sessionStorage.setItem('taskify.chat.all.v2.guest','on')
  else if(consent)sessionStorage.setItem('taskify.chat.all.v1.guest',consent.slice(4))
 },{plan,ui,theme,consent})
 const calls=[],inputs=[]
 let next=[],hold
 if(signed)await page.route('**/api/me',async r=>{const reply=await r.fetch();await r.fulfill({response:reply,json:{...await reply.json(),ai:true}})})
 else await page.route('**/api/me',r=>r.fulfill({json:{session:'guest',ai:true}}))
 for(const path of ['ask','local'])await page.route('**/api/'+path,r=>{errors.push('Unexpected fallback '+path);return r.abort()})
 await page.route('**/api/chat',async r=>{
  const body=r.request().postDataJSON(),replies=next
  calls.push(body)
  if(hold)await hold
  if(!replies)return r.fulfill({status:502,json:{error:'Offline'}}).catch(()=>{})
  // An account sends no plan. Read its current one, as the server would.
  const plan=body.plan||(await (await context.request.get(url+'/api/me')).json()).plan
  if(!plan)return r.fulfill({status:409,json:{code:'SESSION_CHANGED',error:'The account changed. Reload Taskify.'}}).catch(()=>{})
  const result=await answer(plan,body,replies,now||new Date())
  inputs.push(...result.inputs)
  return r.fulfill({json:result.reply}).catch(()=>{})
 })
 await page.goto(url)
 const box=page.locator('form.ask textarea')
 await box.waitFor()
 const chat={page,context,box,calls,inputs,
  board:page.locator('.commandBoard'),preview:page.locator('.preview'),last:page.locator('.taskyMessage:not(.pending)').last(),
  read:()=>page.evaluate(()=>JSON.parse(localStorage.guest)),
  // Each argument is one provider answer. A second one serves the retry.
  async say(text,...replies){
   next=replies[0]===null?null:replies
   const before=calls.length
   const sent=page.waitForResponse(x=>x.url().endsWith('/api/chat'))
   await box.fill(text);await box.press('Enter');await sent
   await page.locator('.taskyMessage.pending').waitFor({state:'hidden'})
   assert.equal(calls.length,before+1,'Each message is sent once: '+text)
   assert.equal(calls.at(-1).prompt,text)
  },
  delay(){let release;hold=new Promise(done=>{release=()=>{hold=undefined;done()}});return release},
  script(...replies){next=replies},
  async save(){
   const count=await chat.preview.count()
   assert.equal(count,1,'Expected a draft')
   await chat.preview.locator('.line > button.white').last().click()
   await chat.preview.waitFor({state:'hidden'})
  }
 }
 return chat
}
