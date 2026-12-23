export type Point={x:number,y:number}
export type Track={left:number,ceiling:number,send:Point,spending:Point,today:Point,size:number}
export type Gift='heart'|'sweet'|'flower'|'balloon'
export type Action=Gift|'kiss'|'tour'|'return'|'drag'|'flight'
export const origin={x:0,y:0}
export const walkDelay=()=>300000+Math.floor(Math.random()*900000)
const limit=(n:number)=>Math.min(1,Math.max(0,n))
const smooth=(t:number)=>limit(t)**2*(3-2*limit(t))
const beat=(t:number)=>Math.sin(limit(t)*Math.PI)
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
const mix=(a:Point,b:Point,t:number)=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t)})
const length=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
const paw=()=>({x:0,y:0,pitch:0,load:0})
function resting(){
 return {...origin,phase:'sit',turn:0,back:0,tilt:0,nod:0,shake:0,crouch:0,stand:0,
  hold:0,kiss:0,fly:0,smile:0,done:false,offer:0,wave:0,reach:0,hang:0,exchange:0,
  sway:0,roll:0,air:0,lean:0,pull:0,steps:0,feet:[paw(),paw()],grip:[0,0]}
}
export type Frame=ReturnType<typeof resting>

// World positions of the two soles. Every step has a short double-support
// interval. The hips keep advancing while the loaded sole stays planted.
function stride(f:Frame,a:Point,b:Point,count:number,t:number,size:number){
 const n=count+1
 const q=Math.min(n-1e-7,t*n),i=Math.floor(q),u=q-i
 const dir=Math.sign(b.x-a.x)
 const centre=q<1?q*q/2:q>count?count-(n-q)**2/2:q-.5
 Object.assign(f,mix(a,b,centre/count))
 f.stand=1
 f.turn=dir
 const swing=i%2,side=swing===0?-1:1
 const p=limit((u-.095)/.81)
 const lift=Math.sin(Math.PI*p)**2
 const weight=smooth(u/.095)*smooth((1-u)/.095)
 f.sway=-side*Math.sin(Math.PI*u)*.95
 f.roll=side*Math.sin(Math.PI*u)*.068
 f.nod=.03*lift
 f.lean=.055*dir*weight
 f.steps=q
 for(const j of [0,1]){
  const moving=j===swing
  const first=Math.max(0,i-1),last=Math.min(i+1,count)
  const advance=moving?lerp(first,last,smooth(p)):i
  const planted=mix(a,b,advance/count)
  const foot=f.feet[j]
  foot.x=(planted.x-f.x)*440/size
  foot.y=(planted.y-f.y)*440/size-(moving?lift*46:0)
  foot.pitch=moving?dir*.36*Math.sin(2*Math.PI*p):0
  foot.load=.5+(moving?-.5:.5)*weight
 }
}

