import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {dateKey,shift} from '../shared/planner.ts'

export async function checkIntelligence(browser,url,errors){
 const ctx=await browser.newContext({serviceWorkers:'block',locale:'en-GB'})
 const page=await ctx.newPage()
 page.setDefaultTimeout(9000)
 page.on('pageerror',e=>errors.push(e.message))
 const requests=[]
 page.on('request',r=>{if(/\/api\/(ask|local)$/.test(r.url()))requests.push(r.url())})
 const button=name=>page.getByRole('button',{name,exact:true})
 const click=name=>button(name).click()
 const field=name=>page.getByLabel(name,{exact:true})
 const ask=async text=>{await field('Ask Tasky').fill(text);await click('Send message')}
 const preview=page.locator('.preview')
 const save=async(name='Zapisz')=>{await click(name);await preview.waitFor({state:'hidden'})}
 const answer=async(text,pattern)=>{
  await ask(text)
  await page.locator('.taskyMessage').last().filter({hasText:pattern}).waitFor()
 }
 await page.goto(url)
 await click('Settings')
 await click('Sign in')
 await click('Create account')
 await field('Email').fill('connections@example.invalid')
 await field('Password').fill(randomUUID())
 await click('Create account')
 await page.getByText('Local account',{exact:true}).waitFor()
 const link='Ola pracuje nad projektem Atlas'
 for(const note of [link,'Ola lubi astronomię','Projekt Atlas dotyczy robotyki']){
  await ask(note)
  await save('Zapamiętaj')
 }
 await page.reload()
 await answer('Co wiesz o Oli?',/robotyki/)
 await answer('A co lubi?',/astronomię/)
 assert.equal(requests.length,0)
 await ask('Włącz analizę zadań')
 await save()
 for(const [when,name] of [['09:00','Zapisz'],['10:30','Zapisz'],['18:00','Anuluj']]){
  await ask('Dodaj naukę optyki jutro o '+when+' na 30 minut')
  await save(name)
 }
 await page.reload()
 await answer('Czego się nauczyłeś?',/Przyjęte propozycje — 2, odrzucone — 1/)
 assert.match(await preview.innerText(),/rano/)
 await save('Zapamiętaj')
 await ask('Wyłącz analizę zadań')
 await save()
 await page.reload()
 await answer('Czego się nauczyłeś?',/Włącz analizę zadań/)
 console.log('Draft decisions, confirmation and opt-out passed')
 if(process.env.TASKIFY_TEST_OLLAMA==='yes'){
  await click('Settings')
  await click('Connect local AI · Ollama')
  await page.getByRole('button',{name:/^Disconnect qwen3:4b-instruct(?: \+ taskify-bielik:4\.5b)?$/}).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.modelStatus').filter({hasText:'qwen3:4b-instruct'}).waitFor()
  const model=async text=>{
   const start=Date.now()
   const response=page.waitForResponse(r=>r.url().endsWith('/api/local'),{timeout:165000})
   await ask(text)
   const result=await response
   assert.equal(result.status(),200)
   const body=await result.json()
   console.log('Local Ollama response in',Date.now()-start,'ms')
   return body
  }
  const idea=await model('Ola potrzebuje pomysłu na prezentację. Połącz jej hobby z tematyką projektu i zaproponuj jeden konkretny tytuł. Bez zmian w planie.')
  assert.match(idea.text,/astronom|kosmo|gwiazd|planet|teleskop/i)
  assert.match(idea.text,/robot/i)
  assert.equal(idea.change,undefined)
  assert.equal(await preview.count(),0)
  const draft=await model('Wpisz mi proszę na jutro o 15:30 pół godziny na szkic plakatu.')
  const [item]=draft.change.items
  assert.deepEqual([item.date,item.time,item.duration],[shift(dateKey(),1),'15:30',30])
  await save('Anuluj')
  assert.equal(requests.filter(r=>r.endsWith('/api/local')).length,2)
 }
 const interrupt='Wypadło mi spotkanie jutro od 14:00 do 15:00'
 const before=requests.length
 await ask('Dodaj naukę ROS jutro od 14:00 do 15:00')
 await save()
 for(const action of ['Anuluj','Zapisz']){
  await ask(interrupt)
  await preview.waitFor()
  assert.equal(await preview.locator('.draftCard').count(),2)
  assert.match(await preview.innerText(),/15:05/)
  await save(action)
  await page.reload()
 }
 await answer('Co mam jutro?',/15:05/)
 await answer(interrupt,/koliduje/)
 assert.equal(requests.length,before)
 console.log('Interruption preview, cancellation, save and conflict passed')
 await ask('Zapomnij, że '+link)
 await save()
 await page.reload()
 await answer('Kto pracuje nad projektem Atlas?',/Brak potwierdzonych powiązań/i)
 assert.equal(requests.filter(r=>r.endsWith('/api/ask')).length,0)
 if(process.env.TASKIFY_TEST_OLLAMA==='yes'){
  const guest=await browser.newContext({serviceWorkers:'block',locale:'pl-PL'})
  await guest.addInitScript(()=>{if(location.protocol==='http:')localStorage.taskifyUI='en'})
  const tab=await guest.newPage()
  tab.on('pageerror',e=>errors.push(e.message))
  tab.on('request',r=>{if(r.url().endsWith('/api/ask'))errors.push('Guest cloud request')})
  await tab.goto(url)
  const press=name=>tab.getByRole('button',{name,exact:true}).click()
  await press('Settings')
  await press('Connect local AI · Ollama')
  await tab.getByRole('button',{name:/^Disconnect qwen3:4b-instruct(?: \+ taskify-bielik:4\.5b)?$/}).waitFor()
  await tab.keyboard.press('Escape')
  const lines=[]
  for(const prompt of ['Wymyśl krótką nazwę klubu astronomii, inspiracją jest Saturn.','Uzasadnij swój wybór w jednym zdaniu.']){
   const pending=tab.waitForResponse(r=>r.url().endsWith('/api/local'),{timeout:165000})
   await tab.getByLabel('Ask Tasky',{exact:true}).fill(prompt)
   await press('Send message')
   const response=await pending
   assert.equal(response.status(),200)
   const request=response.request().postDataJSON()
   assert.deepEqual(request.history,lines)
   assert.equal(request.plan.income,0)
   const body=await response.json()
   assert.equal(body.change,undefined)
   assert.ok(!body.text.includes(prompt))
   assert.match(body.text,/saturn|pierścieni|planet|kosm|orbit|astronom|gwiazd/i)
   await tab.locator('.taskyMessage').last().filter({hasText:body.text.slice(0,12)}).waitFor()
   lines.push('User: '+prompt,'Tasky: '+body.text)
  }
  const fresh=tab.waitForResponse(r=>r.url().endsWith('/api/local'),{timeout:165000})
  await tab.getByLabel('Ask Tasky',{exact:true}).fill('Bez pamieci wymysl nazwe dla klubu graczy.')
  await press('Send message')
  const response=await fresh
  assert.equal(response.status(),200)
  const request=response.request().postDataJSON()
  assert.deepEqual(request.history,[])
  assert.deepEqual(request.plan.memory,[])
  assert.deepEqual(request.plan.items,[])
  await guest.close()
  console.log('Guest conversation and follow-up with Ollama passed')
 }
 await ctx.close()
 console.log('Account relationships, follow-ups and forgetting passed')
}
