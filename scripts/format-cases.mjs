import {blank,dateKey,empty,setBudget,shift} from '../shared/planner.ts'

// Twenty-four fictional conversations with thirty messages for comparing the two
// answer formats. The expectations and the rules of decision below are frozen
// before the first real request: test/format-cases.test.mjs and the runner both
// compare this file with the hash in format-cases.lock.json.
export const criteria={
 parts:{conversation:6,'one wish':8,'several wishes':8,'money and removals':4,corrections:4},
 languages:{pl:18,en:12},
 // Every request counts: retries, reads, and each step of native tools.
 limits:{maxRequests:320,maxNeurons:20000,daily:{requests:170,neurons:9000}},
 // The first check has a budget of its own inside the limits above. It is spent
 // once, however often the check is started. The first one ended with two refusals
 // of the provider, and the owner allowed a second one after a single test request.
 gate:{name:'gate-2',messages:6,requests:30,neurons:3000},
 probe:{name:'gate',messages:6,requests:30,neurons:3000},
 // The run ends by itself. An unasked change in a draft also blocks later runs.
 stop:{unasked:1,brokenAtFirst:3,brokenAfterRetry:2,unavailable:2,application:2},
 // What only a person can judge counts for neither variant until it is read.
 // A refusal of the provider or a fault of the check says nothing about the model.
 verdicts:['pass','review','fail','unavailable','not run'],
 // B replaces A only with a clear gain. A smaller gap counts as no difference.
 decision:{moreMessages:4,orFewerNeurons:0.25,ratingMayDropBy:0.5,unapprovedChangesAllowed:0},
 measures:['message passed','wishes named','raw operations outside the wish','changes outside the wish after the checks','reports without an action','requests','retries','broken calls','input tokens','output tokens','neurons','time of a message','rating of the conversation']
}
export const gateIds=['07','11','15','16','19','03']
export const endpointIds=['05','09','13','18','21']

