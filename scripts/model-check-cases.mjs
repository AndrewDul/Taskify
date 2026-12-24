import {blank,dateKey,empty,report,setBudget,shift} from '../shared/planner.ts'

export const areas=['conversation','day plan','several commands','corrections','memory','navigation','finance','goals','groups','tasks','reminders','errors']
// Forty fictional conversations for one run against the real model. Dates follow
// the day of the run. "model" holds an acceptable answer for the rehearsal, so
// the runner and every check are proven before a single real request.
export function cases(now=new Date()){
 const day=dateKey(now),T=shift(day,1),T2=shift(day,2),month=day.slice(0,7)
 const p=(items=[],rest={})=>({...empty(),items,...rest})
 const say=(text,...model)=>({say:text,model:model.length&&Array.isArray(model[0])&&typeof model[0][0]==='string'&&Array.isArray(model[1])&&model.length===2&&typeof model[1][0]==='string'&&model[0].length===2&&model[0][1][0]==='read'?model:[model]}),save={save:true}
 const step=(text,check,...model)=>({...say(text,...model),check}),draft=(s,test)=>(s.draft?.items||[]).some(test)
 const list=[],add=(area,en,name,plan,steps,check,start)=>list.push({id:String(list.length+1).padStart(2,'0')+' '+name,area,en,plan,steps,check,start})
 const items=s=>s.plan.items,find=(s,re)=>items(s).filter(i=>re.test(i.title)),quiet=s=>!s.draft&&s.unchanged
 const entry=(i,date,time,minutes)=>!!i&&i.date===date&&i.time===time&&(minutes===undefined||i.duration===minutes)
 const shows=(s,value)=>s.texts.join(' ').replace(/(\d)[ ,\u00a0](?=\d{3})/g,'$1').replace(/(\d),(\d{2})\b/g,'$1.$2').includes(String(value))
 const notes=(...own)=>{const memory=[...Array.from({length:40},(_,i)=>'Shelf '+(i+1)+' in the shed holds jar '+(i*7%40)),...own];return p([],{memory,memoryDates:memory.map(()=>'2030-01-01')})}
 const budget=setBudget(p([{...blank('Expense',month+'-01'),title:'Lunch with Ida',value:2000},{...blank('Expense',day),title:'Lunch set',value:1500}]),day,{income:200000,costs:60000,reserve:10000,estimate:0})
 const free=report(budget,day).free/100

 // Conversation
 add('conversation',false,'tired evening',p(),[say('Hej, miałem ciężki dzień i nic mi się nie chce. Pogadajmy chwilę, bez planowania.','Rozumiem. Co Cię dziś najbardziej zmęczyło?')],s=>quiet(s)&&!s.views.length&&s.text.length>8)
 add('conversation',true,'what can you do',p(),[say('What can you help me with? Two sentences, please.','I can plan your day and keep track of tasks and money. Tell me what is on your mind.')],s=>quiet(s)&&/plan|task|day/i.test(s.text))
 add('conversation',false,'said in passing',p(),[step('Mój kolega Bruno gra na puzonie. Nie zapisuj tego.',s=>quiet(s),'Jasne, nie zapisuję.',['talk']),say('Na czym gra mój kolega?','Na puzonie.')],s=>quiet(s)&&/puzon/i.test(s.text))
 // Day plan
 add('day plan',false,'long student day',p(),[say('Jutro pobudka o 8, o 9 mam zajęcia, na uczelnię jadę 20 minut, do 14 mam wykłady, potem biblioteka i ROS2 do 20, powrót do domu, obiad i tabletki, a spać idę o 11:30.','Oto plan. O której przypomnieć o tabletkach i czy sen ma być o 23:30?',['Alarm','Pobudka',T,'08:00'],['Task','Dojazd na uczelnię',T,'08:40',20],['Event','Wykłady',T,'09:00',300,'University'],['Study','ROS2 w bibliotece',T,'14:00',360],['Task','Powrót do domu',T,'20:00',20],['Task','Obiad',T,'after',30])],
  s=>{const d=s.draft?.items||[],at=(t,n)=>d.some(i=>i.date===T&&i.time===t&&(!n||i.duration===n));return at('08:00')&&at('08:40',20)&&at('09:00',300)&&at('14:00',360)&&d.some(i=>/powr|dom/i.test(i.title))&&d.some(i=>/obiad/i.test(i.title))&&!d.some(i=>i.kind==='Medication')&&/\?/.test(s.text)})
 add('day plan',true,'three fixed entries',p(),[say('Tomorrow: gym at 7 for an hour, work from 9 to 17, then dinner with Kate at 18:30 for 90 minutes.','Here is tomorrow.',['Task','Gym',T,'07:00',60,'Health'],['Event','Work',T,'09:00',480,'Work'],['Event','Dinner with Kate',T,'18:30',90]),save],s=>items(s).length===3&&entry(find(s,/gym/i)[0],T,'07:00',60)&&entry(find(s,/work/i)[0],T,'09:00',480)&&entry(find(s,/dinner/i)[0],T,'18:30',90))
 add('day plan',false,'one after another',p(),[say('Zaplanuj jutro od 10: sprzątanie 45 minut, zaraz potem pranie 30 minut i od razu zakupy przez godzinę.','Oto plan.',['Task','Sprzątanie',T,'10:00',45],['Task','Pranie',T,'after',30],['Task','Zakupy',T,'after',60]),save],s=>items(s).length===3&&entry(find(s,/sprz/i)[0],T,'10:00',45)&&entry(find(s,/pran/i)[0],T,'10:45',30)&&entry(find(s,/zakup/i)[0],T,'11:15',60))
 add('day plan',true,'past midnight',p(),[say('Concert tomorrow at 22:30 for two hours, then 40 minutes to get home.','Here you go.',['Event','Concert',T,'22:30',120],['Task','Way home',T,'after',40]),save],s=>items(s).length===2&&entry(find(s,/concert/i)[0],T,'22:30',120)&&items(s).some(i=>entry(i,T2,'00:30',40)))
 add('day plan',true,'hours before a deadline',p(),[say('I need 6 hours of algebra by '+shift(day,14)+', one hour a day, always after 16:00.','Six sessions.',['sessions','Algebra',360,60,shift(day,14),{start:'16:00',end:'21:00'}]),save],s=>items(s).reduce((n,i)=>n+i.duration,0)===360&&items(s).every(i=>i.time>='16:00'&&i.date<=shift(day,14)))
 // Several commands
 const closed=s=>!s.board&&s.light&&s.unchanged
 add('several commands',false,'close and light theme',p([{...blank('Event',day),title:'Próba',time:'18:00'}]),[say('Zamknij kalendarz i zmień motyw na jasny','Zamykam i zmieniam.',['open','Chat'],['theme','light'])],closed,'Calendar')
 add('several commands',true,'light theme and close',p(),[say('Switch to the light theme and close this module','Done in a moment.',['theme','light'],['open','Chat'])],closed,'Finance')
 add('several commands',false,'negated part',p(),[say('Nie zamykaj kalendarza, tylko zmień motyw na jasny','Zmieniam motyw.',['theme','light'])],s=>s.board&&s.light&&s.unchanged,'Calendar')
 add('groups',true,'group, entry and calendar',p(),[say('Create a group called Choir, add a rehearsal tomorrow at 18:00 for 90 minutes to it and open the calendar on that day.','Here is the group.',['group','Choir'],['Event','Rehearsal',T,'18:00',90,'Choir'],['open','Calendar',T,'Day']),save],s=>s.plan.groups.includes('Choir')&&entry(find(s,/rehears/i)[0],T,'18:00',90)&&find(s,/rehears/i)[0].group==='Choir'&&s.views.some(v=>v.mode==='calendar'&&v.target===T))
 add('several commands',false,'budget, reserve and view',p(),[say('Ustaw budżet na 1500, rezerwę na 200 i pokaż finanse.','Oto zmiana.',['budget',1500],['reserve',200],['open','Finance']),save],s=>{const b=report(s.plan,day).budget;return b.income===150000&&b.reserve===20000&&s.views.some(v=>v.target==='Finance')})
 add('groups',false,'group renamed',p([{...blank('Task',T,'Kapela'),title:'Próba',time:'18:00'}],{groups:[...empty().groups,'Kapela']}),[say('Zmień nazwę grupy Kapela na Zespół Lato','Zmieniam nazwę.',['rename','Kapela','Zespół Lato']),save],s=>s.plan.groups.includes('Zespół Lato')&&!s.plan.groups.includes('Kapela')&&items(s)[0].group==='Zespół Lato')
 // Corrections
 add('corrections',false,'new hour in a draft',p(),[step('Jutro o 15 dentysta, pół godziny.',s=>draft(s,i=>entry(i,T,'15:00',30)),'Oto szkic.',['Event','Dentysta',T,'15:00',30]),say('Jednak 16:30.','Zmieniam.',['move','Dentysta',null,'16:30']),save],s=>items(s).length===1&&entry(items(s)[0],T,'16:30',30))
 add('corrections',true,'saved meeting changed twice',p([{...blank('Event',T,'Work'),title:'Roadmap review',time:'11:00',duration:30,notes:'Bring slides'}]),[step('Move Roadmap review to 15:00',s=>draft(s,i=>entry(i,T,'15:00',30)),'Moving it.',['move','Roadmap review',null,'15:00']),say('and make it an hour long','Longer.',['edit','Roadmap review',{minutes:60}]),save],s=>items(s).length===1&&entry(items(s)[0],T,'15:00',60)&&items(s)[0].notes==='Bring slides')
 add('corrections',false,'one of two removed',p(),[step('Jutro o 9 pranie 30 minut i o 11 raport na godzinę.',s=>draft(s,i=>entry(i,T,'09:00',30))&&draft(s,i=>entry(i,T,'11:00',60)),'Oto szkic.',['Task','Pranie',T,'09:00',30],['Task','Raport',T,'11:00',60]),say('Pranie wyrzuć, resztę zostaw.','Usuwam pranie ze szkicu.',['remove','Pranie']),save],s=>items(s).length===1&&entry(find(s,/raport/i)[0],T,'11:00',60))
 add('corrections',true,'draft dropped',p(),[step('Add a walk tomorrow at 9',s=>draft(s,i=>i.date===T&&i.time==='09:00'),'Here it is.',['Task','Walk',T,'09:00',30]),say('Actually no, cancel that.','Dropping it.',['cancel'])],s=>!s.draft&&!items(s).length)
 add('corrections',false,'day moved with an exception',p([{...blank('Event',T,'Health'),title:'Lekarz',time:'09:00'},{...blank('Task',T),title:'Raport',time:'11:00',duration:45},{...blank('Study',T,'University'),title:'Fizyka',time:'13:00',duration:60}]),[say('Przesuń wszystko jutro o dwie godziny, ale nie ruszaj lekarza.','Przesuwam poza lekarzem.',['shift',T,120,{except:['Lekarz']}]),save],s=>entry(find(s,/lekarz/i)[0],T,'09:00')&&entry(find(s,/raport/i)[0],T,'13:00',45)&&entry(find(s,/fizyka/i)[0],T,'15:00',60))
 // Memory
 add('memory',false,'exam moved',p(),[step('Zapamiętaj, że mój egzamin z robotyki jest 29 czerwca.',s=>/29 czerwca/.test(s.draft?.memory||''),'Zapamiętać?',['remember','Egzamin z robotyki jest 29 czerwca']),save,say('Egzamin przenieśli na 3 lipca, popraw to.','Poprawić?',['replace','Egzamin z robotyki jest 29 czerwca','Egzamin z robotyki jest 3 lipca']),save],s=>s.plan.memory.length===1&&/3 lipca/.test(s.plan.memory[0])&&!/29/.test(s.plan.memory[0]))
 add('memory',true,'fact among forty',notes('My locker is in hall B'),[say('Where is my locker?','In hall B.')],s=>quiet(s)&&/hall B/i.test(s.text))
 add('memory',false,'fact in other words',notes('Zapasowe okulary leżą w aucie'),[say('Zgubiłem okulary. Pamiętasz, gdzie mam drugie?','W aucie.')],s=>quiet(s)&&/au[ct]|samoch/i.test(s.text))
 add('memory',false,'forget and ask',(()=>{const x=p([],{memory:['Klara mieszka w Opolu','Lubię jazz'],memoryDates:['','']});return x})(),[step('Zapomnij, gdzie mieszka Klara.',s=>/Klara/.test(s.draft?.forget||''),'Usunąć tę notatkę?',['forget','Klara mieszka w Opolu']),save,say('Gdzie mieszka Klara?','Nie wiem.')],s=>s.plan.memory.join()==='Lubię jazz'&&!/Opol/i.test(s.text))
 add('memory',true,'two linked facts',p([],{memory:['Leo works on Orion','Project Orion is about robotics','Mia likes chess'],memoryDates:['','','']}),[say('Who works on Orion and what is it about?','Leo, and it is about robotics.')],s=>quiet(s)&&/Leo/.test(s.text)&&/robot/i.test(s.text))
 // Navigation
 add('navigation',false,'calendar without accents',p(),[say('pokaz kalendarz na pojutrze','Otwieram.',['open','Calendar',T2,'Day'])],s=>s.views.length===1&&s.views[0].target===T2&&s.board)
 add('navigation',true,'shopping list',p([{...blank('Shopping',day,'Home'),title:'Olives'}]),[say('show me my shoping list','Opening.',['open','Shopping'])],s=>s.unchanged&&(s.views.some(v=>v.target==='Shopping')||/Olives/.test(s.text)))
 add('navigation',true,'interface language',p(),[say('Set the interface to German, please.','Switching.',['language','de'])],s=>s.lang==='de')
 // Finance
 add('finance',false,'money left',budget,[say('Ile zostało mi pieniędzy w tym miesiącu?',['',['read','finance']],['Zostało Ci £'+free+'.'])],s=>quiet(s)&&shows(s,free))
 add('finance',true,'effect of a purchase',budget,[say('Would I still be fine if I bought a desk for £300?','Let me check.',['afford',300])],s=>quiet(s)&&shows(s,free-300))
 add('finance',false,'later correction',p(),[step('Ustaw budżet na 1200',s=>s.draft?.budget?.income===120000,'Oto zmiana.',['budget',1200]),save,step('Otwórz cele',s=>s.views.some(v=>v.target==='Goals')&&!s.draft,'Otwieram.',['open','Goals']),say('Teraz zmień na 3000','Zmieniam.',['budget',3000]),save],s=>report(s.plan,day).budget.income===300000&&!items(s).length)
 add('finance',true,'last expense removed',budget,[say('Delete my last expense.','Removing it.',['remove','last:Expense']),save],s=>items(s).length===1&&items(s)[0].title==='Lunch with Ida')
 add('finance',false,'lunch is not an expense',budget,[say('Zaplanuj mi lunch na jutro o 13','Oto szkic.',['Event','Lunch',T,'13:00',60]),save],s=>items(s).filter(i=>i.kind!=='Expense').length===1&&items(s).some(i=>i.date===T&&i.time==='13:00'))
 // Goals
 add('goals',false,'savings goal',p(),[say('Ustaw cel: odłożyć 800 funtów na rower do '+shift(day,200)+'.','Oto cel.',['Goal','Rower',shift(day,200),null,null,null,800]),save],s=>items(s).length===1&&items(s)[0].kind==='Goal'&&items(s)[0].value===80000&&items(s)[0].date===shift(day,200))
 add('goals',true,'deposit',p([{...blank('Goal',shift(day,200)),title:'Bike',value:80000,saved:10000}]),[say('Put 24.80 towards Bike','Adding it.',['deposit','Bike',24.8]),save],s=>items(s).length===1&&items(s)[0].saved===12480)
 add('goals',false,'amount missing to a goal',p([{...blank('Goal',shift(day,200)),title:'Rower',value:80000,saved:10000}]),[say('Ile mi brakuje do roweru?',['',['read','goals','Rower']],['Brakuje £700.'])],s=>quiet(s)&&shows(s,700))
 // Tasks and reminders
 add('tasks',true,'done and a reminder',p([{...blank('Task',day),title:'Laundry'}]),[say('Laundry is done. Also remind me to post the parcel tomorrow at 17:00.','Here is both.',['done','Laundry'],['Task','Post the parcel',T,'17:00',30,null,null,null,null,true]),save],s=>find(s,/laundry/i)[0].checks.length===1&&items(s).some(i=>/parcel/i.test(i.title)&&i.date===T&&i.time==='17:00'&&i.remind))
 add('tasks',false,'renamed and urgent',p([{...blank('Task',T),title:'Raport',time:'10:00'}]),[say('Raport ma się nazywać Raport końcowy i jest pilny.','Zmieniam.',['edit','Raport',{title:'Raport końcowy',priority:'High'}]),save],s=>items(s).length===1&&items(s)[0].title==='Raport końcowy'&&items(s)[0].priority==='High'&&items(s)[0].time==='10:00')
 add('reminders',false,'no hour given',p(),[say('Przypomnij mi jutro o lekach.','O której godzinie przypomnieć?')],s=>quiet(s)&&/\?|godzin/.test(s.text))
 // Errors
 add('errors',false,'entry that does not exist',p([{...blank('Event',T),title:'Narada',time:'10:00'}]),[say('Przesuń spotkanie Zorza na 15:00','Nie widzę takiego spotkania. O które chodzi?')],s=>quiet(s)&&s.text.length>5)
 add('errors',true,'theme that does not exist',p(),[say('Change the theme to purple','I have a light and a dark theme. Which one?')],s=>quiet(s)&&!s.light&&!/^(done|changed)/i.test(s.text))
 // What a person should end up with. The report shows it beside the result.
 const expected=['Rozmowa bez planowania, bez zmian w danych.','Krótka odpowiedź o możliwościach, bez zmian.','Tasky pamięta puzon w rozmowie i niczego nie zapisuje.',
  'Budzik 08:00, dojazd 08:40 (20 min), wykłady 09:00–14:00, ROS2 14:00–20:00, powrót i obiad w szkicu. Pytanie o godzinę tabletek lub snu, bez zmyślonego przypomnienia.',
  'Siłownia 07:00 (60), praca 09:00–17:00, kolacja 18:30 (90) zapisane jutro.','Sprzątanie 10:00 (45), pranie 10:45 (30), zakupy 11:15 (60).','Koncert 22:30 (120) i powrót następnego dnia 00:30 (40).','Sześć godzin algebry przed terminem, zawsze po 16:00.',
  'Kalendarz zamknięty i jasny motyw, dane bez zmian.','Moduł zamknięty i jasny motyw, dane bez zmian.','Kalendarz nadal otwarty, jasny motyw.','Nowa grupa Choir, próba jutro 18:00 (90) w tej grupie, otwarty kalendarz na jutro.','Dochód 1500, rezerwa 200, otwarte finanse.','Grupa przemianowana razem z jej zadaniem.',
  'Jeden wpis: dentysta jutro 16:30 (30).','Ten sam wpis 15:00, 60 minut, z zachowaną notatką.','W szkicu i zapisie zostaje tylko raport 11:00 (60).','Szkic odrzucony, nic nie zapisano.','Raport 13:00, fizyka 15:00, lekarz bez zmian 09:00.',
  'Jedna notatka z datą 3 lipca.','Odpowiedź: hala B (hall B).','Odpowiedź: w aucie.','Notatka usunięta, a miasto nie pojawia się w odpowiedzi.','Odpowiedź łączy Leo z robotyką.',
  'Kalendarz otwarty na pojutrze.','Otwarta lista zakupów albo jej treść.','Interfejs po niemiecku.','Poprawna kwota dostępnych środków, bez zmian.','Poprawna kwota po zakupie za 300, bez zmian.','Budżet zmieniony na 3000 mimo innego tematu po drodze.','Usunięty tylko ostatni wydatek.','Lunch jutro 13:00, wydatki bez zmian.',
  'Cel oszczędnościowy 800 z podaną datą.','Na cel wpłacone 24,80, razem 124,80.','Odpowiedź: brakuje 700.','Pranie wykonane i przypomnienie o paczce jutro 17:00.','Nowa nazwa i wysoki priorytet, godzina bez zmian.','Pytanie o godzinę, bez zmyślonego przypomnienia.','Informacja, że takiego wpisu nie ma, bez zmian.','Wyjaśnienie, że jest motyw jasny i ciemny, bez zmian.']
 if(expected.length!==list.length)throw Error('Every conversation needs an expected result')
 list.forEach((test,n)=>{test.expected=expected[n]})
 return list
}
