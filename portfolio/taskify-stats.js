// Place this file on the portfolio and pass the published Taskify endpoint in data-source.
const source=document.currentScript.dataset.source
const counters=document.getElementById('taskify-stats')
if(source&&counters){
 const update=async()=>{
  try{
   const r=await fetch(source,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(7000)})
   if(!r.ok)throw Error()
   const data=await r.json()
   for(const key of ['registered','active30']){
    if(!Number.isSafeInteger(data[key])||data[key]<0)throw Error()
    counters.querySelector('[data-count="'+key+'"]').textContent=data[key].toLocaleString('en-GB')
   }
   counters.hidden=false
  }catch{counters.hidden=true}
 }
 update()
 setInterval(()=>{if(!document.hidden)update()},300000)
}
