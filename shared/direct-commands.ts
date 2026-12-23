import {clean,foreignCurrency} from './memory.ts'
import {blank,budgetAt,dateKey,gbp,moveMonth,type Plan,type Item} from './planner.ts'
import {pounds} from './finance.ts'
import {areaOf,layoutOf} from './workspace.ts'
import {overlaps} from './schedule.ts'
import type {Reply} from './tasky.ts'

type Answer=Reply&{pl:boolean}
type Parse=(text:string,p:Plan,day:string,group:string,pl:boolean)=>Item|string|null
const normal=(s:string)=>clean(s).replace(/\s+/g,' ').trim().replace(/[!?.,]+$/,'')
const names=(s:string)=>clean(s).replace(/\s+(?=\d)/g,'')

export function moneyCommand(input:string,p:Plan,today=dateKey()):Answer|undefined{
 const raw=input.trim().normalize('NFC').replace(/\s+/g,' ')
 const s=normal(raw)
 const pl=!/^(?:set|change|update|add|create|save|show|what|how|my|where|no\b)/.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const respond=(text:string,change?:Reply['change'])=>({text,pl,change})
 if(/^(?:nie widze|dobrze nie widze|pokaz mi|where is|show me) (?:mojego |ustawionego |my )?(?:celu|cele|cel|goals?|savings goal)$/.test(s)){
  const goals=p.items.filter(i=>i.kind==='Goal'&&!i.private)
  return respond(goals.map(i=>i.title+(i.objective?'':' · '+gbp(i.saved)+' / '+gbp(i.value))).join('\n')||t('Nie masz jeszcze zapisanych celów. Spróbuj „Ustaw cel oszczędnościowy 500 GBP”.','No goals saved yet. Try “Set a savings goal of £500”.'))
 }
 const next=/ (?:na (?:kolejny|nastepny|przyszly) miesiac|(?:for )?next month)$/.test(s)
 const date=next?moveMonth(today,1):today
 const body=s.replace(/ (?:na (?:kolejny|nastepny|przyszly|ten|biezacy) miesiac|(?:for )?(?:next|this) month)$/,'')
 const budget=body.match(/^(?:(?:nie\b[ !,]*ty miales |prosze )?(?:ustawic|ustaw|zmien|zapisz|zaktualizuj|set|change|update) (?:mi |moj |my |the )?(?:miesieczny |monthly )?)(budzet|budget|rezerwe|reserve|koszty stale|fixed costs|dochod|income|przewidywane wydatki|expected spending)(?:(?: na| to| of)?[ :]+(.*))?$/)
 if(budget){
  const field=/rezerwe|reserve/.test(budget[1])?'reserve':/koszty|costs/.test(budget[1])?'costs':/wydatki|spending/.test(budget[1])?'estimate':'income'
  const value=(budget[2]||'').replace(/[, ]+nie (?:robic|tworzyc) zadani.*$/,'')
  const amount=pounds(value)
  if(!amount&&!/^(?:£\s*)?0(?:[.,]00)?(?: gbp)?$/.test(value))return respond(t('Jaką kwotę w GBP ustawić? Napisz np. „Ustaw budżet na 800 GBP”.','What amount in GBP? Try “Set my budget to £800”.'))
  const label={income:t('Budżet miesięczny (dochód)','Monthly budget (income)'),costs:t('Koszty stałe','Fixed costs'),reserve:t('Rezerwa','Reserve'),estimate:t('Przewidywane wydatki','Expected spending')}[field]
  return respond(label+' · '+date.slice(0,7)+' · '+gbp(budgetAt(p,date)[field])+' → '+gbp(amount)+'. '+t('Zmiana obowiązuje od tego miesiąca do kolejnej zmiany budżetu. Zapisać?','Applies from this month until the next change. Save?'),{budgetDate:date,budget:{[field]:amount}})
 }
 const intent=s.match(/^(?:(?:ustaw|dodaj|zapisz|utworz|stworz) (?:mi )?(?:nowy )?cel|(?:set|create|save|add) (?:a |my |new )?(?:savings? )?goal)\b/)
 if(!intent)return
 const due=s.match(/ (?:do|by) (\d{4}-\d{2}-\d{2})$/)
 const end=due?.index??s.length
 const details=s.slice(intent[0].length,end).trim()
 if(!/oszcz|odloz|sav(?:e|ing)|£|funt|pound|gbp|pln|euro|dolar|[$€]|\bzl\b/.test(s))return
 const deadline=due?.[1]??today
 if(deadline<today||dateKey(new Date(deadline+'T12:00'))!==deadline)return respond(t('Sprawdź termin celu. Użyj daty RRRR-MM-DD.','Check the target date and use YYYY-MM-DD.'))
 const amounts=[...details.matchAll(/(?:£\s*)?\d+(?:[,.]\d+)?(?:\s*(?:gbp|funt\w*|pounds?))?/g)]
 const value=amounts.length===1?pounds(amounts[0][0]):0
 if(!value||foreignCurrency(s)||/\b(?:dolar\w*|euros?|usd|pln|eur|zl|zlot\w*|frank\w*)\b/.test(s)||/[-+]\s*\d|\b(?:nie|oprocz|zamiast|except|not|dont)\b/.test(details))return respond(t('Podaj jedną dodatnią kwotę celu w GBP. Niczego nie zapisałem.','Give one positive savings target in GBP. Nothing saved.'))
 const amount=amounts[0]
 const before=details.slice(0,amount.index).trim().replace(/^[: ]*(?:oszczednosciowy|savings?)?[: ]*/,'').replace(/(?:^| )(?:na|of|for|to)$/,'').trim()
 const after=details.slice(amount.index!+amount[0].length).trim()
 const name=after.match(/^(?:na|for) (.+)$/)?.[1]||(!/oszcz|odloz|zeby|save|saving/.test(before)?before:'')
 const at=name?s.lastIndexOf(name,end-name.length):-1
 const title=at>=0?raw.slice(at,at+name.length):t('Oszczędności','Savings')
 if(title.length>160||/\b(?:usun|dodaj|delete|remove|and add|set|ustaw)\b/.test(details))return respond(t('Podaj jeden cel z kwotą w GBP.','Give one goal with an amount in GBP.'))
 if(p.items.some(i=>i.kind==='Goal'&&!i.objective&&clean(i.title)===clean(title)&&i.value===value))return respond(t('Ten cel jest już zapisany. Otwórz cele, żeby go zmienić.','That goal already exists. Open Goals to edit it.'))
 return respond(t('Cel oszczędnościowy','Savings goal')+' · '+title+' · '+gbp(value)+'. '+(due?deadline+' · '+t('Zapisać cel?','Save this goal?'):t('Nie podałeś terminu. Możesz zmienić domyślną datę w szkicu. Zapisać cel?','You can edit the default date before saving. Save this goal?')),{items:[{...blank('Goal',deadline),title,value}]})
}

