import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,dateKey,empty,planSchema,report,setBudget} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {financeTotals} from '../shared/finance.ts'
import {combineDraft} from '../shared/draft.ts'
import {decodeTurn,turnInput} from '../server/brain.mjs'
import {readData} from '../server/context.mjs'

const now=new Date('2031-02-10T09:00'),day=dateKey(now)
const decode=(p,actions,draft=[])=>decodeTurn(['OK',...actions],p,now,day,true,draft)
const save=(p,...actions)=>planSchema.parse(JSON.parse(JSON.stringify(approve(p,decode(p,actions).change))))
function month(){
 let p=setBudget(empty(),day,{income:120000,costs:30000,reserve:10000,estimate:0})
 p={...p,items:[
  {...blank('Expense','2031-02-03'),title:'Zakupy spożywcze',value:2480},{...blank('Expense','2031-01-30'),title:'Stary miesiąc',value:99900},
  {...blank('Expense','2031-02-05','Home'),title:'Prąd',value:6000,bill:true,repeat:'Monthly',checks:['2031-02-05']},
  {...blank('Expense','2031-02-20','Home'),title:'Internet',value:3000,bill:true,repeat:'Monthly'},
  {...blank('Goal','2031-12-31'),title:'Rower',value:58000,saved:10000}]}
 return p
}

test('totals match Finance and count every cost once',()=>{
 const p=month(),totals=financeTotals(p,day)
 assert.deepEqual(totals,{month:'2031-02',currency:'GBP',income:1200,fixedCosts:300,reserve:100,spent:24.8,bills:90,billsUnpaid:30,unpaidCount:1,available:685.2})
 assert.equal(totals.available,report(p,day).free/100)
 assert.equal(totals.available,1200-300-100-24.8-90)
 // A prediction only counts above the recorded amount, never on top of it.
 const predicted=setBudget(p,day,{estimate:50000})
 assert.equal(financeTotals(predicted,day).available,1200-100-500)
 assert.equal(financeTotals(setBudget(p,day,{estimate:100}),day).available,685.2)
 // Paying a bill changes its status, not the money that is left.
 const paid=save(p,['done','Internet','2031-02-20'])
 assert.equal(financeTotals(paid,day).available,685.2)
 assert.equal(financeTotals(paid,day).billsUnpaid,undefined)
 const saved=save(p,['deposit','Rower',50])
 assert.equal(financeTotals(saved,day).available,635.2)
 assert.equal(financeTotals(saved,day).movedToSavings,50)
 assert.equal(financeTotals(p,'2031-03-01').spent,undefined)
})

test('totals reach the model only through a read, and transactions never do',()=>{
 const p=month()
 const general=JSON.stringify(turnInput(p,{prompt:'Ile zostało mi pieniędzy?'},now))
 for(const title of ['Zakupy','Stary','Prąd','Internet'])assert.ok(!general.includes(title),title)
 assert.doesNotMatch(general,/685|available|1200/)
 const read=JSON.stringify(readData([['read','finance']],p,{prompt:'Ile zostało mi pieniędzy?'},now))
 assert.match(read,/"available":685.2/)
 for(const title of ['Zakupy','Stary','Prąd','Internet'])assert.ok(!read.includes(title),title)
 const named=turnInput(p,{prompt:'Zmień kwotę za internet'},now)
 assert.deepEqual(named.schedule,[])
 assert.equal(turnInput(p,{prompt:'hej'},now).budgetGBP,undefined)
})

