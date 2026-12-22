import test from 'node:test'
import assert from 'node:assert/strict'
import {dateKey,shift,empty,blank,planSchema} from '../shared/planner.ts'
import {signals,promptLine,personal,guidance,learningReport} from '../shared/guidance.ts'
import {approve,overlaps} from '../shared/tasky.ts'
import {overview,dayCommand} from '../shared/day.ts'
import {sessionLength,setLearning} from '../shared/memory.ts'

const now=new Date('2026-03-16T08:00'),today=dateKey(now)
const task=(name,patch={})=>({...blank('Task',today),title:name,...patch})
const overdue=task('Report',{date:shift(today,-1)})
const fixed=task('Appointment',{kind:'Event',time:'08:00',duration:120,private:true})
const p={...empty(),items:[overdue,fixed,task('Lab',{duration:700}),task('Private',{private:true,date:shift(today,-1)})]}
test('briefing counts actual gaps with breaks and journeys, even after the planning day',()=>{
 const event=task('Out',{kind:'Event',time:'12:00',duration:60,journey:{out:[15],back:[25]}})
 const plan={...empty(),rest:10,items:[event,task('Review',{duration:25})]}
 assert.equal(overview(plan,now).free,660)
 assert.equal(signals(plan,now,true).free,659)
 const night=new Date(today+'T21:30')
 assert.equal(overview(plan,night).free,150)
 assert.match(dayCommand('Podsumuj dzien',plan,night).text,/150 min wolnych do północy/)
 assert.match(promptLine(plan,night,false),/Unfinished today.*25 min/)
 assert.equal(signals(plan,night,false).free,0)
})
test('warning respects overnight and fixed hours, changes require review and can be silenced',()=>{
 const info=signals(p,now,true)
 assert.equal(info.free,660)
 assert.match(info.warnings.join(' '),/Zaległe zadania · 1.*brakuje 40/)
 const suggestion=guidance(p,now,true)
 assert.equal(suggestion.change.items[0].time,'10:05')
 assert.equal(suggestion.change.items[1].date,shift(today,1))
 assert.ok(!overlaps(p,suggestion.change.items,today))
 assert.doesNotMatch(JSON.stringify(suggestion),/Private|Appointment/)
 assert.equal(overdue.date,shift(today,-1))
 const muted=planSchema.parse(approve(p,personal('Wycisz sugestie na tydzień',p,undefined,now).change))
 assert.equal(promptLine(muted,now,true),undefined)
 assert.ok(promptLine(muted,new Date('2026-03-23T09:00'),true))
 assert.equal(promptLine(approve(p,personal('Wyłącz podpowiedzi',p).change),now,true),undefined)
})
test('a step planned after a deadline is brought forward and never pushed beyond it',()=>{
 const item=task('Slides',{date:shift(today,4)})
 const plan={...empty(),projects:[{title:'Demo',kind:'Goal',due:shift(today,1),steps:[item.id]}],items:[item]}
 assert.match(promptLine(plan,now,true),/Demo/)
 assert.equal(guidance(plan,now,false).change.items[0].date,today)
 const old={...plan,projects:[{...plan.projects[0],due:shift(today,-1)}]}
 assert.equal(guidance(old,now,true).change,undefined)
})
test('learning uses consenting history and asks before saving a measured subject preference',()=>{
 const items=[1,2,3,4].map(n=>{const date=shift(today,-n);return task('Nauka ROS',{date,checks:[date],kind:'Study',duration:60,pattern:{actual:20,moved:2}})})
 const plan={...empty(),items,learnPatterns:true}
 const report=learningReport(plan,today,true)
 assert.match(report.text,/4 \/ 4.*\n.*0 \/ 0/)
 assert.equal(report.change.memory,'Sesje · ROS · 20 min')
 assert.equal(sessionLength(approve(plan,report.change),'ROS'),20)
 assert.equal(learningReport(approve(plan,report.change),today,true).change,undefined)
 assert.equal(learningReport(setLearning(plan,false),today,true).change,undefined)
})
test('support follows the chosen pace, does not retain a complaint and respects refusal',()=>{
 const first=personal('Słuchaj, wszystko mnie przerasta',p)
 const second=personal('Pogadajmy',p,first.support)
 assert.match(second.text,/najtrudniejsze/)
 const next=personal('Boję się, że nie zdążę na termin',p,second.support)
 assert.match(next.text,/Presja/)
 assert.equal(next.change,undefined)
 assert.match(personal('Mały krok',p,next.support,now).text,/Report · 10 min/)
 assert.equal(personal('Nie teraz',p,next.support).support,undefined)
 assert.equal(personal('I am not overwhelmed',p),undefined)
 assert.equal(personal('Dodaj zadanie spacer jutro',p,next.support),undefined)
})