export function destinations(p:Plan){
 const layout=layoutOf(p)
 const options=[...p.groups.map(group=>({name:clean(group),group})),...['study','nauki','nauka','health','zdrowia','zdrowie','pracy','work','shopping','zakupow','home'].map(name=>({name,group:/study|nauk/.test(name)?'University':/health|zdrow/.test(name)?'Health':/work|pracy/.test(name)?'Work':'Home'}))]
 for(const space of layout.areas||[]){
  const groups=layout.spaces.filter(x=>areaOf(x)===space.key)
  if(groups.length===1)options.push({name:clean(space.name),group:groups[0].name})
 }
 const namesByLength=options.flatMap(o=>[o,{...o,name:names(o.name)},{...o,name:o.name.replace(/([a-z])(\d)/g,'$1 $2')}]).sort((a,b)=>b.name.length-a.name.length)
 return namesByLength.filter(o=>p.groups.includes(o.group))
}

export function destinationCommand(input:string,p:Plan,today:string,parse:Parse):Answer|undefined{
 const raw=input.trim().normalize('NFC').replace(/\s+/g,' ')
 const s=normal(raw)
 const action=s.match(/^(?:dodaj|wpisz|zapisz|utworz|stworz|zaplanuj|add|create|schedule) (?:mi )?/)
 if(!action||/\b(?:sesje nauki .* po |przerw\w*|zajet\w*|wylacznie|assessment|egzamin)\b/.test(s)||/\b(?:przypomnij|leki|tabletki|medication|budzik|alarm|wydat\w*|cel|goal|rachunek|expense|bill)\b/.test(s))return
 const pl=!/^(?:add|create|schedule) /.test(s)
 const t=(a:string,b:string)=>pl?a:b
 const content=s.slice(action[0].length)
 const target=content.match(/(?:^| )(?:do |w |in |to )(grupy |grupie |group |the group |sfery |obszaru |module )(.+)$/)
  ??content.match(/(?:^| )(?:do |w |in |to )()(.+)$/)
 if(!target)return
 const label=target[2]
 const before=action[0].length+target.index!
 const namesByLength=destinations(p)
 const found=namesByLength.find(o=>label===o.name||label.startsWith(o.name+' ')||label.startsWith(o.name+':')||label.startsWith(o.name+','))
 if(!found){
  if(!target[1]||/^(?:do |to )?(?:grupy|group) /.test(s.slice(action[0].length))&&/^(?:stworz|utworz|create) /.test(s))return
  return {pl,text:t('Do której grupy? Dostępne grupy: ','Which group? Available groups: ')+p.groups.join(', ')}
 }
 const {group,name}=found
 const tail=raw.slice(before+target[0].length-label.length+name.length).replace(/^[, :]+/,'')
 const body=[raw.slice(action[0].length,before),tail].filter(Boolean).join(' ').trim().replace(/^(?:zadanie|task|a task|sesj[ęe] nauki|sesj[ęe]|session|a session)\b[ :]+/iu,'')
 if(!body||/^(zadanie|task|sesje|session)$/.test(clean(body)))return {pl,text:t('Co dodać do grupy ','What should I add to ')+group+'?'}
 if(/[,;]|\b(?:usun|remove|delete|nie dodawaj|i dodaj|and add)\b/.test(clean(body)))return {pl,text:t('Podaj jeden wpis z nazwą grupy i godziną.','Give one entry with its group and time.')}
 const study=/^(?:study|nauk[ai])$/.test(name)||layoutOf(p).spaces.some(i=>i.name===group&&i.kind==='Study')
 const shopping=/^(?:shopping|zakupow)$/.test(name)
 const item=parse((pl?'Dodaj ':'Add ')+body,p,today,group,pl)
 if(!item||typeof item==='string')return {pl,text:item||t('Podaj nazwę wpisu i godzinę.','Please give a title and time.')}
 if(study&&['Task','Event'].includes(item.kind)){item.kind='Study';if(item.duration===30&&!/\d+ *(?:min|godz|h)/.test(s))item.duration=60}
 if(shopping)item.kind='Shopping'
 if(['Alarm','Medication','Expense'].includes(item.kind))return {pl,text:t('Użyj osobnego polecenia przypomnienia lub wydatku.','Use a separate reminder or expense command.')}
 const conflict=overlaps(p,[item],today)
 return {pl,text:(conflict?t('Uwaga, godziny się nakładają. ','Times overlap. '):'')+group+' · '+item.title+' · '+item.date+' '+item.time+'. '+t('Zapisać wpis?','Save this entry?'),change:{items:[item]}}
}
