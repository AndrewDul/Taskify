import test from 'node:test'
import assert from 'node:assert/strict'
import {detect,infer,localInput,localReply} from '../server/local-model.mjs'
import {empty,blank,dateKey,shift} from '../shared/planner.ts'

const model='qwen3:4b',tomorrow=shift(dateKey(),1)
const p={...empty(),memory:['Ola pracuje nad projektem Atlas','Ola lubi astronomię','Projekt Atlas dotyczy robotyki','Tim likes coffee','My password is secret'],
 items:[{...blank('Task',tomorrow),title:'Hidden',time:'11:00',private:true}],income:900123}
const prompt='Ola potrzebuje pomysłu na wystąpienie'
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
 for(const bad of [{...proposal,memory:'new fact'},{text:'Task saved',items:[]},{...proposal,items:[{...item,time:'11:00'}]},
  {...proposal,items:[{...item,title:'My password'}]},{...proposal,items:[{...item,date:'2000-01-01'}]}])assert.throws(()=>ask(bad))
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
})
