import {existsSync,mkdirSync,readFileSync,renameSync,unlinkSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {BudgetStop,alive,append,dayOf,ledgerOf,openUsage,traceOf} from './cloud-usage.mjs'
import {readException,readFailure,withoutContent} from './provider-errors.mjs'

// Neurons per token for @cf/openai/gpt-oss-120b. Read from
// https://developers.cloudflare.com/workers-ai/platform/pricing/ (14 December 2026).
export const rates={input:31818/1e6,output:68182/1e6}
export {BudgetStop}
// The tokenizer works on bytes, so a text never has more tokens than bytes. The
// whole request body is counted, with room for the chat template that the
// provider adds, and for a reply of full length. This is a local estimate. The
// provider's own metering decides what is billed.
export const templateTokens=1024
// Tools and guide are the same in the requests of one run. Once the provider has
// counted a request, they cannot have more tokens than that whole request had.
// Everything else is still counted as one token for each byte.
export const sharedPart=data=>createHash('sha256').update(JSON.stringify([data.tools,data.messages?data.messages[0]?.content:data.instructions])).digest('hex')
const ownBytes=data=>Buffer.byteLength(JSON.stringify(data.messages?data.messages.slice(1):data.input??''))
export function worstCase(body,measured){
 // The two endpoints name the same limit differently. If a body carries several,
 // the largest one counts. A tool list is part of the body, so it is counted too.
 const data=JSON.parse(body),given=['max_output_tokens','max_tokens','max_completion_tokens'].filter(k=>data[k]!==undefined).map(k=>data[k])
 if(!given.length||given.some(n=>!Number.isInteger(n)||n<1))throw new BudgetStop('The request has no output limit')
 if((data.n??1)!==1)throw new BudgetStop('Only one answer for each request')
 const known=measured?.get(sharedPart(data)),bytes=Buffer.byteLength(body)
 return (Math.min(bytes,known===undefined?bytes:known+ownBytes(data))+templateTokens)*rates.input+Math.max(...given)*rates.output
}
// Both endpoints report usage, with different names.
export function readUsage(data){
 const usage=(data?.result||data)?.usage,input=usage?.input_tokens??usage?.prompt_tokens,output=usage?.output_tokens??usage?.completion_tokens
 // The larger of both ways to count. A total may include tokens that no field names.
 const total=Math.max(usage?.total_tokens??0,(input??NaN)+(output??0))
 return Number.isFinite(input)&&Number.isFinite(total)&&input>0&&(usage.total_tokens!==undefined||output!==undefined)&&total>=input?{input,output:total-input}:undefined
}
const paths=/^\/client\/v4\/accounts\/[0-9a-f]+\/ai\/v1\/(responses|chat\/completions)$/

const damagedLine=1500
// Read the append-only ledger. A reservation counts in full until its usage is
// known. A damaged line, left by a crash, counts as one large request.
export function readLedger(file){
 const rows=[],byId=new Map(),messages=[]
 let halted
 for(const line of existsSync(file)?readFileSync(file,'utf8').split('\n').filter(Boolean):[]){
  let event
  try{event=JSON.parse(line)}catch{rows.push({id:'damaged',part:'any',neurons:damagedLine,settled:false});continue}
  if(event.type==='reserve'){const row={id:event.id,at:event.at,reserved:event.neurons,neurons:event.neurons,settled:false,...event.part?{part:event.part}:{}};rows.push(row);byId.set(event.id,row)}
  else if(event.type==='settle'&&byId.has(event.id))Object.assign(byId.get(event.id),{input:event.input,output:event.output,neurons:event.neurons,ms:event.ms,settled:true,...event.shared?{shared:event.shared}:{},...event.ids?{ids:event.ids}:{}})
  else if(event.type==='fail'&&byId.has(event.id))Object.assign(byId.get(event.id),{status:event.status,...event.failure?{failure:event.failure}:{},...event.ids?{ids:event.ids}:{}})
  else if(event.type==='void'&&byId.has(event.id))byId.get(event.id).void=true
  else if(event.type==='message')messages.push({part:event.part,name:event.name})
  else if(event.type==='halt')halted=event.reason
  // Only a person writes this line, after the cause has been repaired.
  else if(event.type==='resume')halted=undefined
  else throw new BudgetStop('The budget ledger has an unknown format')
 }
 return Object.assign(rows.filter(r=>!r.void),{messages,halted})
}
// One run at a time. A lock left by a stopped process is replaced. The ledger
// below stays correct even if two processes ever got past this point.
function acquire(path){
 const token=randomUUID(),own=()=>{try{return JSON.parse(readFileSync(path,'utf8'))}catch{return undefined}}
 for(let attempt=0;attempt<2;attempt++){
  try{writeFileSync(path,JSON.stringify({pid:process.pid,token,at:new Date().toISOString()}),{flag:'wx'});break}
  catch(error){
   if(error.code!=='EEXIST')throw error
   const holder=own()
   if(attempt||!holder||alive(holder.pid))throw new BudgetStop('Another run already uses this budget'+(holder?' (process '+holder.pid+')':''))
   try{renameSync(path,path+'.'+holder.token+'.stale')}catch{throw new BudgetStop('Another run already uses this budget')}
  }
 }
 const release=()=>{if(own()?.token===token)try{unlinkSync(path)}catch{/* The process is ending. */}}
 process.once('exit',release)
 return {held:()=>own()?.token===token,release(){process.off('exit',release);release()}}
}
// Every request passes here. Its worst case is written to disk before it leaves,
// then the ledger is read again. It is sent only if its own place fits both
// limits, so neither a crash nor a second writer can create extra budget.
// "part" is a smaller budget of its own inside the others, with its own number of
// messages. It lives in the ledger, so a second start does not renew it.
export function requestBudget({file,maxRequests,maxNeurons,daily,part,send,model,clock=Date.now,register}){
 const lock=acquire(file+'.lock')
 let busy=false,failures=0,halted
 const measured=new Map(),ofPart=list=>list.filter(r=>r.part===part?.name||r.part==='any')
 const rows=()=>readLedger(file),used=()=>rows().reduce((n,r)=>n+r.neurons,0)
 // What the provider counted earlier is still true, so a new start may use it.
 try{for(const r of rows())if(r.shared)measured.set(r.shared,Math.min(measured.get(r.shared)??Infinity,r.input))}catch(error){lock.release();throw error}
 async function guarded(url,options){
  const target=new URL(String(url))
  if(target.protocol!=='https:'||target.hostname!=='api.cloudflare.com')throw new BudgetStop('Blocked destination '+target.hostname)
  if(!paths.test(target.pathname)||target.search)throw new BudgetStop('Blocked address')
  if(JSON.parse(options.body).model!==model)throw new BudgetStop('Blocked model')
  if(busy)throw new BudgetStop('Only one request at a time')
  if(!lock.held())throw new BudgetStop('The budget lock was lost')
  if(failures>=2)throw new BudgetStop('Stopped after two provider errors in a row')
  const reserve=worstCase(options.body,measured),before=rows()
  if(halted||before.halted)throw new BudgetStop('Stopped: '+(halted||before.halted))
  const sum=list=>list.reduce((n,r)=>n+r.neurons,0),today=dayOf(clock())
  // A row without a readable time counts for every day.
  const thisDay=list=>list.filter(r=>!r.at||dayOf(r.at)===today)
  const fits=list=>list.length<=maxRequests&&sum(list)<=maxNeurons&&(!daily||thisDay(list).length<=daily.requests&&sum(thisDay(list))<=daily.neurons)&&(!part||ofPart(list).length<=part.requests&&sum(ofPart(list))<=part.neurons)
  if(thisDay(before).some(r=>r.failure?.next==='wait'))throw new BudgetStop('The free allowance of today is used up')
  if(part&&before.messages.filter(m=>m.part===part.name).length>part.messages)throw new BudgetStop('Message limit of this part reached')
  if(part&&ofPart(before).length>=part.requests)throw new BudgetStop('Request limit of this part reached')
  if(part&&sum(ofPart(before))+reserve>part.neurons)throw new BudgetStop('Neuron limit of this part reached')
  if(before.length>=maxRequests)throw new BudgetStop('Request limit reached')
  if(daily&&thisDay(before).length>=daily.requests)throw new BudgetStop('Daily request limit reached')
  if(daily&&sum(thisDay(before))+reserve>daily.neurons)throw new BudgetStop('Daily neuron limit reached')
  if(!fits([...before,{neurons:reserve,part:part?.name}]))throw new BudgetStop('Neuron limit reached')
  const id=randomUUID(),started=Date.now()
  busy=true
  try{
   // First the common register of the account, then the ledger of this suite.
   register?.admit(id,reserve)
   const note=event=>{append(file,event);register?.note(event)}
   append(file,{type:'reserve',id,at:new Date(clock()).toISOString(),neurons:reserve,...part?{part:part.name}:{}})
   const now=rows()
   if(!fits(now.slice(0,now.findIndex(r=>r.id===id)+1))){note({type:'void',id});throw new BudgetStop('Another run used the remaining budget')}
   let response
   try{response=await send(url,options)}catch(error){failures++;note({type:'fail',id,status:error.name||'error',failure:readException(error)});throw error}
   const ids=traceOf(response.headers),kept=ids?{ids}:{}
   const data=response.ok?await response.clone().json().catch(()=>undefined):undefined
   const usage=response.ok?readUsage(data):undefined
   if(usage){
    const key=sharedPart(JSON.parse(options.body));measured.set(key,Math.min(measured.get(key)??Infinity,usage.input))
    note({type:'settle',id,...kept,shared:key,...usage,neurons:usage.input*rates.input+usage.output*rates.output,ms:Date.now()-started})
    failures=0
   }else{
    // A refused request keeps its full reservation. Nobody promises that it is free.
    note({type:'fail',id,...kept,status:response.status,failure:response.ok?withoutContent(response):await readFailure(response,clock())});failures++
   }
   return response
  }finally{busy=false}
 }
 // Announce a message before it is typed. The one that would be too many is refused.
 function message(name){
  if(!part)return
  if(!lock.held())throw new BudgetStop('The budget lock was lost')
  if(rows().messages.filter(m=>m.part===part.name).length>=part.messages)throw new BudgetStop('Message limit of this part reached')
  append(file,{type:'message',part:part.name,name,at:new Date(clock()).toISOString()})
 }
 // After this no request leaves any more. "block" keeps it so for later runs.
 function halt(reason,block){halted=reason;if(block)append(file,{type:'halt',reason,at:new Date(clock()).toISOString()})}
 return {fetch:guarded,used,message,halt,count:()=>rows().length,rows,close:()=>lock.release(),
  left:()=>({requests:maxRequests-rows().length,neurons:Math.floor(maxNeurons-used())}),
  usedPart:()=>{const list=part?ofPart(rows()):rows();return {messages:rows().messages.filter(m=>m.part===part?.name).length,requests:list.length,neurons:list.reduce((n,r)=>n+r.neurons,0)}},
  stopped:()=>!!halted||!!rows().halted||failures>=2||rows().length>=maxRequests}
}
// For the smaller checks that call the application directly. Every request to the
// provider passes the common register, one after another. Local addresses are left
// alone and nothing else can be reached.
export function guardCloud(source,{model,maxRequests=Infinity,maxNeurons=Infinity}){
 const file=ledgerOf(source),network=globalThis.fetch
 mkdirSync(dirname(file),{recursive:true})
 const budget=requestBudget({file,model,maxRequests,maxNeurons,register:openUsage({source}),send:network})
 let last=Promise.resolve()
 globalThis.fetch=(url,options)=>{
  if(['127.0.0.1','localhost'].includes(new URL(String(url)).hostname))return network(url,options)
  return last=last.catch(()=>{}).then(()=>budget.fetch(url,options))
 }
 return {budget,close(){globalThis.fetch=network;budget.close()}}
}
