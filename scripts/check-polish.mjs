import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

export async function checkPolish(browser,url,errors){
 const ctx=await browser.newContext({serviceWorkers:'block',locale:'pl-PL',viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 await ctx.addInitScript(()=>{if(location.protocol==='http:')localStorage.taskifyUI='en'})
 const page=await ctx.newPage()
 page.setDefaultTimeout(9000)
 page.on('pageerror',e=>errors.push(e.message))
 const calls=[]
 page.on('request',r=>{if(/\/api\/(ask|local)$/.test(r.url()))calls.push(r.url())})
 const field=name=>page.getByLabel(name,{exact:true})
 const button=name=>page.getByRole('button',{name,exact:true})
 const click=name=>button(name).click()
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
 await field('Email').fill('polish@example.invalid')
 await field('Password').fill(randomUUID())
 await click('Create account')
 await page.getByText('Local account',{exact:true}).waitFor({state:'attached'})
 const second=await ctx.newPage()
 await second.goto(url)
 await second.getByLabel('Ask Tasky',{exact:true}).waitFor()
 const sync=second.waitForResponse(async res=>res.url().endsWith('/api/snapshot')&&res.ok()&&!!(await res.json()).plan)
 await ask('Ola to moja siostra')
 await save('Zapamiętaj')
 await second.bringToFront()
 await second.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
 await sync
 await second.getByLabel('Ask Tasky',{exact:true}).fill('Kim jest dla mnie Ola?')
 await second.getByRole('button',{name:'Send message'}).tap()
 await second.locator('.taskyMessage').last().filter({hasText:/siostra/}).waitFor()
 await second.close()
 await page.bringToFront()
 await ask('Wlacz historie pamieci')
 await save()
 for(const line of ['Moje glowne zainteresowanie to fotografia','Teraz najbardziej interesuje mnie robotyka','Zapamietaj, ze wczoraj zdalem egzamin z programowania']){
  await ask(line)
  await save('Zapamiętaj')
 }
 await page.reload()
 await answer('Jak zmienialy sie moje zainteresowania?',/fotografia[\s\S]*robotyka/)
 await answer('Co sie wydarzylo wczoraj?',/zdalem egzamin.*zapisano/)
 await ask('Wyłącz historię pamięci')
 await save()
 await page.reload()
 await answer('Jak zmieniały się moje zainteresowania?',/robotyka/)
 assert.doesNotMatch(await page.locator('.taskyMessage').last().innerText(),/fotografia/)
 const subject='Projekt Atlas dotyczy robotyki'
 for(const note of ['Ola pracuje przy projekcie Atlas',subject,'Marek interesuje się robotyką']){
  await ask(note)
  await save('Zapamiętaj')
 }
 await page.reload()
 await answer('sluchaj, co laczy Ole z Markiem?',/Marek interesuje się robotyką/)
 await answer('skad to wiesz?',/Opieram się na tych notatkach/)
 await answer('Kogo moze zainteresowac projekt Atlas?',/Marek/)
 await ask('Zapomnij, ze '+subject)
 await save()
 await page.reload()
 await answer('Co łączy Olę z Markiem?',/Nie widzę takiego związku/)
 await answer('chcialbym sie wygadac',/Słucham/)
 await ask('Chcialbym jutro pouczyc sie ROS od czternastej do osiemnastej')
 await preview.waitFor()
 assert.match(await preview.innerText(),/14:00–18:00/)
 await save()
 await ask('hej, moglbys mi prosze zaplanowac nauke Łódź jutro o dziewiatej na poltorej godziny?')
 await preview.waitFor()
 assert.match(await preview.innerText(),/Łódź/)
 assert.match(await preview.innerText(),/09:00–10:30/)
 await save()
 for(const action of ['Anuluj','Zapisz']){
  await ask('Nie mam czasu jutro, rozloz zadania na kolejne trzy dni')
  await preview.waitFor()
  assert.equal(await preview.locator('.draftCard').count(),2)
  await save(action)
  await page.reload()
  await answer('co mnie czeka jutro?',action==='Anuluj'?/ROS/:/Brak otwartych zadań/)
 }
 await answer('A pojutrze?',/ROS/)
 assert.equal(calls.length,0)
 console.log('Mobile Polish spelling, indirect links and multi-day review passed')
 if(process.env.TASKIFY_TEST_OLLAMA==='yes'){
  await click('Settings')
  await click('Connect local AI · Ollama')
  await page.getByRole('button',{name:/^Disconnect qwen3:4b-instruct(?: \+ taskify-bielik:4\.5b)?$/}).waitFor()
  await page.keyboard.press('Escape')
  const pending=page.waitForResponse(r=>r.url().endsWith('/api/local'),{timeout:165000})
  await ask('Potrzebuje pomyslu na tytul prezentacji o tym, jak roboty badaja Ksiezyc. Podaj jeden krotki tytul po polsku.')
  const result=await pending
  assert.equal(result.status(),200)
  const body=await result.json()
  assert.equal(body.change,undefined)
  assert.match(body.text,/księży|srebrn.*glob/i)
  assert.match(body.text,/robot|maszyn|łazik/i)
  for(const [question,expected] of [['Give me a two word name for a club about Saturn. Include Saturn.',/saturn/i],['Why does that name suit the club? Mention the planet by name.',/saturn/i]]){
   const response=page.waitForResponse(r=>r.url().endsWith('/api/local'),{timeout:165000})
   await ask(question)
   const res=await response
   assert.equal(res.status(),200)
   const answer=await res.json()
   assert.match(answer.text,expected)
   assert.equal(answer.change,undefined)
   assert.equal(await preview.count(),0)
  }
  assert.equal(calls.length,3)
  console.log('Local Polish answer to an unaccented creative request passed')
 }
 await ctx.close()
}
