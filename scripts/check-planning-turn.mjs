import assert from 'node:assert/strict'
import {blank,empty} from '../shared/planner.ts'
import {conflictCount} from '../shared/schedule.ts'

export async function checkPlanningTurn(browser,url,errors){
 const ctx=await browser.newContext({locale:'pl-PL',viewport:{width:360,height:740},isMobile:true,hasTouch:true,serviceWorkers:'block'})
 const page=await ctx.newPage()
 page.setDefaultTimeout(7000)
 const remote=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('request',r=>{if(/\/api\/(ask|local|semantic)$/.test(r.url()))remote.push(r.url())})
 const button=name=>page.getByRole('button',{name,exact:true})
 const click=name=>button(name).first().click()
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.guest))
 const draft=page.locator('.preview')
 const say=async line=>{
  const box=page.getByLabel('Zapytaj Tasky’ego',{exact:true})
  await box.fill(line)
  assert.equal(await box.inputValue(),line)
  await click('Wyślij wiadomość')
 }
 const answer=async(line,expected)=>{
  await say(line)
  await page.locator('.taskyMessage').last().filter({hasText:expected}).waitFor()
 }
 const checkSize=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
 const initial={...empty(),items:[{...blank('Event','2026-12-23'),title:'Study',time:'09:00',duration:45,repeat:'Daily'}]}
 await page.clock.setFixedTime(new Date('2026-12-22T12:00'))
 await page.addInitScript(p=>{
  if(location.protocol==='http:'&&!localStorage.started){
   localStorage.started='yes'
   localStorage.guest=JSON.stringify(p)
   localStorage.ollama='test'
  }
 },initial)
 await page.goto(url)
 await say('uwielbiam kompot')
 await click('Zapamiętaj')
 await draft.waitFor({state:'hidden'})
 await answer('jak mozesz mi pomuc ?',/budżet/)
 const specs=Array.from({length:10},(_,n)=>'szkic '+n+' wraz z opisem materiału i planem kolejnych zmian po przeglądzie').join(', ')
 const line='pomoz mi zapalnowac projekt Orion. jutor sceny, drzewa, mosty, chmury. pojutzre postacie, wyspy, latarnie kolejnego dnia nagrania, teksty za 4 dni '+specs+'. do konca tygodnia musze uczyc sie geometrii bo mam egzamin 12 stycznia a nie 15 stycznia kazdego dnia od 9 do 23 przerwy co godzine na 10 minut'
 assert.ok(line.length>900)
 await answer(line,/Który termin/)
 assert.equal((await read()).items.length,1)
 assert.equal(await draft.count(),0)
 await say('12 stycznia')
 await draft.waitFor()
 assert.ok((await draft.innerText()).includes('szkic 9'))
 assert.doesNotMatch(await draft.innerText(),/Medium|University|£/)
 assert.equal((await read()).items.length,1)
 await checkSize()
 await click('Anuluj')
 await draft.waitFor({state:'hidden'})
 assert.equal((await read()).items.length,1)
 await say(line.replace('a nie','jednak'))
 await draft.waitFor()
 await click('Zapisz')
 await draft.waitFor({state:'hidden'})
 const saved=await read()
 assert.equal(saved.items.at(-1).date,'2027-01-15')
 assert.equal(saved.items[1].time,'09:55')
 assert.equal(conflictCount(initial,saved.items.slice(1),'2026-12-22'),0)
 assert.equal(saved.items.filter(i=>i.kind==='Study').length,5)
 await page.reload()
 await answer('co uwielbiam?',/kompot/)
 await answer('kiedy mam zaliczenie?',/2027-01-15/)
 assert.deepEqual(remote,[])
 await page.setViewportSize({width:1360,height:890})
 await click('Ustawienia')
 await page.getByLabel('Język interfejsu',{exact:true}).selectOption('en')
 await click('Close')
 await click('Tasks')
 await page.reload()
 await click('Settings')
 await page.getByLabel('Language',{exact:true}).selectOption('pl')
 await click('Zamknij')
 await click('Dodaj · Zadanie')
 await page.getByLabel('Tytuł',{exact:true}).fill('Calendar')
 await page.getByRole('combobox',{name:'Priorytet'}).selectOption({label:'Wysoki'})
 await click('Zapisz')
 await page.locator('.popup').waitFor({state:'hidden'})
 const entry=(await read()).items.find(i=>i.title==='Calendar')
 assert.equal(entry.priority,'High')
 assert.equal(entry.kind,'Task')
 for(const section of ['Dziś','Kalendarz','Zadania','Nauka','Finanse','Zakupy','Cele','Rutyny','Statystyki']){
  await click(section)
  await checkSize()
 }
 assert.deepEqual((await read()).items.filter(i=>i.title!=='Calendar'),saved.items)
 await ctx.close()
 console.log('Polish and English workspace, long mobile drafts, cancellation, conflicts, approval and recall passed')
}
