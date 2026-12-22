import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,empty,planSchema,minutes} from '../shared/planner.ts'
import {approve,overlaps} from '../shared/tasky.ts'
import {dayCommand,focusPlan,suggestTask} from '../shared/day.ts'
const day='2027-05-12',now=new Date(day+'T08:00')
const task=(title,duration,kind='Task')=>({...blank(kind,day),title,duration})
const easy=task('Easy reply',10),hard=task('Deep work',45,'Study')
const fixed={...task('Hidden',45,'Event'),time:'09:45',private:true}
const p={...empty(),items:[hard,easy,fixed]}
test('a tired day keeps longer breaks and leaves every fixed appointment and duration intact',()=>{
 const light=dayCommand('Trudno mi się skupić, ułóż mi dzień',p,now)
 const ambitious=dayCommand('Plan my day',{...p,items:[hard,easy]},now,{energy:9})
 assert.equal(light.change.items[0].id,easy.id)
 assert.equal(ambitious.change.items[0].id,hard.id)
 assert.equal(suggestTask(p,now,{energy:9}).item,hard)
 assert.ok(minutes(light.change.items[1].time)>=645)
 assert.equal(overlaps(p,light.change.items,day),false)
 assert.doesNotMatch(light.text,/Hidden/)
 const updated=planSchema.parse(approve(p,light.change))
 assert.deepEqual(updated.items.find(i=>i.id===fixed.id),fixed)
 assert.equal(updated.items.find(i=>i.id===hard.id).duration,45)
 assert.equal(updated.checkins,undefined)
 assert.equal(hard.time,'')
})
test('today’s deadline wins over effort and a study preference does not shift work',()=>{
 const plan={...p,memory:['Wolę się uczyć wieczorem'],projects:[{kind:'Goal',title:'Study',due:day,steps:[hard.id]}]}
 const items=focusPlan('Zaplanuj dzień',plan,now).change.items
 assert.equal(items.find(i=>i.id===hard.id).time,'17:00')
 assert.equal(items.find(i=>i.id===easy.id).time,'09:00')
 const urgent={...plan,memory:[],items:[{...hard,duration:10},easy]}
 assert.equal(suggestTask(urgent,now,{energy:1}).item.id,hard.id)
})
test('new focus sessions conserve total minutes, avoid private slots and fail as a whole',()=>{
 for(const [energy,count] of [[1,9],[5,4],[9,2]]){
  const draft=focusPlan('Zaplanuj 90 minut nauki ROS z przerwami po 7 minut',p,now,{energy})
  const items=draft.change.items
  assert.equal(items.length,count)
  assert.equal(items.reduce((n,i)=>n+i.duration,0),90)
  assert.equal(overlaps(p,items,day),false)
  assert.ok(items.every((i,n)=>i.title.startsWith('ROS · ')&&(!n||minutes(i.time)>=minutes(items[n-1].time)+items[n-1].duration+7)))
 }
 const late=new Date(day+'T20:20')
 assert.equal(focusPlan('Plan 90 minutes study ROS with breaks',p,late).change,undefined)
 const next=focusPlan('Plan 90 minutes study ROS tomorrow with breaks',p,late,{energy:1})
 assert.equal(next.change.items.length,4)
 assert.equal(next.change.items[0].date,'2027-05-13')
})
