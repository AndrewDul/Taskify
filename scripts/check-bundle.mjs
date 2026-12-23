import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

export async function checkBundle(browser,url,errors){
 const ctx=await browser.newContext({locale:'pl-PL'})
 const page=await ctx.newPage()
 page.setDefaultTimeout(10000)
 page.on('pageerror',e=>errors.push(e.message))
 const scripts=[]
 page.on('response',r=>{
  if(r.request().resourceType()==='script'&&r.url().includes('/assets/'))scripts.push(r)
 })
 await page.goto(url)
 await page.getByRole('button',{name:'Dodaj · Zadanie',exact:true}).waitFor()
 const packs=scripts.filter(r=>/\/interface(West|East|Asia)-/.test(r.url()))
 assert.equal(packs.length,3)
 const dialogue=scripts.filter(r=>/\/dialogue-/.test(r.url()))
 assert.equal(dialogue.length,1)
 assert.equal(scripts.length-packs.length-dialogue.length,2)
 for(const script of scripts){
  assert.equal(script.headers()['content-encoding'],'gzip')
  assert.match(script.headers()['cache-control'],/immutable/)
  assert.ok((await script.body()).length<500000)
 }
 await page.waitForFunction(()=>navigator.serviceWorker.controller!==null)
 await ctx.setOffline(true)
 await page.reload()
 // The shell must never silently switch a disconnected account to guest data.
 await page.getByRole('alert').filter({hasText:'Nie można potwierdzić sesji'}).waitFor()
 assert.equal(await page.getByLabel('Zapytaj Tasky’ego',{exact:true}).count(),0)
 await ctx.setOffline(false)
 await page.reload()
 await page.getByLabel('Zapytaj Tasky’ego',{exact:true}).waitFor()
 await ctx.close()
 const offline=await browser.newContext({locale:'pl-PL',offline:true})
 const app=await offline.newPage()
 app.setDefaultTimeout(9000)
 app.on('pageerror',e=>errors.push(e.message))
 const network=[]
 app.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())})
 await app.goto(pathToFileURL(resolve('artifacts/Taskify.html')).href)
 await app.getByLabel('Zapytaj Tasky’ego',{exact:true}).fill('Chcialbym jutro pouczyc sie ROS od czternastej do osiemnastej')
 await app.getByRole('button',{name:'Wyślij wiadomość'}).click()
 await app.locator('.preview').waitFor()
 assert.match(await app.locator('.preview').innerText(),/14:00–18:00/)
 assert.equal(await app.locator('script[src],link[rel=modulepreload]').count(),0)
 assert.equal(network.length,0)
 await offline.close()
 console.log('Compressed split bundles, offline reload and standalone chat passed')
}
