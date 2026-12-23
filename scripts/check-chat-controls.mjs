import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {blank,empty,budgetAt} from '../shared/planner.ts'

export async function checkChatControls(browser,url,errors,mobile=false){
 const ctx=await browser.newContext({locale:'pl-PL',serviceWorkers:'block',reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile,viewport:mobile?{width:390,height:844}:{width:1280,height:860}})
 const page=await ctx.newPage()
 const date='2030-02-04'
 const p=empty()
 p.groups.push('Studio 7')
 p.reserve=5000
 p.health=true // Consent already set on this synthetic fixture.
 p.items=[{...blank('Alarm',date),title:'Wake up',time:'07:00',duration:1,remind:true},
  {...blank('Study',date),title:'Robotics',time:'08:00',duration:45},
  {...blank('Task','2030-02-07'),title:'Thursday visit',time:'12:00'}]
 await page.clock.setFixedTime(new Date(date+'T05:00:00'))
 await page.addInitScript(plan=>{
  if(location.protocol==='http:'&&!localStorage.started){
   localStorage.guest=JSON.stringify(plan);localStorage.started='yes';localStorage.taskifyUI='pl'
  }
 },p)
 page.setDefaultTimeout(6500)
 page.on('pageerror',e=>errors.push(e.message))
 const box=page.locator('form.ask textarea')
 const last=page.locator('.taskyMessage').last()
 const preview=page.locator('.preview')
 const board=page.locator('.commandBoard')
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.guest))
 let step=''
 const say=async(text,expected)=>{
  step=text
  await box.fill(text);await box.press('Enter')
  if(expected)await last.filter({hasText:expected}).waitFor()
 }
 const save=async(key='Enter')=>{
  await preview.waitFor()
  assert.equal(await box.inputValue(),'')
  await box.press(key)
  await preview.waitFor({state:'hidden'})
 }
 try{
  await page.goto(url)
  await say('Rozpisz dzisiaj o 7 rano pobudka o 8 mam zajęcia jadę na uczelnię 25 minut do godziny 12 mam wykłady potem biblioteka i nauka rysunku do 18 potem wrócić do domu zjeść kolację i spać o 10:15',/nakładają.*Robotics/s)
  await preview.waitFor()
  assert.equal((await read()).items.length,3)
  await say('pokaż mi w kalendarzu co mam zaplanowane',/Szkic/)
  await board.locator('[data-calendar-draft]').filter({hasText:/Dojazd.*Wykłady/s}).waitFor()
  await say('nie widzę w kalendarzu dojazdu',/nadal szkic/)
  await say('pokaz mi w kalendarzu czwartek',/2030-02-07/)
  await board.getByText('Thursday visit',{exact:true}).waitFor()
  await say('pokaż w kalendarzu dzisiaj',/2030-02-04/)
  await save()
  await board.getByText('Dojazd na uczelnię',{exact:true}).waitFor()
  assert.equal(await board.locator('[data-calendar-draft]').count(),0)
  await page.reload()
  await say('otwórz kalendarz na dziś',/2030-02-04/)
  await board.getByText('Wykłady',{exact:true}).waitFor()
  const saved=await read()
  assert.equal(saved.items.filter(i=>i.time==='07:00').length,1)
  assert.ok(saved.items.some(i=>i.title==='Dojazd na uczelnię'&&i.time==='07:35'))
  assert.ok(saved.items.some(i=>i.title==='Robotics'))
  assert.ok(saved.items.some(i=>i.title==='Koniec dnia'&&i.time==='22:15'))
  await say('pokaż shopping',/Otwieram zakupy/)
  await board.locator('h1').first().filter({hasText:/Zakupy/}).waitFor()
  await say('ustaw budzet na 850 funtoew',/850/)
  await save('Escape')
  assert.deepEqual(await read(),saved)
  await say('ustaw mój budżet na 850 funtów',/850/)
  await save()
  await say('pokaż finanse',/Otwieram finanse/)
  await board.locator('.numbers').filter({hasText:/850/}).waitFor()
  assert.equal((await read()).items.length,saved.items.length)
  assert.equal(budgetAt(await read(),date).reserve,5000)
  await say('otwoz cele',/Otwieram cele/)
  await say('ustaw cel zebym zaoszczedzil 690 funtow',/690/)
  await save()
  await board.locator('.price').filter({hasText:/690/}).waitFor()
  for(const [cmd,title] of [['dodaj zadanie Marsz do Health jutro o 9','Marsz'],['dodaj do Study Geometria jutro o 11 na 90 minut','Geometria'],['dodaj do grupy Studio 7 szkic jutro o 15','szkic']]){
   await say(cmd,new RegExp(title))
   await save()
  }
  await page.reload()
  await say('pokaż health',/Otwieram/)
  await board.getByText('Marsz',{exact:true}).waitFor()
  await say('pokaż study',/Otwieram/)
  await board.getByText('Geometria',{exact:true}).waitFor()
  await say('pokaż grupę Studio 7',/Otwieram/)
  await board.getByText('szkic',{exact:true}).waitFor()
  const changed=await read()
  assert.equal(budgetAt(changed,date).income,85000)
  assert.ok(changed.items.some(i=>i.kind==='Goal'&&i.value===69000&&!i.objective))
  assert.ok(changed.items.some(i=>i.kind==='Study'&&i.duration===90&&i.group==='University'))
  assert.ok(changed.items.some(i=>i.group==='Health'&&i.title==='Marsz'))
  assert.equal(changed.items.length,saved.items.length+4)
  await say('dodaj do grupy Studio 7',/Studio 7/)
  await board.locator('form.fields').waitFor()
  assert.equal(await board.locator('form.fields select').nth(1).inputValue(),'Studio 7')
  await say('anuluj')
  await board.locator('form.fields').waitFor({state:'hidden'})
  await say('pokaż zadania')
  await say('dodaj zadanie')
  await board.locator('form.fields').waitFor()
  await say('ustaw pole Tytuł: Wycieczka',/Sprawdź pole/)
  await say('ustaw pole Grupa: Studio 7',/Sprawdź pole/)
  await say('zapisz formularz')
  await board.locator('form.fields').waitFor({state:'hidden'})
  await page.waitForFunction(()=>JSON.parse(localStorage.guest).items.some(i=>i.title==='Wycieczka'&&i.group==='Studio 7'))
  await say('pokaż grupę Studio 7')
  await board.getByText('Wycieczka',{exact:true}).waitFor()
  await say('ukończ zadanie Wycieczka',/Wybrano wpis/)
  await page.waitForFunction(()=>JSON.parse(localStorage.guest).items.find(i=>i.title==='Wycieczka').checks.length===1)
  await say('pokaz kalendarz')
  await say('kliknij Miesiąc',/Wybrano/)
  await board.locator('.gridDates.Month').waitFor()
  await say('pokaż przyciski',/Tydzień/)
  const number=(await last.innerText()).match(/(\d+)\. Tydzień(?:\s|$)/)?.[1]
  assert.ok(number)
  await say('kliknij '+number,/Wybrano/)
  await board.locator('.gridDates.Week').waitFor()
  await say('następny dzień',/2030-02-05/)
  await say('filtruj kalendarz Health',/Health/)
  await board.getByText('Marsz',{exact:true}).waitFor()
  assert.equal(await board.getByText('Geometria',{exact:true}).count(),0)
  const checkLabels=async()=>{
   const missing=await board.locator('button:visible:not(:disabled),summary:visible,input:visible:not(:disabled),select:visible:not(:disabled),textarea:visible:not(:disabled)').evaluateAll(nodes=>nodes.filter(el=>!(el.getAttribute('aria-label')||el.title||el.innerText||el.labels?.[0]?.innerText||el.placeholder)).map(el=>el.tagName))
   assert.deepEqual(missing,[],step)
   await say('pokaż przyciski',/1\. /)
  }
  for(const name of ['dzis','zadania','study','finanse','zakupy','cele','rutyny','statystyki','health','work']){
   await say('pokaz '+name,/Otwieram/)
   await board.locator('.title h1').waitFor()
   await checkLabels()
  }
  for(const name of ['ustawienia','przypomnienia','pamięć','wyszukiwarka','budżet','prywatność','obszary']){
   await say('otwórz '+name)
   await board.locator('.popup').waitFor()
   await checkLabels()
   await say('zamknij okno')
   await board.locator('.popup').waitFor({state:'hidden'})
  }
  for(const kind of ['zadanie','wydarzenie','naukę','cel','zakup','wydatek','rachunek','nawyk','budzik','lek']){
   await say('dodaj '+kind)
   await board.locator('form.fields').waitFor()
   await checkLabels()
   if(mobile)await say('anuluj')
   else{
    await say('ustaw pole Tytuł: Test '+kind,/Sprawdź pole/)
    if(['zakup','wydatek','rachunek','cel'].includes(kind))await say('ustaw pole '+(kind==='cel'?'Kwota docelowa':'Kwota')+': 18.75',/Sprawdź pole/)
    if(['wydarzenie','naukę','budzik','lek'].includes(kind))await say('ustaw pole Data: 2030-03-'+({'wydarzenie':'10','naukę':'11','budzik':'12','lek':'13'}[kind]),/Sprawdź pole/)
    await say('zapisz formularz')
   }
   await board.locator('form.fields').waitFor({state:'hidden'})
  }
  if(!mobile){
   await page.reload()
   const entries=(await read()).items.filter(i=>i.title.startsWith('Test '))
   assert.equal(entries.length,10)
   assert.equal(entries.filter(i=>i.value===1875).length,4)
   assert.equal(entries.filter(i=>i.bill).length,1)
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  console.log(mobile?'Phone':'Desktop','occupied calendar, draft, keyboard, budget, savings, areas, form controls and views passed')
 }catch(e){
  console.error('Control check:',step,(await last.textContent({timeout:800}).catch(()=>''))?.slice(-220))
  throw e
 }finally{await ctx.close()}
}

