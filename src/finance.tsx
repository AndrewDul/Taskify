import React,{useMemo} from 'react'
import {Bell,Check,Circle,ChevronLeft,ChevronRight,Plus,ReceiptText,CalendarDays} from 'lucide-react'
import {dateKey,formatDay,gbp,monthStart,moveMonth,report,type Plan,type Item} from '../shared/planner'

type Props={p:Plan,today:string,month:string,select:(day:string)=>void,budget:()=>void,
 create:(bill:boolean)=>void,edit:(i:Item,date?:string)=>void,toggle:(i:Item,date:string)=>void,row:(i:Item)=>React.ReactNode}
export function Finance({p,today,month,select,budget,create,edit,toggle,row}:Props){
 const stats=useMemo(()=>report(p,month),[p,month])
 const expenses=p.items.filter(i=>i.kind==='Expense'&&!i.bill&&monthStart(i.date)===monthStart(month)).sort((a,b)=>b.date.localeCompare(a.date))
 const dates=new Set(stats.bills.map(b=>b.item.id))
 const other=p.items.filter(i=>i.bill&&!dates.has(i.id))
 const budgetNow=stats.budget
 const summary=[['Income',budgetNow.income],['Bills & fixed costs',stats.billed+budgetNow.costs],['Spending',stats.spent],['Remaining',stats.free]] as const
 return <div className="stack finance">
  <section className="panel full">
   <div className="line wrap">
    <button className="icon" aria-label="Previous month" onClick={()=>select(moveMonth(month,-1))}><ChevronLeft/></button>
    <h2>{formatDay(month,{month:'long',year:'numeric'})}</h2>
    <button className="icon" aria-label="Next month" onClick={()=>select(moveMonth(month,1))}><ChevronRight/></button>
    {monthStart(month)!==monthStart(today)&&<button className="link" onClick={()=>select(today)}>This month</button>}
    <span className="grow"/><button className="soft" onClick={budget}>Edit budget</button>
   </div>
   <div className="numbers">{summary.map(([label,v])=><div key={label}><small>{label}</small><b className={v<0?'late':''}>{gbp(v)}</b></div>)}</div>
   <small>Reserve {gbp(budgetNow.reserve)} · Net savings {gbp(stats.transferred)} · Other fixed costs {gbp(budgetNow.costs)} · Extra allowance above recorded costs {gbp(stats.outgoings-stats.recorded)}</small>
   {!!p.budgets&&<details><summary>Budget history</summary>{Object.entries(p.budgets).sort(([a],[b])=>b.localeCompare(a)).map(([date,b])=><p key={date}>{date.slice(0,7)} · Income {gbp(b.income)} · Fixed {gbp(b.costs)} · Reserve {gbp(b.reserve)} · Estimate {gbp(b.estimate)}</p>)}</details>}
  </section>
  <section className="panel full">
   <div className="line wrap"><ReceiptText/><h2>Bills</h2><span className="grow"/><button className="white" onClick={()=>create(true)}><Plus/>Add bill</button></div>
   <p className="subtle">{gbp(stats.unpaid)} still due this month · {gbp(stats.billed-stats.unpaid)} paid</p>
   {stats.bills.map(({item:i,date,paid})=><div className="row billRow" key={i.id+date}>
    <button className={'check'+(paid?' paid':'')} aria-label={(paid?'Mark unpaid ':'Mark paid ')+i.title+' '+date} aria-pressed={paid} onClick={()=>toggle(i,date)}>{paid?<Check/>:<Circle/>}</button>
    <button className="rowBody" onClick={()=>edit(i,date)}><strong>{i.title}</strong><span className="meta">
     <span className={paid?'paid':date<today?'late':''}>{paid?'Paid':date<today?'Overdue':date===today?'Due today':'Due'} · {formatDay(date)}</span>
     {i.repeat}{i.end&&' · Ends '+formatDay(i.end)}{i.remind&&<><Bell/>{i.time}</>}
    </span></button><b className="price">{gbp(i.value)}</b>
   </div>)}
   {!stats.bills.length&&<button className="empty" onClick={()=>create(true)}>Add a name, amount, due date and reminder</button>}
   {other.length>0&&<details><summary>Other bill schedules ({other.length})</summary>{other.map(i=><button className="billOther" key={i.id} onClick={()=>edit(i)}>{i.title} · {gbp(i.value)} · {i.date}{i.end&&' – '+i.end}</button>)}</details>}
   <small>Marking a bill paid only changes its status. Each due amount is counted once.</small>
  </section>
  <section className="panel full">
   <div className="line wrap"><CalendarDays/><h2>Expenses</h2><span className="count">{expenses.length}</span><span className="grow"/><button className="white" onClick={()=>create(false)}><Plus/>Add expense</button></div>
   {expenses.length?expenses.map(i=>row(i)):<button className="empty" onClick={()=>create(false)}>Log your first expense this month</button>}
  </section>
 </div>
}
