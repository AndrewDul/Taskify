import assert from 'node:assert/strict'
import {blank,empty} from '../shared/planner.ts'

export async function checkInitiative(browser,url,errors){
 const ctx=await browser.newContext({serviceWorkers:'block',locale:'pl-PL',viewport:{width:360,height:640},isMobile:true,hasTouch:true})
 await ctx.addInitScript(()=>{if(location.protocol==='http:')localStorage.taskifyUI='en'})
 const page=await ctx.newPage()
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(7500)
 const button=name=>page.getByRole('button',{name,exact:true})
 const ask=async s=>{
  await page.getByLabel('Ask Tasky',{exact:true}).fill(s)
  await button('Send message').tap()
 }
 const draft=page.locator('.preview')
 const save=async()=>{
  await draft.waitFor()
  assert.equal(await page.evaluate(()=>document.activeElement.tagName==='TEXTAREA'),false)
  await button('Zapisz').tap()
  await draft.waitFor({state:'hidden'})
 }
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.guest))
 await page.clock.setFixedTime(new Date('2026-03-19T10:30:00'))
 await page.goto(url)
 const task=title=>({...blank('Task','2026-03-18'),title,duration:30})
 const plan={...empty(),items:[task('Szkic'),task('Druk')],suggestions:'on'}
 await page.evaluate(p=>{
  localStorage.started='yes'
  localStorage.guest=JSON.stringify(p)
 },plan)
 await page.reload()
 await button('Nie teraz').tap()
 assert.deepEqual((await read()).items,plan.items)
 await page.reload()
 await page.waitForTimeout(2350)
 assert.equal(await button('Tak, pomóż').count(),0)
 for(const line of ['Najpierw Szkic, potem Druk','Zostaw 20 minut przerwy miedzy zadaniami','Dojazd na spotkania zajmuje mi 15 minut']){
  await ask(line)
  await save()
 }
 const saved=await read()
 assert.equal(saved.rest,20)
 assert.equal(saved.travel,15)
 assert.equal(saved.items[1].after,saved.items[0].id)
 await page.clock.setFixedTime(new Date('2026-03-20T10:30:00'))
 await page.reload()
 await button('Tak, pomóż').tap()
 await draft.waitFor()
 assert.deepEqual(await read(),saved)
 assert.equal(await draft.locator('.draftCard').count(),2)
 await save()
 const [a,b]=(await read()).items
 assert.equal(a.date,'2026-03-20')
 assert.equal(b.date,a.date)
 assert.ok(a.time<b.time)
 await ctx.close()
 console.log('Touch, proactive help, refusal, rest, travel and dependency approval passed')
}
