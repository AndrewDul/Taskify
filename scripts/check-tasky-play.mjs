import assert from 'node:assert/strict'

export async function checkTaskyPlay(browser,url,errors){
 const page=await browser.newPage({serviceWorkers:'block',locale:'pl-PL',viewport:{width:1280,height:820},hasTouch:true})
 page.setDefaultTimeout(7500)
 page.on('pageerror',e=>errors.push(e.message))
 const tap=page.locator('.tapTeddy')
 const field=page.locator('.ask textarea')
 const choose=async (name,action=name)=>{
  await page.locator('.menuButton').click()
  await page.locator('[data-gift="'+name+'"]').click()
  await page.locator('[data-play="'+action+'"]').waitFor()
 }
 const checkClimb=async()=>{
  for(let i=0;i<45;i++){
   if(await page.locator('[data-phase="climb"]').count())break
   await page.clock.fastForward(1000)
  }
  const back=page.locator('[data-phase="climb"] .playCanvas')
  await back.waitFor()
  // The centre of the head should be opaque silver fur, not the black visor.
  const fur=await back.evaluate(canvas=>{
   const data=canvas.getContext('2d').getImageData(canvas.width*.46,canvas.height*.41,44,20).data
   let light=0
   for(let i=0;i<data.length;i+=4)if(data[i]>120&&data[i+3]>240)light++
   return light/(data.length/4)
  })
  assert.ok(fur>.9,'Expected to see the back of the head')
 }
 const seated=()=>page.locator('.taskyAvatar:not([data-play])').waitFor({timeout:23000})
 try{
  await page.clock.install()
  await page.goto(url)
  await tap.waitFor()
  await page.evaluate(()=>document.fonts.ready)
  await tap.click()
  const menu=page.locator('.taskyMenu')
  assert.doesNotMatch(await menu.innerText(),/Zmień plan dnia|Reschedule my day/i)
  assert.equal(await menu.locator('[data-gift]').count(),6)
  await page.keyboard.press('Escape')
  for(const kind of ['heart','sweet','flower','balloon','kiss']){
   await choose(kind)
   await page.clock.fastForward(720)
   await page.waitForFunction(()=>document.querySelector('.playCanvas')?.getContext('2d').getImageData(0,0,576,576).data.some(v=>v>0))
   if(kind==='flower'){
    await page.clock.fastForward(2900)
    await page.locator('[data-phase="deliver"]').waitFor()
    await checkClimb()
   }
   await page.clock.fastForward(kind==='flower'?55000:6000)
   await seated()
  }
  const seat=await tap.boundingBox()
  await choose('balloon','flight')
  await page.clock.fastForward(5000)
  const above=await tap.boundingBox()
  assert.ok(above.y<160&&above.x<seat.x-90)
  // Layout rounding can differ by a fraction of a pixel between frames.
  assert.ok(Math.abs(above.width-seat.width)<.01,'Tasky keeps the same size')
  await page.clock.fastForward(6500)
  await seated()
  assert.deepEqual(await tap.boundingBox(),seat)
  for(const touch of [false,true]){
   if(touch){await page.setViewportSize({width:375,height:720});await page.waitForTimeout(500)}
   await page.reload()
   await tap.waitFor()
   await page.waitForTimeout(450)
   await page.evaluate(()=>{
    const el=document.querySelector('.taskyAvatar')
    window.moves=[]
    new MutationObserver(()=>window.moves.push(el.dataset.play)).observe(el,{attributes:true,attributeFilter:['data-play']})
   })
   const box=await tap.boundingBox()
   const target=await field.boundingBox()
   const x=box.x+box.width/2,y=box.y+box.height/2,left=target.x+30
   if(touch){
    const cdp=await page.context().newCDPSession(page)
    for(const [type,at] of [['touchStart',x],['touchMove',left],['touchEnd',null]]){
     await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:at?[{x:at,y}]:[]})
     if(type==='touchMove')await page.waitForFunction(()=>document.querySelector('.tapTeddy').getBoundingClientRect().x<120)
    }
    await cdp.detach()
   }else{
    await page.mouse.move(x,y);await page.mouse.down()
    await page.mouse.move(left,y,{steps:5})
    await page.waitForFunction(at=>document.querySelector('.tapTeddy').getBoundingClientRect().x<at,left)
    await page.mouse.up()
   }
   const moves=await page.evaluate(()=>window.moves)
   assert.deepEqual(moves.slice(0,2),['drag','return'],(touch?'Touch':'Mouse')+' drag recorded '+moves)
   await page.clock.fastForward(28000)
   await seated()
   assert.ok(Math.abs((await tap.boundingBox()).x-box.x)<1)
   assert.equal(await menu.count(),0)
  }
  const text='To długi tekst do sprawdzenia przewijania. '.repeat(22)
  await field.fill(text)
  await choose('tour')
  await field.focus()
  await page.keyboard.type('abc')
  await page.clock.fastForward(1700)
  await page.locator('[data-phase="shake"]').waitFor()
  const send=page.locator('.voiceSend .send')
  assert.ok(await send.evaluate(el=>!!el.style.translate))
  assert.equal((await tap.boundingBox()).width,60)
  await page.clock.fastForward(3600)
  await page.locator('[data-phase="buttons"]').waitFor()
  assert.equal(await send.evaluate(el=>el.style.translate),'')
  assert.equal((await tap.boundingBox()).width,60)
  assert.ok(await page.locator('.presets button').last().evaluate(el=>!!el.style.translate))
  await page.setViewportSize({width:375,height:415})
  await page.keyboard.type('xyz')
  assert.equal(await field.inputValue(),text+'abcxyz')
  assert.equal(await field.evaluate(el=>getComputedStyle(el).scrollbarWidth),'none')
  assert.equal(await page.locator('[data-play="tour"] .tapTeddy').evaluate(el=>getComputedStyle(el).pointerEvents),'none')
  await checkClimb()
  await page.clock.fastForward(36000)
  await seated()
  assert.ok(await field.evaluate(el=>document.activeElement===el))
  await field.fill('')
  await page.setViewportSize({width:375,height:790})
  await page.reload()
  await tap.waitFor()
  await page.clock.fastForward(295000)
  assert.equal(await page.locator('.playCanvas').count(),0)
  await page.clock.fastForward(920000)
  await page.locator('[data-play="tour"]').waitFor()
  await page.emulateMedia({reducedMotion:'reduce'})
  await seated()
  await page.clock.fastForward(1220000)
  assert.equal(await page.locator('.playCanvas').count(),0)
  await choose('heart')
  await page.clock.fastForward(2000)
  await seated()
  for(const [width,height] of [[320,568],[360,720],[390,844],[768,1024],[941,618],[1440,900]]){
   await page.setViewportSize({width,height})
   await page.waitForTimeout(400)
   const issues=await page.evaluate(()=>{
    const issues=[]
    for(const selector of ['.home .toolbar','.welcome','.briefing','.composerTop','.quickActions','.briefActions']){
     const el=document.querySelector(selector)
     if(el&&el.scrollWidth>el.clientWidth+1)issues.push(selector)
    }
    const rect=s=>document.querySelector(s)?.getBoundingClientRect()
    const title=rect('.welcome h1'),card=rect('.briefing')
    if(title?.height&&card&&title.bottom+6>card.top)issues.push('heading')
    if(rect('.ask textarea').bottom>rect('.quickActions').top)issues.push('textarea')
    if(rect('.composerTop').bottom>rect('.ask textarea').top)issues.push('tools')
    if(rect('.send').right>rect('.composer').right)issues.push('send')
    return issues
   })
   assert.deepEqual(issues,[],'Unexpected overlap at '+width+' in '+issues.join(', '))
  }
  console.log('Tasky gifts, kisses, touch and mouse dragging, tour, typing, reduced motion and chat spacing passed')
 }finally{await page.close()}
}
