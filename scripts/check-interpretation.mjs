import assert from 'node:assert/strict'
import {empty,blank} from '../shared/planner.ts'

export async function checkInterpretation(browser,url,errors,live=''){
 const ctx=await browser.newContext({locale:'en-GB',serviceWorkers:'block',viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 try{
  const page=await ctx.newPage()
  page.setDefaultTimeout(live?165000:10000)
  page.on('pageerror',e=>errors.push(e.message))
  const initial={...empty(),income:80000,items:[{...blank('Study','2030-02-05'),title:'Geometry',time:'18:00'}]}
  await page.clock.setFixedTime(new Date('2030-02-04T06:00:00'))
  await page.addInitScript(({plan,model})=>{
   if(location.protocol==='http:'&&!localStorage.started){
    localStorage.started='yes';localStorage.guest=JSON.stringify(plan);localStorage.ollama=model
   }
  },{plan:initial,model:live||'test'})
  const requests=[]
  page.on('request',r=>{if(r.url().endsWith('/api/local'))requests.push(r.postDataJSON())})
  if(!live)await page.route('**/api/local',r=>{
   const entry={kind:'task',day:'jutro',range:'',duration:'',title:''}
   return r.fulfill({json:{entries:[
    {...entry,title:'gitarę',duration:'30 minut'},
    {...entry,title:'malowanie',duration:'45 minut'},
    {...entry,kind:'availability',range:'14-18'}]}})
  })
  await page.goto(url)
  const ask=async text=>{
   const box=page.locator('form.ask textarea')
   await box.fill(text)
   await box.press('Enter')
  }
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.guest))
  const save=async()=>{
   await page.locator('.preview > .line button.white').click()
   await page.locator('.preview').waitFor({state:'hidden'})
  }
  const extra=live?'':'Proszę pomóż mi z organizacją dnia. '.repeat(28)
  await ask(extra+'Jutro muszę jakoś wcisnąć gitarę na 30 minut i malowanie na 45 minut. Mam czas od 14 do 18.')
  await page.locator('.draftCard').nth(1).waitFor()
  assert.equal(requests.length,1)
  assert.equal(requests[0].interpret,true)
  assert.equal(requests[0].plan.income,0)
  assert.equal(requests[0].plan.items.length,0)
  if(!live)assert.ok(requests[0].prompt.length>900)
  assert.equal((await read()).items.length,1)
  await ask('otwórz kalendarz')
  await page.locator('main .segment').filter({hasText:'Month'}).waitFor()
  await ask('jutro 11-14')
  await page.locator('.draftMeta').first().filter({hasText:'11:00'}).waitFor()
  await save()
  await page.reload()
  await page.locator('form.ask textarea').waitFor()
  const saved=await read()
  assert.deepEqual(saved.items.slice(1).map(i=>[i.title,i.duration,i.date]),[['gitarę',30,'2030-02-05'],['malowanie',45,'2030-02-05']])
  await ask('Przenieś jutrzejszą naukę na piątek, otwórz mi kalendarz i sprawdź jeszcze, czy wystarczy mi pieniędzy na paliwo.')
  await page.locator('.taskyMessage').last().filter({hasText:/800.*koszt/s}).waitFor()
  await page.locator('.preview').getByText('Geometry',{exact:true}).waitFor()
  assert.equal((await read()).items[0].date,'2030-02-05')
  await save()
  assert.equal((await read()).items.find(i=>i.title==='Geometry').date,'2030-02-08')
  assert.equal(requests.length,1)
  console.log(live?'Local model':'Synthetic model','draft, correction, calendar, mixed budget request and reload passed')
 }finally{await ctx.close()}
}
