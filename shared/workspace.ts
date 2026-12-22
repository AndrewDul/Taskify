import {sections,type Layout,type Plan} from './planner.ts'
import {clean} from './memory.ts'
import type {Change,Reply} from './tasky.ts'
export const colours=['#a6bde2','#c0aee1','#dbb38e','#9ac4b2','#c8c8cd','#c8909e']
export type Space=Layout['spaces'][number]
export const layoutOf=(p:Plan):Layout=>{
 const saved=(p.layout?.spaces||[]).filter(s=>p.groups.includes(s.name))
 const extra=p.groups.filter(g=>!saved.some(s=>s.name===g)).map((name,i):Space=>({
  name,kind:name==='University'?'Study':'Task',visible:true,colour:(saved.length+i)%6
 }))
 return {sections:[...p.layout?.sections||sections],spaces:[...saved,...extra]}
}
export const templates={
 School:{sections:['Today','Calendar','Tasks','Study','Goals'],spaces:[['Homework','Study'],['Play','Task'],['Clubs','Event']]},
 University:{sections:['Today','Calendar','Study','Tasks','Goals','Insights'],spaces:[['Lectures','Event'],['Assignments','Study'],['Projects','Task']]},
 Business:{sections:['Today','Calendar','Tasks','Finance','Goals','Insights'],spaces:[['Clients','Task'],['Meetings','Event'],['Invoices','Expense']]},
 Personal:{sections:[...sections],spaces:[['Personal','Task'],['Home','Task'],['Health','Habit']]}
} as const
export type Template=keyof typeof templates
export function preset(p:Plan,key:Template):Change{
 const layout=layoutOf(p)
 const t=templates[key]
 const front=t.spaces.map(([name,kind],colour)=>{
  const found=layout.spaces.find(s=>clean(s.name)===clean(name))
  return {name:found?.name||name,kind,colour,visible:true}
 })
 return {groups:front.filter(s=>!p.groups.includes(s.name)).map(s=>s.name),
  layout:{sections:[...t.sections],spaces:[...front,...layout.spaces.filter(s=>!front.some(t=>t.name===s.name)).map(s=>({...s,visible:false}))]}}
}
export function workspaceCommand(raw:string,p:Plan):Reply|null{
 const s=clean(raw.trim()).replace(/[.!?]+$/,'')
 const pl=/^(?:ukryj|schowaj|pokaz|zmien|dodaj|stworz|utworz|prowadze|jestem|chce|ucze|potrzebuje|zorganizuj|ustaw)/.test(s)
 const text=pl?'Tak może wyglądać Twoje menu. Zapisać układ?':'Here is a possible sidebar. Save this layout?'
 const key=/^(?:i run a business|i manage a company|prowadze firme|prowadz[e]? biznes|business layout|uklad firmowy)/.test(s)?'Business':
  /^(?:jestem (?:uczniem|uczennica)|chodze do szkoly|i am a pupil|school layout|i go to school)/.test(s)?'School':
  /^(?:jestem student|studiuje na uczelni|i am a (?:university |college )?student|university layout|i study at university)/.test(s)?'University':undefined
 if(key&&!/pamietaj|remember|(?:dodaj|zaplanuj|add |schedule )/.test(s))return {text,change:preset(p,key)}
 const layout=layoutOf(p)
 const hide=s.match(/^(ukryj|schowaj|pokaz|hide|show|restore) (?:zakladke |sekcje |modul |the |section )?(.+)$/)
 if(hide){
  const alias=['dzis','kalendarz','zadania','nauke','finanse','zakupy','cele','rutyny','statystyki']
  const section=sections.find((name,i)=>clean(name)===hide[2]||alias[i]===hide[2])
  const visible=!/ukryj|schowaj|hide/.test(hide[1])
  if(section&&(!visible||!layout.sections.includes(section))){
   layout.sections=visible?[...layout.sections,section]:layout.sections.filter(n=>n!==section)
   return {text,change:{layout}}
  }
  const space=layout.spaces.find(t=>clean(t.name)===hide[2].replace(/^(?:group|grupe) /,''))
  if(space&&space.visible!==visible){
   layout.spaces=layout.spaces.map(t=>t===space?{...t,visible}:t)
   return {text,change:{layout}}
  }
 }
 const rename=raw.match(/^(?:rename (?:group|space)|zmie[nń] nazw[ęe] grupy) (.+?) (?:to|na) (.{1,42})[.!]?$/iu)
 if(rename){
  const from=layout.spaces.find(t=>clean(t.name)===clean(rename[1]))?.name,to=rename[2].trim()
  if(from&&from!=='Personal'&&to&&!p.groups.some(g=>clean(g)===clean(to))){
   layout.spaces=layout.spaces.map(t=>t.name===from?{...t,name:to}:t)
   return {text,change:{layout,rename:{from,to}}}
  }
  return {text:pl?'Sprawdź nazwę grupy i wybierz wolną nazwę.':'Check the existing group and choose an unused name.'}
 }
 const custom=raw.trim().match(/^(?:create|add|utw[oó]rz|stw[oó]rz|dodaj) (?:sekcj[ęe]|zak[lł]adk[ęe]|modu[lł]|section|space|workspace) (.{1,42}?)(?: (?:for|dla|na) (meetings|spotkania|wydarzenia|nauk[ęei]|study|shopping|zakupy|tasks|zadania|habits|nawyki))?[.!]?$/iu)
 if(!custom)return null
 const name=custom[1].trim(),type=clean(custom[2]||name)
 const kind:Space['kind']=/meeting|spotkan|wydarzen/.test(type)?'Event':/nauk|study|szkol/.test(type)?'Study':/shopping|zakup/.test(type)?'Shopping':/habit|nawyk/.test(type)?'Habit':'Task'
 const found=layout.spaces.find(t=>clean(t.name)===clean(name))
 const space={name:found?.name||name,kind,visible:true,colour:found?.colour??layout.spaces.length%6}
 layout.spaces=[space,...layout.spaces.filter(t=>t!==found)]
 return {text,change:{layout,groups:found?[]:[name]}}
}
