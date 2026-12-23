import test from 'node:test'
import assert from 'node:assert/strict'
import {catchUp,glossary,projectContext} from '../shared/continuity.ts'
import {blank,empty,planSchema,shift} from '../shared/planner.ts'
import {detectLanguage} from '../shared/languages.ts'
import {approve,talk} from '../shared/tasky.ts'
import {guide} from '../shared/control.ts'
import {workspaceCommand} from '../shared/workspace.ts'
import {planningTurn} from '../shared/planning-turn.ts'
import {repairCommand} from '../shared/repair.ts'
const now=new Date('2027-03-01T12:00')
const ask=(s,last)=>planningTurn(s,empty(),now,undefined,last?.pending,last?.agenda,last?.list)

test('titles cannot override a clear command or turn a personal question into a definition',()=>{
 for(const title of ['Studio','Travel','Study','Hola','Today']){
  assert.equal(detectLanguage('stworz nowa grupe '+title).code,'pl-PL')
  assert.equal(detectLanguage('Create group '+title).code,'en-GB')
 }
 for(const q of ['What does she like?','What is my favourite film?','What does he do?','What is my budget?'])
  assert.equal(glossary(q,empty()),undefined)
})

test('a year of interruptions and reloads preserves approved definitions, task IDs and private time',()=>{
 let p=empty()
 for(let n=0;n<365;n++){
  const day=shift('2027-01-01',n)
  const note=glossary('Remember that glint means draft '+n,p)
  p=approve(p,note.change)
  const task={...blank('Study',shift(day,-1)),title:'Research '+n,duration:15+n%45}
  const fixed={...blank('Event',day),title:'Private',time:'09:00',private:true,duration:20+n%30}
  p.items.push(task,fixed)
  const r=catchUp(n%2?'Przenieś zaległe zadania na dzisiaj 9-14':'Reschedule overdue tasks today 9-14',p,new Date(day+'T08:00'))
  assert.deepEqual(r.change.items.map(i=>i.id),[task.id])
  assert.doesNotMatch(JSON.stringify(r),/Private/)
  p=approve(p,r.change)
  p.items.find(i=>i.id===task.id).checks.push(day)
  if(n%14===0)p=planSchema.parse(JSON.parse(JSON.stringify(p)))
  assert.match(glossary('What does glint mean?',p).text,new RegExp('draft '+n+'$'))
  assert.equal(p.memory.length,1)
 }
 assert.equal(new Set(p.items.map(i=>i.id)).size,730)
})

