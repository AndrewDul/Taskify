import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {blank,dateKey,empty,shift} from '../shared/planner.ts'
import {openChat} from './chat-harness.mjs'

const now=new Date('2030-02-04T09:00:00'),day=dateKey(now),next=shift(day,1)
const button=(page,name)=>page.getByRole('button',{name,exact:true})
const walk=['Task','Spacer',next,'10:00',30]
async function consent(browser,url,errors){
 // Permission for the earlier data scope does not cover monthly totals.
 let chat=await openChat(browser,url,errors,{consent:'v1: on',now})
 await chat.box.fill('hej');await chat.box.press('Enter')
 const dialog=chat.page.locator('dialog.question')
 await dialog.filter({hasText:/sumy miesiąca.*Lista pojedynczych wydatków i rachunków zostaje w Taskify/}).waitFor()
 await dialog.locator('button.soft').click()
 await dialog.waitFor({state:'detached'})
 await chat.page.locator('.taskyMessage.pending').waitFor({state:'hidden'})
 assert.equal(chat.calls.length,0)
 assert.equal(await chat.box.inputValue(),'hej')
 await chat.box.press('Enter')
 chat.script(['Cześć!'])
 await dialog.locator('button.white').click()
 await chat.last.filter({hasText:'Cześć!'}).waitFor()
 assert.equal(chat.calls.length,1)
 await chat.context.close()
 // An earlier refusal is kept and never asked again.
 chat=await openChat(browser,url,errors,{consent:'v1: off',now})
 await chat.box.fill('pokaż kalendarz');await chat.box.press('Enter')
 await chat.board.waitFor()
 assert.equal(await chat.page.locator('dialog.question').count(),0)
 assert.equal(chat.calls.length,0)
 await chat.context.close()
}
async function confirmations(browser,url,errors){
 const p=empty()
 p.items.push({...blank('Task',day),title:'Podlewanie'},{...blank('Task',next),title:'Stare zadanie',time:'08:00'})
 const chat=await openChat(browser,url,errors,{plan:p,now}),{page,box,preview,board,say,read}=chat
 const titles=async()=>(await read()).items.map(i=>i.title)
 await say('spacer',['Szkic.',walk])
 await box.press('Escape')
 await preview.waitFor({state:'hidden'})
 assert.equal((await titles()).length,2)
 // A double click saves once.
 await say('spacer',['Szkic.',walk])
 await preview.locator('.line > button.white').last().dblclick()
 await preview.waitFor({state:'hidden'})
 assert.deepEqual((await titles()).filter(x=>x==='Spacer'),['Spacer'])
 // Enter never confirms a removal. The button does.
 await say('usuń stare zadanie',['Usunąć?',['remove','Stare zadanie']])
 await box.press('Enter')
 await chat.last.filter({hasText:'zatwierdź ją przyciskiem'}).waitFor()
 assert.equal((await titles()).length,3)
 await chat.save()
 assert.equal((await titles()).length,2)
 // One value can be edited in the card. An unrelated tick keeps the draft valid.
 await say('czytanie i zadania',['Szkic.',['Study','Czytanie',next,'18:00',45],['open','Tasks']])
 await preview.locator('.draftCard button').first().click()
 await preview.locator('.draftFields input[type=time]').first().fill('19:15')
 await preview.locator('.draftFields button.soft').last().click()
 await button(board,'Ukończ Podlewanie').click()
 await page.waitForFunction(()=>JSON.parse(localStorage.guest).items.some(i=>i.checks.length))
 await chat.save()
 const saved=(await read()).items
 assert.equal(saved.find(i=>i.title==='Czytanie').time,'19:15')
 assert.ok(saved.find(i=>i.title==='Podlewanie').checks.length)
 // Reloading drops an unsaved draft and keeps the saved plan.
 await say('kino',['Szkic.',['Event','Kino',next,'20:00',120]])
 await page.reload()
 await box.waitFor()
 assert.equal(await preview.count(),0)
 assert.ok(!(await titles()).includes('Kino'))
 // Another tab saved first. The draft stays for review and nothing is overwritten.
 await say('kino',['Szkic.',['Event','Kino',next,'20:00',120]])
 await page.evaluate(()=>{const p=JSON.parse(localStorage.guest);p.groups.push('Other tab');localStorage.guest=JSON.stringify(p)})
 await preview.locator('.line > button.white').last().click()
 await button(page,'Kontynuuj edycję').or(button(page,'Keep editing')).waitFor()
 const kept=await read()
 assert.ok(kept.groups.includes('Other tab')&&!kept.items.some(i=>i.title==='Kino'))
 await chat.context.close()
}
async function accounts(browser,url,errors){
 const chat=await openChat(browser,url,errors,{signed:true,ui:'en',locale:'en-GB',consent:'',now}),{page,box,context}=chat
 await button(page,'Settings').click()
 await button(page,'Sign in').click()
 await button(page,'Create account').click()
 await page.getByLabel('Email',{exact:true}).fill('safety@example.invalid')
 await page.getByLabel('Password',{exact:true}).fill(randomUUID())
 const loaded=page.waitForResponse(r=>r.url().endsWith('/api/me')&&r.status()===200)
 await button(page,'Create account').click()
 await loaded
 await page.locator('.shade').waitFor({state:'hidden'})
 await page.evaluate(async()=>{const {session}=await (await fetch('/api/me')).json();localStorage.setItem('taskify.chat.all.v2.'+session,'on')})
 await page.reload()
 await box.waitFor()
 const plan=async()=>(await (await context.request.get(url+'/api/me')).json()).plan
 // A failed save keeps the draft. The retry stores it once.
 await chat.say('walk',['Draft.',walk])
 await page.route('**/api/state',r=>r.abort())
 await chat.preview.locator('.line > button.white').last().click()
 await page.locator('.taskyMessage.pending').waitFor({state:'hidden'})
 await chat.preview.waitFor()
 assert.equal((await plan()).items.length,0)
 await page.unroute('**/api/state')
 await chat.save()
 assert.equal((await plan()).items.length,1)
 // The account signs out in another tab while a reply is on its way.
 const release=chat.delay()
 chat.script(['Draft.',['budget',777]])
 await box.fill('budget 777');await box.press('Enter')
 await page.locator('.taskyMessage.pending').waitFor()
 // The sign-out marker is a timestamp, so a frozen clock would repeat it.
 await page.clock.setFixedTime(new Date(now.getTime()+60000))
 const other=await context.newPage()
 await other.goto(url)
 await button(other,'Settings').click()
 await button(other,'Sign out').click()
 await button(page,'Reload Taskify').waitFor()
 release()
 await page.waitForTimeout(300)
 assert.equal(await page.locator('.preview').count(),0)
 await button(other,'New task').waitFor()
 assert.doesNotMatch(await other.evaluate(()=>localStorage.guest||''),/777|Spacer/)
 await context.close()
}
export async function checkChatSafety(browser,url,errors){
 await consent(browser,url,errors)
 await confirmations(browser,url,errors)
 await accounts(browser,url,errors)
 console.log('Renewed consent, double clicks, conflicts, failed saves and account changes passed')
}
