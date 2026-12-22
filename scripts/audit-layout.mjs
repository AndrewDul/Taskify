// Run after npm run build. Synthetic guest data, no user profile or remote services.
import {chromium} from 'playwright-core'
import {server} from './audit-server.mjs'
import {once} from 'node:events'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

function measure(selector){
 const root=document.querySelector(selector)
 if(!root)throw Error('No container '+selector)
 const all=[...root.querySelectorAll('button,input,select,textarea,a[href],[role=button]')]
 const controls=all.filter(el=>!el.disabled&&!el.closest('[inert],[aria-hidden=true],details:not([open])')&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden')
 const limits=innerWidth
 const dimensions=[],overlap=[],edges=[],cut=[],small=[],near=[]
 const id=e=>e.getAttribute('aria-label')||e.innerText?.trim().slice(0,22)||e.type||e.tagName
 const rect=el=>{
  const r=el.getBoundingClientRect()
  return [r.left,r.top,r.right,r.bottom,r.width,r.height].map(n=>Math.round(n*10)/10)
 }
 const touch=el=>el.matches('input[type=checkbox],input[type=radio]')?el.closest('label')||el:el
 // Keep the raw geometry for comparison. A scrolled-away row cannot cover the header.
 const visible=new Map(),intersections=[]
 for(const e of controls){
  const el=touch(e)
  let [l,t,r,b]=rect(el)
  for(let parent=el.parentElement;parent;parent=parent.parentElement){
   const style=getComputedStyle(parent)
   const [x,y,right,bottom]=rect(parent)
   if(style.overflowX!=='visible'){l=Math.max(l,x);r=Math.min(r,right)}
   if(style.overflowY!=='visible'){t=Math.max(t,y);b=Math.min(b,bottom)}
  }
  visible.set(e,[Math.max(l,0),Math.max(t,0),Math.min(r,innerWidth),Math.min(b,innerHeight)])
 }
 let gap=null
 for(const [i,e] of controls.entries()){
  const [x,y,right,bottom,w,h]=rect(touch(e))
  const name=id(e)
  dimensions.push({name,x,y,w,h})
  if(x< -1||right>limits+1)edges.push(name)
  if(w<24||h<24)small.push(name)
  if(e.matches('button,a')&&(e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2)&&getComputedStyle(e).overflow!=='visible')cut.push(name)
  for(const other of controls.slice(0,i)){
   if(e.contains(other)||other.contains(e))continue
   const [a,b,c,d]=rect(touch(other))
   const dx=Math.max(x-c,a-right),dy=Math.max(y-d,b-bottom)
   if(dx< -1&&dy< -1){
    overlap.push([name,id(other),-dx,-dy])
    const [l,t,r,bottomEdge]=visible.get(e),[left,top,end,base]=visible.get(other)
    const width=Math.min(r,end)-Math.max(l,left),height=Math.min(bottomEdge,base)-Math.max(t,top)
    if(width>1&&height>1)intersections.push([name,id(other),width,height])
   }
   else if(dx<=0||dy<=0){
    const space=Math.max(dx,dy)
    if(space>=0&&(gap===null||gap>space))gap=space
    if(space>=0&&space<4)near.push([name,id(other),space])
   }
  }
 }
 const covered=[],blocked=[]
 for(const e of controls){
  const centre=()=>{
   const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
   if(x<0||y<0||x>=innerWidth||y>=innerHeight)return
   const hit=document.elementFromPoint(x,y)
   if(hit&&!e.contains(hit))return id(hit.closest('button')||hit)
  }
  const by=centre()
  if(by)covered.push([id(e),by])
 }
 // Check whether an initially covered control remains unreachable after scrolling.
 for(const e of controls.filter(e=>covered.some(([name])=>name===id(e)))){
  e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
  const r=e.getBoundingClientRect()
  const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
  if(!hit||!e.contains(hit))blocked.push([id(e),hit?id(hit.closest('button')||hit):'outside'])
 }
 return {width:innerWidth,height:innerHeight,covered,blocked,overflow:Math.max(0,document.documentElement.scrollWidth-limits),
  dimensions,gap,overlap,intersections,edges,cut,small,near}
}
const rows=[],motion=[],errors=[]
const motionOnly=process.argv.includes('--motion')
let browser
try{
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const url='http://127.0.0.1:'+server.address().port
 browser=await chromium.launch()
 const sizes=motionOnly?Array.from({length:3},()=>[[390,844],[1440,900]]).flat():[[320,568],[360,640],[390,844],[844,390],[768,1024],[1024,768],[1440,900]]
 for(const [width,height] of sizes){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<960,locale:'en-GB',serviceWorkers:'block'})
  const p=await ctx.newPage()
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(5500)
  const click=(name,parent=p)=>parent.getByRole('button',{name,exact:true}).first().click()
  const modal=p.locator('.shade')
  const wait=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const check=async(view,selector='main')=>{
   await p.waitForTimeout(305)
   await wait()
   rows.push({view,...await p.evaluate(measure,selector)})
  }
  const sample=async(label,act)=>{
   if(width!==390&&width!==1440)return act()
   await p.evaluate(()=>{
    window.framesAt=[]
    window.kinds=new Set()
    function tick(t){
     window.framesAt.push(t)
     if(window.framesAt.length%8===2)for(const a of document.getAnimations())window.kinds.add(a.animationName||a.transitionProperty||a.constructor.name)
     window.auditFrame=requestAnimationFrame(tick)
    }
    window.auditFrame=requestAnimationFrame(tick)
   })
   await wait()
   await act()
   await p.waitForTimeout(850)
   motion.push({width,label,...await p.evaluate(()=>{
    cancelAnimationFrame(window.auditFrame)
    const times=window.framesAt.slice(1).map((t,i)=>t-window.framesAt[i]).sort((a,b)=>a-b)
    const q=f=>Math.round(times[Math.ceil(times.length*f)-1]*10)/10
    return {frames:times.length,median:q(.5),p95:q(.95),max:q(1),over50:times.filter(x=>x>50.1).length,animations:[...window.kinds]}
   })})
  }
  await p.goto(url)
  await p.getByLabel('Ask Tasky',{exact:true}).waitFor()
  await p.waitForTimeout(500)
  await check('Home')
  await sample('Tasky idle',async()=>{})
  await sample('Settings',()=>click('Settings'))
  await modal.waitFor()
  const close=async()=>{await click('Close',modal);await modal.waitFor({state:'hidden'})}
  if(motionOnly){
   const state=()=>p.locator('.neuralSignal,.neuralGlow').evaluateAll(els=>[...new Set(els.map(e=>getComputedStyle(e).animationPlayState))])
   assert.deepEqual(await state(),['paused'])
   await close()
   await p.waitForTimeout(450)
   assert.deepEqual(await state(),['running'])
   await sample('Chat reply',async()=>{
    await p.getByLabel('Ask Tasky',{exact:true}).fill('Dodaj nauke ROS jutro od 14 do 18')
    await click('Send message')
    await p.locator('.preview').waitFor()
   })
   await p.reload()
   await p.getByLabel('Ask Tasky',{exact:true}).waitFor()
   await p.waitForTimeout(500)
   await sample('Sidebar',async()=>{
    if(width>940){await click('Collapse sidebar');await p.waitForTimeout(330);await click('Expand sidebar')}
    else await click('Menu')
   })
   if(width>940){
    assert.equal(await p.locator('aside.resizing').count(),0,'Sidebar transition did not finish')
    assert.deepEqual(await state(),['running'])
   }
   await ctx.close()
   continue
  }
  await check('Settings','.shade')
  for(const [button,title] of [['Sign in','Account'],['Customise workspace','Workspace'],['Tasky memory','Memory'],['Privacy & storage','Privacy'],['Install Taskify','Install']]){
   await click(button,modal)
   await check(title,'.shade')
   if(title==='Workspace'){
    const footer=await modal.locator('.stickySave button').boundingBox()
    assert.ok(footer.y>=0&&footer.y+footer.height<=height,'Save layout must stay visible')
   }
   await close()
   await click('Settings')
  }
  await close()
  await click('Check in')
  await check('Check in')
  await p.getByText('More feelings',{exact:true}).click()
  await check('All scales')
  await p.reload()
  await p.getByLabel('Ask Tasky',{exact:true}).waitFor()
  for(const button of ['Reminders','Focus']){
   await click(button)
   await modal.waitFor()
   await check(button,'.shade')
   await close()
  }
  await click('New task')
  await modal.waitFor()
  const type=modal.locator('select').first()
  for(const kind of ['Task','Event','Study','Habit','Shopping','Expense','Goal','Alarm','Medication']){
   await type.selectOption({label:kind})
   await check('Form '+kind,'.shade')
  }
  await click('Close',modal)
  await click('Discard')
  await modal.waitFor({state:'hidden'})
  await sample('Chat reply',async()=>{
   await p.getByLabel('Ask Tasky',{exact:true}).fill('Dodaj nauke ROS jutro od 14 do 18')
   await click('Send message')
   await p.locator('.preview').waitFor()
  })
  await check('Chat preview')
  await p.locator('.draftCard button').first().click()
  await check('Draft editor')
  await p.reload()
  await p.getByLabel('Ask Tasky',{exact:true}).waitFor()
  const open=async()=>{if(!await p.locator('aside').isVisible())await click('Menu')}
  await sample('Sidebar',async()=>{
   if(width>940){await click('Collapse sidebar');await p.waitForTimeout(330);await click('Expand sidebar')}
   else if(await p.locator('aside').isVisible())await click('Close menu')
   else await open()
  })
  await open()
  await p.waitForTimeout(300)
  await check('Sidebar','aside')
  await click('Search',p.locator('aside'))
  await modal.waitFor()
  await check('Search','.shade')
  await close()
  for(const tab of ['Today','Calendar','Tasks','Study','Shopping','Goals','Routines','Insights','Finance']){
   await open()
   await click(tab,p.locator('aside'))
   if(width<=940&&await p.locator('aside').isVisible()){
    await click('Close menu')
    await p.locator('aside').waitFor({state:'hidden'})
   }
   await check(tab)
   if(tab==='Goals'){
    await p.locator('main summary').filter({hasText:'Linked tasks'}).first().click()
    await check('Linked tasks')
   }
  }
  for(const title of ['Edit budget','Add bill']){
   await click(title)
   await modal.waitFor()
   await check(title,'.shade')
   await close()
  }
  await ctx.close()
  console.log('Checked',width,height,rows.length)
 }
 assert.deepEqual(errors,[])
 for(const r of rows){
  const context=r.width+' '+r.view
  for(const key of ['small','blocked','cut','intersections'])assert.deepEqual(r[key],[],context+' '+key)
  for(const d of r.dimensions.filter(d=>d.name==='New task'))assert.ok(Math.min(d.w,d.h)>=38,context+' add button')
 }
 assert.equal(rows.filter(r=>r.overflow||r.edges.length).length,0,'Horizontal overflow')
}finally{
 await browser?.close()
 if(server.listening)await new Promise(resolve=>server.close(resolve))
 mkdirSync('artifacts',{recursive:true})
 writeFileSync(motionOnly?'artifacts/motion-audit.json':'artifacts/layout-audit.json',JSON.stringify({rows,motion,errors},null,1))
 console.log('Views',rows.length,'issues',rows.filter(r=>r.edges.length||r.intersections.length||r.overflow||r.cut.length||r.small.length||r.blocked.length).length)
}
