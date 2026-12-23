import assert from 'node:assert/strict'
import {blank,empty} from '../shared/planner.ts'

export async function checkCompanion(browser,url,errors){
 const ctx=await browser.newContext({locale:'pl-PL',viewport:{width:1280,height:800},hasTouch:true,serviceWorkers:'block'})
 const page=await ctx.newPage()
 page.setDefaultTimeout(5500)
 page.on('pageerror',e=>errors.push(e.message))
 const remote=[]
 page.on('request',r=>{if(/\/api\/(ask|local|semantic)$/.test(r.url()))remote.push(r.url())})
 await page.clock.setFixedTime(new Date('2027-03-01T08:00'))
 const task={...blank('Task','2027-02-26'),title:'Sketch'}
 const initial={...empty(),items:[task],projects:[{title:'Atlas',kind:'Goal',due:'2027-03-10',steps:[task.id]}]}
 await page.addInitScript(p=>{
  if(location.protocol==='http:'&&!localStorage.started){
   localStorage.started='yes';localStorage.guest=JSON.stringify(p)
  }
 },initial)
 const input=page.getByLabel('Zapytaj Tasky’ego',{exact:true})
 const click=name=>page.getByRole('button',{name,exact:true}).first().click()
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.guest))
 const reply=page.locator('.taskyMessage').last()
 const preview=page.locator('.preview')
 const say=async(line,expected)=>{
  await input.fill(line);await input.press('Enter')
  if(expected)await reply.filter({hasText:expected}).waitFor()
  else await preview.waitFor()
 }
 const save=async(label='Zapisz')=>{
  await click(label)
  await preview.waitFor({state:'hidden'})
 }
 await page.goto(url)
 await say('Zaplanuj mi na dzis spacer, nauke geometrii, telefon do cioci, spacer, spanie',/5 punktów/)
 await say('bez terminu, jutrzejszy dzień, wstaję o 8 i idę spać o 23')
 assert.equal((await read()).items.length,1)
 await say('odpuść ten szkic',/Niczego nie zapisałem/)
 await say('Zaplanuj naukę do egzaminu',/termin/)
 await click('Skróty Tasky’ego');await click('Wyczyść rozmowę')
 assert.equal(await page.locator('.myMessage').count(),0)
 await say('Co znaczy kianu?',/definicji/)
 await say('Kianu oznacza mój szkic sceny')
 assert.equal((await read()).memory.length,0)
 await save('Zapamiętaj')
 await page.reload()
 await say('co oznacza kianu?',/mój szkic sceny/)
 await say('Zaplanuj naukę do egzaminu',/termin/)
 await say('jak sie anzywasz?',/Jestem Tasky/)
 await say('ustaw motyw jasny',/jasny motyw/)
 await say('zmien z powrotem na ciemny',/ciemny motyw/)
 await say('stworz nowa grupe Studio')
 await save()
 await say('przeneis grupe Studdio do health')
 await save()
 assert.equal((await read()).layout.spaces.find(s=>s.name==='Studio').area,'Health')
 await say('otowrz kalendarz',/Otwieram kalendarz/)
 await page.locator('.commandBoard .gridDates').waitFor()
 await say('xyzqqw',/inaczej/)
 await say('dodaj zadanie jutro o 17.00',/nazwać/)
 await say('pod tytułem Próba chóru')
 assert.match(await preview.innerText(),/Próba chóru/)
 await click('Anuluj')
 await preview.waitFor({state:'hidden'})
 await say('dodaj zadanie dzis o 12, pod tytulem Obiad w parku')
 assert.match(await preview.innerText(),/Obiad w parku/)
 assert.equal((await read()).items.length,1)
 for(const width of [1280,360,390]){
  await page.setViewportSize({width,height:740})
  await page.waitForFunction(()=>{
   const board=document.querySelector('.commandBoard').getBoundingClientRect()
   const el=document.querySelector('.companion').getBoundingClientRect()
   const ask=document.querySelector('.ask textarea').getBoundingClientRect()
   return ask.width>90&&ask.bottom<=innerHeight+1&&el.right<=innerWidth+1&&(board.right<=el.left+1||board.bottom<=el.top+1)
  })
  await page.getByLabel('Zminimalizuj czat').tap()
  assert.ok(await input.isHidden())
  await page.getByLabel('Pokaż czat').tap()
  await input.waitFor()
 }
 await save()
 await page.locator('.commandBoard').getByText('Obiad w parku',{exact:true}).first().waitFor()
 await say('Przeplanuj zaległe zadania jutro 9-13')
 assert.equal((await read()).items.find(i=>i.id===task.id).date,task.date)
 await save()
 await say('Pokaż plan projektu Atlas',/2027-03-02/)
 await say('otworz ustawienia',/Otwieram/)
 await page.locator('.commandBoard .popup').waitFor()
 await say('otworz zadania',/Otwieram zadania/)
 const thread=page.locator('.companion .thread')
 await thread.hover()
 await page.mouse.wheel(0,-1200)
 await page.waitForFunction(()=>{
  const el=document.querySelector('.companion .thread')
  return el.scrollHeight-el.scrollTop-el.clientHeight>20&&getComputedStyle(el).maskImage!=='none'
 })
 await say('otworz czat',/Otwieram Tasky/)
 await page.locator('.myMessage').first().waitFor({state:'attached'})
 const chat=page.locator('.home .thread')
 await chat.waitFor()
 assert.equal(await chat.evaluate(el=>getComputedStyle(el).scrollbarWidth),'none')
 await chat.evaluate(el=>{el.scrollTop=el.scrollHeight})
 await chat.hover()
 await page.mouse.wheel(0,-1200)
 await page.waitForFunction(()=>{
  const el=document.querySelector('.home .thread')
  return el.scrollHeight-el.clientHeight-el.scrollTop>20
 })
 assert.deepEqual(remote,[])
 await ctx.close()
 console.log('Interrupted drafts, learned meanings, group repair, calendar chat, touch and rescheduling passed')
}
