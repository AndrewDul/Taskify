import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {blank,empty,dateKey} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {turnInput,decodeTurn,readAnswer,brain} from '../server/brain.mjs'
import {conversations} from '../scripts/live-cases.mjs'

const now=new Date('2031-02-03T05:30')
const day=dateKey(now)
const config={account:'0'.repeat(32),token:'fake-only',free:true}
const response=value=>Response.json({output_text:JSON.stringify(value),usage:{total_tokens:15,input_tokens:12}})
const parse=(...actions)=>decodeTurn(['OK',...actions],empty(),now)
test('live fixtures cover five hundred distinct pairs of messages',()=>{
 const examples=conversations()
 assert.equal(examples.length,500)
 assert.equal(new Set(examples.map(c=>c.turns.join(' '))).size,500)
 assert.ok(examples.every(c=>c.turns.length===2&&c.check.length===2))
})

test('tool responses cannot directly persist changes or run arbitrary UI commands',()=>{
 for(const bad of [['approve'],['save'],['mail','enable'],['script','alert(1)'],['open','https://example.org'],['screen','click save'],['form','Account'],['budget',-1],['budget',1.555],['Task','Repair',day,'26:00'],['Task','Read','2031-02-31'],['Study','X',day,'09:00',45,'Unknown'],['remember','password example'],['removeGroup','Personal'],['Medication','Alert',day]]){
  assert.throws(()=>parse(bad),JSON.stringify(bad))
 }
 assert.throws(()=>parse(['Task','Sketch'],['unknown']))
 assert.throws(()=>decodeTurn(['Zapisano.'],empty()))
 // Words before the list are the model's own notes, not a message.
 assert.deepEqual(readAnswer('arbitrary text ["hi"]'),['hi'])
 assert.equal(parse(['screen']).screen,true)
 assert.equal(parse(['open','Study'],['open','Chat']).view.target,'Study')
 assert.equal(decodeTurn(['open','Study'],empty()).view.target,'Study')
 assert.equal(parse(['open','Chat']).view.target,'Tasky')
})

test('real provider output shapes are normalised without guessing a time or money',()=>{
 const wrapped=readAnswer('<|start|>assistant<|channel|>final<|constrain|>":["Hi"]<|return|>')
 assert.deepEqual(wrapped,['Hi'])
 const plan=empty()
 const r=decodeTurn(['OK',[['Plan',['Task','Travel',day,'07:35',25,'Personal','Once']],['Event','Lecture',day,'08:00',180,'University']]],plan,now)
 assert.deepEqual(r.change.items.map(i=>i.duration),[25,180])
 const consecutive=parse(['Event','Class',day,'09:00',180],['Task','Lunch',day,'after',45])
 assert.equal(consecutive.change.items[1].time,'12:00')
 const overnight=parse(['Event','Class',day,'23:40',60],['Task','Finish',day,'after',10])
 assert.equal(overnight.change.items[1].date,'2031-02-04')
 assert.equal(overnight.change.items[1].time,'00:40')
 assert.throws(()=>parse(['Task','No previous',day,'after',10]))
 assert.equal(plan.items.length,0)
 assert.equal(approve(plan,r.change).items.length,2)
 const correction=decodeTurn(['OK',['move','Travel',day,'07:30']],plan,now,day,true,r.change.items)
 assert.equal(correction.change.items.length,2)
 assert.equal(correction.change.items[0].time,'07:30')
 assert.equal(r.change.items[0].time,'07:35')
 const [study]=parse(['study','Music',day,'11:00',30,'Study']).change.items
 assert.equal(study.group,'University')
 assert.equal(parse(['budget',817.09]).change.budget.income,81709)
 assert.equal(parse(['reserve',52]).change.budget.reserve,5200)
 assert.equal(parse(['Goal','Violin',day,null,null,null,420]).change.items[0].value,42000)
 assert.equal(parse(['Medication','Private',day,'20:00']).change.grantHealth,true)
})

