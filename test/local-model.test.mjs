import {guestContext} from '../shared/guest-context.ts'
import {planSchema} from '../shared/planner.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {detect,infer,localInput,localReply} from '../server/local-model.mjs'
import {empty,blank,dateKey,shift} from '../shared/planner.ts'

const model='qwen3:4b',tomorrow=shift(dateKey(),1)
const p={...empty(),memory:['Ola pracuje nad projektem Atlas','Ola lubi astronomię','Projekt Atlas dotyczy robotyki','Tim likes coffee','My password is secret'],
 items:[{...blank('Task',tomorrow),title:'Hidden',time:'11:00',private:true}],income:900123}
const prompt='Ola potrzebuje pomysłu na wystąpienie'
test('guest validation keeps private time blocks without private details or unrelated notes',()=>{
 const hidden={...blank('Medication',tomorrow),time:'16:00',title:'Tablets',notes:'Personal note'}
 const plan=planSchema.parse(guestContext({...p,items:[...p.items,hidden],openTopics:['Secret project']},prompt))
 assert.doesNotMatch(JSON.stringify(plan),/Tablets|Personal note|Hidden|Secret project|900123|Tim likes|password/)
 assert.deepEqual(plan.memory,p.memory.slice(0,3))
 assert.ok(plan.items.every(i=>i.private))
 assert.deepEqual(plan.items.map(i=>i.time),['11:00','16:00'])
 assert.deepEqual(localInput(plan,prompt,[]).data.schedule,[])
})
test('one-off local requests omit schedule, groups, notes and earlier turns for guests and accounts',()=>{
 const full={...p,groups:['Studio'],items:[{...blank('Event',tomorrow),title:'Workshop',time:'12:30'}]}
 for(const text of ['Bez pamięci wymyśl nazwę dla Oli','Bez moich danych zaplanuj jutro spacer','Without memory schedule a meeting tomorrow']){
  assert.deepEqual(guestContext(full,text),empty())
  const input=localInput(full,text,['User: Ola likes hiking'],p.memory)
  assert.deepEqual(input.recent,[])
  assert.deepEqual(input.data.schedule,[])
  assert.deepEqual(input.data.preferences,[])
  assert.doesNotMatch(JSON.stringify(input),/Studio|Workshop|12:30|Atlas|coffee|hiking/)
 }
})
test('local context includes confirmed relationships only and restricts schedule and history',()=>{
 const input=localInput(p,prompt,['User: My password is secret','User: Explain the topic'],[p.memory[3]])
 assert.deepEqual(input.data.connections,p.memory.slice(0,3))
 assert.doesNotMatch(JSON.stringify(input),/900123|Tim likes|Hidden|password|secret/)
 assert.deepEqual(input.recent,['User: Explain the topic'])
 assert.equal(localInput(empty(),prompt,[],p.memory).data.connections,undefined)
 const crowded={...p,items:Array.from({length:60},(_,i)=>({...blank('Task'),title:'x'.repeat(140)+i,time:'09:00'}))}
 const busy=localInput(crowded,prompt,[])
 assert.ok(busy.data.partialSchedule)
 assert.ok(JSON.stringify(busy).length<=6000)
})
test('local proposals cannot write arbitrary memory, invent saved actions or override private appointments',()=>{
 const item={title:'Slides',group:'Work',date:tomorrow,time:'12:00',kind:'Task',duration:30,repeat:'Once',priority:'High',remind:false}
 const proposal={text:'Review?',items:[item]}
 const ask=(body,q='Schedule slides')=>localReply(JSON.stringify(body),q,p)
 assert.equal(ask(proposal).change.items.length,1)
 assert.throws(()=>ask(proposal,'Bez zmian w planie'))
 assert.throws(()=>ask({text:prompt,items:[]},prompt),/echoed/)
 for(const bad of [{...proposal,memory:'new fact'},{text:'Task saved',items:[]},{...proposal,items:[{...item,time:'11:00'}]},
  {...proposal,items:[{...item,title:'My password'}]},{...proposal,items:[{...item,date:'2000-01-01'}]}])assert.throws(()=>ask(bad))
})
test('local model selection skips the thinking-only build that echoes structured requests',async t=>{
 const models=[{name:model,digest:'359d7dd4bcda'}]
 t.mock.method(globalThis,'fetch',async()=>Response.json({models}))
 assert.equal(await detect(),'')
 models.push({name:'qwen3:4b-instruct'})
 assert.equal(await detect(),'qwen3:4b-instruct')
})
test('Ollama uses only a selected local model and rejects an incomplete answer',async t=>{
 let remote=true,done=false
 const calls=[]
 t.mock.method(globalThis,'fetch',async (url,options)=>{
  assert.ok(url.startsWith('http://127.0.0.1:11434/api/'))
  assert.equal(options.redirect,'error')
  if(url.endsWith('tags'))return Response.json({models:[{name:model,remote_host:remote?'example.invalid':undefined}]})
  const body=JSON.parse(options.body)
  calls.push(body)
  return Response.json({model,done,message:{content:JSON.stringify({text:'Jasne.',items:[]})},prompt_eval_count:20,eval_count:6})
 })
 assert.equal(await detect(),'')
 remote=false
 assert.equal(await detect(),model)
 await assert.rejects(infer(p,prompt,[],[],'qwen3:8b'))
 await assert.rejects(infer(p,'hasło',[],[],model))
 await assert.rejects(infer(p,prompt,[],[],model))
 done=true
 assert.equal((await infer(p,prompt,[],[],model)).tokens,26)
 assert.equal(calls.length,2)
 assert.equal(calls[0].format.additionalProperties,false)
 assert.equal(calls[0].think,false)
 assert.equal(calls[0].stream,false)
 await infer(p,'Uzasadnij wybór.',['User: Wybierz nazwę','Tasky: Saturn'],[],model)
 assert.deepEqual(calls.at(-1).messages.slice(-3),[{role:'user',content:'Wybierz nazwę'},{role:'assistant',content:'Saturn'},{role:'user',content:'Uzasadnij wybór.'}])
 assert.doesNotMatch(JSON.stringify(calls.at(-1)),/schedule":\[|Hidden|900123/)
})

test('local Polish companion needs consent, tracks language switches and keeps conversation read-only',async t=>{
 const primary='qwen3:4b-instruct',pl='taskify-bielik:4.5b'
 const bodies=[]
 const models=[{name:primary},{name:pl,remote_model:'cloud'}]
 t.mock.method(globalThis,'fetch',async(url,options)=>{
  if(url.endsWith('tags'))return Response.json({models})
  const body=JSON.parse(options.body)
  bodies.push(body)
  return Response.json({model:body.model,done:true,message:{content:body.format?JSON.stringify({text:'Which day?',items:[]}):'Saturn.'}})
 })
 assert.equal(await detect(),primary)
 delete models[1].remote_model
 const pair=await detect()
 assert.equal(pair,primary+' + '+pl)
 const chat=async(q,selected=pair)=>{
  await infer(empty(),q,['User: Wymyśl nazwę','Tasky: Kosmos'],[],selected)
  return bodies.at(-1)
 }
 assert.equal((await chat('Jeszcze krocej',primary)).model,primary)
 assert.equal((await chat('Jeszcze krocej')).model,pl)
 assert.equal((await chat('Say that in English')).model,primary)
 for(const q of ['What if I schedule a trip?','How can I plan a trip?','Nie wpisuj nic, tylko doradz','Jak mam zaplanować tydzień?'])assert.equal((await chat(q)).format,undefined)
 const draft=await chat('Wpisz spotkanie na jutro')
 assert.equal(draft.model,primary)
 assert.ok(draft.format.properties.items)
})
