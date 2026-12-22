import {instructions,context,decode} from '../shared/tasky.ts'
const base='http://127.0.0.1:11434/api/'
const options=['qwen3:32b','qwen3:14b','qwen3:8b','qwen3:4b']
export async function detect(){
 try {
  const r=await fetch(base+'tags',{signal:AbortSignal.timeout(1200),redirect:'error'})
  const result=await r.json()
  return options.find(name=>result.models?.some(m=>m.name===name&&!m.remote_host&&!m.remote_model))||''
 }catch{return ''}
}
let running=false
export async function infer(p,prompt,history){
 if(running)throw Error('Model busy')
 running=true
 try{
  const model=await detect()
  if(!model)throw Error('No local model')
  const messages=[{role:'system',content:instructions},{role:'user',content:JSON.stringify({data:context(p,prompt),recent:history,request:prompt})}]
  const r=await fetch(base+'chat',{method:'POST',headers:{'Content-Type':'application/json'},redirect:'error',
   body:JSON.stringify({model,stream:false,format:'json',think:false,messages,options:{temperature:0.15,num_ctx:8192,num_predict:1700}}),
   signal:AbortSignal.timeout(150000)})
  if(!r.ok)throw Error('Model could not respond')
  const out=await r.json()
  return {reply:decode(out.message.content,prompt,p),tokens:(+out.prompt_eval_count||0)+(+out.eval_count||0)}
 }finally{running=false}
}
