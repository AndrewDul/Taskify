import {assign,initialTransition,setup,transition} from 'xstate'
import type {planningTurn} from './planning-turn.ts'
import type {Plan} from './planner.ts'

type Turn=NonNullable<ReturnType<typeof planningTurn>>
type Draft={turn:Turn,source:Plan}
type Event={type:'interpret'}|{type:'receive',draft:Draft}|{type:'reset'}|{type:'save'}|{type:'retry'}
const machine=setup({
 types:{} as {context:{draft?:Draft},events:Event},
 actions:{
  remember:assign({draft:({event})=>event.type==='receive'?event.draft:undefined}),
  forget:assign({draft:undefined})
 }
}).createMachine({
 id:'planning',initial:'idle',context:{},
 on:{reset:{target:'.idle',actions:'forget'}},
 states:{
  idle:{on:{interpret:'interpreting',receive:'reading'}},
  interpreting:{on:{receive:'reading'}},
  reading:{
   entry:'remember',
   always:[
    {guard:({context})=>!!context.draft?.turn.change,target:'review'},
    {guard:({context})=>!!(context.draft?.turn.story||context.draft?.turn.agenda||context.draft?.turn.list||context.draft?.turn.pending),target:'clarify'},
    {target:'idle',actions:'forget'}
   ]
  },
  clarify:{on:{receive:'reading'}},
  review:{on:{receive:'reading',save:'saving'}},
  saving:{on:{retry:'review'}}
 }
})

// Pure transitions keep an unsaved conversation local to one mounted assistant.
// Opening another view does not change the draft or its owner.
export function createPlanningSession(){
 let [state]=initialTransition(machine)
 const send=(event:Event)=>{state=transition(machine,state,event)[0]}
 return {
  get current(){return state.context.draft?.turn},
  get phase(){return state.value},
  stale:(p:Plan)=>!!state.context.draft&&state.context.draft.source!==p,
  begin:()=>send({type:'interpret'}),
  receive:(turn:Turn,source:Plan)=>send({type:'receive',draft:{turn,source}}),
  save:()=>send({type:'save'}),
  retry:()=>send({type:'retry'}),
  reset:()=>send({type:'reset'})
 }
}
