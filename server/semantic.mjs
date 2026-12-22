import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {dateKey} from '../shared/planner.ts'
import {memoryEntries,semanticMatches} from '../shared/recall.ts'

export function semanticIndex(folder){
 const root=process.env.TASKIFY_SEMANTIC_DIR||join(folder,'semantic')
 const python=join(root,'venv',process.platform==='win32'?'Scripts/python.exe':'bin/python')
 const available=()=>[python,join(root,'model_quantized.onnx'),join(root,'tokenizer.json')].every(f=>existsSync(f))
 let worker,idle
 const pending=[]
 function stop(){
  clearTimeout(idle)
  const child=worker
  worker=undefined
  child?.kill()
  while(pending.length)pending.shift()(null)
 }
 function run(job){
  if(pending.length>=8)return Promise.resolve(null)
  if(!worker){
   const child=spawn(python,['-I','-B',fileURLToPath(new URL('./semantic.py',import.meta.url)),root],{windowsHide:true,stdio:['pipe','pipe','ignore']})
   worker=child
   const died=()=>{if(worker===child)stop()}
   child.on('error',died).on('exit',died)
   child.stdin.on('error',died)
   createInterface({input:child.stdout}).on('line',line=>{
    if(worker!==child)return
    try{const result=JSON.parse(line);pending.shift()?.(result)}catch{stop()}
   })
  }
  clearTimeout(idle)
  idle=setTimeout(stop,60000)
  return new Promise(resolve=>{
   const timer=setTimeout(stop,12000)
   pending.push(value=>{clearTimeout(timer);resolve(value)})
   worker.stdin.write(JSON.stringify(job)+'\n')
  })
 }
 async function find(user,p,query){
  const texts=memoryEntries(p)
  if(!texts.length||!available())return []
  const scores=await run({key:[user.id,user.rev,dateKey()],texts,query})
  return semanticMatches(query,texts,scores)
 }
 return {find,stop,available,clear:()=>{if(worker)void run({drop:true})}}
}
