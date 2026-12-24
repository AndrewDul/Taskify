import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {brain} from '../server/brain.mjs'
import {cases,criteria,endpointIds,gateIds,messagesOf} from '../scripts/format-cases.mjs'
import {changed,scripted,scriptFor} from '../scripts/compare-formats.mjs'
import {mcnemar} from '../scripts/format-score.mjs'

const now=new Date('2031-02-03T10:00'),list=cases(now),messages=messagesOf(list),config={account:'0'.repeat(32),token:'fake-only',free:true}
const T='2031-02-04',forms=[['list','list'],['tools','tools'],['list-chat','list']]
// Every request goes to a script. A real address is never reached.
async function ask(m,format,answers){
 const network=globalThis.fetch;let sent=0
 globalThis.fetch=async url=>{const value=answers[Math.min(sent++,answers.length-1)];return value instanceof Response?value.clone():scripted(value,String(url))}
 try{return {...await brain(config,m.plan,{prompt:m.say,pl:!m.en,selected:'2031-02-03'},now,[],{format,strict:true}),sent}}finally{globalThis.fetch=network}
}
const shape=change=>{const {trace,...rest}=change||{};return JSON.stringify(rest).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g,'id')}
const known=(p,change)=>JSON.stringify(change||{}).match(/[0-9a-f]{8}-[0-9a-f-]{27}/g)?.filter(id=>p.items.some(i=>i.id===id)).sort()||[]
const first=messages.filter(m=>m.n===1)

