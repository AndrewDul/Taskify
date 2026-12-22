import {lifeContext} from './life.ts'
import {activeMemory,sensitiveText,relevantNotes,withoutMemory} from './memory.ts'
import {blank,empty,scheduled,type Plan} from './planner.ts'
import {relationContext} from './relations.ts'

// The guest plan exists only in the browser. Preserve occupancy for validation
// without sending private titles, notes, finances or wellbeing to the server.
export function guestContext(p:Plan,prompt:string):Plan{
 if(withoutMemory(prompt))return empty()
 const memory=[...new Set([...lifeContext(p,prompt),...relevantNotes(activeMemory(p),prompt),...relationContext(p,prompt)])]
 const groups=p.groups.filter(g=>!sensitiveText(g))
 const items=p.items.filter(scheduled).map(i=>{
  const hidden=i.private||i.kind==='Medication'||sensitiveText([i.title,i.group,i.notes].join(' '))
  const {id,date,time,duration,repeat,end,checks}=i
  return {...blank('Event',date),id,time,duration,repeat,end,checks,...(hidden?{title:'Busy',private:true as const}:
   {title:i.title,group:i.group,kind:i.kind,priority:i.priority})}
 })
 const projects=p.projects?.filter(x=>!sensitiveText(x.title))
 return {...empty(),memory,groups,items,projects}
}
