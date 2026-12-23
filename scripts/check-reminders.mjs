import assert from 'node:assert/strict'
import {empty} from '../shared/planner.ts'

export async function checkReminders(browser,url,errors){
 for(const platform of ['browser','Android','iOS']){
  const ctx=await browser.newContext({serviceWorkers:'block',locale:'pl-PL',viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  const page=await ctx.newPage()
  page.setDefaultTimeout(6000)
  const requests=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/\/api\/(ask|local)$/.test(r.url()))requests.push(r.url())})
  await page.addInitScript(({platform,plan})=>{
   if(!localStorage.started){localStorage.started='yes';localStorage.guest=JSON.stringify(plan)}
   window.sent=[]
   function send(json){window.sent.push(JSON.parse(json))}
   if(platform==='Android')window.TaskifyBridge={send}
   if(platform==='iOS')window.webkit={messageHandlers:{taskify:{postMessage:send}}}
  },{platform,plan:empty()})
  const field=name=>page.getByLabel(name,{exact:true})
  const click=name=>page.getByRole('button',{name,exact:true}).click()
  const ask=async s=>{await field('Zapytaj Tasky’ego').fill(s);await click('Wyślij wiadomość')}
  const plan=()=>page.evaluate(()=>JSON.parse(localStorage.guest))
  await page.goto(url)
  const start='Słuchaj muszę brać tabletki rano i wieczorem pomożesz mi pamiętać'
  if(platform==='browser'){
   await ask('No dobra')
   await field('Energia').press('End')
   await click('Użyj w tej sesji')
   await ask(start)
   await ask('rano jakoś między 8 a 11 najpóźniej')
   await page.getByText(/najpóźniej.*wieczorem/).last().waitFor()
   await ask('wieczorem 19-22')
   await click('Pomiń')
   await click('Zapisz')
   await page.locator('dialog').getByRole('button',{name:'Anuluj',exact:true}).click()
   assert.equal((await plan()).health,false)
   assert.equal((await plan()).items.length,0)
  }
  await ask(start)
  await ask('rano 8-11 a wieczorem 19-22')
  await ask('Moja etykieta')
  await page.locator('.preview').waitFor()
  assert.equal(await page.locator('.draftCard').count(),2)
  assert.equal((await plan()).items.length,0)
  if(platform!=='browser')await page.locator('.preview input[type=checkbox]').check()
  await click('Zapisz')
  await click('Zgadzam się')
  await page.locator('.preview').waitFor({state:'hidden'})
  await page.getByText(/E-mail jest niedostępny/).waitFor()
  assert.deepEqual((await plan()).items.map(i=>i.time),['08:00','19:00'])
  if(platform!=='browser'){
   const sent=await page.evaluate(()=>window.sent)
   const alerts=sent.filter(x=>x.action==='sync').at(-1).value
   assert.equal(alerts.length,60)
   assert.ok(alerts.every(x=>x.title==='Private reminder'&&x.kind==='Alarm'))
   assert.doesNotMatch(JSON.stringify(sent),/etykieta/)
  }
  await page.reload()
  await click('Przypomnienia')
  await page.locator('.shade').getByText(/Moja etykieta/).first().waitFor()
  assert.deepEqual(requests,[])
  console.log('Private reminders, consent and masked delivery passed on '+platform+(platform==='browser'?'':' bridge mock'))
  await ctx.close()
 }
}
