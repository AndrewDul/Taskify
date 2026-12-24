// Simulated model output through the real request builder, decoder, draft rules
// and saved-plan checks. Every save is reloaded from JSON before the next turn.
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {brain} from '../server/brain.mjs'
import {planSchema,dateKey} from '../shared/planner.ts'
import {approve} from '../shared/tasky.ts'
import {planIssue} from '../shared/schedule.ts'
import {observeChanges} from '../shared/memory.ts'
import {forgetHistory,historyLines,recordCancel,recordSave,recordTurn} from '../shared/history.ts'
import {draftPayload,settleReply} from '../shared/draft.ts'
import {verify} from '../shared/outcome.ts'

const config={account:'0'.repeat(32),token:'fake-only',free:true}
export async function play(scenario,at){
 const network=globalThis.fetch
 try{return await converse(scenario,at)}finally{globalThis.fetch=network}
}
async function converse(scenario,at){
 const now=new Date(at),inputs=[],texts=[]
 let plan=planSchema.parse(JSON.parse(JSON.stringify(scenario.plan))),draft,history=[],views=[],calls=0,text='',local='',spare=0
 for(const turn of scenario.turns){
  const pl=!scenario.en
  if(turn.save){
   if(!draft)throw Error('No draft to save after: '+text)
   const next=planSchema.parse(JSON.parse(JSON.stringify(observeChanges(plan,approve(plan,draft),now))))
   const issue=planIssue(plan,next,now)
   if(issue)throw Error(issue)
   const proof=verify(plan,draft,next)
   if(proof.state!=='verified')throw Error('Not proven: '+JSON.stringify([proof.missing.map(c=>c.kind+' '+c.label),proof.unexpected]))
   const removed=plan.memory.filter(n=>!next.memory.includes(n)),added=next.memory.filter(n=>!plan.memory.includes(n))
   history=forgetHistory(recordSave(history,draft),removed,added)
   plan=next;draft=undefined
   continue
  }
  if(turn.cancel){draft=undefined;history=recordCancel(history);continue}
  calls=0
  globalThis.fetch=async(url,options)=>{
   if(!String(url).startsWith('https://api.cloudflare.com/'))throw Error('Unexpected request')
   inputs.push(JSON.parse(JSON.parse(options.body).input))
   const value=turn.model[Math.min(calls++,turn.model.length-1)]
   return Response.json({output_text:value?.raw??JSON.stringify(value),usage:{total_tokens:2,input_tokens:1}})
  }
  const {reply}=await brain(config,plan,{prompt:turn.user,history:historyLines(history),draft:draftPayload(draft,plan),pl,selected:dateKey(now)},now)
  // Requests beyond the scripted answers are retries that the scenario did not expect.
  spare+=Math.max(0,calls-turn.model.length)
  if(reply.invalid){views=[];text=reply.hint||'';texts.push(text);continue}
  const settled=settleReply(draft,reply,pl)
  draft=settled.change;views=reply.views||[];text=settled.shown;local=reply.local||''
  texts.push(text)
  history=recordTurn(history,turn.user,settled)
 }
 return {plan,draft,views,text,texts,inputs,calls,local,spare}
}
export async function runScenarios(list,at){
 const rows=[]
 for(const scenario of list){
  try{
   const state=await play(scenario,at),ok=!!scenario.check(state)
   rows.push({id:scenario.id,family:scenario.family,en:scenario.en,ok,spare:state.spare,...ok?{}:{text:state.text,items:state.plan.items.map(i=>[i.title,i.date,i.time,i.duration])}})
  }catch(error){rows.push({id:scenario.id,family:scenario.family,en:scenario.en,ok:false,error:error.message})}
 }
 return rows
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const file=process.argv[2]||'scripts/chat-scenarios.mjs'
 const {scenarios,clockAt}=await import(pathToFileURL(resolve(file)).href)
 const list=scenarios(),rows=await runScenarios(list,clockAt),failed=rows.filter(r=>!r.ok)
 const families=[...new Set(rows.map(r=>r.family))]
 console.log('Simulated model output, not a live model. Scenarios',rows.length,'families',families.length,'Polish',rows.filter(r=>!r.en).length,'English',rows.filter(r=>r.en).length,'passed',rows.length-failed.length)
 for(const f of families){const bad=failed.filter(r=>r.family===f);if(bad.length)console.log(f,bad.length,JSON.stringify(bad[0]).slice(0,500))}
 if(failed.length)process.exitCode=1
}
