import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,empty,planSchema,shift} from '../shared/planner.ts'
import {approve,talk} from '../shared/tasky.ts'
import {conversationalInput,dialogue} from '../shared/dialogue.ts'
const now=new Date('2026-10-04T10:00'),today='2026-10-04'
const item={...blank('Task',shift(today,1)),title:'Raport',time:'23:30'}
const p={...empty(),items:[item],lastTasks:[item.id]}
const ask=(text,plan=p,pick,draft)=>dialogue(conversationalInput(text),plan,pick,now,draft)
test('polite requests preserve names and compound commands form one draft',()=>{
 const q=conversationalInput('Hej, Tasky, czy mógłbyś mi dodać naukę ROS jutro od 14:00 do 18:00?')
 const single=talk(q,p,now)
 assert.equal(single.change.items[0].duration,240)
 const both=ask('Dodaj spacer jutro o 09:00, a potem dodaj naukę ROS jutro o 14:00 na 2 godziny')
 assert.deepEqual(both.change.items.map(i=>i.time),['09:00','14:00'])
 assert.equal(both.change.items[1].duration,120)
 assert.equal(ask('Dodaj spacer jutro o 09:00 i dodaj naukę ROS jutro o 29:00').change,undefined)
 assert.equal(p.items.length,1)
})
test('pronouns, relative corrections, time rollover and ambiguous tasks preserve identity',()=>{
 const first=ask('Przełóż to na jutro o 15:00')
 assert.equal(first.change.items[0].time,'15:00')
 assert.equal(ask('Godzinę później',p,undefined,first.change).change.items[0].time,'16:00')
 assert.equal(ask('Move it an hour later').change.items[0].date,'2026-10-06')
 assert.equal(ask('Przenieś zadanie Raport do grupy Work').change.items[0].group,'Work')
 const copy={...item,group:'Work',id:crypto.randomUUID()}
 const both={...p,items:[item,copy]}
 const which=ask('Usuń zadanie Raport',both)
 assert.equal(which.change,undefined)
 assert.equal(ask('Anuluj',both,which.pick).change,undefined)
 const selected=ask('drugie',both,which.pick)
 assert.deepEqual(approve(both,selected.change).items,[item])
 assert.equal(ask('Usuń Raport',{...p,items:[{...item,private:true}]}).change,undefined)
})
test('chat changes complete, reopen and forget only after approval',()=>{
 const complete=ask('Oznacz Raport jako wykonane')
 const next=planSchema.parse(approve(p,complete.change))
 assert.deepEqual(next.items[0].checks,[item.date])
 assert.deepEqual(approve(next,ask('Otwórz ponownie Raport',next).change).items[0].checks,[])
 assert.equal(ask('Zmień priorytet Raport na wysoki').change.items[0].priority,'High')
 const memory={...p,memory:['Kurs Pythona','Kurs ROS']}
 assert.equal(ask('Zapomnij o Kurs',memory).change,undefined)
 assert.deepEqual(approve(memory,ask('Zapomnij o ROS',memory).change).memory,['Kurs Pythona'])
 assert.equal(approve(p,ask('Włącz analizę zadań').change).learnPatterns,true)
 assert.equal(approve(p,ask('Wyłącz codzienne pytanie o samopoczucie').change).muteCheck,true)
})