// Durations come from the initial panel. Reflow can move the destinations
// without skipping phases or switching the supporting leg mid-step.
export function motion(track:Track,action:Action,age:number,from=origin,initial=track){
 const {size,send,today,spending}=track
 const f=resting()
 const place=(pt:Point)=>Object.assign(f,pt)
 const segment=(phase:string,duration:number,perform:(t:number)=>void)=>{
  if(age>=duration){age-=duration;return false}
  f.phase=phase
  perform(limit(age/duration))
  return true
 }
 const rim={x:Math.max(track.left,Math.min(0,today.x+size*.16)),y:0}
 const firstRim=Math.max(initial.left,Math.min(0,initial.today.x+initial.size*.16))
 const walk=(phase:string,a:Point,b:Point,distance:number,carry=false)=>{
  const count=Math.max(1,Math.round(distance/(initial.size*.31)))
  return segment(phase,.37*(count+1),t=>{
   stride(f,a,b,count,t,size)
   f.hold=carry?1:0
  })
 }
 const on=(pt:Point,weight=1)=>{
  place(pt)
  for(const foot of f.feet)foot.load=weight/2
 }
 const rest=()=>{
  if(!segment('sit',.97,t=>{
   const down=smooth((t-.16)/.72)
   f.turn=1-smooth(t/.56)
   f.stand=1-down
   f.nod=.16*beat(t)
   f.crouch=.24*beat((t-.64)/.36)
   f.smile=beat(t)
  }))f.done=true
  return f
 }
 if(action==='drag'){
  f.phase='drag';f.tilt=.09*Math.sin(age*4)
  f.hang=1;f.stand=.55
  return place(from)
 }
 if(action==='return'){
  if(segment('balance',.55,t=>{
   place(from);f.stand=.55+.45*smooth(t);f.turn=smooth(t);f.hang=1-smooth(t)
  })||walk('walk',from,origin,-from.x))return f
  return rest()
 }
 if(action==='heart'||action==='sweet'||action==='kiss'){
  if(action!=='kiss'&&segment('hug',3.22,t=>{
   f.hold=smooth(t/.21)*smooth((1-t)/.17)
   f.smile=f.hold;f.tilt=f.hold*(.094*Math.sin((age-.55)*3.2)-.045)
   f.nod=.13*f.hold
  }))return f
  if(action==='sweet'){
   if(!segment('wave',2.2,t=>{
    f.wave=smooth(t/.23)*smooth((1-t)/.23)
    f.tilt=-.12*f.wave;f.smile=beat(t)
   }))f.done=true
  }else if(!segment('kiss',1.78,t=>{
   f.kiss=t;f.smile=beat(t);f.turn=-.58*beat(t);f.tilt=-.13*beat(t)
  }))f.done=true
  return f
 }
 if(action==='balloon'||action==='flight'){
  const high=action==='flight'
  if(!segment(high?'float':'lift',high?10.8:4.22,t=>{
   const up=smooth((t-.105)/.355),down=smooth((t-.57)/.34)
   const loft=up-down
   f.hold=smooth(t/.103)*smooth((1-t)/.09)
   f.hang=loft
   f.fly=smooth((t-.91)/.09)
   const drift=high?Math.min(-track.left*.86,size*3.7):size*.14
   const height=high?Math.max(0,track.ceiling-1.39*size):Math.min(size*.20,Math.max(0,track.ceiling-size*1.32))
   f.x=-drift*(smooth((t-.09)/.29)-.42*smooth((t-.38)/.2)+.23*smooth((t-.58)/.13)-.81*smooth((t-.71)/.2))
   f.y=-height*loft+size*.041*loft*Math.sin(t*24)
   f.turn=-.43*loft;f.nod=-.13*f.hold
   f.tilt=loft*(.115*Math.sin(t*15)-.06)
   f.smile=f.hold;f.crouch=.39*beat((t-.9)/.1)
  }))f.done=true
  return f
 }
 if(action==='tour'){
  if(segment('lower',.82,t=>{
   f.nod=.23*beat(t);f.lean=.12*beat(t)
   f.reach=.65*smooth(t);f.stand=.26*smooth(t)
   place(mix(origin,send,.12*smooth(t)))
  })||segment('drop',.51,t=>{
   f.reach=.65+.35*beat(t)-.65*smooth((t-.65)/.35)
   f.stand=.26*(1-smooth(t));f.tilt=-.07*beat(t)
   place(mix(origin,send,.12+.88*t*t))
  })||segment('shake',1.66,t=>{
   on(send);f.crouch=.88*beat(t*5)
   f.nod=.18*beat(t*4)
   f.shake=Math.sin((t-.16)*Math.PI*5.6)*beat((t-.16)/.8)
   f.turn=-smooth((t-.74)/.26)
  })||segment('prepare',.78,t=>{
   on(send);f.turn=-1;f.stand=smooth(t/.64)
   f.crouch=.76*beat((t-.43)/.57);f.lean=-.14*beat(t)
  })||segment('jump',.65+Math.min(.55,length(initial.send,initial.spending)/850),t=>{
   const at=mix(send,spending,t)
   f.air=4*t*(1-t);f.stand=1;f.turn=-1
   at.y-=Math.min(send.y*.84,size*1.25)*f.air
   f.tilt=-.16*Math.sin(t*2*Math.PI);f.reach=f.air
   place(at)
  })||segment('land',.48,t=>{
   on(spending);f.turn=-1;f.stand=1;f.crouch=.87*beat(t)
   f.lean=-.16*beat(t)
  })||walk('buttons',spending,today,length(initial.spending,initial.today)))return f
 }else{
  if(segment('flower',2.6,t=>{
   f.hold=smooth(t/.2)*(1-smooth((t-.34)/.14))+smooth((t-.58)/.25)
   f.nod=.17*beat(t/.45);f.smile=beat(t)
   f.exchange=smooth((t-.36)/.34)
   f.reach=beat((t-.37)/.37)
   f.turn=.39*beat((t-.26)/.43)
   f.stand=smooth((t-.56)/.44);f.turn-=smooth((t-.65)/.35)
  })||walk('deliver',origin,rim,-firstRim,true)||segment('offer',2.12,t=>{
   place(rim);f.stand=1;f.turn=-1+smooth(t/.28)
   f.hold=1-smooth((t-.67)/.17);f.offer=smooth((t-.09)/.44)
   f.lean=-.22*f.offer;f.nod=.13*f.offer;f.smile=beat(t)
  })||segment('slip',.65,t=>{
   place(mix(rim,today,t*t));f.stand=1-smooth(t)
   f.lean=-.22*(1-t);f.offer=1-smooth(t*3);f.reach=beat(t);f.tilt=-.23*beat(t)
  })||segment('recover',1.05,t=>{
   on(today);f.crouch=.84*beat(t*3.5)
   f.turn=-smooth(t);f.stand=smooth((t-.38)/.62);f.nod=-.12*beat(t)
  }))return f
 }
 const pulls=Math.max(3,Math.ceil(initial.today.y/(initial.size*.32)))
 // Pivot on the button before either ascent. Only turn back once both
 // feet have reached the rim.
 if(segment('facePanel',.72,t=>{
  on(today);f.stand=1;f.back=smooth(t)
  f.turn=f.back-1;f.sway=beat(t)*.52
  f.feet[0].y=-26*beat(t);f.feet[0].load*=1-beat(t)
 })||segment('climb',pulls*.65+.6,t=>{
  const q=t*(pulls+1),i=Math.min(pulls,Math.floor(q)),u=q-i
  const progress=(i+smooth((u-.31)/.69))/(pulls+1)
  place(mix(today,rim,progress))
  f.back=1
  f.pull=smooth(t/.12)*smooth((1-t)/.16)
  f.stand=1;f.lean=.06*f.pull*beat(u)*(i%2?1:-1);f.nod=-.16*f.pull
  f.sway=(i%2?1:-1)*beat(u)*.8
  for(const j of [0,1]){
   const active=j===i%2
   // First reach with a free hand. Hold the new grip while the other
   // leg pushes, then release that hand on the following half-cycle.
   const advance=smooth((u-.31)/.69)
   f.grip[j]=f.pull*(active ? .21+.89*smooth(u/.33)-.44*advance : .66-.45*advance)
   const lift=active?beat((u-.18)/.76):0
   const rise=today.y*440/(size*(pulls+1))
   const legHeight=active?smooth((u-.18)/.65)-advance/2:-advance/2
   f.feet[j].y=-lift*45-(legHeight+(active?-.25:.25))*rise*f.pull
   f.feet[j].x=lift*(j?27:-27)
   f.feet[j].pitch=-.25*lift
   f.feet[j].load=active?0:(1-smooth(t/.09))*.75
  }
  f.crouch=.72*beat((t-.82)/.18)
 })||segment('turn',.87,t=>{
  place(rim);f.back=1-smooth(t);f.turn=1-f.back;f.stand=1
  f.feet[1].y=-26*beat(t);f.sway=-beat(t)*.52
  f.nod=.1*beat(t);f.smile=beat(t)
 })||walk('walk',rim,origin,-firstRim))return f
 return rest()
}
