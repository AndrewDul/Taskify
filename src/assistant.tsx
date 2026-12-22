import {confirmAction} from './questions'
import {PhoneAlarm} from './phone-alarm'
import {LayoutPreview} from './workspace'
import {workspaceCommand,layoutOf} from '../shared/workspace'
import {billCommand} from '../shared/bills'
import {Teddy} from './mascot'
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {ArrowUp,AudioLines,CalendarDays,Check,ChevronUp,Clock3,LayoutDashboard,Mic,Eraser,BrainCircuit,Wallet} from 'lucide-react'
import {formatDay,gbp,planSchema,type Plan} from '../shared/planner'
import {approve,merge,talk,revise,studyWindow,sensitiveText,type Change,type Reply} from '../shared/tasky'
import {NeuralCorner,ReplyOrb,type ReplyTone} from './neural'
import {decline,nextQuestion,organise,type Question} from '../shared/organiser'
import {activeProjects,briefKey,clean,lastTasks,memoryRequest,projectProgress,requestsMemory} from '../shared/memory'
import {api,localAI,standalone} from './device'
import {appendTurn,chatHistory,decisionDraft,emptyChat} from '../shared/conversation'
// Restart the deadline on each edit without restarting the animation on every key.
function useRecent(value:unknown,duration:number){
 const [recent,setRecent]=useState(false)
 useLayoutEffect(()=>{
  setRecent(!!value)
  if(!value)return
  const timer=window.setTimeout(()=>setRecent(false),duration)
  return ()=>clearTimeout(timer)
 },[value,duration])
 return recent
}
const waves=Array.from({length:86},(_,i)=>{
 const f=i/85
 return <path key={i} d={`M -5 ${195-f*90} C 110 ${200-f*150} 143 ${150+f*62} 247 ${124+f*50} S 399 ${5+f*100} 490 ${36+f*55} S 649 ${170-f*192} 811 ${33+f*85}`} opacity={.13+.44*(Math.cos(i*.063)**2)}/>
})
export function Ribbon(){return <svg className="ribbon" viewBox="0 0 790 225" preserveAspectRatio="none" fill="none" aria-hidden="true"><defs><linearGradient id="t" x1="0%" x2="95%" y1="0%" y2="10%"><stop stopColor="#989cb1" stopOpacity="0"/><stop offset=".32" stopColor="#a5aabe" stopOpacity=".09"/><stop offset=".62" stopColor="#eef3ff" stopOpacity=".66"/><stop offset=".85" stopColor="white"/><stop offset="1" stopColor="#adbbd1" stopOpacity=".35"/></linearGradient></defs><g stroke="url(#t)" strokeWidth=".66">{waves}</g></svg>}
type Props={
 p:Plan; change:(p:Plan)=>Promise<boolean>; notify:(msg:string)=>void; signed:boolean; cloud:boolean
 openMemory:()=>void; openGroup:(group:string)=>void; active:boolean; dayOpen:boolean; setDayOpen:(a:boolean)=>void
 greeting:string; date:string; children:React.ReactNode; cheering:boolean
}
export function Assistant({p,change,notify,signed,cloud,openMemory,openGroup,active,dayOpen,setDayOpen,greeting,date,children,cheering}:Props){
 const [chat,log]=useState(emptyChat),[prompt,set]=useState(''),[busy,wait]=useState(false),[proposal,offer]=useState<Change>(),[follow,ask]=useState(''),[listening,listen]=useState(false)
 const {messages}=chat
 const [dialog,setDialog]=useState<Question>()
 const [suggestions,suggest]=useState<string[]>()
 const [lastQuestion,question]=useState('')
 const [polish,setPolish]=useState(false)
 const [alarms,setAlarms]=useState<string[]>([])
 const [tone,setTone]=useState<ReplyTone>('reply')
 const last=messages.at(-1)
 const typing=useRecent(prompt,1150)
 // A local command and its answer can arrive together. Animate both without
 // delaying the reply or locking the composer. Slow calls stay pending until done.
 const sending=useRecent(messages.findLast(m=>m.me),520)
 const replying=useRecent(last?.me?undefined:last,2000)
 const mood=cheering?'cheer':sending?'send':busy?'thinking':listening||typing?'listening':replying?'reply':'idle'
 const phase=busy||!replying?'idle':sending?'thinking':tone
 const memorySize=p.memory.length+(p.projects?.length||0)+(p.openTopics?.length||0)+(lastTasks(p).length?1:0)
 const nextPlan=React.useMemo(()=>{
  const project=activeProjects(p)[0]
  if(!project)return
  const {next}=projectProgress(p,project)
  if(!next||next.private||next.kind==='Medication'||sensitiveText(next.title))return
  return {title:project.title,task:next}
 },[p])
 const scroll=useRef<HTMLDivElement>(null),area=useRef<HTMLTextAreaElement>(null),snapshot=useRef<Plan>(p)
 const [builtin,setBuiltin]=useState(false)
 useEffect(()=>{const check=()=>window.LanguageModel?.availability().then((v:string)=>setBuiltin(v==='available')).catch(()=>{});check();window.addEventListener('modelchange',check);return ()=>window.removeEventListener('modelchange',check)},[])
 const local=!standalone&&localStorage.ollama
 const mode=local|| (signed&&cloud&&localStorage.useAI==='yes'?'GPT-OSS 120B':builtin&&localStorage.builtinAI==='yes'?'Device AI':'Local commands')
 const stage=useRef<HTMLElement>(null),bar=useRef<HTMLDivElement>(null)
 // One moving track keeps the composer between two equal, independently scrollable panes.
 useLayoutEffect(()=>{
  if(!active)return
  const view=stage.current!,composer=bar.current!
  const measure=()=>view.style.setProperty('--bar-height',composer.offsetHeight+'px')
  measure()
  const observer=new ResizeObserver(measure)
  observer.observe(composer)
  return ()=>observer.disconnect()
 },[active])
 useLayoutEffect(()=>{
  if(!active)return
  const field=area.current!
  const size=()=>{
   field.style.height='auto'
   field.style.height=field.scrollHeight+'px'
  }
  size()
  window.addEventListener('resize',size)
  return ()=>window.removeEventListener('resize',size)
 },[prompt,active])
 useEffect(()=>{
  if(!active||!scroll.current)return
  scroll.current.scrollTop=scroll.current.scrollHeight
 },[messages,proposal,dialog,busy,active])
 useEffect(()=>{
  if(!active||!window.visualViewport)return
  const viewport=window.visualViewport
  const update=()=>{
   if(viewport.scale!==1)return
   const root=stage.current?.closest('main')
   if(!root)return
   const keyboard=window.innerHeight-viewport.height>120
   root.classList.toggle('typing',keyboard)
   if(keyboard)root.style.setProperty('--visible-height',viewport.height+'px')
   else root.style.removeProperty('--visible-height')
  }
  const root=stage.current?.closest('main')
  update()
  viewport.addEventListener('resize',update)
  return ()=>{
   viewport.removeEventListener('resize',update)
   root?.classList.remove('typing')
   root?.style.removeProperty('--visible-height')
  }
 },[active])
 const add=(text:string,me=false,omit=false,reaction:ReplyTone='reply')=>{
  if(!me)setTone(reaction)
  log(prev=>appendTurn(prev,{text,me,omit}))
 }
 const count=(b:object)=>{if(signed)api('activity',b).catch(()=>{})}
 async function apply(){
  if(!proposal||busy)return
  if(snapshot.current!==p){offer(undefined);add('Your plan has changed. Please ask again so I can check the latest details.',false,false,'warning');return}
  wait(true)
  const ok=await change(approve(p,proposal))
  if(ok){
   setAlarms(proposal.items?.filter(i=>i.kind==='Alarm').map(i=>i.id)||[])
   const saved=proposal.topic?(polish?'Temat zapisany. Możemy do niego wrócić.':'Saved for our next conversation.'):
    proposal.memory?(polish?'Zapamiętam to przy planowaniu.':'I’ll use this when planning.'):
    proposal.items?.some(i=>i.kind==='Alarm')?(polish?'Zapisano w Taskify. Do pobudki użyj też zegara w telefonie.':'Saved in Taskify. Use your phone clock for a reliable alarm.'):
    (polish?'Plan zapisany w Taskify.':'Saved in Taskify.')
   offer(undefined);question('');add(saved,false,true,'saved');count({reply:true})
  }
  wait(false)
 }
 async function run(value:string,shortcut=false){
  const q=value.trim();if(!q||busy)return
  if(!shortcut){
   set('')
   area.current?.focus({preventScroll:true})
  }
  setDayOpen(false)
  const bill=!dialog&&!follow?billCommand(q,p)??workspaceCommand(q,p):null
  const privateTurn=!!bill||!!dialog||!!follow||sensitiveText(q)||memoryRequest(q)||requestsMemory(q)
  const pending=proposal?.memory&&briefKey(proposal.memory)?proposal.memory.split('\n').slice(1):[]
  const draftSource=pending.reduce((state,text)=>appendTurn(state,{me:true,text,omit:false}),chat)
  const planned=bill??decisionDraft(draftSource,q,p.memory)??(memoryRequest(q)?organise(q,p,new Date()):!shortcut&&!follow?organise(q,p,new Date(),dialog):null)
  const pl=dialog?.pl??planned?.dialog?.pl??(!!follow&&polish||/\b(?:dodaj|zaplanuj|zapamietaj|ustaw|obudz|budzik|jutro|przesun|jednak|studiuje|wole|jestem|nazywam|pracuje|mam|wrocmy|wroc|mnie|pisz|krocej|denerwuje|pokazuj|za|irytuje|proponuj|odpowiadaj|czy|zostawic)\b/.test(clean(q+' '+(planned?.text||''))))
  setAlarms([])
  add(q,true,privateTurn||!!planned);count({message:true})
  if(!messages.length&&proposal&&/^(tak|ok|yes|save|zapisz|zatwierdz|zatwierdź|apply)[.!]?$/i.test(q)){
   add(polish?'Najpierw sprawdź propozycję.':'Review the draft before confirming.',false,true);return
  }
  if(proposal&&/^(tak|ok|yes|save|zapisz|zatwierdz|zatwierdź|apply)[.!]?$/i.test(q))return apply()
  if(memoryRequest(q)&&planned&&(dialog||proposal||follow)){
   add(planned.text,false,true)
   if(dialog||follow)add(lastQuestion,false,true)
   return
  }
  offer(undefined);setDialog(undefined);question('');suggest(undefined)
  if(decline.test(clean(q))||/^(?:nie|no|cancel|anuluj|skip)[.!]?$/i.test(q)){
   ask('');add(polish||/^(nie|anuluj)/i.test(q)?'Nic nie zostało zapisane.':'No changes made.',false,true);return
  }
  setPolish(pl)
  if(proposal&&snapshot.current!==p&&!shortcut){
   ask('');add('Your plan has changed. Please ask again so I can check the latest details.',false,false,'warning');return
  }
  wait(true);let r:Reply|null=planned??(proposal&&!shortcut?revise(q,proposal,new Date(),p):null)
  try{
   const sensitive=privateTurn
   const history=chatHistory(chat,q)
   const offline=()=>talk(q,p,new Date(),shortcut?'':follow)
   if(!r&&!follow&&!sensitive)r=studyWindow(q,p)
   if(!r&&(shortcut||follow||sensitive||/budzik|alarm|wake me|obudź|obudz|zarab|spent|wydal|wydał|income|earn|spending|afford|stać|stac|zapamiętaj|remember|plan my day|zaplanuj dzień|zaplanuj nauk|plan study/i.test(q)))r=offline()
   if(!r&&!shortcut&&!sensitive&&local){
    try{r=await api('local',{prompt:q,history,consent:true,plan:signed?undefined:p})}catch{notify('Local model unavailable. Checking local commands.')}
   }
   if(!r&&!shortcut&&!sensitive&&!local&&cloud&&signed&&localStorage.useAI==='yes'){
    try{r=await api('ask',{prompt:q,history,consent:true})}catch{notify(pl?'Nie udało się sprawdzić odpowiedzi AI. Używam lokalnego planera.':'Cloud AI unavailable. Using local commands.')}
   }
   if(!r&&!shortcut&&!sensitive&&!/[ąćęłóńśżź]|jutro|dodaj|ustaw|chce|zrob|zaplanuj|przypom/i.test(q)&&builtin&&localStorage.builtinAI==='yes'){
    try{r=await localAI(p,q,history)}catch{notify('Device model could not finish. Checking local commands.')}
   }
   r??=offline()
   r??={text:'I need a more specific instruction. Try “Add a study session tomorrow at 14:00”, “Utwórz grupę DMU i dodaj raport, nauka ROS” or “Show this week”.'}
   if(r.change){planSchema.parse(merge(p,r.change));offer(r.change);snapshot.current=p}
   ask(r.follow||'');setDialog(r.dialog);suggest(r.dialog?undefined:r.choices)
   if(r.follow||r.dialog||r.change)question(r.text)
   if(r.change?.memory||r.change?.topic||r.choices&&!r.dialog){
    setPolish(/^Czy |^Zostawi/.test(r.text)||pl)
    log(prev=>({...prev,messages:prev.messages.map((m,i)=>i===prev.messages.length-1?{...m,omit:true}:m)}))
   }
   add(r.text,false,privateTurn||!!planned||!!r.dialog||!!r.follow||!!r.change?.memory||!!r.change?.topic);count({reply:true})
  }catch{add('I could not validate the details. Nothing has been saved. Try a shorter title and a time such as 08:15.',false,false,'warning')}
  finally{wait(false)}
 }
 async function mic(){
  const R=window.SpeechRecognition||window.webkitSpeechRecognition
  if(!R){notify('Voice input is unavailable in this browser. You can use keyboard dictation.');return}
  if(!await confirmAction('Voice recognition may send audio to your browser provider. Start dictation?','Start dictation'))return
  const recognition=new R();recognition.lang=navigator.language;recognition.onresult=(e:any)=>set(e.results[0][0].transcript)
  recognition.onend=()=>listen(false);recognition.onerror=()=>notify('Dictation unavailable. Check microphone permissions.')
  recognition.start();listen(true)
 }
 const layout=layoutOf(p)
 const presets=[['Plan my day',CalendarDays],['What’s next?',Clock3],['Review spending',Wallet]] as const
 function clearChat(){
  log(emptyChat());setAlarms([]);set('');setDayOpen(false);suggest(undefined)
  notify('Chat cleared. Saved notes and plans are unchanged.')
 }
 function dismiss(){
  setDialog(undefined);question('');ask('');offer(undefined)
 }
 const openDraft=!!(dialog||follow||proposal)
 const choices=dialog?nextQuestion(dialog).choices:suggestions
 return <section ref={stage} className={'taskyStage'+(dayOpen?' showDay':'')+(active?'':' hide')} aria-label="Tasky">
  <div className="taskyTrack">
   <div className="chatPane" inert={dayOpen} aria-hidden={dayOpen}>
    <div className="taskyAvatar"><Teddy mood={mood} active={active&&!dayOpen}/></div>
    {!messages.length&&<div className="welcome">
     <h1>{greeting}</h1>
     {openDraft?<div className="resume">
      <button className="soft" onClick={()=>add(lastQuestion||'Review your draft.',false,true)}>
       {polish?'Wróć do planowania':'Continue planning'}
      </button>
      <button className="link" onClick={dismiss}>{polish?'Odrzuć szkic':'Discard draft'}</button>
     </div>:nextPlan?<button className="nextPlan" onClick={()=>openGroup(nextPlan.task.group)}>
       <small>{nextPlan.title} · {formatDay(nextPlan.task.date)}</small>
       <span>{nextPlan.task.title}</span>
      </button>:<p>How can I help today?</p>}
    </div>}
    {messages.length>0&&<div className="thread" ref={scroll} role="log" aria-label="Tasky conversation" aria-live="polite">
     <div className="transcript">
      {messages.map((m,i)=>m.me
       ?<div className="myMessage" key={i}>{m.text}</div>
       :<div className="taskyMessage" key={i}><ReplyOrb phase={m===last?phase:'idle'}/><div>{m.text}</div></div>)}
      {alarms.length>0&&p.items.filter(i=>alarms.includes(i.id)).map(i=><PhoneAlarm key={i.id+i.date+i.time+i.repeat} item={i} pl={polish}/>)}
      {busy&&<div className="taskyMessage pending"><ReplyOrb phase="thinking"/>{proposal?'Saving your plan…':'Checking your plan…'}</div>}
      {(dialog||suggestions)&&!busy&&<div className="replyOptions">
       {choices?.map(choice=><button key={choice} className="soft" onClick={()=>run(choice)}>{choice}</button>)}
       {dialog&&dialog.stage!=='offer'&&<button className="link" onClick={()=>run(dialog.pl?'Anuluj':'Cancel',true)}>{dialog.pl?'Anuluj':'Cancel'}</button>}
      </div>}
      {proposal&&<div className="preview">
       <b>{proposal.memory||proposal.topic?(polish?'Pamięć Tasky':'Tasky memory'):(polish?'Sprawdź propozycję':'Review changes')}</b>
       {proposal.layout&&<LayoutPreview p={p} draft={proposal}/>}
       {proposal.rename&&<p>{proposal.rename.from} → {proposal.rename.to}</p>}
       {proposal.topic&&<p>{proposal.topic}</p>}
       {proposal.project&&<p>{proposal.project.title} · {proposal.project.due}</p>}
       {proposal.items?.some(i=>i.private)&&<small>{polish?'Prywatna rutyna. Bez udostępniania w kalendarzu i kontekście AI.':'Private routine. Excluded from calendar sharing and AI context.'}</small>}
       {!proposal.project&&!proposal.layout&&proposal.groups?.map(g=><p key={g}>Group · {g}</p>)}{proposal.memory&&<p>{proposal.memory}</p>}{proposal.budget&&Object.entries(proposal.budget).map(([k,v])=><p key={k}>{k} · {gbp(v)}</p>)}
       {proposal.items?.map(i=><p key={i.id}>{i.title}<small>
        {[i.kind,i.group,i.priority,formatDay(i.date),i.time,i.time&&i.duration>1?i.duration+' min':'',
         i.repeat!=='Once'?i.repeat:'',i.end?'until '+formatDay(i.end):'',i.remind?'Reminder':'',i.value?gbp(i.value):''].filter(Boolean).join(' · ')}
       </small></p>)}
       <div className="line">
        <button className="white" disabled={busy} onClick={apply}><Check/> {proposal.memory||proposal.topic?(polish?'Zapamiętaj':'Remember'):'Save plan'}</button>
        <button className="soft" disabled={busy} onClick={()=>run('Cancel',true)}>Cancel</button>
       </div>
      </div>}
     </div>
    </div>}
   </div>
   <div className="composerWrap" ref={bar}>
    <Ribbon/>
    <div className="composer" onClick={e=>{
     if(!(e.target as Element).closest('button,textarea')){
      setDayOpen(false)
      area.current?.focus({preventScroll:true})
     }
    }}>
     <NeuralCorner/>
     <div className="composerTop">
      <strong>Tasky</strong><span className="modelStatus" title={mode}>{mode}</span>
      <div className="composerTools">
       <button className="memoryButton" type="button" aria-label="Tasky memory" title="View and edit Tasky memory" onClick={openMemory}>
        <BrainCircuit/><span>Memory</span>{!!memorySize&&<b>{memorySize}</b>}
       </button>
       {messages.length>0&&<button type="button" className="newChat" title="Clear chat and keep saved plans" disabled={busy} aria-label="Clear chat" onClick={clearChat}>
        <Eraser/><span>Clear chat</span>
       </button>}
      </div>
     </div>
     <form className="ask" onSubmit={e=>{e.preventDefault();void run(prompt)}}>
      <textarea ref={area} aria-label="Ask Tasky" rows={1} maxLength={900} value={prompt}
       onFocus={()=>setDayOpen(false)} onClick={()=>setDayOpen(false)}
       onChange={e=>set(e.target.value)}
       onKeyDown={e=>{
        if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){
         e.preventDefault();void run(prompt)
        }
       }}
       placeholder="Ask Tasky to plan, remind or organise…" />
     <div className="quickActions">
      <button type="button" className="toggleDay" aria-expanded={dayOpen} aria-controls="dayOverview"
       aria-label={dayOpen?'Back to chat':'Show today’s plan'} onClick={()=>setDayOpen(!dayOpen)}>
       <LayoutDashboard/><span>{dayOpen?'Chat':'Today'}</span><ChevronUp className="direction"/>
      </button>
      <div className="presets">{presets.filter(([label])=>label!=='Review spending'||layout.sections.includes('Finance')).map(([label,Icon])=>
       <button type="button" key={label} title={label} disabled={busy} onClick={()=>run(label,true)}><Icon/><span>{label}</span></button>
      )}</div>
      <div className="voiceSend">
      <button className="icon" aria-label="Dictate message" title="Dictate message" type="button"
       onClick={()=>{setDayOpen(false);mic()}}>{listening?<AudioLines/>:<Mic/>}</button>
      <button type="submit" className="send" disabled={busy||!prompt.trim()} aria-label="Send message"><ArrowUp/></button>
      </div>
     </div>
     </form>
    </div>
   </div>
   <section className="daySheet" id="dayOverview" aria-label="Today’s plan" inert={!dayOpen} aria-hidden={!dayOpen}>
    <div className="dayHeading"><h1>Today</h1><span>{date}</span></div>
    {children}
   </section>
  </div>
 </section>
}