test('budgets, corrections and expenses stay exact to the penny',()=>{
 let p=save(empty(),['budget',1200])
 p=save(p,['budget',600])
 p=save(p,['budget',3000],['reserve',99.99])
 assert.deepEqual(Object.values(p.budgets),[{income:300000,costs:0,reserve:9999,estimate:0}])
 p=save(p,['Expense','Kawa',day,null,null,null,24.8],['Expense','Kawa',day,null,null,null,0.1])
 assert.equal(financeTotals(p,day).spent,24.9)
 assert.equal(p.items.length,2,'Two different amounts are two expenses')
 p=save(p,['edit','last:Expense',{GBP:0.29}])
 assert.deepEqual(p.items.map(i=>i.value),[2480,29])
 p=save(p,['remove','last:Expense'])
 assert.deepEqual(p.items.map(i=>i.value),[2480])
 for(const bad of [['budget',-1],['budget',1.005],['Expense','X',day,null,null,null,1e9],['deposit','Kawa',5]])assert.throws(()=>decode(p,[bad]),JSON.stringify(bad))
 assert.throws(()=>decode(p,[['Expense','Bez kwoty',day]]),e=>e.reason==='money')
 assert.equal(save(p,['budget',900,'income','2031-04-01']).budgets['2031-04-01'].income,90000)
 // The same expense can happen twice.
 assert.equal(save(p,['Expense','Kawa',day,null,null,null,24.8]).items.length,2)
})

test('an unsaved amount can be corrected, and only the changed value moves',()=>{
 const p=empty(),first=decode(p,[['budget',1200],['reserve',100]])
 const second=combineDraft(first.change,decode(p,[['budget',3000]]),true)
 assert.deepEqual(second.change.budget,{income:300000,reserve:10000})
 const goal=decode(p,[['Goal','Rower','2031-12-31',null,null,null,580]])
 const raised=decode(p,[['Goal','Rower',null,null,null,null,700]],goal.change.items).change.items
 assert.deepEqual(raised.map(i=>[i.id,i.value,i.date]),[[goal.change.items[0].id,70000,'2031-12-31']])
})

test('savings move in and out with a dated record and cannot go below zero',()=>{
 let p=month()
 p=save(p,['deposit','rower',24.8])
 p=save(p,['withdraw',null,4.8])
 const goal=p.items.at(-1)
 assert.equal(goal.saved,12000)
 assert.deepEqual(goal.deposits,[{date:day,amount:2480},{date:day,amount:-480}])
 assert.throws(()=>decode(p,[['withdraw','Rower',500]]),e=>e.reason==='money')
 const target=save(p,['edit','Rower',{GBP:650}]).items.find(i=>i.title==='Rower')
 assert.deepEqual([target.value,target.saved,target.deposits.length],[65000,12000,2])
 const twice=save(month(),['deposit','Rower',10],['deposit','Rower',15]).items.at(-1)
 assert.equal(twice.saved,12500)
})

test('purchase checks and lists come from the application',()=>{
 const p=month(),r=decode(p,[['afford',80]])
 assert.match(r.local,/£685.20/)
 assert.match(r.local,/£605.20/)
 assert.equal(r.change,undefined)
 assert.doesNotMatch(r.text,/685/)
 const bills=decode(p,[['list','bills']])
 assert.match(bills.local,/Internet · £30.00 · do zapłaty/)
 assert.match(bills.local,/Prąd · £60.00 · opłacony/)
 assert.doesNotMatch(bills.text,/Internet/)
 assert.match(decode(p,[['list','expenses']]).local,/Zakupy spożywcze/)
 assert.doesNotMatch(decode(p,[['list','expenses']]).local,/Stary miesiąc/)
})

test('two equal expenses both count, and a goal without a date says so',()=>{
 const coffee=['Expense','Kawa',day,null,null,null,3.5],r=decode(empty(),[coffee,coffee])
 assert.equal(r.change.items.length,2)
 assert.match(r.text,/Dwa takie same wydatki: „Kawa”/)
 assert.equal(financeTotals(approve(empty(),r.change),day).spent,7)
 const goal=decode(empty(),[['Goal','Rower',null,null,null,null,580]])
 assert.match(goal.text,/„Rower” · Nie podano terminu/)
 assert.doesNotMatch(decode(empty(),[['Goal','Rower','2031-06-01',null,null,null,580]]).text,/Nie podano/)
 assert.throws(()=>decode(empty(),[['Task','Raport',day,null,30,null,null,null,null,true]]),e=>e.reason==='time')
})
