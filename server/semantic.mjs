import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {dateKey} from '../shared/planner.ts'
import {sensitiveText,withoutMemory} from '../shared/memory.ts'
import {memoryEntries,semanticMatches} from '../shared/recall.ts'

export function semanticIndex(folder){
 const root=process.env.TASKIFY_SEMANTIC_DIR||join(folder,'semantic')
 const python=join(root,'venv',process.platform==='win32'?'Scripts/python.exe':'bin/python')
 const available=()=>[python,join(root,'model_quantized.onnx'),join(root,'tokenizer.json')].every(f=>existsSync(f))
 let worker,idle,generation=0
 const pending=[]
 function stop(){
  generation++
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
  if(!query.trim()||sensitiveText(query)||withoutMemory(query))return []
  const texts=memoryEntries(p)
  if(!texts.length||!available())return []
  // Each page uses the same account revision. An interrupted search must
  // never return partial rankings or reuse another account's vectors.
  const version=generation,scores=[]
  const day=dateKey()
  for(let offset=0;offset<texts.length;offset+=512){
   const page=texts.slice(offset,offset+512)
   const batch=await run({key:[user.id,user.rev,day,offset],texts:page,query})
   if(version!==generation||!batch||batch.length!==page.length)return []
   scores.push(...batch)
  }
  return semanticMatches(query,texts,scores)
 }
 return {find,stop,available,clear:()=>{generation++;if(worker)void run({drop:true})}}
}
