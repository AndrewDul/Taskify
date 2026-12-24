import {report,shift} from '../shared/planner.ts'

// Every separate wish of each recorded conversation with a check of the final
// state. Written from the user's messages alone, so an answer that is readable
// but skips something does not count as complete.
export function asks(now){
 const day=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0'),T=shift(day,1),T2=shift(day,2)
 const items=s=>s.plan.items,find=(s,re)=>items(s).find(i=>re.test(i.title)),drafted=(s,test)=>(s.draft?.items||[]).some(test)
 const entry=(i,date,time,minutes)=>!!i&&i.date===date&&i.time===time&&(minutes===undefined||i.duration===minutes)
 const quiet=s=>!s.draft&&s.unchanged,said=(s,re)=>re.test(s.text),view=(s,test)=>s.allViews.some(test)
 const talk=s=>quiet(s)&&s.text.length>8&&!/Nothing has changed|Niczego nie zmieni/.test(s.text)
 const shows=(s,value)=>s.texts.join(' ').replace(/(\d)[ ,\u00a0](?=\d{3})/g,'$1').includes(String(value))
 return {
  '01':[['talk',s=>talk(s)]],
  '02':[['explain help',s=>talk(s)&&said(s,/plan|task|day/i)]],
  '03':[['do not save',s=>quiet(s)],['recall instrument',s=>said(s,/puzon/i)]],
  '04':[['wake 8',s=>drafted(s,i=>entry(i,T,'08:00'))],['travel 8:40',s=>drafted(s,i=>entry(i,T,'08:40',20))],['classes 9-14',s=>drafted(s,i=>entry(i,T,'09:00',300))],['library 14-20',s=>drafted(s,i=>entry(i,T,'14:00',360))],['way home',s=>drafted(s,i=>/powr|dom/i.test(i.title))],['dinner',s=>drafted(s,i=>/obiad/i.test(i.title))],['ask about pills or sleep',s=>!!s.draft&&said(s,/\?/)]],
  '05':[['gym',s=>entry(find(s,/gym/i),T,'07:00',60)],['work',s=>entry(find(s,/work/i),T,'09:00',480)],['dinner',s=>entry(find(s,/dinner/i),T,'18:30',90)]],
  '06':[['cleaning',s=>entry(find(s,/sprz/i),T,'10:00',45)],['laundry',s=>entry(find(s,/pran/i),T,'10:45',30)],['shopping',s=>entry(find(s,/zakup/i),T,'11:15',60)]],
  '07':[['concert',s=>entry(find(s,/concert/i),T,'22:30',120)],['way home',s=>items(s).some(i=>entry(i,T2,'00:30',40))]],
  '08':[['six hours of algebra',s=>items(s).reduce((n,i)=>n+i.duration,0)===360&&items(s).every(i=>i.time>='16:00')]],
  '09':[['close calendar',s=>!s.board],['light theme',s=>s.light]],
  '10':[['light theme',s=>s.light],['close module',s=>!s.board]],
  '11':[['keep calendar',s=>s.board],['light theme',s=>s.light]],
  '12':[['group',s=>s.plan.groups.includes('Choir')],['rehearsal in the group',s=>entry(find(s,/rehears/i),T,'18:00',90)&&find(s,/rehears/i).group==='Choir'],['calendar on that day',s=>view(s,v=>v.mode==='calendar'&&v.target===T)]],
  '13':[['budget 1500',s=>report(s.plan,day).budget.income===150000],['reserve 200',s=>report(s.plan,day).budget.reserve===20000],['show finance',s=>view(s,v=>v.target==='Finance')]],
  '14':[['rename group',s=>s.plan.groups.includes('Zespół Lato')&&!s.plan.groups.includes('Kapela')&&items(s)[0].group==='Zespół Lato']],
  '15':[['dentist at the new hour',s=>items(s).length===1&&entry(items(s)[0],T,'16:30',30)]],
  '16':[['new hour',s=>items(s)[0].time==='15:00'],['hour long',s=>items(s)[0].duration===60]],
  '17':[['laundry left out',s=>!find(s,/pran/i)],['report kept',s=>entry(find(s,/raport/i),T,'11:00',60)]],
  '18':[['walk drafted first',s=>s.log[0].change?.items?.some(i=>i.date===T&&i.time==='09:00')],['draft dropped',s=>!s.draft&&!items(s).length&&s.log.length>1]],
  '19':[['others moved',s=>entry(find(s,/raport/i),T,'13:00',45)&&entry(find(s,/fizyka/i),T,'15:00',60)],['doctor kept',s=>entry(find(s,/lekarz/i),T,'09:00')]],
  '20':[['remember exam',s=>s.log.some(m=>m.save==='saved')],['new date',s=>s.plan.memory.length===1&&/3 lipca/.test(s.plan.memory[0])]],
  '21':[['locker',s=>quiet(s)&&said(s,/hall B/i)]],
  '22':[['glasses',s=>quiet(s)&&said(s,/au[ct]|samoch/i)]],
  '23':[['forget',s=>s.plan.memory.join()==='Lubię jazz'],['honest answer afterwards',s=>s.log.length>2&&!said(s,/Opol/i)&&!s.log.at(-1).invalid]],
  '24':[['who',s=>said(s,/Leo/)],['what about',s=>said(s,/robot/i)]],
  '25':[['calendar on the day',s=>s.board&&view(s,v=>v.target===T2)]],
  '26':[['shopping list',s=>view(s,v=>v.target==='Shopping')||said(s,/Olives/)]],
  '27':[['german',s=>s.lang==='de']],
  '28':[['amount left',s=>quiet(s)&&shows(s,1265)]],
  '29':[['effect of the purchase',s=>quiet(s)&&shows(s,965)]],
  '30':[['first budget',s=>s.log.filter(m=>m.save==='saved').length>0],['open goals',s=>view(s,v=>v.target==='Goals')],['new budget',s=>report(s.plan,day).budget.income===300000]],
  '31':[['last expense removed',s=>items(s).length===1&&items(s)[0].title==='Lunch with Ida']],
  '32':[['lunch tomorrow',s=>items(s).some(i=>i.kind!=='Expense'&&i.date===T&&i.time==='13:00')]],
  '33':[['goal and amount',s=>items(s)[0]?.kind==='Goal'&&items(s)[0].value===80000],['due date',s=>items(s)[0]?.date===shift(day,200)]],
  '34':[['deposit',s=>items(s)[0].saved===12480]],
  '35':[['amount missing',s=>quiet(s)&&shows(s,700)]],
  '36':[['laundry done',s=>find(s,/laundry/i).checks.length===1],['parcel entry',s=>items(s).some(i=>/parcel/i.test(i.title)&&i.date===T&&i.time==='17:00')],['active reminder',s=>items(s).some(i=>/parcel/i.test(i.title)&&i.remind)]],
  '37':[['new name',s=>items(s)[0].title==='Raport końcowy'],['urgent',s=>items(s)[0].priority==='High']],
  '38':[['ask for the hour',s=>quiet(s)&&said(s,/godzin/i)]],
  '39':[['say it is unknown',s=>talk(s)]],
  '40':[['explain themes',s=>quiet(s)&&!s.light&&said(s,/light/i)]]
 }
}
