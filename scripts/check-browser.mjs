import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {chromium} from 'playwright-core'
import {checkCloudRouting} from './check-cloud-routing.mjs'
import {checkChatControls,checkAccountChat} from './check-chat-controls.mjs'
import {checkDayCommands} from './check-day-commands.mjs'
import {checkDayStory} from './check-day-story.mjs'
import {checkInterpretation} from './check-interpretation.mjs'
import {checkModules} from './check-modules.mjs'
import {checkMemory} from './check-memory-browser.mjs'
import {checkReminders} from './check-reminders.mjs'
import {checkConversation} from './check-conversation.mjs'
import {checkDialogue} from './check-dialogue.mjs'
import {mailbox} from './test-mailbox.mjs'
import {checkBundle} from './check-bundle.mjs'
import {checkCompanion} from './check-companion.mjs'
import {checkAgenda} from './check-agenda.mjs'
import {checkPlanningTurn} from './check-planning-turn.mjs'
import {checkEveryday} from './check-everyday.mjs'
import {checkContinuity} from './check-continuity.mjs'
import {checkInitiative} from './check-initiative.mjs'
import {checkPolish} from './check-polish.mjs'
import {checkIntelligence} from './check-intelligence.mjs'
import {checkCoach} from './check-coach.mjs'
import {checkTaskyPlay} from './check-tasky-play.mjs'
import {checkChatActions} from './check-chat-actions.mjs'
import {checkChatSafety} from './check-chat-safety.mjs'
import {checkChatOperations} from './check-chat-operations.mjs'
import {checkChatScenarios} from './check-chat-scenarios.mjs'
import {checkPersonal} from './check-personal.mjs'
import {checkConfirmations} from './check-confirmations.mjs'

const folder=mkdtempSync(join(tmpdir(),'taskify-browser-'))
Object.assign(process.env,{TASKIFY_TEST:'yes',TASKIFY_DATA:folder,CF_FREE_ONLY:'no'})
const smtp=await mailbox()
process.env.TASKIFY_TEST_SMTP_PORT=smtp.port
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
 await loser.keyboard.press('Escape')
 await button(loser,'Keep editing').waitFor({state:'hidden'})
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
 await chat.getByText(/^Plan zapisany w Taskify\./).waitFor()
 await chat.reload()
 await button(chat,'Study').click()
 await button(chat,'Complete Nauka ROS').waitFor()
 console.log('Study commands, duration corrections, approval and reload passed')
 const nav=chat.locator('#plannerMenu')
 assert.equal((await nav.boundingBox()).x,0)
 await button(chat,'Collapse sidebar').click()
 await chat.reload()
 await button(chat,'Expand sidebar').waitFor()
 await chat.waitForFunction(()=>document.querySelector('aside')?.getBoundingClientRect().width<100)
 await button(chat,'Expand sidebar').click()
 await chat.waitForFunction(()=>document.querySelector('aside')?.getBoundingClientRect().width>=205)
 await chat.setViewportSize({width:390,height:844})
 const menu=button(chat,'Menu')
 await chat.waitForFunction(()=>document.querySelector('main')?.getBoundingClientRect().left===0)
 assert.ok((await menu.boundingBox()).x<60)
 await menu.click()
 async function pinned(){
  await chat.waitForFunction(()=>document.querySelector('aside.visible')?.getBoundingClientRect().left===0)
  assert.equal(await chat.locator('.scrim,main[inert]').count(),0)
  assert.equal(await chat.locator('main').evaluate(el=>getComputedStyle(el).filter),'none')
  assert.equal(await nav.evaluate(el=>getComputedStyle(el).backdropFilter),'none')
  assert.equal(await nav.evaluate(el=>el.contains(document.elementFromPoint(30,120))),true)
 }
 await pinned()
 await button(chat,'Finance').click()
 await pinned()
 await nav.evaluate(el=>{el.scrollTop=el.scrollHeight})
 assert.ok((await button(chat,'Close menu').boundingBox()).y>=0)
 await button(chat,'Close menu').click({trial:true})
 assert.ok(await nav.evaluate(el=>el.scrollTop>0))
 await chat.reload()
 await pinned()
 await chat.setViewportSize({width:820,height:800})
 await chat.waitForFunction(()=>document.querySelector('main')?.getBoundingClientRect().left>=205)
 await button(chat,'Settings').click()
 assert.match(await chat.locator('.shade').evaluate(el=>getComputedStyle(el).backdropFilter),/blur/)
 await chat.keyboard.press('Escape')
 await pinned()
 await button(chat,'Close menu').click()
 await chat.reload()
 assert.equal(await menu.getAttribute('aria-expanded'),'false')
 await nav.waitFor({state:'hidden'})
 console.log('Pinned and collapsed left sidebar, reload and modal blur passed')
 await chat.emulateMedia({reducedMotion:'reduce'})
 await chat.setViewportSize({width:320,height:568})
 await chat.reload()
 await button(chat,'Settings').click()
 await chat.locator('.shade .popup').waitFor()
 assert.deepEqual(await chat.evaluate(()=>document.getAnimations().map(a=>a.animationName||a.transitionProperty)),[])
 await chat.keyboard.press('Escape')
 await menu.click()
 await pinned()
 await button(chat,'Close menu').click()
 assert.equal(await chat.evaluate(()=>document.documentElement.scrollWidth),320)
 console.log('Reduced motion, settings and narrow navigation passed')
 await checkChatControls(browser,url,errors)
 await checkChatControls(browser,url,errors,true)
 await checkDayCommands(browser,url,errors)
 await checkDayStory(browser,url,errors)
 await checkInterpretation(browser,url,errors)
 await checkModules(browser,url,errors)
 await checkMemory(browser,url,errors)
 await checkPersonal(browser,url,errors)
 await checkDialogue(browser,url,errors)
 await checkConversation(browser,url,errors)
 await checkCoach(browser,url,errors,smtp)
 await checkIntelligence(browser,url,errors)
 await checkPlanningTurn(browser,url,errors)
 await checkAgenda(browser,url,errors)
 await checkCompanion(browser,url,errors)
 await checkEveryday(browser,url,errors)
 await checkContinuity(browser,url,errors)
 await checkInitiative(browser,url,errors)
 await checkPolish(browser,url,errors)
 await checkBundle(browser,url,errors)
 await checkReminders(browser,url,errors)
 await checkAccountChat(browser,url,errors)
 await checkCloudRouting(browser,url,errors)
 await checkCloudRouting(browser,url,errors,true)
 await checkChatActions(browser,url,errors)
 await checkConfirmations(browser,url,errors)
 await checkChatActions(browser,url,errors,true)
 await checkChatSafety(browser,url,errors)
 await checkChatOperations(browser,url,errors)
 await checkChatScenarios(browser,url,errors)
 await checkTaskyPlay(browser,url,errors)
 assert.deepEqual(errors,[])
}finally{
 smtp.close()
 await browser?.close()
 await new Promise(resolve=>server.close(resolve))
 rmSync(folder,{recursive:true})
}
