import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,empty,nextAlerts,occurs,report,setBudget,shift} from '../shared/planner.ts'
import {billDraft,editBill,transfer} from '../shared/finance.ts'
import {writeNote,activeMemory} from '../shared/memory.ts'
import {lifeTurn} from '../shared/life.ts'
import {lifeChange} from '../shared/life-changes.ts'
import {readGuest,saveGuest} from '../src/guest.ts'

test('a leap year of bills, savings, study, alerts and changing plans survives monthly reloads',async()=>{
 const data=new Map()
 const store={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}
 const first='2024-01-01'
 const goal={...blank('Goal',first),title:'Laptop',value:100000}
 const bill={...blank('Expense','2024-01-31'),title:'Internet',bill:true,repeat:'Monthly',value:2000,time:'08:00',remind:true}
 const habit={...blank('Habit',first),title:'Private notes',time:'07:00',private:true,remind:true}
 let p={...empty(),past:[],items:[bill,goal,habit]}
 let saved=0,days=0
 const ledger=[]
 for(const [idx,length] of [31,29,31,30,31,30,31,31,30,31,30,31].entries()){
  const month='2024-'+String(idx+1).padStart(2,'0')+'-'
  const start=month+'01',due=month+length
  const income=idx<6?120000:150000
  if(idx===0||idx===6)p=setBudget(p,start,{income,costs:35000,reserve:5000})
  if(idx===0||idx===5||idx===10){
   const reply=lifeChange('I just moved to '+({0:'Leeds',5:'York',10:'Bath'})[idx],p,start)
   p=writeNote(p,reply.change.memory,undefined,start)
  }
  if(idx===1||idx===5){
   const original=report(p,due).bills[0].item
   const scope=idx===1?'once':'future'
   p=editBill(p,original,due,scope,{...billDraft(original,due,scope),value:idx===1?1000:2500})
  }
  const billed=idx===1?1000:idx<5?2000:2500
  const spent=3000+idx,amount=idx===8?-2500:5000
  saved+=amount
  const study={...blank('Study',start,'University'),title:'Robotics',time:'11:00',duration:60,remind:true}
  p.items=p.items.map(i=>i.id===goal.id?transfer(i,amount,start):i)
  p.items.push(study,{...blank('Expense',start),title:'Books',value:spent})
  const alerts=day=>nextAlerts(p,new Date(day+'T00:00').getTime(),60,new Date(day+'T23:59').getTime())
  assert.equal(alerts(start).at(-1).kind,'Study')
  study.date=shift(start,2)
  for(let day=start;day<=due;day=shift(day,1)){
   days++
   const pending=alerts(day)
   assert.deepEqual(pending.map(r=>r.title),['Private reminder',...day===study.date?['Robotics']:day===due?['Bill due in Taskify']:[]])
   if(day===study.date){
    study.checks.push(day)
    p.focus[day]=study.duration
   }
   if(day===due){
    const rows=report(p,day).bills
    assert.equal(rows.length,1)
    assert.equal(rows[0].date,due)
    assert.equal(report(p,day).unpaid,billed)
    rows[0].item.checks.push(day)
   }
   const daily=p.items.find(i=>i.id===habit.id)
   assert.ok(occurs(daily,day))
   daily.checks.push(day)
   assert.deepEqual(alerts(day),[])
  }
  await saveGuest(store,readGuest(store),p,write=>write())
  p=readGuest(store).plan
  assert.equal(p.items.find(i=>i.id===goal.id).saved,saved)
  ledger.push({due,spent,billed,amount,free:income-40000-spent-billed-amount})
  for(const row of ledger){
   const r=report(p,row.due)
   assert.deepEqual([r.spent,r.billed,r.unpaid,r.transferred,r.free],[row.spent,row.billed,0,row.amount,row.free])
  }
 }
 assert.equal(days,366)
 assert.equal(Object.values(p.focus).reduce((a,b)=>a+b),720)
 assert.deepEqual(activeMemory(p,'2024-12-31'),['I live in Bath'])
 const prev=lifeTurn('Where did I use to live?',p,undefined,'2024-12-31')
 assert.match(prev.text,/York/)
 assert.match(lifeTurn('And before that?',p,prev.thread,'2024-12-31').text,/Leeds/)
})
