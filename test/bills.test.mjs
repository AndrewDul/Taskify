import {test} from 'node:test'
import assert from 'node:assert/strict'
import {empty,blank,report,nextAlerts,planSchema,billsInMonth,correctDate} from '../shared/planner.ts'
import {approve,talk,modelInput} from '../shared/tasky.ts'
import {billCommand} from '../shared/bills.ts'
import {itemIssue} from '../shared/schedule.ts'
const now=new Date('2027-01-10T10:00')
test('paid dates survive a one-off correction and historical rates cannot silently change',()=>{
 const bill={...blank('Expense','2027-01-31'),bill:true,title:'Phone',value:3500,checks:['2027-01-31']}
 const next=correctDate(bill,{...bill,date:'2027-01-30'})
 assert.equal(report({...empty(),items:[next]},bill.date).unpaid,0)
 const series={...bill,repeat:'Monthly',checks:[bill.date,'2027-02-28']}
 for(const patch of [{value:4800},{date:'2027-01-30'},{end:'2027-02-20'}]){
  assert.match(itemIssue({...series,...patch},series,now),/paid dates/)
 }
 assert.equal(itemIssue({...series,end:'2027-02-28'},series,now),'')
})
test('the planner asks for GBP and retains the goal, reserve and income after a correction',()=>{
 const date=new Date('2027-01-31T12:00')
 const p={...empty(),costs:90000}
 for(const line of ['Wydałem 25 zł na obiad','Spent $20 on lunch','Spent 25 EUR','Add bill Wifi 25 USD tomorrow','Zarabiam 4000 PLN']){
  const r=talk(line,p,date)
  assert.match(r.text,/GBP/)
  assert.equal(r.change,undefined)
 }
 let result
 for(const line of ['Zarabiam 1200, chcę kupić motor','100','500','100','1000'])result=talk(line,p,date,result?.follow)
 const saved=approve(p,result.change)
 assert.equal(saved.items[0].date,'2027-02-28')
 assert.equal(saved.items[0].value,10000)
 assert.equal(report(saved,'2027-01-31').free,10000)
 assert.deepEqual(p.items,[])
})
test('named costs survive storage and payment never duplicates spending',()=>{
 const p={...empty(),income:100000,costs:10000,reserve:5000}
 const draft=talk('Dodaj rachunek za internet £35 co miesiąc 15 dnia',p,now)
 assert.equal(draft.change.items[0].title,'internet')
 assert.equal(p.items.length,0)
 const plan=planSchema.parse(approve(p,draft.change))
 const [bill]=plan.items
 assert.equal(bill.date,'2027-01-15')
 const alerts=nextAlerts(plan,+now)
 assert.equal(alerts[0].title,'Bill due in Taskify')
 assert.ok(!modelInput(plan,'what is due',[]).includes('internet'))
 plan.items.push({...blank('Expense','2027-01-20'),title:'Meals',value:1000})
 assert.equal(report(plan,bill.date).free,80500)
 bill.checks.push(bill.date)
 assert.equal(report(plan,bill.date).free,80500)
 assert.equal(report(plan,bill.date).unpaid,0)
 assert.match(talk('Pokaż rachunki',plan,now).text,/internet.*35.*opłacony/)
 assert.equal(nextAlerts(plan,+now)[0].id,bill.id+'-2027-02-15')
 assert.equal(report(plan,'2027-02-01').unpaid,3500)
 assert.equal(report(plan,'2027-02-01').spent,0)
 assert.equal(billCommand('Add bill Internet £35 monthly on the 15th',plan,now).change,undefined)
})
test('short months, weekly charges, end dates, invalid dates and currencies',()=>{
 const p=empty()
 const bill=billCommand('Add bill Rent £700 monthly on the 31st',p,now).change.items[0]
 p.items.push({...bill,end:'2027-03-30'})
 assert.equal(billsInMonth(p,'2027-02-03')[0].date,'2027-02-28')
 assert.equal(report(p,'2027-03-01').billed,0)
 assert.equal(billCommand('Add bill Water $50 2027-01-20',p,now).change,undefined)
 assert.equal(billCommand('Add bill Water £50 2027-02-31',p,now).change,undefined)
 p.items=[{...bill,date:'2027-02-01',repeat:'Weekly',value:500}]
 assert.equal(report(p,'2027-02-01').billed,2000)
})
test('one glance shows unpaid bills across a month boundary without leaking into the next week',()=>{
 const p=empty()
 for(const [date,title,paid] of [['2027-01-31','Mobile',false],['2027-02-01','Rent',false],['2027-02-02','Paid',true],['2027-02-05','Later',false]]){
  p.items.push({...blank('Expense',date),title,bill:true,value:1500,checks:paid?[date]:[]})
 }
 const lines=billCommand('Pokaż rachunki na 7 dni',p,new Date('2027-01-29T10:00')).text
 assert.match(lines,/Mobile/)
 assert.match(lines,/Rent/)
 assert.doesNotMatch(lines,/Paid|Later/)
})
