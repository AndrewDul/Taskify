// Replays the recorded answers of a real model through the request builder,
// decoder, draft and save rules. No network. A recorded answer is used only when
// the situation in which it was given is the same, otherwise the conversation
// is marked for a later check with a real model and never counted as a success.
//   node scripts/replay-answers.mjs [--root=folder] [--out=file] [--show]
import {readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {asks} from './recorded-asks.mjs'

export const recording=JSON.parse(readFileSync(new URL('../test/fixtures/recorded-answers.json',import.meta.url),'utf8'))
export const at=new Date(recording.day+'T'+recording.time)
const config={account:'0'.repeat(32),token:'fake-only',free:true}
class NeedsModel extends Error{}

export async function load(root=resolve(import.meta.dirname,'..')){
 const from=path=>import(pathToFileURL(join(root,path)).href)
 const [brain,planner,tasky,schedule,memory,history,draft,cases]=await Promise.all(['server/brain.mjs','shared/planner.ts','shared/tasky.ts','shared/schedule.ts','shared/memory.ts','shared/history.ts','shared/draft.ts','scripts/model-check-cases.mjs'].map(from))
 const outcome=await from('shared/outcome.ts').catch(()=>undefined)
 return {...planner,...tasky,...schedule,...memory,...history,...draft,brain:brain.brain,cases:cases.cases,outcome}
}
// The situation of one request without the instruction text.
const situation=(input,retry)=>JSON.stringify([retry?'retry':'answer',input.history,input.draft,input.data||null])
const stable=p=>JSON.stringify([p.items,p.memory,p.groups,p.budgets,p.projects])

// "known" maps each situation of the recorded run to its answer. The first pass
// with the earlier code fills it, later passes only read it.
export async function replay(app,test,record,known,learn=false){
 const network=globalThis.fetch,now=new Date(at)
 let plan=app.planSchema.parse(JSON.parse(JSON.stringify(test.plan))),draft,history=[],board=!!test.start,light=false,lang=test.en?'en':'pl',live=false,saved
 const texts=[],replies=[],log=[]
 const pl=!test.en,t=(a,b)=>pl?a:b
 let message=-1
 try{
  for(const step of test.steps){
   if(step.save){
    if(!draft){log.push({save:'no draft'});continue}
    const next=app.planSchema.parse(JSON.parse(JSON.stringify(app.observeChanges(plan,app.approve(plan,draft),now)))),issue=app.planIssue(plan,next,now)
    if(issue){log.push({save:'refused '+issue});continue}
    saved=app.outcome?app.outcome.verify(plan,draft,next):undefined
    const removed=plan.memory.filter(n=>!next.memory.includes(n)),added=next.memory.filter(n=>!plan.memory.includes(n))
    history=app.forgetHistory(app.recordSave(history,draft),removed,added)
    log.push({save:'saved',...saved?{state:saved.state,shown:app.outcome.describe(saved,{pl,delivery:'open'})}:{}})
    plan=next;draft=undefined;continue
   }
   message++
   const recorded=record.messages[message],used=[]
   globalThis.fetch=async(url,options)=>{
    if(!String(url).startsWith('https://api.cloudflare.com/'))throw Error('Unexpected request')
    const body=JSON.parse(options.body),input=JSON.parse(body.input),retry=/Your last answer was refused/.test(body.instructions),key=record.id+' '+message+' '+situation(input,retry)
    let answer
    if(learn){answer=recorded.requests[used.length];if(answer)known.set(key,answer)}
    else answer=known.get(key)
    if(!answer){live=true;throw new NeedsModel(retry?'retry':input.data?'after read':'answer')}
    used.push({kind:retry?'retry':input.data?'after read':'answer',tokens:answer.tokens,output:answer.output})
    return Response.json({output_text:answer.output,usage:{input_tokens:answer.tokens[0],total_tokens:answer.tokens[0]+answer.tokens[1]}})
   }
   let reply
   try{({reply}=await app.brain(config,plan,{prompt:step.say,history:app.historyLines(history),draft:app.draftPayload(draft,plan),pl,selected:recording.day,view:test.start||'Chat'},now))}
   catch(error){
    if(!(error instanceof NeedsModel))throw error
    log.push({user:step.say,used,needs:error.message});break
   }
   const row={user:step.say,used};log.push(row);replies.push(reply)
   if(reply.invalid){row.invalid=true;row.shown=[reply.hint,t('Niczego nie zmieniłem.','Nothing has changed.')].filter(Boolean).join(' ');texts.push(row.shown)}
   else{
    for(const v of reply.views||[]){
     if(v.mode==='theme')light=v.target==='pearl'
     else if(v.mode==='language')lang=v.target
     else if(!['menu','timer','undo','play'].includes(v.mode))board=!(v.mode==='page'&&v.target==='Tasky')
    }
    const settled=app.settleReply(draft,reply,pl)
    draft=settled.change;row.shown=settled.shown||t('Gotowe.','Done.');row.change=reply.change;row.views=reply.views
    texts.push(row.shown);history=app.recordTurn(history,step.say,settled)
   }
   if(step.check)row.ok=!!step.check({texts,text:texts.at(-1),views:replies.at(-1)?.views||[],plan,draft,board,light,lang,unchanged:stable(plan)===stable(test.plan)})
  }
 }finally{globalThis.fetch=network}
 const state={texts,text:texts.at(-1)||'',views:replies.at(-1)?.views||[],allViews:replies.flatMap(r=>r.views||[]),plan,draft,board,light,lang,unchanged:stable(plan)===stable(test.plan),log,saved}
 let ok=false
 try{ok=!live&&!!test.check(state)}catch{ok=false}
 const wanted=asks(at)[test.id.slice(0,2)].map(([name,check])=>{let met=false;try{met=!live&&!!check(state)}catch{met=false};return {name,met}})
 const requests=log.flatMap(m=>m.used||[])
 return {id:test.id,area:test.area,en:test.en,ok,live,retried:requests.some(r=>r.kind==='retry'),asks:wanted,log,requests:requests.length,
  neurons:requests.reduce((n,r)=>n+(r.tokens[0]*recording.rates.input+r.tokens[1]*recording.rates.output),0),plan,unchanged:state.unchanged}
}
export async function replayAll(app,known,learn=false){
 const list=app.cases(at),rows=[]
 for(const record of recording.conversations)rows.push(await replay(app,list.find(c=>c.id===record.id),record,known,learn))
 return rows
}
export function summary(rows){
 const count=f=>rows.filter(f).length,wanted=rows.flatMap(r=>r.asks.map(a=>({...a,live:r.live})))
 const messages=rows.flatMap(r=>r.log.filter(m=>m.user)),done=messages.filter(m=>!m.needs)
 return {conversations:rows.length,passedWithoutRetry:count(r=>r.ok&&!r.retried),passedWithRetry:count(r=>r.ok&&r.retried),failed:count(r=>!r.ok&&!r.live),needsModel:count(r=>r.live),
  asks:wanted.length,met:wanted.filter(a=>a.met).length,unmet:wanted.filter(a=>!a.met&&!a.live).length,unknown:wanted.filter(a=>a.live).length,
  messages:messages.length,answered:done.filter(m=>!m.invalid).length,refused:done.filter(m=>m.invalid).length,notReplayed:49-done.length,
  requests:rows.reduce((n,r)=>n+r.requests,0),retries:rows.flatMap(r=>r.log.flatMap(m=>m.used||[])).filter(u=>u.kind==='retry').length,neurons:Math.round(rows.reduce((n,r)=>n+r.neurons,0))}
}
// The recorded run is rebuilt with the code that produced it, so the answers
// can be matched to their situations.
export const situations=()=>new Map(JSON.parse(readFileSync(new URL('../test/fixtures/recorded-situations.json',import.meta.url),'utf8')))

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const option=name=>process.argv.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3)
 const app=await load(option('root')?resolve(option('root')):undefined),learn=process.argv.includes('--learn')
 const known=learn?new Map():situations(),rows=await replayAll(app,known,learn)
 if(learn)writeFileSync(new URL('../test/fixtures/recorded-situations.json',import.meta.url),JSON.stringify([...known],null,0)+'\n')
 if(process.argv.includes('--show'))for(const r of rows){
  console.log('\n## '+r.id+' | '+(r.live?'NEEDS MODEL':r.ok?'pass':'FAIL')+(r.retried?' after a retry':'')+' | '+r.asks.map(a=>(a.met?'+':'-')+a.name).join(', '))
  for(const m of r.log)console.log(m.user?'  U: '+m.user+'\n  T: '+(m.needs?'[needs a real answer: '+m.needs+']':m.shown.replace(/\n/g,'\n     '))+' ('+m.used.map(u=>u.kind).join(', ')+')':'  SAVE '+m.save+(m.state?' '+m.state+' | '+m.shown.replace(/\n/g,'\n     '):''))
 }
 console.log('Recorded answers replayed offline, not a live model.',JSON.stringify(summary(rows),null,1))
 if(option('out'))writeFileSync(option('out'),JSON.stringify({summary:summary(rows),rows},null,1))
}
