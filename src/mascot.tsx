import React,{useEffect,useRef,useState} from 'react'
import {Clock3} from 'lucide-react'
import {gestureSeconds,pickGesture,pose,renderTeddy,type Mood} from './teddy'

const artwork='/tasky.png'
export function Teddy({mood:requested,active=true,playing=false}:{mood:Mood,active?:boolean,playing?:boolean}){
 const picture=useRef<HTMLImageElement>(null),canvas=useRef<HTMLCanvasElement>(null)
 const [sleep,snooze]=useState(false)
 const mood=sleep&&requested==='idle'?'sleep':requested
 useEffect(()=>{
  if(!active)return
  let timer=0,last=0
  const wake=()=>{
   last=Date.now();snooze(false);clearTimeout(timer)
   timer=window.setTimeout(()=>snooze(true),120000)
  }
  const motion=()=>{if(Date.now()-last>800)wake()}
  wake()
  window.addEventListener('keydown',wake)
  window.addEventListener('pointerdown',wake)
  window.addEventListener('pointermove',motion)
  return ()=>{clearTimeout(timer);window.removeEventListener('keydown',wake);window.removeEventListener('pointerdown',wake);window.removeEventListener('pointermove',motion)}
 },[active,requested])
 const [loaded,setLoaded]=useState(false)
 const painter=useRef<ReturnType<typeof renderTeddy>|null>(null)
 const previous=useRef<ReturnType<typeof pose>>(null)
 const lastGesture=useRef<ReturnType<typeof pickGesture>>(undefined)
 useEffect(()=>{
  const target=canvas.current,photo=picture.current
  if(!active||playing||!loaded||!target||!photo||typeof CanvasRenderingContext2D==='undefined')return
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
  const from=previous.current
  let blinkAt=start+2600+Math.random()*1800,id=0
  let gestureAt=mood==='idle'?start+3800+Math.random()*3700:Infinity
  let x=0,y=0,dx=0,dy=0,frameQueued=false
  function point(e:PointerEvent){
   if(media.matches||e.pointerType==='touch'||document.hidden)return
   const r=target!.getBoundingClientRect()
   dx=Math.tanh((e.clientX-r.left-r.width/2)/330)
   dy=Math.tanh((e.clientY-r.top-r.height/2)/265)
   if(!frameQueued){clearTimeout(id);frameQueued=true;id=window.setTimeout(update,40)}
  }
  const update=()=>{
   frameQueued=false
   clearTimeout(id)
   if(document.hidden)return
   const now=performance.now(),age=(now-start)/1000
   const elapsed=now-blinkAt
   if(elapsed>205)blinkAt=now+2800+Math.random()*2700
   const blink=elapsed>=0&&elapsed<=205?Math.sin(Math.PI*elapsed/205):0
   const still=media.matches
   const time=(now-gestureAt)/1000
   if(time>=gestureSeconds)gestureAt=now+6500+Math.random()*7500
   const gesturing=!still&&time>=0&&time<gestureSeconds
   if(gesturing&&!target.dataset.gesture){
    lastGesture.current=pickGesture(lastGesture.current)
    target.dataset.gesture=lastGesture.current
   }
   if(!gesturing)delete target.dataset.gesture
   const position=still?pose('idle',0):gesturing?pose('idle',time,blink,lastGesture.current):pose(mood,age,blink)
   const follow=!still&&!gesturing&&mood==='idle'
   x+=((follow?dx:0)-x)*.4
   y+=((follow?dy:0)-y)*.4
   if(follow){position.yaw+=x*.09;position.pitch+=y*.07;position.gazeX+=x*7;position.gazeY+=y*5}
   if(from&&!still&&age<.15){
    const mix=1-(1-age/.15)**2
    for(const key of Object.keys(position) as (keyof typeof position)[]){
     position[key]=from[key]+(position[key]-from[key])*mix
    }
   }
   previous.current=position
   frame.data.set(draw(position))
   context.putImageData(frame,0,0)
   target.style.transform='translateY('+(-position.jump/4.4)+'%)'
   target.style.opacity='1'
   photo.style.opacity='0'
   if(still||mood==='sleep'&&age>.25)return
   const moving=gesturing||follow&&(Math.abs(dx-x)+Math.abs(dy-y)>.03)||mood==='puzzled'||mood==='clock'||mood==='thinking'||mood==='listening'||mood==='send'||
    mood==='reply'&&age<1||mood==='cheer'&&age<1.8||age<.22
   id=window.setTimeout(update,elapsed>=0&&elapsed<=205?28:moving?44:Math.max(20,Math.min(blinkAt,gestureAt)-now))
  }
  update()
  if(mood==='idle')window.addEventListener('pointermove',point)
  media.addEventListener('change',update)
  document.addEventListener('visibilitychange',update)
  return ()=>{clearTimeout(id);window.removeEventListener('pointermove',point);document.removeEventListener('visibilitychange',update);media.removeEventListener('change',update)}
 },[loaded,mood,active,playing])
 return <div className="teddy" data-mood={mood} aria-hidden="true">
  <img ref={picture} className="plush" alt="" src={artwork} onLoad={()=>setLoaded(true)} draggable={false}/>
  <canvas ref={canvas} width={208} height={208}/>
  {mood==='sleep'&&<span className="teddyHint">Zzz</span>}
  {mood==='puzzled'&&<span className="teddyHint">?</span>}
  {mood==='clock'&&<span className="teddyHint"><Clock3/></span>}
  {mood==='thinking'&&<div className="thought"><i/><i/><i/></div>}
  {mood==='cheer'&&<div className="sparkles"><i/><i/><i/><i/></div>}
 </div>
}
