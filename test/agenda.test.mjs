import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,empty,minutes,planSchema} from '../shared/planner.ts'
import {planningTurn} from '../shared/planning-turn.ts'
import {conflictCount} from '../shared/schedule.ts'
import {knowledge} from '../shared/knowledge.ts'
import {talk,approve} from '../shared/tasky.ts'
const now=new Date('2026-12-22T12:00')
const ask=(s,old,p=empty())=>planningTurn(s,p,now,undefined,old?.pending,old?.agenda)
const mixed='Zaplanuj egzamin z optyki 3 stycznia albo 5 stycznia i egzamin z algebry 7 stycznia. Jutro 9-13, pojutrze 15-21.'
test('a missing exam cannot borrow a date from a longer name or a private event',()=>{
 const event={...blank('Event','2027-01-05'),title:'Exam · Art'}
 const plan={...empty(),items:[{...event,private:true},{...event,title:'Exam · Cartography'}]}
 const result=knowledge('When is my exam in art?',plan,undefined,'2026-12-22')
 assert.match(result.text,/calendar/)
 assert.doesNotMatch(result.text,/2027|Cartography|Art/)
 assert.ok(!result.change)
})
test('separate deliverables can precede availability, explanations and a day off',()=>{
 const a=ask('Zaplanuj raport do 3 stycznia, prezentację do 5 stycznia')
 assert.match(a.text,/godzinach/)
 const b=ask('jutro 9-12, pojutrze 15-21',a)
 const c=ask('dlaczego?',b)
 assert.deepEqual(c.change.items.map(i=>i.date),b.change.items.map(i=>i.date))
 const d=ask('jutro odpoczywam',c)
 assert.deepEqual(d.change.items.map(i=>i.date),['2026-12-24','2026-12-24','2027-01-03','2027-01-05'])
 assert.ok(!ask('zapamiętaj urodziny 3 stycznia',b)?.change)
})
test('blocked hours are never proposed as free time',()=>{
 for(const line of ['Pomóż mi zaplanować finał do 6 stycznia i raport do 10 stycznia. Jutro nie mogę od 9 do 13, pojutrze od 14 do 18.',
  'Plan a report by 3 January and slides by 8 January. Tomorrow I am busy 9-13, Friday 15-17.']){
  const a=ask(line)
  assert.match(a.text,/wolne przedziały|free times/)
  assert.ok(!a.change)
 }
})
test('a choice between dates does not swallow the next submission',()=>{
 const a=ask('Zaplanuj egzamin z chemii 3 stycznia a nie 5 stycznia, raport do 12 stycznia. Jutro 9-15.')
 assert.ok(!a.change)
 const b=ask('5',a)
 assert.deepEqual(b.change.items.slice(-2).map(i=>i.date),['2027-01-05','2027-01-12'])
})
test('ambiguity and later corrections apply only to the right deadline',()=>{
 const a=ask(mixed)
 assert.deepEqual(a.choices,['2027-01-03','2027-01-05'])
 assert.ok(!a.change)
 const b=ask('5',a)
 const c=ask('algebry jednak 10 stycznia',b)
 assert.deepEqual(c.change.items.filter(i=>i.kind==='Event').map(i=>i.date),['2027-01-05','2027-01-10'])
 assert.ok(!ask('zmien na 8 stycznia',c)?.change)
 const saved=planSchema.parse(approve(empty(),c.change))
 const line=knowledge('Kiedy mam egzamin z algebry?',saved,undefined,'2026-12-22').text
 assert.match(line,/2027-01-10/)
 assert.doesNotMatch(line,/optyki/)
 assert.equal(ask('anuluj',c),undefined)
})
test('each day can have several windows and work pinned to one window',()=>{
 const a=ask('Zaplanuj jutor od 8 do 10 nauka, potem od 16 do 18 gra, pojutrze 13-14 zakupy')
 assert.deepEqual(a.change.items.map(i=>i.time),['08:00','16:00','13:00'])
 const b=ask('pojutrze jednak 14-16',a)
 assert.deepEqual(b.change.items.map(i=>i.time),['08:00','16:00','14:00'])
})
test('long preparation keeps explicit minutes and fits around a private appointment',()=>{
 const p={...empty(),items:[{...blank('Event','2026-12-23'),title:'Hidden',time:'09:45',duration:25,private:true}]}
 const a=ask('Zaplanuj raport 3 godziny do 26 grudnia, projekt 2 godziny do 27 grudnia. Jutro 9-11 i 15-17. Pojutrze 16-19.',undefined,p)
 assert.ok(a.change,a.text)
 assert.equal(a.change.items.filter(i=>i.time).reduce((n,i)=>n+i.duration,0),300)
 assert.equal(conflictCount(p,a.change.items,'2026-12-22'),0)
 assert.doesNotMatch(JSON.stringify(a),/Hidden/)
 assert.equal(p.items.length,1)
})
test('no silent partial save and no work after a midnight deadline',()=>{
 const a=ask('Plan essay for 2 hours by 24 December, maps by 26 December. Tomorrow 11pm to 2am, Friday 3pm to 5pm.')
 assert.ok(!a.change)
 assert.match(a.text,/essay/)
 const b=ask('tomorrow 7pm to 1am',a)
 assert.ok(b.change,b.text)
 assert.ok(b.change.items.filter(i=>i.time&&i.title.includes('essay')).every(i=>i.date<'2026-12-24'))
})
test('two independent dates survive changes to availability and spelling in both languages',()=>{
 for(let n=0;n<72;n++){
  const start=7+n%4,late=15+n%3
  const line=n%2?'Help me plan. Tomorow '+start+'-12 maps, the following day '+late+'-20 models. Exam in optics on January 9th, report by January 13.':
   'Pomoz zaplanowac. Jutro '+start+'-12 mapy, pojutzre '+late+'-20 modele. Egzamin z optyki 9 stycznia, raport do 13 stycznia.'
  const p={...empty(),items:[{...blank('Event','2026-12-23'),title:'Call',time:String(start).padStart(2,'0')+':00',duration:5+n%30}]}
  const result=ask(line,undefined,p)
  assert.ok(result.change,result.text)
  const items=result.change.items
  assert.equal(minutes(items[0].time),start*60+5+n%30+10)
  assert.equal(minutes(items[1].time),late*60)
  assert.deepEqual(items.slice(2).map(x=>x.date),['2027-01-09','2027-01-13'])
  assert.equal(conflictCount(p,items,'2026-12-22'),0)
 }
})
test('unrelated time and preference requests cannot turn into budget changes or durable claims',()=>{
 for(const q of ['How much time did I spend this week studying?','I need to learn motor control','I am spending time on maps','Ile wydajności mi zostanie?','Chcę oszczędzać czas na nauce']){
  const a=talk(q,empty(),now)
  assert.ok(!a?.change?.budget)
  assert.doesNotMatch(a?.text||'',/£|monthly take-home|zarabiasz/)
 }
 for(const q of ['Lubie kawe ale nie lubie herbaty','I love this today','Uwielbiam mapy i dodaj spotkanie','I like drawing but maybe I prefer reading','Nie zapisuj że uwielbiam kakao'])assert.ok(!knowledge(q,empty())?.change)
})
