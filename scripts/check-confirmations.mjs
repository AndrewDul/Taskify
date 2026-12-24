import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {blank,dateKey,empty,shift} from '../shared/planner.ts'
import {openChat} from './chat-harness.mjs'

// What the person reads after an approval must match what storage holds.
const internal=/<\||\["|"reply"|\bwants\b|alertBool|undefined|\[object/
export async function checkConfirmations(browser,url,errors){
 const now=new Date(dateKey()+'T09:00'),day=dateKey(now),next=shift(day,1)
 await guest(browser,url,errors,{now,day,next})
 await account(browser,url,errors,{now,day,next})
 await integrity(browser,url,errors,{now,day,next})
 await scope(browser,url,errors,{now,day,next})
}
// An approval may change what was asked for and nothing else, for a guest and for
// an account, also after a reload.
async function scope(browser,url,errors,{now,day,next}){
 const start={...empty(),items:['Pranie','Raport','Obiad'].map(title=>({...blank('Task',next),title}))}
 const steps=async(chat,read)=>{
  const {preview,last,page}=chat,titles=async()=>(await read()).items.map(i=>i.title).sort().join(),text=()=>last.innerText(),list=['wants',['Usuń Pranie','remove'],['otwórz kalendarz','open']]
  const reload=async()=>{await page.reload();await chat.box.waitFor()}
  await chat.say('Usuń Pranie i otwórz kalendarz.',['',list,['removeDay',next],['open','Calendar']])
  assert.equal(await preview.count(),0);assert.match(await text(),/„Usuń Pranie”/)
  await chat.say('Usuń Pranie i otwórz kalendarz.',['',list,['remove','Pranie'],['remove','Raport'],['open','Calendar']])
  assert.match(await text(),/Pominąłem zmianę/)
  assert.equal(await preview.getByText(/Raport/).count(),0)
  // Enter in an empty field never approves a removal.
  await chat.box.press('Enter');await page.waitForTimeout(150)
  assert.equal(await titles(),'Obiad,Pranie,Raport')
  await chat.save();assert.match(await text(),/Pranie: usunięte/)
  await reload();assert.equal(await titles(),'Obiad,Raport')
  await chat.say('Dodaj kolację jutro o 17:00 i otwórz kalendarz.',['',['wants',['Dodaj kolację jutro o 17:00','Task'],['otwórz kalendarz','open']],['Task','Kolacja',next,'17:00',30],['budget',500],['open','Calendar']])
  await chat.box.press('Enter');await preview.waitFor({state:'hidden'})
  await reload()
  assert.equal(await titles(),'Kolacja,Obiad,Raport');assert.equal((await read()).budgets,undefined)
  const goal=['wants',['Dodaj cel nauka Pythona','Goal'],['otwórz cele','open']]
  await chat.say('Dodaj cel nauka Pythona i otwórz cele.',['',goal,['Task','Nauka Pythona',next],['open','Goals']],['',['Task','Nauka Pythona',next],['open','Goals']])
  assert.equal(await preview.count(),0)
  await chat.say('Dodaj cel nauka Pythona i otwórz cele.',['',goal,['Task','Nauka Pythona',next],['open','Goals']],['',['wants',['Dodaj cel nauka Pythona','Task'],['otwórz cele','open']],['Task','Nauka Pythona',next],['open','Goals']])
  assert.match(await text(),/cel czy zadanie\?/);assert.equal(await preview.count(),0)
  await chat.say('Cel.',['',['Goal','Nauka Pythona',next]]);await chat.save()
  await chat.say('Czy możesz przypomnieć mi jutro o paczce?',['Przypomnienie o paczce jest już ustawione.',['talk']])
  assert.doesNotMatch(await text(),/jest już ustawione/)
  const dark=await page.evaluate(()=>document.documentElement.classList.contains('pearl'))
  await chat.say('Otwórz kalendarz i włącz jasny motyw.',['',['wants',['Otwórz kalendarz','open'],['włącz jasny motyw','theme']],['open','Finance'],['theme','dark']])
  assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('pearl')),dark)
  assert.match(await text(),/„Otwórz kalendarz”.*„włącz jasny motyw”/)
  await chat.say('Ustaw dochód na 500 funtów i dodaj spacer jutro o 19:00.',['',['wants',['Ustaw dochód na 500 funtów','budget'],['dodaj spacer jutro o 19:00','Task']],['budget',500],['Task','Spacer',next,'19:00',30]])
  await chat.save()
  assert.match(await text(),/Dochód: £500\.00/);assert.match(await text(),/Spacer: .*19:00/)
  await reload()
  const plan=await read()
  assert.deepEqual(plan.items.map(i=>[i.kind,i.title]).sort((a,b)=>a[1]<b[1]?-1:1),[['Task','Kolacja'],['Goal','Nauka Pythona'],['Task','Obiad'],['Task','Raport'],['Task','Spacer']])
  assert.equal(Object.values(plan.budgets)[0].income,50000)
 }
 // A day, an hour or an amount that fits does not by itself order a change.
 const evidence=async(chat,read)=>{
  const {preview,last,page}=chat,text=()=>last.innerText(),reload=async()=>{await page.reload();await chat.box.waitFor()},before=(await read()).items.map(i=>i.title).sort()
  await chat.say('Usuń Kolację jutro i otwórz kalendarz.',['',['wants',['Usuń Kolację jutro','remove'],['otwórz kalendarz','open']],['remove','Kolacja'],['remove','Raport'],['open','Calendar']])
  assert.match(await text(),/Pominąłem zmianę/);await chat.save();await reload()
  assert.deepEqual((await read()).items.map(i=>i.title).sort(),before.filter(t=>t!=='Kolacja'))
  await chat.say('Ustaw dochód na 700 funtów.',['',['budget',700],['reserve',700]]);await chat.save();await reload()
  assert.deepEqual([Object.values((await read()).budgets)[0].income,Object.values((await read()).budgets)[0].reserve||0],[70000,0])
  await chat.say('Dodaj deser jutro o 21:00 i otwórz kalendarz.',['',['wants',['Dodaj deser jutro o 21:00','Task'],['otwórz kalendarz','open']],['Task','Deser',next,'21:00',30],['Task','Trening',next,'21:00',30],['open','Calendar']])
  await chat.save();await reload()
  const titles=(await read()).items.map(i=>i.title);assert.ok(titles.includes('Deser')&&!titles.includes('Trening'))
  // Plain talk with a change that nobody asked for.
  await chat.say('Ostatnio wszystko odkładam na później.',['To ludzkie. Co odkładasz najczęściej?',['talk'],['Task','Dodatkowe porządki',next,'22:00',30]])
  assert.equal(await preview.count(),0);assert.match(await text(),/To ludzkie/)
 }
 const guest=await openChat(browser,url,errors,{plan:start,now})
 try{await steps(guest,guest.read);await evidence(guest,guest.read)}catch(error){console.error('Scope check, guest:',guest.calls.at(-1)?.prompt,(await guest.last.innerText().catch(()=>'')).slice(0,300));throw error}
 finally{await guest.context.close()}
 const chat=await openChat(browser,url,errors,{signed:true,ui:'pl',consent:'',now}),{page,context}=chat
 const post=(path,data)=>page.evaluate(async({path,data})=>{const me=await (await fetch('/api/me')).json();const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Taskify-Session':me.session},body:JSON.stringify(data)});return r.status},{path,data})
 try{
  assert.equal(await post('register',{email:'scope-'+randomUUID().slice(0,8)+'@example.invalid',password:randomUUID()}),200)
  await page.reload();await chat.box.waitFor()
  await page.evaluate(async()=>{const me=await (await fetch('/api/me')).json();localStorage.setItem('taskify.chat.all.v2.'+me.session,'on')})
  assert.equal(await post('state',{rev:(await (await context.request.get(url+'/api/me')).json()).rev,plan:start}),200)
  await page.reload();await chat.box.waitFor()
  const stored=async()=>(await (await context.request.get(url+'/api/me')).json()).plan
  await steps(chat,stored);await evidence(chat,stored)
  console.log('Scope of removals, money, retries, views and complete confirmations passed for a guest and an account')
 }catch(error){console.error('Scope check, account:',chat.calls.at(-1)?.prompt,(await chat.last.innerText().catch(()=>'')).slice(0,300));throw error}
 finally{await context.close()}
}
// The reported gaps through the interface: what the person reads, what is offered,
// what is approved and what storage holds after a reload and a new sign-in.
async function integrity(browser,url,errors,{now,day,next}){
 const steps=async(chat,read)=>{
  const {preview,last}=chat,text=()=>last.innerText()
  await chat.say('Przypomnij mi jutro o paczce',['Przypomnienie o paczce jest już ustawione.'])
  assert.match(await text(),/Nie przygotowałem jeszcze szkicu/);assert.equal(await preview.count(),0)
  await chat.say('Wrzuć na jutro odbiór garnituru',['Załatwione, garnitur czeka jutro.'])
  assert.match(await text(),/W planie nic się nie zmieniło/);assert.equal(await preview.count(),0)
  await chat.say('Dziękuję, lubię z Tobą rozmawiać',['Ja z Tobą też! Miłego wieczoru.',['talk']])
  assert.equal((await text()).trim(),'Ja z Tobą też! Miłego wieczoru.')
  const goal=['wants',['Dodaj cel nauka Pythona','Goal'],['otwórz cele','open']]
  await chat.say('Dodaj cel nauka Pythona i otwórz cele.',['',goal,['Task','Nauka Pythona',next],['open','Goals']])
  assert.match(await text(),/„Dodaj cel nauka Pythona”/);assert.equal(await preview.count(),0)
  await chat.say('Dodaj cel nauka Pythona i otwórz cele.',['',goal,['Task','Nauka Pythona',next],['open','Goals']],['',goal,['Goal','Nauka Pythona',next],['open','Goals']])
  await chat.save()
  await chat.say('Dodaj paczkę na jutro o 15',['',['Task','Paczka',next,'15:00']]);await chat.save()
  const wish=['wants',['Przypomnij o paczce jutro o 17:00','remind']]
  await chat.say('Przypomnij o paczce jutro o 17:00.',['',wish,['edit','Paczka',{time:'17:00'}]])
  assert.equal(await preview.count(),0);assert.match(await text(),/nie ująłem/)
  await chat.say('Przypomnij o paczce jutro o 17:00.',['',wish,['edit','Paczka',{time:'17:00',alert:true}]]);await chat.save()
  await chat.say('Zaplanuj mi obiad jutro o 17:00 i otwórz kalendarz.',['Obiad o 17:00.',['wants',['Zaplanuj mi obiad jutro o 17:00','Task'],['otwórz kalendarz','open']],['Task','Obiad',next,'15:00',30],['open','Calendar']])
  assert.doesNotMatch(await text(),/Obiad o 17:00\./);assert.equal(await preview.count(),0)
  const items=(await read()).map(i=>[i.kind,i.title,i.time,i.remind])
  assert.deepEqual(items,[['Goal','Nauka Pythona','',false],['Task','Paczka','17:00',true]])
 }
 const guest=await openChat(browser,url,errors,{plan:empty(),now})
 try{
  await steps(guest,async()=>(await guest.read()).items)
  await guest.page.reload();await guest.box.waitFor()
  assert.equal((await guest.read()).items.length,2)
 }catch(error){console.error('Integrity check, guest:',guest.calls.at(-1)?.prompt,(await guest.last.innerText().catch(()=>'')).slice(0,300));throw error}
 finally{await guest.context.close()}
 const login={email:'intent-'+randomUUID().slice(0,8)+'@example.invalid',password:randomUUID()},chat=await openChat(browser,url,errors,{signed:true,ui:'pl',consent:'',now}),{page,context}=chat
 const post=(page,path,data)=>page.evaluate(async({path,data})=>{const me=await (await fetch('/api/me')).json();const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Taskify-Session':me.session},body:JSON.stringify(data)});return r.status},{path,data})
 try{
  assert.equal(await post(page,'register',login),200)
  await page.reload();await chat.box.waitFor()
  await page.evaluate(async()=>{const me=await (await fetch('/api/me')).json();localStorage.setItem('taskify.chat.all.v2.'+me.session,'on')})
  await page.reload();await chat.box.waitFor()
  await steps(chat,async()=>(await (await context.request.get(url+'/api/me')).json()).plan.items)
  // Another browser signs in to the same account and sees the same plan.
  const second=await browser.newContext({serviceWorkers:'block',locale:'pl-PL'}),fresh=await second.newPage()
  await fresh.goto(url);assert.equal(await post(fresh,'login',login),200)
  const plan=(await (await second.request.get(url+'/api/me')).json()).plan
  assert.deepEqual(plan.items.map(i=>[i.kind,i.title,i.time,i.remind]),[['Goal','Nauka Pythona','',false],['Task','Paczka','17:00',true]])
  await second.close()
  console.log('Reports, kinds, alerts and values matched the stored plan for a guest and an account')
 }catch(error){console.error('Integrity check, account:',chat.calls.at(-1)?.prompt,(await chat.last.innerText().catch(()=>'')).slice(0,300));throw error}
 finally{await context.close()}
}
async function guest(browser,url,errors,{now,day,next}){
 for(const mobile of [false,true]){
  const chat=await openChat(browser,url,errors,{plan:{...empty(),items:[{...blank('Task',day),title:'Pranie'}]},now,mobile}),{page}=chat
  try{
   // Plain words and internal marks around them.
   await chat.say('Hej, ciężki dzień.',{raw:'<|channel|>analysis<|message|>The user is tired.<|end|><|start|>assistant<|channel|>final<|message|>Odpocznij chwilę. Co Cię tak zmęczyło?<|return|>'})
   // The answer does not say what it is, so the application adds the plain fact.
   assert.equal((await chat.last.innerText()).trim(),'Odpocznij chwilę. Co Cię tak zmęczyło?\nW planie nic się nie zmieniło.')
   assert.equal(await chat.preview.count(),0)
   // The model reports a finished job. Only the draft is shown.
   await chat.say('Oznacz pranie jako wykonane i przypomnij mi jutro o 17:00 o wysłaniu paczki',['Gotowe. Pranie oznaczone jako wykonane, przypomnienie ustawione.',['wants',['Oznacz pranie jako wykonane','done'],['przypomnij mi jutro o 17:00 o wysłaniu paczki','remind']],['done','Pranie'],['remind','Wysłać paczkę',next,'17:00']])
   const proposal=await chat.last.innerText()
   assert.doesNotMatch(proposal,/Gotowe|oznaczone|ustawione/)
   assert.match(proposal,/Sprawdź szkic/)
   assert.equal((await chat.read()).items[0].checks.length,0)
   // Two quick clicks are one approval.
   await chat.preview.locator('.line > button.white').last().dblclick()
   await chat.preview.waitFor({state:'hidden'})
   const said=await page.locator('.taskyMessage').allInnerTexts(),confirmed=said.find(t=>/Pranie: wykonane/.test(t))
   assert.ok(confirmed,said.slice(-3).join(' | '))
   assert.match(confirmed,/Wysłać paczkę: .*17:00, z przypomnieniem/)
   assert.equal(said.filter(t=>/Pranie: wykonane/.test(t)).length,1)
   assert.ok(!said.some(t=>/dostarczon|zaplanowane/.test(t)),'a guest has no confirmed notification')
   await page.reload()
   const kept=(await chat.read()).items
   assert.deepEqual(kept.map(i=>[i.title,i.checks.length,i.remind,i.time]),[['Pranie',1,false,''],['Wysłać paczkę',0,true,'17:00']])
   // An hour alone does not ring, and the person is told.
   await chat.say('Jutro o 10 dentysta',['Oto szkic.',['Event','Dentysta',next,'10:00',30]])
   await chat.save()
   assert.match(await chat.last.innerText(),/Dentysta: .*10:00\s+Bez przypomnienia\./)
   // A forgotten part of the message is named.
   const forgetful=['',['wants',['Kup klej','Shopping'],['zadzwoń do Oli','Task']],['Shopping','Klej',day]]
   await chat.say('Kup klej i zadzwoń do Oli',forgetful,forgetful)
   assert.match(await chat.last.innerText(),/Tego jeszcze nie ująłem: „zadzwoń do Oli”/)
   await chat.save()
   // A cut answer runs nothing.
   const before=JSON.stringify((await chat.read()).items)
   await chat.say('Usuń dentystę i klej',{raw:'["",["remove","Dentysta"],["remove","Kle'},{raw:'["",["remove","Dentysta"'})
   assert.match(await chat.last.innerText(),/Niczego nie zmieniłem/)
   assert.equal(await chat.preview.count(),0)
   assert.equal(JSON.stringify((await chat.read()).items),before)
   // Storage that refuses to keep a change leads to no confirmation.
   await chat.say('Usuń dentystę',['',['remove','Dentysta']])
   await page.evaluate(()=>{const real=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='guest')return;return real.call(this,k,v)};window.restoreStorage=()=>{Storage.prototype.setItem=real}})
   await chat.preview.locator('.line > button.white').last().click()
   await page.locator('.toast').waitFor()
   assert.equal(await chat.preview.count(),1,'the draft waits')
   assert.doesNotMatch(await chat.last.innerText(),/Usunięte|Dentysta: usunięte/)
   assert.equal(JSON.stringify((await chat.read()).items),before)
   await page.evaluate(()=>window.restoreStorage())
   await chat.save()
   assert.match(await chat.last.innerText(),/Dentysta: usunięte/)
   assert.ok(!(await page.locator('.taskyMessage').allInnerTexts()).some(t=>internal.test(t)))
  }catch(error){console.error('Confirmation check, guest:',chat.calls.at(-1)?.prompt,(await chat.last.innerText().catch(()=>'')).slice(0,300));throw error}
  finally{await chat.context.close()}
 }
 // Without a provider the planner still works and no older parser takes over.
 const chat=await openChat(browser,url,errors,{plan:{...empty(),items:[{...blank('Task',day),title:'Pranie'}]},now})
 try{
  await chat.say('Dodaj jutro o 9 spacer',null)
  assert.equal(await chat.preview.count(),0)
  assert.equal((await chat.read()).items.length,1)
  assert.equal(await chat.box.inputValue(),'Dodaj jutro o 9 spacer','the message is kept')
  // The hand-made way: open the list and add an entry.
  await chat.page.locator('aside').getByRole('button',{name:'Zadania',exact:true}).click()
  await chat.page.getByRole('button',{name:'Dodaj · Zadanie',exact:true}).first().click()
  await chat.page.getByRole('textbox',{name:'Tytuł',exact:true}).fill('Ręczne zadanie')
  await chat.page.getByRole('button',{name:'Zapisz',exact:true}).click()
  await chat.page.waitForFunction(()=>JSON.parse(localStorage.guest).items.length===2)
 }finally{await chat.context.close()}
 console.log('Guest confirmations, reminders, lost parts and refused storage passed')
}
async function account(browser,url,errors,{now,day,next}){
 const chat=await openChat(browser,url,errors,{signed:true,ui:'pl',consent:'',now}),{page,context}=chat
 try{
  const post=(path,data)=>page.evaluate(async({path,data})=>{const me=await (await fetch('/api/me')).json();const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Taskify-Session':me.session},body:JSON.stringify(data)});return {status:r.status,value:await r.json()}},{path,data})
  assert.equal((await post('register',{email:'proof-'+randomUUID().slice(0,8)+'@example.invalid',password:randomUUID()})).status,200)
  await page.reload();await chat.box.waitFor()
  await page.evaluate(async()=>{const me=await (await fetch('/api/me')).json();localStorage.setItem('taskify.chat.all.v2.'+me.session,'on')})
  await page.reload();await chat.box.waitFor()
  const stored=async()=>{const me=await (await context.request.get(url+'/api/me')).json();return {rev:me.rev,items:me.plan.items}}
  const start=(await stored()).rev
  // The server saves, but its answer is lost on the way back.
  let lose=1,sent=0
  await page.route('**/api/state',async route=>{
   sent++
   if(lose-->0){await route.fetch();return route.abort('connectionreset')}
   return route.continue()
  })
  await chat.say('Jutro o 12 obiad z Olą, godzinę',['Oto szkic.',['Event','Obiad z Olą',next,'12:00',60]])
  await chat.save()
  assert.equal(sent,2)
  assert.match(await chat.last.innerText(),/Obiad z Olą: .*12:00/)
  assert.deepEqual([(await stored()).rev,(await stored()).items.length],[start+1,1])
  // Both answers are lost. Nothing is claimed, and a second approval adds no copy.
  lose=2
  await chat.say('Dodaj na jutro trening o 18, przypomnij mi',['',['remind','Trening',next,'18:00']])
  await chat.preview.locator('.line > button.white').last().click()
  await page.locator('.taskyMessage',{hasText:'Nie mam potwierdzenia zapisu'}).waitFor()
  assert.equal(await chat.preview.count(),1)
  await chat.save()
  const after=await stored()
  assert.deepEqual([after.rev,after.items.filter(i=>i.title==='Trening').length],[start+2,1])
  const texts=await page.locator('.taskyMessage').allInnerTexts()
  assert.ok(texts.some(t=>/Trening: .*18:00, z przypomnieniem/.test(t)))
  assert.ok(!texts.some(t=>internal.test(t)||/dostarczon/.test(t)))
  // A plan changed elsewhere is never overwritten by an old draft.
  await chat.say('Dodaj jutro o 8 śniadanie',['',['Task','Śniadanie',next,'08:00',20]])
  const other=await stored()
  assert.equal((await post('state',{rev:other.rev,plan:{...empty(),items:[...other.items,{...blank('Task',day),title:'Z telefonu'}]}})).status,200)
  await chat.preview.locator('.line > button.white').last().click()
  await page.getByText(/Inna karta|nowsz|zmienił/i).first().waitFor()
  assert.deepEqual((await stored()).items.map(i=>i.title).sort(),['Obiad z Olą','Trening','Z telefonu'])
  console.log('Account confirmations, lost answers and repeated approval passed')
 }catch(error){console.error('Confirmation check, account:',chat.calls.at(-1)?.prompt,(await chat.last.innerText().catch(()=>'')).slice(0,300));throw error}
 finally{await context.close()}
}
