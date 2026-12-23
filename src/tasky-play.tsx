import {useEffect,useRef,useState,type RefObject} from 'react'
import {Heart,PawPrint} from 'lucide-react'
import {uiLanguage} from './i18n'
import {gift} from './tasky-gifts'
import {playPainter} from './plush-play'
import {motion,origin,walkDelay,type Action,type Point,type Track} from './play-motion'

type Choice=Exclude<Action,'return'|'drag'|'flight'>
const words:Record<string,string[]>={
 en:['Play with Tasky','Hug a heart','Give a sweet','Give a flower','Give a balloon','Kiss','Walk'],
 pl:['Pobaw się z Taskym','Przytul serce','Daj cukierka','Daj kwiatka','Daj balonik','Buziak','Spacer'],
 hi:['Tasky के साथ खेलें','दिल को गले लगाओ','टॉफ़ी दें','फूल दें','गुब्बारा दें','चुम्मा','सैर'],
 ro:['Joacă-te cu Tasky','Îmbrățișează inima','Oferă o bomboană','Oferă o floare','Oferă un balon','Pupic','Plimbare'],
 cs:['Hraj si s Taskym','Objímat srdce','Dát bonbon','Dát květinu','Dát balónek','Pusa','Procházka'],
 ru:['Поиграть с Tasky','Обнять сердце','Дать конфету','Подарить цветок','Дать шарик','Поцелуй','Прогулка'],
 de:['Mit Tasky spielen','Herz umarmen','Bonbon schenken','Blume schenken','Ballon schenken','Kuss','Spazieren'],
 bg:['Игра с Tasky','Прегръдка със сърце','Подари бонбон','Подари цвете','Подари балон','Целувка','Разходка'],
 lt:['Žaisk su Tasky','Apkabinti širdelę','Duoti saldainį','Padovanoti gėlę','Duoti balioną','Bučinys','Eiti'],
 zh:['和 Tasky 一起玩','抱抱爱心','送糖果','送花','送气球','亲亲','散步'],
 fr:['Jouer avec Tasky','Câliner le cœur','Offrir un bonbon','Offrir une fleur','Offrir un ballon','Bisou','Balade'],
 es:['Juega con Tasky','Abrazar el corazón','Dar un caramelo','Dar una flor','Dar un globo','Beso','Paseo'],
 it:['Gioca con Tasky','Abbraccia il cuore','Regala una caramella','Regala un fiore','Regala un palloncino','Bacio','Giro'],
 ko:['Tasky와 놀기','하트 안기','사탕 주기','꽃 주기','풍선 주기','뽀뽀','산책'],
 ja:['Tasky と遊ぶ','ハートをハグ','キャンディをあげる','花をあげる','風船をあげる','キス','散歩']
}
export function PlayMenu({pick}:{pick:(action:Choice)=>void}){
 const labels=words[uiLanguage.split('-')[0]]||words.en
 return <div className="petMenu" role="group" aria-label={labels[0]}>
  <div>{labels[0]}</div>
  {(['heart','sweet','flower','balloon'] as const).map((kind,i)=>
   <button type="button" key={kind} data-gift={kind} aria-label={labels[i+1]} title={labels[i+1]} onClick={()=>pick(kind)}>
    <canvas width="80" height="80" aria-hidden="true" ref={el=>{
     const c=el?.getContext('2d')
     if(c){c.clearRect(0,0,80,80);gift(c,kind,40,40,72)}
    }}/>
   </button>)}
  <button type="button" data-gift="kiss" onClick={()=>pick('kiss')}><Heart/>{labels[5]}</button>
  <button type="button" data-gift="tour" onClick={()=>pick('tour')}><PawPrint/>{labels[6]}</button>
 </div>
}

function measure(avatar:HTMLElement,panel:HTMLElement){
 const pane=avatar.offsetParent!.getBoundingClientRect()
 const size=avatar.offsetWidth
 const x=pane.left+avatar.offsetLeft+size/2,y=pane.top+avatar.offsetTop+size
 const targets=Array.from(panel.querySelectorAll<HTMLButtonElement>('.quickActions button'))
  .filter(el=>el.offsetWidth>0)
 const buttons=targets.map(el=>{
  // Use layout rather than transformed boxes so pressure never shifts the path.
  const r=el.getBoundingClientRect()
  return {el,x:r.left+r.width/2-x,y:r.top+2-y,half:r.width/2}
 })
 const left=Math.min(0,panel.getBoundingClientRect().left+size*.55-x)
 const send=buttons.find(b=>b.el.matches('.send'))??origin
 const today=buttons.find(b=>b.el.matches('.toggleDay'))??buttons[0]??send
 const presets=buttons.filter(b=>b.el.closest('.presets'))
 const spending=presets.at(-1)??today
 return {left,size,ceiling:y-pane.top,send,spending,today,buttons}
}