test('the same unfinished draft survives repeated preview requests and a late date choice',()=>{
 let a=ask('Pomóż zaplanować projekt Latarnia. Jutro wieża, schody, pojutrze dach, kolejnego dnia okna. Do końca tygodnia muszę uczyć się fizyki bo mam egzamin 9 maja a nie 12 maja. Codziennie od 9 do 18.')
 for(const q of ['to pokaz mi ten paln','no chce zobaczyc plan nauki','pokaż moje plany','pokaż szkic']){
  a=ask(q,a)
  assert.ok(!a.change)
  assert.match(a.text,/wieża/)
  assert.match(a.text,/fizyki/)
 }
 assert.equal(ask('przyjmij 12 maja',a).change.items.at(-1).date,'2027-05-12')
})
test('a day with no deadline retains repeated chores, the day correction and bedtime',()=>{
 for(const q of ['Zaplanuj jutro zakupy, obiad, spacer, wstaję o 8 i idę spać o 22',
  'Plan tomorrow 9-15 maps, drawing, phone call','Zaplanuj jutro zakupy, obiad, spacer od 8 do 21']){
  const day=ask(q)
  assert.equal(day.change.items.length,3)
  assert.ok(day.change.items.every(i=>i.date==='2027-03-02'&&!/\d/.test(i.title)))
 }
 const a=ask('Zaplanuj mi na dziś spacer, naukę geometrii, telefon do biura, spacer, spanie')
 assert.ok(a.list)
 const b=ask('bez terminu, jutrzejszy dzień, wstaję o 8 i idę spać o 23',a)
 assert.deepEqual(b.change.items.map(i=>i.title),a.list.parts)
 assert.ok(b.change.items.every(i=>i.date==='2027-03-02'))
 assert.equal(b.change.items.at(-1).time,'23:00')
 assert.ok(!ask('jutro od 9 do 10',a).change)
})
test('one transposed letter can repair navigation without changing creation, negations or titles',()=>{
 for(const [verb,target] of [['otworz','Calendar'],['pokaz','Calendar']]){
  for(let i=1;i<verb.length-1;i++){
   const typo=verb.slice(0,i)+verb[i+1]+verb[i]+verb.slice(i+2)
   assert.equal(repairCommand(typo+' kalendarz'),verb+' kalendarz',target)
  }
 }
 assert.equal(guide('otowrz kalendarz',empty()).action.target,'Calendar')
 assert.equal(guide('zmien spowrotem na ciemny',empty()).action.target,'dark')
 for(const v of ['stwórz','utwórz','nie otwórz'])assert.equal(guide(v+' grupę Studio',empty()),undefined)
 assert.equal(talk('Dodaj zadanie jutro o 12, pod tytułem Próba chóru',empty(),now).change.items[0].title,'Próba chóru')
 const p={...empty(),groups:['Studio','Ogród']}
 assert.equal(workspaceCommand('przeneis grupe Studdio do health',p).change.layout.spaces[0].name,'Studio')
 assert.ok(!workspaceCommand('przenies grupe Studdio do health',{...p,groups:['Studio','Studdi']}).change)
})
test('definitions need approval, belong to one plan and can be replaced and forgotten',()=>{
 const p=empty(),a=glossary('Co znaczy fluma?',p)
 const draft=glossary('Fluma oznacza próbny szkic',p,a.term)
 assert.equal(p.memory.length,0)
 const saved=approve(p,draft.change)
 assert.match(glossary('Co oznacza fluma?',saved).text,/próbny szkic/)
 assert.ok(!glossary('Fluma oznacza hasło do banku',p,a.term))
 const revised=approve(saved,glossary('Zapamiętaj że fluma oznacza etap wstępny',saved).change)
 assert.equal(revised.memory.length,1)
 assert.match(glossary('What does fluma mean?',revised).text,/etap wstępny/)
 assert.equal(glossary('Co oznacza fluma?',approve(revised,{forget:revised.memory[0]})).term,'fluma')
})
test('replanning keeps links, respects private events and fails as a whole if the deadline is too early',()=>{
 const first={...blank('Task','2027-02-26'),title:'Outline',duration:60}
 const second={...blank('Study','2027-02-27'),title:'Review',after:first.id,duration:45,priority:'High'}
 const fixed={...blank('Event','2027-03-02'),title:'Private',time:'09:00',duration:30,private:true}
 const p={...empty(),items:[second,first,fixed],projects:[{title:'Atlas',kind:'Goal',due:'2027-03-04',steps:[first.id,second.id,fixed.id]}]}
 const r=catchUp('Przeplanuj zaległe zadania od jutra na 3 dni 9-11',p,now)
 assert.deepEqual(r.change.items.map(i=>[i.id,i.date]),[[first.id,'2027-03-02'],[second.id,'2027-03-03']])
 assert.equal(r.change.items[0].time,'09:40')
 const saved=planSchema.parse(approve(p,r.change))
 const line=projectContext('Pokaż plan projektu Atlas',saved).text
 assert.match(line,/2027-03-03/)
 assert.doesNotMatch(line,/Private/)
 assert.equal(saved.items.length,3)
 assert.ok(!catchUp('Reschedule overdue tasks tomorrow 9-11',p,now).change)
 assert.ok(!catchUp('Reschedule overdue tasks tomorrow 9-18',{...p,projects:[{...p.projects[0],due:'2027-03-01'}]},now).change)
 assert.equal(first.date,'2027-02-26')
})
