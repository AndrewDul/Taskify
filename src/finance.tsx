import {tr} from './i18n'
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
 const summary=[['Income',budgetNow.income],[tr('Bills & fixed costs'),stats.billed+budgetNow.costs],['Spending',stats.spent],['Remaining',stats.free]] as const
 return <div className="stack finance">
  <section className="panel full">
   <div className="line wrap">
    <button className="icon" aria-label={tr("Previous month")} onClick={()=>select(moveMonth(month,-1))}><ChevronLeft/></button>
    <h2>{formatDay(month,{month:'long',year:'numeric'})}</h2>
    <button className="icon" aria-label={tr("Next month")} onClick={()=>select(moveMonth(month,1))}><ChevronRight/></button>
    {monthStart(month)!==monthStart(today)&&<button className="link" onClick={()=>select(today)}>{tr("This month")}</button>}
    <span className="grow"/><button className="soft" onClick={budget}>{tr("Edit budget")}</button>
   </div>
   <div className="numbers">{summary.map(([label,v])=><div key={label}><small>{tr(label)}</small><b className={v<0?'late':''}>{gbp(v)}</b></div>)}</div>
   <small>{tr("Reserve")} {gbp(budgetNow.reserve)} {tr("· Net savings")} {gbp(stats.transferred)} {tr("· Other fixed costs")} {gbp(budgetNow.costs)} {tr("· Extra allowance above recorded costs")} {gbp(stats.outgoings-stats.recorded)}</small>
   {!!p.budgets&&<details><summary>{tr("Budget history")}</summary>{Object.entries(p.budgets).sort(([a],[b])=>b.localeCompare(a)).map(([date,b])=><p key={date}>{date.slice(0,7)} {tr("· Income")} {gbp(b.income)} {tr("· Fixed")} {gbp(b.costs)} {tr("· Reserve")} {gbp(b.reserve)} {tr("· Estimate")} {gbp(b.estimate)}</p>)}</details>}
  </section>
  <section className="panel full">
   <div className="line wrap"><ReceiptText/><h2>{tr("Bills")}</h2><span className="grow"/><button className="white" onClick={()=>create(true)}><Plus/>{tr("Add bill")}</button></div>
   <p className="subtle">{gbp(stats.unpaid)} {tr("still due this month ·")} {gbp(stats.billed-stats.unpaid)} {tr("paid")}</p>
   {stats.bills.map(({item:i,date,paid})=><div className="row billRow" key={i.id+date}>
    <button className={'check'+(paid?' paid':'')} aria-label={(paid?tr('Mark unpaid '):tr('Mark paid '))+i.title+' '+date} aria-pressed={paid} onClick={()=>toggle(i,date)}>{paid?<Check/>:<Circle/>}</button>
    <button className="rowBody" onClick={()=>edit(i,date)}><strong>{i.title}</strong><span className="meta">
     <span className={paid?'paid':date<today?'late':''}>{paid?tr('Paid'):date<today?tr('Overdue'):date===today?tr('Due today'):'Due'} · {formatDay(date)}</span>
     {tr(i.repeat)}{i.end&&' · '+tr('Ends ')+formatDay(i.end)}{i.remind&&<><Bell/>{i.time}</>}
    </span></button><b className="price">{gbp(i.value)}</b>
   </div>)}
   {!stats.bills.length&&<button className="empty" onClick={()=>create(true)}>{tr("Add a name, amount, due date and reminder")}</button>}
   {other.length>0&&<details><summary>{tr("Other bill schedules (")}{other.length})</summary>{other.map(i=><button className="billOther" key={i.id} onClick={()=>edit(i)}>{i.title} · {gbp(i.value)} · {i.date}{i.end&&' – '+i.end}</button>)}</details>}
   <small>{tr("Marking a bill paid only changes its status. Each due amount is counted once.")}</small>
  </section>
  <section className="panel full">
   <div className="line wrap"><CalendarDays/><h2>{tr("Expenses")}</h2><span className="count">{expenses.length}</span><span className="grow"/><button className="white" onClick={()=>create(false)}><Plus/>{tr("Add expense")}</button></div>
   {expenses.length?expenses.map(i=>row(i)):<button className="empty" onClick={()=>create(false)}>{tr("Log your first expense this month")}</button>}
  </section>
 </div>
}