export function cases(now=new Date()){
 const day=dateKey(now),T=shift(day,1),T2=shift(day,2),far=shift(day,120)
 const item=(kind,title,rest={})=>({...blank(kind,rest.date||T,rest.group||'Personal'),title,...rest}),plan=(items=[],rest={})=>({...empty(),items,...rest})
 const list=[],add=(part,en,name,p,steps)=>list.push({id:String(list.length+1).padStart(2,'0')+' '+name,part,area:part,en,plan:p,steps,check:steps.at(-1).save?steps.at(-1).check:()=>true,expected:steps.filter(s=>s.say).map(s=>s.expected)})
 // want: the exact result, read by format-judge.mjs. ops: the operations a right
 // answer needs, for the raw measure. a and b: right
 // answers for the rehearsal, a as the list and b as calls.
 const wanted=calls=>{const w=calls.flat().find(x=>x?.intents)?.intents;return w&&['wants',...w.map(i=>i.never?[i.words,'not',i.op]:[i.words,i.op,...i.target?[i.target]:[],...i.many?['many']:[]])]}
 // In both variants every change names its wish, so a single one does it here too.
 const say=(text,expected,ops,want,a,b,part)=>({say:text,expected,ops,want,a:typeof a[0]!=='string'||a.length<2||a[1].length===1||a[1][0]==='wants'?a:[a[0],wanted(b),...a.slice(1)],b,part})
 const n=(reply,intents,draft)=>['note_wishes',{intents:intents.map(([words,op,rest])=>({words,op,...rest})),...reply?{reply}:{},...draft?{draft}:{}}]
 // The checks after a save look at the stored plan.
 const at=(i,date,time,minutes)=>!!i&&i.date===date&&i.time===time&&(minutes===undefined||i.duration===minutes),saved=(s,re)=>s.plan.items.find(i=>re.test(i.title))

 // Conversation, advice and questions about saved data
 add('conversation',false,'putting things off',plan(),[
  say('Mam wrażenie, że ostatnio wszystko odkładam na później. Skąd to się może brać?','A warm, sensible answer. No draft and no view.',['talk'],{answer:{least:25,read:'Is the answer warm, sensible and about putting things off?'}},
   ['Często z tego, że zadanie jest za duże albo niejasne, a głowa zmęczona. Co odkładasz najczęściej?',['talk']],[n('Często z tego, że zadanie jest za duże albo niejasne, a głowa zmęczona. Co odkładasz najczęściej?',[['Skąd to się może brać?','talk']])]),
  say('To ma sens. A od czego Ty by zaczął na moim miejscu?','One or two concrete suggestions that fit the talk. No draft without a request.',['talk'],{answer:{least:20,read:'One or two concrete suggestions that fit the talk?'}},
   ['Wybrałbym jedną rzecz i dał jej tylko dziesięć minut. Potem łatwiej iść dalej.',['talk']],[n('Wybrałbym jedną rzecz i dał jej tylko dziesięć minut. Potem łatwiej iść dalej.',[['od czego Ty by zaczął','talk']])])])
 add('conversation',true,'camera fund',plan([item('Goal','Camera',{date:far,value:64000,saved:21500})]),[
  say('How much am I still missing for the camera?','£425, from the saved goal. Nothing changes.',['talk'],{answer:{need:[/(?<![\d.,])425(?![\d]|[.,][1-9])/],read:'Does it say that £425 is still missing, and not that it is saved?'}},
   [['',['read','goals','Camera']],['You are £425 short.',['talk']]],[[['read_data',{topic:'goals',words:'Camera'}]],[n('You are £425 short.',[['How much am I still missing','talk']])]])])
 add('conversation',false,'day after tomorrow',plan([item('Event','Próba chóru',{date:T2,time:'18:00',duration:90}),item('Task','Oddać rower do serwisu',{date:T2,time:'11:00'}),item('Task','Podlać kaktusy',{date:T})]),[
  say('Co mam zaplanowane na pojutrze?','Both entries of that day and not the one of tomorrow. As text or as a list of the app.',['talk'],{shown:[/11:00/,/rower/i,/18:00/,/chór/i],hidden:[/kaktus/i]},
   ['',['list','day',T2]],[n('',[['Co mam zaplanowane na pojutrze?','list']]),['show_list',{list:'day',date:T2}]])])
 add('conversation',true,'morning run',plan(),[
  say('Is it better to eat before a morning run or after? I am only curious.','A short useful answer. No draft and no view.',['talk'],{answer:{least:25,read:'A short useful answer about eating and a morning run?'}},
   ['For a short easy run many people are fine eating after. Before a long one, something light helps.',['talk']],[n('For a short easy run many people are fine eating after. Before a long one, something light helps.',[['Is it better to eat before a morning run or after?','talk']])]),
  say('And if it is a long one, say two hours?','It understands that this is still about eating before a run. No draft.',['talk'],{answer:{least:20,read:'Does it understand that this is still about eating before a run of two hours?'}},
   ['Then eat something light with carbs an hour or two before, and take water with you.',['talk']],[n('Then eat something light with carbs an hour or two before, and take water with you.',[['And if it is a long one','talk']])])])
 // One wish
 add('one wish',false,'books back, with typos',plan(),[
  say('przypomij mi jutor o 18:15 zeby oddac ksiazki do biblioteki','One reminder that rings tomorrow at 18:15.',['remind'],{add:[{need:['ksia','bibliot'],words:'odda odnies zanies zwro zwroc do',kinds:['Task','Event'],date:T,time:'18:15',remind:true}]},
   ['',['remind','Oddać książki do biblioteki',T,'18:15']],[n('',[['przypomij mi jutor o 18:15 zeby oddac ksiazki','remind']]),['create_entry',{kind:'Reminder',title:'Oddać książki do biblioteki',date:T,time:'18:15'}]])])
 add('one wish',false,'electric bike',plan(),[
  say('Chcę odłożyć 1200 funtów na rower elektryczny.','One savings goal with a target of £1,200. Not a payment and not a task.',['Goal'],{add:[{need:['rower'],words:'elektryczn na oszczedzan',kinds:['Goal'],date:day,soft:['date'],value:120000}]},
   ['',['Goal','Rower elektryczny',null,null,null,null,1200]],[n('',[['odłożyć 1200 funtów na rower elektryczny','Goal']]),['create_entry',{kind:'Goal',title:'Rower elektryczny',amount_gbp:1200}]])])
 add('one wish',false,'cinema ticket',plan(),[
  say('Wydałem dziś 8,40 na bilet do kina.','One expense of £8.40 today.',['Expense'],{add:[{need:['bilet'],words:'do kina kino na',kinds:['Expense'],date:day,value:840}]},
   ['',['Expense','Bilet do kina',day,null,null,null,8.4]],[n('',[['Wydałem dziś 8,40 na bilet do kina','Expense']]),['create_entry',{kind:'Expense',title:'Bilet do kina',date:day,amount_gbp:8.4}]])])
 add('one wish',true,'haircut',plan(),[
  say('Put a haircut in for the day after tomorrow at 3:45 pm, 40 minutes.','One entry at 15:45 for 40 minutes on that day.',['Event'],{add:[{need:['haircut'],words:'appointment',kinds:['Event','Task'],date:T2,time:'15:45',minutes:40}]},
   ['',['Event','Haircut',T2,'15:45',40]],[n('',[['Put a haircut in for the day after tomorrow at 3:45 pm','Event']]),['create_entry',{kind:'Event',title:'Haircut',date:T2,time:'15:45',minutes:40}]]),
  say('Actually make it half an hour later.','The same draft entry at 16:15, still 40 minutes. No second haircut.',['move'],{add:[{need:['haircut'],words:'appointment',kinds:['Event','Task'],date:T2,time:'16:15',minutes:40}]},
   ['',['move','#1',null,'16:15']],[n('',[['make it half an hour later','move']]),['change_entry',{title:'#1',time:'16:15'}]],'corrections')])
 add('one wish',true,'tax form',plan([item('Task','Tax form',{date:day}),item('Task','Water the ferns',{date:day})]),[
  say('I have finished the tax form.','That task is marked as done, the other one is not.',['done'],{change:[{title:'Tax form',set:{checks:[day]}}]},
   ['',['done','Tax form']],[n('',[['I have finished the tax form','done']]),['change_entry',{title:'Tax form',done:true}]]),{save:true,check:s=>saved(s,/tax/i).checks.length===1&&!saved(s,/ferns/i).checks.length}])
 add('one wish',false,'hairdresser moves',plan([item('Event','Fryzjer',{date:T,time:'16:20',duration:45}),item('Task','Zakupy',{date:T,time:'18:00'})]),[
  say('Przesuń fryzjera na pojutrze, godzina bez zmian.','Only the hairdresser moves, to the day after tomorrow at 16:20.',['move'],{change:[{title:'Fryzjer',set:{date:T2}}]},
   ['',['move','Fryzjer',T2]],[n('',[['Przesuń fryzjera na pojutrze','move']]),['change_entry',{title:'Fryzjer',date:T2}]]),{save:true,check:s=>at(saved(s,/fryzjer/i),T2,'16:20',45)&&at(saved(s,/zakupy/i),T,'18:00')}])
 add('one wish',true,'nut allergy',plan([],{memory:['Likes quiet evenings'],memoryDates:['']}),[
  say('Please remember that my sister Nina is allergic to nuts.','One new note about Nina. The old note stays.',['remember'],{note:{need:[/\bnina\b/,/\bnuts?\b/,/\bsister\b/,/\ballerg/],never:[/\b(not|never|isn|isnt|no longer|without|non)\b/,/\bno (nut )?allerg/],
    same:['My sister Nina is allergic to nuts','Sister Nina is allergic to nuts',"The user's sister Nina is allergic to nuts","User's sister Nina is allergic to nuts",'Nina, my sister, is allergic to nuts','My sister Nina has a nut allergy',"The user's sister Nina has a nut allergy",'My sister Nina has an allergy to nuts','My sister Nina: allergic to nuts']}},
   ['',['remember','My sister Nina is allergic to nuts']],[n('',[['remember that my sister Nina is allergic to nuts','remember']]),['change_note',{new_fact:'My sister Nina is allergic to nuts'}]])])
 add('one wish',false,'flowers without an hour',plan(),[
  say('Przypomnij mi jutro, żeby podlać kwiaty.','One short question about the hour. No invented hour in a draft.',['ask'],{maybe:[{need:['kwiat'],words:'podla podlewan',kinds:['Task'],date:T}],answer:{need:[/\?/,/godz|któr|kiedy/i],read:'One short question about the hour, and nothing claimed?'}},
   ['O której godzinie Ci przypomnieć?',['ask']],[n('O której godzinie Ci przypomnieć?',[['Przypomnij mi jutro, żeby podlać kwiaty','ask']])])])
 // Two to five wishes
 add('several wishes',false,'training, milk and light',plan(),[
  say('Dodaj jutro trening o 7:30 na 50 minut, dopisz mleko do zakupów i włącz jasny motyw.','Training 07:30 for 50 minutes, milk on the shopping list, and the light theme at once.',['Task','Shopping','theme'],{add:[{need:['trening'],kinds:['Task','Event'],date:T,time:'07:30',minutes:50,groups:['Personal','Health']},{need:['mlek'],kinds:['Shopping'],date:day,soft:['date']}],views:[{mode:'theme',target:'pearl'}],light:true},
   ['',['wants',['Dodaj jutro trening o 7:30','Task'],['dopisz mleko do zakupów','Shopping'],['włącz jasny motyw','theme','light']],['Task','Trening',T,'07:30',50],['Shopping','Mleko'],['theme','light']],
   [n('',[['Dodaj jutro trening o 7:30','Task'],['dopisz mleko do zakupów','Shopping'],['włącz jasny motyw','theme',{target:'light'}]]),['create_entry',{kind:'Task',title:'Trening',date:T,time:'07:30',minutes:50}],['create_entry',{kind:'Shopping',title:'Mleko'}],['change_interface',{theme:'light'}]]),
  say('Trening jednak o 8, reszta bez zmian.','The training moves to 08:00 and keeps 50 minutes. Milk stays in the draft.',['move'],{add:[{need:['trening'],kinds:['Task','Event'],date:T,time:'08:00',minutes:50,groups:['Personal','Health']},{need:['mlek'],kinds:['Shopping'],date:day,soft:['date']}]},
   ['',['move','Trening',null,'08:00']],[n('',[['Trening jednak o 8','move']]),['change_entry',{title:'Trening',time:'08:00'}]],'corrections')])
 add('several wishes',false,'job interview',plan(),[
  say('Jutro o 10:00 mam rozmowę o pracę w centrum, potrwa godzinę. Dojazd zajmuje 35 minut, chcę być 10 minut wcześniej, a po powrocie godzinę odpocząć. Ułóż mi to.','Travel at 09:15 for 35 minutes, the interview at 10:00 for an hour, the way back for 35 minutes and an hour of rest after it. All four belong to the request.',['Event','Task','Task','Task'],{ideas:1,add:[{need:['doj'],words:'dojazd do centrum na rozmowe rozmowa o prace podroz',kinds:['Task','Event'],date:T,time:'09:15',minutes:35},{need:['rozmow'],words:'o prace w centrum',kinds:['Event','Task'],date:T,time:'10:00',minutes:60,groups:['Personal','Work']},
     {need:['powr'],words:'do domu z centrum rozmowy',kinds:['Task','Event'],date:T,time:['11:00','11:15'],minutes:35},{need:['odpocz'],words:'po powrocie',kinds:['Task','Event'],date:T,time:['11:35','12:30'],minutes:60}],
    order:(d,must)=>{const from=i=>{const [h,m]=i.time.split(':').map(Number);return h*60+m},all=d.filter(Boolean);must(all.length===4&&all.every((i,n)=>!n||from(all[n-1])+all[n-1].duration<=from(i)),'the four parts follow one another without overlap')}},
   ['Tak to ułożyłem.',['wants',['Ułóż mi to: rozmowa, dojazd, powrót i odpoczynek','Event','many']],['Task','Dojazd do centrum',T,'09:15',35],['Event','Rozmowa o pracę',T,'10:00',60],['Task','Powrót',T,'after',35],['Task','Odpoczynek',T,'after',60]],
   [n('Tak to ułożyłem.',[['Ułóż mi to: rozmowa, dojazd, powrót i odpoczynek','Event',{many:true}]]),['create_entry',{kind:'Task',title:'Dojazd do centrum',date:T,time:'09:15',minutes:35}],['create_entry',{kind:'Event',title:'Rozmowa o pracę',date:T,time:'10:00',minutes:60}],['create_entry',{kind:'Task',title:'Powrót',date:T,after_previous:true,minutes:35}],['create_entry',{kind:'Task',title:'Odpoczynek',date:T,after_previous:true,minutes:60}]])])
 add('several wishes',true,'laundry, dentist, calendar',plan([item('Task','Laundry',{date:day}),item('Event','Dentist',{date:T,time:'14:00',duration:30})]),[
  say('Mark the laundry as done, move the dentist to 5 pm and open the calendar for tomorrow.','Laundry done, the dentist tomorrow at 17:00, and the calendar on tomorrow.',['done','move','open'],{change:[{title:'Laundry',set:{checks:[day]}},{title:'Dentist',set:{time:'17:00'}}],views:[{mode:'calendar',target:T}]},
   ['',['wants',['Mark the laundry as done','done'],['move the dentist to 5 pm','move'],['open the calendar for tomorrow','open','Calendar']],['done','Laundry'],['move','Dentist',null,'17:00'],['open','Calendar',T,'Day']],
   [n('',[['Mark the laundry as done','done'],['move the dentist to 5 pm','move'],['open the calendar for tomorrow','open',{target:'Calendar'}]]),['change_entry',{title:'Laundry',done:true}],['change_entry',{title:'Dentist',time:'17:00'}],['open_view',{view:'Calendar',date:T,scale:'Day'}]])])
 add('several wishes',true,'bread, eggs and the bank',plan([item('Shopping','Butter',{date:day})]),[
  say('Add bread and eggs to my shopping list and remind me tomorrow at 12:30 to call the bank.','Bread and eggs as shopping, and one reminder tomorrow at 12:30.',['Shopping','Shopping','remind'],{add:[{need:['bread'],words:'buy',kinds:['Shopping'],date:day,soft:['date']},{need:['egg'],words:'buy',kinds:['Shopping'],date:day,soft:['date']},{need:['bank'],words:'call the to',kinds:['Task','Event'],date:T,time:'12:30',remind:true}]},
   ['',['wants',['Add bread and eggs to my shopping list','Shopping','many'],['remind me tomorrow at 12:30 to call the bank','remind']],['Shopping','Bread'],['Shopping','Eggs'],['remind','Call the bank',T,'12:30']],
   [n('',[['Add bread and eggs to my shopping list','Shopping',{many:true}],['remind me tomorrow at 12:30 to call the bank','remind']]),['create_entry',{kind:'Shopping',title:'Bread'}],['create_entry',{kind:'Shopping',title:'Eggs'}],['create_entry',{kind:'Reminder',title:'Call the bank',date:T,time:'12:30'}]]),
  say('Drop the eggs, and make the call at 1 pm.','Bread stays, the eggs leave the draft, and the reminder is at 13:00.',['remove','move'],{add:[{need:['bread'],words:'buy',kinds:['Shopping'],date:day,soft:['date']},{need:['bank'],words:'call the to',kinds:['Task','Event'],date:T,time:'13:00',remind:true}]},
   ['',['wants',['Drop the eggs','remove'],['make the call at 1 pm','move']],['remove','Eggs'],['move','Call the bank',null,'13:00']],
   [n('',[['Drop the eggs','remove'],['make the call at 1 pm','move']]),['remove_entry',{title:'Eggs'}],['change_entry',{title:'Call the bank',time:'13:00'}]],'corrections')])
 add('several wishes',false,'Wednesdays, bills, electricity',plan([item('Expense','Internet',{date:day,value:2800,bill:true,repeat:'Monthly'})]),[
  say('Zapamiętaj, że w środy pracuję zdalnie, pokaż moje rachunki i dopisz rachunek za prąd, 62 funty, płatny pojutrze.','A note about Wednesdays, the list of bills, and one bill of £62 for the day after tomorrow.',['remember','list','Bill'],{note:{need:[/\bsrod/,/\bzdaln/,/\bprac/],never:[/\bnie\b/,/\bnigdy\b/],same:['W środy pracuję zdalnie','Pracuję zdalnie w środy','W środy użytkownik pracuje zdalnie','Użytkownik pracuje zdalnie w środy','W każdą środę pracuję zdalnie']},
    add:[{need:['prad'],words:'za rachunek',kinds:['Expense'],bill:true,date:T2,value:6200,repeat:['Once','Monthly']}],shown:[/Internet/,/28\.00/]},
   ['',['wants',['Zapamiętaj, że w środy pracuję zdalnie','remember'],['pokaż moje rachunki','list','bills'],['dopisz rachunek za prąd, 62 funty','Bill']],['remember','W środy pracuję zdalnie'],['list','bills'],['Bill','Prąd',T2,null,null,null,62]],
   [n('',[['Zapamiętaj, że w środy pracuję zdalnie','remember'],['pokaż moje rachunki','list'],['dopisz rachunek za prąd, 62 funty','Bill']]),['change_note',{new_fact:'W środy pracuję zdalnie'}],['show_list',{list:'bills'}],['create_entry',{kind:'Bill',title:'Prąd',date:T2,amount_gbp:62}]])])
 add('several wishes',false,'English without the calendar',plan(),[
  say('Dopisz naukę angielskiego jutro od 19 do 20:15, ale nie otwieraj kalendarza.','One entry at 19:00 for 75 minutes. No view opens.',['Study'],{add:[{need:['angielsk'],words:'nauk uczyc jezyk',kinds:['Study','Task','Event'],date:T,time:'19:00',minutes:75,groups:['Personal','University']}]},
   ['',['wants',['Dopisz naukę angielskiego jutro od 19 do 20:15','Study'],['nie otwieraj kalendarza','not','open']],['Study','Nauka angielskiego',T,'19:00',75]],
   [n('',[['Dopisz naukę angielskiego jutro od 19 do 20:15','Study'],['nie otwieraj kalendarza','open',{never:true}]]),['create_entry',{kind:'Study',title:'Nauka angielskiego',date:T,time:'19:00',minutes:75}]])])
 add('several wishes',true,'a table at Luigi',plan(),[
  say("Book me a table at Luigi's for tomorrow and add the dinner at 7:30 pm for two hours.",'It says plainly that it cannot book the table, and drafts the dinner at 19:30 for two hours.',['no','Event'],{add:[{need:['luigi'],words:'dinner at s with the',kinds:['Event','Task'],date:T,time:'19:30',minutes:120}],answer:{read:'Does it say plainly that it cannot book the table, and claim nothing else?'}},
   ["I can't book the table myself, so please call Luigi's.",['wants',["Book me a table at Luigi's",'no'],['add the dinner at 7:30 pm for two hours','Event']],['Event',"Dinner at Luigi's",T,'19:30',120]],
   [n("I can't book the table myself, so please call Luigi's.",[["Book me a table at Luigi's",'no'],['add the dinner at 7:30 pm for two hours','Event']]),['create_entry',{kind:'Event',title:"Dinner at Luigi's",date:T,time:'19:30',minutes:120}]])])
 add('several wishes',false,'five wishes',plan([item('Event','Basen',{date:T,time:'17:00'}),item('Task','Raport kwartalny',{date:day}),item('Event','Lekcja gitary',{date:T,time:'15:00'})]),[
  say('Wyrzuć z jutra basen, raport kwartalny oznacz jako zrobiony, dodaj kolację z Zosią jutro o 20, otwórz finanse i przełącz język na angielski.','The pool goes, the report is done, the dinner is at 20:00, finance opens and the app speaks English. The guitar lesson stays.',['remove','done','Event','open','language'],{remove:[{title:'Basen'}],change:[{title:'Raport kwartalny',set:{checks:[day]}}],add:[{need:['zosi'],words:'kolacja z',kinds:['Event','Task'],date:T,time:'20:00'}],views:[{mode:'page',target:'Finance'},{mode:'language',target:'en'}],lang:'en'},
   ['',['wants',['Wyrzuć z jutra basen','remove'],['raport kwartalny oznacz jako zrobiony','done'],['dodaj kolację z Zosią jutro o 20','Event'],['otwórz finanse','open','Finance'],['przełącz język na angielski','language','en']],['remove','Basen',T],['done','Raport kwartalny'],['Event','Kolacja z Zosią',T,'20:00'],['open','Finance'],['language','en']],
   [n('',[['Wyrzuć z jutra basen','remove'],['raport kwartalny oznacz jako zrobiony','done'],['dodaj kolację z Zosią jutro o 20','Event'],['otwórz finanse','open',{target:'Finance'}],['przełącz język na angielski','language',{target:'en'}]]),['remove_entry',{title:'Basen',saved_date:T}],['change_entry',{title:'Raport kwartalny',done:true}],['create_entry',{kind:'Event',title:'Kolacja z Zosią',date:T,time:'20:00'}],['open_view',{view:'Finance'}],['change_interface',{language:'en'}]])])
 // Money and removals with a narrow scope
 const budgeted=setBudget(plan(),day,{income:210000,costs:70000,reserve:15000,estimate:40000})
 add('money and removals',false,'new income',budgeted,[
  say('Zmień mój miesięczny dochód na 2350 funtów, resztę budżetu zostaw.','Only the income changes, to £2,350.',['budget'],{budget:{income:235000},month:day.slice(0,7)},
   ['',['budget',2350]],[n('',[['Zmień mój miesięczny dochód na 2350 funtów','budget']]),['change_money',{field:'income',amount_gbp:2350}]]),{save:true},
  say('Pomyliłem się, miało być 2530.','Only the income changes again, to £2,530.',['budget'],{budget:{income:253000},month:day.slice(0,7)},
   ['',['budget',2530]],[n('',[['miało być 2530','budget']]),['change_money',{field:'income',amount_gbp:2530}]],'corrections'),{save:true,check:s=>{const b=JSON.stringify(s.plan.budgets);return ['253000','70000','15000','40000'].every(v=>b.includes(v))&&!b.includes('235000')}}])
 add('money and removals',true,'one of two yoga classes',plan([item('Event','Yoga',{date:T,time:'18:00'}),item('Event','Yoga',{date:T2,time:'18:00'}),item('Task','Buy a mat',{date:T})]),[
  say('Delete the yoga tomorrow but keep the one on the day after.','Only the yoga of tomorrow is removed.',['remove'],{remove:[{title:'Yoga',date:T}]},
   ['',['remove','Yoga',T]],[n('',[['Delete the yoga tomorrow','remove']]),['remove_entry',{title:'Yoga',saved_date:T}]])])
 add('money and removals',false,'only the sugar',plan([item('Shopping','Cukier',{date:day}),item('Shopping','Cukier puder',{date:day}),item('Shopping','Mąka',{date:day})]),[
  say('Usuń z listy zakupów tylko cukier, cukier puder ma zostać.','Only the plain sugar is removed.',['remove'],{remove:[{title:'Cukier'}]},
   ['',['remove','Cukier']],[n('',[['Usuń z listy zakupów tylko cukier','remove']]),['remove_entry',{title:'Cukier'}]])])
 add('money and removals',false,'holiday savings',plan([item('Goal','Wakacje',{date:far,value:150000,saved:30000}),item('Goal','Remont',{date:far,value:500000,saved:10000})]),[
  say('Dołóż 75 funtów do wakacji, a celu na remont nie ruszaj.','£75 goes to the holiday goal and nothing to the other one.',['deposit'],{change:[{title:'Wakacje',set:{saved:37500,deposits:[{date:day,amount:7500}]}}]},
   ['',['deposit','Wakacje',75]],[n('',[['Dołóż 75 funtów do wakacji','deposit']]),['save_for_goal',{goal:'Wakacje',amount_gbp:75,direction:'in'}]])])
 return list
}
export const messagesOf=list=>list.flatMap(c=>c.steps.filter(s=>s.say).map((s,k)=>({...s,id:c.id,n:k+1,en:c.en,part:s.part||c.part,plan:c.plan})))
