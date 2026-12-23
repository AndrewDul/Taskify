import assert from 'node:assert/strict'
import {empty,shift,dateKey} from '../shared/planner.ts'
import {decodeTurn} from '../server/brain.mjs'

// A deterministic transport double. The separate live runner uses actual Workers AI.
export async function checkCloudRouting(browser,url,errors,mobile=false){
 const ctx=await browser.newContext({locale:'pl-PL',serviceWorkers:'block',reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile,viewport:mobile?{width:390,height:844}:{width:1200,height:850}})
 const page=await ctx.newPage()
 page.setDefaultTimeout(7000)
 const p=empty(),requests=[]
 p.groups.push('Studio')
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(p=>{
  localStorage.ollama='local-test'
  localStorage.taskifyUI='pl'
  if(!localStorage.guest)localStorage.guest=JSON.stringify(p)
 },p)
 let next
 await page.route('**/api/me',r=>r.fulfill({json:{session:'guest',ai:true}}))
 await page.route('**/api/ask',r=>{errors.push('legacy fallback');return r.abort()})
 await page.route('**/api/local',r=>{errors.push('local fallback');return r.abort()})
 await page.route('**/api/chat',r=>{
  const body=r.request().postDataJSON()
  requests.push(body)
  if(!next)return r.fulfill({status:502,json:{error:'Offline'}})
  const reply=decodeTurn(['test',...next],body.plan,new Date(),body.selected)
  return r.fulfill({json:reply})
 })
 try{
  await page.goto(url)
  const box=page.locator('form.ask textarea')
  const board=page.locator('.commandBoard')
  const preview=page.locator('.preview')
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.guest))
  async function send(message,...commands){
   next=commands[0]===false?null:commands
   const n=requests.length
   const sent=page.waitForResponse(r=>r.url().endsWith('/api/chat'))
   await box.fill(message);await box.press('Enter')
   if(!n)await page.locator('dialog.question button.white').click()
   await sent
   await page.locator('.taskyMessage.pending').waitFor({state:'hidden'})
   assert.equal(requests.length,n+1,message)
   assert.equal(requests[n].prompt,message)
   assert.equal(requests[n].consent,true)
  }
  // Reversed intent deliberately proves that a familiar command was not run first.
  await send('otwórz kalendarz',['open','Shopping'])
  await board.locator('h1').first().filter({hasText:'Zakupy'}).waitFor()
  await send('przypomnij o tabletkach')
  assert.ok(requests[1].history.includes('User: otwórz kalendarz'))
  await send('hej')
  await send('z'.repeat(15000))
  await send('Ustaw budżet na 450 GBP',['budget',450])
  await preview.waitFor()
  await send('pokaż cele',['open','Goals'])
  assert.ok(requests.at(-1).draft.includes('45000'))
  await box.press('Escape')
  await preview.waitFor({state:'hidden'})
  assert.deepEqual(await read(),p)
  const tomorrow=shift(dateKey(),1)
  await send('plan na jutro',['open','Calendar',tomorrow,'Day'],['Task','Test walk',tomorrow,'11:00',25,'Health'],['Study','Design',tomorrow,'12:00',45,'University'])
  await board.locator('[data-calendar-draft]').waitFor()
  assert.deepEqual(await read(),p)
  await box.press('Enter')
  await preview.waitFor({state:'hidden'})
  assert.equal((await read()).items.length,2)
  await page.reload()
  for(const name of ['Today','Calendar','Tasks','Study','Shopping','Goals','Finance','Routines','Insights','Health','Work','Studio']){
   await send('pokaż '+name,['open',name])
   await board.locator('.title h1').waitFor()
  }
  assert.deepEqual(requests.find(r=>r.prompt==='pokaż Today').history,[])
  for(const name of ['Settings','Memory','Reminders','Search','Budget','Workspace','Privacy']){
   await send('otwórz '+name,['open',name])
   await board.locator('.popup').waitFor()
   await send('zamknij okno',['screen'])
   await board.locator('.popup').waitFor({state:'hidden'})
  }
  for(const kind of ['Task','Study','Goal','Shopping','Event','Alarm','Habit','Bill','Expense','Medication']){
   await send('dodaj '+kind,['form',kind])
   await board.locator('form.fields').waitFor()
   await send('anuluj',['screen'])
   await board.locator('form.fields').waitFor({state:'hidden'})
  }
  await send('dodaj zadanie',['form','Task'])
  await send('ustaw pole Tytuł: Wystawa',['screen'])
  await send('ustaw pole Grupa: Studio',['screen'])
  await send('zapisz formularz',['screen'])
  await page.waitForFunction(()=>JSON.parse(localStorage.guest).items.some(i=>i.title==='Wystawa'&&i.group==='Studio'))
  await send('dodaj zadanie Kopia jutro o 9',false)
  await page.locator('.taskyMessage').last().filter({hasText:'GPT-OSS'}).waitFor()
  assert.equal(await box.inputValue(),'dodaj zadanie Kopia jutro o 9')
  assert.equal(await preview.count(),0)
  assert.equal((await read()).items.length,3)
  console.log(mobile?'Phone':'Desktop','cloud transport checks passed:',requests.length)
 }finally{await ctx.close()}
}
