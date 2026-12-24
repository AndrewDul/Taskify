import {blank,empty,shift} from '../shared/planner.ts'

// Development scenarios. Each turn has the user's words and a scripted model
// answer, including habits seen in real models: spare actions, loose values,
// repeated lists, early success claims and one refused attempt. They test the
// application, not the quality of a language model.
export const today='2030-02-04'
export const clockAt='2030-02-04T07:00:00'
const d=n=>shift(today,n)
const names=['Atlas','Delta','Bursztyn','Polar','Nova','Rzeka','Pixel','Wega','Opal','Vista','Dąb','Cedr']
const tasks=[['Pranie','Laundry'],['Raport','Report'],['Podlewanie','Watering'],['Sprzątanie','Tidying'],['Rysunek','Sketching'],['Zmywanie','Dishes'],['Porządki w szafie','Wardrobe'],['Kopia zdjęć','Photo backup'],['Naprawa lampy','Lamp repair'],['Pakowanie','Packing'],['Lista gości','Guest list'],['Mycie auta','Car wash']]
const subjects=['Algebra','ROS2','Statystyka','Kotlin','Fizyka','CAD','Python','Historia','Chemia','SQL','Logika','Grafika']
const events=[['Dentysta','Dentist'],['Zebranie','Assembly'],['Wywiad','Interview'],['Kolacja','Dinner'],['Koncert','Concert'],['Wizyta babci','Grandma’s visit'],['Przegląd auta','Car service'],['Seminarium','Seminar'],['Fryzjer','Haircut'],['Montaż okien','Window fitting'],['Odbiór paczki','Parcel pick-up'],['Próba chóru','Choir practice']]
const modules=[['Finance','finanse'],['Study','naukę'],['Goals','cele'],['Shopping','zakupy'],['Tasks','zadania'],['Routines','rutyny'],['Insights','statystyki'],['Health','zdrowie'],['Work','pracę'],['Calendar','kalendarz'],['Settings','ustawienia'],['Reminders','przypomnienia']]
const at=(h,m=0)=>String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')
const item=(p,title)=>p.items.find(i=>i.title===title)
const count=(p,title)=>p.items.filter(i=>i.title===title).length
const say=(user,...model)=>({user,model:model.length===1&&Array.isArray(model[0])&&Array.isArray(model[0][0])?model[0]:[model]})
const retry=(user,first,second)=>({user,model:[first,second]})
const save={save:true},cancel={cancel:true}
const seeded=(...items)=>{const p=empty();p.items=items;return p}

