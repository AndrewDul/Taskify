import assert from 'node:assert/strict'
import test from 'node:test'
import {billDraft,editBill,goalMatches,pounds,transfer} from '../shared/finance.ts'
import {blank,empty,planSchema,report,setBudget,removeItem,nextAlerts} from '../shared/planner.ts'
import {planIssue} from '../shared/schedule.ts'
const jan='2025-01-31',feb='2025-02-28',mar='2025-03-31'
test('budget changes start in the selected month and savings are transfers, not purchases',()=>{
 const base={...empty(),income:120000,reserve:10000}
 const p=setBudget(setBudget(base,mar,{income:80000}),feb,{income:100000})
 const goal={...blank('Goal',mar),title:'Lab',value:55000,saved:500}
 const item=transfer(transfer(goal,pounds('£50.10'),feb),-1000,mar)
 const saved=planSchema.parse({...p,items:[item]})
 assert.equal(report(saved,jan).free,110000)
 assert.equal(report(saved,feb).free,84990)
 assert.equal(report(saved,mar).free,71000)
 assert.equal(report(saved,mar).spent,0)
 assert.equal(item.saved,4510)
 assert.throws(()=>transfer(item,-4511))
 assert.equal(pounds('0.005'),0)
 assert.equal(pounds('40 zł'),0)
})
test('a detached payment is counted once and future price changes retain a monthly anchor',()=>{
 const old={...blank('Expense',jan),bill:true,title:'Rent',repeat:'Monthly',value:5000,checks:[jan]}
 const p={...empty(),items:[old]}
 const paid=editBill(p,old,jan,'once',{...billDraft(old,jan,'once'),date:'2025-01-30',value:5100})
 assert.equal(report(paid,jan).unpaid,0)
 assert.equal(report(paid,jan).billed,5100)
 assert.equal(report(paid,feb).billed,5000)
 assert.throws(()=>editBill(p,old,jan,'future'))
 const later=planSchema.parse(editBill(p,old,feb,'future',{...billDraft(old,feb,'future'),value:6000}))
 assert.equal(planIssue(p,later),'')
 assert.equal(report(later,jan).billed,5000)
 assert.equal(report(later,feb).billed,6000)
 assert.equal(report(later,mar).bills[0].date,mar)
 assert.equal(report(editBill(p,old,mar,'once'),mar).billed,0)
})
test('goals suggest related public tasks across groups and retain only approved links',()=>{
 const goal={...blank('Goal',mar),title:'Finish ROS',objective:true,time:'09:00',remind:true}
 const task={...blank('Study',jan,'University'),title:'ROS lab'}
 const secret={...blank('Task',feb),title:'ROS notes',private:true}
 const p={...empty(),items:[goal,task,secret]}
 assert.deepEqual(goalMatches(p,goal),[task])
 assert.equal(goal.links,undefined)
 const linked=planSchema.parse({...p,items:[{...goal,links:[task.id]},task]})
 assert.deepEqual(removeItem(linked,task.id).items[0].links,[])
 assert.equal(nextAlerts(linked,+new Date(mar+'T08:00'))[0].title,goal.title)
})
