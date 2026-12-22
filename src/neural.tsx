import React from 'react'

export type ReplyTone='reply'|'saved'|'warning'
type Phase='idle'|'thinking'|ReplyTone
const synapses=[[3,10],[11,3.5],[21.8,7.3],[24,18.5],[15,24.5],[5,21],[14,9.5],[12,17]]

// The orb shares the composer's line work, with a brighter tick across the centre.
export const ReplyOrb=React.memo(function ReplyOrb({phase}:{phase:Phase}){
 return <span className="replyOrb" data-phase={phase} aria-hidden="true">
  <svg viewBox="0 0 28 28" fill="none" focusable="false">
   <path d="M3 10 11 3.5 21.8 7.3 24 18.5 15 24.5 5 21 3 10 14 9.5 11 3.5M5 21 12 17 15 24.5M14 9.5 12 17 24 18.5 14 9.5 21.8 7.3"
    stroke="currentColor" opacity=".60" strokeWidth=".85"/>
   <path d="M3 10 12 17 21.8 7.3" stroke="currentColor" strokeWidth="1.55" strokeLinejoin="round"/>
   {synapses.map(([cx,cy],i)=><circle key={i} cx={cx} cy={cy} r={i===7?2:i===2||i===0?1.65:1.28} fill="currentColor"/>)}
   {phase!=='idle'&&<path className="replyPulse" d="M5 21 3 10 12 17 21.8 7.3 14 9.5 24 18.5 15 24.5 5 21"
    stroke="white" strokeWidth="2" strokeLinecap="round" pathLength="100"/>}
  </svg>
 </span>
})

const nodes=[[0,42],[37,12],[58,52],[79,29],[105,6],[124,45],[142,21],[163,57],[185,4],[201,33],
 [218,62],[237,15],[252,44],[275,1],[288,23],[298,59],[335,9],[340,44],[120,79],[264,86],[170,-12],[58,-8]]
const links=[[0,1],[0,2],[1,2],[1,3],[2,3],[2,5],[3,4],[3,5],[3,6],[4,6],[4,20],[5,6],[5,7],[5,18],
 [6,7],[6,8],[6,9],[6,20],[7,9],[7,10],[7,18],[8,9],[8,11],[8,20],[9,10],[9,11],[9,12],[10,12],
 [10,19],[11,12],[11,13],[11,14],[12,14],[12,15],[12,19],[13,14],[13,16],[14,15],[14,16],[14,17],
 [15,17],[15,19],[16,17],[1,21],[3,21],[4,21]]
const paths=[[0,2,3,6,9,11,14,17],[15,12,9,7,5,3,1],[18,5,6,8,11,12,14,16],[20,6,7,10,12,15]]
const route=(points:number[])=>'M'+points.map(i=>nodes[i].join(' ')).join(' L')

export const NeuralCorner=React.memo(function NeuralCorner(){
 return <svg className="neuralCorner" aria-hidden="true" focusable="false" viewBox="0 0 340 92" fill="none">
  <g stroke="currentColor" strokeWidth=".75">{links.map((pair,i)=>
   <path key={i} d={route(pair)} opacity={.19+(i%4)*.07}/>
  )}</g>
  <g stroke="currentColor" strokeWidth="1.45" strokeLinecap="round">
   {paths.map((path,i)=><path key={i} className="neuralSignal" d={route(path)} pathLength="100"
    style={{animationDelay:-i*1.91+'s',animationDuration:5.8+i*.87+'s'}}/>)}
  </g>
  {nodes.map(([x,y],i)=><g key={i} transform={'translate('+x+' '+y+')'}>
   <circle r={i%3===0?2:1.25} fill="currentColor" opacity=".87"/>
   {i%3===0&&<circle className="neuralGlow" r="5" fill="currentColor" style={{animationDelay:-i*.83+'s'}}/>}
  </g>)}
 </svg>
})
