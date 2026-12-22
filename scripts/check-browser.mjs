import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {chromium} from 'playwright-core'

const folder=mkdtempSync(join(tmpdir(),'taskify-browser-'))
Object.assign(process.env,{TASKIFY_TEST:'yes',TASKIFY_DATA:folder,CF_FREE_ONLY:'no'})
const {server}=await import('../server/main.mjs')
server.listen(0,'127.0.0.1')
await once(server,'listening')
const url='http://127.0.0.1:'+server.address().port
const errors=[]
const button=(page,name)=>page.getByRole('button',{name,exact:true})
let browser
try{
 browser=await chromium.launch()
 const context=await browser.newContext({serviceWorkers:'block',locale:'en-GB'})
 context.setDefaultTimeout(5000)
 context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)))
 async function open(){
  const page=await context.newPage()
  await page.goto(url)
  await button(page,'New task').waitFor()
  return page
 }
 const a=await open(),b=await open()
 async function save(page,title){
  await button(page,'New task').click()
  await page.getByRole('textbox',{name:'Title',exact:true}).fill(title)
  await button(page,'Save').click()
 }
 await Promise.all([save(a,'First task'),save(b,'Second task')])
 await Promise.race([a,b].map(p=>button(p,'Keep editing').waitFor()))
 const loser=await button(a,'Keep editing').isVisible()?a:b
 const winner=loser===a?b:a
 await button(loser,'Keep editing').click()
 assert.equal(await loser.getByRole('textbox',{name:'Title',exact:true}).inputValue(),loser===a?'First task':'Second task')
 await winner.reload()
 await button(winner,'Tasks').click()
 await button(winner,'Complete '+(winner===a?'First task':'Second task')).waitFor()
 assert.equal(await button(winner,'Complete '+(winner===a?'Second task':'First task')).count(),0)
 console.log('Concurrent guest saves and draft retention passed')

 const original=await winner.evaluate(()=>localStorage.guest)
 await loser.evaluate(()=>localStorage.guest='bad data')
 await loser.reload()
 await button(loser,'Download original · unencrypted').waitFor()
 assert.equal(await loser.evaluate(()=>localStorage.guest),'bad data')
 await loser.locator('input[type=file]').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(original)})
 await button(loser,'Restore').click()
 await button(loser,'New task').waitFor()
 assert.equal(await loser.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('taskify-recovery-')&&localStorage[k]==='bad data')),true)
 await winner.route('**/api/me',r=>r.abort())
 await winner.reload()
 await button(winner,'Reload Taskify').waitFor()
 assert.equal(await button(winner,'New task').count(),0)
 await winner.unroute('**/api/me')
 await winner.reload()
 await button(winner,'New task').waitFor()
 console.log('Invalid guest data, recovery and server outage passed')

 await button(loser,'Settings').click()
 await button(loser,'Sign in').click()
 await button(loser,'Create account').click()
 await loser.getByLabel('Email',{exact:true}).fill('sample@example.invalid')
 await loser.getByLabel('Password',{exact:true}).fill(randomUUID())
 await button(loser,'Create account').click()
 await button(winner,'Reload Taskify').waitFor()
 await button(loser,'New task').waitFor()
 await save(loser,'Account task')
 await loser.getByText('Saved in Taskify',{exact:true}).waitFor()
 await winner.reload()
 await button(winner,'Tasks').click()
 await button(winner,'Complete Account task').waitFor()
 await button(loser,'Settings').click()
 await button(loser,'Sign out').click()
 await button(winner,'Reload Taskify').waitFor()
 assert.equal(await button(winner,'Complete Account task').count(),0)
 await button(loser,'New task').waitFor()
 console.log('Account isolation across sign-in, save and sign-out passed')
 const chat=await open()
 async function say(text){
  await chat.getByLabel('Ask Tasky',{exact:true}).fill(text)
  await button(chat,'Send message').click()
  await chat.locator('.draftCard').waitFor()
  return chat.locator('.draftCard').innerText()
 }
 for(const suffix of ['od 14:00 do 18:00','o 14:00 na 4 godziny']){
  const card=await say('Dodaj naukę ROS jutro '+suffix)
  assert.match(card,/Nauka ROS\s/)
  assert.match(card,/14:00–18:00/)
  await button(chat,'Anuluj').click()
 }
 const untimed=await say('Dodaj naukę ROS jutro na 4 godziny i 30 minut')
 assert.match(untimed,/4 godz\. 30 min/)
 assert.doesNotMatch(untimed,/\d\d:\d\d/)
 assert.match(await say('Zmień czas trwania na 90 minut'),/1 godz\. 30 min/)
 assert.match(await say('Jednak od 19:00 do 20:30'),/19:00–20:30/)
 await button(chat,'Zapisz').click()
 await chat.getByText('Plan zapisany w Taskify.',{exact:true}).waitFor()
 await chat.reload()
 await button(chat,'Study').click()
 await button(chat,'Complete Nauka ROS').waitFor()
 console.log('Study commands, duration corrections, approval and reload passed')
 assert.deepEqual(errors,[])
}finally{
 await browser?.close()
 await new Promise(resolve=>server.close(resolve))
 rmSync(folder,{recursive:true})
}
