import {id,sections,type Layout,type Plan} from './planner.ts'
import {clean} from './memory.ts'
import type {Change,Reply} from './tasky.ts'
export const colours=['#a6bde2','#c0aee1','#dbb38e','#9ac4b2','#c8c8cd','#c8909e']
export type Space=Layout['spaces'][number]
export type Area=NonNullable<Layout['areas']>[number]
export const areaKeys=['Health','Work','Study','Finance','Shopping','Goals','Routines']
export const defaultAreas=()=>areaKeys.map(key=>({key,name:key}))
export const areaOf=(space:Space)=>space.area??(space.name==='University'?'Study':['Work','Health'].includes(space.name)?space.name:'')
export const areaKind=(key:string):Space['kind']=>({Study:'Study',Finance:'Expense',Shopping:'Shopping',Goals:'Goal',Routines:'Habit'} as Record<string,Space['kind']>)[key]||'Task'
export function dropArea(layout:Layout,key:string):Layout{
 return {...layout,areas:(layout.areas||defaultAreas()).filter(a=>a.key!==key),
  spaces:layout.spaces.map(s=>areaOf(s)===key?{...s,area:''}:s)}
}
export function findArea(layout:Layout,label:string){
 const s=clean(label.trim())
 const names:Record<string,string>={zdrowie:'Health',zdrowiu:'Health',praca:'Work',pracy:'Work',nauka:'Study',nauce:'Study',nauki:'Study',finanse:'Finance',zakupy:'Shopping',cele:'Goals',rutyny:'Routines',rutyna:'Routines'}
 const areas=layout.areas||defaultAreas()
 return areas.find(a=>clean(a.name)===s)||areas.find(a=>a.key===names[s])
}
export const layoutOf=(p:Plan):Layout=>{
 const saved=(p.layout?.spaces||[]).filter(s=>p.groups.includes(s.name))
 const extra=p.groups.filter(g=>!saved.some(s=>s.name===g)).map((name,i):Space=>({
  name,kind:name==='University'?'Study':'Task',visible:true,colour:(saved.length+i)%6
 }))
 return {areas:p.layout?.areas||defaultAreas(),sections:[...p.layout?.sections||sections],spaces:[...saved,...extra]}
}
// Removing a group never deletes entries. Keep the same destination in chat and the workspace editor.
export function removeGroup(p:Plan,name:string):Plan{
 if(clean(name)==='personal'||!p.groups.includes('Personal')||!p.groups.includes(name))return p
 const layout=layoutOf(p)
 return {...p,layout:{...layout,spaces:layout.spaces.filter(s=>s.name!==name)},
  groups:p.groups.filter(g=>g!==name),items:p.items.map(i=>i.group===name?{...i,group:'Personal'}:i)}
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
  layout:{areas:layout.areas,sections:[...t.sections],spaces:[...front,...layout.spaces.filter(s=>!front.some(t=>t.name===s.name)).map(s=>({...s,visible:false}))]}}
}
function defaultKind(type:string):Space['kind']{
 return /meeting|spotkan|wydarzen/.test(type)?'Event':/nauk|study|szkol/.test(type)?'Study':
  /shopping|zakup/.test(type)?'Shopping':/habit|nawyk/.test(type)?'Habit':
  /expense|wydatk/.test(type)?'Expense':/goal|cele/.test(type)?'Goal':'Task'
}
import {near,repairCommand} from './repair.ts'
export function workspaceCommand(raw:string,p:Plan):Reply|null{
 raw=repairCommand(raw)
 const s=clean(raw.trim()).replace(/[.!?]+$/,'')
 const pl=/^(?:mam |moj|na co dzien|ukryj|schowaj|pokaz|usun|skasuj|przenies|zmien|dodaj|stworz|utworz|prowadze|jestem|chce|ucze|potrzebuje|zorganizuj|ustaw)/.test(s)
 const text=pl?'Tak może wyglądać Twoje menu. Zapisać układ?':'Here is a possible sidebar. Save this layout?'
 const profile=s.replace(/^(?:(?:mam \d{1,2} lat|i am \d{1,2}(?: years old)?)[, ]+(?:(?:i|and) )?|na co dzien )/,'')
 const key=/^(?:i (?:run|own) a (?:small )?(?:business|company)|i manage a company|prowadze (?:mala |wlasna )?(?:firme|dzialalnosc|biznes)|business layout|uklad firmowy)/.test(profile)?'Business':
  /^(?:jestem (?:uczniem|uczennica)|chodze do szkoly|i am a pupil|school layout|i go to school|i'm at school|i am at school)/.test(profile)?'School':
  /^(?:jestem student|studiuje na uczelni|i am a (?:university |college )?student|university layout|i study at university|i'm a (?:university |college )?student)/.test(profile)?'University':undefined
 if(key&&!/pamietaj|remember|(?:dodaj|zaplanuj|add |schedule )/.test(s))return {text,change:preset(p,key)}
 const layout=layoutOf(p)
 const title=raw.trim().replace(/[.!?]+$/,'')
 const areas=layout.areas!
 const invalid={text:pl?'Sprawdź nazwę sfery i grupy. Użyj niepowtarzalnej nazwy.':'Check the area and group names. Use a unique name.'}
 const drop=s.match(/^(?:(?:usun|skasuj) grupe|(?:delete|remove) (?:the )?group) (.+)$/)
 if(drop){
  const groups=p.groups.filter(g=>clean(g)===drop[1])
  if(!groups.length){
   const key=drop[1].replace(/\s/g,'')
   const suggestions=p.groups.filter(g=>{
    const name=clean(g).replace(/\s/g,'')
    return key===name||key.length>=3&&name.length>=3&&near('g'+key,'g'+name)
   })
   if(suggestions.length===1)return {text:pl?'Czy chodzi o „'+suggestions[0]+'”? Sprawdź dokładną nazwę i wpisz „Usuń grupę '+suggestions[0]+'”. Niczego nie usunąłem.':'Did you mean “'+suggestions[0]+'”? Use the exact name. Nothing was removed.'}
  }
  if(groups.length!==1)return {text:pl?'Nie znajduję jednej grupy o tej nazwie. Sprawdź dokładną nazwę w menu grup.':'I could not find a unique group with that name. Check the spelling in the groups menu.'}
  const name=groups[0]
  if(clean(name)==='personal'||!p.groups.includes('Personal'))return {text:pl?'Grupa Personal jest potrzebna do przechowywania wpisów.':'Personal is needed to keep entries.'}
  const count=p.items.filter(i=>i.group===name).length
  return {text:pl?'Usunąć grupę „'+name+'”? Liczba wpisów do przeniesienia do Personal: '+count+'. Zachowam wszystkie wpisy.':'Remove “'+name+'”? Entries to move to Personal: '+count+'. All entries will be kept.',change:{removeGroup:name}}
 }
 const area=title.match(/^(?:add|create|dodaj|utw[oó]rz|stw[oó]rz|usu[nń]|remove|delete) (?:sfer[ęe]|obszar|area) (.{1,42})$/iu)
 if(area){
  const name=area[1].trim(),existing=findArea(layout,name)
  if(/^(usun|remove|delete)/.test(s))return existing?{text,change:{layout:dropArea(layout,existing.key)}}:invalid
  if(existing||!name||areas.length>=100||sections.some(k=>clean(k)===clean(name)))return invalid
  return {text,change:{layout:{...layout,areas:[...areas,{key:id(),name}]}}}
 }
 const order=s.match(/^(?:przenies sfere|ustaw sfere|move area) (.+?) (?:na (?:pozycje|miejsce)|to (?:position )?)\s*(\d+)$/)
 if(order){
  const current=findArea(layout,order[1]),index=Number(order[2])-1
  if(!current||index<0||index>=areas.length)return {text:pl?'Sprawdź nazwę i numer pozycji w menu.':'Check the area name and position.'}
  const next=areas.filter(a=>a!==current)
  next.splice(index,0,current)
  return {text,change:{layout:{...layout,areas:next}}}
 }
 const re=title.match(/^(?:rename area|zmie[nń] nazw[ęe] sfery) (.+?) (?:na|to) (.{1,42})$/iu)
 if(re){
  const found=findArea(layout,re[1]),name=re[2].trim()
  if(!found||findArea(layout,name)||!name)return invalid
  return {text,change:{layout:{...layout,areas:areas.map(a=>a===found?{...a,name}:a)}}}
 }
 const group=title.match(/^(?:create|add|move|dodaj|utw[oó]rz|stw[oó]rz|przenie[sś]) (?:subgroup|group|(?:pod)?grup[ęe]) (.{1,42}?) (?:in|to|w|do) (?:(?:the )?area |sferze |sfery )?(.+)$/iu)
 if(group&&!/\b(?:i dodaj|and add|and create|i utworz)\b/.test(s)){
  const parent=findArea(layout,group[2]),name=group[1].trim()
  const exact=layout.spaces.find(s=>clean(s.name)===clean(name))
  const moving=/^(move|przenies)/.test(s)
  const similar=moving&&!exact?layout.spaces.filter(s=>near(clean(s.name),clean(name))):[]
  if(similar.length>1)return {text:(pl?'Którą grupę chcesz przenieść? ':'Which group do you mean? ')+similar.map(g=>g.name).join(', ')}
  const old=exact??similar[0]
  if(!parent||!name||/^(move|przenies)/.test(s)!==!!old)return invalid
  const space={...old||{name,kind:areaKind(parent.key),colour:layout.spaces.length%6},visible:true,area:parent.key}
  return {text:old?(pl?'Przenieść grupę „'+old.name+'” do „'+parent.name+'”?':'Move “'+old.name+'” to “'+parent.name+'”?'):text,change:{groups:old?[]:[name],layout:{...layout,spaces:[space,...layout.spaces.filter(s=>s!==old)]}}}
 }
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
   layout.spaces=layout.spaces.map(t=>t.name===from?{...t,name:to,area:areaOf(t)}:t)
   return {text,change:{layout,rename:{from,to}}}
  }
  return {text:pl?'Sprawdź nazwę grupy i wybierz wolną nazwę.':'Check the existing group and choose an unused name.'}
 }
 const update=s.match(/^(?:ustaw|zmien|set|change) (?:grupe|grupa|sekcje|group|space) (.+?) (?:na|dla|to|for) (spotkania|wydarzenia|meetings|nauke|study|zakupy|shopping|zadania|tasks|nawyki|habits|wydatki|expenses|cele|goals)$/)
 if(update){
  const found=layout.spaces.find(t=>clean(t.name)===update[1])
  if(!found)return {text:pl?'Którą istniejącą grupę chcesz zmienić?':'Which existing group should I change?'}
  const kind=defaultKind(update[2])
  layout.spaces=layout.spaces.map(t=>t===found?{...t,kind}:t)
  return {text,change:{layout}}
 }
 const custom=raw.trim().match(/^(?:create|add|utw[oó]rz|stw[oó]rz|dodaj) (?:sekcj[ęe]|zak[lł]adk[ęe]|modu[lł]|section|space|workspace) (.{1,42}?)(?: (?:for|dla|na) (meetings|spotkania|wydarzenia|nauk[ęei]|study|shopping|zakupy|tasks|zadania|habits|nawyki|expenses|wydatki|goals|cele))?[.!]?$/iu)
 if(!custom)return null
 const name=custom[1].trim(),type=clean(custom[2]||name)
 const kind=defaultKind(type)
 const found=layout.spaces.find(t=>clean(t.name)===clean(name))
 const space={name:found?.name||name,kind,visible:true,colour:found?.colour??layout.spaces.length%6}
 layout.spaces=[space,...layout.spaces.filter(t=>t!==found)]
 return {text,change:{layout,groups:found?[]:[name]}}
}
