import {usePlay,PlayMenu} from './tasky-play'
import {tr,localLabel,localLines,uiLanguage} from './i18n'
import {budgetLabel} from '../shared/languages'
import {constraints} from '../shared/constraints'
import {outreachTurn,feedbackFor,offerAllowed} from '../shared/outreach'
import {factTurn} from '../shared/facts'
import {clarifyRelative,goalHistory,lifeChange,type RelativeChoice} from '../shared/life-changes'
import {afterTopicSwitch,conversationalPhrase} from '../shared/phrasing'
import {dayReview} from '../shared/day'
import {lifeTurn,type RecallThread} from '../shared/life'
import {timelineTurn} from '../shared/timeline'
import {relationTurn,type Reference} from '../shared/relations'
import {calendarTurn,requestTurn,type Thread,type MissingTime} from '../shared/requests'
import {knowledge} from '../shared/knowledge'
import {replacedNotes,topic,withoutMemory} from '../shared/memory'
import {conversationalInput,dialogue,type PickItem} from '../shared/dialogue'
import {initiative,guidance,personal,social,chatStyle,type Support} from '../shared/guidance'
import {routineTurn,reminderHelp,type Routine} from '../shared/reminders'
import {review,progressCommand,askReview,type Review} from '../shared/coach'
import {lookup,recallAnswer,recalledNote,followMemory} from '../shared/recall'
import {recallSimilar} from './device'
import {reviewConflict} from '../shared/day-story'
import {viewCommand} from '../shared/view-commands'
import {screenCommand,type ScreenIndex} from './screen-commands'
import {guide,type Action,type Guide} from '../shared/control'
import {confirmAction} from './questions'
import {PhoneAlarm} from './phone-alarm'
import {LayoutPreview} from './workspace'
import {workspaceCommand,layoutOf} from '../shared/workspace'
import {billCommand} from '../shared/bills'
import {dayCommand,focusPlan,pace,suggestTask,type Pulse} from '../shared/day'
import {detectLanguage,messageLanguage,exact,fatigue,help,language,languageCommand,languages,primary,repairInput} from '../shared/languages'
import {dueCheck,logCheck} from '../shared/wellbeing'
import {Briefing,CheckIn,NextStep} from './briefing'
import {Drafts} from './drafts'
import {Teddy} from './mascot'
import {abandon,previewRequest,noDeadline,switchSubject} from '../shared/repair'
import {glossary,projectContext,catchUp} from '../shared/continuity'
import {lines as dayLines} from '../shared/day-actions.ts'
import {bundle} from '../shared/intent-bundle.ts'
import {needsInterpretation,interpretPlan} from '../shared/interpret.ts'
import {createPlanningSession} from '../shared/planning-session'
import {planningTurn,chatLimit} from '../shared/planning-turn'
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {ArrowUp,AudioLines,CalendarDays,Check,ChevronUp,Clock3,LayoutDashboard,Mic,Ellipsis,Eraser,Timer,SlidersHorizontal,Heart,BrainCircuit,Wallet} from 'lucide-react'
import {itemIssue} from '../shared/schedule'
import {empty,nextAlerts,scheduled,formatDay,gbp,minutes,onDay,dateKey,done,planSchema,type Item,type Plan} from '../shared/planner'
import {approve,merge,explicitEntry,talk,revise,studyWindow,sensitiveText,type Change,type Reply} from '../shared/tasky'
import {NeuralCorner,ReplyOrb,type ReplyTone} from './neural'
import {decline,nextQuestion,organise,type Question} from '../shared/organiser'
import {activeProjects,briefKey,clean,lastTasks,memoryRequest,projectProgress,requestsMemory} from '../shared/memory'
import {overlaps} from '../shared/schedule'
import {guestContext} from '../shared/guest-context'
import {PlanConflict} from './guest'
import {multiDay} from '../shared/multiday'
import {disruption} from '../shared/disruption'
import {recordChoice} from '../shared/choices'
import {timedRequest} from '../shared/timing'
import {native,pushEnabled,api,cloudEnabled,cloudPending,enableChat,localAI,standalone} from './device'
import {appendTurn,chatHistory,decisionDraft,emptyChat,forgetChat} from '../shared/conversation'
import {draftFits,draftPayload,planChanged,settleReply,type ChatReply} from '../shared/draft'
import {describe,verify,type Delivery} from '../shared/outcome'
import {createOperation,type Operation} from '../shared/operation'
import {forgetHistory,historyLines,recordCancel,recordSave,recordTurn,type Exchange} from '../shared/history'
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
export type Saved={ok:boolean,certain:boolean,plan?:Plan,alerts?:{push:number|null,email:number|null}|null}
type Props={
 commit:(p:Plan)=>Promise<Saved>
 interrupted:boolean;revision:number;
 emailStatus:'off'|'available'|'enabled';editItem:(i:Item)=>void;advice:number;onSessionResponse:(day:string)=>void;feedback?:Item;checkRequest:number
 control:(command:Action)=>void;canUndo:()=>boolean
 focus:(n:number,item?:Item)=>void; customise:()=>void
 p:Plan; change:(p:Plan)=>Promise<boolean>; notify:(msg:string)=>void; signed:boolean; cloud:boolean
 operate:(el:HTMLElement)=>void;selectedDate:string;previewItems:(items:Item[])=>void;compact:boolean; reveal:(date:string)=>void; openMemory:()=>void; openGroup:(group:string)=>void; active:boolean; dayOpen:boolean; setDayOpen:(a:boolean)=>void
 greeting:string; date:string; children:React.ReactNode; cheering:boolean
}
export function Assistant({operate,selectedDate,previewItems,compact,reveal,interrupted,revision,emailStatus,editItem,advice,onSessionResponse,feedback,checkRequest,control,canUndo,focus,customise,p,change,commit,notify,signed,cloud,openMemory,openGroup,active,dayOpen,setDayOpen,greeting,date,children,cheering}:Props){
 const [chat,log]=useState(emptyChat),[prompt,set]=useState(''),[busy,wait]=useState(false),[proposal,offer]=useState<Change>(),[follow,ask]=useState(''),[listening,listen]=useState(false)
 useEffect(()=>{previewItems(proposal?.items?.filter(i=>scheduled(i)&&!i.private&&i.kind!=='Medication')||[])},[proposal,previewItems])
 const {messages}=chat
 const [routine,setRoutine]=useState<Routine>()
 const [minimised,minimise]=useState(false)
 useEffect(()=>{if(!compact)minimise(false)},[compact])
 const term=useRef<string>(undefined)
 const [untitled,setUntitled]=useState('')
 const [restart,setRestart]=useState('')
 useEffect(()=>{
  if(restart){setRestart('');void run(restart)}
 },[restart])
 const [planning]=useState(createPlanningSession)
 const live=useRef(p)
 live.current=p
 const recallThread=useRef<RecallThread|undefined>(undefined)
 const relativeChoice=useRef<RelativeChoice|undefined>(undefined)
 const previousNote=useRef<string|undefined>(undefined)
 const explanation=useRef<string|undefined>(undefined)
 const entity=useRef<Reference|undefined>(undefined)
 const calendar=useRef<Thread|undefined>(undefined)
 const [missing,setMissing]=useState<MissingTime>()
 const [pick,setPick]=useState<PickItem>()
 const [support,setSupport]=useState<Support>()
 const [reviewState,setReview]=useState<Review>()
 const [helpOffer,setHelpOffer]=useState<Guide>()
 const [dialog,setDialog]=useState<Question>()
 const [suggestions,suggest]=useState<string[]>()
 const [lastQuestion,question]=useState(''),[openQuestion,raise]=useState('')
 const [polish,setPolish]=useState(false)
 const [alarms,setAlarms]=useState<string[]>([])
 const [tone,setTone]=useState<ReplyTone>('reply')
 const [session,setSession]=useState<{day:string,scores?:Pulse}>(),[survey,showSurvey]=useState(false),[step,showStep]=useState(false)
 const [menu,showMenu]=useState(false),[editing,setEditing]=useState(false)
 const [preferred,prefer]=useState<string>(localStorage.taskyLanguage||'')
 const [lang,setLang]=useState(()=>language(preferred||navigator.language))
 const [reaction,react]=useState<'cheer'|'listening'|'puzzled'>()
 const [puzzled,puzzle]=useState(false)
 function quickCheck(){showMenu(false);showSurvey(true);showStep(false)}
 const today=dateKey()
 const pulse=session?.day===today?session.scores:p.checkins?.slice().reverse().find(c=>c.day===today)?.scores
 const invite=dueCheck(p,today)&&session?.day!==today
 useEffect(()=>{if(checkRequest)quickCheck()},[checkRequest])
 async function submitCheck(scores?:Pulse,save=false){
  if(busy)return
  if(save||!scores){
   wait(true)
   const ok=await change(scores?logCheck(p,scores):{...p,skipCheck:today})
   wait(false)
   if(!ok)return
  }
  onSessionResponse(save?'':today)
  setSession(save?undefined:{day:today,scores})
  showSurvey(false);showStep(!!scores)
 }
 function forget(){setSession({day:today});showSurvey(false);showStep(false);showMenu(false)}
 useEffect(()=>{
  if(!active||dayOpen)showMenu(false)
  if(!menu)return
  function outside(e:Event){if(!(e.target as Element).closest?.('.taskyMenu,.tapTeddy,.menuButton'))showMenu(false)}
  function escape(e:KeyboardEvent){if(e.key==='Escape')showMenu(false)}
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape)
  return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}
 },[menu,active,dayOpen])
 const last=messages.at(-1)
 const typing=useRecent(prompt,1150)
 // A local command and its answer can arrive together. Animate both without
 // delaying the reply or locking the composer. Slow calls stay pending until done.
 const sending=useRecent(messages.findLast(m=>m.me),520)
 const replying=useRecent(last?.me?undefined:last,2000)
 const now=new Date(),minute=now.getHours()*60+now.getMinutes()
 const upcoming=React.useMemo(()=>onDay(p,dateKey()).find(i=>!done(i,dateKey())&&i.kind==='Event'&&i.time&&minutes(i.time)>minute&&minutes(i.time)<=minute+5),[p,minute,date])
 const clock=useRecent(active&&!dayOpen&&upcoming?.id,3500)
 const mood=cheering?'cheer':sending?'send':busy?'thinking':listening||typing?'listening':replying?(reaction||(puzzled?'puzzled':tone==='saved'&&chatStyle(p)!=='direct'?'cheer':'reply')):clock?'clock':'idle'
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
 const localTurns=useRef<string[]>([])
 useEffect(()=>{
  localTurns.current=[];recallThread.current=undefined;relativeChoice.current=undefined;entity.current=undefined
 },[p,local])
 const cloudTurns=useRef<Exchange[]>([])
 const cloudBusy=useRef(false)
 const notesBefore=useRef(p.memory)
 useEffect(()=>{
  const before=notesBefore.current
  notesBefore.current=p.memory
  const removed=before.filter(n=>!p.memory.includes(n)),added=p.memory.filter(n=>!before.includes(n))
  if(!removed.length)return
  cloudTurns.current=forgetHistory(cloudTurns.current,removed,added)
  log(chat=>forgetChat(chat,removed,added))
 },[p.memory])
 const wantsCloud=()=>!standalone&&(cloudEnabled()||cloud&&cloudPending())
 const mode=wantsCloud()?'GPT-OSS 120B':local|| (builtin&&localStorage.builtinAI==='yes'?
  (tr('Device AI')):(tr('Local commands')))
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
 },[active,compact,minimised])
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
 },[prompt,active,compact,minimised])
 useEffect(()=>{
  if(!active||!scroll.current)return
  scroll.current.scrollTop=scroll.current.scrollHeight
 },[messages,proposal,dialog,busy,active,survey,step,editing,compact,minimised])
 useLayoutEffect(()=>{
  if(active&&proposal&&!editing&&document.activeElement===area.current&&window.matchMedia('(max-width: 940px), (pointer: coarse)').matches)
   area.current?.blur()
 },[active,proposal,editing])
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
   if(scroll.current&&!scroll.current.contains(document.activeElement))scroll.current.scrollTop=scroll.current.scrollHeight
  }
  const root=stage.current?.closest('main')
  update()
  viewport.addEventListener('resize',update)
  return ()=>{
   viewport.removeEventListener('resize',update)
   root?.classList.remove('typing')
   root?.style.removeProperty('--visible-height')
  }
 },[active,compact,minimised])
 const add=(text:string,me=false,omit=false,reaction:ReplyTone='reply')=>{
  if(!me)setTone(reaction)
  log(prev=>appendTurn(prev,{text,me,omit}))
 }
 const invitation=useRef<{pl:boolean,plan:Plan,when:Date}|undefined>(undefined)
 useEffect(()=>{
  if(!active||interrupted||messages.length||dayOpen||survey||step||menu||prompt||busy||listening||proposal||missing||support||dialog||follow||pick||routine||reviewState||helpOffer||p.suggestions!=='on')return
  const check=()=>{
   if(document.hidden||document.activeElement===area.current||document.querySelector('.shade')||invitation.current)return
   const now=new Date(),pl=lang.code==='pl-PL'
   try{
    const key='tasky.offer.'+(p.outreach?.id||(signed?'account':'guest'))
    if(sessionStorage.getItem(key)===dateKey(now))return
    const text=initiative(p,now,pl)
    if(!text)return
    sessionStorage.setItem(key,dateKey(now))
    invitation.current={plan:p,pl,when:now}
    add(text,false,true)
    suggest(pl?['Tak, pomóż','Nie teraz']:['Yes, help','Not now'])
   }catch{return}
  }
  const timer=setTimeout(check,1800)
  const again=setInterval(check,60000)
  return ()=>{clearTimeout(timer);clearInterval(again)}
 },[p,active,interrupted,messages.length,dayOpen,survey,step,menu,prompt,busy,listening,proposal,missing,support,dialog,follow,pick,routine,reviewState,helpOffer,lang.code,signed])
 const count=(b:object)=>{if(signed)api('activity',b).catch(()=>{})}
 function present(result:Reply,pl:boolean,spoken=language(pl?'pl-PL':'en-GB')){
  explanation.current=result.explanation
  setHelpOffer(undefined);showSurvey(false);showStep(false)
  setLang(spoken);setPolish(pl);setAlarms([])
  if(!result.change||planSchema.safeParse(merge(p,result.change)).success){
   offer(result.change);snapshot.current=p;suggest(result.choices);question(result.text);add(result.text,false,true)
  }else add(localLabel(pl?'Sprawdź dane. Nie udało się przygotować zmian.':'Check the details. I could not prepare those changes.','Check the details. I could not prepare those changes.'),false,true)
 }
 useEffect(()=>{
  if(!advice)return
  if(missing||dialog||proposal||follow||busy||routine||reviewState){notify(localLabel(lang.code==='pl-PL'?'Najpierw dokończ lub odrzuć bieżący szkic.':'Finish or discard the current draft first.','Finish or discard the current draft first.'));return}
  setSupport(undefined)
  void run(lang.code==='pl-PL'?'Sprawdź mój plan':'Check my plan',true)
 },[advice])
 useEffect(()=>{
  if(!feedback)return
  if(missing||dialog||proposal||follow||busy||routine||reviewState){notify(localLabel(lang.code==='pl-PL'?'Najpierw dokończ lub odrzuć bieżący szkic.':'Finish or discard the current draft first.','Finish or discard the current draft first.'));return}
  setSupport(undefined)
  const result=askReview([feedback],lang.code==='pl-PL')
  setReview(result.next);present(result,result.pl)
 },[feedback])
 const committing=useRef(false)
 // Each draft has one operation. It can be approved again only after a failure.
 const operations=useRef(new WeakMap<Change,Operation>())
 const operationFor=(draft:Change)=>{
  let run=operations.current.get(draft)
  if(!run||run.state==='discarded')operations.current.set(draft,run=createOperation())
  return run
 }
 useEffect(()=>{
  if(!proposal)return
  const run=operationFor(proposal)
  run.present()
  return ()=>{run.discard()}
 },[proposal])
 const screenIndex=useRef<ScreenIndex>({})
 async function apply(){
  if(committing.current)return
  committing.current=true
  planning.save()
  try{await saveDraft()}finally{planning.retry();committing.current=false}
 }
 // What storage and the server confirm about the next alert of these entries.
 function deliveryOf(result:Saved,rings:Item[]):Delivery{
  if(native)return 'native'
  if(!signed)return 'open'
  const at=result.plan&&nextAlerts({...result.plan,items:result.plan.items.filter(i=>rings.some(r=>r.id===i.id))},Date.now(),1)[0]?.at
  if(!at||!result.alerts)return 'unknown'
  if(pushEnabled()&&result.alerts.push&&result.alerts.push<=at)return 'push'
  return result.alerts.email&&result.alerts.email<=at?'email':pushEnabled()?'unknown':'open'
 }
 async function saveDraft(){
  if(!proposal||busy||editing)return
  // An unrelated save, such as ticking off another task, keeps the draft valid.
  if(snapshot.current!==p&&!(snapshot.current&&draftFits(proposal,snapshot.current,p))||planning.stale(p)){planning.reset();offer(undefined);add(localLabel(polish?'Plan się zmienił. Zapytaj ponownie, żebym mógł sprawdzić aktualne dane.':'Your plan has changed. Please ask again so I can check the latest details.','Your plan has changed. Please ask again so I can check the latest details.'),false,false,'warning');return}
  for(const item of proposal.items||[]){
   const issue=itemIssue(item,p.items.find(old=>old.id===item.id),new Date(),polish)
   if(issue){add(issue,false,true,'warning');return}
  }
  if(proposal.grantHealth){
   if(proposal.items?.some(i=>i.kind==='Medication'&&!i.remind)){add(localLabel(polish?'Włącz przypomnienie w szkicu.':'Enable the reminder in your draft.','Enable the reminder in your draft.'),false,true);return}
   if(!p.health&&!await confirmAction((localLabel(polish?'Zgadzasz się na zapis prywatnego harmonogramu i etykiety? Zgodę możesz wycofać w Ustawieniach. ':'Store the private schedule and label? You can withdraw consent in Settings. ','Store the private schedule and label? You can withdraw consent in Settings. '))+
    (signed?(localLabel(polish?'Dane zapiszę na Twoim koncie.':'Saved in your local account.','Saved in your local account.')):(localLabel(polish?'Dane gościa są w tej przeglądarce bez szyfrowania.':'Guest storage is unencrypted in this browser.','Guest storage is unencrypted in this browser.'))),localLabel(polish?'Zgadzam się':'I agree','I agree'),localLabel(polish?'Anuluj':'Cancel','Cancel'))){
    offer(undefined);add(localLabel(polish?'Nie zapisuję przypomnień.':'Reminders discarded.','Reminders discarded.'),false,true);return
   }
  }
  const next=approve(p,proposal),run=operationFor(proposal)
  if(!planChanged(p,next)){offer(undefined);raise('');add(localLabel(polish?'Plan już tak wygląda, więc niczego nie zmieniłem.':'The plan already looks like this, so nothing has changed.','The plan already looks like this, so nothing has changed.'),false,true);return}
  if(!run.approve())return
  // The whole draft is written at once. If a part of it cannot be, nothing is.
  if(verify(p,proposal,next).state!=='verified'){
   run.fail()
   add(localLabel(polish?'Nie mogę wykonać całego szkicu, więc niczego nie zapisałem. Popraw go lub opisz zmianę jeszcze raz.':'I could not carry out the whole draft, so nothing was saved. Correct it or describe the change again.','I could not carry out the whole draft, so nothing was saved. Correct it or describe the change again.'),false,true,'warning')
   return
  }
  run.start()
  wait(true)
  const result=await commit(next)
  if(!result.ok||!result.plan){
   run.fail()
   if(!result.certain)add(localLabel(polish?'Nie mam potwierdzenia zapisu. Szkic czeka. Możesz zatwierdzić go ponownie, nic się nie powieli.':'I have no proof that this was saved. The draft is waiting. You can approve it again, nothing will be doubled.','I have no proof that this was saved. The draft is waiting. You can approve it again, nothing will be doubled.'),false,true,'warning')
  }else{
   const outcome=verify(p,proposal,result.plan)
   run.stored();run.settle(outcome.state)
   cloudTurns.current=recordSave(cloudTurns.current,proposal)
   const scheduledItem=proposal.items?.find(scheduled)
   if(scheduledItem)reveal(scheduledItem.date)
   planning.reset()
   setAlarms(proposal.items?.filter(i=>i.remind&&['Alarm','Medication'].includes(i.kind)).map(i=>i.id)||[])
   previousNote.current=proposal.memory&&!briefKey(proposal.memory)?proposal.memory:undefined
   // Only entries that ring from now on need a word about their delivery.
   const rings=proposal.items?.filter(i=>i.remind&&!p.items.some(old=>old.id===i.id&&old.remind&&old.time===i.time&&old.date===i.date&&old.repeat===i.repeat))||[]
   const delivery=deliveryOf(result,rings)
   const advice=reminderHelp(delivery==='push'||delivery==='email'?rings.filter(i=>['Alarm','Medication'].includes(i.kind)):rings,polish,native,/Android|iPhone|iPad/.test(navigator.userAgent),standalone,pushEnabled(),emailStatus)
   const words=(a:string,b:string)=>b==='Saved in Taskify.'&&!['pl-PL','en-GB'].includes(lang.code)&&uiLanguage==='en'?lang.saved:localLabel(polish?a:b,b)
   offer(undefined);question('');raise('')
   add(proposal.removeGroup&&outcome.state==='verified'&&outcome.met.length===1?(polish?'Grupa usunięta. Wpisy pozostały w Personal.':'Group removed. Entries kept in Personal.'):
    describe(outcome,{pl:polish,delivery:advice&&['open','native'].includes(delivery)?undefined:delivery,locale:lang.code,today,words}),false,true,outcome.state==='verified'?'saved':'warning')
   count({reply:true})
   if(advice)add(advice,false,true)
  }
  wait(false)
 }
 // This is the only entrance to the cloud conversation. The offline parser
 // below never sees a submitted turn in this mode, even after a provider error.
 async function submitCloud(input:string){
  if(cloudBusy.current)return
  cloudBusy.current=true
  wait(true)
  let pl=lang.code==='pl-PL'
  const t=(a:string,b:string)=>localLabel(pl?a:b,b)
  // Keep anything typed while the reply was on its way.
  const restore=(text:string)=>set(typed=>typed.trim()?typed:text)
  try{
   if(!cloudEnabled()&&!await enableChat(pl))return
   if(live.current!==p||!cloudEnabled())return
   // A fresh message sets the language of the reply. A name or a number does not.
   const spoken=preferred?undefined:messageLanguage(input,['pl','en'].includes(uiLanguage)?lang:language(uiLanguage))
   if(spoken){setLang(spoken);pl=spoken.code==='pl-PL'}
   set('');add(input,true,true);count({message:true})
   const current=proposal&&snapshot.current&&draftFits(proposal,snapshot.current,p)?proposal:undefined
   if(proposal&&!current){dismiss();add(t('Plan zmienił się w międzyczasie, więc poprzedni szkic jest nieaktualny.','The plan has changed since, so the earlier draft is out of date.'),false,true,'warning')}
   // Ids and notes reach the local server only, so a correction can find its entry.
   const draft=draftPayload(current,p)
   const popup=document.querySelector('.commandBoard .popup')
   const currentView=()=>document.querySelector('.commandBoard .popupTitle h2,.commandBoard .title h1')?.textContent||'Chat'
   const view=currentView()
   const data=await api('chat',{prompt:input,consent:true,history:historyLines(cloudTurns.current),selected:selectedDate,
    view,form:!!popup?.querySelector('form'),
    draft,rev:revision,plan:signed?undefined:p,language:preferred||'auto',pl})
   if(live.current!==p||!cloudEnabled()||!area.current)throw Error('Session changed')
   if(data.invalid){
    add([data.hint,t('Niczego nie zmieniłem. Możesz poprawić wiadomość i wysłać ją ponownie.','Nothing has changed. Edit the message and send it again.')].filter(Boolean).join(' '),false,true,'warning')
    restore(input);return
   }
   const result=data as Reply&ChatReply&{views?:Action[],view?:Action,screen?:boolean}
   if(editing){
    add(t('Najpierw zakończ edycję szkicu.','Finish editing the draft first.'),false,true)
    restore(input);return
   }
   const views=result.views||(result.view?[result.view]:[])
   let text=result.text,settled:ReturnType<typeof settleReply>|undefined
   if(result.screen||result.cancel&&popup?.querySelector('form')&&!views.length&&!result.change){
    if(view!==currentView()||popup!==document.querySelector('.commandBoard .popup'))throw Error('View changed')
    // A screen action may only use the user's literal command, never model text.
    text=screenCommand(input,screenIndex.current,operate)||t('Podaj nazwę przycisku lub napisz „pokaż przyciski”.','Use the button name or say “show buttons”.')
   }else{
    // Settings keep an open form intact. Leaving it needs a decision first, so nothing runs by halves.
    if(views.some(v=>!['theme','language','menu','play'].includes(v.mode))&&document.querySelector('.commandBoard .popup form.fields,.commandBoard .popup form.stack')){
     add(t('Zapisz lub anuluj otwarty formularz. Niczego jeszcze nie zmieniłem.','Submit or cancel the open form first. Nothing has changed yet.'),false,true)
     restore(input);return
    }
    // Check an undo first. If it cannot run, no other step of the message runs either.
    const blocked=views.some(v=>v.mode==='undo')&&!canUndo()
    if(!blocked)for(const action of views){
     if(action.mode!=='play'){control(action);continue}
     minimise(false)
     // Let a closing module leave first, so the walk uses the final layout.
     window.setTimeout(()=>play.start.current(action.target as Parameters<typeof play.start.current>[0]),80)
    }
    if(blocked)text=t('Nie ma zapisanej zmiany, którą można teraz cofnąć.','There is no saved change to undo now.')
    settled=settleReply(current,blocked?{...result,text,said:text}:result,pl)
    if(settled.replaces)dismiss()
    if(settled.replaces&&settled.change){present({...result,text:localLines(settled.shown),change:settled.change},pl,spoken||lang);raise(settled.question)}
    else add(localLines(settled.shown)||t('Gotowe.','Done.'),false,true)
   }
   // Titles, amounts and lists written by the app stay out of the history.
   if(settled)cloudTurns.current=recordTurn(cloudTurns.current,input,settled)
   else add(text,false,true)
   count({reply:true})
  }catch{
   restore(input)
   add(t('Nie udało się odebrać odpowiedzi GPT-OSS. Sprawdź połączenie, limit i sesję. Wiadomość czeka na ponowienie.','GPT-OSS response unavailable. Check your connection, quota and session. Retry the message.'),false,true,'warning')
  }finally{cloudBusy.current=false;wait(false)}
 }
 async function run(value:string,shortcut=false){
  const input=value.trim().normalize('NFC');if(!input||busy||committing.current)return
  if(input.length>chatLimit){
   notify(localLabel(lang.code==='pl-PL'?'Wiadomość przekracza 16 000 znaków. Podziel ją na części.':'This message exceeds 16,000 characters. Please split it up.','This message exceeds 16,000 characters. Please split it up.'))
   return
  }
  if(wantsCloud()){
   if(shortcut&&exact(input,lang.cancel)){cloudTurns.current=recordCancel(cloudTurns.current);dismiss();add(polish?'Nic nie zapisano.':'Nothing saved.',false,true);return}
   return submitCloud(input)
  }
  cloudTurns.current=[]
  const screen=!shortcut&&screenCommand(input,screenIndex.current,operate)
  if(screen){
   set('');add(input,true,true);add(screen,false,true);return
  }
  if(!shortcut&&/(?:nie (?:dziala|potrafisz|umiesz)|nie moge).*(?:kalendarz|nawigacj|sterowa)|(?:nawigacj\w*|sterowanie|kalendarz).*nie dziala/.test(clean(input))){
   set('');add(input,true,true)
   add('Spróbuj „pokaż w kalendarzu czwartek” lub „następny dzień”. W każdym widoku możesz napisać „pokaż przyciski”, a potem „kliknij” i numer z listy. Niczego nie zmieniłem.',false,true)
   return
  }
  if(editing&&!shortcut){
   notify(localLabel(polish?'Najpierw zakończ edycję szkicu.':'Finish editing your draft first.','Finish editing your draft first.'))
   return
  }
  const intent=clean(repairInput(input)).replace(/[.!? ]+$/,'')
  const current=planning.current
  const unfinished=!!current
  if(unfinished&&planning.stale(p)){dismiss();add(polish?'Plan się zmienił. Przygotujmy szkic ponownie.':'The plan changed. Please start a fresh draft.',false,true);return}
  const pendingTurn=untitled||missing||routine||reviewState||pick||dialog||follow||proposal||unfinished
  const askedView=!shortcut&&viewCommand(input,p,/^(?:nastepny|poprzedni|kolejny|next|previous)/.test(intent)?selectedDate:current?.story?.date||selectedDate)
  const isEntryForm=!!document.querySelector('.commandBoard .popup form.fields')
  if(isEntryForm&&!shortcut){
   set('');add(input,true,true)
   if(/^(?:zamknij|anuluj|close|cancel)/.test(intent))document.querySelector<HTMLButtonElement>('.commandBoard .popupTitle button')?.click()
   else add('Formularz jest otwarty. Napisz „ustaw pole Tytuł: …”, „pokaż przyciski”, „zapisz” lub „anuluj”.',false,true)
   return
  }
  if(askedView&&!askedView.ask){
   set('');add(input,true,true)
   const viewing=askedView.action.mode==='calendar'||askedView.action.target==='Calendar'
   if(viewing&&askedView.action.mode==='page'&&current?.story?.date)reveal(current.story.date)
   const note=viewing&&current?.story&&(!askedView.action.view||askedView.action.target===current.story.date)?(proposal?' Szkic jest widoczny osobno. Enter w pustym polu zapisuje, Esc anuluje.':' Szkic nie jest zapisany. '+current.text.split('\n').at(-1)):''
   add(askedView.text+note,false,true)
   control(askedView.action);return
  }
  if(!shortcut&&current?.story&&/^(?:nie widze|gdzie jest|czemu nie|dlaczego nie|co z |nie ma)/.test(intent)){
   set('');add(input,true,true);if(proposal&&current.story.date)control({mode:'calendar',target:current.story.date,view:'Day'});add(proposal?'To nadal szkic. Sprawdź wpisy i naciśnij Enter w pustym polu, żeby je zapisać.':'Jeszcze nic nie zapisałem. '+current.text.split('\n').at(-1),false,true);return
  }
  if(!shortcut&&pendingTurn&&(abandon(intent)||follow&&noDeadline(intent)||unfinished&&!proposal&&/^(?:stop|nie|no|cancel)$/.test(intent))){
   dismiss();showMenu(false);set('');add(input,true,true)
   add(localLabel(polish||/^(?:odpusc|anuluj|nie|bez|daruj)/.test(intent)?'Odkładam szkic. Niczego nie zapisałem.':'Draft discarded. Nothing was saved.','Draft discarded. Nothing was saved.'),false,true)
   return
  }
  if((proposal?.removeDay||proposal?.removeGroup)&&!shortcut){
   set('');add(input,true,true)
   if(/^(?:anuluj|nie|cancel|no|stop)$/.test(intent)){dismiss();add(polish?'Nic nie usunąłem.':'Nothing removed.',false,true);return}
   if(proposal.removeGroup){add(polish?'Sprawdź nazwę grupy i wybierz „Usuń” lub „Anuluj”.':'Check the name and choose Remove or Cancel.',false,true);return}
   add(polish?'Sprawdź listę i kliknij „Usuń” lub „Anuluj”.':'Check the list and click Remove or Cancel.',false,true);return
  }
  const preview=previewRequest(intent)&&!/^((otworz|pokaz) (mi )?(kalendarz|plan)|open (my )?(calendar|planner))$/.test(intent)
  const navigate=!shortcut&&!preview&&pendingTurn?guide(input,p):undefined
  if(navigate&&!navigate.ask&&['page','group','theme','panel'].includes(navigate.action.mode)){
   set('');add(input,true,true);add(navigate.text,false,true);control(navigate.action);return
  }
  if(untitled&&!shortcut&&!switchSubject(intent)){
   if(/^(?:nie|no|stop|cancel|anuluj)$/.test(intent)){dismiss();set('');add(tr('Draft discarded. Nothing was saved.'),false,true);return}
   const name=input.replace(/^(?:pod tytu[łl]em|o nazwie|tytu[łl]|titled|called|named)[: ]+/iu,'')
   if(!name||name.length>130||sensitiveText(name)||/^(?:tak|yes|save|zapisz|ok|dodaj|add|usun|delete|przenies|move)\b/.test(intent)||input.includes('?')){
    set('');add(input,true,true);add(polish?'Podaj sam tytuł albo napisz „odpuść”.':'Give just the title or say “cancel”.',false,true);return
   }
   setUntitled('');setRestart(untitled+(polish?', pod tytułem ':', titled ')+name);return
  }
  if(!shortcut&&unfinished&&current&&preview&&(current.agenda||proposal)){
   const info=current.agenda
   const outline=info&&!proposal?[...info.tasks.map(i=>i.date+' · '+i.name),...info.deadlines.map(d=>d.name+' · '+d.dates.join(' / '))].join('\n')+'\n':''
   set('');add(input,true,true);add(outline+current.text,false,true);return
  }
  if(!shortcut&&pendingTurn&&!preview&&(switchSubject(intent)||afterTopicSwitch(input)||follow&&!/\d/.test(intent)&&!/^(?:jutro|pojutrze|dzis|tomorrow|today|w |we |on |nie$|no$|rano|wieczorem)/.test(intent))){
   dismiss();localTurns.current=[];previousNote.current=undefined;calendar.current=undefined;entity.current=undefined;recallThread.current=undefined
   setRestart(input);return
  }
  if(input.length>900&&pendingTurn&&!current?.story&&!planning.current?.pending&&!planning.current?.agenda){
   notify(localLabel(lang.code==='pl-PL'?'Zakończ szkic lub go anuluj, aby wysłać nowy długi plan.':'Finish or cancel the draft before sending a new long plan.','Finish or cancel the draft before sending a new long plan.'))
   return
  }
  const nextTopic=pendingTurn||shortcut?undefined:afterTopicSwitch(input)
  if(nextTopic){
   recallThread.current=undefined;entity.current=undefined;relativeChoice.current=undefined
   previousNote.current=undefined;calendar.current=undefined;localTurns.current=[]
   invitation.current=undefined;setHelpOffer(undefined)
   log(prev=>({earlier:[],messages:prev.messages.map(m=>({...m,omit:true}))}))
  }
  const phrase=pendingTurn?input:conversationalPhrase(nextTopic??input)
  const q=missing||routine||reviewState||pick||dialog||follow?input:repairInput(conversationalInput(phrase))
  const clarification=relativeChoice.current
  relativeChoice.current=undefined
  if(!shortcut){
   set('')
   area.current?.focus({preventScroll:true})
  }
  setDayOpen(false)
  showMenu(false);puzzle(false);react(undefined)
  const invitationNow=invitation.current
  if(invitationNow){
   invitation.current=undefined
   suggest(undefined)
   const reply=clean(q).replace(/[.!?]$/,'')
   const accept=/^(tak|tak,? pomoz|yes|yes,? help|ok)$/.test(reply)
   if(accept||/^(nie|nie teraz|no|not now)$/.test(reply)){
    const {pl,plan,when}=invitationNow
    add(input,true,true)
    const now=new Date()
    if(p!==plan||dateKey(now)!==dateKey(when)||!offerAllowed(p,now)){
     add(localLabel(pl?'Sytuacja się zmieniła. Sprawdź plan ponownie.':'Things changed. Please check the plan again.','Things changed. Please check the plan again.'),false,true)
     return
    }
    const outreach=feedbackFor(p,when,accept)
    if(accept){
     const result=guidance(p,now,pl)
     if(result.change&&outreach)result.change={...result.change,outreach}
     present(result,pl)
    }else{
     if(outreach){
      wait(true)
      try{if(!await change({...p,outreach}))return}finally{wait(false)}
     }
     add(localLabel(pl?'Jasne. Dzisiaj już nie zapytam.':'Sure. I won’t ask again today.','Sure. I won’t ask again today.'),false,true)
    }
    return
   }
  }
  const confirm=!!proposal&&(exact(q,lang.save)||/^(tak|ok|yes|save|zapisz|zatwierdz|zatwierdź|apply)[.!]?$/i.test(q))
  const cancel=exact(q,lang.cancel)
  const locale=confirm||cancel?lang:detectLanguage(q,preferred||lang.code)
  setLang(locale)
  if(!pendingTurn&&!shortcut&&/^(?:dodaj zadanie|add (?:a )?task) (?:dzis(?:iaj)?|jutro|pojutrze|today|tomorrow) (?:o |at )?\d\d?(?:[:.]\d\d)?(?: ?[ap]m)?$/.test(intent)){
   const polishTitle=intent.startsWith('dodaj')
   add(input,true,true);setUntitled(q.replace(/[.!?]+$/,''))
   present({text:polishTitle?'Mam dzień i godzinę. Jak nazwać zadanie?':'I have the day and time. What should I call the task?'},polishTitle);return
  }
  const list=current?.list
  const pendingPlan=current?.pending
  const agenda=current?.agenda
  if(!missing&&!dialog&&!follow&&!pick&&!routine&&!reviewState&&!editing&&!shortcut&&!confirm&&!cancel&&(!proposal||unfinished)){
   const explicit=explicitEntry(input,p)
   const combined=!explicit&&!pendingTurn&&!support?bundle(input,p):undefined
   if(combined?.view)control(combined.view)
   let result:ReturnType<typeof planningTurn>=explicit??combined?.reply??planningTurn(input,p,new Date(),pulse,nextTopic?undefined:pendingPlan,nextTopic?undefined:agenda,nextTopic?undefined:list,nextTopic?undefined:current?.story)
   // Explicitly enabled models may interpret an unrecognised plan before
   // a single-topic handler guesses a purchase, reminder or ordinary chat.
   const route=local?'local':undefined
   // An empty day outline is a failed parse, not a resolved intent. A local
   // model may try the whole request only when the privacy checks allow it.
   const emptyOutline=route==='local'&&result?.story?.steps.length===0&&!result.change
   if((!result||emptyOutline)&&!pendingTurn&&!support&&route&&needsInterpretation(input)){
    planning.begin();wait(true)
    try{
     const data=await api(route,{interpret:true,prompt:input,consent:true,rev:revision,
      ...(local?{model:local,plan:signed?undefined:empty()}:{})})
     if(live.current!==p||localStorage.ollama!==local)throw Error('Changed plan')
     result=interpretPlan(input,data,p,new Date(),pulse)
    }catch{
     planning.reset()
     const pl=locale.code==='pl-PL'||/\b(?:jutro|dzis|musze|pomoz|moge)\b/.test(intent)
     result??={pl,text:pl?'Nie udało mi się sprawdzić wszystkich zadań i godzin. Podaj proszę zadania przy dniach, np. „jutro 9–12 szkic, pojutrze 16–18 montaż”. Niczego nie zapisałem.':'I could not verify every task and time. Could you group them by day, for example “tomorrow 9–12 sketch, the next day 16–18 editing”? Nothing was saved.'}
    }finally{wait(false)}
   }
   if(result?.collision&&result.story)result=reviewConflict(result.story,p)
   if(result){
    planning.receive(result,p)
    setSupport(undefined);recallThread.current=undefined;calendar.current=undefined;entity.current=undefined
    previousNote.current=undefined;localTurns.current=[]
    add(input,true,true);present(result,result.pl);return
   }
   if(unfinished&&current&&!proposal&&!nextTopic){
    add(input,true,true)
    add((current.pl?'Mam nadal Twój szkic. Możesz poprosić o podgląd albo napisać „odpuść”. ':'I still have your draft. Ask for a preview or say “cancel”. ')+current.text,false,true)
    return
   }
   if(input.length>900){
    const polishInput=locale.code==='pl-PL'||/\b(?:chce|prosze|jutro|musze|moge|zaplanuj)\b/.test(clean(input))
    add(input,true,true);present({text:polishInput?'Nie potrafię jeszcze bezpiecznie rozdzielić wszystkich spraw. Które zadania są na jutro, a które na kolejne dni?':'I could not reliably separate all the details. Which tasks are for tomorrow and which are for later days?'},polishInput);return
   }
  }
  if(!confirm&&!preview&&current&&!proposal)planning.reset()
  const pendingWord=term.current
  term.current=undefined
  if(!pendingTurn&&!shortcut&&!support){
   const reply=glossary(input,p,pendingWord)??projectContext(input,p)??catchUp(q,p)
   if(reply){term.current=reply.term;add(input,true,true);present(reply,reply.pl);return}
   if(/^(?:super|ekstra|swietnie|fajnie|brzmi dobrze|great|awesome|nice)$/.test(intent)){
    const pol=!/^(great|awesome|nice)$/.test(intent)
    add(input,true,true);present({text:pol?'Cieszę się! Co teraz zrobimy?':'Great! What’s next?'},pol);return
   }
   if(/^jak sie (?:anzywasz|nazywasz|nazywas)$/.test(intent)){
    add(input,true,true);present({text:'Jestem Tasky, Twój asystent w Taskify.'},true);return
   }
  }
  const lastRecall=recallThread.current
  const personalRecall=!proposal&&!missing&&!dialog&&!follow&&!pick&&!routine&&!reviewState&&!editing&&!shortcut&&(
   (clarification?clarifyRelative(phrase,p,clarification):undefined)??outreachTurn(phrase,p)??dayReview(phrase,p,new Date(),pulse)??
   factTurn(phrase,p,lastRecall)??lifeChange(phrase,p)??lifeTurn(phrase,p,lastRecall))
  recallThread.current=undefined
  const freeChat=local&&support?.mode==='listen'&&!support.private&&!sensitiveText(q)&&!/^(?:stop|nie teraz|not now|anuluj|cancel|nie|no)[.!]?$/i.test(q)
  const leaveSupport=support&&(nextTopic||freeChat||personalRecall||/^(?:zmienmy temat|nowy temat|new topic)/.test(clean(q))||timelineTurn(input,p)||/^(?:dodaj|ustaw|przypomnij|zaplanuj|zapamietaj|zapomnij|co (?:wiesz|pamietasz|mam|mnie czeka)|co laczy|kto |przeplanuj|wypadlo mi|nie mam czasu|show |add |schedule )/.test(clean(q)))
  if(leaveSupport)setSupport(undefined)
  const lastEntity=entity.current
  entity.current=undefined
  const thread=calendar.current
  calendar.current=undefined
  const previous=previousNote.current
  previousNote.current=undefined
  if(missing&&shortcut){notify(missing.pl?'Najpierw podaj godzinę lub anuluj.':'Choose a time or cancel first.');return}
  if(!dialog&&!follow&&!pick&&!routine&&!reviewState&&(!support||leaveSupport)&&!editing&&!confirm&&!shortcut){
   if((proposal||missing)&&snapshot.current!==p){
    setMissing(undefined);suggest(undefined);offer(undefined)
    add(localLabel(polish?'Plan się zmienił. Powtórz proszę prośbę.':'Your plan changed. Please ask again.','Your plan changed. Please ask again.'),false,true,'warning');return
   }
   if(proposal?.memory&&proposal.memory===previous&&!proposal.items&&p.memory.includes(previous)){
    const correction=knowledge(input,p,previous)??followMemory(q,p,previous)
    if(correction){add(input,true,true);present(correction,correction.pl);return}
   }
   if(proposal?.items?.length&&explanation.current&&/^(dlaczego(?: tak)?|czemu(?: tak)?|why|why (?:this|that) plan)$/i.test(clean(q))){
    add(input,true,true)
    add(explanation.current,false,true);return
   }
   if(personalRecall){
    if('relativeChoice' in personalRecall)relativeChoice.current=personalRecall.relativeChoice as RelativeChoice
    recallThread.current='thread' in personalRecall?personalRecall.thread as RecallThread:undefined
    if('person' in personalRecall&&typeof personalRecall.person==='string')entity.current={kind:'person',name:personalRecall.person}
    add(input,true,true);present(personalRecall,personalRecall.pl);return
   }
   if(!proposal&&!missing&&/^(?:zmienmy temat|porozmawiajmy o czyms innym|nowy temat|new topic|let.s (?:change the subject|talk about something else))[.?!]?$/.test(clean(q))){
    localTurns.current=[]
    log(prev=>({earlier:[],messages:prev.messages.map(m=>({...m,omit:true}))}))
    const pl=/^(?:zmienmy|porozmawiajmy|nowy)/.test(clean(q))
    add(input,true,true);present({text:localLabel(pl?'Jasne. O czym teraz pogadamy?':'Sure. What’s on your mind?','Sure. What’s on your mind?')},pl);return
   }
   const remembered=!proposal&&!missing&&timelineTurn(input,p)
   if(remembered){add(input,true,true);present(remembered,remembered.pl);return}
   const interruption=!proposal&&!missing&&(constraints(q,p)??multiDay(q,p,new Date(),pulse)??disruption(q,p))
   if(interruption){add(input,true,true);present(interruption,interruption.pl);return}
   const turn=requestTurn(q,p,new Date(),proposal,missing)
   if(turn){puzzle(!!turn.missing);setMissing(turn.missing);add(input,true,true);present(turn,turn.pl);return}
  }
  if(!proposal&&!dialog&&!follow&&!pick&&!routine&&!reviewState&&(!support||leaveSupport)&&!editing){
   const smallTalk=social(q,p)
   if(smallTalk){
    setSupport(smallTalk.support);react(smallTalk.reaction);add(input,true,true);present(smallTalk,smallTalk.pl);return
   }
   const plan=focusPlan(q,p,new Date(),pulse)
   if(plan){add(input,true,true);present(plan,locale.code==='pl-PL'||/zaplanuj|uloz|rozloz|rozplanuj/.test(clean(q)));return}
   const answer=calendarTurn(q,p,thread)
   if(answer){calendar.current=answer.thread;add(input,true,true);present(answer,answer.pl);return}
   const link=relationTurn(q+(input.endsWith('?')&&!q.endsWith('?')?'?':''),p,lastEntity)
   if(link){
    entity.current=link.reference;previousNote.current=link.note
    add(input,true,true);present(link,link.pl);return
   }
   const memory=knowledge(q+(input.endsWith('?')&&!q.endsWith('?')?'?':''),p,previous)??followMemory(q,p,previous)
   if(memory){
    if('note' in memory&&typeof memory.note==='string'){
     previousNote.current=memory.note
     const key=topic(memory.note)
     if(!memory.change&&(key==='home-city'||key==='occupation'))recallThread.current={key,index:0,pl:memory.pl}
    }
    add(input,true,true);present(memory,memory.pl);return
   }
  }
  const cancelled=cancel||/^(anuluj|cancel|stop|nie|no)[.!]?$/i.test(q)
  if(!reviewState&&!dialog&&!follow&&!confirm&&!editing&&!routine&&(!support||/^(?:focus|skupienie) /.test(clean(q)))){
   if(pick&&snapshot.current!==p){
    setPick(undefined);suggest(undefined);add(pick.request.pl?'Plan się zmienił. Wybierz wpis ponownie.':'The plan changed. Choose the entry again.',false,true);return
   }
   const result=dialogue(q,p,pick,new Date(),proposal)
   if(result){
    puzzle(!!result.pick);add(input,true,true);setPick(result.pick);setSupport(undefined);present(result,result.pl)
    if(result.editor)editItem(result.editor)
    if(result.focus)focus(result.focus)
    return
   }
  }
  if(!reviewState&&!dialog&&!follow&&!confirm&&!editing&&!routine&&!proposal){
   const result=personal(leaveSupport?q:input,p,leaveSupport?undefined:support)
   react(result?.reaction??(result?.support?'listening':undefined))
   setSupport(result?.support)
   if(result){add(input,true,true);present(result,result.pl);return}
   if(support)suggest(undefined)
  }
  if(!reviewState&&!dialog&&!follow&&!confirm&&!editing){
   const response=routineTurn(input,p,routine)
   if(response){
    add(input,true,true);setRoutine(response.routine);present(response,response.pl);return
   }
  }
  if(reviewState&&cancelled){setReview(undefined);suggest(undefined);add(input,true,true);add(reviewState.pl?'Zostawiam plan bez zmian.':'No changes made.',false,true);return}
  if(!confirm&&!cancel&&!editing&&!dialog&&!follow){
   const search=!reviewState&&lookup(q)
   const response=review(q,p,reviewState)??progressCommand(q,p)
   if(search){
    add(input,true,true);wait(true)
    const hits=signed&&!sensitiveText(search.query)?await recallSimilar(search.query):[]
    if(live.current===p){
     previousNote.current=recalledNote(p,search.query,hits)
     add(recallAnswer(p,search,hits),false,true)
    }
    else add(search.pl?'Pamięć się zmieniła. Zapytaj ponownie.':'Memory changed. Please ask again.',false,true)
    wait(false);return
   }
   if(response){
    add(input,true,true);setReview(response.next);present(response,response.pl);return
   }
  }
  const command=guide(q,p)
  const yes=/^(tak|ok|yes|zrob to|do it|prosze|jasne|no dobra)[.!]?$/i.test(clean(q))
  if(invite&&!messages.length&&!helpOffer&&!proposal&&!dialog&&!follow&&yes){
   if(/dobra|tak|jasne|prosze/.test(clean(q)))setLang(language('pl-PL'))
   add(input,true,true);quickCheck();return
  }
  if(command||helpOffer&&(yes||/^(nie|no|anuluj|cancel)[.!]?$/i.test(q))){
   const chosen=command||helpOffer!
   add(input,true,true);setHelpOffer(command?.ask?command:undefined)
   suggest(command?.ask?(chosen.pl?['Tak','Nie']:['Yes','No']):undefined)
   if(!command&&!yes){add(chosen.pl?'Zostawiam to Tobie.':'You can do it yourself later.',false,true);return}
   add(command?.text||(chosen.pl?'Dobrze.':'Of course.'),false,true)
   if(!command?.ask){
    if(chosen.action.mode==='check')quickCheck()
    else control(chosen.action)
   }
   return
  }
  setHelpOffer(undefined)
  const state=fatigue(q,locale)
  if(state==='low'){
   add(input,true,true);add(locale.ask,false,true);quickCheck();return
  }
  if(state==='fine'){showSurvey(false);showStep(false);setSession({day:today})}
  if(confirm&&editing){add(localLabel(polish?'Najpierw zakończ edycję szkicu.':'Finish editing your draft first.','Finish editing your draft first.'),false,true);return}
  showStep(false);showSurvey(false)
  const direct=!dialog&&!follow&&!confirm&&!cancel?billCommand(q,p)??workspaceCommand(q,p)??dayCommand(q,p,new Date(),pulse)??languageCommand(q,locale,p):null
  const privateTurn=!!support&&!leaveSupport||!!proposal?.grantHealth||!!direct||!!state||!!dialog||!!follow||sensitiveText(q)||memoryRequest(q)||requestsMemory(q)
  const pending=proposal?.memory&&briefKey(proposal.memory)?proposal.memory.split('\n').slice(1):[]
  const draftSource=pending.reduce((state,text)=>appendTurn(state,{me:true,text,omit:false}),nextTopic?emptyChat():chat)
  const planned=direct??decisionDraft(draftSource,q,p.memory)??(memoryRequest(q)?organise(q,p,new Date()):!shortcut&&!follow?organise(q,p,new Date(),dialog):null)
  const pl=dialog?.pl??planned?.dialog?.pl??(locale.code==='pl-PL'||!!follow&&polish||/\b(?:dodaj|zaplanuj|zapamietaj|ustaw|obudz|budzik|jutro|przesun|jednak|studiuje|wole|jestem|nazywam|pracuje|mam|wrocmy|wroc|usun|skasuj|mnie|pisz|krocej|denerwuje|pokazuj|za|irytuje|proponuj|odpowiadaj|czy|zostawic)\b/.test(clean(q+' '+(planned?.text||''))))
  setAlarms([])
  add(input,true,privateTurn||!!planned||!!local);count({message:true})
  if(!messages.length&&confirm){
   add(localLabel(polish?'Najpierw sprawdź propozycję.':'Review the draft before confirming.','Review the draft before confirming.'),false,true);return
  }
  if(confirm)return apply()
  if(memoryRequest(q)&&planned&&(dialog||proposal||follow)){
   add(planned.text,false,true)
   if(dialog||follow)add(lastQuestion,false,true)
   return
  }
  planning.reset()
  setEditing(false);offer(undefined);setDialog(undefined);question('');suggest(undefined)
  if(cancel||decline.test(clean(q))||/^(?:nie|no|cancel|anuluj|skip)[.!]?$/i.test(q)){
   if(proposal&&!editing&&snapshot.current===p){
    const next=recordChoice(p,proposal,false)
    if(next!==p){
     wait(true)
     try{
      const saved=await change(next)
      ask('')
      add(polish?(saved?'Szkic odrzucony. Uwzględnię tę decyzję w analizie.':'Szkic odrzucony. Nie udało się zapisać decyzji.'):
       (saved?'Draft declined. I’ll include that choice in your patterns.':'Draft declined. I could not save the choice.'),false,true)
      return
     }finally{wait(false)}
    }
   }
   ask('');add(polish||/^(nie|anuluj)/i.test(q)?'Nic nie zostało zapisane.':locale.code==='en-GB'?'No changes made.':'✓ '+primary(locale.cancel),false,true);return
  }
  setPolish(pl)
  if(proposal&&snapshot.current!==p&&!shortcut){
   ask('');add(localLabel(polish?'Plan się zmienił. Zapytaj ponownie, żebym mógł sprawdzić aktualne dane.':'Your plan has changed. Please ask again so I can check the latest details.','Your plan has changed. Please ask again so I can check the latest details.'),false,false,'warning');return
  }
  wait(true);let r:Reply|null=planned??(proposal&&!shortcut?revise(q,proposal,new Date(),p):null)
  try{
   const sensitive=privateTurn
   if(!r&&state==='fine')r={text:pl?'Dobrze, zostawmy obecne tempo.':locale.code==='en-GB'?'Let’s keep the current pace.':locale.intro,choices:help(locale).choices}
   const history=nextTopic?[]:chatHistory(chat,q)
   const offline=()=>talk(q,p,new Date(),shortcut?'':follow)
   if(!r&&!follow&&!sensitive)r=studyWindow(q,p)
   if(!r&&(shortcut||follow||sensitive||timedRequest(q)||!!local&&/^(?:dodaj|ustaw|add|create)\s/i.test(q)||/budzik|alarm|wake me|obudź|obudz|zarab|spent|wydal|wydał|income|\bearn\b|spending|afford|\bsta[ćc](?=\s|$)|zapamiętaj|remember|plan my day|zaplanuj dzień|zaplanuj nauk|plan study/i.test(q)))r=offline()
   if(!r&&!shortcut&&!sensitive&&local){
    try{
     const skip=withoutMemory(q)
     const context=skip?[]:goalHistory(p,lastRecall,q)??localTurns.current
     const result:Reply=await api('local',{prompt:q,history:context,consent:true,model:local,rev:revision,
      plan:signed?undefined:guestContext(p,q)})
     if(live.current!==p||localStorage.ollama!==local){
      add(localLabel(pl?'Plan lub model się zmienił. Zapytaj ponownie.':'The plan or model changed. Please ask again.','The plan or model changed. Please ask again.'),false,true,'warning')
      return
     }
     // A guest can withhold the whole calendar from the local server.
     if(result.change?.items&&overlaps(p,result.change.items)){
      add(localLabel(pl?'Ten termin jest już zajęty. Wybierz inną godzinę.':'That time is already booked. Please choose another time.','That time is already booked. Please choose another time.'),false,true,'warning')
      return
     }
     r=result
     if(!r.change&&!skip)localTurns.current=[...context,'User: '+q,'Tasky: '+r.text].slice(-10)
    }catch(error){
     if(error instanceof PlanConflict||live.current!==p||localStorage.ollama!==local){
      localTurns.current=[]
      add(localLabel(pl?'Dane się zmieniły. Odśwież stronę i zapytaj ponownie.':'Your data changed. Reload and ask again.','Your data changed. Reload and ask again.'),false,true,'warning')
      return
     }
     notify(localLabel(pl?'Nie udało się uzyskać poprawnej odpowiedzi modelu. Sprawdzam polecenia lokalne.':'No valid model response. Checking local commands.','No valid model response. Checking local commands.'))
    }
   }
   if(!r&&!shortcut&&!sensitive&&!local&&builtin&&localStorage.builtinAI==='yes'){
    try{r=await localAI(p,q,history)}catch{notify(localLabel(pl?'Model na urządzeniu nie odpowiedział. Sprawdzam polecenia lokalne.':'Device model could not finish. Checking local commands.','Device model could not finish. Checking local commands.'))}
   }
   r??=offline()
   if(!r){
    r=locale.code==='pl-PL'||pl?{text:'Nie jestem pewien, czy dobrze rozumiem. Możesz napisać to inaczej?'}:
     !preferred||locale.code==='en-GB'?{text:tr('I’m not sure I understood. Could you put that another way?')}:help(locale)
    puzzle(true)
   }
   if(r.dialog||r.follow)puzzle(true)
   explanation.current=r.explanation
   if(r.change){planSchema.parse(merge(p,r.change));offer(r.change);snapshot.current=p}
   ask(r.follow||'');setDialog(r.dialog);suggest(r.dialog?undefined:r.choices)
   if(r.follow||r.dialog||r.change)question(r.text)
   if(r.change?.memory||r.change?.topic||r.choices&&!r.dialog){
    setPolish(/^Czy |^Zostawi/.test(r.text)||pl)
    log(prev=>({...prev,messages:prev.messages.map((m,i)=>i===prev.messages.length-1?{...m,omit:true}:m)}))
   }
   add(r.text,false,!!local||privateTurn||!!planned||!!r.dialog||!!r.follow||!!r.change?.memory||!!r.change?.topic);count({reply:true})
  }catch{add(localLabel(pl?'Nie udało się sprawdzić danych. Niczego nie zapisałem. Spróbuj podać krótszy tytuł i godzinę, np. 08:15.':'I could not validate the details. Nothing has been saved. Try a shorter title and a time such as 08:15.','I could not validate the details. Nothing has been saved. Try a shorter title and a time such as 08:15.'),false,false,'warning')}
  finally{wait(false)}
 }
 async function mic(){
  const R=window.SpeechRecognition||window.webkitSpeechRecognition
  if(!R){notify(localLabel(pl?'Ta przeglądarka nie obsługuje dyktowania. Możesz użyć mikrofonu na klawiaturze.':'Voice input is unavailable in this browser. You can use keyboard dictation.','Voice input is unavailable in this browser. You can use keyboard dictation.'));return}
  if(!await confirmAction(localLabel(pl?'Przeglądarka może wysłać nagranie do swojego dostawcy. Włączyć dyktowanie?':'Voice recognition may send audio to your browser provider. Start dictation?','Voice recognition may send audio to your browser provider. Start dictation?'),localLabel(pl?'Dyktuj':'Start dictation','Start dictation'),localLabel(pl?'Anuluj':'Cancel','Cancel')))return
  const recognition=new R();recognition.lang=preferred||lang.code;recognition.onresult=(e:any)=>set(e.results[0][0].transcript)
  recognition.onend=()=>listen(false);recognition.onerror=()=>notify(localLabel(pl?'Dyktowanie jest niedostępne. Sprawdź uprawnienia mikrofonu.':'Dictation unavailable. Check microphone permissions.','Dictation unavailable. Check microphone permissions.'))
  try{recognition.start();listen(true)}catch{listen(false);recognition.onerror()}
 }
 const layout=layoutOf(p)
 const pl=lang.code==='pl-PL'
 const international=!pl&&lang.code!=='en-GB'
 const translatedPreset=(icon:typeof CalendarDays)=>international?tr(icon===CalendarDays?'Today':icon===Clock3?'Tomorrow':'Week'):tr(icon===CalendarDays?'Plan my day':icon===Clock3?'What’s next?':icon===Wallet?'Review spending':'Week')
 const presets:readonly (readonly [string,typeof CalendarDays])[]=international?
  [[primary(lang.today),CalendarDays],[primary(lang.tomorrow),Clock3],[primary(lang.week),LayoutDashboard]]:
  pl?[['Zaplanuj dzień',CalendarDays],['Co dalej?',Clock3],['Moje finanse',Wallet]]:
  [['Plan my day',CalendarDays],['What’s next?',Clock3],['Review spending',Wallet]]
 function focusNext(){
  const next=suggestTask(p,new Date(),pulse)
  showMenu(false);focus(next.minutes||pace(pulse),next.minutes?next.item:undefined)
 }
 function clearChat(){
  if(editing||busy){notify(localLabel(polish?'Najpierw zakończ edycję szkicu.':'Finish editing your draft first.','Finish editing your draft first.'));return}
  cloudTurns.current=[]
  dismiss();term.current=undefined;setRestart('')
  recallThread.current=undefined
  relativeChoice.current=undefined
  invitation.current=undefined
  localTurns.current=[]
  entity.current=undefined
  calendar.current=undefined
  previousNote.current=undefined
  setMissing(undefined);setReview(undefined);setRoutine(undefined);setSupport(undefined);setPick(undefined)
  setHelpOffer(undefined)
  showMenu(false);showSurvey(false);showStep(false);setEditing(false);log(emptyChat());setAlarms([]);set('');setDayOpen(false);suggest(undefined)
  notify(localLabel(pl?'Czat wyczyszczony. Zapisane notatki i plany pozostały bez zmian.':'Chat cleared. Saved notes and plans are unchanged.','Chat cleared. Saved notes and plans are unchanged.'))
 }
 function dismiss(){
  planning.reset();setUntitled('');term.current=undefined;explanation.current=undefined;suggest(undefined);setHelpOffer(undefined);invitation.current=undefined
  setMissing(undefined)
  setReview(undefined);setRoutine(undefined);setSupport(undefined);setPick(undefined)
  setEditing(false);setDialog(undefined);question('');raise('');ask('');offer(undefined)
 }
 const openDraft=!!(untitled||planning.current?.story||planning.current?.list||planning.current?.pending||planning.current?.agenda||missing||routine||reviewState||dialog||follow||proposal)
 const choices=dialog?nextQuestion(dialog).choices:suggestions
 const checkIn=survey?<CheckIn lang={lang} signed={signed} busy={busy} apply={submitCheck} skip={()=>void submitCheck()}/>:
  step&&pulse?<NextStep p={p} pulse={pulse} focus={focus} pl={pl} reset={forget}/>:null
 const collapsed=compact&&minimised
 const play=usePlay(stage,active&&!dayOpen&&!interrupted&&!collapsed,showMenu)
 const toggleMenu=()=>{setDayOpen(false);showMenu(!menu)}
 return <section data-tasky-pending={!!(openDraft||prompt||busy||listening||editing||survey||step||pick||helpOffer)} ref={stage} className={'taskyStage'+(compact?' companion':'')+(collapsed?' minimised':'')+(dayOpen?' showDay':'')+(active?'':' hide')} aria-label="Tasky">
  <div className="taskyTrack">
   <div className="chatPane" inert={dayOpen} aria-hidden={dayOpen}>
    <div className="taskyAvatar"><Teddy mood={mood} active={active&&!dayOpen&&!interrupted} playing={play.playing}/>
     <button type="button" title={tr(compact?collapsed?'Show chat':'Minimise chat':'Tasky options')} className="tapTeddy" aria-label={tr(compact?collapsed?'Show chat':'Minimise chat':'Tasky shortcuts')} aria-expanded={compact?!collapsed:menu} onClick={compact?()=>{showMenu(false);minimise(!collapsed)}:toggleMenu}/>
    </div>
    {menu&&<div className="taskyMenu" role="group" aria-label={tr("Tasky options")}>
     <button onClick={focusNext}><Timer/>{localLabel(pl?'Skupienie':'Focus','Focus')}</button>
     <button onClick={quickCheck}><Heart/>{localLabel(pl?'Samopoczucie':'Check in','Check in')}</button>
     {pulse&&<button onClick={forget}>{localLabel(pl?'Zakończ sugestie':'End suggestions','End suggestions')}</button>}
     <PlayMenu pick={action=>{showMenu(false);play.start.current(action)}}/>
     <button onClick={()=>{showMenu(false);customise()}}><SlidersHorizontal/>{localLabel(pl?'Dostosuj menu':'Customise workspace','Customise workspace')}</button>
     <label>{localLabel(pl?'Język Tasky’ego':'Tasky language','Tasky language')}
      <select aria-label={tr("Tasky language")} value={preferred} onChange={e=>{const code=e.target.value;localStorage.taskyLanguage=code;prefer(code);setLang(language(code||navigator.language))}}>
       <option value="">Auto</option>{languages.map(l=><option key={l.code} value={l.code}>{l.name}</option>)}
      </select>
     </label>
     {messages.length>0&&<button className="newChat" disabled={busy} onClick={clearChat}><Eraser/>{localLabel(pl?'Wyczyść rozmowę':'Clear chat','Clear chat')}</button>}
    </div>}
    {!messages.length&&!compact&&<div className="welcome">
     {!checkIn&&<h1 dir="auto">{uiLanguage==='pl'?'Cześć!':greeting}</h1>}
     {checkIn||(!openDraft&&<Briefing invite={invite} p={p} run={v=>run(v,true)} focus={focus} pulse={pulse} check={quickCheck} pl={pl}/>)}
     {!checkIn&&(openDraft?<div className="resume">
      <button className="soft" onClick={()=>add(lastQuestion||(polish?'Sprawdź szkic.':'Review your draft.'),false,true)}>
       {localLabel(polish?'Wróć do planowania':'Continue planning','Continue planning')}
      </button>
      <button className="link" onClick={dismiss}>{localLabel(polish?'Odrzuć szkic':'Discard draft','Discard draft')}</button>
     </div>:nextPlan?<button className="nextPlan" onClick={()=>openGroup(nextPlan.task.group)}>
       <small>{nextPlan.title} · {formatDay(nextPlan.task.date)}</small>
       <span>{nextPlan.task.title}</span>
      </button>:null)}
    </div>}
    {(messages.length>0||compact)&&<div className="thread" ref={scroll} role="log" aria-label={tr("Tasky conversation")} aria-live="polite">
     <div className="transcript">
      {messages.map((m,i)=>compact&&m.me?null:m.me
       ?<div dir="auto" className="myMessage" key={i}>{m.text}</div>
       :<div className="taskyMessage" key={i}><ReplyOrb phase={m===last?phase:'idle'}/><div dir="auto">{m.text}</div></div>)}
      {checkIn}
      {alarms.length>0&&p.items.filter(i=>alarms.includes(i.id)).map(i=><PhoneAlarm key={i.id+i.date+i.time+i.repeat} item={i} pl={polish}/>)}
      {busy&&<div className="taskyMessage pending"><ReplyOrb phase="thinking"/>{pl?(proposal?'Zapisuję plan…':'Sprawdzam plan…'):proposal?'Saving your plan…':'Checking your plan…'}</div>}
      {(untitled||follow||planning.current?.story||planning.current?.list||planning.current?.pending||planning.current?.agenda)&&!proposal&&!busy&&<button className="link" onClick={()=>run(polish?'Odpuść szkic':'Discard draft')}>{tr('Discard draft')}</button>}
      {missing&&<button className="link" onClick={()=>run(missing.pl?'Anuluj':'Cancel')}>{missing.pl?'Anuluj':'Cancel'}</button>}
      {pick&&<button className="link" onClick={()=>run(pick.request.pl?'Anuluj':'Cancel')}>{pick.request.pl?'Anuluj':'Cancel'}</button>}
      {routine&&<button className="link" onClick={()=>run(routine.pl?'Anuluj':'Cancel')}>{routine.pl?'Anuluj':'Cancel'}</button>}
      {reviewState&&<button className="link" onClick={()=>run(reviewState.pl?'Anuluj':'Cancel')}>{reviewState.pl?'Anuluj':'Cancel'}</button>}
      {(dialog||suggestions)&&!busy&&<div className="replyOptions">
       {choices?.map(choice=><button key={choice} className="soft" onClick={()=>run(choice)}>{choice}</button>)}
       {dialog&&dialog.stage!=='offer'&&<button className="link" onClick={()=>run(dialog.pl?'Anuluj':'Cancel',true)}>{dialog.pl?'Anuluj':'Cancel'}</button>}
      </div>}
      {proposal&&<div className="preview">
       <b>{(proposal.memory||proposal.facts||proposal.topic)&&!proposal.items?(localLabel(polish?'Pamięć Tasky':'Tasky memory','Tasky memory')):localLabel(polish?'Sprawdź propozycję':international?primary(lang.save)+'?':'Review changes','Review changes')}</b>
       {proposal.layout&&<LayoutPreview p={p} draft={proposal}/>}
       {proposal.removeGroup&&<p>{polish?'Usuń grupę':'Remove group'} · {proposal.removeGroup} → Personal</p>}
       {proposal.removeDay&&p.items.filter(i=>proposal.removeDay!.ids.includes(i.id)).map(i=><p key={i.id}>{dayLines([i],polish,true)}</p>)}
       {(proposal.remove||proposal.removals)&&p.items.filter(i=>i.id===proposal.remove||proposal.removals?.includes(i.id)).map(i=><p key={i.id}>{localLabel(polish?'Usuń':'Remove','Remove')} · {i.title} · {i.group} · {i.date} {i.time}</p>)}
       {proposal.facts?.map(note=><React.Fragment key={note}>
        {replacedNotes(p,note).map(old=><p key={old}>{localLabel(polish?'Zastąp':'Replace','Replace')} · {old}</p>)}
        <p>{note}</p>
       </React.Fragment>)}
       {proposal.memory&&replacedNotes(p,proposal.memory).filter(n=>n!==proposal.forget).map((n,k)=><p key={k}>{localLabel(polish?'Zastąp':'Replace','Replace')} · {n}</p>)}
       {proposal.forget&&<p>{proposal.memory?(localLabel(polish?'Zastąp':'Replace','Replace')):localLabel(polish?'Zapomnij':'Forget','Forget')} · {proposal.forget}</p>}
       {proposal.rename&&<p>{proposal.rename.from} → {proposal.rename.to}</p>}
       {proposal.topic&&<p>{proposal.topic}</p>}
       {proposal.project&&<p>{proposal.project.title} · {proposal.project.due}</p>}
       {proposal.projectDue&&<p>{proposal.projectDue.title} · {proposal.projectDue.due}</p>}
       {proposal.items?.some(i=>i.private)&&<small>{localLabel(polish?'Prywatna rutyna. Bez udostępniania w kalendarzu i kontekście AI.':'Private routine. Excluded from calendar sharing and AI context.','Private routine. Excluded from calendar sharing and AI context.')}</small>}
       {!proposal.project&&!proposal.layout&&proposal.groups?.map(g=><p key={g}>{localLabel(polish?'Grupa':'Group','Group')} · {g}</p>)}{proposal.memory&&<p>{proposal.memory}</p>}{proposal.budget&&Object.entries(proposal.budget).map(([k,v])=><p key={k}>{budgetLabel(k,polish)} · {gbp(v)}</p>)}
       {native&&proposal.items?.some(i=>i.remind&&i.kind!=='Alarm')&&<label className="switch">{localLabel(polish?'Poproś o dzwoniący budzik na telefonie':'Request a ringing phone alarm','Request a ringing phone alarm')}
        <input type="checkbox" disabled={editing||busy} checked={proposal.items.some(i=>i.ring)} onChange={e=>offer({...proposal,items:proposal.items?.map(i=>i.remind&&i.kind!=='Alarm'?{...i,ring:e.target.checked?true:undefined}:i)})}/></label>}
       {!!proposal.items?.length&&<Drafts p={p} items={proposal.items} update={items=>offer({...proposal,items,memory:proposal.memory&&items.some((i,k)=>i.duration!==proposal.items![k].duration||i.title!==proposal.items![k].title)?undefined:proposal.memory})} lang={lang} busy={busy} onEditing={setEditing}/>}
       {openQuestion&&<small className="openQuestion">{openQuestion}</small>}
       <div className="line">
        <button className="white" disabled={busy||editing} onClick={apply}><Check/> {(proposal.removeDay||proposal.removeGroup)?(polish?'Usuń':'Remove'):(proposal.memory||proposal.facts||proposal.topic)&&!proposal.items?(localLabel(polish?'Zapamiętaj':'Remember','Remember')):lang.code==='en-GB'?tr('Save plan'):localLabel(primary(lang.save),'Save')}</button>
        <button className="soft" disabled={busy} onClick={()=>run(primary(lang.cancel),true)}>{localLabel(primary(lang.cancel),'Cancel')}</button>
       </div>
      </div>}
     </div>
    </div>}
   </div>
   <div className="composerWrap" ref={bar}>
    {!compact&&<Ribbon/>}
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
       <button className="memoryButton" type="button" aria-label={tr("Tasky memory")} title={tr("View and edit Tasky memory")} onClick={openMemory}>
        <BrainCircuit/><span>{tr('Memory')}</span>{!!memorySize&&<b>{memorySize}</b>}
       </button>
       <button type="button" className="menuButton" title={tr("Tasky options")} aria-label={tr("Tasky options")} aria-expanded={menu} onClick={toggleMenu}><Ellipsis/></button>
      </div>
     </div>
     <form className="ask" onSubmit={e=>{e.preventDefault();void run(prompt)}}>
      <textarea ref={area} aria-label={tr("Ask Tasky")} rows={1} value={prompt}
       onFocus={()=>setDayOpen(false)} onClick={()=>setDayOpen(false)}
       onChange={e=>set(e.target.value)}
       onKeyDown={e=>{
        if(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return
        if(e.key==='Escape'&&openDraft&&!menu&&!editing&&!busy&&!e.repeat){
         e.preventDefault();e.stopPropagation()
         if(proposal)void run(primary(lang.cancel),true)
         else void run(polish?'Anuluj':'Cancel')
         return
        }
        if(e.key==='Enter'){
         e.preventDefault()
         if(e.repeat||busy||editing||committing.current)return
         if(prompt.trim())void run(prompt)
         else if(proposal){
          if(proposal.removeGroup||proposal.removeDay||proposal.remove||proposal.removals||proposal.forget||proposal.learn===false||proposal.history===false||proposal.grantHealth){
           add(polish?'Sprawdź zmianę i zatwierdź ją przyciskiem.':'Review the change and use the confirmation button.',false,true)
          }else void apply()
         }else if(planning.current?.story?.review)void run('Pokaż szkic')
        }
       }}
       placeholder={tr('Ask Tasky to plan, remind or organise…')} />
     <div className="quickActions">
      <button type="button" className="toggleDay" aria-expanded={dayOpen} aria-controls="dayOverview"
       aria-label={tr(dayOpen?'Back to chat':'Show today’s plan')} onClick={()=>setDayOpen(!dayOpen)}>
       <LayoutDashboard/><span>{tr(dayOpen?'Chat':'Today')}</span><ChevronUp className="direction"/>
      </button>
      <div className="presets">{presets.filter(([,Icon])=>Icon!==Wallet||layout.sections.includes('Finance')).map(([label,Icon])=>
       <button type="button" key={label} title={translatedPreset(Icon)} disabled={busy} onClick={()=>run(label,true)}><Icon/><span>{translatedPreset(Icon)}</span></button>
      )}</div>
      <div className="voiceSend">
      <button className="icon" aria-label={tr("Dictate message")} title={tr("Dictate message")} type="button"
       onClick={()=>{setDayOpen(false);mic()}}>{listening?<AudioLines/>:<Mic/>}</button>
      <button type="submit" className="send" disabled={busy||!prompt.trim()} aria-label={tr("Send message")}><ArrowUp/></button>
      </div>
     </div>
     </form>
    </div>
   </div>
   <section className="daySheet" id="dayOverview" aria-label={tr("Today’s plan")} inert={!dayOpen} aria-hidden={!dayOpen}>
    <div className="dayHeading"><h1>{tr('Today')}</h1><span>{date}</span></div>
    {children}
   </section>
  </div>
 </section>
}
