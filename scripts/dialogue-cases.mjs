import {blank,empty} from '../shared/planner.ts'

// Fifty families, ten independently seeded fixtures each. Keep whole families together.
const names=['Atlas','Kobalt','Saffron','Meridian','Juniper','Bursztyn','Raven','Cobalt','Koral','Willow']
const topics=['mapy','portrety','szkice','makiety','grafiki','sceny','models','portraits','panels','tekstury']
const dev=new Set([0,5,10,18,20,24,28,34,36,42])
export function scenarios(){
 const cases=[]
 for(let family=0;family<50;family++)for(let n=0;n<10;n++){
  const pl=n<6,mixed=n===9,t=(a,b)=>pl?a:b
  const name=names[n],topic=topics[n],start=n+7,hour=String(start).padStart(2,'0')+':00'
  const p=empty(),day='2030-02-05',later='2030-02-06'
  const a=t('spacer','walk'),b=t('zakupy','shopping'),c=t('obiad','lunch')
  const open=t('otworz kalendarz','open calendar'),cancel=t('odpusc','cancel')
  const plan=t('Zaplanuj jutro ','Plan tomorrow '),window=start+'-'+(start+4)
  const bare=plan+topic+', '+name+', '+c
  const complete=bare+', '+window
  const add=t('Dodaj zadanie jutro o ','Add task tomorrow at ')+hour
  const query=t('Znajdz w pamieci ','Find in memory ')
  const typo=name.slice(0,2)+name[3]+name[2]+name.slice(4)
  const base={family,n,dev:dev.has(family),p,locale:mixed?'mixed':pl?'pl':'en'}
  const make=(turns,expect)=>cases.push({...base,turns:turns.map((s,i)=>mixed&&i===0?s.replace('tomorrow','jutro').replace('Find in memory','Szukaj w pamieci').replace('calendar','kalendarz').replace('the club','klubu'):s),...expect})
  const list={titles:[topic,name,c],date:day,time:hour}
  if(family<10){
   const turns=[
    [bare,window],[bare,open,window],[complete,t('jednak pojutrze','actually the day after tomorrow')],
    [complete,t('zmien drugie na ','rename the second to ')+a],[complete,t('usun drugie ze szkicu','remove the second from the draft')],
    [complete,t('zamien pierwsze i trzecie','swap the first and third')],[complete,t('pokaz szkic','show draft')],
    [complete,open,t('od ','from ')+(start+1)+'-'+(start+5)],
    [add,name],[complete,t('dodaj do szkicu ','append to the draft ')+a]
   ][family]
   const x={...list}
   if(family===2)x.date=later
   if(family===3)x.titles=[topic,a,c]
   if(family===4)x.titles=[topic,c]
   if(family===5)x.titles=[c,name,topic]
   if(family===7)x.time=String(start+1).padStart(2,'0')+':00'
   if(family===8)x.titles=[name]
   if(family===9)x.titles=[topic,name,c,a]
   make(turns,x)
  }else if(family<20){
   const and=t(' i ',' and '),end=', '+window
   const group=t('badania i rozwój','research and development')
   const fields=[topic,name,c]
   const long=Array.from({length:13},(_,j)=>topic+' '+name+' '+j+' '+t('przegląd materiałów oraz szkiców do następnej prezentacji projektowej','review of materials and sketches for the upcoming design presentation')).map(x=>x.replace(' oraz ',' ').replace(' and ',' '))
   const inputs=[
    topic+', '+name+and+c,topic+', '+name+', '+c,topic+'; '+name+'; '+c,
    topic+', '+name+', '+group,topic+', '+name+t(' a potem ',' and then ')+c,
    topic+', '+name+and+c+', '+a,topic+', '+name+' & '+c,
    topic+', '+name+', '+c+t(' i potem ',' then ')+b,
    topic+', '+name+' + '+c,long.join(', ')
   ]
   const titles=family===13?[topic,name,group]:family===15?[...fields,a]:family===17?[...fields,b]:family===19?long:fields
   make([plan+inputs[family-10]+(family===19?', 6-23':end)],{titles,date:day,time:family===19?'06:00':hour})
  }else if(family<28){
   const value=name+' · '+topic
   p.memory=[value,'Orchid · violet']
   const words=[name,typo,name.toLowerCase(),typo+' '+topic,topic,name+' 7',name,'absentword']
   if(family===24)p.memory=['Wydarzenie · 2029-01-03 · '+value,'Wydarzenie · 2029-09-10 · '+value]
   if(family===25)p.memory=[name+' 70 '+topic,name+' 7 '+c]
   if(family===26)p.memory=['Glossary · '+name.toLowerCase()+' = '+topic]
   const line=family===26?t('Co oznacza ','What does ')+name+t('?',' mean?'):query+words[family-20]
   make([line],family===27?{negative:true}:family===25?{includes:[c],excludes:[topic]}:family===26?{includes:[topic]}:family===24?{includes:['2029-09-10','2029-01-03'],ordered:true}:{includes:[topic],excludes:['violet']})
  }else if(family<36){
   const old=(title,duration)=>({...blank('Task','2030-02-02'),title,id:'00000000-0000-4000-8000-00000000000'+(title===name?'1':'2'),duration})
   const fixed={...blank('Event',day),id:'00000000-0000-4000-8000-000000000003',title:'Fixed',private:true,time:hour,duration:60}
   p.items=[old(name,30+n*3)]
   const re=t('Przeplanuj zalegle zadania ','Reschedule overdue tasks ')
   const tomorrow=t('jutro ','tomorrow '),after=t('pojutrze ','the day after tomorrow ')
   let prompt=tomorrow+window,dates=[day],earliest=hour
   if([28,29,30,31].includes(family))prompt=tomorrow+start+'-'+(start+1)+', '+after+'17-20'
   if(family===29||family===30){p.items.push(fixed);dates=[later];earliest='17:00'}
   if(family===30)prompt=tomorrow+start+'-'+(start+1)+', '+after+'17-18'
   if(family===31){p.items.push(old(topic,90));dates.push(later)}
   if(family===32)prompt=tomorrow+'25-28'
   if(family===33)p.items.push(fixed)
   if(family===34){dates=[day,day];p.items=[old(name,60),old(topic,120)];prompt=tomorrow+'9-11, 16-17';earliest='16:00'}
   if(family===35){p.items[0].private=true}
   make([re+prompt],[32,35].includes(family)?{reject:true}:{dates,earliest:family===33?String(start+1).padStart(2,'0')+':10':earliest})
  }else if(family<42){
   const navigate=[open,t('otowrz kalendarz','opne calendar'),t('pokaz mi kalendarz','show my calendar'),t('otworz mi plan','open my planner'),t('przejdz do kalendarza','go to calendar'),open][family-36]
   make(family===41?[bare,navigate,window]:[navigate,add,name],{calendar:true,...family===41?list:{titles:[name],date:day,time:hour}})
  }else if(family<47){
   const sequence=[[complete,cancel],[complete,t('nie zapisuj','do not save')],[complete],[bare,cancel],[complete,t('nowy temat','new topic')]][family-42]
   make(sequence,{untouched:true,preview:family===44})
  }else{
   make([t('Wymyśl krótkie motto dla klubu ','Suggest a motto for the club ')+name+' '+topic],{failure:family-47})
  }
 }
 return cases
}
