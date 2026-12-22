import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,done,empty,fit,freeSlots,listDate,nextAlerts,onDay,planSchema,removeItem,shift} from '../shared/planner.ts'
import {conflictCount,itemIssue,overlaps,planIssue} from '../shared/schedule.ts'
import {observeChanges,patterns,projectProgress,recall} from '../shared/memory.ts'
import {overview,replan,suggestTask} from '../shared/day.ts'
import {merge} from '../shared/tasky.ts'

const day='2027-02-01',now=new Date(day+'T08:00')
const at=(time,extra={})=>({...blank('Study',day),title:'Workshop',time,...extra})
const plan=(...items)=>({...empty(),items})

test('date corrections preserve one completion, actual minutes and project progress until reopened',()=>{
 const item=at('12:00',{checks:[day],pattern:{checked:'evening',actual:270},remind:true})
 const project={kind:'Goal',title:'Robot',steps:[item.id],due:shift(day,7)}
 const p={...plan(item),projects:[project],lastTasks:[item.id],learnPatterns:true}
 const date=shift(day,1)
 const updated=planSchema.parse(observeChanges(p,merge(p,{items:[{...item,date}]}),now))
 const [moved]=onDay(updated,date)
 assert.deepEqual(moved.checks,[date])
 assert.deepEqual(item.checks,[day])
 assert.deepEqual(moved.pattern,item.pattern)
 assert.equal(patterns(updated,date).samples,1)
 assert.equal(projectProgress(updated,project).completed,1)
 assert.match(recall(updated,false),/2027-02-02 · 12:00 · ✓/)
 assert.deepEqual(onDay(updated,day),[])
 assert.deepEqual(nextAlerts(updated,+now),[])
 const reopened=observeChanges(updated,planWithChecks(updated,[]),now)
 assert.equal(reopened.items[0].pattern,undefined)
 assert.equal(nextAlerts(reopened,+now).length,1)
 const off=observeChanges(plan(item),plan({...item,date}))
 assert.ok(done(off.items[0],date))
})
function planWithChecks(p,checks){return {...p,items:p.items.map(i=>({...i,checks}))}}

test('removing linked items keeps the project and recorded purchase without dangling links',()=>{
 const task=at('10:00'),shopping={...blank('Shopping',day),title:'Cable'}
 const expense={...blank('Expense',day),title:'Cable',value:1200,purchase:shopping.id}
 const project={kind:'Goal',title:'Workshop',due:day,steps:[task.id]}
 const p={...plan(task,shopping,expense),lastTasks:[task.id],projects:[project]}
 const saved=planSchema.parse(removeItem(removeItem(p,task.id),shopping.id))
 assert.deepEqual(saved.projects,[{...project,steps:[]}])
 assert.deepEqual(saved.lastTasks,[])
 assert.equal(saved.items[0].value,1200)
 assert.equal(saved.items[0].purchase,undefined)
 assert.equal(p.projects[0].steps[0],task.id)
 assert.equal(p.items[2].purchase,shopping.id)
})

test('day planning, rescheduling and study use the same overnight and touching boundaries',()=>{
 const night=at('23:00',{private:true,date:shift(day,-1),duration:720})
 const task=at('')
 const p=plan(night,task)
 assert.equal(overview(p,now).next,night)
 assert.equal(suggestTask(p,now).minutes,0)
 assert.equal(fit(p,day)[0].time,'11:00')
 assert.equal(freeSlots(p,day,540,1260,30,1,0)[0],'11:00')
 assert.equal(replan(p,now).change.items[0].time,'11:05')
 assert.equal(overlaps(p,[at('11:00')]),false)
 assert.equal(overlaps(p,[at('10:59')]),true)
 assert.equal(overlaps(plan(at('11:00')),[night]),false)
 assert.equal(overlaps(plan(at('10:59')),[night]),true)
})

test('conflict checks are symmetric across weeks, series, replacements and private entries',()=>{
 const series=at('14:00',{repeat:'Weekly',duration:270})
 const date=shift(day,7)
 const first=at('14:30',{date}),second=at('18:29',{date,private:true})
 assert.equal(conflictCount(plan(first,second),[series],day),2)
 assert.equal(conflictCount(plan(series),[first,second],day),2)
 assert.equal(conflictCount(plan(series),[series],day),0)
 assert.equal(overlaps(plan(first),[{...series,end:shift(date,-1)}],day),false)
 assert.equal(overlaps(plan(first),[{...series,checks:[date]}],day),false)
 assert.equal(overlaps(plan(),[first,series],day),true)
 const monthly=at('15:00',{date:shift(day,1),repeat:'Monthly'})
 const friday=at('15:00',{date:shift(day,4),repeat:'Weekly'})
 assert.ok(overlaps(plan(monthly),[friday],day))
 assert.ok(overlaps(plan(friday),[monthly],day))
 assert.equal(listDate(series,shift(day,1)),date)
 assert.equal(listDate({...series,end:day},shift(day,1)),'')
 assert.equal(listDate({...monthly,date:'2027-01-31'},day),'2027-03-31')
})

test('expired alerts cannot be introduced by edits and do not block other saves',()=>{
 const past=at('07:00',{remind:true}),future=at('09:00',{remind:true})
 assert.match(itemIssue(past,undefined,now),/future/)
 assert.match(itemIssue({...future,kind:'Alarm',remind:false},undefined,now),/Enable/)
 assert.equal(planIssue(plan(past),plan({...past,title:'History'},future),now),'')
 assert.ok(planIssue(plan(future),plan({...future,date:shift(day,-1)}),now))
 assert.equal(itemIssue({...past,repeat:'Weekly'},undefined,now),'')
 assert.ok(itemIssue({...past,repeat:'Weekly',end:day},undefined,now))
 assert.equal(itemIssue({...past,remind:false},undefined,now),'')
 assert.equal(itemIssue({...past,checks:[day]},undefined,now),'')
})

test('simultaneous alerts keep distinct identities, private titles and a strict time window',()=>{
 const items=Array.from({length:15},(_,n)=>at('08:01',{title:'Event '+n,remind:true,private:true}))
 const p=plan(...items,at('08:02',{remind:true}))
 const alerts=nextAlerts(p,+now,Infinity,+now+60000)
 assert.equal(new Set(alerts.map(a=>a.id)).size,15)
 assert.ok(alerts.every(a=>a.title==='Private reminder'))
 assert.equal(nextAlerts(p,+now+60000,1)[0].title,'Workshop')
})
