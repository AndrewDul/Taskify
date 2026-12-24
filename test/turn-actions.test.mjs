import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,dateKey,empty,shift} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {decodeTurn} from '../server/brain.mjs'

const now=new Date('2031-02-03T05:30')
const day=dateKey(now),next=shift(day,1)
const decode=(p,...actions)=>decodeTurn(['OK',...actions],p,now)
const targets=r=>r.views.map(v=>v.mode+':'+v.target)

test('closing a module and changing the theme both reach the interface in either order',()=>{
 assert.deepEqual(targets(decode(empty(),['open','Chat'],['theme','light'])),['page:Tasky','theme:pearl'])
 assert.deepEqual(targets(decode(empty(),['theme','light'],['open','Chat'])),['theme:pearl','page:Tasky'])
 assert.deepEqual(targets(decode(empty(),['open','Finance'],['theme','dark'])),['page:Finance','theme:dark'])
 assert.deepEqual(targets(decode(empty(),['timer','start',20],['open','Chat'])),['timer:start','page:Tasky'])
})

test('a stray return to chat never hides a requested module, and one action keeps the old shape',()=>{
 const stray=decode(empty(),['open','Study'],['open','Chat'])
 assert.deepEqual(targets(stray),['page:Study'])
 assert.equal(stray.view.target,'Study')
 assert.deepEqual(targets(decode(empty(),['open','Chat'],['open','Study'])),['page:Study'])
 assert.deepEqual(targets(decode(empty(),['open','Goals'],['theme','dark'],['open','Chat'])),['page:Goals','theme:dark'])
 const single=decode(empty(),['theme','dark'])
 assert.deepEqual(single.view,single.views[0])
 assert.deepEqual(targets(decode(empty(),['theme','dark'],['theme','dark'])),['theme:dark'])
})

test('an invalid or contradictory step rejects the whole sequence before anything runs',()=>{
 for(const actions of [
  [['theme','light'],['theme','dark']],
  [['timer','start',20],['timer','pause']],
  [['theme','light'],['open','Nowhere']],
  [['open','Chat'],['theme','purple']],
  [['theme','light'],['script','alert(1)']],
  [['screen'],['theme','light']],
  [['theme','light'],['Task','Sketch','2031-02-31']]
 ])assert.throws(()=>decode(empty(),...actions),JSON.stringify(actions))
})

test('a draft and several interface steps stay together in one reply',()=>{
 const p=empty()
 const r=decode(p,['Task','Sketch',next,'10:00',30],['open','Calendar',next,'Day'],['theme','light'])
 assert.equal(r.change.items.length,1)
 assert.deepEqual(targets(r),['calendar:'+next,'theme:pearl'])
 assert.equal(p.items.length,0)
})

test('compatible changes combine into one reviewed proposal',()=>{
 const p=empty()
 p.items.push({...blank('Task',day),title:'Report',time:'10:00'},{...blank('Task',day),title:'Laundry',time:'12:00'})
 p.memory.push('Mój egzamin jest 29 stycznia')
 const group=decode(p,['group','Robotics'],['Study','Kinematics',next,'09:00',60,'Robotics'])
 const saved=approve(p,group.change)
 assert.ok(saved.groups.includes('Robotics'))
 assert.equal(saved.items.find(i=>i.title==='Kinematics').group,'Robotics')
 const moves=approve(p,decode(p,['move','Report',next],['move','Laundry',next,'15:00']).change)
 assert.deepEqual(moves.items.map(i=>[i.title,i.date,i.time]).sort(),[['Laundry',next,'15:00'],['Report',next,'10:00']])
 const money=approve(p,decode(p,['budget',1200],['reserve',100],['Goal','Bike',null,null,null,null,580]).change)
 assert.deepEqual(Object.values(money.budgets)[0],{income:120000,costs:0,reserve:10000,estimate:0})
 assert.equal(money.items.at(-1).value,58000)
 const fact=approve(p,decode(p,['forget','Mój egzamin jest 29 stycznia'],['remember','Mój egzamin jest 3 lutego']).change)
 assert.deepEqual(fact.memory,['Mój egzamin jest 3 lutego'])
 const removed=approve(p,decode(p,['remove','Report'],['remove','Laundry']).change)
 assert.equal(removed.items.length,0)
 const cleared=approve(p,decode(p,['removeDay',day],['Task','Rest',day,'18:00',30]).change)
 assert.deepEqual(cleared.items.map(i=>i.title),['Rest'])
 assert.equal(p.items.length,2)
})

test('conflicting values for the same field are refused',()=>{
 assert.throws(()=>decode(empty(),['budget',1200],['budget',600]))
 assert.throws(()=>decode(empty(),['reserve',10],['reserve',20]))
})
