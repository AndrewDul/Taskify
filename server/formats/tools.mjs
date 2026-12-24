import {requestTools} from '../cloud.mjs'
import {leaks} from '../answer.mjs'
import {TurnError} from '../turn.mjs'
import {fromArguments,operations} from '../intents.mjs'
import {toolList,toolNames,toActions,ToolFault} from '../tools.mjs'
import {toolsGuide,toolsRead,toolsRetry} from '../guide.mjs'

// The experimental format: native tools with named arguments. The model may make
// all calls at once or one at a time. Nothing runs here. The calls are collected,
// checked against their schema and handed over as wishes and actions, exactly
// like the present format.
// One call in each answer is common for this model. A full day has about eight
// entries, so the limit leaves room for them, for the wishes and for one retry.
const rounds=12
const parse=value=>{if(value&&typeof value==='object')return value;try{return JSON.parse(value||'{}')}catch{return undefined}}
const covered=(intents,actions)=>{
 const left=actions.map(([op])=>op)
 return intents.filter(w=>!w.never&&operations[w.by]).every(w=>{const at=left.findIndex(op=>operations[w.by].can.includes(op));if(at>=0)left.splice(at,1);return at>=0&&!w.many})
}
// A call that arrived as plain text is not trusted because of its looks. It counts
// only if the whole text is one known call with valid arguments, and it still
// needs a declared wish and every later check.
function recover(text){
 const value=parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g,''))
 if(!value||Array.isArray(value)||!toolNames.includes(value.name)||Object.keys(value).some(k=>!['name','arguments','parameters'].includes(k)))return
 const args=parse(value.arguments??value.parameters)
 return args&&{function:{name:value.name,arguments:args}}
}
export const tools={
 name:'tools',retry:toolsRetry,read:toolsRead,requests:14,
 guide:({today,tomorrow})=>toolsGuide(today,tomorrow),
 async ask(config,{guide,input,left=rounds}){
  const messages=[{role:'system',content:guide},{role:'user',content:JSON.stringify(input)}],seen=new Set(),ids=new Set()
  const out={tokens:0,inputTokens:0,requests:0,calls:[],faults:new Map(),actions:[],intents:undefined,reply:undefined,content:'',cut:false,recovered:0,repeated:0}
  for(let n=0;n<Math.min(rounds,left);n++){
   const result=await requestTools(config,{messages,tools:toolList,tool_choice:'auto',reasoning_effort:'low',max_tokens:3200})
   out.tokens+=result.tokens;out.inputTokens+=result.inputTokens;out.requests++
   // An answer that ran out of room may miss its last calls, so none of it counts.
   if(result.finish==='length'){out.cut=true;break}
   let calls=result.calls
   if(!calls.length&&result.text.trim()){
    const found=recover(result.text)
    if(found&&(out.intents||found.function.name==='note_wishes')){calls=[found];out.recovered++}
    else if(found||/^\s*[[{]/.test(result.text)||leaks(result.text)){out.leaked=true;break}
    else out.content=result.text.trim()
   }
   if(!calls.length)break
   const answers=[],before=out.calls.length
   let faulty=false,read=false
   for(const [k,call] of calls.entries()){
    const id=typeof call?.id==='string'&&call.id?call.id:'call-'+n+'-'+k,raw=String(call?.function?.name||''),name=raw.split('<|')[0].trim(),args=parse(call?.function?.arguments),key=name+' '+JSON.stringify(args)
    const respond=content=>answers.push({role:'tool',tool_call_id:id,content})
    // The same call in a later answer is a repetition, not a second wish.
    if(ids.has(id)||seen.has(key)&&![...out.calls.slice(before)].some(c=>c.key===key)){out.repeated++;respond('Already noted.');continue}
    ids.add(id)
    try{
     if(raw!==name)out.recovered++
     if(args===undefined)throw new ToolFault(name+': the arguments are not valid JSON')
     const {values,actions}=toActions(name,args)
     if(name==='note_wishes'){
      if(out.intents)throw new ToolFault('note_wishes was already called')
      out.intents=values.intents.map(fromArguments);out.reply=values.reply
     }
     if(name==='read_data')read=true
     // A corrected call settles the fault of its tool.
     out.faults.delete(name);out.faults.delete('')
     seen.add(key);out.calls.push({name,key});out.actions.push(...actions);respond('Noted for the draft. Nothing is saved.')
    }catch(error){
     if(!(error instanceof ToolFault))throw error
     faulty=true;out.failed=(out.failed||0)+1;out.faults.set(toolNames.includes(name)?name:'',error.message);respond('Not accepted. '+error.message+'. Correct this call.')
    }
   }
   if(read)break
   const news=out.calls.length>before
   if(!faulty&&(!news||out.intents&&covered(out.intents,out.actions.filter(([op])=>!['cancel','keep'].includes(op)))))break
   messages.push({role:'assistant',content:result.text||null,tool_calls:calls.map((c,k)=>({id:typeof c?.id==='string'&&c.id?c.id:'call-'+n+'-'+k,type:'function',function:{name:String(c?.function?.name||''),arguments:typeof c?.function?.arguments==='string'?c.function.arguments:JSON.stringify(c?.function?.arguments||{})}}))},...answers)
  }
  return out
 },
 answer(out,{retried=false}={}){
  if(out.cut)throw new TurnError('cut')
  if(out.leaked)throw new TurnError('leak')
  // A call that was never corrected. After a retry the wish behind it is simply
  // not fulfilled, which the common check finds and names.
  if(out.faults.size&&(!retried||!out.intents))throw new TurnError('tool',[...out.faults.values()].join('; '))
  const message=out.reply??out.content
  if(message&&(leaks(message)||toolNames.some(n=>message.includes(n))))throw new TurnError('leak')
  if(!message&&!out.actions.length)throw new TurnError('empty')
  const talk=(out.intents||[]).filter(w=>['talk','ask','no'].includes(w.by)),wishes=out.intents||[]
  // One plain wish that changes nothing says what kind of answer this is.
  return {wishes:wishes.length>1||wishes.some(w=>operations[w.by])?wishes:[],stance:talk.length===wishes.length?talk[0]?.by:undefined,answer:[message||'',...out.actions]}
 }
}
