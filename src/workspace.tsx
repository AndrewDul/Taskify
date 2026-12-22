import React,{useState} from 'react'
import {ChevronDown,ChevronUp,Eye,EyeOff,Plus,Check} from 'lucide-react'
import {sections,spaceTypes,type Plan,type Layout} from '../shared/planner'
import {layoutOf,colours,preset,templates,type Template,type Space} from '../shared/workspace'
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
  {next.spaces.filter(s=>s.visible).map(s=><span key={'group-'+s.name}><i style={{background:colours[s.colour]}}/>{s.name} · {s.kind}</span>)}
 </div>
}
export function WorkspaceEditor({p,change,close}:{p:Plan,change:(p:Plan)=>Promise<boolean>,close:()=>void}){
 const [initial]=useState(p)
 const [layout,set]=useState(()=>layoutOf(p)),[name,setName]=useState(''),[kind,setKind]=useState<Space['kind']>('Task')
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
 function order(key:keyof Layout,i:number,title:string){
  const move=(step:number)=>set(key==='sections'?{...layout,sections:swap(layout.sections,i,step)}:{...layout,spaces:swap(layout.spaces,i,step)})
  return <><button className="icon" disabled={i===0} aria-label={'Move up '+title} onClick={()=>move(-1)}><ChevronUp/></button>
   <button className="icon" disabled={i===layout[key].length-1} aria-label={'Move down '+title} onClick={()=>move(1)}><ChevronDown/></button></>
 }
 return <div className="stack customise">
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
  <div><h3>My groups</h3><small>Choose a default entry type. Open a group to rename or remove it.</small></div>
  <div className="newSpace"><input aria-label="New space" value={name} maxLength={42} placeholder="e.g. Client calls" onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')add()}}/>
   <select aria-label="Default type" value={kind} onChange={e=>setKind(e.target.value as Space['kind'])}>{spaceTypes.map(k=><option key={k}>{k}</option>)}</select>
   <button className="icon" aria-label="Add to layout" onClick={add}><Plus/></button>
  </div>
  <div>{layout.spaces.map((s,i)=><div className="optionLine groupOption" key={s.name}>
   <button className="icon" aria-label={'Change colour of '+s.name} onClick={()=>update(i,{colour:(s.colour+1)%6})}><i style={{background:colours[s.colour]}}/></button>
   <b>{s.name}</b><button className="icon" aria-pressed={s.visible} aria-label={'Show '+s.name} onClick={()=>update(i,{visible:!s.visible})}>{s.visible?<Eye/>:<EyeOff/>}</button>
   <select aria-label={'Default for '+s.name} value={s.kind} onChange={e=>update(i,{kind:e.target.value as Space['kind']})}>{spaceTypes.map(k=><option key={k}>{k}</option>)}</select>
   {order('spaces',i,s.name)}
  </div>)}</div>
  <div className="stickySave">{error&&<small role="alert">{error}</small>}<button className="white" onClick={async()=>{
   if(p!==initial)return fail('Your plan changed. Reopen the layout to review it.')
   if(name.trim())return fail('Use + to add your group or empty the name field.')
   if(await change(merge(p,draft)))close()
  }}><Check/>Save layout</button></div>
 </div>
}
