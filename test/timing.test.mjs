import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,finishAt,ics,planSchema,blank} from '../shared/planner.ts'
import {approve,revise,talk} from '../shared/tasky.ts'

const now=new Date('2027-02-04T11:00'),tomorrow='2027-02-05'
const ask=text=>talk(text,empty(),now)
function single(text){
 const draft=ask(text)?.change
 assert.equal(draft?.items?.length,1,text)
 return draft.items[0]
}

test('a study range and an explicit length produce the same reviewable session',()=>{
 for(const suffix of ['od 14:00 do 18:00','o 14:00 na 4 godziny','od 14 do 18','14:00–18:00','między 14:00 a 18:00','od 14:00 do 18:00 na 4h']){
  const q='Dodaj naukę ROS jutro '+suffix
  const p=empty(),draft=talk(q,p,now).change
  assert.equal(p.items.length,0)
  const saved=planSchema.parse(approve(p,draft))
  assert.equal(saved.items.length,1)
  const i=saved.items[0]
  assert.deepEqual([i.title,i.date,i.kind,i.group,i.time,i.duration],['Nauka ROS',tomorrow,'Study','University','14:00',240],q)
  assert.match(ics(i),/DTEND:20270205T180000/)
 }
})
test('compound lengths keep an optional start and numbers in subject names',()=>{
 for(const suffix of ['4 godziny i 30 minut','4h30','4 h 30 min','4 godz. 30 min.','4,5 godziny','4.5 hours','270 minut']){
  const i=single('Dodaj naukę ROS jutro na '+suffix)
  assert.deepEqual([i.title,i.time,i.duration],['Nauka ROS','',270],suffix)
 }
 const ros=single('Dodaj naukę ROS 2 na jutro o 14:00 na 4 godziny i 30 minut')
 assert.deepEqual([ros.title,ros.time,ros.duration],['Nauka ROS 2','14:00',270])
 assert.equal(finishAt(ros.date,ros.time,ros.duration).time,'18:30')
 assert.equal(single('Dodaj naukę ROS jutro na 1,5 godziny').duration,90)
 assert.equal(single('Dodaj naukę ROS jutro na 1 godzinę i 5 minut').duration,65)
})
test('English ranges, two activities and midnight remain distinct',()=>{
 for(const suffix of ['from 2pm to 6pm','between 14:00 and 18:00','at 2pm for 4 hours']){
  const i=single('Add ROS study tomorrow '+suffix)
  assert.deepEqual([i.title,i.time,i.duration],['ROS study','14:00',240])
 }
 const late=single('Zaplanuj naukę ROS jutro od 23:30 do 02:00')
 assert.deepEqual(finishAt(late.date,late.time,late.duration),{date:'2027-02-06',time:'02:00'})
 const items=ask('Dodaj naukę ROS jutro o 14:00 na 4 godziny i 30 minut i spotkanie o 19:00').change.items
 assert.deepEqual(items.map(i=>[i.title,i.time,i.duration,i.date]),[['Nauka ROS','14:00',270,tomorrow],['spotkanie','19:00',30,tomorrow]])
})
test('invalid or contradictory times need clarification instead of silent clamping',()=>{
 for(const suffix of ['na 0 minut','na 25 godzin','na 24 h 1 min','na 1 h 60 min','od 14:00 do','od 14:00 do 14:00','od 16 do 14','od 14:00 do 17:00 na 2 godziny','od 14:70 do 18:00','o 14:00 o 16:00']){
  const r=ask('Dodaj naukę ROS jutro '+suffix)
  assert.ok(r?.text,suffix)
  assert.equal(r.change,undefined,suffix)
 }
})
test('corrections update a draft without discarding the previous version on errors',()=>{
 const original=ask('Dodaj naukę ROS jutro o 14:00 na 4 godziny').change
 const next=revise('Zmień czas trwania na 90 minut',original,now,empty()).change
 const item=next.items[0]
 assert.deepEqual([item.id,item.time,item.duration,item.title],[original.items[0].id,'14:00',90,'Nauka ROS'])
 assert.equal(original.items[0].duration,240)
 assert.equal(revise('Change the duration to 2 hours and 15 minutes',next,now).change.items[0].duration,135)
 const adjusted=revise('Jednak od 12:00 do 14:30',next,now).change.items[0]
 assert.deepEqual([adjusted.time,adjusted.duration],['12:00',150])
 for(const q of ['Zmień na 25 godzin','Zmień czas trwania','Jednak od 12:00 do 14:00 na 3 godziny']){
  assert.deepEqual(revise(q,next,now).change,next)
 }
 const p={...empty(),items:[{...blank('Event',tomorrow),title:'Fixture',time:'16:00'}]}
 assert.deepEqual(revise('Zmień czas trwania na 3 godziny',next,now,p).change,next)
})
