import test from 'node:test'
import assert from 'node:assert/strict'
import {planningTurn} from '../shared/planning-turn.ts'
import {blank,empty,planSchema} from '../shared/planner.ts'
import {approve,merge} from '../shared/tasky.ts'
import {guide} from '../shared/control.ts'
import {dayKey} from '../shared/day-actions.ts'
import {createPlanningSession} from '../shared/planning-session.ts'

const now=new Date('2030-02-04T06:00:00')
const ask=(text,p=empty(),story,at=now)=>planningTurn(text,p,at,undefined,undefined,undefined,undefined,story)
const thu='2030-02-07'
const item=(title,kind='Task',date=thu)=>({...blank(kind,date),title})

test('an empty day is a question, not a suggested entry',()=>{
 for(const request of ['zaplanuj dziejszy dzień','rozpisz mi dzisiejszy dzień','zorganizuj mi czwartek']){
  const result=ask(request)
  assert.deepEqual(result.story.steps,[])
  assert.equal(result.change,undefined)
  assert.match(result.text,/Co chcesz/)
 }
 const pending={...empty(),items:[item('Sketch','Task','2030-02-05')]}
 assert.equal(ask('Zaplanuj jutro',pending)?.story,undefined)
 assert.deepEqual(ask('Zaplanuj jutro').story.steps,[])
 const first=ask('zorganizuj czwartek')
 const result=ask('od 9 do 12 warsztaty, obiad, potem trening',empty(),first.story)
 assert.deepEqual(result.change.items.map(i=>[i.date,i.title,i.time]),[[thu,'warsztaty','09:00'],[thu,'obiad','12:00'],[thu,'trening','12:30']])
})

test('a day moves intact through a past start and two independent time questions',()=>{
 const p=empty(),session=createPlanningSession()
 const send=text=>{
  const result=ask(text,p,session.current?.story,new Date('2030-02-04T13:00:00'))
  session.receive(result,p)
  return result
 }
 const initial=send('Ułóż dzisiaj: siódma rano pobudka, później kawa 9 na uczelni do 14 później biblioteka i nauka Blender 2 do 8 potem powrót do domu obiad, potem malowanie około 11 muszę wziąć leki i iść spać')
 assert.equal(session.phase,'clarify')
 assert.match(initial.text,/minęła/)
 assert.doesNotMatch(JSON.stringify(initial),/leki|wziąć/)
 const moved=send('jutro')
 assert.deepEqual(moved.story.steps,initial.story.steps)
 assert.match(moved.text,/20:00/)
 assert.equal(moved.change,undefined)
 assert.match(send('tak').text,/koniec dnia wypada o 21:30/)
 const result=send('23:00')
 assert.equal(session.phase,'review')
 assert.deepEqual(result.change.items.map(i=>i.title),['pobudka','kawa','Dojazd na uczelnię','Zajęcia na uczelni','biblioteka','nauka Blender 2','Powrót do domu','obiad','malowanie','Koniec dnia'])
 assert.ok(result.change.items.every(i=>i.date==='2030-02-05'&&!i.remind))
 assert.equal(result.change.items.at(-1).time,'23:00')
 assert.equal(result.change.items[5].duration,330)
 assert.equal(p.items.length,0)
 const approved=planSchema.parse(approve(p,result.change))
 assert.equal(approved.items.length,10)
 assert.deepEqual(approved.memory,[])
 assert.equal(session.stale(approved),true)
})

test('weekday appointments and overnight study retain names, including after a time',()=>{
 const text='Zaplanuj na czwartek spotkanie na 15 z ekipą i później sesję anuki od 19 do pierwszej w nocy'
 const result=ask(text)
 assert.deepEqual(result.change.items.map(i=>[i.date,i.kind,i.title,i.time,i.duration]),[
  [thu,'Event','spotkanie z ekipą','15:00',60],[thu,'Study','sesję nauki','19:00',360]
 ])
 assert.match(result.text,/19:00–01:00 \(\+1\)/)
 const p=empty()
 p.items=[{...item('Trip','Event','2030-02-08'),time:'00:30'}]
 assert.equal(ask(text,p).change,undefined)
 assert.equal(ask('Zaplanuj na czwartek rysowanie potem trening od 19 do 27').change,undefined)
 assert.equal(ask('Zaplanuj na czwartek rysowanie potem jestem zajęty od 19 do 22').change,undefined)
})

