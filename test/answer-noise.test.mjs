import test from 'node:test'
import assert from 'node:assert/strict'
import * as development from '../scripts/chat-scenarios.mjs'
import * as control from '../scripts/chat-scenarios-control.mjs'
import * as final from '../scripts/chat-scenarios-final.mjs'
import {play} from '../scripts/run-chat-scenarios.mjs'
import {readAnswer} from '../server/answer.mjs'

// The conversations were written long before this reader. Each answer is damaged
// in a way that keeps its meaning, then in ways that do not.
const json=v=>JSON.stringify(v),harmony=(channel,body)=>'<|channel|>analysis<|message|>User wants something. ["remove","Wrong"]<|end|><|start|>assistant<|channel|>'+channel+body+'<|return|>'
const noises={
 'final channel':v=>harmony('final','<|message|>'+json(v)),
 'missing mark':v=>harmony('final',' <|constrain|>json":'+json(v)),
 'commentary only':v=>harmony('commentary','<|message|>'+json(v)),
 'code fence':v=>'```json\n'+json(v)+'\n```',
 'copied pattern':v=>typeof v[0]==='string'&&v[0]?json(['reply',...v]):json(v),
 'lost first bracket':v=>v.length>1&&v.slice(1).every(Array.isArray)?(v[0]?json([v[0]])+',':'')+v.slice(1).map(json).join(',')+']':json(v),
 'one list per line':v=>v.length>1&&v.slice(1).every(Array.isArray)?[...v[0]?[json([v[0]])]:[],...v.slice(1).map(json)].join('\n'):json(v),
 'actions as text':v=>json(v.map(x=>Array.isArray(x)?json(x):x)),
 'question after the list':v=>v[0]===''?json(v)+'\n\nCoś jeszcze?':json(v),
 'empty row head':v=>json(v.map(x=>Array.isArray(x)&&/^[A-Z]/.test(x[0])?['',...x]:x))
}
const sets=[development,control,final].flatMap(s=>s.scenarios().map(c=>({...c,at:s.clockAt})))
const withAnswers=(scenario,change)=>({...scenario,turns:scenario.turns.map(t=>t.model?{...t,model:t.model.map(v=>v?.raw!==undefined?v:{raw:change(v)})}:t)})
const plain=p=>JSON.stringify(p).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g,'id')

test('noise around an answer never changes what a conversation ends with',async()=>{
 const names=Object.keys(noises),failed=[]
 let compared=0
 // Every conversation gets three kinds of noise, every kind meets some two hundred conversations.
 for(const [n,scenario] of sets.entries()){
  const clean=await play(scenario,scenario.at)
  for(const step of [0,3,7]){
   const name=names[(n+step)%names.length]
   try{
    const noisy=await play(withAnswers(scenario,noises[name]),scenario.at)
    compared++
    if(plain(noisy.plan)!==plain(clean.plan)||plain(noisy.draft||null)!==plain(clean.draft||null))failed.push(name+' | '+scenario.id)
    if(noisy.texts.some(t=>/<\||\["|"reply"|analysis/.test(t)))failed.push('shown '+name+' | '+scenario.id)
   }catch(error){failed.push(name+' | '+scenario.id+' | '+error.message)}
  }
 }
 assert.deepEqual(failed,[])
 assert.ok(compared>1900)
})
test('a cut answer changes nothing, wherever it ends',()=>{
 let cut=0
 for(const scenario of sets)for(const turn of scenario.turns)for(const value of turn.model||[]){
  if(value?.raw!==undefined||!Array.isArray(value)||!value.some(Array.isArray))continue
  const text=json(value)
  for(const part of [.35,.6,.85,.97]){
   const piece=text.slice(0,Math.floor(text.length*part))
   if(piece.length<2)continue
   cut++
   assert.throws(()=>readAnswer(piece),e=>['cut','format','empty','leak'].includes(e.reason),piece)
  }
 }
 assert.ok(cut>1500,String(cut))
})
