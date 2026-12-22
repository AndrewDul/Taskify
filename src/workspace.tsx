import React,{useState} from 'react'
import {ChevronDown,ChevronUp,Eye,EyeOff,Plus,Check} from 'lucide-react'
import {id,sections,spaceTypes,type Plan,type Layout} from '../shared/planner'
import {areaOf,defaultAreas,dropArea,findArea,layoutOf,colours,preset,templates,type Template,type Space} from '../shared/workspace'
import {clean} from '../shared/memory'
import {merge,type Change} from '../shared/tasky'

function swap<T>(rows:T[],i:number,step:number){
 const result=rows.slice(),j=i+step
 if(j>=0&&j<rows.length)[result[i],result[j]]=[result[j],result[i]]
 return result
}
export function LayoutPreview({p,draft}:{p:Plan,draft:Change}){
 const next=layoutOf(merge(p,draft))
 return <div className="layoutSummary">
  <b>Tasky</b>{next.sections.map(s=><span key={s}>{s}</span>)}
  {next.areas?.map(a=><span key={'area-'+a.key}>{a.name}</span>)}
  {next.spaces.filter(s=>s.visible).map(s=><span key={'group-'+s.name}><i style={{background:colours[s.colour]}}/>{next.areas?.find(a=>a.key===areaOf(s))?.name} / {s.name} · {s.kind}</span>)}
 </div>
}
export function WorkspaceEditor({p,change,close}:{p:Plan,change:(p:Plan)=>Promise<boolean>,close:()=>void}){
 const [initial]=useState(p)
 const [layout,set]=useState(()=>layoutOf(p)),[name,setName]=useState(''),[kind,setKind]=useState<Space['kind']>('Task')
 const [areaName,newArea]=useState('')
 const areas=layout.areas||defaultAreas()
 function addArea(){
  const name=areaName.trim()
  if(!name||findArea(layout,name)||areas.length>=100||sections.some(k=>clean(k)===clean(name)))return fail('Choose an unused area name.')
  set({...layout,areas:[...areas,{key:id(),name}]})
  newArea('');fail('')
 }
 const [error,fail]=useState('')
 const draft={layout,groups:layout.spaces.filter(s=>!p.groups.includes(s.name)).map(s=>s.name)}
 function update(i:number,patch:Partial<Space>){
  set({...layout,spaces:layout.spaces.map((s,j)=>j===i?{...s,...patch}:s)})
 }
 function add(){
  const title=name.trim()
  if(!title||layout.spaces.some(s=>clean(s.name)===clean(title)))return fail('Enter a unique group name.')
  if(layout.spaces.length>=150)return fail('The group limit is 150.')
  set({...layout,spaces:[{name:title,kind,colour:layout.spaces.length%6,visible:true},...layout.spaces]})
  setName('');fail('')
 }
 function order(key:'sections'|'spaces',i:number,title:string){
  const move=(step:number)=>set(key==='sections'?{...layout,sections:swap(layout.sections,i,step)}:{...layout,spaces:swap(layout.spaces,i,step)})
  return <><button className="icon" disabled={i===0} aria-label={'Move up '+title} onClick={()=>move(-1)}><ChevronUp/></button>
   <button className="icon" disabled={i===layout[key].length-1} aria-label={'Move down '+title} onClick={()=>move(1)}><ChevronDown/></button></>
 }
 return <div className="stack customise">
  <div className="stack layoutOptions">
  <div><h3>Start with a layout</h3><small>Only the menu changes. Hidden groups keep their entries and reminders.</small></div>
  <div className="line wrap">{(Object.keys(templates) as Template[]).map(k=><button key={k} className="soft" onClick={()=>set(preset(initial,k).layout!)}>{k}</button>)}
   <button className="link" onClick={()=>set({...layout,sections:[...sections],spaces:layout.spaces.map(s=>({...s,visible:true}))})}>Show all</button></div>
  <LayoutPreview p={p} draft={draft}/>
  <div><h3>Sections</h3>
   {[...layout.sections,...sections.filter(s=>!layout.sections.includes(s))].map((s,i)=>{
    const visible=layout.sections.includes(s)
    return <div key={s} className="line optionLine">
     <label className="line grow"><input type="checkbox" checked={visible} onChange={()=>set({...layout,sections:visible?layout.sections.filter(n=>n!==s):[...layout.sections,s]})}/>{s}</label>
     {visible&&order('sections',i,s)}
    </div>
   })}
  </div>
  <div className="stack"><h3>Areas</h3>
   <small>Removing an area keeps all its groups and entries. Drag-free ordering also works with a keyboard.</small>
   {areas.map((a,i)=><div className="line" key={a.key}>
    <input aria-label={'Area name '+(i+1)} value={a.name} maxLength={42} onChange={e=>set({...layout,areas:areas.map(x=>x===a?{...x,name:e.target.value}:x)})}/>
    <button className="icon" aria-label={'Move area up '+a.name} disabled={!i} onClick={()=>set({...layout,areas:swap(areas,i,-1)})}><ChevronUp/></button>
    <button className="icon" aria-label={'Move area down '+a.name} disabled={i===areas.length-1} onClick={()=>set({...layout,areas:swap(areas,i,1)})}><ChevronDown/></button>
    <button className="icon" aria-label={'Remove area '+a.name} onClick={()=>set(dropArea(layout,a.key))}><EyeOff/></button>
   </div>)}
   <div className="line"><input aria-label="New area" placeholder="New area" maxLength={42} value={areaName} onChange={e=>newArea(e.target.value)}/><button className="soft" onClick={addArea}>Add area</button></div>
   <button className="link" onClick={()=>set({...layout,areas:[...areas,...defaultAreas().filter(a=>!areas.some(s=>s.key===a.key))]})}>Restore missing default areas</button>
  </div>
  <div><h3>My groups</h3><small>Choose a default entry type. Open a group to rename or remove it.</small></div>
  <div className="newSpace"><input aria-label="New space" value={name} maxLength={42} placeholder="e.g. Client calls" onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')add()}}/>
   <select aria-label="Default type" value={kind} onChange={e=>setKind(e.target.value as Space['kind'])}>{spaceTypes.map(k=><option key={k}>{k}</option>)}</select>
   <button className="icon" aria-label="Add to layout" onClick={add}><Plus/></button>
  </div>
  <div>{layout.spaces.map((s,i)=><div className="optionLine groupOption" key={s.name}>
   <button className="icon" aria-label={'Change colour of '+s.name} onClick={()=>update(i,{colour:(s.colour+1)%6})}><i style={{background:colours[s.colour]}}/></button>
   <div><b>{s.name}</b><select aria-label={'Area for '+s.name} value={areaOf(s)} onChange={e=>update(i,{area:e.target.value})}><option value="">Ungrouped</option>{areas.map(a=><option key={a.key} value={a.key}>{a.name}</option>)}</select></div><button className="icon" aria-pressed={s.visible} aria-label={'Show '+s.name} onClick={()=>update(i,{visible:!s.visible})}>{s.visible?<Eye/>:<EyeOff/>}</button>
   <select aria-label={'Default for '+s.name} value={s.kind} onChange={e=>update(i,{kind:e.target.value as Space['kind']})}>{spaceTypes.map(k=><option key={k}>{k}</option>)}</select>
   {order('spaces',i,s.name)}
  </div>)}</div>
  </div>
  <div className="stickySave">{error&&<small role="alert">{error}</small>}<button className="white" onClick={async()=>{
   if(p!==initial)return fail('Your plan changed. Reopen the layout to review it.')
   if(areaName.trim())return fail('Use Add area before saving.')
   if(areas.some(a=>!a.name.trim()||['tasky','today','calendar','tasks','insights'].includes(clean(a.name.trim())))||new Set(areas.map(a=>clean(a.name.trim()))).size!==areas.length)return fail('Area names must be unique and cannot be blank or reserved.')
   if(name.trim())return fail('Use + to add your group or empty the name field.')
   if(await change(merge(p,draft)))close()
  }}><Check/>Save layout</button></div>
 </div>
}