export function scenarios(){
 const rows=[]
 for(let i=0;i<12;i++){
  const en=i%2===1,t=(pl,english)=>en?english:pl,name=names[i],task=tasks[i][en?1:0],other=tasks[(i+5)%12][en?1:0],event=events[i][en?1:0],subject=subjects[i]
  const hour=9+i%6,minute=[0,15,30][i%3],time=at(hour,minute),later=at(hour+3,minute),amount=100+i*37,length=[25,40,60,90][i%4]
  const add=(family,plan,turns,check)=>rows.push({id:family+'-'+(i+1),family,en,plan,turns,check})
  const seen=re=>s=>re.test(s.text)
  add('close and theme',empty(),[say(t(`Zamknij ${modules[i][1]} i daj jasny motyw`,`Close ${modules[i][0]} and use the light theme`),t('Zamykam i zmieniam.','Closing and switching.'),...(i%4<2?[['open','Chat'],['theme','light']]:[['theme','light'],['open','Chat']]))],
   s=>s.views.length===2&&s.views.some(v=>v.target==='Tasky')&&s.views.some(v=>v.target==='pearl')&&s.calls===1)
  add('negated close',empty(),[say(t(`Nie zamykaj, zostaw ${modules[i][1]}, zmień tylko motyw`,`Leave ${modules[i][0]} open, only change the theme`),t('Zmieniam motyw.','Switching the theme.'),['theme',i%3?'dark':'light'])],s=>s.views.length===1&&s.views[0].mode==='theme')
  add('stray return',empty(),[say(t(`Pokaż ${modules[i][1]}`,`Show ${modules[i][0]}`),t('Otwieram.','Opening.'),['open',modules[i][0]],['open','Chat'])],s=>s.views.length===1&&s.views[0].target!=='Tasky')
  add('second step refused',empty(),[retry(t('Pokaż cele i ustaw motyw na '+name,'Show goals and set the '+name+' theme'),['OK',['open','Goals'],['theme',name]],[t('Mam jasny i ciemny motyw. Który?','I have a light and a dark theme. Which one?')])],s=>!s.views.length&&s.calls===2&&/\?$/.test(s.text))
  add('add then move',empty(),[say(t(`Dodaj ${task} jutro o ${time}`,`Add ${task} tomorrow at ${time}`),t('Proponuję.','Here it is.'),['Task',task,d(1),i%2?time.replace(/^0/,''):time,i%3?length:String(length)]),
   say(t(`Jednak o ${later}`,`Make it ${later}`),t('Zmieniam.','Changing it.'),i%3===0?['move',task,null,later]:i%3===1?['Task',task,d(1),later]:['edit',task,{time:later}]),save],
   s=>s.plan.items.length===1&&item(s.plan,task).time===later&&item(s.plan,task).duration===length)
  add('add to a draft',empty(),[say(t(`${task} jutro o ${time}`,`${task} tomorrow at ${time}`),'OK',['Task',task,d(1),time,20]),
   say(t(`i jeszcze ${other} o ${later}`,`and ${other} at ${later}`),'OK',...(i%2?[['keep'],['Task',other,d(1),later,20]]:[['Task',task,d(1),time,20],['Task',other,d(1),later,20]])),save],s=>s.plan.items.length===2&&count(s.plan,task)===1)
  add('other entries stay',empty(),[say(t(`${task} i ${other} jutro`,`${task} and ${other} tomorrow`),'OK',['Task',task,d(1),time,20],['Task',other,d(1),later,20]),
   say(t(`${other} o ${at(hour+4)}`,`${other} at ${at(hour+4)}`),'OK',['Task',other,d(1),at(hour+4),20])],s=>s.draft.items.length===2&&s.draft.items.some(x=>x.title===task&&x.time===time)&&s.draft.items.some(x=>x.title===other&&x.time===at(hour+4))&&!s.plan.items.length)
  add('move a saved event',seeded({...blank('Event',d(2),'Work'),title:event,time,duration:length,notes:'Desk '+i}),[say(t(`Przełóż: ${event}, godzina ${later}`,`Move ${event} to ${later}`),t('Nowa godzina.','New time.'),['move',event,null,later]),
   say(t('a jednak dzień później','a day later, please'),'OK',i%2?['move',event,d(3),null]:['Event',event,d(3),later]),save],s=>s.plan.items.length===1&&item(s.plan,event).date===d(3)&&item(s.plan,event).time===later&&item(s.plan,event).notes==='Desk '+i&&item(s.plan,event).duration===length)
  add('full day',i%3?empty():seeded({...blank('Alarm',today),title:'Wake up',time:'08:00',duration:1,remind:true}),[say(t(`Dziś 8 pobudka, zajęcia o 9, dojazd ${15+i} min, potem ${subject} do 20, powrót, obiad`,`Today: up at 8, class at 9, ${15+i} min travel, then ${subject} until 20:00, home, dinner`),t('Oto plan dnia.','Here is the day.'),
   ['Alarm',null,today,'08:00'],['Task',t('Dojazd','Travel'),today,at(8,45-i),15+i],['Event',t('Zajęcia','Class'),today,'09:00',300,'University'],['Study',subject,today,'after',360],['Task',t('Powrót','Way home'),today,'after',15+i],['Task',t('Obiad','Dinner'),today,'after',40]),save],
   s=>s.plan.items.length===6&&s.plan.items.filter(x=>x.kind==='Alarm').length===1&&item(s.plan,subject).time==='14:00'&&item(s.plan,t('Obiad','Dinner')).time===at(20,15+i))
  add('missing medication time',empty(),[say(t(`${task} o ${time}, potem tabletki`,`${task} at ${time}, then my tablets`),t('O której przypomnieć o tabletkach?','What time should I remind you about the tablets?'),['Task',task,d(1),time,20],['Medication',null,d(1),i%2?'after':null]),save],s=>s.plan.items.length===1&&!s.plan.health&&s.texts[0].includes('?'))
  add('private reminder stays',empty(),[say(t(`${task} o ${time} i leki o 21`,`${task} at ${time} and medicine at 21:00`),'OK',['Task',task,d(1),time,20],['Medication',null,d(1),'21:00']),say(t(`${task} jednak ${later}`,`${task} at ${later}`),'OK',['Task',task,d(1),later]),save],
   s=>s.plan.items.length===2&&s.plan.items.some(x=>x.private&&x.time==='21:00')&&item(s.plan,task).time===later&&!s.inputs.slice(1).some(x=>JSON.stringify(x.draft).includes('21:00')))
  add('study before a deadline',empty(),[say(t(`Rozłóż ${240+i*10} minut nauki ${subject} do przyszłego tygodnia, po 16`,`Spread ${240+i*10} minutes of ${subject} by next week, after 16:00`),'OK',['sessions',subject,240+i*10,60,d(9),{from:d(1),start:'16:00',end:'20:00'}]),save],
   s=>s.plan.items.reduce((n,x)=>n+x.duration,0)===240+i*10&&s.plan.items.every(x=>x.date>today&&x.date<=d(9)&&x.time>='16:00'))
  add('shift with an exception',seeded({...blank('Event',today),title:event,time:'09:30'},{...blank('Task',today),title:task,time:'11:00',duration:45},{...blank('Study',today,'University'),title:subject,time:'13:00',duration:60}),
   [say(t(`Przesuń wszystko o dwie godziny, tylko nie ruszaj: ${event}`,`Move everything by two hours but leave ${event}`),'OK',['shift',today,i%2?120:60*2,{except:[i%2?event.toLowerCase():event]}]),save],s=>item(s.plan,event).time==='09:30'&&item(s.plan,task).time==='13:00'&&item(s.plan,subject).time==='15:00')
  add('budget corrections',empty(),[say(t(`Budżet ${amount}`,`Budget ${amount}`),'OK',['budget',i%2?String(amount):amount]),save,say(t('zmień na 600','change to 600'),'OK',['budget',600]),save,say(t('Pokaż cele','Show goals'),'OK',['open','Goals']),say(t('Teraz zmień na 3000','Now make it 3000'),'OK',['budget',3000]),save],
   s=>Object.values(s.plan.budgets)[0].income===300000&&/600/.test(s.inputs.at(-1).history.join())&&s.plan.items.length===0)
  add('income with reserve',empty(),[say(t(`Dochód ${amount*10} i rezerwa ${amount}`,`Income ${amount*10}, reserve ${amount}`),t('Zapisałem.','I have saved it.'),['budget',amount*10],['reserve',amount]),save],s=>{const b=Object.values(s.plan.budgets)[0];return b.income===amount*1000&&b.reserve===amount*100&&!/Zapisałem|have saved/.test(s.texts[0])})
  add('savings goal',seeded({...blank('Goal',d(200)),title:name,value:amount*100+50000}),[say(t(`Odłóż 24,80 na ${name}`,`Put 24.80 towards ${name}`),'OK',['deposit',name,i%2?'24.80':24.8]),save,say(t('i jeszcze 5','and 5 more'),'OK',['deposit',name,5]),save],s=>item(s.plan,name).saved===2980&&item(s.plan,name).deposits.length===2)
  add('last expense',empty(),[say(t(`Kawa ${i+1},20 i bilet 7`,`Coffee ${i+1}.20 and a ticket for 7`),'OK',['Expense',t('Kawa','Coffee'),today,null,null,null,i+1.2],['Expense',t('Bilet','Ticket'),today,null,null,null,7]),save,say(t('Usuń ostatni wydatek','Delete the last expense'),'OK',['remove','last:Expense']),save],s=>s.plan.items.length===1&&s.plan.items[0].value===Math.round((i+1.2)*100))
  add('replace a fact',empty(),[say(t(`Zapamiętaj: egzamin ${subject} ${i+3} marca`,`Remember: ${subject} exam on ${i+3} March`),'OK',['remember',t(`Egzamin ${subject} jest ${i+3} marca`,`${subject} exam is on ${i+3} March`)]),save,say(t(`Przenieśli na ${i+20} kwietnia`,`They moved it to ${i+20} April`),'OK',['replace',t(`Egzamin ${subject} jest ${i+3} marca`,`${subject} exam is on ${i+3} March`),t(`Egzamin ${subject} jest ${i+20} kwietnia`,`${subject} exam is on ${i+20} April`)]),save,say(t(`Kiedy mam egzamin z ${subject}?`,`When is my ${subject} exam?`),t('Już sprawdzam w notatkach.','It is in your notes.'))],
   s=>s.plan.memory.length===1&&JSON.stringify(s.inputs.at(-1).notes).includes(String(i+20))&&!JSON.stringify(s.inputs.at(-1)).match(t(i+3+' marca',i+3+' March')))
  add('forget everywhere',(()=>{const p=empty();p.memory=[t(`Mój kolega z pracy to ${name}`,`My colleague at work is ${name}`),t('Wolę herbatę','I prefer tea')];return p})(),[say(t(`${name} to kolega`,`${name} is a colleague`),t('Pamiętam.','I remember.')),say(t(`Zapomnij o koledze ${name}`,`Forget my colleague ${name}`),'OK',['forget',t(`Mój kolega z pracy to ${name}`,`My colleague at work is ${name}`)]),save,say(t('Kto jest moim kolegą z pracy?','Who is my colleague at work?'),t('Nie wiem.','I do not know.'))],s=>s.plan.memory.length===1&&!JSON.stringify({...s.inputs.at(-1),request:''}).includes(name))
  add('group and entry',empty(),[say(t(`Utwórz grupę ${name} i dodaj tam ${task}`,`Create a group ${name} with ${task}`),'OK',['group',name],['Task',task,d(1),time,20,name]),save,say(t(`Zmień jej nazwę na ${name} Plus`,`Rename it to ${name} Plus`),'OK',['rename',name,name+' Plus']),save],s=>item(s.plan,task).group===name+' Plus'&&!s.plan.groups.includes(name))
  add('same title twice',seeded({...blank('Event',d(1)),title:event,time},{...blank('Event',d(4)),title:event,time}),[say(t(`Odwołaj: ${event}`,`Cancel ${event}`),'OK',['remove',event]),say(t('ten późniejszy','the later one'),'OK',['remove',event,d(4)]),save],s=>s.plan.items.length===1&&s.plan.items[0].date===d(1)&&s.texts[0].includes(d(4)))
  add('cancel and start again',empty(),[say(t(`${task} jutro`,`${task} tomorrow`),'OK',['Task',task,d(1),time]),say(t(`Zostaw to, zamiast tego ${other}`,`Drop that, ${other} instead`),'OK',['cancel'],['Task',other,d(1),later]),save],s=>s.plan.items.length===1&&s.plan.items[0].title===other)
  add('draft discarded',empty(),[say(t(`${event} jutro`,`${event} tomorrow`),'OK',['Event',event,d(1),time]),i%2?cancel:say(t('nie, anuluj','no, cancel'),'OK',['cancel']),say(t('Co mam jutro?','What is on tomorrow?'),t('Jutro jest wolne.','Tomorrow is free.'))],s=>!s.plan.items.length&&!s.draft)
  add('early success claim',empty(),[retry(t(`Dodaj ${task}`,`Add ${task}`),[t(`Dodałem ${task}.`,`I have added ${task}.`)],[t('Proponuję zadanie. O której?','Here is a task. What time?'),['Task',task,d(1)]])],s=>s.calls===2&&!s.plan.items.length&&s.draft.items.length===1&&s.text.includes('?'))
  add('routine for a week',empty(),[say(t(`Codziennie o ${time} ${task}`,`${task} every day at ${time}`),'OK',['Habit',task,today,time,15,'Personal',null,'Daily']),save,say(t('Dziś zrobione, a od teraz kwadrans dłużej','Done today, and a quarter longer from now on'),'OK',['done',task,today],['edit',task,{minutes:30}]),save],s=>s.plan.items.length===1&&item(s.plan,task).checks.join()===today&&item(s.plan,task).duration===30)
  add('project deadline',empty(),[say(t(`Projekt ${name} do 29 marca, najpierw ${task}`,`Project ${name} by 29 March, first ${task}`),'OK',['Task',task,d(3),time,length],['project',name,'2030-03-29']),save,say(t('Pomyłka, 23 marca','My mistake, 23 March'),'OK',['deadline',name.toLowerCase(),'2030-03-23']),save],s=>s.plan.projects.length===1&&s.plan.projects[0].due==='2030-03-23'&&s.plan.projects[0].steps[0]===item(s.plan,task).id)
  add('local list',seeded({...blank('Expense',today),title:name,value:amount*100}),[say(t('Pokaż wydatki','List my expenses'),t('Oto lista.','Here is the list.'),['list','expenses']),say('ok',t('Super.','Great.'))],s=>s.texts[0].includes(name)&&!JSON.stringify(s.inputs).includes(name))
 }
 return rows
}
