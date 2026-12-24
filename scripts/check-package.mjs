// Builds the Windows package, copies it outside the repository and starts it the
// way its launcher does, with fictional data and scripted answers. The copy has no
// source files and no node_modules, so anything left out of the package shows.
//   node scripts/check-package.mjs
import assert from 'node:assert/strict'
import {spawn,spawnSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {cpSync,existsSync,mkdtempSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import net from 'node:net'
import {tmpdir} from 'node:os'
import {basename,dirname,join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright-core'
import {blank,dateKey,empty,shift} from '../shared/planner.ts'

const built=spawnSync(process.execPath,['scripts/portable.mjs'],{encoding:'utf8'});assert.equal(built.status,0,built.stderr)
const source=built.stdout.trim().split(/\r?\n/).at(-1),home=mkdtempSync(join(tmpdir(),'taskify-package-')),folder=join(home,'Taskify'),data=join(home,'data')
assert.equal(dirname(source),resolve('artifacts'));assert.match(basename(source),/^windows-/)
cpSync(source,folder,{recursive:true});rmSync(source,{recursive:true})
for(const name of ['node_modules','src','server','shared','.env','.taskify'])assert.equal(existsSync(join(folder,name)),false,name)
// The provider is replaced before the package loads. Nothing else is reachable.
const preload=join(home,'preload.mjs'),day=dateKey(),T=shift(day,1)
writeFileSync(preload,`
import {goOffline} from ${JSON.stringify(pathToFileURL(resolve('scripts/offline.mjs')).href)}
goOffline()
const script=${JSON.stringify({
 pl:{list:['',['wants',['Usuń Pranie jutro','remove'],['otwórz kalendarz','open','Calendar'],['zmień język na niemiecki','language','de']],['remove','Pranie',T],['remove','Raport'],['open','Calendar'],['language','de']],
  tools:[['note_wishes',{intents:[{words:'Usuń Pranie jutro',op:'remove'},{words:'otwórz kalendarz',op:'open',target:'Calendar'},{words:'zmień język na niemiecki',op:'language',target:'de'}]}],['remove_entry',{title:'Pranie',saved_date:T}],['remove_entry',{title:'Raport'}],['open_view',{view:'Calendar'}],['change_interface',{language:'de'}]]}})}
globalThis.fetch=async(url,options)=>{
 if(new URL(url).hostname!=='api.cloudflare.com')throw Error('Blocked '+url)
 const chat=String(url).endsWith('/chat/completions'),usage={prompt_tokens:9,completion_tokens:9,total_tokens:18}
 return Response.json(chat?{choices:[{message:{content:null,tool_calls:script.pl.tools.map(([name,args],i)=>({id:'c'+i,function:{name,arguments:JSON.stringify(args)}}))},finish_reason:'tool_calls'}],usage}:{output_text:JSON.stringify(script.pl.list),usage:{input_tokens:9,total_tokens:18}})
}`)
const port=await new Promise(done=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const n=s.address().port;s.close(()=>done(n))})}),url='http://127.0.0.1:'+port
// A clean environment. No setting of this computer or of the owner gets in.
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(path|systemroot|windir|temp|tmp|comspec|pathext)$/i.test(k)))
const start=format=>new Promise((done,fail)=>{
 const child=spawn(process.execPath,['--import',pathToFileURL(preload).href,'taskify.mjs'],{cwd:folder,env:{...env,PORT:String(port),TASKIFY_DATA:data,CF_ACCOUNT:'0'.repeat(32),CF_TOKEN:'fake-only',CF_FREE_ONLY:'yes',TASKIFY_ANSWER_FORMAT:format}})
 child.output='';for(const s of [child.stdout,child.stderr])s.on('data',d=>child.output+=d)
 child.once('exit',code=>fail(Error('The package stopped with '+code+'\n'+child.output)))
 const until=Date.now()+20000,look=async()=>{try{if((await fetch(url)).ok)return done(child)}catch{/* It is still starting. */}if(Date.now()>until){child.kill();return fail(Error('The package did not start\n'+child.output))}setTimeout(look,150)}
 look()
})
const stop=child=>new Promise(done=>{child.removeAllListeners('exit');child.once('exit',done);child.kill()})
const login={email:'package-'+randomUUID().slice(0,8)+'@example.invalid',password:randomUUID()}
let child,browser
try{
 browser=await chromium.launch()
 const context=await browser.newContext({serviceWorkers:'block',locale:'pl-PL'}),errors=[]
 await context.route(u=>u.hostname!=='127.0.0.1',r=>r.abort())
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message))
 const call=(path,body)=>page.evaluate(async({path,body})=>{const me=await (await fetch('/api/me')).json(),r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Taskify-Session':me.session||''},body:JSON.stringify(body)});return {status:r.status,value:await r.json().catch(()=>({}))}},{path,body}),me=async()=>(await context.request.get(url+'/api/me')).json()
 const rounds=['list','tools']
 for(const [n,format] of rounds.entries()){
  child=await start(format)
  await page.goto(url);await page.locator('form.ask textarea').waitFor()
  if(!n)assert.equal((await call('register',login)).status,200)
  else assert.equal((await call('login',login)).status,200,'the account survives a restart')
  if(n)assert.deepEqual((await me()).plan.items.map(i=>i.title),['Raport'],'the plan survives a restart')
  const items=['Pranie','Raport'].map(title=>({...blank('Task',T),title}))
  assert.equal((await call('state',{rev:(await me()).rev,plan:{...empty(),items}})).status,200)
  await page.evaluate(async()=>{const me=await (await fetch('/api/me')).json();localStorage.setItem('taskify.chat.all.v2.'+me.session,'on')})
  await page.reload()
  const box=page.locator('form.ask textarea');await box.waitFor()
  const answered=page.waitForResponse(r=>r.url().endsWith('/api/chat'))
  await box.fill('Usuń Pranie jutro, otwórz kalendarz i zmień język na niemiecki.');await box.press('Enter')
  const response=await answered,reply=await response.json();assert.equal(response.status(),200,JSON.stringify(reply))
  await page.waitForFunction(()=>document.documentElement.lang.startsWith('de'))
  assert.equal(reply.change.remove,items[0].id);assert.equal(reply.change.removals,undefined)
  await page.locator('.preview .line > button.white').last().click()
  const question=page.locator('dialog.question button.white');await Promise.race([page.locator('.preview').waitFor({state:'hidden'}),question.waitFor()]);if(await question.count())await question.click()
  await page.locator('.preview').waitFor({state:'hidden'})
  assert.deepEqual((await me()).plan.items.map(i=>i.title),['Raport'])
  // Every translation that the page can ask for is in the package.
  for(const file of readdirSync(join(folder,'dist','assets')))assert.equal((await context.request.get(url+'/assets/'+file)).status(),200,file)
  await page.evaluate(()=>localStorage.setItem('taskifyUI','pl'))
  await stop(child);assert.doesNotMatch(child.output,/Error|Cannot find|ENOENT/,child.output);child=undefined
 }
 assert.deepEqual(errors,[])
 console.log('The Windows package starts outside the repository, keeps an account and a plan after a restart, and answers in both formats')
}finally{if(child)await stop(child);await browser?.close();rmSync(home,{recursive:true,force:true,maxRetries:5,retryDelay:200})}
