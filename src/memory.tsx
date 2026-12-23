import {tr} from './i18n'
import {confirmAction} from './questions'
import React,{useState} from 'react'
import {ArrowUpRight,Check,Milestone,Pencil,Plane,Plus,Trash2,X} from 'lucide-react'
import {dateKey,formatDay,type Plan,type Project} from '../shared/planner'
import {matches} from '../shared/recall'
import {recallSimilar} from './device'
import {lastTasks,patterns,projectProgress,writeNote,replacedNotes,searchMemory,sensitiveText,setLearning,studySuggestion} from '../shared/memory'

type OpenGroup=(group:string)=>void
export function ProjectList({p,openGroup,forget}:{p:Plan,openGroup:OpenGroup,forget?:(project:Project)=>void}){
 return <div className="projectList">{p.projects?.map((project,index)=>{
  const {completed,total,next}=projectProgress(p,project)
  const Icon=project.kind==='Trip'?Plane:Milestone
  const due=formatDay(project.due,{day:'numeric',month:'short',year:'numeric'})
  return <div className="memoryRow" key={project.steps[0]??'empty-'+index}>
   <Icon/>
   <div className="memoryBody">
    <strong>{project.title}</strong>
    <small className={next&&project.due<dateKey()?'warn':''}>{due} · {total?completed+tr(' of ')+total+tr(' done'):tr('No remaining tasks')}</small>
    {next&&<button className="nextStep" onClick={()=>openGroup(next.group)}><span>{next.private||next.kind==='Medication'?tr('Private reminder'):next.title}</span><ArrowUpRight/></button>}
   </div>
   {forget&&<button className="icon" title={tr("Forget project and keep its tasks")} aria-label={tr('Forget project ')+project.title} onClick={()=>forget(project)}><Trash2/></button>}
  </div>
 })}</div>
}
type Props={p:Plan;signed:boolean;change:(p:Plan)=>Promise<boolean>;openGroup:OpenGroup}
export function MemoryPanel({p,signed,change,openGroup}:Props){
 const [query,search]=useState('')
 const [related,rank]=useState<{p:Plan,query:string,results:string[]}>()
 React.useEffect(()=>{
  if(!signed||query.trim().length<3||sensitiveText(query))return
  let current=true
  const timer=setTimeout(async()=>{
   const results=await recallSimilar(query.trim())
   if(current)rank({p,query,results})
  },350)
  return ()=>{current=false;clearTimeout(timer)}
 },[query,signed,p])
 const {exact,more}=matches(p,query,related?.query===query&&related.p===p?related.results:[])
 const hits=new Set([...exact,...more,...searchMemory(p,query)])
 const show=(s:string)=>!query.trim()||hits.has(s)
 const recent=lastTasks(p)
 const stats=patterns(p)
 const suggestion=studySuggestion(p)
 const [editing,edit]=useState<number|null>(null),[value,setValue]=useState(''),[error,showError]=useState('')
 function start(i:number|null){
  edit(i);setValue(i===null?'':p.memory[i]||'');showError('')
 }
 async function save(e:React.FormEvent){
  e.preventDefault()
  if(!value.trim())return
  if(sensitiveText(value))return showError(tr('Keep private health, security and financial details out of planner memory.'))
  const old=editing===null?undefined:p.memory[editing]
  const other=replacedNotes(p,value).filter(n=>n!==old)
  if(other.length&&!await confirmAction(tr('Replace the following notes?\n')+other.join('\n'),tr('Replace')))return
  if(await change(writeNote(p,value,old)))start(null)
 }
 return <div className="stack memoryPanel">
  <p className="hint">{tr("Clearing the chat keeps your approved notes, goals and tasks.")} {signed?tr('Saved with your account on the local server.'):tr('Guest data stays in this browser, without encryption.')}</p>
  <input type="search" value={query} aria-label={tr("Search memory")} placeholder={tr("Search notes, topics and projects")} onChange={e=>search(e.target.value)}/>
  {!!more.length&&<small>{tr("Includes")} {more.length} {tr("possible matches by meaning.")}</small>}
  {query.trim()&&!hits.size&&<small>{tr("No matching notes, topics or projects.")}</small>}
  <div className="line"><h3 className="grow">{tr("About you & preferences")}</h3>
   <button className="soft" disabled={editing!==null} onClick={()=>start(-1)}><Plus/> {tr("Note")}</button>
  </div>
  {editing!==null&&<form className="noteEditor" onSubmit={save}>
   <textarea autoFocus aria-label={tr("Planning preference")} placeholder={tr("I plan my study sessions in the evening")} rows={2} required maxLength={300} value={value} onChange={e=>setValue(e.target.value)}/>
   {error&&<p role="alert" className="warn">{error}</p>}
   <div className="line"><button className="white" disabled={!value.trim()}><Check/> {tr("Save note")}</button><button className="soft" type="button" onClick={()=>start(null)}><X/> {tr("Cancel")}</button></div>
  </form>}
  {p.memory.length===0&&editing===null&&<p className="hint">{tr("You can tell Tasky what works for you. Review a note before saving it.")}</p>}
  <div>{p.memory.map((m,i)=>show(m)&&<div className="memoryRow" key={m}>
   <span className="memoryBody">{m}</span>
   <button className="icon" aria-label={tr('Edit note ')+(i+1)} onClick={()=>start(i)}><Pencil/></button>
   <button className="icon" aria-label={tr('Forget note ')+(i+1)} onClick={async()=>{
    if(await change(writeNote(p,undefined,m)))start(null)
   }}><Trash2/></button>
  </div>)}</div>
  <h3>{tr("Goals & trips")}</h3>
  {p.projects?.length?<><ProjectList p={{...p,projects:p.projects.filter(x=>show(x.title))}} openGroup={openGroup} forget={project=>void change({...p,projects:p.projects?.filter(x=>x!==project)})}/>
   <small>{tr("Forgetting a goal removes it from memory. Its tasks stay in your planner.")}</small></>:<p className="hint">{tr("Try “I’m planning a trip” or “My goal is to finish my portfolio”.")}</p>}
  <h3>{tr("Conversation")}</h3>
  <p className="hint">{tr("Recent messages, earlier planning details and drafts stay in this tab. Say “Remember decisions about project Lighthouse” to review a short note before saving. Clear chat discards unsaved conversation details.")}</p>
  {!!p.openTopics?.length&&<div>{p.openTopics.map((topic,i)=>show(topic)&&
   <div className="memoryRow" key={i}><span className="memoryBody">{topic}<small>{tr("To revisit")}</small></span>
    <button className="icon" aria-label={tr('Forget topic ')+(i+1)} onClick={()=>void change({...p,openTopics:p.openTopics?.filter((_,n)=>i!==n)})}><Trash2/></button>
   </div>)}</div>}
  {!!recent.length&&<div>
   <div className="line"><b className="grow">{tr("Last agreed plan")}</b>
    <button className="link" onClick={()=>void change({...p,lastTasks:[]})}>{tr("Forget shortcut")}</button>
   </div>
   {recent.map(i=><div key={i.id} className="memoryRow"><span className="memoryBody">{i.title}<small>{formatDay(i.date)} {i.time}</small></span></div>)}
   <small>{tr("Forgetting the shortcut keeps your tasks.")}</small>
  </div>}
  <label className="switch"><b>{tr("Planning patterns")}</b>
   <input type="checkbox" checked={!!p.learnPatterns} onChange={async e=>{
    const on=e.target.checked
    if(on||await confirmAction(tr('Erase the completion times, postponement counts and actual minutes, including any draft choices? Your tasks will stay.'),tr('Erase patterns')))void change(setLearning(p,on))
   }}/>
  </label>
  <p className="hint">{tr("Track postponements and the time of day you tick off one-off tasks and study sessions.")} {p.learnPatterns&&!p.planChoices?tr('Ask Tasky to enable planning patterns again to include draft choices.'):tr('Include the time of day for accepted and declined drafts.')} {tr("Private entries are excluded. You can enter actual minutes on completed items. Turning this off erases these details.")}</p>
  {p.learnPatterns&&<div className="patternSummary">
   <strong>{stats.completed} {tr("of")} {stats.total} {tr("tasks completed")}</strong>
   <small>{tr("Includes tasks due by today and anything finished early.")}</small>
   {stats.leading&&<p>{tr("Most tasks are ticked off")} {stats.leading==='night'?tr('at night'):tr('in the ')+stats.leading}.</p>}
   {stats.delayed&&<p>{tr("Moved")} {stats.delayed.pattern?.moved} {tr("times ·")} {stats.delayed.title}</p>}
   <p>{stats.typical?tr('Typical study time · ')+stats.typical+' min':tr('Study times logged · ')+stats.samples+tr(' of ')+'3'}</p>
   <small>{tr("After three entries Tasky uses your median study time for new study plans. Your own instructions take priority.")}</small>
   {suggestion&&<div className="stack">
    <p>{suggestion.text}</p>
    <button className="soft" onClick={()=>void change(writeNote(p,suggestion.change.memory))}>{tr("Save study preference")}</button>
   </div>}
  </div>}
 </div>
}
