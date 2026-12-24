import {initialTransition,setup,transition} from 'xstate'

// One approved change from proposal to proof. A step out of order does nothing,
// so two clicks, a repeated reply or a late answer cannot carry it out twice.
type Event={type:'present'|'approve'|'start'|'stored'|'fail'|'discard'}|{type:'settle',result:'verified'|'partial'|'failed'}
const machine=setup({types:{} as {events:Event}}).createMachine({
 id:'operation',initial:'proposed',
 states:{
  proposed:{on:{present:'awaiting',discard:'discarded'}},
  awaiting:{on:{approve:'approved',discard:'discarded'}},
  approved:{on:{start:'executing',fail:'failed',discard:'discarded'}},
  executing:{on:{stored:'stored',fail:'failed'}},
  stored:{on:{settle:[
   {guard:({event})=>event.result==='verified',target:'verified'},
   {guard:({event})=>event.result==='partial',target:'partial'},
   {target:'failed'}
  ]}},
  // Nothing was written, so the person may approve the same draft again.
  failed:{on:{approve:'approved',discard:'discarded'}},
  verified:{},partial:{},discarded:{}
 }
})
export type OperationState='proposed'|'awaiting'|'approved'|'executing'|'stored'|'verified'|'partial'|'failed'|'discarded'
export function createOperation(){
 let [state]=initialTransition(machine)
 const listeners=new Set<(s:OperationState)=>void>()
 const send=(event:Event)=>{
  const next=transition(machine,state,event)[0]
  if(next.value===state.value)return false
  state=next
  for(const listener of listeners)listener(state.value as OperationState)
  return true
 }
 return {
  get state(){return state.value as OperationState},
  subscribe(listener:(s:OperationState)=>void){listeners.add(listener);return ()=>{listeners.delete(listener)}},
  present:()=>send({type:'present'}),approve:()=>send({type:'approve'}),start:()=>send({type:'start'}),
  stored:()=>send({type:'stored'}),settle:(result:'verified'|'partial'|'failed')=>send({type:'settle',result}),
  fail:()=>send({type:'fail'}),discard:()=>send({type:'discard'})
 }
}
export type Operation=ReturnType<typeof createOperation>
