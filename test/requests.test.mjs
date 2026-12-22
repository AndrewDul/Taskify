import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,planSchema} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {conversationalInput} from '../shared/dialogue.ts'
import {calendarTurn,requestTurn} from '../shared/requests.ts'
const p=empty(),now=new Date('2027-05-08T10:00')
const ask=(raw,draft,pending)=>requestTurn(conversationalInput(raw),p,now,draft,pending)
test('follow-up questions change the day or find the next gap without copying the calendar',()=>{
 const plan=approve(p,ask('Jutro muszę zrobić raport o 9, potem spacer o 13').change)
 const first=calendarTurn('Co dalej?',plan,undefined,now)
 assert.match(first.text,/raport/)
 assert.match(calendarTurn('A potem?',plan,first.thread,now).text,/spacer/)
 const gap=calendarTurn('Kiedy mam 45 minut?',plan,undefined,now)
 const more=calendarTurn('A jutro?',plan,gap.thread,now)
 assert.match(more.text,/08:00.*45 min/)
 assert.match(calendarTurn('A później?',plan,more.thread,now).text,/09:30/)
 assert.equal(calendarTurn('A jutro?',plan,undefined,now),undefined)
})
const long='Słuchaj, mam trochę chaosu, jutro muszę zrobić raport o 9, potem pouczyć się ROS od 11 do 13, a potem przypomnij mi o spacerze o 15'
test('a spoken list inherits its day and keeps each reminder and time range separate',()=>{
 const draft=ask(long).change
 assert.deepEqual(draft.items.map(i=>[i.title,i.time,i.duration,i.remind]),[['raport','09:00',30,false],['Nauka ROS','11:00',120,false],['spacerze','15:00',30,true]])
 assert.ok(draft.items.every(i=>i.date==='2027-05-09'))
 assert.equal(p.items.length,0)
 const next=ask('Pierwsze na 8:30, drugie na 12:00',draft).change
 assert.deepEqual(next.items.map(i=>i.time),['08:30','12:00','15:00'])
 assert.deepEqual(next.items.map(i=>i.id),draft.items.map(i=>i.id))
 assert.deepEqual(ask('Drugie na 15:00',next).change,next)
 assert.deepEqual(ask('Drugie na 25:00',next).change,next)
 const more=ask('I jeszcze rower o 17:00',next).change
 const edited=ask('Rower na 18:00',more).change
 assert.equal(edited.items[3].time,'18:00')
 const fewer=ask('Pomiń trzecie',edited).change
 assert.deepEqual(planSchema.parse(approve(p,fewer)).items.map(i=>i.time),['08:30','12:00','18:00'])
})
test('date and time can come before the verb in a spoken list',()=>{
 const rows=ask('Jutro o 13 mam spotkanie z Adamem, potem trening o 15').change.items
 assert.deepEqual(rows.map(i=>[i.title,i.time]),[['spotkanie z Adamem','13:00'],['trening','15:00']])
 assert.ok(rows.every(i=>i.date==='2027-05-09'))
})
test('an alternative or incomplete reminder pauses the whole request, even across an invalid reply',()=>{
 const first=ask('Jutro muszę napisać raport o 13 albo 14, potem przypomnij mi o spacerze')
 assert.deepEqual(first.choices,['13','14'])
 assert.equal(first.change,undefined)
 const second=ask('drugie',undefined,first.missing)
 assert.ok(second.missing)
 assert.equal(second.change,undefined)
 const invalid=ask('25:99',undefined,second.missing)
 assert.equal(invalid.missing,second.missing)
 assert.equal(ask('anuluj',undefined,invalid.missing).change,undefined)
 const result=ask('o 16:30',undefined,second.missing)
 assert.deepEqual(result.change.items.map(i=>i.time),['14:00','16:30'])
 assert.equal(result.change.items[1].remind,true)
})
test('a mixed request offers the fact separately and allows removing it before saving',()=>{
 const both=ask('Dodaj raport jutro o 11 i zapamiętaj, że wolę pracować rano')
 assert.equal(both.change.memory,'wolę pracować rano')
 assert.deepEqual(approve(p,ask('Tylko zadania',both.change).change).memory,[])
 assert.deepEqual(approve(p,both.change).memory,['wolę pracować rano'])
 assert.equal(ask('Dodaj spacer jutro o 15 i zapamiętaj moje hasło')?.change,undefined)
})
test('spoken durations and same-message corrections preserve numbers in titles',()=>{
 const items=ask('I need to study ROS 2 tomorrow at 10 for an hour and then call Sam at 12').change.items
 assert.deepEqual(items.map(i=>[i.title,i.duration]),[['study ROS 2',60],['call Sam',30]])
 assert.equal(ask('Dodaj spacer jutro o 14, nie, jednak o 16').change.items[0].time,'16:00')
 assert.equal(ask('Jutro muszę pouczyć się ROS przez półtorej godziny').change.items[0].duration,90)
 assert.equal(ask('Jutro muszę napisać raport o 11, potem spotkanie o 29:00').change,undefined)
})
