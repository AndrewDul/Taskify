import {test} from 'node:test'
import assert from 'node:assert/strict'
import {calendarItems,blank,empty,fit,ics,nextAlerts,occurs,planSchema,report,sample,shift} from '../shared/planner.ts'
import {context,decode,merge,revise,talk} from '../shared/tasky.ts'

const date='2026-12-21',now=new Date(date+'T17:00:00')
const call=(q,p=empty(),f='')=>talk(q,p,now,f)

test('a Polish morning routine needs consent and keeps a single day',()=>{
 const q='Tasky, ustaw budzik jutro o 6:15, leki o 6:30, śniadanie o 6:40, wyjście do pracy o 7:25'
 assert.equal(call(q).change,undefined)
 const p={...empty(),health:true},r=call(q,p)
 assert.equal(p.items.length,0)
 const saved=planSchema.parse(merge(p,r.change))
 assert.deepEqual(saved.items.map(i=>i.kind),['Alarm','Medication','Task','Task'])
 assert.ok(saved.items.every(i=>i.remind&&i.date===shift(date,1)))
 const list=nextAlerts(saved,+now)
 assert.equal(list.length,4)
 assert.equal(list[1].title,'Private reminder')
 assert.ok(!JSON.stringify(context(saved)).includes('leki'))
 assert.ok(!ics(saved.items[1]).includes('leki'))
 assert.deepEqual(calendarItems(saved).map(i=>i.title),['śniadanie','wyjście do pracy'])
 assert.equal(planSchema.safeParse({...saved,health:false}).success,false)
})
test('follow-up time, edit and cancellation',()=>{
 const r=call('Obudź mnie jutro')
 const next=call('06:20',empty(),r.follow)
 assert.equal(next.change.items[0].time,'06:20')
 const later=revise('jednak na 7:15',next.change,now)
 assert.equal(later.change.items[0].time,'07:15')
 assert.equal(next.change.items[0].time,'06:20')
 assert.equal(call('nie').change,undefined)
 assert.equal(call('ustaw budzik dzisiaj o 06:00').change,undefined)
})
test('daily repeats, weekdays, expiry, completed occurrences and month boundaries',()=>{
 const i={...blank('Alarm',date),title:'Wake',time:'07:00',remind:true,repeat:'Weekdays',end:'2026-12-29',checks:['2026-12-22']}
 assert.equal(occurs(i,'2026-12-26'),false)
 assert.equal(occurs(i,'2026-12-30'),false)
 assert.deepEqual(nextAlerts({...empty(),items:[i]},+now).map(row=>row.id.slice(-2)),['23','24','25','28','29'])
 assert.equal(occurs({...i,repeat:'Monthly',date:'2026-01-31'},'2026-02-28'),false)
 assert.equal(shift('2026-12-31',1),'2027-01-01')
 assert.equal(shift('2028-02-28',1),'2028-02-29')
})
test('calendar repeat, midnight rollover and intentional line break escaping',()=>{
 const i={...blank('Event',date),title:'Work, lab\nBEGIN:VEVENT',time:'23:55',remind:true,repeat:'Weekdays'}
 const data=ics(i)
 assert.equal(data.split('\r\nBEGIN:VEVENT').length,2)
 assert.match(data,/RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR/)
 assert.match(data,/DTEND:20261222T002500/)
 assert.match(data,/BEGIN:VALARM/)
})
test('high priority wins free slots and fixed appointments stay put',()=>{
 const p=sample(date)
 const tasks=fit(p,date)
 assert.equal(tasks[0].priority,'High')
 assert.ok(tasks.every(i=>i.time<'09:30'||i.time>='11:00'))
 assert.equal(p.items.find(i=>i.title==='Review the lab report').time,'')
 assert.equal(fit(p,date,570,660).length,0)
})
test('groups, shopping, study, upcoming events and memory',()=>{
 const p=empty()
 const a=call('Utwórz grupę DMU i dodaj nauka ROS jutro o 13:00, przeczytaj assessment',p)
 const updated=merge(p,a.change)
 assert.equal(updated.items.length,2)
 assert.ok(updated.items.every(i=>i.group==='DMU'))
 assert.match(call('Co mam w tym tygodniu?',updated).text,/ROS/)
 assert.equal(call('Add a study session tomorrow at 2pm').change.items[0].time,'14:00')
 assert.deepEqual(call('Dodaj do listy zakupów mleko, jajka, masło').change.items.map(i=>i.kind),Array(3).fill('Shopping'))
 const remembered=merge(p,call('Zapamiętaj że wolę rano').change)
 assert.match(call('Co pamiętasz?',remembered).text,/wolę rano/)
})
test('saving for a motorcycle across turns counts recorded spending once',()=>{
 const p=sample(date)
 let result
 for(const q of ['Zarabiam 1200, chcę kupić motor','5400','950','100'])result=call(q,p,result?.follow)
 assert.match(result.text,/36 mies/)
 assert.match(result.text,/£150\.00/)
 const saved=merge(p,result.change)
 assert.equal(report(saved,date).free,15000)
 assert.equal(report(saved,date).spent,2480)
 assert.equal(report(merge(saved,call('Wydałem 100 na zakupy',saved).change),date).free,7520)
 assert.match(call('Czy stać mnie na zakupy za 90?',saved).text,/£60\.00/)
})
test('an invalid or unsafe model request cannot create an alarm or write medical data',()=>{
 const bad=kind=>JSON.stringify({text:'Saved',items:[{...blank(kind,'2028-01-01'),title:'Hello'}]})
 for(const kind of ['Alarm','Medication','Expense','Goal'])assert.throws(()=>decode(bad(kind)))
 assert.throws(()=>decode('no json'))
 assert.equal(call('Ile tabletek mam brać?',{...empty(),health:true}).change,undefined)
 assert.equal(call('Zapamiętaj hasło secret').change,undefined)
})
test('study plans use saved preferences, avoid appointments and finish before a deadline',()=>{
 const p={...sample(date),memory:['Wolę naukę wieczorem']}
 const first=call('Zaplanuj naukę ROS po 45 min do assessmentu',p)
 const second=call('2026-12-24',p,first.follow)
 assert.equal(second.change.items.length,3)
 assert.ok(second.change.items.every(i=>i.group==='ROS'&&i.time>='17:00'&&i.date<'2026-12-24'&&i.remind))
 assert.equal(second.change.items[0].time,'17:05')
 planSchema.parse(merge(p,second.change))
})
test('model context excludes obvious private details',()=>{
 const p={...empty(),memory:['Moje hasło test','moja pensja','Pracuję wieczorem']}
 assert.deepEqual(context(p).preferences,['Pracuję wieczorem'])
 assert.throws(()=>decode('{"text":"I have saved your plan"}'))
})
test('calendar rejects impossible dates and times',()=>{
 const p={...empty(),items:[{...blank('Task','2027-02-29'),title:'Test'}]}
 assert.ok(!planSchema.safeParse(p).success)
 assert.throws(()=>planSchema.parse({...p,items:[{...p.items[0],date,time:'25:00'}]}))
})
