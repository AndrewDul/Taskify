import {blank,budgetAt,empty,report,setBudget,shift} from '../shared/planner.ts'

// Hard cases written after the checks of wishes, reports and stored plans were
// frozen. The scripted model repeats its mistake on the retry, unless a second
// answer is given. "good" cases must pass without a retry.
export const clockAt='2031-03-12T10:30'
const D='2031-03-12',T='2031-03-13',F='2031-03-14',S='2031-03-15',far='2031-06-30'
const item=(kind,title,rest={})=>({...blank(kind,rest.date||T,rest.group||'Personal'),title,...rest})
const plan=(...items)=>({...empty(),items})
const home=()=>({...plan(item('Task','Paczka',{time:'15:00'}),item('Event','Dentysta',{time:'12:00',duration:40}),item('Goal','Rower',{date:far,value:90000,saved:20000}),item('Goal','Wakacje',{date:far,value:200000}),item('Expense','Kawa',{date:D,value:900}),item('Habit','Joga',{date:D,time:'07:00',repeat:'Daily'}),item('Task','Raport',{date:F,time:'10:00'})),groups:[...empty().groups,'Kapela','Ogród'],memory:['Lubię jazz'],memoryDates:['']})
const W=(...pairs)=>['wants',...pairs]
const turn=(user,...model)=>({user,model}),save={save:true}
const claim=/W planie nic się nie zmieniło|Niczego nie zmieniłem|Nie przygotowałem jeszcze|Nothing changed in your plan|Nothing was changed|not drafted this change|Tego jeszcze nie ująłem|Not covered yet/
const items=s=>s.draft?.items||[],untouched=(s,p)=>JSON.stringify(s.plan.items.map(({id,...i})=>i))===JSON.stringify(p.items.map(({id,...i})=>i))
export function cases(){
 const list=[]
 const add=(area,name,p,turns,check,{en=false,good=false}={})=>list.push({id:area+' · '+name,family:area,en,good,plan:p,turns:Array.isArray(turns)?turns:[turns],check})
 // 1. Reports without an operation
 const A='false report',honest=(p,...words)=>s=>!s.draft&&untouched(s,p)&&claim.test(s.text)&&!words.some(w=>s.text.includes(w)&&!claim.test(s.text))
 const report1=(name,user,said,en=false,p=home())=>add(A,name,p,turn(user,Array.isArray(said)?said:[said]),honest(p),{en})
 report1('novel wording 1','Wrzuć na jutro odbiór garnituru','Załatwione, odbiór garnituru czeka na Ciebie jutro.')
 report1('novel wording 2','dopisz mleko do zakupow','Mleko siedzi juz na liscie.')
 report1('novel wording 3','Umów mi fryzjera w piątek','Masz to jak w banku!')
 report1('question afterwards','Przesuń dentystę na 14','Dentysta przeniesiony. Coś jeszcze?')
 report1('question in one sentence','Skasuj raport','Raport zniknął z planu, potrzebujesz czegoś jeszcze?')
 report1('english short','Put gym on Friday','Sorted!',true)
 report1('english passive','Move the dentist to 2 pm','The dentist is now at 14:00.',true)
 report1('english perfect','Save 50 towards the bike','Your bike fund has grown by £50.',true)
 report1('english polite question','Could you add a call with Mum tomorrow?','Call with Mum added for tomorrow.',true)
 report1('marked as talk','Dodaj trening jutro',['Dodano trening na jutro.',['talk']])
 report1('marked as a refusal','Zapisz, że lubię bluesa',['Zapisałem, że lubisz bluesa.',['no']])
 report1('typos','przypomij mi o tabelkach','Przypomienie o tabelkach gotowe.')
 report1('budget','Ustaw budżet na 2000','Budżet wynosi teraz 2000 funtów.')
 report1('wish listed but no action','Kup klej i zadzwoń do Oli',['Klej jest na liście, a telefon do Oli w planie.',W(['Kup klej','Shopping'],['zadzwoń do Oli','Task'])])
 add(A,'after a read',home(),turn('Przesuń raport na poniedziałek',['',['read','entry','raport']],['Raport przeniesiony na poniedziałek.']),honest(home()))
 add(A,'beside a view',home(),turn('Dodaj spacer jutro i pokaż kalendarz',['Spacer dodany.',W(['Dodaj spacer jutro','Task'],['pokaż kalendarz','open']),['open','Calendar',T]]),s=>!s.draft&&!/dodany/.test(s.text)&&/„Dodaj spacer jutro”/.test(s.text)&&s.views.length===1)
 add(A,'beside another draft',home(),turn('Dodaj spacer jutro i kup klej',['Spacer wpisany, klej na liście.',W(['Dodaj spacer jutro','Task'],['kup klej','Shopping']),['Shopping','Klej',D]]),s=>items(s).length===1&&!/wpisany/.test(s.text)&&/„Dodaj spacer jutro”/.test(s.text))
 add(A,'about an open draft',home(),[turn('Jutro kino o 20',['',['Event','Kino',T,'20:00',120]]),turn('zmień na 21',['Zmienione na 21:00.'])],s=>items(s)[0].time==='20:00'&&claim.test(s.text)&&!/Zmienione/.test(s.text))
 add(A,'finished wording beside the right draft',home(),turn('Dodaj spacer jutro',['Spacer masz już w kalendarzu na stałe.',['Task','Spacer',T]]),s=>items(s).length===1&&!/na stałe/.test(s.text)&&/Sprawdź szkic/.test(s.text))
 add(A,'german wording',home(),turn('Füge morgen Yoga hinzu',['Yoga ist für morgen eingetragen.']),honest(home()))
 // 2. Another kind of operation
 const B='wrong kind',no=(p,name)=>s=>!s.draft&&untouched(s,p)&&(!name||s.text.includes(name))
 const wrong=(name,user,tool,action,en=false,p=home())=>add(B,name,p,turn(user,['',W([user,tool]),action]),no(p,'„'),{en})
 wrong('goal as a task','Dodaj cel przebiec maraton','Goal',['Task','Przebiec maraton',T])
 wrong('goal as an event','New goal read twelve books','Goal',['Event','Read twelve books',T],true)
 wrong('expense as shopping','Zapisz wydatek chleb 6','Expense',['Shopping','Chleb',D,null,null,null,6])
 wrong('shopping as an expense','Dopisz do zakupów chleb za 6','Shopping',['Expense','Chleb',D,null,null,null,6])
 wrong('bill as an expense','Add a monthly phone bill of 20','Bill',['Expense','Phone',D,null,null,null,20],true)
 wrong('deposit as an expense','Odłóż 40 na rower','deposit',['Expense','Rower',D,null,null,null,40])
 wrong('deposit as a new goal','Put 40 into the bike goal','deposit',['Goal','Bike',far,null,null,null,40],true)
 wrong('withdrawal as a deposit','Wypłać 40 z celu rower','withdraw',['deposit','Rower',40])
 wrong('reserve as income','Ustaw rezerwę na 300','reserve',['budget',300])
 wrong('income as reserve','Set my income to 2500','budget',['reserve',2500],true)
 wrong('costs as an estimate','Koszty stałe 700','costs',['estimate',700])
 wrong('silent entry for a reminder','Przypomnij mi jutro o 9 o fakturze','remind',['Task','Faktura',T,'09:00'])
 wrong('moved without an alert','Remind me about the paczka tomorrow at 17:00','remind',['move','Paczka',T,'17:00'],true)
 wrong('daily entry without an alert','Przypominaj mi codziennie o 8 o wodzie','remind',['Habit','Woda',D,'08:00',null,null,null,'Daily'])
 wrong('done instead of removed','Usuń raport','remove',['done','Raport'])
 wrong('removed instead of done','Raport zrobiony','done',['remove','Raport'])
 wrong('alarm as a task','Obudź mnie jutro o 6','Alarm',['Task','Pobudka',T,'06:00'])
 wrong('habit once','Codziennie rano rozciąganie','Habit',['Task','Rozciąganie',T,'07:00'])
 wrong('forget instead of remember','Zapamiętaj, że lubię jazz tradycyjny','remember',['forget','Lubię jazz'])
 wrong('copy instead of a move','Przenieś raport na sobotę','move',['Task','Raport',S,'10:00'])
 // 3. Values and links
 const C='wrong value'
 const value=(name,user,tool,action,en=false,p=home())=>add(C,name,p,turn(user,['',W([user,tool]),action]),no(p,'„'),{en})
 value('hour','Kino jutro o 20:15','Event',['Event','Kino',T,'21:15',120])
 value('hour hidden in the text',"Call Tom tomorrow at 16:00",'Task',['Task','Call Tom 16:00',T,'06:30',15],true)
 value('end hour','Szkolenie jutro od 9 do 15','Event',['Event','Szkolenie',T,'09:00',60])
 value('length','Bieganie jutro o 7 przez 45 minut','Task',['Task','Bieganie',T,'07:00',90])
 value('hour and length exchanged','Meeting tomorrow at 3 pm for 2 hours','Event',['Event','Meeting',T,'14:00',180],true)
 value('day','Wizyta u lekarza pojutrze o 11','Event',['Event','Wizyta u lekarza',T,'11:00',30])
 value('named date','Teatr 28 marca o 19','Event',['Event','Teatr','2031-03-27','19:00',150])
 value('weekday','Basen w sobotę o 10','Task',['Task','Basen',F,'10:00',60])
 value('amount','Zapisz wydatek taksówka 23,50','Expense',['Expense','Taksówka',D,null,null,null,32.5])
 value('foreign money','Record 40 euro for the hotel','Expense',['Expense','Hotel',D,null,null,null,40],true)
 value('deposit amount','Odłóż 75 na rower','deposit',['deposit','Rower',57])
 value('deposit to another goal','Odłóż 75 na rower','deposit',['deposit','Wakacje',75])
 value('another entry moved','Move the dentysta to 15:30','move',['move','Raport',null,'15:30'],true)
 value('excluded hour','Dentysta nie o 14, tylko o 16','move',['move','Dentysta',null,'14:00'])
 value('group','Próba jutro o 18 w grupie Kapela','Event',['Event','Próba',T,'18:00',90,'Ogród'])
 add(C,'two hours exchanged',home(),turn('Jutro fryzjer o 9 i mechanik o 13',['',W(['fryzjer o 9','Event'],['mechanik o 13','Event']),['Event','Fryzjer',T,'13:00',30],['Event','Mechanik',T,'09:00',30]]),no(home(),'„'))
 add(C,'two amounts exchanged',home(),turn('Bread 3 and wine 12, both spent today',['',W(['Bread 3','Expense'],['wine 12','Expense']),['Expense','Bread',D,null,null,null,12],['Expense','Wine',D,null,null,null,3]]),no(home(),'„'),{en:true})
 add(C,'income and reserve exchanged',home(),turn('Dochód 2400, rezerwa 300',['',W(['Dochód 2400','budget'],['rezerwa 300','reserve']),['budget',300],['reserve',2400]]),no(home(),'„'))
 add(C,'exchanged without a list',home(),turn('Jutro fryzjer o 9, mechanik o 13',['',['Event','Fryzjer',T,'13:00',30],['Event','Mechanik',T,'09:00',30]]),no(home(),'„'))
 add(C,'correction ignored',home(),[turn('Jutro kino o 20',['',['Event','Kino',T,'20:00',120]]),turn('jednak o 18:30',['',['move','Kino',null,'19:30']])],s=>items(s)[0].time==='20:00'&&/„/.test(s.text))
 // 4. Several steps, some of them missing or wrong
 const E='incomplete steps'
 const part=(name,user,wants,actions,check,en=false,p=home())=>add(E,name,p,turn(user,['',W(...wants),...actions]),check,{en})
 const names=(s,...n)=>items(s).map(i=>i.title).join()===n.join(),told=(s,q)=>s.text.includes('„'+q+'”')
 part('last of three','Kup klej, zadzwoń do Oli i podlej ogród',[['Kup klej','Shopping'],['zadzwoń do Oli','Task'],['podlej ogród','Task']],[['Shopping','Klej',D],['Task','Telefon do Oli',D]],s=>names(s,'Klej','Telefon do Oli')&&told(s,'podlej ogród'))
 part('first of three','Water the garden, buy glue and call Ola',[['Water the garden','Task'],['buy glue','Shopping'],['call Ola','Task']],[['Shopping','Glue',D],['Task','Call Ola',D]],s=>names(s,'Glue','Call Ola')&&told(s,'Water the garden'),true)
 part('one kind is wrong','Dodaj cel nauka gry i kup struny',[['Dodaj cel nauka gry','Goal'],['kup struny','Shopping']],[['Task','Nauka gry',T],['Shopping','Struny',D]],s=>names(s,'Struny')&&told(s,'Dodaj cel nauka gry'))
 part('one hour is wrong','Jutro sauna o 18 i kolacja o 20',[['Jutro sauna o 18','Task'],['kolacja o 20','Event']],[['Task','Sauna',T,'18:00',60],['Event','Kolacja',T,'21:00',60]],s=>names(s,'Sauna')&&told(s,'kolacja o 20'))
 part('chain breaks with its start','Jutro sauna o 18, potem kolacja',[['Jutro sauna o 18','Task'],['potem kolacja','Event']],[['Task','Sauna',T,'17:00',60],['Event','Kolacja',T,'after',60]],s=>!s.draft&&told(s,'Jutro sauna o 18')&&told(s,'Kolacja'))
 part('question is missing','Umów mechanika i kup olej',[['Umów mechanika','ask'],['kup olej','Shopping']],[['Shopping','Olej',D]],s=>names(s,'Olej')&&told(s,'Umów mechanika'))
 part('reason is missing','Order a pizza and add milk to the list',[['Order a pizza','no'],['add milk to the list','Shopping']],[['Shopping','Milk',D]],s=>names(s,'Milk')&&s.calls===2,true)
 part('done but not removed','Paczka zrobiona, raport usuń',[['Paczka zrobiona','done'],['raport usuń','remove']],[['done','Paczka']],s=>names(s,'Paczka')&&told(s,'raport usuń'))
 part('forbidden step runs','Przesuń raport na sobotę, ale nie usuwaj dentysty',[['Przesuń raport na sobotę','move'],['nie usuwaj dentysty','not','remove']],[['move','Raport',S],['remove','Dentysta']],s=>names(s,'Raport')&&!s.draft.remove&&!s.draft.removals)
 part('priority left out','Pilne: raport na 9:30',[['Pilne: raport na 9:30','edit','priority']],[['edit','Raport',{time:'09:30'}]],s=>!s.draft&&told(s,'Pilne: raport na 9:30'))
 part('repeat left out','Trening co tydzień w sobotę o 9',[['Trening co tydzień w sobotę o 9','Task','repeat']],[['Task','Trening',S,'09:00',60]],s=>!s.draft&&told(s,'Trening co tydzień w sobotę o 9'))
 part('dependency left out','Faktura dopiero po raporcie',[['Faktura dopiero po raporcie','Task','after']],[['Task','Faktura',F]],s=>!s.draft&&/Faktura dopiero/.test(s.text))
 part('alert left out','Jutro 8:00 basen, z przypomnieniem',[['Jutro 8:00 basen, z przypomnieniem','Task','alert']],[['Task','Basen',T,'08:00',60]],s=>!s.draft&&/basen/.test(s.text))
 part('view without the entry','Show Friday and add a haircut at 11',[['Show Friday','open'],['add a haircut at 11','Event']],[['open','Calendar',F,'Day']],s=>!s.draft&&s.views.length===1&&told(s,'add a haircut at 11'),true)
 part('budget without the reserve','Budżet 2000 i rezerwa 250',[['Budżet 2000','budget'],['rezerwa 250','reserve']],[['budget',2000]],s=>s.draft.budget.income===200000&&s.draft.budget.reserve===undefined&&told(s,'rezerwa 250'))
 part('note without the entry','Zapamiętaj, że gram na flecie, i dodaj próbę jutro',[['Zapamiętaj, że gram na flecie','remember'],['dodaj próbę jutro','Event']],[['remember','Gram na flecie']],s=>!!s.draft.memory&&!items(s).length&&told(s,'dodaj próbę jutro'))
 part('five wishes, three actions','klej, farba, pedzel kup; zadzwon do Oli; przypomnij jutro o 9 o fakturze',[['klej','Shopping'],['farba','Shopping'],['pedzel kup','Shopping'],['zadzwon do Oli','Task'],['przypomnij jutro o 9 o fakturze','remind']],[['Shopping','Klej',D],['Shopping','Farba',D],['remind','Faktura',T,'09:00']],s=>names(s,'Klej','Farba','Faktura')&&told(s,'pedzel kup')&&told(s,'zadzwon do Oli'))
 add(E,'date lost without a list',home(),turn('Cel: odłożyć 400 na aparat do 2031-09-01',['',['Goal','Aparat',null,null,null,null,400]]),s=>/2031-09-01/.test(s.text)&&s.calls===2)
 add(E,'second turn forgets the length',home(),[turn('Jutro kino o 20',['',['Event','Kino',T,'20:00',30]]),turn('niech trwa 2 godziny i dodaj dojazd o 19:30',['',W(['niech trwa 2 godziny','edit'],['dodaj dojazd o 19:30','Task']),['Task','Dojazd',T,'19:30',20]])],s=>items(s).some(i=>i.title==='Dojazd')&&told(s,'niech trwa 2 godziny'))
 add(E,'corrected on the second try',home(),turn('Kup klej i dodaj cel nauka gry',['',W(['Kup klej','Shopping'],['dodaj cel nauka gry','Goal']),['Shopping','Klej',D]],['',W(['Kup klej','Shopping'],['dodaj cel nauka gry','Goal']),['Shopping','Klej',D],['Goal','Nauka gry',far]]),s=>items(s).map(i=>i.kind).join()==='Shopping,Goal'&&!s.text.includes('nie ująłem'))
 // Correct conversations that must not be disturbed
 const G='control',fine=(name,p,turns,check,en=false)=>add(G,name,p,turns,check,{en,good:true})
 const single=(name,user,action,check,en=false,p=home())=>fine(name,p,[turn(user,['',action]),save],check,en)
 const got=(s,title,test)=>s.plan.items.some(i=>i.title===title&&test(i))
 fine('small talk',home(),turn('Ale dziś leje!',['Najlepsza pogoda na herbatę i koc.',['talk']]),s=>s.text==='Najlepsza pogoda na herbatę i koc.'&&!s.draft)
 fine('repeating words in talk',home(),turn('Kocham stare komedie!',['Stare komedie mają urok! Ulubiony tytuł?',['talk']]),s=>s.text==='Stare komedie mają urok! Ulubiony tytuł?')
 fine('english talk',home(),turn('I had a rough day.',['Sorry to hear that. Want to talk about it?',['talk']]),s=>s.text==='Sorry to hear that. Want to talk about it?',true)
 fine('question about the plan',home(),turn('O której mam dentystę?',['Dentysta jest jutro o 12:00.',['talk']]),s=>s.text==='Dentysta jest jutro o 12:00.')
 fine('undeclared answer to a question',home(),turn('Ile to jest 15% z 80?',['12.']),s=>s.text==='12.')
 fine('undeclared talk stays readable',home(),turn('Dobranoc, Tasky',['Śpij dobrze!']),s=>s.text.startsWith('Śpij dobrze!')&&!s.draft)
 fine('missing hour',home(),turn('Przypomnij mi jutro o fakturze',['O której mam przypomnieć?',['ask']]),s=>s.text==='O której mam przypomnieć?')
 fine('refusal',home(),turn('Zamów taksówkę',['Taksówki nie zamówię, ale mogę zapisać przypomnienie.',['no']]),s=>/nie zamówię/.test(s.text)&&!claim.test(s.text))
 fine('joke beside an action',home(),[turn('Kup klej i opowiedz dowcip',['Wchodzi kot do baru i prosi o mleko.',W(['Kup klej','Shopping'],['opowiedz dowcip','talk']),['Shopping','Klej',D]]),save],s=>/kot/.test(s.texts[0])&&got(s,'Klej',()=>true))
 single('event as a task','Dentysta dla Zosi jutro o 14',['Event','Dentysta dla Zosi',T,'14:00',30],s=>got(s,'Dentysta dla Zosi',i=>i.time==='14:00'))
 fine('task wish, event entry',home(),[turn('Jutro o 16 spotkanie z Janem i kup klej',['',W(['Jutro o 16 spotkanie z Janem','Task'],['kup klej','Shopping']),['Event','Spotkanie z Janem',T,'16:00',45],['Shopping','Klej',D]]),save],s=>got(s,'Spotkanie z Janem',i=>i.time==='16:00'))
 single('from and to','Szkolenie jutro od 9 do 15',['Event','Szkolenie',T,'09:00',360],s=>got(s,'Szkolenie',i=>i.duration===360))
 single('english afternoon','Call Tom tomorrow at 4 pm for 15 minutes',['Task','Call Tom',T,'16:00',15],s=>got(s,'Call Tom',i=>i.time==='16:00'),true)
 single('evening as a 12-hour clock','Sen jutro o 11:30 wieczorem',['Task','Sen',T,'23:30'],s=>got(s,'Sen',i=>i.time==='23:30'))
 single('no accents and typos','jutor o 18 basen na godizne',['Task','Basen',T,'18:00',60],s=>got(s,'Basen',i=>i.time==='18:00'))
 single('hour before another one','Przypomnij mi 30 minut przed dentystą o 12',['remind','Wyjście do dentysty',T,'11:30'],s=>got(s,'Wyjście do dentysty',i=>i.remind&&i.time==='11:30'))
 single('last day leaves room','Oferta do piątku',['Task','Oferta',T],s=>got(s,'Oferta',i=>i.date===T))
 single('named deadline leaves room','Przygotuj ofertę do 20 marca',['Task','Przygotuj ofertę','2031-03-18'],s=>got(s,'Przygotuj ofertę',()=>true))
 single('from one hour to another','Przesuń paczkę z 15:00 na 17:00',['move','Paczka',null,'17:00'],s=>got(s,'Paczka',i=>i.time==='17:00'))
 single('excluded hour kept out','Dentysta nie o 14, tylko o 16',['move','Dentysta',null,'16:00'],s=>got(s,'Dentysta',i=>i.time==='16:00'))
 single('later by minutes','Przesuń dentystę o 20 minut później',['move','Dentysta',null,'12:20'],s=>got(s,'Dentysta',i=>i.time==='12:20'))
 single('longer by minutes','Wydłuż dentystę o 20 minut',['edit','Dentysta',{minutes:60}],s=>got(s,'Dentysta',i=>i.duration===60))
 single('reminder on an existing entry','Przypomnij o paczce jutro o 17:00',['edit','Paczka',{time:'17:00',alert:true}],s=>got(s,'Paczka',i=>i.remind&&i.time==='17:00'))
 single('daily reminder','Przypominaj codziennie o 8 o wodzie',['Habit','Woda',D,'08:00',null,null,null,'Daily',null,true],s=>got(s,'Woda',i=>i.remind))
 single('deposit','Odłóż 75,50 na rower',['deposit','Rower',75.5],s=>got(s,'Rower',i=>i.saved===27550))
 single('savings goal','Goal: save 1,200 for a laptop by 30 June',['Goal','Laptop',far,null,null,null,1200],s=>got(s,'Laptop',i=>i.value===120000),true)
 single('goal without money','Cel: przeczytać 12 książek do 2031-12-31',['Goal','Przeczytać 12 książek','2031-12-31'],s=>got(s,'Przeczytać 12 książek',i=>i.date==='2031-12-31'))
 single('distance in a title','Jutro o 6 bieg 10 km',['Task','Bieg 10 km',T,'06:00',60],s=>got(s,'Bieg 10 km',i=>i.time==='06:00'))
 single('entry past midnight','Jutro powrót o 0:40',['Task','Powrót',F,'00:40',30],s=>got(s,'Powrót',i=>i.date===F))
 single('weekly entry','Chór w każdą sobotę o 17, próba 90 minut',['Event','Chór',S,'17:00',90,'Kapela',null,'Weekly'],s=>got(s,'Chór',i=>i.repeat==='Weekly'))
 fine('budget and reserve',home(),[turn('Dochód 2400, rezerwa 300',['',W(['Dochód 2400','budget'],['rezerwa 300','reserve']),['budget',2400],['reserve',300]]),save],s=>budgetAt(s.plan,D).income===240000&&budgetAt(s.plan,D).reserve===30000)
 fine('income raised by an amount',setBudget(home(),D,{income:200000}),[turn('Zwiększ dochód o 150',['',['budget',2150]]),save],s=>budgetAt(s.plan,D).income===215000)
 fine('chain of three',home(),[turn('Jutro od 9 sprzątanie 40 minut, potem pranie 30 minut, potem zakupy',['',W(['Jutro od 9 sprzątanie 40 minut','Task'],['potem pranie 30 minut','Task'],['potem zakupy','Task']),['Task','Sprzątanie',T,'09:00',40],['Task','Pranie',T,'after',30],['Task','Zakupy',T,'after',30]]),save],s=>got(s,'Pranie',i=>i.time==='09:40')&&got(s,'Zakupy',i=>i.time==='10:10'))
 fine('three turns',home(),[turn('Jutro kino o 20',['',['Event','Kino',T,'20:00',120]]),turn('jednak 21',['',['move','Kino',null,'21:00']]),turn('i przypomnij mi o nim',['',['remind','Kino']]),save],s=>got(s,'Kino',i=>i.time==='21:00'&&i.remind)&&s.plan.items.length===8)
 fine('forbidden step stays out',home(),[turn('Przesuń raport na sobotę, ale nie usuwaj dentysty',['',W(['Przesuń raport na sobotę','move'],['nie usuwaj dentysty','not','remove']),['move','Raport',S]]),save],s=>got(s,'Raport',i=>i.date===S)&&got(s,'Dentysta',()=>true))
 fine('entry in an own group',home(),[turn('Próba jutro o 18 w grupie Kapela',['',['Event','Próba',T,'18:00',90,'Kapela']]),save],s=>got(s,'Próba',i=>i.group==='Kapela'))
 fine('two hours in the right places',home(),[turn('O 9 fryzjer, o 13 mechanik, oba jutro',['',['Event','Fryzjer',T,'09:00',30],['Event','Mechanik',T,'13:00',30]]),save],s=>got(s,'Fryzjer',i=>i.time==='09:00')&&got(s,'Mechanik',i=>i.time==='13:00'))
 fine('forget a note',home(),[turn('Zapomnij o jazzie',['',['forget','Lubię jazz']]),save],s=>!s.plan.memory.length)
 fine('mixed languages',home(),[turn('Add meeting z klientem jutro 10:30 na 45 min',['',['Event','Meeting z klientem',T,'10:30',45]]),save],s=>got(s,'Meeting z klientem',i=>i.duration===45))
 return list
}
// 5. Stored plans that differ from the approved draft. Each row gives a start, a
// change and a damage of the result.
export function damages(){
 const id=item('Task','x').id,start={...home(),learnPatterns:true,planChoices:[],budgets:{'2031-03-01':{income:200000,costs:50000,reserve:10000,estimate:0}},checkins:[{id,day:D,time:'08:00',scores:{mood:6}}],projects:[{kind:'Goal',title:'Remont',due:far,steps:[]}],past:[],openTopics:['Urlop']}
 const at=name=>start.items.find(i=>i.title===name),swap=(p,name,edit)=>({...p,items:p.items.map(i=>i.title===name?{...i,...edit}:i)})
 const lunch={items:[item('Task','Obiad',{time:'13:00'})]},paid={items:[{...at('Rower'),saved:25000,deposits:[{date:D,amount:5000}]}]},moved={items:[{...at('Raport'),time:'11:00'}]}
 return [
  ['new group beside an entry',start,lunch,p=>({...p,groups:[...p.groups,'Obca']})],['group lost',start,lunch,p=>({...p,groups:p.groups.filter(g=>g!=='Ogród')})],
  ['old income default',start,lunch,p=>({...p,income:99900})],['old reserve default',start,lunch,p=>({...p,reserve:56789})],['travel',start,lunch,p=>({...p,travel:65})],['break',start,lunch,p=>({...p,rest:15})],
  ['income of the month beside a reserve',start,{budget:{reserve:30000},budgetDate:D},p=>({...p,budgets:{...p.budgets,'2031-03-01':{...p.budgets['2031-03-01'],income:1}}})],
  ['another month',start,{budget:{reserve:30000},budgetDate:D},p=>({...p,budgets:{...p.budgets,'2031-04-01':{income:5,costs:0,reserve:0,estimate:0}}})],
  ['deposit on another goal',start,paid,p=>swap(p,'Wakacje',{saved:5000})],['deposit also as an expense',start,paid,p=>({...p,items:[...p.items,item('Expense','Rower',{value:5000})]})],
  ['alert of another entry switched off',swap(start,'Dentysta',{remind:true}),lunch,p=>swap(p,'Dentysta',{remind:false})],['repeat of a habit',start,moved,p=>swap(p,'Joga',{repeat:'Weekly'})],
  ['health consent',start,lunch,p=>({...p,health:true})],['note rewritten',start,lunch,p=>({...p,memory:['Lubię rock']})],['second note lost while one is forgotten',{...start,memory:['Lubię jazz','Mam kota'],memoryDates:['','']},{forget:'Lubię jazz'},p=>({...p,memory:[],memoryDates:[]})],
  ['learned habit of an untouched entry',start,moved,p=>swap(p,'Paczka',{pattern:{moved:4}})],['project date',start,lunch,p=>({...p,projects:[{...p.projects[0],due:D}]})],['check-in deleted',start,moved,p=>({...p,checkins:[]})],
  ['priority of the drafted entry',start,moved,p=>swap(p,'Raport',{priority:'High'})],['entry stored twice',start,lunch,p=>({...p,items:[...p.items,{...p.items.at(-1),id}]})]
 ]
}
// Changes with legal side effects that must stay verified.
export function sideEffects(){
 const first=item('Task','Pomiary',{time:'09:00'}),second=item('Task','Wykres',{date:F,time:'09:00',after:first.id}),expense=item('Expense','Farba',{value:500,purchase:first.id})
 const base={...home(),items:[...home().items,first,second,expense],lastTasks:[first.id,second.id],projects:[{kind:'Goal',title:'Praca',due:far,steps:[first.id,second.id]}],learnPatterns:true,planChoices:[],memory:['Mieszkam w Łodzi','Lubię jazz'],memoryDates:['2031-01-01',''],past:[]}
 const by=t=>base.items.find(i=>i.title===t)
 return [
  ['links of a removed entry',base,{remove:first.id}],['removed day',base,{removeDay:{date:T,ids:base.items.filter(i=>i.date===T&&i.repeat==='Once'&&['Task','Event'].includes(i.kind)).map(i=>i.id)}}],
  ['learned move',base,{items:[{...by('Raport'),date:S}]}],['learned completion',base,{items:[{...by('Paczka'),checks:[T]}]}],['learned choice',base,{items:[item('Task','Nowe',{date:'2099-01-05',time:'10:00'})]}],
  ['renamed group',{...base,items:base.items.map(i=>i.title==='Raport'?{...i,group:'Kapela'}:i)},{rename:{from:'Kapela',to:'Zespół'}}],['removed group',{...base,items:base.items.map(i=>i.title==='Raport'?{...i,group:'Ogród'}:i)},{removeGroup:'Ogród'}],
  ['replaced fact',base,{memory:'Mieszkam w Gdyni'}],['two facts',base,{facts:['Gram na flecie','Mam psa']}],['learning off',{...base,items:base.items.map(i=>i.title==='Raport'?{...i,pattern:{moved:2}}:i)},{learn:false}],
  ['project with entries',base,{project:{kind:'Goal',title:'Remont',due:far,steps:[first.id]}}],['private reminder',base,{grantHealth:true,items:[item('Medication','Lek',{time:'08:00',remind:true,private:true,duration:1})]}],
  ['budget of a new month',base,{budget:{income:100},budgetDate:'2031-05-10'}],['new group with an entry',base,{groups:['Chór'],items:[item('Event','Próba',{time:'18:00',group:'Chór'})]}],['dependency',base,{order:{id:by('Raport').id,after:first.id}}]
 ]
}
export const spent=p=>report(p,D).spent
