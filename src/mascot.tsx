import React,{useEffect,useRef,useState} from 'react'
import {pose,renderTeddy,type Mood} from './teddy'

const artwork='/tasky.png'
export function TaskyIcon(){
 return <img src={artwork} className="orb taskyIcon" alt="" draggable={false}/>
}

export function Teddy({mood,active=true}:{mood:Mood,active?:boolean}){
 const picture=useRef<HTMLImageElement>(null),canvas=useRef<HTMLCanvasElement>(null)
 const [loaded,setLoaded]=useState(false)
 const painter=useRef<ReturnType<typeof renderTeddy>|null>(null)
 useEffect(()=>{
  const target=canvas.current,photo=picture.current
  if(!active||!loaded||!target||!photo||typeof CanvasRenderingContext2D==='undefined')return
  const context=target.getContext('2d')
  if(!context)return
  const size=target.width
  if(!painter.current){
   const input=document.createElement('canvas')
   input.width=input.height=440
   const temp=input.getContext('2d')
   if(!temp)return
   temp.drawImage(photo,0,0,440,440)
   painter.current=renderTeddy(temp.getImageData(0,0,440,440).data,440,size)
  }
  const draw=painter.current,frame=context.createImageData(size,size)
  const media=window.matchMedia('(prefers-reduced-motion: reduce)')
  const start=performance.now()
  let blinkAt=start+2850,id=0
  const update=()=>{
   clearTimeout(id)
   if(document.hidden)return
   const now=performance.now(),age=(now-start)/1000
   const elapsed=now-blinkAt
   if(elapsed>205)blinkAt=now+2800+Math.random()*2700
   const blink=elapsed>=0&&elapsed<=205?Math.sin(Math.PI*elapsed/205):0
   const still=media.matches
   const position=pose(mood,still?.74:age,still?0:blink)
   frame.data.set(draw(position))
   context.putImageData(frame,0,0)
   target.style.transform='translateY('+(-position.jump/4.4)+'%)'
   target.style.opacity='1'
   photo.style.opacity='0'
   if(still)return
   const moving=mood==='thinking'||mood==='reply'&&age<1||mood==='cheer'&&age<1.8||age<.22
   id=window.setTimeout(update,elapsed>=0&&elapsed<=205?28:moving?44:Math.max(20,blinkAt-now))
  }
  update()
  media.addEventListener('change',update)
  document.addEventListener('visibilitychange',update)
  return ()=>{clearTimeout(id);document.removeEventListener('visibilitychange',update);media.removeEventListener('change',update)}
 },[loaded,mood,active])
 return <div className="teddy" data-mood={mood} aria-hidden="true">
  <img ref={picture} className="orb plush" alt="" src={artwork} onLoad={()=>setLoaded(true)} draggable={false}/>
  <canvas ref={canvas} width={320} height={320}/>
  {mood==='thinking'&&<div className="thought"><i/><i/><i/></div>}
  {mood==='cheer'&&<div className="sparkles"><i/><i/><i/><i/></div>}
 </div>
}
