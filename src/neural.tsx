import React from 'react'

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
