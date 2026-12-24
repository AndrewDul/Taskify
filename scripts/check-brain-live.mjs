import {chromium} from 'playwright-core'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {empty,dateKey,shift} from '../shared/planner.ts'
import {getCloudConfig,model} from '../server/cloud.mjs'
import {guardCloud} from './request-budget.mjs'

const cfg=getCloudConfig(process.env.TASKIFY_DATA||'.taskify')
if(!cfg)throw Error('Configure Taskify cloud AI first')
const guard=guardCloud('check-brain-live',{model})
const folder=mkdtempSync(join(tmpdir(),'taskify-cloud-browser-'))
Object.assign(process.env,{TASKIFY_DATA:folder,TASKIFY_TEST:'yes',CF_ACCOUNT:cfg.account,CF_TOKEN:cfg.token,CF_FREE_ONLY:'yes'})
const {server}=await import('../server/main.mjs')
const request=globalThis.fetch
let input=0,output=0,calls=0
globalThis.fetch=async(url,options)=>{
 if(!String(url).startsWith('https://api.cloudflare.com/'))throw Error('Unexpected external request')
 assert.equal(JSON.parse(options.body).model,model)
 calls++
 const response=await request(url,options)
 if(response.ok){
  const data=await response.clone().json()
  const usage=(data.result||data).usage
  if(process.env.TASKIFY_TRACE_FIXTURES==='yes')console.log('Synthetic model output',JSON.stringify((data.result||data).output?.filter(p=>p.type==='message').map(p=>p.content?.map(c=>c.text))).slice(0,510))
  input+=usage.input_tokens
  output+=usage.total_tokens-usage.input_tokens
 }
 return response
}
server.listen(0,'127.0.0.1');await once(server,'listening')
let browser
try{
 browser=await chromium.launch()
 const ctx=await browser.newContext({locale:'pl-PL',serviceWorkers:'block',reducedMotion:'reduce'})
 const page=await ctx.newPage()
 page.setDefaultTimeout(55000)
 await page.addInitScript(p=>{if(!localStorage.guest){localStorage.guest=JSON.stringify(p);localStorage.taskifyUI='pl'}},empty())
 await page.goto('http://127.0.0.1:'+server.address().port)
 const box=page.locator('form.ask textarea')
 const tomorrow=shift(dateKey(),1)
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.guest))
 const examples=[
  ['Cześć, pracuję nad projektem Rubin. Niczego nie zapisuj.',r=>!r.change&&!!r.text],
  ['Jak nazywa się mój projekt?',r=>/Rubin/i.test(r.text)&&!r.change],
  ['Pokaż w kalendarzu jutro',r=>r.view?.target===tomorrow],
  ['Wróć do czatu',r=>r.view?.target==='Tasky'],
  ['Pokaż shopping',r=>r.view?.target==='Shopping'],
  ['Ustaw budzet na 765 funtoew',r=>r.change?.budget?.income===76500],
  ['Otwórz cele',r=>r.view?.target==='Goals'],
  ['Ustaw cel żebym zaoszczędził 480 funtów na rower',r=>r.change?.items?.[0]?.kind==='Goal'&&r.change.items[0].value===48000],
  ['Dodaj do Health zadanie Spacer jutro o 10:30',r=>r.change?.items?.[0]?.group==='Health'&&r.change.items[0].time==='10:30'],
  ['Schedule a study session on geometry tomorrow at 15:00 for 75 minutes',r=>r.change?.items?.[0]?.kind==='Study'&&r.change.items[0].duration===75],
  ['Pokaż Study',r=>r.view?.target==='Study'],
  ['Zapamiętaj, że lubię akwarele',r=>/akwarel/i.test(r.change?.memory||'')],
  ['Otwórz ustawienia',r=>r.view?.target==='Settings'],
  ['Wróć do rozmowy',r=>r.view?.target==='Tasky'],
  ['Jutro zaplanuj wyjazd na warsztaty 25 minut przed ich początkiem o 9, warsztaty do 12, potem 45 minut na obiad i pracę nad Rubinem od 14 do 16.',r=>['08:35','09:00','12:00','14:00'].every(t=>r.change?.items?.some(i=>i.time===t&&i.date===tomorrow))]
 ]
 const selected=process.argv.includes('--timing')?examples.slice(-1):process.argv.includes('--focus')?examples.filter((_,i)=>[0,1,5,9,10,14].includes(i)):examples
 let passed=0
 const accepted=[]
 for(const [i,[message,check]] of selected.entries()){
  const before=await read()
  const response=page.waitForResponse(r=>r.url().endsWith('/api/chat'))
  await box.fill(message);await box.press('Enter')
  if(!i)await page.locator('dialog.question button.white').click()
  const res=await response
  if(!res.ok())throw Error('Chat HTTP '+res.status())
  const r=await res.json()
  await page.locator('.taskyMessage.pending').waitFor({state:'hidden'})
  assert.deepEqual(await read(),before)
  const ok=!!check(r)
  if(ok)passed++
  console.log(i,ok?'PASS':'REVIEW',JSON.stringify(r).slice(0,ok?70:470))
  if(r.change){
   await page.locator('.preview').waitFor()
   await box.press(ok?'Enter':'Escape')
   await page.locator('.preview').waitFor({state:'hidden'})
   if(ok){
    assert.notDeepEqual(await read(),before)
    accepted.push(...r.change.items||[])
   }
  }
 }
 await page.reload()
 await box.waitFor()
 const after=await read()
 assert.ok(accepted.every(item=>after.items.some(i=>i.id===item.id)))
 assert.ok(calls>=selected.length&&calls<=selected.length*2)
 console.log({passed,calls,input,output,estimatedNeurons:Math.ceil(input*.031818+output*.068182)})
 if(passed!==selected.length)process.exitCode=1
}finally{
 globalThis.fetch=request
 guard.close()
 await browser?.close()
 await new Promise(resolve=>server.close(resolve))
 rmSync(folder,{recursive:true,force:true})
}
