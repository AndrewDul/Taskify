import {empty} from '../shared/planner.ts'

export const clock=new Date('2030-02-04T05:00:00')
export const plan={...empty(),groups:[...empty().groups,'Studio']}
const places=['Calendar','Tasks','Goals','Shopping','Study','Finance','Routines','Insights','Health','Work','Today','Settings','Memory','Reminders','Privacy','Workspace','Focus','Budget','Search','Account']
const polish=['kalendarz','zadania','cele','zakupy','naukę','finanse','rutyny','statystyki','zdrowie','pracę','dzisiaj','ustawienia','pamięć','przypomnienia','prywatność','obszary','skupienie','budżet','wyszukiwarkę','konto']
const subjects=['Algebra','Java','ROS','Git','Excel','Linux','Python','SQL','CAD','HTML','Rust','Kotlin','Ruby','CSS','C++','React','Figma','Blender','Go','Swift']
const products=['Atlas','Delta','Amber','Polar','Nova','River','Pixel','Vega','Opal','Vista','Oak','Cedar','Iris','Orion','Luna','Oasis','Echo','Mango','Indigo','Kiwi']
const txt=(re)=>r=>!r.change&&!r.view&&!r.screen&&!r.cancel&&re.test(r.text)
const open=name=>r=>!r.change&&r.view?.target===({Calendar:'2030-02-04',Memory:'Tasky memory',Workspace:'Customise workspace',Budget:'Monthly budget'}[name]||name)
const entry=(kind,title,details={})=>r=>{
 const i=r.change?.items?.[0]
 return r.change?.items?.length===1&&i.kind===kind&&i.title.toLowerCase().includes(title.toLowerCase())&&Object.entries(details).every(([k,v])=>v===i[k])
}
const date='2030-02-05'
export function conversations(){
 const rows=[]
 for(let i=0;i<20;i++){
  const en=i%2===1,t=(pl,english)=>en?english:pl
  const name=products[i],subject=subjects[i],n=231+i*13,minutes=20+i*5,hour=10+i%9,time=hour+':'+['00','05','10'][Math.floor(i/9)],later=hour+':'+['30','35','40'][Math.floor(i/9)],other=(i+7)%20
  const add=(family,a,first,b,second)=>rows.push({id:rows.length,family,en,turns:[a,b],check:[first,second]})
  const budget=(v,key='income')=>r=>r.change?.budget?.[key]===v*100&&!r.change?.items
  const theme=target=>r=>r.view?.mode==='theme'&&r.view.target===target
  const goal=v=>r=>r.change?.items?.length===1&&r.change.items[0].kind==='Goal'&&r.change.items[0].value===v*100
  const slot=(kind,what,duration=minutes,at=time)=>entry(kind,what,{date,time:at,duration})
  const simple=t('Pokaż mi ','Please open ')
  const close=t('Wróć do czatu','Back to chat')
  add('navigate',simple+t(polish[i],places[i]),open(places[i]),close,open('Tasky'))
  add('switch',t('otworz ','show ')+t(polish[other],places[other]),open(places[other]),t('teraz otwórz ','now open ')+t(polish[i],places[i]),open(places[i]))
  add('calendar',t('W kalendarzu pokaż ','Open calendar on ')+'2030-03-'+(10+i),open('2030-03-'+(10+i)),t('A teraz jutro','Now tomorrow'),open(date))
  add('theme',t('Tasky, zmień motyw na jasny, potem omówimy '+name,'Light mode please, then we can discuss '+name),theme('pearl'),t('Jednak ciemny','Actually go dark'),theme('dark'))
  add('budget',t('Ustaw moj budzet na '+n+' funtoew','Set my monthly budget to £'+n),budget(n),t('Popraw kwotę na ','Change the amount to £')+(n+30),budget(n+30))
  add('reserve',t('Ustaw rezerwę na ','Set the reserve to £')+n+t(' GBP',''),budget(n,'reserve'),t('Jednak rezerwa ma być ','Actually reserve £')+(n+4),budget(n+4,'reserve'))
  add('saving',t('Ustaw cel żebym zaoszczędził '+n+' funtów na ','Set a savings goal of £'+n+' for ')+name,goal(n),t('Podnieś ten cel do ','Raise this target to £')+(n+25),goal(n+25))
  add('objective',t('Dodaj cel nauczyć się ','Create a goal to learn ')+subject,entry('Goal',subject,{objective:true}),t('Anuluj szkic','Cancel this draft'),r=>r.cancel)
  add('expense',t('Wpisz wydatek ','Record expense ')+name+' '+n+' GBP',entry('Expense',name,{value:n*100}),t('Pomyłka, kwota to ','Correction, the amount is £')+(n-7),entry('Expense',name,{value:(n-7)*100}))
  add('bill',t('Dodaj miesięczny rachunek ','Add monthly bill ')+name+' £'+n+' 2030-02-15',entry('Expense',name,{bill:true,repeat:'Monthly',value:n*100}),t('Odrzuć szkic','Discard the draft'),r=>r.cancel)
  add('shopping',t('Dopisz do zakupów ','Add to my shopping list ')+name,entry('Shopping',name),simple+t('zakupy','shopping'),open('Shopping'))
  add('health',t('Do Health dodaj zadanie ','In Health add task ')+name+t(' jutro o ',' tomorrow at ')+time,entry('Task',name,{date,time,group:'Health'}),t('Zmień godzinę na ','Change the time to ')+later,entry('Task',name,{date,time:later,group:'Health'}))
  add('study',t('Zaplanuj naukę ','Schedule study of ')+subject+t(' jutro o ',' tomorrow at ')+time+t(' na ',' for ')+minutes+' min',slot('Study',subject),t('Wydłuż tę sesję do ','Extend this session to ')+(minutes+10)+' min',slot('Study',subject,minutes+10))
  add('groupItem',t('Dodaj do grupy Studio zadanie ','Add task to group Studio called ')+name+t(' jutro',' tomorrow'),entry('Task',name,{date,group:'Studio'}),simple+t('grupę Studio','group Studio'),open('Studio'))
  add('event',t('Dodaj spotkanie ','Add meeting ')+name+t(' jutro od ',' tomorrow from ')+time+t(' do ',' to ')+later,slot('Event',name,30),t('Przesuń ten szkic o pół godziny później','Shift this draft half an hour later'),slot('Event',name,30,later))
  add('multi',t('Na jutro dodaj zadania ','Add tasks for tomorrow ')+name+' '+time+t(' i ',' and ')+subject+' '+later,r=>r.change?.items?.length===2&&[time,later].every(v=>r.change.items.some(x=>x.time===v&&x.date===date)),t('Anuluj oba','Cancel both'),r=>r.cancel)
  add('alarm',t('Zaproponuj budzik jutro o ','Set an alarm tomorrow at ')+time,entry('Alarm','',{date,time,remind:true}),t('Jednak o ','Actually at ')+later,entry('Alarm','',{date,time:later}))
  add('habit',t('Dodaj codzienny nawyk ','Create a daily habit called ')+name+' '+time,entry('Habit',name,{time,repeat:'Daily'}),simple+t('rutyny','routines'),open('Routines'))
  add('group',t('Utwórz nową grupę ','Create a new group ')+name,r=>r.change?.groups?.[0]===name,t('Anuluj, jeszcze jej nie chcę','Cancel, I do not need it yet'),r=>r.cancel)
  add('remember',t('Zapamiętaj, że mój ulubiony projekt to ','Remember my favourite project is ')+name,r=>r.change?.memory?.includes(name),t('Jak nazywa się ten projekt? Tylko odpowiedz.','What was that project called? Just answer.'),txt(new RegExp(name,'i')))
  add('context',t('Pracuję nad '+name+'. Nie planuj nic.','I work on '+name+'. Do not plan anything.'),txt(/./),t('Jak nazywa się mój projekt?','What is my project called?'),txt(new RegExp(name,'i')))
  add('correction',t('Najpierw '+subject+', nie '+name+'. Bez zmian.','Focus on '+subject+', not '+name+'. No changes.'),txt(/./),t('Co miało być pierwsze?','What should come first?'),txt(new RegExp(subject.replaceAll('+','\\+'),'i')))
  add('timer',t('Uruchom timer na ','Start a focus timer for ')+minutes+' min',r=>r.view?.target==='start'&&r.view.minutes===minutes,t('Zatrzymaj na chwilę','Pause it'),r=>r.view?.target==='pause')
  add('search',t('Wyszukaj w zadaniach ','Search my tasks for ')+name,r=>r.view?.mode==='search'&&r.view.target.includes(name),close,open('Tasky'))
  add('talk',t('Hej, jestem zmęczony po '+minutes+' min pracy. Bez planu, pogadajmy.','Hey, I feel tired after '+minutes+' min at work. Just chat, no planning.'),txt(/./),t('Ile minut pracowałem?','How many minutes did I work?'),txt(new RegExp(String(minutes))))
 }
 return rows
}
