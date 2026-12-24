import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,empty} from '../shared/planner.ts'
import {brain} from '../server/brain.mjs'

// A value that happens to agree is no permission. A day, an hour or an amount can
// contradict an action, but it never justifies one more of them.
const now=new Date('2031-02-03T10:00'),day='2031-02-03',T='2031-02-04',config={account:'0'.repeat(32),token:'fake-only',free:true}
const item=(kind,title,rest={})=>({...blank(kind,rest.date||T),title,...rest}),wants=(...x)=>['wants',...x]
async function ask(prompt,answer,plan=empty()){
 const network=globalThis.fetch;let calls=0
 globalThis.fetch=async url=>{assert.match(String(url),/^https:\/\/api\.cloudflare\.com\//);calls++;return Response.json({output_text:JSON.stringify(answer),usage:{total_tokens:2,input_tokens:1}})}
 try{const {reply}=await brain(config,plan,{prompt,pl:true,selected:day},now);return {reply,calls,change:reply.change,items:(reply.change?.items||[]).map(i=>i.title),removed:[reply.change?.remove,...reply.change?.removals||[],...reply.change?.removeDay?.ids||[]].filter(Boolean).map(id=>plan.items.find(i=>i.id===id).title)}}finally{globalThis.fetch=network}
}
const plan=()=>({...empty(),items:[item('Task','Pranie',{time:'09:00'}),item('Task','Raport',{time:'14:00'}),item('Task','Obiad',{time:'18:00'}),item('Task','Pranie',{date:'2031-02-06',time:'14:00'}),item('Goal','Rower',{value:90000,saved:1000}),item('Goal','Aparat',{value:50000})]})

test('1. the same day or hour does not permit another removal',async()=>{
 const view=['open','Calendar']
 for(const [prompt,other] of [['Usuń Pranie jutro','Raport'],['Usuń Pranie jutro o 9:00','Obiad'],['Usuń Pranie 4 lutego','Raport'],['Usuń Pranie, to na 14:00','Raport']])
  for(const list of [[wants([prompt,'remove'],['otwórz kalendarz','open'])],[]]){
   const r=await ask(prompt+' i otwórz kalendarz.',['',...list,['remove','Pranie',prompt.includes('14')?'2031-02-06':T],['remove',other],view],plan())
   assert.deepEqual(r.removed,['Pranie'],prompt+' '+list.length)
  }
 // The day still contradicts the wrong one of two equal names.
 assert.deepEqual((await ask('Usuń Pranie jutro i otwórz kalendarz.',['',wants(['Usuń Pranie jutro','remove'],['otwórz kalendarz','open']),['remove','Pranie','2031-02-06'],view],plan())).removed,[])
 for(const op of ['done'])assert.deepEqual((await ask('Pranie jutro zrobione i otwórz kalendarz',['',wants(['Pranie jutro zrobione',op],['otwórz kalendarz','open']),[op,'Pranie',T],[op,'Raport'],view],plan())).items,['Pranie'])
 assert.deepEqual((await ask('Usuń jutro Pranie, Raport i Obiad',['',wants(['Usuń jutro Pranie, Raport i Obiad','remove']),['remove','Pranie',T],['remove','Raport'],['remove','Obiad']],plan())).removed.sort(),['Obiad','Pranie','Raport'])
})
test('2. one amount belongs to one field',async()=>{
 for(const answer of [['',['budget',500],['reserve',500]],['',['reserve',500],['budget',500]],['',['budget',500],['costs',500],['estimate',500]],['',wants(['Ustaw dochód na 500 funtów','budget']),['budget',500],['reserve',500]]])
  assert.deepEqual((await ask('Ustaw dochód na 500 funtów.',answer)).change.budget,{income:50000},JSON.stringify(answer))
 assert.deepEqual((await ask('Ustaw dochód i rezerwę na 500',['',['budget',500],['reserve',500]])).change.budget,{income:50000,reserve:50000})
 assert.deepEqual((await ask('Budżet 1500, rezerwa 200',['',['budget',1500],['reserve',200]])).change.budget,{income:150000,reserve:20000})
 const goals=await ask('Wpłać 50 na rower',['',['deposit','Rower',50],['deposit','Aparat',50],['Expense','Rower',day,null,null,null,50]],plan())
 assert.deepEqual(goals.change.items.map(i=>[i.kind,i.title]),[['Goal','Rower']])
 assert.equal((await ask('Wpłać po 50 na rower i aparat',['',['deposit','Rower',50],['deposit','Aparat',50]],plan())).items.length,2)
})
test('3. the same hour does not ask for another entry, a composed plan may',async()=>{
 const view=['open','Calendar'],list=wants(['Dodaj obiad jutro o 17:00','Task'],['otwórz kalendarz','open']),meal=['Task','Kolacja',T,'17:00',30]
 for(const extra of [['Task','Trening',T,'17:00',30],['Event','Zebranie',T,'17:30',60],['remind','Leki',T,'17:00'],['Study','Fizyka',T,'19:00',17]])for(const w of [[list],[]])
  assert.deepEqual((await ask('Dodaj obiad jutro o 17:00 i otwórz kalendarz.',['',...w,['Task','Obiad',T,'17:00',30],extra,view])).items,['Obiad'],JSON.stringify([extra,w.length]))
 // Marked as several entries, but in the way of the entry that was asked for.
 assert.deepEqual((await ask('Dodaj obiad jutro o 17:00 i otwórz kalendarz.',['',wants(['Dodaj obiad jutro o 17:00','Task','many'],['otwórz kalendarz','open']),['Task','Obiad',T,'17:00',30],['Task','Trening',T,'17:00',30],view])).items,['Obiad'])
 const travel=await ask('Jutro o 10 mam zajęcia, jadę 25 minut, potem godzina przerwy i nauka do 15',['',wants(['Jutro o 10 mam zajęcia, jadę 25 minut','Event','many'],['potem godzina przerwy','Task'],['nauka do 15','Study']),['Task','Dojazd',T,'09:35',25],['Event','Zajęcia',T,'10:00',90],['Task','Przerwa',T,'after',60],['Study','Nauka',T,'after',150]])
 assert.equal(travel.items.length,4);assert.equal(travel.calls,1)
 const loose=await ask('Jutro o 10 zajęcia, jadę 25 minut',['',['Task','Dojazd',T,'09:35',25],['Event','Zajęcia',T,'10:00',90]])
 assert.equal(loose.items.length,2,'a length that nothing else explains still tells of a journey')
 assert.ok(meal)
})
