import assert from 'node:assert/strict'
import {blank,dateKey,empty,shift} from '../shared/planner.ts'
export async function checkDialogue(browser,url,errors){
 const ctx=await browser.newContext({serviceWorkers:'block',locale:'pl-PL'})
 const page=await ctx.newPage()
 page.setDefaultTimeout(6500)
 const requests=[]
 page.on('request',r=>{if(/\/api\/(ask|local)$/.test(r.url()))requests.push(r.url())})
 page.on('pageerror',e=>errors.push(e.message))
 const click=name=>page.getByRole('button',{name,exact:true}).click()
 const ask=async text=>{await page.getByLabel('Ask Tasky',{exact:true}).fill(text);await click('Send message')}
 const plan=()=>page.evaluate(()=>JSON.parse(localStorage.guest))
 const last=page.locator('.taskyMessage').last()
 const draft=page.locator('.preview')
 const save=async()=>{await click('Zapisz');await draft.waitFor({state:'hidden'})}
 const task={...blank('Task',shift(dateKey(),-2)),title:'Projekt'}
 await page.goto(url)
 await page.evaluate(p=>{localStorage.started='yes';localStorage.guest=JSON.stringify(p)},{...empty(),items:[task]})
 await page.reload()
 await page.getByText(/Zaległe zadania/).first().click()
 await draft.waitFor()
 assert.equal((await plan()).items[0].date,task.date)
 await click('Anuluj')
 await ask('Słuchaj, wszystko mnie przerasta')
 await click('Pogadajmy')
 await ask('Boję się, że nie zdążę na termin')
 await last.filter({hasText:'Presja czasu'}).waitFor()
 await click('Nie teraz')
 await ask('Wycisz sugestie na tydzień')
 await save()
 assert.equal((await plan()).snoozeUntil,shift(dateKey(),7))
 await page.reload()
 await page.getByLabel('Ask Tasky',{exact:true}).waitFor()
 assert.equal(await page.getByText(/Zaległe zadania/).count(),0)
 await ask('Sprawdź mój plan')
 await save()
 assert.ok((await plan()).items[0].date>=dateKey())
 assert.deepEqual(requests,[])
 console.log('Proactive planning, emotional support, snoozing and approval passed')
 await ctx.close()
}
