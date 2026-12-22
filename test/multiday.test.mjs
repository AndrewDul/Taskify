import test from 'node:test'
import assert from 'node:assert/strict'
import {dateKey,blank,empty,shift,planSchema} from '../shared/planner.ts'
import {overlaps} from '../shared/schedule.ts'
import {approve} from '../shared/tasky.ts'
import {multiDay} from '../shared/multiday.ts'
const now=new Date('2027-01-31T10:00'),today=dateKey(now),tomorrow=shift(today,1)
const task=(title,extra={})=>({...blank('Task',tomorrow),time:'11:30',title,...extra})
const plan=(...items)=>({...empty(),items})
const ask=(p,s='Nie mam czasu jutro, rozloz zadania na kolejne trzy dni')=>multiDay(s,p,now)
test('a lost day spreads whole tasks, preserving identity, project links and fixed appointments',()=>{
 const a=task('Optics',{remind:true,kind:'Study'}),b=task('Paper',{time:'14:00'}),c=task('Notes',{time:'16:00'})
 const fixed=[task('Weekly',{repeat:'Weekly'}),task('Secret',{private:true}),task('Meeting',{kind:'Event'}),task('Checked',{checks:[tomorrow]}),task('Medicine',{notes:'tabletki'}),task('Night',{kind:'Event',time:'23:00',duration:600})]
 const p={...plan(a,b,c,...fixed),projects:[{kind:'Goal',title:'Study',steps:[a.id],due:shift(tomorrow,1)}]}
 const {change}=ask(p)
 assert.equal(change.items.length,3)
 assert.deepEqual(change.items.map(i=>i.date).sort(),['2027-02-02','2027-02-03','2027-02-04'])
 assert.equal(overlaps(p,change.items,today),false)
 const saved=planSchema.parse(approve(p,change))
 assert.deepEqual(saved.items.find(i=>i.id===a.id),{...a,date:'2027-02-02',time:'09:05'})
 assert.deepEqual(saved.projects,p.projects)
 for(const old of fixed)assert.deepEqual(saved.items.find(i=>i.id===old.id),old)
 assert.equal(p.items[0].date,tomorrow)
})
test('an impossible deadline, oversized batch or uncertain range leaves the whole plan untouched',()=>{
 const a=task('Deadline'),p=plan(a,task('Other'))
 assert.equal(ask({...p,projects:[{title:'Atlas',due:tomorrow,kind:'Goal',steps:[a.id]}]}).change,undefined)
 assert.equal(ask(plan(...Array.from({length:16},(_,i)=>task('Job '+i)))).change,undefined)
 for(const s of ['Przeplanuj najbliższe 9 dni','Nie mam czasu jutro i jutro','Nie mam czasu jutro od 9 do 12','Nie przeplanuj najbliższych 5 dni'])assert.equal(ask(p,s)?.change,undefined)
 assert.equal(ask(plan(task('Long',{duration:800}))).change,undefined)
})
test('review handles overdue work, user time preferences, active work and future events',()=>{
 const a=task('Essay',{date:shift(today,-1),kind:'Study'}),b=task('Note',{time:''})
 const p={...plan(a,b,task('Now',{date:today,time:'09:45'}),task('Fixed time')),memory:['Wolę się uczyć wieczorem.']}
 for(const q of ['Przeplanuj najblizsze 3 dni','Replan the next three days']){
  const result=ask(p,q)
  assert.equal(result.change.items.length,2)
  assert.equal(result.change.items.find(i=>i.id===a.id).time,'17:00')
  assert.ok(result.change.items.every(i=>i.id===a.id||i.id===b.id))
 }
 assert.ok(ask(p,'Nie mam czasu przez dwa dni').change.items.every(i=>i.date>tomorrow))
})
