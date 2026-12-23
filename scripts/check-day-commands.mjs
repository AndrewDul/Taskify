import assert from 'node:assert/strict'
import {blank,empty} from '../shared/planner.ts'

export async function checkDayCommands(browser,url,errors,model='test'){
 const context=await browser.newContext({locale:'pl-PL',serviceWorkers:'block',viewport:{width:1280,height:800}})
 const page=await context.newPage()
 page.setDefaultTimeout(9500)
 page.on('pageerror',error=>errors.push(error.message))
 const task={...blank('Task','2030-02-09','Studio 7'),title:'Sketch'}
 const plan=empty()
 plan.groups.push('Studio 7')
 plan.items.push(task)
 const calls=[]
 page.on('request',r=>{if(r.url().endsWith('/api/local'))calls.push(r.postDataJSON())})
 if(model==='test')await page.route('**/api/local',r=>{
  const base={kind:'task',title:'',day:'jutro',range:'',duration:''}
  return r.fulfill({json:{entries:[
   {...base,title:'gitarę',duration:'30 minut'},
   {...base,title:'malowanie',duration:'45 minut'},
   {...base,kind:'availability',range:'od 14 do 18'}
  ]}})
 })
 await page.clock.setFixedTime(new Date('2030-02-04T05:00'))
 await page.addInitScript(({plan,model})=>{
  if(location.protocol==='http:'&&!localStorage.started){
   localStorage.started='yes';localStorage.guest=JSON.stringify(plan);localStorage.ollama=model
  }
 },{plan,model})
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.guest))
 const input=page.locator('form.ask textarea')
 const preview=page.locator('.preview')
 const last=page.locator('.taskyMessage').last()
 async function say(text,pattern){
  await input.fill(text)
  await input.press('Enter')
  if(pattern)await last.filter({hasText:pattern}).waitFor()
 }
 async function choose(button='white'){
  await preview.locator('> .line button.'+button).click()
  await preview.waitFor({state:'hidden'})
 }
 try{
  await page.goto(url)
  await say('Rozpisz dzisiaj o 7 rano pobudka o 8 mam zajęcia jadę na uczelnię około 25 minut do godziny 12 mam wykłady później chcę pouczyć się w bibliotece grafiki do 18 potem wrócić do domu zjeść obiad wziąć leki i spać o 10:15',/22:15/)
  assert.equal((await read()).items.length,1)
  await say('tak',/07:35–08:00.*08:00–12:00.*12:00–18:00.*22:15/s)
  await preview.waitFor()
  assert.equal(await page.locator('.draftCard').count(),7)
  await say('włącz kalendarz',/Otwieram kalendarz/)
  await page.locator('.commandBoard .gridDates').waitFor()
  await say('wyłącz kalendarz',/Wracam/)
  await choose()
  assert.equal((await read()).items.length,8)
  await say('otworz gols',/Otwieram cele/)
  await page.locator('.commandBoard').waitFor()
  await say('zapisz nowy cel: Nauczyć się włoskiego',/Dodać cel/)
  await choose()
  await say('zakmnij cele',/Wracam/)
  const saved=await read()
  assert.equal(saved.items.find(i=>i.objective)?.title,'Nauczyć się włoskiego')
  await say('usun grupe studio7',/dokładną nazwę/)
  assert.ok(await preview.isHidden())
  await say('usuń grupę Studio 7',/przeniesienia/)
  await say('tak',/nazwę grupy/)
  await choose('soft')
  assert.deepEqual((await read()).groups,saved.groups)
  await say('usun grupe studio 7',/przeniesienia/)
  await choose()
  await page.reload()
  await input.waitFor()
  const after=await read()
  assert.ok(!after.groups.includes('Studio 7'))
  assert.deepEqual(after.items.find(i=>i.id===task.id),{...task,group:'Personal'})
  assert.equal(after.items.length,9)
  await say('co ty potrafisz robic ?',/Mogę ułożyć/)
  await say('wgl nie dzialsz',/Przepraszam/)
  assert.equal(calls.length,0)
  if(model!=='test')page.setDefaultTimeout(165000)
  await say('Zaplanuj jutro gitarę na 30 minut i potem malowanie na 45 minut. Mam czas od 14 do 18.')
  await page.locator('.draftCard').nth(1).waitFor()
  assert.equal(calls.length,1)
  assert.equal(calls[0].interpret,true)
  assert.equal(calls[0].plan.items.length,0)
  await choose()
  assert.deepEqual((await read()).items.slice(-2).map(i=>[i.title,i.duration]),[['gitarę',30],['malowanie',45]])
  console.log('Commute, overnight clarification, goals, group removal and local interpretation passed')
 }catch(error){
  console.error('Last reply:',(await last.innerText({timeout:1000}).catch(()=>'' )).slice(-250))
  throw error
 }finally{await context.close()}
}
