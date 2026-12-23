// Points are the ground contact between Tasky's feet, relative to the seat.
export type Point={x:number,y:number}
export type Track={left:number,edge:number,send:Point,well:Point[],buttons:Point[],size:number}
export type Gift='heart'|'sweet'|'flower'|'balloon'
export type Action=Gift|'kiss'|'tour'|'return'|'drag'
export const origin={x:0,y:0}
const limit=(n:number)=>Math.min(1,Math.max(0,n))
const smooth=(t:number)=>limit(t)**2*(3-2*limit(t))
const beat=(t:number)=>Math.sin(limit(t)*Math.PI)
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
const mix=(a:Point,b:Point,t:number)=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t)})
const length=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
export function motion(track:Track,action:Action,age:number,from=origin){
 const {left,send,well,buttons,size}=track
 const f={...origin,phase:'sit',scale:1,turn:0,tilt:0,squish:0,phaseAngle:0,stand:0,crawl:0,hold:0,kiss:0,fly:0,smile:0,done:false}
 const place=(pt:Point)=>Object.assign(f,pt)
 const walk=(a:Point,b:Point,t:number,small=false)=>{
  const u=smooth(t),distance=length(a,b)
  const w=small ? .52 : f.scale
  f.phase=small?'crawl':'walk'
  f.stand=smooth(t*7)*smooth((1-t)*7)
  f.crawl=small?f.stand:0
  f.turn=Math.sign(b.x-a.x)*f.stand
  f.phaseAngle=u*Math.PI*2*Math.max(2,Math.round(distance/(size*w*(small ? 1.3 : 1.07))))
  f.tilt=Math.sin(f.phaseAngle)*.083*f.stand
  const pt=mix(a,b,u)
  pt.y-=size*w*.067*Math.abs(Math.sin(f.phaseAngle))*f.stand
  return place(pt)
 }
 if(action==='drag'){
  f.phase='drag';f.turn=Math.sign(from.x);f.tilt=.11*Math.sin(age*5)
  f.stand=.72;f.phaseAngle=age*9
  return place(from)
 }
 if(action==='return'){
  const seconds=.8+length(from,origin)/176
  if(age<seconds)return walk(from,origin,age/seconds)
  age-=seconds
 }else if(action==='tour'){
  // Keep the little traveller below a line of typing. The path uses actual
  // control positions, including the compact layout with no preset buttons.
  const mini=Math.min(1,26/size)
  const fall=.84,roll=.85,crawl=1.3+length(well[0],well[1])/185
  if(age<fall){
   const t=age/fall
   f.phase='drop'
   f.scale=lerp(1,mini,smooth(t*1.55))
   f.turn=-beat(t);f.squish=.12*beat(t*3)-.1*beat((t-.45)*2)
   f.tilt=.24*beat(t)
   const side=Math.max(send.x,track.edge)
   return place({x:lerp(0,side,smooth(t*2.5))+(send.x-side)*smooth((t-.88)/.12),y:send.y*limit((t-.26)/.74)**2})
  }
  age-=fall
  f.scale=mini
  if(age<roll){
   const t=age/roll
   f.phase='roll';f.smile=beat(t)
   f.squish=.24*beat(t*5)
   f.tilt=-2*Math.PI*smooth((t-.12)/.85)
   const pt=mix(send,well[0],smooth(t))
   pt.y-=size*mini*.32*beat((t-.12)/.88)
   return place(pt)
  }
  age-=roll
  if(age<crawl)return walk(well[0],well[1],age/crawl,true)
  age-=crawl
  let prev=well[1]
  for(const button of buttons){
   const span=length(prev,button),seconds=.36+span/175
   if(age<seconds){
    const t=age/seconds
    if(span>size*2&&prev!==well[1]){
     walk(prev,button,t)
     f.phase='patter'
     return f
    }
    const pt=mix(prev,button,smooth(t))
    f.phase='step';f.smile=.55;f.turn=.55
    f.stand=beat(t);f.phaseAngle=t*Math.PI*2
    f.tilt=.12*Math.sin(t*Math.PI*2)
    f.squish=.16*beat(t*5)+.14*beat((t-.8)*5)
    pt.y-=4*t*(1-t)*Math.min(7,span*.12)
    return place(pt)
   }
   age-=seconds
   prev=button
  }
  const climb=1.42
  const rim={x:Math.min(0,Math.max(left,send.x-size*1.7)),y:0}
  if(age<climb){
   const t=age/climb
   f.phase='climb';f.turn=-.63;f.stand=beat(t)
   f.phaseAngle=10*Math.PI*t
   f.tilt=-.17*beat(t)+.055*Math.sin(f.phaseAngle)*beat(t)
   f.scale=lerp(mini,1,smooth((t-.65)/.35))
   const edge=Math.max(prev.x,track.edge)
   const x=lerp(prev.x,edge,smooth(t*6))+(rim.x-edge)*smooth((t-.56)/.44)
   return place({x,y:lerp(prev.y,0,smooth(t/.83))-5*Math.sin(f.phaseAngle)*beat(t)})
  }
  age-=climb;f.scale=1
  if(age<1.08)return walk(rim,origin,age/1.08)
  age-=1.08
 }else{
  if(action!=='kiss'){
   f.hold=smooth(age/.67)*smooth((3.22-age)/.55)
   f.phase='hug';f.smile=f.hold
   f.tilt=f.hold*(.094*Math.sin((age-.55)*3.2)-.045)
   f.squish=.08*beat(age*1.55)+.036*f.hold
   f.fly=action==='balloon'?smooth((age-2.28)/1.08):0
   f.y=-f.hold*(action==='balloon'?size*.18:2)*beat(age/3.22)
   if(age<3.22)return f
   age-=3.22
  }
  if(age<1.78){
   f.phase='kiss';f.kiss=age/1.78;f.smile=beat(f.kiss)
   f.turn=-.6*beat(f.kiss);f.tilt=-.13*beat(f.kiss)
   f.y=-size*.1*beat(f.kiss*2)
   return f
  }
  age-=1.78
 }
 f.phase='settle';f.squish=.13*beat(age/.25)-.035*beat((age-.25)/.22)
 f.smile=beat(age/.58)
 f.done=age>=.6
 return f
}
export type Frame=ReturnType<typeof motion>