test('group, calendar and memory edits need a review and only reference known entities',()=>{
 const p=empty()
 p.groups.push('Studio')
 p.items.push({...blank('Task',day),title:'Work item'},{...blank('Task',day),title:'Hidden',private:true})
 const action=(...cmd)=>decodeTurn(['OK',cmd],p,now).change
 assert.equal(action('removeDay',day).removeDay.ids.length,1)
 assert.equal(action('removeGroup','Studio').removeGroup,'Studio')
 assert.equal(action('rename','Studio','Workshop').rename.to,'Workshop')
 assert.equal(action('moveGroup','Studio','Health').layout.spaces.find(s=>s.name==='Studio').area,'Health')
 assert.equal(action('remove','Work item').remove,p.items[0].id)
 assert.throws(()=>action('remove','Hidden'))
 assert.throws(()=>action('forget','Missing'))
 const note=approve(p,action('remember','Lubię akwarele'))
 assert.equal(note.memory.length,1)
 assert.equal(p.memory.length,0)
})

test('the latest message is preserved and private stored alerts do not enter calendar context',()=>{
 const p=empty()
 p.items.push({...blank('Medication',day),title:'Excluded label',time:'08:30',remind:true})
 const prompt='Rozmawiamy o tabletkach, wydatkach i budżecie. £30'
 const input=turnInput(p,{prompt,history:Array(20).fill('a')},now)
 assert.equal(input.request,prompt)
 assert.equal(input.history.length,12)
 assert.doesNotMatch(JSON.stringify(input),/Excluded label/)
})

test('a malformed tool response gets one validation retry, never a local interpretation',async t=>{
 const answers=[['OK',['bad']],['OK',['open','Calendar']]]
 const seen=[]
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  seen.push(JSON.parse(JSON.parse(opts.body).input).request)
  return response(answers.shift()||['OK',['bad']])
 })
 const req={prompt:'Otwórz kalendarz'}
 const first=await brain(config,empty(),req,now)
 assert.equal(first.reply.view.mode,'calendar')
 assert.equal(first.tokens,30)
 assert.equal((await brain(config,empty(),req,now)).reply.invalid,true)
 assert.deepEqual(seen,Array(4).fill(req.prompt))
})

test('chat forwards every consented turn for guest and account, checks identity and revision, never writes the draft',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'taskify-brain-'))
 Object.assign(process.env,{TASKIFY_DATA:folder,TASKIFY_TEST:'yes',CF_FREE_ONLY:'yes',CF_ACCOUNT:config.account,CF_TOKEN:config.token})
 const {server}=await import('../server/main.mjs')
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(async()=>{await new Promise(resolve=>server.close(resolve));rmSync(folder,{recursive:true})})
 const origin='http://127.0.0.1:'+server.address().port,request=globalThis.fetch
 let session='guest',cookie=''
 async function call(route,body,status=200){
  const res=await request(origin+'/api/'+route,{method:body?'POST':'GET',headers:{origin,cookie,'Content-Type':'application/json','X-Taskify-Session':session},body:body&&JSON.stringify(body)})
  assert.equal(res.status,status)
  cookie=res.headers.get('set-cookie')?.split(';')[0]||cookie
  return res.json()
 }
 const requests=[]
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  assert.equal(new URL(url).hostname,'api.cloudflare.com')
  const body=JSON.parse(opts.body)
  assert.equal(body.model,'@cf/openai/gpt-oss-120b')
  requests.push(JSON.parse(body.input))
  return response(['draft',['budget',380]])
 })
 const payload={plan:empty(),prompt:'hi',consent:true}
 await call('chat',{...payload,consent:false},503)
 await call('chat',{...payload,prompt:'x'.repeat(16001)},400)
 assert.equal(requests.length,0)
 for(const prompt of ['hej','otwórz kalendarz','tak','Anuluj','ustaw budżet 380 GBP','przypomnij o tabletkach','a'.repeat(16000)]){
  // Only the message that names the amount may lead to this change.
  assert.equal((await call('chat',{...payload,prompt})).change?.budget.income,prompt.includes('380')?38000:undefined)
  assert.equal(requests.at(-1).request,prompt)
 }
 const user=await call('register',{email:'fiction@example.invalid',password:randomUUID()})
 await call('chat',payload,409)
 session=user.session
 await call('chat',{...payload,rev:user.rev+1},409)
 // Six messages say nothing about the amount, so each of them is asked once more.
 assert.equal(requests.length,13)
 await call('chat',{...payload,rev:user.rev,plan:{...empty(),groups:['guest only']}})
 assert.ok(!requests.at(-1).groups.includes('guest only'))
 assert.deepEqual((await call('me')).plan,user.plan)
})