export async function checkAccountChat(browser,url,errors){
 const account='planner-test@example.invalid',secret=randomUUID()
 const button=(page,name)=>page.getByRole('button',{name,exact:true})
 async function signed(create){
  const ctx=await browser.newContext({serviceWorkers:'block',locale:'en-GB',reducedMotion:'reduce'})
  const page=await ctx.newPage();page.setDefaultTimeout(12000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(url)
  await button(page,'Settings').click()
  await button(page,'Sign in').click()
  if(create)await button(page,'Create account').click()
  await page.getByLabel('Email',{exact:true}).fill(account)
  await page.getByLabel('Password',{exact:true}).fill(secret)
  // The guest planner remains behind the sign-in dialog until the new session loads.
  const session=page.waitForResponse(r=>r.url().endsWith('/api/me')&&r.status()===200)
  await button(page,create?'Create account':'Sign in').click()
  await session
  await page.locator('.shade').waitFor({state:'hidden'})
  await button(page,'New task').waitFor()
  return page
 }
 const page=await signed(true)
 const say=async(page,text)=>{
  const box=page.locator('form.ask textarea')
  await box.fill(text);await box.press('Enter')
 }
 for(const cmd of ['Ustaw budżet na 843 GBP','Ustaw cel oszczędnościowy Rower na 360 GBP do 2035-07-07','Dodaj do Health Spacer jutro o 12','Dodaj do Study Tango jutro o 16 na 75 minut']){
  await say(page,cmd)
  const preview=page.locator('.preview')
  await preview.waitFor()
  const saved=page.waitForResponse(r=>r.url().endsWith('/api/state')&&r.status()===200)
  await page.locator('form.ask textarea').press('Enter')
  await saved
  await preview.waitFor({state:'hidden'})
 }
 await page.context().close()
 const fresh=await signed(false)
 for(const [action,expected] of [['show goals',/Rower/],['show finance',/843/],['show health',/Spacer/],['show study',/Tango/],['show tomorrow in calendar',/Spacer/]]){
  await say(fresh,action)
  const board=fresh.locator('.commandBoard')
  await board.filter({hasText:expected}).waitFor()
 }
 assert.match(await fresh.locator('.commandBoard').innerText(),/Tango/)
 await fresh.context().close()
 console.log('Budget, savings, Health, Study and calendar persisted across fresh account sessions')
}
