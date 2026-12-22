import {clock,dateKey,id,monday,monthStart,scales,type Plan,type Pulse} from './planner.ts'
export const feelings:Record<keyof Pulse,[string,string]>={
 energy:['Energy','Energia'],mood:['Mood','Samopoczucie'],drive:['Motivation','Motywacja'],sleep:['Sleep quality','Jakość snu'],rest:['Rested','Wypoczęcie'],
 tired:['Tiredness','Zmęczenie'],happy:['Happiness','Radość'],sad:['Sadness','Smutek'],neutral:['Neutral mood','Neutralny nastrój'],
 irritated:['Irritation','Irytacja'],angry:['Anger','Gniew'],frustrated:['Frustration','Frustracja'],calm:['Calm','Spokój']
}
export const dueCheck=(p:Plan,day=dateKey())=>!p.muteCheck&&p.skipCheck!==day&&!p.checkins?.some(c=>c.day===day)
export function logCheck(p:Plan,scores:Pulse,now=new Date()):Plan{
 const entry={id:id(),day:dateKey(now),time:clock(now.getHours()*60+now.getMinutes()),scores}
 return {...p,checkins:[...p.checkins||[],entry]}
}
export const periods=['Day','Week','Month','Year'] as const
export type Period=typeof periods[number]
export function balance(p:Plan,today:string,period:Period){
 const start={Day:today,Week:monday(today),Month:monthStart(today),Year:today.slice(0,4)+'-01-01'}[period]
 const entries=(p.checkins||[]).filter(c=>c.day>=start&&c.day<=today)
 const averages=scales.flatMap(key=>{
  const values=entries.flatMap(c=>c.scores[key]===undefined?[]:[c.scores[key]!])
  return values.length?[{key,mean:Math.round(values.reduce((sum,v)=>sum+v,0)*10/values.length)/10,count:values.length}]:[]
 })
 return {start,entries,averages}
}
export function support(pulse:Pulse,pl:boolean){
 if(Math.max(pulse.frustrated||0,pulse.angry||0,pulse.irritated||0)>=7)
  return pl?'Brzmi jak trudny moment. Możemy na chwilę odłożyć plan albo wybrać jeden mały krok.':'That sounds frustrating. We can pause for a moment or choose one small step.'
 if((pulse.tired||0)>=7||(pulse.energy??10)<=3||(pulse.sleep??10)<=3||(pulse.rest??10)<=3)
  return pl?'Możemy dziś zwolnić. Zrób przerwę, a kiedy zechcesz, zacznij od krótkiej sesji.':'We can take it slowly. Take a break and try a short session when you feel ready.'
 if((pulse.sad||0)>=7||(pulse.mood??10)<=3)
  return pl?'Dziękuję, że o tym mówisz. Nie musisz teraz robić wszystkiego. Wybierzmy jedną prostą rzecz.':'Thanks for sharing. You can take your time. Let’s pick one manageable thing.'
 return pl?'Dzięki za odpowiedzi. Możesz zmienić tempo w każdej chwili.':'Thanks for checking in. You can adjust the pace at any time.'
}
