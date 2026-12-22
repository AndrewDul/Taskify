import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {dateKey,shift} from '../shared/planner.ts'
import {merge} from '../shared/tasky.ts'

test('a simulated Workers AI response stays a draft until the client explicitly saves it',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'taskify-cloud-test-'))
 Object.assign(process.env,{TASKIFY_DATA:folder,TASKIFY_TEST:'yes',CF_FREE_ONLY:'yes',CF_ACCOUNT:'0'.repeat(32),CF_TOKEN:'test-only'})
 const {server}=await import('../server/main.mjs')
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(async()=>{
  await new Promise(resolve=>server.close(resolve))
  rmSync(folder,{recursive:true})
 })
 const origin='http://127.0.0.1:'+server.address().port
 const request=globalThis.fetch
 let cookie='',session='guest'
 async function api(path,body,status=200){
  const response=await request(origin+'/api/'+path,{method:body?'POST':'GET',headers:{cookie,origin,'Content-Type':'application/json','X-Taskify-Session':session},body:JSON.stringify(body)})
  cookie=response.headers.get('set-cookie')?.split(';')[0]||cookie
  assert.equal(response.status,status,path)
  return response.json()
 }
 const result={text:'Czy zapisać tę propozycję?',groups:[],items:[{
  title:'Przygotować raport',kind:'Task',group:'University',priority:'High',repeat:'Once',
  date:shift(dateKey(),1),time:'14:30',duration:30,remind:true
 }]}
 const prompt='Przygotować raport jutro o 14:30, wysoki priorytet, przypomnij.'
 const stub=t.mock.method(globalThis,'fetch',async(url,options)=>{
  assert.equal(new URL(url).hostname,'api.cloudflare.com')
  const data=JSON.parse(options.body)
  assert.equal(data.model,'@cf/openai/gpt-oss-120b')
  assert.equal(JSON.parse(data.input).request,prompt)
  assert.deepEqual(JSON.parse(data.input).recent,['Report'])
  return Response.json({output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(result)}]}]})
 })
 const account=await api('register',{email:'planner@example.invalid',password:'temporary test user'})
 session=account.session
 assert.equal(account.ai,true)
 const body={prompt,history:['Report','moje hasło'],consent:true}
 await api('ask',{...body,consent:false},503)
 await api('ask',{...body,prompt:'Moje hasło'},400)
 assert.equal(stub.mock.callCount(),0)
 const draft=await api('ask',body)
 assert.equal(draft.change.items[0].time,'14:30')
 result.text='Zadanie zostało dodane do planu.'
 await api('ask',body,400)
 assert.equal(stub.mock.callCount(),2)
 assert.deepEqual((await api('me')).plan,account.plan)
 await api('state',{rev:account.rev,plan:merge(account.plan,draft.change)})
 const saved=(await api('me')).plan
 assert.equal(saved.items.length,1)
 assert.equal(saved.items[0].title,'Przygotować raport')
})