test('reported omissions are checked against the requested day without copying the complaint',()=>{
 const p=empty()
 p.items=[{...item('Obiad'),time:'09:00'}]
 const report=ask('Widzę inne rzeczy w kalendarzu, ale pominąłeś obiad powrót dod omu oraz trening',p)
 assert.equal(report.change,undefined)
 assert.doesNotMatch(report.text,/Widzę/)
 const draft=ask('czwartek',p,report.story)
 assert.deepEqual(draft.change.items.map(i=>[i.title,i.time]),[['Powrót do domu','09:30'],['trening','10:00']])
 assert.equal(p.items.length,1)
})

test('day readback hides sensitive names and capability questions never list the calendar',()=>{
 const p=empty()
 p.items=[item('Gallery'),{...item('Confidential'),private:true},{...item('Prescription','Medication'),time:'10:30'}]
 const view=ask('jak zaplanowałeś mi czwartek',p)
 assert.match(view.text,/Gallery/)
 assert.doesNotMatch(view.text,/Confidential|Prescription/)
 assert.match(view.text,/Prywatny wpis/)
 for(const q of ['ile masz lat?','co możesz dla mnie zrobić?','how old are you?','what can you do for me?']){
  const reply=ask(q,p)
  assert.ok(reply.text)
  assert.doesNotMatch(reply.text,/Gallery|Confidential|Prescription/)
  assert.equal(reply.change,undefined)
 }
})

test('day removal is scoped, checked again on approval and unlinks surviving items',()=>{
 const p=empty(),task=item('A'),event=item('B','Event'),study=item('C','Study')
 const next={...item('D','Task','2030-02-08'),after:task.id}
 const keep=[next,{...item('E'),checks:[thu]},{...item('F'),private:true},{...item('G'),repeat:'Weekly'},
  {...item('H','Alarm'),time:'08:00',remind:true},{...item('I','Medication'),time:'10:00'},item('J','Shopping')]
 p.health=true
 p.items=[task,event,study,...keep]
 p.lastTasks=[study.id,next.id]
 const change=ask('Usuń wszystkie zadania z czwartku',p).change
 assert.equal(p.items.length,10)
 assert.deepEqual(new Set(change.removeDay.ids),new Set([task.id,event.id,study.id]))
 for(const ids of [[task.id],[task.id,event.id,next.id],[task.id,event.id,event.id]]){
  assert.equal(merge(p,{removeDay:{date:thu,ids}}),p)
 }
 const updated={...p,items:[...p.items,item('K')]}
 assert.equal(merge(updated,change),updated)
 const saved=planSchema.parse(approve(p,change))
 assert.deepEqual(saved.items.map(i=>i.id),keep.map(i=>i.id))
 assert.equal(saved.items[0].after,undefined)
 assert.deepEqual(saved.lastTasks,[next.id])
 for(const q of ['Usuń zadania z czwartku i piątku','Usuń zadania za 900 dni','Usuń zadania z czwartku oprócz nauki','Nie usuwaj zadań z czwartku']){
  assert.equal(ask(q,p)?.change,undefined)
 }
})

test('weekday inflections and closing commands stay distinct from settings',()=>{
 for(const [n,day] of ['poniedziałku','wtorku','środy','czwartku','piątku','soboty','niedzieli'].entries()){
  assert.equal(dayKey(day,'2030-02-04'),'2030-02-'+String(4+n).padStart(2,'0'))
 }
 for(const q of ['wróć do czatu','wyłącz kalendarz','wylacvz kalendarz','zamknij study','close calender','hide tasks']){
  assert.deepEqual(guide(q,empty()).action,{mode:'page',target:'Tasky'})
 }
 for(const q of ['nie zamykaj kalendarza','wyłącz email','close calendar and delete everything']){
  assert.notEqual(guide(q,empty())?.action.target,'Tasky')
 }
})
