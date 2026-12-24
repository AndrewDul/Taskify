import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {getCloudConfig,requestAI,model} from '../server/cloud.mjs'
import {readAnswer,decodeTurn,instructions} from '../server/brain.mjs'
import {conversations,plan,clock} from './live-cases.mjs'
import {createHash} from 'node:crypto'
import {BudgetStop,guardCloud} from './request-budget.mjs'

// Synthetic cases only. No sessions, actual accounts or planner storage in this runner.
const cfg=getCloudConfig(process.env.TASKIFY_DATA||'.taskify')
if(!cfg)throw Error('Missing Cloudflare configuration')
const guard=guardCloud('live-dialogues',{model})
const cases=conversations()
if(cases.length!==500||new Set(cases.map(c=>c.turns.join('\n'))).size!==500)throw Error('Repeated or missing dialogue')
const size=10,dir='artifacts/live-dialogues'
mkdirSync(dir,{recursive:true})
const system=instructions+'\nSynthetic evaluation: ten independent conversations, common today=2030-02-04 Monday 05:00, groups Personal University Work Health Home Studio. Respond ONLY to request per row. Previous turns are context. Never mix rows. JSON object keyed by ID. Example {"0":["Sure",["open","Calendar","2030-02-07"]],"1":["Hi!"],"2":["Szkic",["Task","Spacer","2030-02-05","10:00",30,"Health"]]}. First element MUST be reply string. Minimise reasoning, short replies.'
const key=createHash('sha256').update(system+JSON.stringify(cases.map(c=>c.turns))).digest('hex').slice(0,12)
const file=dir+'/'+key+'.json'
const data=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{model,requests:[],rows:{}}
const cost=()=>Math.ceil(data.requests.reduce((n,r)=>n+r.input*0.031818+r.output*0.068182,0))
const save=()=>writeFileSync(file,JSON.stringify(data,null,1))
const stop=Number(process.env.TASKIFY_LIVE_BATCHES||50)
const budget=Number(process.env.TASKIFY_LIVE_NEURONS||8350)
function score(c,n){
 const row=data.rows[c.id]?.[n]
 if(!row)return false
 try{
  const draft=n&&score(c,0)?decodeTurn(data.rows[c.id][0],plan,clock,undefined,!c.en).change?.items:[]
  return !!c.check[n](decodeTurn(row,plan,clock,undefined,!c.en,draft))
 }
 catch{return false}
}
const missing=[]
for(let i=0;i<cases.length;i+=size){
 const group=cases.slice(i,i+size)
 for(const n of [0,1])if(group.some(c=>!data.rows[c.id]?.[n]))missing.push({group,n})
}
async function batch(group,n){
 const input=JSON.stringify(group.map(c=>({id:c.id,history:n?[c.turns[0],data.rows[c.id][0]]:undefined,request:c.turns[n]})))
 const result=await requestAI(cfg,{instructions:system,input,reasoning:{effort:'low'},max_output_tokens:2800})
 const rec={start:group[0].id,turn:n,input:result.inputTokens,output:result.tokens-result.inputTokens}
 data.requests.push(rec)
 save()
 const obj=readAnswer(result.text)
 for(const c of group){
  if(!Array.isArray(obj[c.id]))throw Error('Missing case '+c.id)
  ;(data.rows[c.id]??=[])[n]=obj[c.id]
 }
 save()
 console.log(rec.start,n,group.filter(c=>score(c,n)).length+'/'+size,'cumulative neurons ~',cost())
}
let next=0,halt=false
const queue=[...new Set(missing.map(x=>x.group))].slice(0,stop)
async function worker(){
 while(next<queue.length&&!halt){
  const group=queue[next++]
  for(const n of [0,1]){
   if(halt||cost()>=budget)return
   if(group.every(c=>data.rows[c.id]?.[n]))continue
   for(let attempt=0;attempt<3;attempt++){
    try{await batch(group,n);break}
    catch(e){
     console.error('Retry or stop',group[0].id,n,e.message.slice(0,45))
     if(e instanceof BudgetStop||/HTTP 4/.test(e.message)||attempt===2||cost()>=budget){halt=true;return}
    }
   }
  }
 }
}
await Promise.all(Array.from({length:5},worker))
guard.close()
const complete=cases.filter(c=>data.rows[c.id]?.[1])
const summary={model,complete:complete.length,passed:complete.filter(c=>score(c,0)&&score(c,1)).length,first:complete.filter(c=>score(c,0)).length,second:complete.filter(c=>score(c,1)).length,requests:data.requests.length,estimatedNeurons:cost(),input:data.requests.reduce((n,r)=>n+r.input,0),output:data.requests.reduce((n,r)=>n+r.output,0)}
console.log(JSON.stringify(summary))
const families={}
for(const c of complete){
 const f=(families[c.family]??={tested:0,passed:0})
 f.tested++;if(score(c,0)&&score(c,1))f.passed++
}
writeFileSync(dir+'/summary.json',JSON.stringify({...summary,families},null,2))
if(complete.length<cases.length)process.exitCode=1
