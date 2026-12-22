import {test} from 'node:test'
import assert from 'node:assert/strict'
import {empty,calendarItems,planSchema,nextAlerts,sample} from '../shared/planner.ts'
import {merge,talk,context} from '../shared/tasky.ts'
import {preferredTime,profileName,projectProgress,sensitiveText} from '../shared/memory.ts'

const now=new Date('2026-12-21T08:00:00')
function chat(p,...lines){
 let step
 for(const line of lines)step=talk(line,p,now,step?.follow,step?.dialog)
 return step
}
test('a trip starts with permission, then only asks for missing details',()=>{
 const p=empty()
 const intro='W przyszłym miesiącu wybieram się do Warszawy'
 assert.equal(chat(p,intro).dialog.stage,'offer')
 assert.equal(chat(p,intro,'Nie teraz').change,undefined)
 assert.equal(chat(p,intro,'Tak').dialog.stage,'date')
 assert.equal(chat(p,intro,'Tak','31 lutego').dialog.stage,'date')
 const draft=chat(p,intro,'Tak','15 stycznia','Pociągiem')
 assert.deepEqual(p,empty())
 assert.equal(draft.change.project.due,'2027-01-15')
 assert.equal(draft.change.project.title,'Wyjazd · Warszawy')
 assert.match(draft.change.items[0].title,/pociąg/)
 assert.ok(draft.change.items.every(i=>i.group==='Wyjazd · Warszawy'&&i.date>='2026-12-21'&&i.date<'2027-01-15'))
 const plan=planSchema.parse(merge(p,draft.change))
 assert.match(chat(plan,'O czym rozmawialiśmy?').text,/Warszawy.*2027-01-15/)
 assert.equal(chat(plan,intro,'Tak','15 stycznia','Pociągiem').change,undefined)
 assert.equal(projectProgress(plan,plan.projects[0]).total,4)
})
test('English travel questions use the destination and date already given',()=>{
 const p=empty()
 assert.equal(chat(p,'I am planning a trip','Yes').dialog.stage,'place')
 const r=chat(p,'I am flying to Paris on 2027-02-10','Yes')
 assert.equal(r.change.project.title,'Trip · Paris')
 assert.match(r.change.items[0].title,/flight/)
 assert.equal(chat(p,'I am planning a trip','No thanks').dialog,undefined)
})
test('approved preferences survive a fresh conversation, and a correction replaces the old preference',()=>{
 const p=empty()
 const name=chat(p,'Mam na imię Ola')
 assert.equal(p.memory.length,0)
 const named=merge(p,name.change)
 assert.equal(profileName(named.memory),'Ola')
 const saved=merge(named,chat(named,'Wolę uczyć się wieczorem').change)
 assert.match(chat(saved,'Co o mnie pamiętasz?').text,/wieczorem/)
 const sessions=chat(saved,'Zaplanuj naukę ROS po 45 min do 2026-12-24')
 assert.ok(sessions.change.items.every(i=>i.time>='17:00'))
 const corrected=merge(saved,chat(saved,'Wolę uczyć się rano').change)
 assert.equal(preferredTime(corrected.memory),'morning')
 assert.equal(corrected.memory.length,2)
 assert.ok(!JSON.stringify(context(corrected,'plan')).includes('Ola'))
 assert.equal(chat(corrected,'Zapamiętaj moje hasło: test').change,undefined)
})
test('goals create linked tasks with deadlines and track the next unfinished step',()=>{
 const p=empty()
 const draft=chat(p,'Chcę skończyć portfolio do 2027-01-12','Tak','Makieta, Kod, Publikacja')
 assert.equal(draft.change.items.length,3)
 const saved=planSchema.parse(merge(p,draft.change))
 assert.equal(saved.items.at(-1).date,'2027-01-12')
 assert.equal(saved.items[0].priority,'High')
 saved.items[0].checks.push(saved.items[0].date)
 assert.match(chat(saved,'Jakie mam cele?').text,/1\/3\nNastępny krok — Kod/)
 assert.match(chat(saved,'What are my goals?').text,/Next step — Kod/)
 assert.equal(chat(saved,'Teach me calculus').dialog.topic,'study')
})
test('private routines are optional and never contain symptoms, model context or calendar copies',()=>{
 const p=empty()
 const statement='Ostatnio bardzo źle śpię'
 assert.equal(chat(p,statement).dialog.stage,'offer')
 assert.equal(chat(p,statement,'Nie').change,undefined)
 const draft=chat(p,statement,'Tak','Wieczorne wyciszenie','21:30')
 assert.deepEqual(p,empty())
 const plan=planSchema.parse(merge(p,draft.change))
 assert.equal(plan.items[0].private,true)
 assert.equal(plan.items[0].end,'2026-12-27')
 assert.ok(!JSON.stringify(plan).includes(statement))
 assert.deepEqual(plan.memory,[])
 assert.deepEqual(calendarItems(plan),[])
 assert.equal(nextAlerts(plan,+now).length,7)
 assert.equal(nextAlerts(plan,+now)[0].title,'Private reminder')
 assert.doesNotMatch(JSON.stringify(context(plan)),/Wellbeing|wyciszenie/)
 assert.ok(sensitiveText(statement))
 assert.equal(chat(plan,statement,'Tak','Przerwa na oddech','21:30').dialog.stage,'time')
 assert.equal(chat(p,'I am stressed','Yes','Arrange an appointment','10:30').change.items[0].kind,'Task')
})
test('backlog support asks before moving tasks and preserves fixed appointments',()=>{
 const plan=sample('2026-12-21')
 const result=chat(plan,'Mam za dużo na głowie','Tak')
 assert.ok(result.change.items.length>0)
 assert.equal(result.change.items[0].priority,'High')
 assert.ok(result.change.items.every(i=>i.time<'09:30'||i.time>='11:00'))
 assert.equal(plan.items.find(i=>i.title==='Review the lab report').time,'')
})
