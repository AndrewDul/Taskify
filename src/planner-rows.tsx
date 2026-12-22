import React,{useEffect,useRef,useState} from 'react'
import type {Item} from '../shared/planner'

// Search and sorting always use the full plan. Mount more rows before the
// reader reaches the end of a long list, keeping existing fields and focus.
export function PlannerRows({items,row}:{items:Item[],row:(item:Item)=>React.ReactNode}){
 const [limit,setLimit]=useState(80)
 const tail=useRef<HTMLDivElement>(null)
 const more=items.length>limit&&typeof IntersectionObserver!=='undefined'
 useEffect(()=>{
  const marker=tail.current
  if(!more||!marker)return
  const parent=marker.parentElement!
  const next=()=>setLimit(n=>n===limit?n+80:n)
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(e=>e.isIntersecting))next()
  },{root:marker.closest('.popup'),rootMargin:'600px 0px'})
  observer.observe(marker)
  function focus(e:FocusEvent){
   const current=(e.target as HTMLElement).closest('.row')
   if(current&&current.nextElementSibling===marker)next()
  }
  parent.addEventListener('focusin',focus)
  return ()=>{observer.disconnect();parent.removeEventListener('focusin',focus)}
 },[more,limit])
 return <>{(more?items.slice(0,limit):items).map(i=>row(i))}
  {more&&<div aria-hidden="true" ref={tail}/>}
 </>
}
