import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,shift} from '../shared/planner.ts'
import {brain} from '../server/brain.mjs'

// Sentences with a known meaning, the right action and one changed detail. The
// right action has to pass at once, the changed one must never become a draft.
const now=new Date('2031-04-07T08:10'),D='2031-04-07',T='2031-04-08',config={account:'0'.repeat(32),token:'fake-only',free:true}
let seed=20311
const pick=list=>list[(seed=(seed*48271)%2147483647)%list.length],two=n=>String(n).padStart(2,'0')
const titles={pl:['fryzjer','mycie okien','trening siłowy','obiad z Martą','przegląd auta','zebranie','sprzątanie piwnicy','lekcja włoskiego'],en:['haircut','clean the windows','strength training','lunch with Martha','car service','team meeting','tidy the cellar','Italian lesson']}
const months={pl:'maja',en:'May'}
function sample(n){
 const en=n%2===1,t=(a,b)=>en?b:a,title=pick(titles[en?'en':'pl']),hour=9+n%12,minute=pick([0,0,15,30,45]),length=pick([20,25,40,50,70,80]),day=pick([10,14,18,21,27]),time=two(hour)+':'+two(minute),clock=minute?hour+':'+two(minute):pick([String(hour),hour+':00'])
 const amount=pick([12,35,48,64,95]),date='2031-05-'+day,kind=n%5
 if(kind===0)return {en,wish:t(`${title} jutro o ${clock}`,`${title} tomorrow at ${clock}`),tool:'Event',right:['Event',title,T,time,30],wrong:[['Event',title,T,two(hour+1)+':'+two(minute),30],['Event',title,shift(T,1),time,30],['Goal',title,T]]}
 if(kind===1)return {en,wish:t(`${title} ${day} ${months.pl} o ${clock} na ${length} minut`,`${title} on ${day} ${months.en} at ${clock} for ${length} minutes`),tool:'Task',right:['Task',title,date,time,length],wrong:[['Task',title,date,time,length+15],['Task',title,'2031-05-'+(day+1),time,length],['Expense',title,date,null,null,null,length]]}
 if(kind===2)return {en,wish:t(`przypomnij mi jutro o ${clock}: ${title}`,`remind me tomorrow at ${clock}: ${title}`),tool:'remind',right:['remind',title,T,time],wrong:[['Task',title,T,time,30],['Event',title,T,time,30,null,null,null,null,false],['remind',title,T,two(hour-1)+':'+two(minute)]]}
 if(kind===3)return {en,wish:t(`zapisz wydatek ${title} ${amount}`,`record an expense ${title} ${amount}`),tool:'Expense',right:['Expense',title,D,null,null,null,amount],wrong:[['Expense',title,D,null,null,null,amount+3],['Shopping',title,D,null,null,null,amount],['Bill',title,D,null,null,null,amount]]}
 return {en,wish:t(`cel ${title} ${amount*10} do ${date}`,`goal ${title} ${amount*10} by ${date}`),tool:'Goal',right:['Goal',title,date,null,null,null,amount*10],wrong:[['Goal',title,date,null,null,null,amount],['Goal',title,shift(date,3),null,null,null,amount*10],['Task',title,date]]}
}
async function ask(prompt,answer,pl){
 const network=globalThis.fetch
 let calls=0
 globalThis.fetch=async()=>{calls++;return Response.json({output_text:JSON.stringify(answer),usage:{total_tokens:2,input_tokens:1}})}
 try{return {...await brain(config,empty(),{prompt,pl,selected:D},now),calls}}finally{globalThis.fetch=network}
}
test('three hundred right actions pass, nine hundred changed ones do not',async()=>{
 const alarms=[],missed=[]
 let good=0,bad=0
 for(let n=0;n<300;n++){
  const a=sample(n),b=sample(n+1)
  const list=['wants',[a.wish,a.tool],[b.wish,b.tool]],prompt=a.wish+', '+b.wish,pl=!a.en
  const right=await ask(prompt,['',list,a.right,b.right],pl)
  good++
  if(right.calls!==1||right.reply.change?.items?.length!==2)alarms.push(prompt+' '+JSON.stringify([a.right,b.right,right.reply.text]))
  for(const wrong of a.wrong){
   const r=await ask(prompt,['',list,wrong,b.right],pl),items=r.reply.change?.items||[]
   bad++
   if(!r.reply.missed?.includes(a.wish)||items.length>1)missed.push(a.wish+' '+JSON.stringify([wrong,items.map(i=>[i.kind,i.title,i.date,i.time,i.duration,i.value,i.remind])]))
  }
 }
 assert.deepEqual([good,bad],[300,900])
 assert.deepEqual(alarms.slice(0,6),[],alarms.length+' false alarms')
 assert.deepEqual(missed.slice(0,8),[],missed.length+' missed')
})
test('two entries with exchanged details are never accepted',async()=>{
 const missed=[]
 for(let n=0;n<120;n++){
  const en=n%2===1,[x,y]=en?[titles.en[n%8],titles.en[(n+3)%8]]:[titles.pl[n%8],titles.pl[(n+3)%8]],h=8+n%6,k=h+2+n%7
  const prompt=en?`tomorrow ${x} at ${h}, ${y} at ${k}`:`jutro ${x} o ${h}, ${y} o ${k}`,wants=['wants',[en?`${x} at ${h}`:`${x} o ${h}`,'Event'],[en?`${y} at ${k}`:`${y} o ${k}`,'Event']]
  const make=(i,j)=>[['Event',x,T,two(i)+':00',30],['Event',y,T,two(j)+':00',30]]
  if((k-h)%12===0)continue
  for(const list of [[wants],[]]){
   const swapped=await ask(prompt,['',...list,...make(k,h)],!en),right=await ask(prompt,['',...list,...make(h,k)],!en)
   if(swapped.reply.change||right.calls!==1||right.reply.change?.items.length!==2)missed.push(prompt+' '+list.length+' '+JSON.stringify([swapped.reply.text,right.reply.text]))
  }
 }
 assert.deepEqual(missed.slice(0,6),[],String(missed.length))
})
