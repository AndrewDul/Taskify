import assert from 'node:assert/strict'
import {empty} from '../shared/planner.ts'
import {setUI,tr,interfaceNames} from '../src/i18n.ts'

export async function checkAgenda(browser,url,errors){
 const ctx=await browser.newContext({locale:'pl-PL',viewport:{width:1360,height:870},serviceWorkers:'block'})
 const page=await ctx.newPage()
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>errors.push(e.message))
 const remote=[]
 page.on('request',r=>{if(/\/api\/(ask|local|semantic)$/.test(r.url()))remote.push(r.url())})
 await page.clock.setFixedTime(new Date('2026-12-22T12:00'))
 await page.addInitScript(p=>{
  if(location.protocol==='http:'&&!localStorage.started){
   localStorage.started='yes'
   localStorage.guest=JSON.stringify(p)
   localStorage.ollama='test'
  }
 },empty())
 const click=name=>page.getByRole('button',{name,exact:true}).first().click()
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.guest))
 const say=async text=>{
  await page.getByLabel('Zapytaj Tasky’ego',{exact:true}).fill(text)
  await click('Wyślij wiadomość')
 }
 const draft=page.locator('.preview')
 const reply=page.locator('.taskyMessage').last()
 await page.goto(url)
 await say('Zaplanuj egzamin z optyki 3 stycznia albo 5 stycznia i egzamin z algebry 7 stycznia. Jutro 9-13, pojutrze 15-21.')
 await reply.filter({hasText:/optyki/i}).waitFor()
 assert.equal(await draft.count(),0)
 await say('5')
 await draft.waitFor()
 await say('algebry jednak 10 stycznia')
 await draft.filter({hasText:/10 sty|01-10|10\.01/}).waitFor()
 assert.equal((await read()).items.length,0)
 await click('Zapisz')
 await draft.waitFor({state:'hidden'})
 const saved=await read()
 assert.deepEqual(saved.items.filter(i=>i.kind==='Event').map(i=>i.date),['2027-01-05','2027-01-10'])
 await page.reload()
 await say('Kiedy mam egzamin z algebry?')
 await reply.filter({hasText:'2027-01-10'}).waitFor()
 assert.doesNotMatch(await reply.innerText(),/optyki|£/i)
 assert.deepEqual(remote,[])
 await page.reload()
 setUI('pl')
 for(const code of Object.keys(interfaceNames)){
  await page.setViewportSize({width:1360,height:870})
  await click(tr('Settings'))
  await page.locator('select:has(option[value="zh-CN"])').selectOption(code)
  setUI(code)
  await page.locator('.popupTitle').getByRole('button',{name:tr('Close'),exact:true}).click()
  await page.reload()
  await page.getByLabel(tr('Ask Tasky'),{exact:true}).waitFor()
  assert.equal(await page.locator('html').getAttribute('lang'),code)
  assert.equal(await page.title(),'Taskify · '+tr('Your day'))
  assert.equal(await page.locator('.welcome h1').innerText(),code==='pl'?'Cześć!':tr('Good afternoon'))
  await page.setViewportSize({width:360,height:740})
  await page.locator('button.add').first().click()
  await page.getByLabel(tr('Title'),{exact:true}).waitFor()
  const priority=page.locator('.popup select:has(option[value="High"])')
  await priority.selectOption({label:tr('High')})
  assert.equal(await priority.inputValue(),'High')
  // Let the responsive layout settle after changing the viewport and opening the editor.
  await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+1)
  assert.ok(await page.locator('section.popup').evaluate(el=>el.scrollWidth<=el.clientWidth+1),code)
  await page.locator('.popupTitle button').first().click()
  await click(tr('Discard'))
  await page.locator('section.popup').waitFor({state:'hidden'})
  assert.deepEqual((await read()).items,saved.items)
 }
 await ctx.close()
 console.log('Independent corrections, saved deadline recall and all interface languages passed')
}
