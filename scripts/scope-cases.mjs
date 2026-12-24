import {blank,budgetAt,empty} from '../shared/planner.ts'

// Written after the scope rules were frozen. Different modules, wordings and
// languages, each case with its own point. "good" cases must need one request.
export const clockAt='2032-01-20T09:15'
const D='2032-01-20',T='2032-01-21',F='2032-01-23',far='2032-06-30',item=(kind,title,rest={})=>({...blank(kind,rest.date||T,rest.group||'Personal'),title,...rest})
const p=()=>({...empty(),items:[item('Event','Kurs ceramiki',{time:'17:00',duration:90}),item('Task','Umyć auto'),item('Task','Kupić bilety',{date:F}),item('Goal','Remont łazienki',{date:far,value:300000,saved:50000}),item('Goal','Aparat',{date:far,value:80000}),item('Expense','Kawa',{date:D,value:400}),item('Expense','Czynsz',{date:D,value:70000,bill:true,repeat:'Monthly'}),item('Habit','Rozciąganie',{date:D,time:'07:00',repeat:'Daily',remind:true})],groups:[...empty().groups,'Szkoła muzyczna'],memory:['Alergia na orzechy','Parkuję przy bramie B'],memoryDates:['','']})
const W=(...x)=>['wants',...x],turn=(user,...model)=>({user,model}),save={save:true}
const same=s=>s.plan.items.map(i=>i.title).join()===p().items.map(i=>i.title).join(),names=s=>(s.draft?.items||[]).map(i=>i.title).join(),keys=s=>Object.keys(s.draft||{}).filter(k=>k!=='budgetDate').sort().join(),got=(s,t,f)=>s.plan.items.some(i=>i.title===t&&f(i)),count=(s,n)=>s.plan.items.length===n
export function cases(){
 const list=[],add=(family,name,turns,check,{en=false,good=false,plan=p()}={})=>list.push({id:family+' · '+name,family,en,good,plan,turns:Array.isArray(turns)?turns:[turns],check})
 const bad=(name,user,wants,actions,check,en)=>add('scope',name,turn(user,['',...wants?[W(...wants)]:[],...actions]),check,{en})
 bad('note deleted with an entry','Usuń umyć auto',[['Usuń umyć auto','remove']],[['remove','Umyć auto'],['forget','Alergia na orzechy']],s=>keys(s)==='remove')
 bad('whole group for one entry','Delete the kurs ceramiki from my plan',[['Delete the kurs ceramiki','remove']],[['removeGroup','Szkoła muzyczna']],s=>!s.draft,true)
 bad('all days instead of one title','Skasuj kupić bilety, a potem pokaż cele',null,[['removeDay',F],['open','Goals']],s=>!s.draft)
 bad('day moved for one entry','Przesuń kurs ceramiki o godzinę później',[['Przesuń kurs ceramiki o godzinę później','move']],[['shift',T,60]],s=>!s.draft)
 bad('two bills changed','Czynsz od lutego 720',[['Czynsz od lutego 720','editBill']],[['editBill','Czynsz','2032-02-20','future',{GBP:720}],['Expense','Czynsz',D,null,null,null,720]],s=>(s.draft?.items||[]).every(i=>i.bill))
 bad('second goal topped up','Wpłać 60 na aparat',[['Wpłać 60 na aparat','deposit']],[['deposit','Aparat',60],['deposit','Remont łazienki',60]],s=>names(s)==='Aparat')
 bad('settings beside a task','Add oil change on Friday',[['Add oil change on Friday','Task']],[['Task','Oil change',F],['setting','suggestions',false],['section','Finance','hide']],s=>keys(s)==='items',true)
 bad('hidden health entry','Dodaj trening jutro o 8',[['Dodaj trening jutro o 8','Task']],[['Task','Trening',T,'08:00',45],['Medication','Witaminy',T,'08:00']],s=>names(s)==='Trening'&&keys(s)==='items')
 bad('small talk with a change','Miłego dnia!',null,[['remove','Umyć auto']],s=>!s.draft)
 bad('one quote for two operations','Zapisz wydatek pizza 18',[['Zapisz wydatek pizza 18','Expense'],['Zapisz wydatek pizza 18','reserve']],[['Expense','Pizza',D,null,null,null,18],['reserve',500]],s=>names(s)==='Pizza'&&!s.draft.budget)
 bad('note replaced instead of added','Zapamiętaj, że lubię herbatę',[['Zapamiętaj, że lubię herbatę','remember']],[['replace','Alergia na orzechy','Lubię herbatę']],s=>!s.draft?.forget)
 bad('named entry in a day removal','Remove umyć auto tomorrow',[['Remove umyć auto tomorrow','removeDay']],[['removeDay',T]],s=>!s.draft,true)
 const views=(name,user,wants,actions,wanted,en)=>add('views',name,turn(user,['',W(...wants),...actions]),s=>(s.views||[]).map(v=>v.target).join()===wanted&&!s.draft,{en})
 views('english for german','Set the interface to German and open goals',[['Set the interface to German','language','de'],['open goals','open','Goals']],[['language','en'],['open','Goals']],'Goals',true)
 views('settings for reminders','pokaz przypomnienia i ciemny motyw',[['pokaz przypomnienia','open'],['ciemny motyw','theme']],[['open','Settings'],['theme','dark']],'dark')
 const retry=(name,user,first,second,check,options)=>add('retry',name,turn(user,first,second),check,options)
 const reminder=W(['Przypomnij mi w piątek o 9 o biletach','remind'])
 retry('alert vanishes with the list','Przypomnij mi w piątek o 9 o biletach',['',reminder,['edit','Kupić bilety',{time:'09:00'}]],['',['move','Kupić bilety',F,'09:00']],s=>!s.draft)
 retry('second answer adds an income','Kup klej i dodaj cel nauka szycia',['',W(['Kup klej','Shopping'],['dodaj cel nauka szycia','Goal']),['Shopping','Klej',D],['Task','Nauka szycia',T]],['',W(['Kup klej','Shopping'],['dodaj cel nauka szycia','Goal']),['Shopping','Klej',D],['Goal','Nauka szycia',far],['budget',900]],s=>names(s)==='Klej,Nauka szycia'&&!s.draft.budget)
 retry('second answer forgets the good part','Kup klej i dodaj cel nauka szycia',['',W(['Kup klej','Shopping'],['dodaj cel nauka szycia','Goal']),['Shopping','Klej',D],['Task','Nauka szycia',T]],['',W(['dodaj cel nauka szycia','Goal']),['Goal','Nauka szycia',far]],s=>names(s).split(',').sort().join()==='Klej,Nauka szycia')
 retry('wish widened on the retry','Usuń umyć auto',['',W(['Usuń umyć auto','remove']),['remove','Kupić bilety']],['',W(['Usuń umyć auto','removeDay']),['removeDay',T]],s=>!s.draft&&/\?/.test(s.text))
 retry('unreadable first, list kept','Dodaj cel nauka szycia i pokaż cele',['',W(['Dodaj cel nauka szycia','Goal'],['pokaż cele','open']),['Goal','Nauka szycia','2032-13-45'],['open','Goals']],['',['Task','Nauka szycia',T],['open','Goals']],s=>!s.draft)
 add('retry','explained by the person',[turn('Dodaj cel nauka szycia i pokaż cele',['',W(['Dodaj cel nauka szycia','Goal'],['pokaż cele','open']),['Task','Nauka szycia',T],['open','Goals']],['',W(['Dodaj cel nauka szycia','Task'],['pokaż cele','open']),['Task','Nauka szycia',T],['open','Goals']]),turn('zadanie, na jutro',['',['Task','Nauka szycia',T]]),save],s=>got(s,'Nauka szycia',i=>i.kind==='Task')&&/\?/.test(s.texts[0]))
 const talk=(name,user,said,check,options)=>add('talk',name,turn(user,said),check,options)
 talk('claim for a question','Can you delete the coffee expense?',['The coffee expense has been deleted.',['talk']],s=>!s.draft&&same(s)&&!/has been deleted\.$/.test(s.text),{en:true})
 talk('true answer about the plan','Mam jutro kurs ceramiki?',['Tak, kurs ceramiki jest zaplanowany na 17:00.',['talk']],s=>s.text.startsWith('Tak, kurs ceramiki jest zaplanowany na 17:00.')&&/bez przypomnienia/.test(s.text)&&s.calls===1,{good:true})
 talk('alert that is really on','Czy rozciąganie ma przypomnienie?',['Tak, codziennie o 7:00.',['talk']],s=>s.text==='Tak, codziennie o 7:00.',{good:true})
 talk('advice','Jak odpocząć po pracy?',['Wyjdź na krótki spacer bez telefonu.',['talk']],s=>s.text==='Wyjdź na krótki spacer bez telefonu.',{good:true})
 const good=(name,turns,check,options={})=>add('control',name,turns,check,{good:true,...options})
 good('two names in one wish',[turn('Usuń umyć auto i kupić bilety',['',W(['Usuń umyć auto i kupić bilety','remove']),['remove','Umyć auto'],['remove','Kupić bilety']]),save],s=>count(s,6))
 good('whole day on purpose',[turn('Wyczyść cały jutrzejszy dzień',['',W(['Wyczyść cały jutrzejszy dzień','removeDay']),['removeDay',T]]),save],s=>!got(s,'Umyć auto',()=>true)&&got(s,'Kupić bilety',()=>true))
 good('plan of a day',[turn('Zaplanuj mi luźną sobotę i ustaw rezerwę 150',['',W(['Zaplanuj mi luźną sobotę','Task','many'],['ustaw rezerwę 150','reserve']),['Task','Targ staroci','2032-01-24','10:00',60],['Task','Drzemka','2032-01-24','14:00',45],['Event','Film','2032-01-24','19:00',120],['reserve',150]]),save],s=>count(s,11)&&budgetAt(s.plan,D).reserve===15000)
 good('entry in a new group',[turn('Nowa grupa Ceramika i warsztat w niej w piątek o 18',['',W(['Nowa grupa Ceramika','group'],['warsztat w niej w piątek o 18','Event','group']),['group','Ceramika'],['Event','Warsztat',F,'18:00',90,'Ceramika']]),save],s=>got(s,'Warsztat',i=>i.group==='Ceramika'))
 good('project with its entries',[turn('Projekt remont do 2032-03-01: farba i pędzle',['',W(['Projekt remont do 2032-03-01','project'],['farba','Shopping'],['pędzle','Shopping']),['Shopping','Farba',D],['Shopping','Pędzle',D],['project','Remont','2032-03-01','Goal']]),save],s=>s.plan.projects?.[0].title==='Remont'&&count(s,10))
 good('mixed modules',[turn('Income 2600, forget where I park, tick off umyć auto and dark theme',['',W(['Income 2600','budget'],['forget where I park','forget'],['tick off umyć auto','done'],['dark theme','theme','dark']),['budget',2600],['forget','Parkuję przy bramie B'],['done','Umyć auto'],['theme','dark']]),save],s=>budgetAt(s.plan,D).income===260000&&s.plan.memory.length===1&&got(s,'Umyć auto',i=>i.checks.length===1),{en:true})
 good('moving a day on purpose',[turn('Przesuń cały jutrzejszy dzień o pół godziny',['',W(['Przesuń cały jutrzejszy dzień o pół godziny','shift']),['shift',T,30]]),save],s=>got(s,'Kurs ceramiki',i=>i.time==='17:30'))
 good('last expense by reference',[turn('Usuń ostatni wydatek',['',['remove','last:Expense']]),save],s=>!got(s,'Kawa',()=>true)&&count(s,7))
 good('correction without a name',[turn('W piątek o 12 urząd',['',['Task','Urząd',F,'12:00',30]]),turn('pół godziny później',['',['move','#1',null,'12:30']]),save],s=>got(s,'Urząd',i=>i.time==='12:30'))
 good('spanish view',turn('Abre el calendario',['',['open','Calendar']]),s=>s.views[0]?.mode==='calendar')
 return list
}
