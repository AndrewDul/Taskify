import assert from 'node:assert/strict'
import {blank,dateKey,empty,shift} from '../shared/planner.ts'
import {openChat} from './chat-harness.mjs'

const now=new Date('2030-02-04T09:00:00'),day=dateKey(now),next=shift(day,1)
const stable=p=>JSON.stringify([p.items,p.groups,p.budgets,p.memory,p.layout])
const light=page=>page.evaluate(()=>document.documentElement.classList.contains('pearl'))
function fixture(){
 const p=empty()
 p.groups.push('Studio')
 p.items=[{...blank('Event',day,'Work'),title:'Team meeting',time:'11:00',duration:45},{...blank('Event',next,'Personal'),title:'Dentysta',time:'14:00',duration:30,notes:'Room 4'}]
 return p
}
export async function checkChatActions(browser,url,errors,mobile=false){
 let chat=await openChat(browser,url,errors,{plan:fixture(),mobile,now})
 try{
  const {page,board,preview,last,box,read,say,save}=chat
  const initial=stable(await read())
  // The reported request: close the calendar and switch the theme, in either order.
  for(const reply of [['Zamykam kalendarz i włączam jasny motyw.',['open','Chat'],['theme','light']],['Włączam jasny motyw.',['theme','light'],['open','Chat']]]){
   await say('Otwórz kalendarz i ciemny motyw',['Otwieram kalendarz.',['open','Calendar',day,'Day'],['theme','dark']])
   await board.getByText('Team meeting',{exact:true}).waitFor()
   assert.equal(await light(page),false)
   const calls=chat.inputs.length
   await say('Zamknij kalendarz i zmień motyw na jasny',reply)
   await board.waitFor({state:'hidden'})
   assert.equal(await light(page),true)
   assert.equal(chat.inputs.length,calls+1,'No retry is needed')
   // The application names what it did. The words of the model are not shown.
   assert.deepEqual((await last.innerText()).trim().split(/\n+/).sort(),['Wracam do rozmowy.','Włączam jasny motyw.'])
   assert.equal(stable(await read()),initial)
  }
  // Typos and English use the same actions. A negated part is not an action.
  await say('otworz kalendaz i dakr mode',['OK',['open','Calendar',day,'Day'],['theme','dark']])
  await say('nie zamykaj kalendarza, tylko zmień motyw',['Zmieniam motyw.',['theme','light']])
  await board.getByText('Team meeting',{exact:true}).waitFor()
  assert.equal(await light(page),true)
  // A bad second step stops the first one too.
  await say('Zamknij kalendarz i zmień motyw na fioletowy',['OK',['open','Chat'],['theme','purple']],['OK',['open','Chat'],['theme','purple']])
  await board.getByText('Team meeting',{exact:true}).waitFor()
  assert.equal(await light(page),true)
  assert.match(await last.innerText(),/Niczego nie zmieniłem/)
  assert.match(await box.inputValue(),/fioletowy/)
  await box.fill('')
  await say('Zmień motyw na jasny i ciemny',['Nie wiem, który motyw wybrać. Jasny czy ciemny?'])
  assert.equal(await light(page),true)
  // An unsaved form keeps its text. Settings apply. Leaving it needs a decision.
  await say('dodaj zadanie',['Otwieram formularz.',['form','Task']])
  const title=board.locator('form.fields input').first()
  await title.fill('Niezapisany tytuł')
  await say('ciemny motyw',['Włączam ciemny motyw.',['theme','dark']])
  assert.equal(await light(page),false)
  assert.equal(await title.inputValue(),'Niezapisany tytuł')
  await say('zamknij i jasny motyw',['OK',['open','Chat'],['theme','light']])
  assert.equal(await light(page),false,'Nothing runs by halves')
  assert.equal(await title.inputValue(),'Niezapisany tytuł')
  await box.fill('')
  await say('anuluj',['OK',['screen']])
  // Changed fields need their own confirmation before they are discarded.
  await page.locator('dialog.question button.white').click()
  await board.locator('form.fields').waitFor({state:'hidden'})
  // Navigation leaves an open draft alone.
  await say('Spacer jutro o 10',['Proponuję spacer. Czy dodać przypomnienie?',['Task','Spacer',next,'10:00',30,'Health']])
  assert.match(await last.innerText(),/Czy dodać przypomnienie\?/)
  await say('jasny motyw i pokaż jutro',['Pokazuję jutro.',['theme','light'],['open','Calendar',next,'Day']])
  await preview.waitFor()
  await board.locator('[data-calendar-draft]').filter({hasText:'Spacer'}).waitFor()
  assert.equal(stable(await read()),initial)
  await box.press('Escape')
  await preview.waitFor({state:'hidden'})
  // Correcting an unsaved move edits the same saved entry, with its notes.
  await say('Przesuń dentystę na 15:00',['Nowa godzina 15:00.',['move','Dentysta',null,'15:00']])
  await say('Jednak 16:30',['Nowa godzina 16:30.',['Event','Dentysta',next,'16:30']])
  await preview.getByText(/Zmiana zapisanego wpisu/).waitFor()
  await say('i dodaj po nim zakupy na 20 minut',['Dodaję zakupy.',['keep'],['Task','Zakupy',next,'17:00',20,'Home']])
  assert.equal(await preview.locator('.draftCard').count(),2)
  // The calendar shows the new time of a moved entry before it is saved.
  await say('pokaż ten dzień',['Pokazuję.',['open','Calendar',next,'Day']])
  await board.locator('[data-calendar-draft]').filter({hasText:/16:30.*Dentysta/}).waitFor()
  await save()
  let saved=await read()
  const dentist=saved.items.filter(i=>i.title==='Dentysta')
  assert.equal(dentist.length,1)
  assert.deepEqual([dentist[0].time,dentist[0].notes],['16:30','Room 4'])
  assert.equal(saved.items.length,3)
  // The next request can refer to what was saved.
  // Two steps back only the subject remains. The numbered draft carries the correction.
  assert.doesNotMatch(JSON.stringify({...chat.inputs.at(-1),request:''}),/dentyst/i)
  assert.match(chat.inputs.at(-1).history.join('\n'),/User: Jednak 16:30/)
  assert.deepEqual(chat.inputs.at(-1).draft.entries,[['#1','Event',next,'16:30',30],['#2','Task',next,'17:00',20]])
  await say('dziękuję',['Proszę!'])
  assert.match(chat.calls.at(-1).history.at(-1),/user approved, saved: 2 entries \(2030-02-05 16:30, 2030-02-05 17:00\)/)
  // A private reminder stays in the draft and never reaches the model.
  await say('leki o 20 i pranie o 18',['Oto szkic.',['Task','Pranie',day,'18:00',30],['Medication',null,day,'20:00']])
  assert.equal(await preview.locator('.draftCard').count(),2)
  await say('pranie o 19',['Zmieniam pranie.',['Task','Pranie',day,'19:00']])
  assert.equal(await preview.locator('.draftCard').count(),2)
  assert.match(await last.innerText(),/Prywatne przypomnienie zostaje/)
  assert.equal(chat.inputs.at(-1).draft.hiddenPrivateReminders,1)
  assert.equal(chat.inputs.at(-1).draft.entries.length,1)
  assert.doesNotMatch(JSON.stringify(chat.inputs.at(-1).draft),/20:00/)
  await say('dodaj jeszcze sen',['O której kończysz dzień?',['keep'],['Task','Kolacja',day,'18:00',20]])
  await preview.locator('.openQuestion').filter({hasText:'O której kończysz dzień?'}).waitFor()
  // The model sees numbers instead of titles. A correction by number leaves the rest alone.
  assert.deepEqual(chat.inputs.at(-1).draft.entries.map(e=>e.length),[5])
  await say('zamiast prania odkurzanie',['Zmieniam.',['edit','#1',{title:'Odkurzanie'}]])
  // Only the entry that this message names shows its title.
  assert.deepEqual(chat.inputs.at(-1).draft.entries.map(e=>e[5]),['Pranie',undefined])
  assert.deepEqual(await preview.locator('.draftCard b').allInnerTexts(),['Odkurzanie','Kolacja','Przypomnienie'])
  await say('anuluj szkic i otwórz naukę',['Odrzucam.',['cancel'],['open','Study']])
  await preview.waitFor({state:'hidden'})
  await board.locator('h1').first().waitFor()
  assert.equal((await read()).items.length,3)
  // Text typed while a reply is on its way survives an error.
  const release=chat.delay()
  chat.script(null)
  await box.fill('pierwsza wiadomość');await box.press('Enter')
  await page.locator('.taskyMessage.pending').waitFor()
  await box.fill('druga myśl')
  release()
  await page.locator('.taskyMessage.pending').waitFor({state:'hidden'})
  assert.equal(await box.inputValue(),'druga myśl')
  await box.fill('')
  // The application answers with a list. The provider never sees its content.
  await say('co mam jutro?',['Oto jutro.',['list','day',next]])
  assert.match(await last.innerText(),/16:30 · Dentysta/)
  await say('ok',['Świetnie.'])
  assert.doesNotMatch(chat.calls.at(-1).history.at(-1),/16:30/)
  assert.match(chat.calls.at(-1).history.at(-1),/list shown in the app/)
  // A forgotten fact leaves the history as well as the memory.
  await say('Zapamiętaj, że mój pies to Reks',['Zapamiętać?',['remember','Mój pies to Reks']])
  await save()
  // The words do not match the note, so the model has to name the wish first.
  await say('Zapomnij o psie',['Usunąć tę notatkę?',['forget','Mój pies to Reks']],['Usunąć tę notatkę?',['wants',['Zapomnij o psie','forget']],['forget','Mój pies to Reks']])
  await save()
  assert.deepEqual((await read()).memory,[])
  await say('Jak ma na imię mój pies?',['Nie wiem.'])
  assert.doesNotMatch(JSON.stringify(chat.inputs.at(-1)),/Reks/)
  // An undo that cannot run stops the other step as well.
  await page.reload()
  await box.waitFor()
  const before=await light(page)
  await say('cofnij i zmień motyw',['Cofam.',['undo'],['theme',before?'dark':'light']])
  assert.match(await last.innerText(),/Nie ma zapisanej zmiany/)
  assert.equal(await light(page),before)
  // Undo needs its own confirmation.
  await say('Dodaj wydatek kawa 3,50',['Kawa.',['Expense','Kawa',day,null,null,'Personal',3.5]])
  await save()
  const paid=(await read()).items.length
  await say('Cofnij ostatnią zmianę',['Cofnąć?',['undo']])
  await page.locator('dialog.question').waitFor()
  assert.equal((await read()).items.length,paid)
  await page.locator('dialog.question button.white').click()
  await page.waitForFunction(n=>JSON.parse(localStorage.guest).items.length===n,paid-1)
  await page.reload()
  assert.equal((await read()).items.filter(i=>i.title==='Dentysta').length,1)
  await chat.context.close()
  // A Polish conversation stays Polish in an English browser, and back again.
  chat=await openChat(browser,url,errors,{plan:empty(),mobile,locale:'en-GB',ui:'',now})
  await chat.say('Ustaw budżet na 1200',['Budżet 1200.',['budget',1200]])
  assert.match(await chat.last.innerText(),/Sprawdź szkic przed zapisaniem/)
  await chat.save()
  assert.match(await chat.last.innerText(),/Budżet zapisany w Finansach/)
  await chat.say('add a walk tomorrow at 9',['A walk.',['Task','Walk',next,'09:00',30]])
  assert.match(await chat.last.innerText(),/Check the draft before saving/)
  await chat.save()
  assert.match(await chat.last.innerText(),/Saved in Taskify/)
  console.log(mobile?'Phone':'Desktop','combined commands, forms, corrections, private drafts, history and language passed')
 }catch(error){
  if(process.env.CHECK_SHOTS)await chat.page.screenshot({path:process.env.CHECK_SHOTS+(mobile?'/phone.png':'/desktop.png')})
  console.error('Chat action check:',chat.calls.at(-1)?.prompt,(await chat.last.textContent({timeout:800}).catch(()=>''))?.slice(0,300))
  throw error
 }finally{await chat.context.close()}
}
