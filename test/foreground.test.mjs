import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,empty} from '../shared/planner.ts'
import {foregroundAlerts} from '../shared/reminders.ts'
const day='2026-03-19'
const at=time=>new Date(day+'T'+time).getTime()
const item={...blank('Event',day),title:'Private detail',private:true,time:'09:00',remind:true}
const plan={...empty(),items:[item]}

test('a frozen tab catches up once, up to five minutes, without disclosing private titles',()=>{
 const check=foregroundAlerts(at('08:40'))
 assert.equal(check(plan,at('08:59')).length,0)
 assert.deepEqual(check(plan,at('09:03')).map(a=>a.title),['Private reminder'])
 assert.deepEqual(check(plan,at('09:03')),[])
 check(plan,at('08:59'))
 assert.deepEqual(check(plan,at('09:00')),[])
 assert.deepEqual(foregroundAlerts(at('08:30'))(plan,at('09:06')),[])
})
test('each open workspace has an independent reminder clock and uses the latest plan',()=>{
 const a=foregroundAlerts(at('08:59')),b=foregroundAlerts(at('08:59'))
 assert.equal(a(plan,at('09:00')).length,1)
 assert.equal(b(plan,at('09:00')).length,1)
 const c=foregroundAlerts(at('08:59'))
 assert.deepEqual(c({...plan,items:[{...item,checks:[day]}]},at('09:01')),[])
})
