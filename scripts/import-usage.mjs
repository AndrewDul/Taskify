// Opens the common register and brings the older checks into it, once.
//   node scripts/import-usage.mjs
// A second start adds nothing: every record has a fixed name, and two files with
// the same number of requests and tokens describe the same run.
import {existsSync,globSync,readFileSync,statSync} from 'node:fs'
import {basename,join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {append,readRegister,together,usageAt,usageFile} from './cloud-usage.mjs'
import {rates,readLedger} from './request-budget.mjs'

const price=(input,output)=>input*rates.input+output*rates.output
// Totals of a run, from a stored result or from the last lines of a log.
export function totals(text){
 try{
  const data=JSON.parse(text)
  if(Array.isArray(data.requests)){const sum=k=>data.requests.reduce((n,r)=>n+(Number(r[k])||0),0);return {requests:data.requests.length,input:sum('input'),output:sum('output')}}
  if(Number.isFinite(data.input)&&Number.isFinite(data.output)&&Number.isFinite(data.requests))return {requests:data.requests,input:data.input,output:data.output}
  return
 }catch{/* A log. */}
 const last=key=>Number([...text.matchAll(new RegExp('"?'+key+'"?: ?(\\d+)','g'))].at(-1)?.[1]),requests=last('calls')||last('requests'),input=last('input'),output=last('output')
 return [requests,input,output].every(Number.isFinite)?{requests,input,output}:undefined
}
export function importUsage({root,file=usageFile()}){
 const found=[],seen=path=>path.slice(root.length+1).replaceAll('\\','/')
 return together(file,()=>{
  const rows=readRegister(file),ids=new Set(rows.map(r=>r.id)),marks=new Map(rows.filter(r=>r.mark).map(r=>[r.mark,r.id]))
  const add=event=>{append(file,event);ids.add(event.id);if(event.mark)marks.set(event.mark,event.id)}
  if(!rows.opened)append(file,{type:'open',at:new Date().toISOString()})
  // The stored results come first, so a log or a summary is seen as their copy.
  const paths=['live-dialogues/*.json','cloud-ui*.log','live.log'].flatMap(p=>globSync(join(root,'artifacts',p)).sort((a,b)=>(basename(a)==='summary.json')-(basename(b)==='summary.json')||(a<b?-1:1)))
  for(const path of paths){
   const t=totals(readFileSync(path,'utf8')),id='file:'+seen(path)
   if(!t){found.push({path:seen(path),note:'no usage in it'});continue}
   const mark=t.requests+'/'+t.input+'/'+t.output,neurons=price(t.input,t.output),copy=marks.get(mark)
   if(ids.has(id)||copy){found.push({path:seen(path),...t,neurons:Math.round(neurons),note:ids.has(id)?'already in the register':'the same run as '+copy.slice(5)});continue}
   // Only the end of the run is known. All of it counts from then, which is stricter.
   add({type:'import',id,at:statSync(path).mtime.toISOString(),source:basename(path),...t,neurons,mark});found.push({path:seen(path),...t,neurons:Math.round(neurons),note:'added'})
  }
  // Ledgers have an identifier for each request, so a copy of a ledger adds nothing.
  for(const path of globSync(join(root,'artifacts/**/live/ledger.jsonl')).sort()){
   let added=0,neurons=0
   for(const r of readLedger(path)){if(ids.has(r.id)||r.id==='damaged')continue;add({type:'import',id:r.id,at:r.at,source:seen(path),neurons:r.neurons,settled:r.settled,...r.ids?{ids:r.ids}:{}});added++;neurons+=r.neurons}
   found.push({path:seen(path),requests:added,neurons:Math.round(neurons),note:added?'added':'already in the register'})
  }
  return found
 })
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const root=resolve(import.meta.dirname,'..');console.table(importUsage({root}))
 const u=usageAt(readRegister(usageFile()),Date.now());console.log('Day in UTC',Math.round(u.day),'| last 24 hours',Math.round(u.last24),'| left after the spare part',Math.round(u.left))
}
