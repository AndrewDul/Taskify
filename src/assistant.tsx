import React,{useEffect,useRef,useState} from 'react'
import {ArrowUp,ArrowUpRight,AudioLines,CalendarDays,Check,ChevronRight,Clock3,Mic,Plus,RotateCcw,Sparkles,Wallet,X} from 'lucide-react'
import {dateKey,formatDay,gbp,planSchema,type Plan} from '../shared/planner'
import {merge,talk,type Change,type Reply} from '../shared/tasky'
import {api,localAI} from './device'
export function Orb(){return <i className="orb"><span/></i>}
const waves=Array.from({length:86},(_,i)=>{
 const f=i/85
 return <path key={i} d={`M -5 ${195-f*90} C 110 ${200-f*150} 143 ${150+f*62} 247 ${124+f*50} S 399 ${5+f*100} 490 ${36+f*55} S 649 ${170-f*192} 811 ${33+f*85}`} opacity={.13+.44*(Math.cos(i*.063)**2)}/>
})
export function Ribbon(){return <svg className="ribbon" viewBox="0 0 790 225" preserveAspectRatio="none" fill="none" aria-hidden="true"><defs><linearGradient id="t" x1="0%" x2="95%" y1="0%" y2="10%"><stop stopColor="#989cb1" stopOpacity="0"/><stop offset=".32" stopColor="#a5aabe" stopOpacity=".09"/><stop offset=".62" stopColor="#eef3ff" stopOpacity=".66"/><stop offset=".85" stopColor="white"/><stop offset="1" stopColor="#adbbd1" stopOpacity=".35"/></linearGradient></defs><g stroke="url(#t)" strokeWidth=".66">{waves}</g></svg>}
type Props={p:Plan;change:(p:Plan)=>Promise<boolean>;notify:(msg:string)=>void;signed:boolean;cloud:boolean;open:boolean;setOpen:(a:boolean)=>void}
export function Assistant({p,change,notify,signed,cloud,open,setOpen}:Props){
 const [messages,log]=useState<{me?:boolean,text:string}[]>([]),[prompt,set]=useState(''),[busy,wait]=useState(false),[proposal,offer]=useState<Change>(),[follow,ask]=useState(''),[listening,listen]=useState(false)
 const scroll=useRef<HTMLDivElement>(null),area=useRef<HTMLInputElement>(null),snapshot=useRef<Plan>(p)
 const [builtin,setBuiltin]=useState(false)
 useEffect(()=>{window.LanguageModel?.availability().then((v:string)=>setBuiltin(v==='available')).catch(()=>{})},[])
 useEffect(()=>{if(open){scroll.current?.scrollTo({top:scroll.current.scrollHeight});area.current?.focus()}},[messages,proposal,open,busy])
 const add=(text:string,me=false)=>log(prev=>[...prev.slice(-58),{text,me}])
 const count=(b:object)=>{if(signed)api('activity',b).catch(()=>{})}
 async function apply(){
  if(!proposal||busy)return
  if(snapshot.current!==p){offer(undefined);add('Your plan has changed. Please ask again so I can check the latest details.');return}
  wait(true)
  const ok=await change(merge(p,proposal))
  if(ok){offer(undefined);add('Saved in Taskify. Open an item to add it to your phone calendar or check its alarm settings.');count({reply:true})}
  wait(false)
 }
 async function run(value:string){
  const q=value.trim();if(!q||busy)return
  set('');setOpen(true);add(q,true);count({message:true})
  if(proposal&&/^(tak|ok|yes|save|zapisz|zatwierdz|zatwierdź|apply)[.!]?$/i.test(q))return apply()
  offer(undefined)
  if(/^(nie|no|cancel|anuluj|skip)[.!]?$/i.test(q)){ask('');add('No changes made.');return}
  wait(true);let r:Reply|null=null
  try{
   const sensitive=/medic|pill|leki|leków|lekow|tablet|dawk|drugs|leku|prescription|hasło|password/i.test(q)
   const history=messages.map(m=>m.text).slice(-4)
   const offline=()=>talk(q,p,new Date(),follow)
   if(follow||sensitive||/zarab|spent|wydal|wydał|income|earn|spending|afford|stać|stac|zapamiętaj|remember|plan my day|zaplanuj dzień/i.test(q))r=offline()
   if(!r&&!sensitive&&cloud&&signed&&localStorage.useAI==='yes'){
    try{r=await api('ask',{prompt:q,history:[],consent:true})}catch{notify('Cloud AI unavailable. Using local commands.')}
   }
   if(!r&&!sensitive&&builtin&&localStorage.builtinAI==='yes'){
    try{r=await localAI(p,q,history)}catch{notify('Device model could not finish. Checking local commands.')}
   }
   r??=offline()
   r??={text:'I need a more specific instruction. Try “Add a study session tomorrow at 14:00”, “Utwórz grupę DMU i dodaj raport, nauka ROS” or “Show this week”.'}
   if(r.change){planSchema.parse(merge(p,r.change));offer(r.change);snapshot.current=p}
   ask(r.follow||'');add(r.text);count({reply:true})
  }catch{add('I could not validate the details. Nothing has been saved. Try a shorter title and a time such as 08:15.')}
  finally{wait(false)}
 }
 function mic(){
  const R=window.SpeechRecognition||window.webkitSpeechRecognition
  if(!R){notify('Voice input is unavailable in this browser. You can use keyboard dictation.');return}
  if(!confirm('Voice recognition may send audio to your browser provider. Start dictation?'))return
  const recognition=new R();recognition.lang=navigator.language;recognition.onresult=(e:any)=>set(e.results[0][0].transcript)
  recognition.onend=()=>listen(false);recognition.onerror=()=>notify('Dictation unavailable. Check microphone permissions.')
  recognition.start();listen(true)
 }
 const presets=[['Plan my day',CalendarDays],['What’s next?',Clock3],['Review spending',Wallet]] as const
 const form=<form className="ask" onSubmit={e=>{e.preventDefault();void run(prompt)}}><input ref={area} aria-label="Ask Tasky" value={prompt} maxLength={900} onChange={e=>set(e.target.value)} placeholder="Ask Tasky to plan, remind or organise…"/><button className="icon" aria-label="Dictate message" type="button" onClick={mic}>{listening?<AudioLines/>:<Mic/>}</button><button type="submit" className="send" disabled={busy} onClick={()=>{if(!prompt)setOpen(true)}} aria-label="Send message"><ArrowUp/></button></form>
 return <>{!open&&<section className="hero"><Ribbon/><div className="aiLabel"><Orb/><strong>Tasky</strong><span className="smallTag">AI</span><button aria-label="Open chat" className="icon glass" onClick={()=>setOpen(true)}><ArrowUpRight/></button></div><h2>How can I help today?</h2>{form}<div className="presets">{presets.map(([label,Icon])=><button key={label} onClick={()=>run(label==='What’s next?'?'What is on today?':label)}><Icon/>{label}</button>)}</div></section>}
 {open&&<div className="shade" onMouseDown={e=>{if(e.target===e.currentTarget)setOpen(false)}}><section className="popup chat" role="dialog" aria-label="Tasky chat"><div className="popupTitle"><Orb/><h2>Tasky</h2><small>{signed&&cloud&&localStorage.useAI==='yes'?'Cloud AI':builtin&&localStorage.builtinAI==='yes'?'Device AI':'Local commands'}</small><button aria-label="Clear conversation" className="icon" onClick={()=>{log([]);ask('');offer(undefined)}}><RotateCcw/></button><button aria-label="Close chat" className="icon" onClick={()=>setOpen(false)}><X/></button></div>
 <div className="conversation" ref={scroll}><div className="hint">I can plan your day, add tasks and help you budget. Try English or Polish. Changes stay in preview until you confirm.</div>
 {!messages.length&&['Plan my day','Ustaw budzik jutro o 06:15','Utwórz grupę DMU i dodaj raport, nauka ROS','Zarabiam 1200, chcę kupić motor'].map(q=><button className="example" key={q} onClick={()=>run(q)}>{q}<ChevronRight/></button>)}
 {messages.map((m,i)=><div className={'msg '+(m.me?'me':'')} key={i}>{m.text}</div>)}{busy&&<div className="hint">Checking your plan…</div>}
 {proposal&&<div className="preview"><b>Review changes</b>{proposal.groups?.map(g=><p key={g}>Group · {g}</p>)}{proposal.memory&&<p>{proposal.memory}</p>}{proposal.budget&&Object.entries(proposal.budget).map(([k,v])=><p key={k}>{k} · {gbp(v)}</p>)}
 {proposal.items?.map(i=><p key={i.id}>{i.title}<small>{[i.kind,i.group,formatDay(i.date),i.time,i.repeat!=='Once'?i.repeat:'',i.remind?'Reminder':'',i.value?gbp(i.value):''].filter(Boolean).join(' · ')}</small></p>)}<div className="line"><button className="white" disabled={busy} onClick={apply}><Check/> Save plan</button><button className="soft" onClick={()=>run('Cancel')}>Cancel</button></div></div>}</div>{form}</section></div>}</>
}
