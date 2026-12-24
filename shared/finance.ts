import {dateKey,done,id,occurs,report,shift,type Item,type Plan} from './planner.ts'
import {clean,foreignCurrency,terms} from './memory.ts'

export function pounds(text:string){
 if(foreignCurrency(text))return 0
 const match=text.trim().match(/^(?:£\s*)?(\d{1,9})(?:[.,](\d{1,2}))?(?:\s*(?:GBP|funt\w*|pounds?))?$/i)
 if(!match)return 0
 const pennies=Number(match[1])*100+Number((match[2]||'').padEnd(2,'0'))
 return pennies<=1e10?pennies:0
}
export function transfer(goal:Item,amount:number,date=dateKey(),today=dateKey()):Item{
 if(goal.kind!=='Goal'||goal.objective||!Number.isSafeInteger(amount)||!amount||goal.saved+amount<0||goal.saved+amount>1e10||date>today)
  throw Error('Check the amount and date. You can only withdraw money already saved.')
 return {...goal,saved:goal.saved+amount,deposits:[...goal.deposits||[],{date,amount}]}
}
// Totals for the assistant. Every value comes from the same report as Finance.
// Titles and single transactions stay out. Empty fields are omitted.
export function financeTotals(p:Plan,day:string){
 const stats=report(p,day),{budget,bills}=stats
 const values={fixedCosts:budget.costs,reserve:budget.reserve,predictedSpending:budget.estimate,spent:stats.spent,bills:stats.billed,billsUnpaid:stats.unpaid,movedToSavings:stats.transferred}
 const unpaid=bills.filter(b=>!b.paid).length
 return {month:day.slice(0,7),currency:'GBP',income:budget.income/100,
  ...Object.fromEntries(Object.entries(values).filter(([,v])=>v).map(([k,v])=>[k,v/100])),
  ...unpaid?{unpaidCount:unpaid}:{},available:stats.free/100}
}
export type BillScope='once'|'future'
export function billDraft(old:Item,when:string,scope:BillScope):Item{
 if(!old.bill||!occurs(old,when)||old.repeat==='Once')throw Error('Choose a bill occurrence.')
 const single=scope==='once'
 // A short February does not reset a monthly anchor on the 31st.
 const billingDay=!single&&old.repeat==='Monthly'?old.billingDay||Number(old.date.slice(8)):undefined
 return {...old,id:id(),date:when,billingDay,repeat:single?'Once':old.repeat,end:single?'':old.end,
  checks:single&&done(old,when)?[when]:[],skipped:undefined}
}
export function editBill(p:Plan,original:Item,when:string,scope:BillScope,draft?:Item):Plan{
 const old=p.items.find(i=>i.id===original.id)
 if(!old||!old.bill||old!==original||!occurs(old,when)||old.repeat==='Once')throw Error('Reopen the current bill before editing.')
 const rest=p.items.filter(i=>i!==old)
 if(scope==='once'){
  if(draft&&draft.repeat!=='Once')throw Error('Use a single date for this occurrence.')
  rest.push({...old,skipped:[...old.skipped||[],when],checks:old.checks.filter(d=>d!==when)})
  if(draft)rest.push({...draft,checks:done(old,when)?[draft.date]:[]})
 }else{
  if(old.checks.some(d=>d>=when))throw Error('This part of the series includes payments. Edit one date or start after the last payment.')
  if(when>old.date)rest.push({...old,end:shift(when,-1)})
  if(draft){
   if(draft.date<when)throw Error('The new schedule must start on or after the selected date.')
   rest.push({...draft,billingDay:draft.date===when?draft.billingDay:undefined,checks:[],skipped:old.skipped?.filter(d=>d>=when)})
  }
 }
 return {...p,items:rest,groups:[...new Set([...p.groups,...draft?[draft.group]:[]])]}
}

export function goalMatches(p:Plan,goal:Item){
 const words=terms(goal.title)
 return p.items.filter(i=>['Task','Habit','Study','Event'].includes(i.kind)&&!i.private&&!goal.links?.includes(i.id))
  .map(item=>({item,score:[...terms(item.title+' '+item.group)].filter(w=>words.has(w)).length*3+
    (item.group===goal.group&&!['personal','home'].includes(clean(goal.group))?1:0)}))
  .filter(r=>r.score>0).sort((a,b)=>b.score-a.score).slice(0,6).map(r=>r.item)
}