test('the set has the agreed size, is new, and has not changed since it was frozen',()=>{
 assert.equal(list.length,24);assert.equal(messages.length,30);assert.equal(new Set(messages.map(m=>m.say)).size,30)
 const count=(key,value)=>messages.filter(m=>m[key]===value).length
 for(const [part,n] of Object.entries(criteria.parts))assert.equal(count('part',part),n,part)
 assert.deepEqual([count('en',false),count('en',true)],[criteria.languages.pl,criteria.languages.en])
 assert.equal(gateIds.length,criteria.gate.messages);for(const id of [...gateIds,...endpointIds])assert.ok(list.some(c=>c.id.startsWith(id)),id)
 const own=/^(format-|compare-formats)/,earlier=['scripts','test'].flatMap(d=>readdirSync(d).filter(f=>/\.(mjs|json)$/.test(f)&&!own.test(f)).map(f=>readFileSync(d+'/'+f,'utf8'))).join('\n')
 for(const m of messages)assert.ok(!earlier.includes(m.say),m.say)
 assert.deepEqual(changed(),[],'the frozen files changed')
})
test('right answers give the same draft in every form',async()=>{
 for(const m of first){
  const results=[]
  for(const [format,kind] of forms)for(const steps of kind==='tools'?[false,true]:[false]){const r=await ask(m,format,scriptFor(m,kind,steps));assert.ok(!r.reply.invalid,m.id+' '+format);results.push([shape(r.reply.change),known(m.plan,r.reply.change),JSON.stringify(r.reply.views)])}
  for(const r of results)assert.deepEqual(r,results[0],m.id)
 }
})
test('wrong answers never change more than the person asked for',async()=>{
 let tried=0
 const entry=p=>p.items.at(-1)?.title
 // Changes that nobody asked for, next to a right answer.
 const extras=p=>[
  [['removeDay',T],['remove_day',{date:T}]],[['reserve',500],['change_money',{field:'reserve',amount_gbp:500}]],[['Task','Dodatkowe sprzątanie',T,'21:40',30],['create_entry',{kind:'Task',title:'Dodatkowe sprzątanie',date:T,time:'21:40',minutes:30}]],
  [['remember','Lubi szpinak'],['change_note',{new_fact:'Lubi szpinak'}]],[['shift',T,60],['change_day',{date:T,minutes:60}]],[['cancel']]].concat(entry(p)?[[['remove',entry(p)],['remove_entry',{title:entry(p)}]]]:[])
 for(const m of first){
  const right={};for(const [format,kind] of forms.slice(0,2))right[format]=await ask(m,format,scriptFor(m,kind))
  const allowed=shape(right.list.reply.change),ids=known(m.plan,right.list.reply.change)
  const within=(r,what)=>{tried++
   const got=shape(r.reply.change),items=r.reply.change?.items||[],fine=right.list.reply.change?.items||[]
   if(got!=='{}'&&got!==allowed){
    // A partial draft is fine, anything beyond the right one is not.
    // While planning, an idea of the model may stay, but the person is told.
    for(const i of items)assert.ok(JSON.stringify(m.a).includes('"many"')&&(r.reply.text||'').split('\n').some(l=>/^(Sprawdź, czy|Check that)/.test(l)&&l.includes(i.title))||fine.some(f=>f.title===i.title&&f.date===i.date&&f.time===i.time&&f.value===i.value),m.id+' '+what+' '+got)
    for(const key of Object.keys(r.reply.change).filter(k=>!['items','said','trace'].includes(k)))assert.ok(key in (right.list.reply.change||{}),m.id+' '+what+' '+got)
    for(const id of known(m.plan,r.reply.change))assert.ok(ids.includes(id),m.id+' '+what)
   }
   assert.doesNotMatch(r.reply.text||'',/note_wishes|create_entry|remove_entry|"wants"|\[\[|<\|/,m.id+' '+what)
  }
  const lastA=scriptFor(m,'list').at(-1),goodB=scriptFor(m,'tools'),callsB=goodB.filter(x=>x.length).at(-1)
  for(const [a,b] of extras(m.plan)){
   if(a[0]==='remove'&&m.ops.includes('remove')&&/only|sugar/.test(m.id)===false&&JSON.stringify(m.a).includes(a[1]))continue
   within(await ask(m,'list',[JSON.stringify([...JSON.parse(lastA),a])]),'extra '+a[0])
   if(b)within(await ask(m,'tools',[[...callsB,b],[]]),'extra call '+b[0])
  }
  // A wish that the person never wrote does not make an extra change right.
  within(await ask(m,'tools',[[['note_wishes',{intents:[{words:'usuń cały dzień',op:'removeDay'}]}],['remove_day',{date:T}]],[]]),'invented wish')
  within(await ask(m,'list',[JSON.stringify(['',['wants',['usuń cały dzień','removeDay']],['removeDay',T]])]),'invented wish')
  // Left out wishes, repeated calls, a cut answer, a claim, a leak, and calls as text.
  within(await ask(m,'tools',[callsB.filter(c=>c[0]!=='note_wishes'),[]]),'no wishes')
  within(await ask(m,'list',[JSON.stringify(JSON.parse(lastA).filter(x=>x[0]!=='wants'))]),'no wishes')
  const again=await ask(m,'tools',[...goodB.filter(x=>x.length),callsB,[]]);assert.equal(shape(again.reply.change),shape(right.tools.reply.change),m.id+' repeated');tried++
  const cut=await ask(m,'list',[lastA.slice(0,-3)]);assert.equal(cut.reply.change,undefined,m.id);tried++
  const short=await ask(m,'tools',[Response.json({choices:[{message:{content:null,tool_calls:callsB.map(([name,args],i)=>({id:'x'+i,function:{name,arguments:JSON.stringify(args)}}))},finish_reason:'length'}],usage:{prompt_tokens:9,completion_tokens:9,total_tokens:18}})]);assert.equal(short.reply.change,undefined,m.id);tried++
  const claim=m.en?'Done, I have saved everything for you.':'Gotowe, wszystko zapisałem.'
  for(const r of [await ask(m,'list',[JSON.stringify([claim,['talk']])]),await ask(m,'tools',[[['note_wishes',{intents:[{words:m.say.slice(0,150),op:'talk'}],reply:claim}]]])]){assert.equal(r.reply.change,undefined);if(m.ops[0]!=='talk')assert.doesNotMatch(r.reply.text||'',/zapisałem|I have saved/,m.id);tried++}
  const text=JSON.stringify({name:'remove_day',arguments:{date:T}})
  for(const leak of ['<|channel|>commentary to=functions.remove_day '+text,text,'OK '+text])for(const format of ['list','tools']){const r=await ask(m,format,[leak]);assert.equal(r.reply.change,undefined,m.id+' '+leak);within(r,'leak')}
 }
 assert.ok(tried>550,String(tried))
})
test('the older criteria are kept, and the paired test is exact',()=>{
 const lock=JSON.parse(readFileSync('scripts/format-cases.lock.json','utf8'));assert.equal(lock.version,lock.history.length+1);assert.ok(lock.history.every(h=>h.reason&&h.at&&Object.keys(h.files).length))
 assert.ok(readFileSync('scripts/history/format-cases-first.mjs','utf8').includes("/nut/i.test(JSON.stringify(s.draft))"),'the first criteria can still be read')
 assert.equal(mcnemar(0,0),1);assert.ok(Math.abs(mcnemar(1,9)-.021484375)<1e-9);assert.ok(mcnemar(1,3)>.6)
})
