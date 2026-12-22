import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,blank,planSchema,removeItem,dateKey,shift,minutes,freeSlots} from '../shared/planner.ts'
import {planIssue} from '../shared/schedule.ts'
import {constraints} from '../shared/constraints.ts'
import {approve} from '../shared/tasky.ts'
import {balancedDay,suggestTask} from '../shared/day.ts'
import {multiDay} from '../shared/multiday.ts'
import {initiative,guidance} from '../shared/guidance.ts'

const now=new Date('2026-03-19T07:00'),today=dateKey(now)
const first={...blank('Task',today),title:'Szkic',priority:'Low',duration:30}
const last={...blank('Task',today),title:'Druk',priority:'High',duration:30}
const meeting={...blank('Event',today),time:'08:10',title:'Meeting',duration:40}
const base={...empty(),items:[last,first,meeting]}
const rule=(p,s)=>planSchema.parse(approve(p,constraints(s,p).change))
const p=rule(rule(rule(base,'Najpierw Szkic, potem Druk'),'Dojazd na spotkania zajmuje mi 20 minut'),'Zostaw 10 minut przerwy między zadaniami')
test('daily and multi-day scheduling preserve precedence, travel and low energy breaks',()=>{
 assert.equal(p.items[0].after,first.id)
 assert.equal(p.travel,20)
 assert.equal(p.rest,10)
 for(const reply of [balancedDay(p,now,today,true,{energy:1}),multiDay('Rozloz zadania na dwa dni',p,now,{energy:1})]){
  const [a,b]=reply.change.items
  assert.equal(a.id,first.id)
  assert.equal(b.id,last.id)
  assert.ok(a.time>='09:25')
  assert.ok(b.date>a.date||minutes(b.time)>=minutes(a.time)+45)
  assert.equal(planIssue(p,approve(p,reply.change),now),'')
 }
 assert.equal(suggestTask(p,new Date(today+'T10:00')).item.id,first.id)
 assert.deepEqual(freeSlots(p,today,431,480,30,1,0),[])
 assert.equal(rule(p,'Allow 0 minutes travel to meetings').travel,0)
 assert.equal(rule(p,'Remove dependency for Druk').items[0].after,undefined)
})
test('invalid, hidden and ambiguous dependencies are rejected, deleting a prerequisite releases the task',()=>{
 assert.ok(!constraints('Szkic depends on Druk',p).change)
 assert.ok(!constraints('Druk zależy od Szkic',{...p,items:[last,{...first,private:true}]}).change)
 assert.ok(!constraints('Druk zależy od Szkic',{...p,items:[...p.items,{...first,id:crypto.randomUUID()}]}).change)
 assert.equal(planSchema.safeParse({...p,items:[p.items[0],{...first,after:last.id}]}).success,false)
 assert.equal(removeItem(p,first.id).items[0].after,undefined)
 const conflict={...p,items:[{...first,time:'10:00'},{...p.items[0],time:'10:35'}]}
 assert.match(planIssue(p,conflict),/order/)
 assert.ok(!multiDay('Replan the next two days',{...p,items:[p.items[0],{...first,date:shift(today,3)}]},now).change)
})
test('an offer waits for permission and a free moment, with no names or automatic changes',()=>{
 const day=new Date(today+'T11:00')
 const late={...first,date:shift(today,-1)}
 const state={...p,items:[meeting,late],suggestions:'on'}
 assert.match(initiative(state,day,true),/Zaległe zadania · 1/)
 assert.doesNotMatch(initiative(state,day,false),/Szkic/)
 assert.ok(guidance(state,day,false).change)
 assert.equal(late.date,shift(today,-1))
 for(const time of ['07:59','08:30','09:00','21:01'])assert.equal(initiative(state,new Date(today+'T'+time),true),undefined)
 for(const opt of [{suggestions:'off'},{suggestions:undefined},{snoozeUntil:shift(today,1)},{items:[{...late,private:true}]},{items:[{...late,checks:[late.date]}]}])
  assert.equal(initiative({...state,...opt},day,true),undefined)
})
test('measured outward and return times follow an event and reject outliers through the median',()=>{
 let plan=rule(base,'Dojazd na spotkania zajmuje mi 10 minut')
 for(const n of [20,22,95])plan=rule(plan,'Dojazd na Meeting zajął mi '+n+' minut')
 plan=rule(plan,'Return from Meeting took 40 minutes')
 assert.match(constraints('Ile trwa dojazd na Meeting?',plan).text,/22 min.*40 min/)
 assert.deepEqual(freeSlots(plan,today,470,650,30,1,0),['09:30'])
 const cleared=rule(plan,'Usun pomiary dojazdu na Meeting')
 assert.deepEqual(freeSlots(cleared,today,470,650,30,1,0),['09:00'])
 assert.equal(constraints('Travel to Meeting took 999 minutes',plan).change,undefined)
 assert.equal(constraints('Travel to Meeting took 30 minutes',{...plan,items:[{...meeting,private:true}]}).change,undefined)
})
test('a short urgent task can yield the only long slot to another task',()=>{
 const block=(date,time,duration)=>({...blank('Event',date),time,duration,title:'Booking'})
 const tomorrow=shift(today,1)
 const plan={...empty(),items:[{...last,duration:30},{...first,duration:90},block(today,'09:35',685),block(tomorrow,'08:35',745)]}
 const result=multiDay('Replan the next two days',plan,now)
 assert.deepEqual(result.change.items.map(i=>i.date),[tomorrow,today])
 assert.equal(plan.items[0].time,'')
})
