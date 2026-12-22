import test from 'node:test'
import assert from 'node:assert/strict'
import {planningTurn} from '../shared/planning-turn.ts'
import {approve,talk} from '../shared/tasky.ts'
import {conflictCount} from '../shared/schedule.ts'
import {blank,empty,minutes,planSchema,sample} from '../shared/planner.ts'

const now=new Date('2026-12-22T21:00')
const message='pomoz mi zapalnowac projekt Amber. jutro sceny, zamek, smoki, drogi pojutrze postacie, ptaki, questy kolejnego dnia dialogi. do konca tygodnia musze uczyc sie optyki i laserow bo mam egzamin 16 stycznia a nie 12 stycznia kazdego dnia miedzy 9 rano a 1 w nocy przerwy co godzine na 10 minut'
const plan=(text,p=empty(),last,pulse)=>planningTurn(text,p,now,pulse,last?.pending)
test('dates and fragments of words are never purchase prices',()=>{
 for(const q of ['Zaplanuj postacie na 16 stycznia','How much time do I have to learn music?','Chcę nauczyć się motoryki','How much time to learn 4 lessons?'])
  assert.doesNotMatch(talk(q,sample(),now)?.text||'',/£|monthly|zarabiasz/)
 assert.doesNotMatch(talk('Czy stać mnie na zakupy 16 stycznia?',sample(),now).text,/£/)
 assert.match(talk('Can I afford a bag on 16 January for £40?',sample(),now).text,/£135.20/)
 assert.match(talk('jak mozesz mi pomuc ?',empty(),now).text,/budżet/)
})
test('ask once about ambiguous dates and keep the rest of the plan until approval',()=>{
 const p=empty(),question=plan(message,p)
 assert.deepEqual(question.choices,['2027-01-16','2027-01-12'])
 assert.ok(!question.change)
 assert.match(question.text,/09:00–01:00/)
 const answer=plan('12 stycznia',p,question)
 assert.equal(p.items.length,0)
 const saved=planSchema.parse(approve(p,answer.change))
 assert.equal(saved.items.at(-1).date,'2027-01-12')
 assert.equal(saved.items.filter(i=>i.kind==='Study').length,5)
 assert.equal(saved.items.filter(i=>i.kind==='Task').length,5)
 assert.equal(saved.items[1].time,'10:10')
 assert.ok(saved.items.some(i=>i.title.includes('postacie')&&i.date==='2026-12-24'))
 assert.equal(plan('od 11 do 19',p,answer).change.items[0].time,'11:00')
 assert.equal(plan('anuluj',p,question),undefined)
})
test('no partial save on overload, changes in availability recheck the calendar',()=>{
 const p={...empty(),items:[{...blank('Event','2026-12-23'),title:'Meeting',time:'09:00',duration:90,repeat:'Daily'}]}
 const full=plan(message.replace(' a nie 12 stycznia','').replace('1 w nocy','11'),p)
 assert.ok(!full.change)
 const ready=plan('od 9 do 19',p,full)
 assert.equal(ready.change.items[0].time,'10:40')
 assert.equal(conflictCount(p,ready.change.items),0)
 assert.equal(plan('od 9 do 19',p,full,{energy:1}).change.items[0].duration,25)
})
test('no punctuation, transpositions, missing accents, a deadline correction and long lists',()=>{
 const p=empty()
 for(const day of ['jutro','jutor','jtro','jurto']){
  const long=message.replace('jutro',day).replace('pojutrze','pojutzre').replace('miedzy','meidzy').replace('a nie','poprawka').replace('dialogi','dialogi za 4 dni '+Array.from({length:14},(_,j)=>'architektura '+j+' '+'dokumentacja systemu '.repeat(3)).join(', '))
  assert.ok(long.length>1200)
  const answer=plan(long,p)
  assert.ok(answer.change,answer.text)
  const {items}=planSchema.parse(approve(p,answer.change))
  assert.ok(items.some(i=>i.title.includes('architektura 13')))
  assert.ok(items.some(i=>i.title.includes('dialogi')))
  assert.equal(items.at(-1).date,'2027-01-12')
  assert.equal(conflictCount(p,items),0)
 }
})
test('English late shifts respect midnight and a recurring commitment on the next day',()=>{
 const p={...empty(),items:[{...blank('Event','2026-12-24'),title:'Review',time:'00:00',duration:5,repeat:'Daily'}]}
 const answer=plan('Help me plan project Elm. tomorow design for 90 minutes day after tomorrow render the river the following day finish the music from 10:50pm to 1am breaks every hour for 10 minutes',p)
 assert.ok(answer.change,answer.text)
 const {items}=answer.change
 assert.deepEqual(items.map(i=>i.time),['22:50','00:15','22:50','22:50'])
 assert.equal(minutes(items[1].time)+items[1].duration,45)
 assert.equal(conflictCount(p,items),0)
})
