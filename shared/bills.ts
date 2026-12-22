import {billsInMonth,blank,dateKey,gbp,itemSchema,moveMonth,pad,shift,type Plan} from './planner.ts'
import {clean,foreignCurrency} from './memory.ts'
import type {Reply} from './tasky.ts'

export function billsDueSoon(p:Plan,today=dateKey()){
 const last=shift(today,6)
 const rows=billsInMonth(p,today)
 if(today.slice(0,7)!==last.slice(0,7))rows.push(...billsInMonth(p,last))
 return rows.filter(row=>!row.paid&&row.date>=today&&row.date<=last)
}
export function billCommand(line:string,p:Plan,now=new Date()):Reply|null{
 const raw=line.trim(),s=clean(raw),today=dateKey(now)
 const pl=/rachun|oplata|place|placic|czynsz|miesiac|ile|kiedy/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const named=p.items.filter(i=>i.bill&&s.includes(clean(i.title)))
 const askName=/^(?:ile (?:miesiecznie )?(?:place|kosztuje|mam zaplacic)|kiedy (?:place|placic|musze zaplacic|mam zaplacic)|how much (?:is|do i pay|am i paying)|when (?:is|do i pay)) /.test(s)
 if(!(askName&&named.length)&&!/\bbills?\b|rachun(?:ek|k\w*)|(?:place|placic|płacę|pay) .*(?:monthly|co miesiac)|(?:monthly|co miesiac).*(?:pay|place)/.test(s))return null
 const add=/^(?:add|create|new|set up|bill |i pay|dodaj|wpisz|ustaw|rachunek |place )/.test(s)
 if(!add){
  const soon=/next (?:7|seven) days|w ciagu (?:7|siedmiu) dni|na 7 dni/.test(s)
  const rows=soon?billsDueSoon(p,today):billsInMonth(p,/next month|przyszl|nastepn/.test(s)?moveMonth(today,1):today)
  const relevant=rows.filter(({item})=>named.includes(item))
  const list=(named.length?relevant:rows).filter(b=>!/unpaid|niezaplac|do zaplaty/.test(s)||!b.paid)
  return {text:list.length?list.map(b=>b.date+' · '+b.item.title+' · '+gbp(b.item.value)+' · '+(b.paid?t('opłacony','paid'):t('do zapłaty','due'))).join('\n'):soon?t('Brak płatności w ciągu siedmiu dni.','No payments due in the next seven days.'):t('Brak takich rachunków w tym miesiącu.','No matching bills this month.')}
 }
 const hint={text:t('Podaj nazwę, kwotę w GBP i termin, np. „Dodaj rachunek za internet £35 co miesiąc 15 dnia”.','Give a name, amount in GBP and due date, e.g. “Add bill Internet £35 monthly on the 15th”.')}
 if(foreignCurrency(raw))return hint
 const dates=raw.match(/\d{4}-\d\d-\d\d/g)||[]
 const time=raw.match(/(?:[01]?\d|2[0-3]):[0-5]\d/)?.[0]
 const rest=raw.replace(/\d{4}-\d\d-\d\d/g,'').replace(time||'','')
 const amount=rest.match(/£\s*(\d+(?:[.,]\d{1,2})?)(?![\d.,])/i)??rest.match(/(\d+(?:[.,]\d{1,2})?)\s*(?:gbp|funt\w*|pounds?)\b/i)??rest.match(/\b(\d+(?:[.,]\d{1,2})?)\b/)
 if(!amount)return hint
 const value=Math.round(Number(amount[1].replace(',','.'))*100)
 const tail=clean(rest.slice(amount.index!+amount[0].length))
 const day=Number(tail.match(/\b([12]?\d|3[01])(?:st|nd|rd|th|\.|\b)/)?.[1])
 let date=dates[0]||(/tomorrow|jutro/.test(s)?shift(today,1):/today|dzis/.test(s)?today:'')
 if(!date&&day){
  for(let i=0;i<3;i++){
   const candidate=moveMonth(today,i).slice(0,8)+pad(day)
   if(candidate>=today&&dateKey(new Date(candidate+'T12:00'))===candidate){date=candidate;break}
  }
 }
 let title=rest.slice(0,amount.index).replace(/^(?:(?:dodaj|wpisz|ustaw|add|create|set up|new|monthly|weekly|i pay|płacę|place|rachunek|bill|for|za|na)\s+)+/iu,'').replace(/\s+(?:za|for|of|co miesi[ąa]c|monthly)$/iu,'').replace(/[ :–-]+$/,'').trim()
 if(!title){
  const after=rest.slice(amount.index!+amount[0].length).trim().replace(/^(?:monthly |weekly |co miesi[ąa]c )?(?:for|za|na)\s+/iu,'')
  title=after.split(/\s+(?:monthly|weekly|every month|on the|on|co miesi[ąa]c|co tydzie[nń]|jutro|tomorrow|dzi[sś]|today|\d)/iu)[0].trim()
  if(/^(?:co |on |\d|monthly|weekly|every|dzi[sś]|tomorrow|today|jutro)/i.test(title))return hint
 }
 const repeat=/weekly|co tydzien/.test(s)?'Weekly':/monthly|every month|co miesiac|miesiecz|kazdego miesiaca/.test(s)?'Monthly':'Once'
 const remind=!/bez przypomnienia|no reminder/.test(s)
 const bill={...blank('Expense',date,'Home'),bill:true,title,repeat,end:dates[1]||'',value,remind,time:remind?(time||'09:00').padStart(5,'0'):''}
 const result=itemSchema.safeParse(bill)
 if(!result.success||!date||!title||!value||dates.length>2)return hint
 if(p.items.some(i=>i.bill&&clean(i.title)===clean(title)&&(!i.end||i.end>=date)&&(!bill.end||i.date<=bill.end)&&(i.repeat!=='Once'||i.date===date)))return {text:t('Taki rachunek już istnieje. Sprawdź go w Finance.','This bill already exists. Check it in Finance.')}
 return {text:t('Sprawdź termin i kwotę. Ten rachunek nie powinien być też w pozostałych kosztach stałych.','Check the date and amount. Leave this bill out of other fixed costs.'),change:{items:[result.data]}}
}
