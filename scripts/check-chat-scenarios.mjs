import assert from 'node:assert/strict'
import {openChat} from './chat-harness.mjs'
import {play} from './run-chat-scenarios.mjs'
import * as development from './chat-scenarios.mjs'
import * as control from './chat-scenarios-control.mjs'
import * as final from './chat-scenarios-final.mjs'

const shape=p=>({items:p.items.map(i=>[i.kind,i.title,i.date,i.time,i.duration,i.group,i.priority,i.repeat,i.value,i.saved,i.checks,i.remind,!!i.private,i.notes,i.end]),
 memory:p.memory,budgets:p.budgets||{},groups:p.groups,health:p.health,projects:(p.projects||[]).map(x=>[x.title,x.due,x.steps.length])})
// One conversation of every family runs in the real interface. After a reload
// the saved plan must equal the plan of the same conversation without a page.
export async function checkChatScenarios(browser,url,errors){
 const list=[]
 for(const [n,set] of [development,control,final].entries()){
  const families=new Map()
  for(const s of set.scenarios()){const row=families.get(s.family)||[];row.push(s);families.set(s.family,row)}
  let k=n
  for(const row of families.values())list.push({scenario:row[k++%row.length],clock:set.clockAt})
 }
 for(const row of list)row.expected=await play(row.scenario,row.clock)
 const queue=list.map((row,n)=>({...row,mobile:n%2===1})),failures=[]
 async function worker(){
  for(let job=queue.shift();job;job=queue.shift()){
   const {scenario,clock,expected,mobile}=job
   const chat=await openChat(browser,url,errors,{plan:scenario.plan,now:new Date(clock),mobile,ui:scenario.en?'en':'pl',locale:scenario.en?'en-GB':'pl-PL'})
   try{
    for(const turn of scenario.turns){
     if(turn.cancel){await chat.box.press('Escape');await chat.preview.waitFor({state:'hidden'});continue}
     if(!turn.save){await chat.say(turn.user,...turn.model);continue}
     await chat.preview.locator('.line > button.white').last().click()
     // Storing a private reminder asks for consent first.
     const question=chat.page.locator('dialog.question button.white')
     await Promise.race([chat.preview.waitFor({state:'hidden'}),question.waitFor()])
     if(await question.count())await question.click()
     await chat.preview.waitFor({state:'hidden'})
    }
    assert.equal(await chat.preview.count()>0,!!expected.draft,'open draft')
    await chat.page.reload()
    assert.deepEqual(shape(await chat.read()),shape(expected.plan))
   }catch(error){failures.push(scenario.id+' '+(mobile?'phone':'desktop')+': '+error.message.slice(0,600))}
   finally{await chat.context.close()}
  }
 }
 await Promise.all([worker(),worker(),worker()])
 assert.deepEqual(failures,[])
 console.log('Conversations in the interface matched the saved plan after reload:',list.length)
}
