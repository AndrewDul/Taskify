import assert from 'node:assert/strict'
import {empty} from '../shared/planner.ts'

export async function checkDayStory(browser,url,errors){
 const ctx=await browser.newContext({locale:'pl-PL',viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'})
 const page=await ctx.newPage()
 page.setDefaultTimeout(9000)
 page.on('pageerror',e=>errors.push(e.message))
 const remote=[]
 await page.route(/\/api\/(ask|local|semantic)$/,route=>{remote.push(route.request().url());return route.abort()})
 await page.clock.setFixedTime(new Date('2030-02-04T06:00:00'))
 await page.addInitScript(p=>{
  if(location.protocol==='http:'&&!localStorage.started){
   localStorage.started='yes';localStorage.guest=JSON.stringify(p);localStorage.ollama='test'
  }
 },empty())
 const input=page.locator('form.ask textarea')
 const preview=page.locator('.preview')
 const last=page.locator('.taskyMessage').last()
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.guest).items)
 const say=async(text,expected)=>{
  await input.fill(text);await input.press('Enter')
  if(expected)await last.filter({hasText:expected}).waitFor()
 }
 const choose=async(button='white')=>{
  await preview.locator('> .line button.'+button).click()
  await preview.waitFor({state:'hidden'})
 }
 try{
  await page.goto(url)
  await say('zaplanuj mi dziejszy dzien',/Co chcesz zrobić/)
  assert.ok(await preview.isHidden())
  await say('anuluj',/Niczego nie zapisałem/)
  await say('Zaplanuj dzisiaj: ósma rano pobudka, potem śniadanie 10 na uczelni do 14 potem czytelnia i nauka grafiki do 9 później powrót do domu kolacja, potem rysowanie, około 11 wezmę leki i iść spać',/21:00/)
  await say('jutro',/2030-02-05.*21:00/s)
  assert.equal((await read()).length,0)
  await say('21:00',/koniec dnia wypada o 22:30/)
  assert.ok(await preview.isHidden())
  await say('tak',/Brakujące czasy/)
  assert.equal(await page.locator('.draftCard').count(),10)
  await choose()
  await last.filter({hasText:/zapisany.*czytelnia.*kolacja.*rysowanie/s}).waitFor()
  const saved=await read()
  assert.deepEqual(saved.map(i=>i.time),['08:00','08:10','09:30','10:00','14:00','14:30','21:00','21:30','22:00','22:30'])
  assert.deepEqual(saved.map(i=>i.title),['pobudka','śniadanie','Dojazd na uczelnię','Zajęcia na uczelni','czytelnia','nauka grafiki','Powrót do domu','kolacja','rysowanie','Koniec dnia'])
  await page.reload()
  await say('jak zaplanowałeś mi jutrzejszy dzień',/czytelnia.*grafiki.*kolacja/s)
  await say('W planie pominąłeś kolację oraz zakupy',/Na który dzień/)
  await say('jutro',/zakupy/)
  await preview.waitFor()
  assert.equal(await page.locator('.draftCard').count(),1)
  await choose('soft')
  for(const close of ['wróć do czatu','wylacvz kalendarz','wyłącz kalendarz','close calender','zamknij kalendarz','zamknij study']){
   await say(close.endsWith('study')?'otwórz study':'otowrz kalendarz')
   await page.locator('.commandBoard').waitFor()
   await say(close,/Wracam|Back to our chat/)
   await page.locator('.commandBoard').waitFor({state:'hidden'})
  }
  await say('ile masz lat',/cyfrowy miś/)
  await say('co możesz dla mnie zrobić',/ułożyć Twój dzień/)
  await say('zorganizuj mi czwartek',/2030-02-07/)
  await say('zaplanuj mi na czwartek spotkanie z zespołem na 16 i później sesję anuki od 20 do pierwszej w nocy',/20:00–01:00/)
  await choose()
  assert.equal((await read()).length,12)
  await say('pokaż kalendarz')
  await page.locator('.commandBoard .gridDates').waitFor()
  await say('usun wszystkie zadania z czwartku',/Do usunięcia: 2/)
  assert.match(await preview.innerText(),/zespołem.*nauki/s)
  await say('tak',/kliknij/)
  assert.equal((await read()).length,12)
  await choose('soft')
  assert.equal((await read()).length,12)
  await say('usuń wszystkie zadania z czwartku',/Do usunięcia: 2/)
  await choose()
  await page.reload()
  await input.waitFor()
  assert.equal((await read()).length,10)
  assert.ok((await read()).every(i=>i.date==='2030-02-05'))
  assert.deepEqual(remote,[])
  console.log('Day planning, time clarification, chat navigation, readback and confirmed removal passed')
 }catch(error){
  console.error('Day planning check:',(await last.innerText({timeout:1000}).catch(()=>'' )).slice(-350))
  throw error
 }finally{await ctx.close()}
}