export function usePlay(stage:RefObject<HTMLElement|null>,enabled:boolean,closeMenu:(open:boolean)=>void){
 const start=useRef<(action:Choice)=>void>(()=>{})
 const secondBalloon=useRef(false)
 const [playing,setPlaying]=useState(false)
 useEffect(()=>{
  if(!enabled||!stage.current)return
  const view=stage.current
  const avatar=view.querySelector<HTMLElement>('.taskyAvatar')!
  const tap=avatar.querySelector<HTMLElement>('.tapTeddy')!
  const photo=avatar.querySelector<HTMLImageElement>('.plush')!
  const panel=view.querySelector<HTMLElement>('.composer')!
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const canvas=document.createElement('canvas')
  canvas.className='playCanvas';canvas.setAttribute('aria-hidden','true')
  canvas.width=canvas.height=576
  let paint:ReturnType<typeof playPainter>|undefined
  let active:Action|undefined,track:ReturnType<typeof measure>,initial:Track,from:Point=origin
  let pointer:number|undefined,downX=0,dragged=false
  let frame=0,started=0,painted=0,timer=0
  const bound=(x:number)=>Math.max(track.left,Math.min(0,x))
  function releaseButtons(){
   track?.buttons.forEach(({el})=>el.style.removeProperty('translate'))
  }
  function stop(){
   releaseButtons()
   cancelAnimationFrame(frame)
   canvas.remove()
   delete avatar.dataset.play
   delete avatar.dataset.phase
   avatar.style.removeProperty('transform')
   active=undefined
   pointer=undefined
   setPlaying(false)
  }
  function update(now:number){
   if(!active)return
   const age=Math.max(0,(now-started)/1000)
   const still=reduced.matches&&active!=='drag'
   if(still&&age>=1.6)return stop()
   const poseTime=active==='kiss' ? .85 : active==='flower' ? .8 : 1.3
   const f=motion(track,active,still?poseTime:age,from,initial)
   if(f.done)return stop()
   if(f.phase!==avatar.dataset.phase||(!still&&now-painted>=14)){
    // Move the feet and their contact shadows together with each painted pose.
    let depression=0
    for(const b of track.buttons){
     let pressure=0
     for(const [j,foot] of f.feet.entries()){
      const dx=(j?1:-1)*(88-32*f.stand-31*f.stand*Math.abs(f.turn))+foot.x
      const distance=Math.abs(f.x+dx*track.size/440-b.x)
      const overlap=Math.max(0,Math.min(1,(b.half+track.size*.115-distance)/(track.size*.21)))
      if(Math.abs(f.y-b.y)<5)pressure+=foot.load*overlap
     }
     const depth=pressure*(2.8+f.crouch*2)
     if(depth>0)b.el.style.translate='0 '+depth+'px'
     else if(b.el.style.translate)b.el.style.removeProperty('translate')
     depression=Math.max(depression,depth)
    }
    avatar.style.transform='translate3d('+f.x+'px,'+(f.y+depression)+'px,0)'
    avatar.dataset.phase=f.phase
    paint!(f,active,age)
    painted=now
   }
   frame=requestAnimationFrame(update)
  }
  function begin(action:Action,point=origin){
   if(!avatar.offsetParent||!photo.naturalWidth||document.hidden||!canvas.getContext('2d'))return
   if(reduced.matches&&(action==='tour'||action==='return'))return stop()
   cancelAnimationFrame(frame)
   paint??=playPainter(photo,canvas)
   releaseButtons()
   track=measure(avatar,panel);initial=track
   if(action==='balloon'&&!reduced.matches){
    if(secondBalloon.current)action='flight'
    secondBalloon.current=!secondBalloon.current
   }
   active=action;from=point;started=performance.now()
   avatar.dataset.play=action
   delete avatar.dataset.phase
   avatar.append(canvas)
   setPlaying(true)
   update(started)
  }
  start.current=begin
  const observer=new ResizeObserver(()=>{
   if(active&&avatar.offsetParent){
    releaseButtons()
    track=measure(avatar,panel)
    from={x:bound(from.x),y:from.y}
   }
  })
  for(const el of [panel,avatar,panel.querySelector('textarea')!,view])observer.observe(el)
  function down(e:PointerEvent){
   if(!e.isPrimary||e.button!==0)return
   downX=e.clientX;pointer=e.pointerId;dragged=false
   tap.setPointerCapture(pointer)
  }
  function move(e:PointerEvent){
   if(pointer!==e.pointerId)return
   const dx=e.clientX-downX
   if(!dragged&&Math.abs(dx)<5)return
   if(!dragged){closeMenu(false);begin('drag');dragged=true}
   if(active==='drag')from={x:bound(dx),y:0}
  }
  function release(e:PointerEvent){
   if(pointer!==e.pointerId)return
   pointer=undefined
   if(active==='drag')begin('return',from)
  }
  function click(e:MouseEvent){
   if(dragged&&e.detail){e.stopImmediatePropagation();dragged=false}
   else stop()
  }
  function later(){
   timer=window.setTimeout(()=>{
    if(!document.hidden&&!reduced.matches&&!active&&pointer===undefined&&!view.querySelector('.taskyMenu')){
     begin('tour')
    }
    later()
   },walkDelay())
  }
  later()
  const events=new AbortController(),options={signal:events.signal}
  tap.addEventListener('pointerdown',down,options)
  tap.addEventListener('pointermove',move,options)
  for(const type of ['pointerup','pointercancel','lostpointercapture'] as const)tap.addEventListener(type,release,options)
  tap.addEventListener('click',click,{...options,capture:true})
  document.addEventListener('visibilitychange',stop,options)
  reduced.addEventListener('change',stop,options)
  window.addEventListener('blur',stop,options)
  return ()=>{events.abort();observer.disconnect();clearTimeout(timer);stop();start.current=()=>{}}
 },[stage,enabled,closeMenu])
 return {playing,start}
}
