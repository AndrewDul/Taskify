import {chromium} from 'playwright-core'
import {createServer} from 'node:http'
import {readFileSync,writeFileSync} from 'node:fs'
import {once} from 'node:events'
import {resolve,extname,sep} from 'node:path'
import {scenarios} from './dialogue-cases.mjs'

const before=process.argv.includes('--before')
const root=resolve(before?'artifacts/before-XVIII':'dist')
const name=before?'before':'after'
const all=scenarios()
const only=process.argv.find(x=>x.startsWith('--families='))?.slice(11).split(',').map(Number)
const cases=all.filter(c=>(!only||only.includes(c.family))&&(!process.argv.includes('--dev')||c.dev)&&(!process.argv.includes('--sample')||!c.n))
const assets=new Map()
const server=createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname
 if(path==='/api/me')return res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({session:'guest',ai:false}))
 const file=resolve(root,'.'+(path==='/'?'/index.html':path))
 if(!file.startsWith(root+sep))return res.writeHead(404).end()
 try{
  if(!assets.has(file))assets.set(file,readFileSync(file))
  res.writeHead(200,{'content-type':{'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.svg':'image/svg+xml'}[extname(file)]||'application/octet-stream','cache-control':path==='/'?'no-store':'max-age=3600'})
  res.end(assets.get(file))
 }catch{res.writeHead(404).end()}
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const url='http://127.0.0.1:'+server.address().port
const results=[]
let browser
async function worker(queue,mobile){
 const context=await browser.newContext({locale:'en-GB',serviceWorkers:'block',reducedMotion:'reduce',isMobile:mobile,hasTouch:mobile,viewport:mobile?{width:390,height:844}:{width:1280,height:800}})
 const page=await context.newPage()
 page.setDefaultTimeout(12000)
 await page.clock.setFixedTime(new Date('2030-02-04T06:00:00'))
 let calls=0,errors=[],failure
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/api/local',async r=>{
  calls++
  if(failure===0)return r.abort()
  await r.fulfill(failure===1?{status:429,body:'{}'}:{status:200,contentType:'application/json',body:'{'})
 })
 await page.goto(url)
 const box=page.locator('form.ask textarea')
 await box.waitFor()
 for(const c of queue){
  failure=c.failure;calls=0;errors=[]
  const row={family:c.family,n:c.n,locale:c.locale,dev:c.dev,mobile}
  try{
   await page.evaluate(({p,failure})=>{
    localStorage.clear();sessionStorage.clear()
    localStorage.started='yes';localStorage.taskifyUI='en';localStorage.guest=JSON.stringify(p)
    if(failure!==undefined)localStorage.ollama='fixture'
   },c)
   await page.reload({waitUntil:'domcontentloaded'})
   await box.waitFor()
   const state=()=>page.evaluate(()=>JSON.parse(localStorage.guest))
   const initial=await state()
   const stable=p=>JSON.stringify([p.items,p.memory,p.income,p.costs,p.groups,p.reserve])
   const start=performance.now()
   for(const [j,turn] of c.turns.entries()){
    await box.fill(turn)
    await box.press('Enter')
    await page.waitForFunction(()=>!document.querySelector('.taskyMessage.pending')&&!document.querySelector('form.ask textarea')?.value)
    if(c.calendar&&j===(c.family===41?1:0))row.calendar=await page.locator('main .segment').filter({hasText:'Month'}).count()>0&&await box.isVisible()
   }
   row.ms=Math.round(performance.now()-start)
   const answer=await page.locator('.taskyMessage').allTextContents()
   const last=answer.at(-1)||''
   const preview=await page.locator('.preview').count()>0
   let ok=stable(initial)===stable(await state())&&(!c.calendar||row.calendar)
   if(c.titles||c.dates){
    if(preview){
     await page.locator('.preview > .line button.white').evaluate(b=>b.click())
     await page.waitForFunction(()=>!document.querySelector('.preview'))
     const {items}=await state()
     if(c.titles){
      ok&&=items.length===c.titles.length&&items.every((v,i)=>v.title===c.titles[i]&&v.date===c.date)&&items[0].time===c.time
     }else{
      const moved=initial.items.filter(i=>!i.private).map(i=>items.find(x=>x.id===i.id))
      ok&&=items.length===initial.items.length&&moved.every((v,i)=>v&&v.date===c.dates[i]&&v.duration===initial.items[i].duration)&&moved[0].time===c.earliest&&initial.items.filter(i=>i.private).every(i=>items.some(x=>x.id===i.id&&x.time===i.time&&x.date===i.date))
     }
     if(!ok)row.items=items.map(i=>[i.title,i.date,i.time])
    }else ok=false
   }else if(c.untouched)ok&&=preview===c.preview
   else if(c.reject)ok&&=!preview&&!!last
   else if(c.failure!==undefined)ok&&=calls===1&&!preview&&!!last&&await box.isEnabled()
   else if(c.negative)ok&&=!preview&&/No matches|nie widzę/i.test(last)
   else ok&&=!preview&&c.includes.every(s=>last.includes(s))&&!(c.excludes||[]).some(s=>last.includes(s))&&(!c.ordered||last.indexOf(c.includes[0])<last.indexOf(c.includes[1]))
   row.ok=ok&&!errors.length
   if(!row.ok)Object.assign(row,{last:last.slice(0,170),preview,calls,errors})
  }catch(e){row.ok=false;row.error=e.message.slice(0,190)}
  results.push(row)
 }
 await context.close()
}
try{
 browser=await chromium.launch()
 await Promise.all(Array.from({length:4},(_,i)=>worker(cases.filter((_,k)=>k%4===i),i%2===1)))
 results.sort((a,b)=>a.family-b.family||a.n-b.n)
 const suffix=cases.length===500?'':'-sample'
 writeFileSync('artifacts/'+name+suffix+'.json',JSON.stringify(results,null,2))
 console.log(name,results.filter(r=>r.ok).length,'/',results.length,'errors',results.filter(r=>r.error||r.errors?.length).length)
 console.log(Array.from({length:50},(_,i)=>results.filter(r=>r.family===i&&r.ok).length).join(' '))
 if(results.some(r=>r.error||r.errors?.length))process.exitCode=1
}finally{await browser?.close();server.close()}
