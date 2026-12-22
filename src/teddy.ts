// The front of the plush is a textured relief. Coordinates use a 440-unit
// reference square. Only small head turns are allowed because there is no back view.
export type Mood='idle'|'listening'|'send'|'thinking'|'reply'|'cheer'|'puzzled'|'sleep'|'clock'
const gestures=['look','tilt','stretch','doze'] as const
type Gesture=typeof gestures[number]
export const gestureSeconds=2.2
export function pickGesture(previous?:Gesture){
 const choices=gestures.filter(gesture=>gesture!==previous)
 return choices[Math.floor(Math.random()*choices.length)]
}
const clamp=(a:number)=>Math.max(0,Math.min(1,a))
const ease=(a:number)=>{const t=clamp(a);return t*t*(3-2*t)}
const sq=(x:number)=>x*x
const dome=(x:number,y:number)=>Math.sqrt(Math.max(0,1-x*x-y*y))
const side=44
const surface=Array.from({length:(side+1)**2},(_,n)=>{
 const x=n%(side+1)*10,y=Math.floor(n/(side+1))*10
 const skull=100*dome((x-218)/166,(y-153)/127)
 const glass=18*dome((x-217)/121,(y-174)/67)
 const ear=30*dome((Math.abs(x-220)-112)/61,(y-81)/64)
 const head=1-ease((y-229)/54)
 const arm=ease((Math.abs(x-220)-55)/52)*ease((y-237)/53)*(1-ease((y-312)/51))
 return {x,y,z:Math.max(skull+glass,ear),head,arm}
})

export function pose(mood:Mood,age:number,blink=0,gesture?:Gesture){
 const thinking=mood==='thinking',listening=mood==='listening'
 const active=ease(age/.18)
 const reply=mood==='reply'?Math.sin(clamp(age/.93)*Math.PI):0
 const happy=mood==='cheer'?Math.sin(clamp(age/1.68)*Math.PI):0
 const send=mood==='send'?Math.sin(clamp(age/.51)*Math.PI):0
 const idle=mood==='idle'?Math.sin(clamp(age/gestureSeconds)*Math.PI)**2:0
 const look=gesture==='look'?idle*Math.sin(age*3.8):0
 const scratch=mood==='puzzled'?Math.sin(clamp(age/1.45)*Math.PI):0
 const clock=mood==='clock'?Math.sin(clamp(age/3.2)*Math.PI):0
 const tilt=gesture==='tilt'?idle:scratch
 const stretch=gesture==='stretch'?idle:0
 const doze=mood==='sleep'?active:gesture==='doze'?idle:0
 const track=listening?active*Math.sin(age*5):0
 const nod=reply*Math.sin(age*7.4)-send*.85
 return {
  yaw:active*(thinking?-.108+.04*Math.sin(age*3):listening?-.125:0)+track*.027+happy*.06*Math.sin(age*8)+look*.17-tilt*.055-clock*.115,
  pitch:active*(thinking?-.077:listening?.108:0)+nod*.11+doze*.125-stretch*.07+clock*.14,
  roll:active*(thinking?-.075:listening?-.085:0)+happy*.09*Math.sin(age*8)-reply*.04+tilt*.175+look*.04-doze*.09,
  gazeX:active*(thinking?-7+4*Math.sin(3*age):listening?-8:0)+track*3+look*10-tilt*5-clock*9,
  gazeY:active*(thinking?-5:listening?8:0)+nod*4-stretch*5+doze*5+clock*8,
  blink:clamp(Math.max(blink,doze*1.15)),happy,reply,
  lift:happy+stretch+send*.65,paw:scratch*(1.36+.21*Math.sin(age*19))+clock*.7,
  jump:happy*18*Math.abs(Math.sin(5.6*age))+send*24
 }
}
type Pose=ReturnType<typeof pose>

// Use a run-time LED material on the dark glass, so eyelids and reflections
// move with the head. The original transparent texture stays unchanged.
function eyes(pixels:Uint8ClampedArray,size:number,p:Pose){
 const scale=size/440
 for(const cx of [164,272]){
  for(let y=Math.floor(140*scale);y<211*scale;y++){
   for(let x=Math.floor((cx-34)*scale);x<(cx+34)*scale;x++){
    const a=x/scale-cx,b=y/scale-176
    const blend=1-ease((Math.hypot(a,b)-20)/12)
    if(!blend)continue
    const u=a-p.gazeX,v=b-p.gazeY
    const smile=.22+p.happy*.78+p.reply*.42
    const h=(1-p.blink)*(11-5*smile)+1.1
    const curve=smile*(sq(u/11)*7-2)
    const d=Math.hypot(u/(10+smile*3),(v-curve)/h)
    const light=(1-ease((d-.88)/.23))*225+Math.exp(-d*d*.38)*49
    const at=(y*size+x)*4
    for(let c=0;c<3;c++){
     const shade=18+.005*b*b+light*(1-.027*c)
     pixels[at+c]+=blend*(shade-pixels[at+c])
    }
   }
  }
 }
}

// Project the rig from the front using an orthographic camera. A small CPU
// mesh also works on phones where a WebGL context is unavailable.
export function renderTeddy(source:Uint8ClampedArray,textureSize:number,size:number){
 const texture=source.slice()
 const output=new Uint8ClampedArray(size*size*4)
 const px=new Float32Array(surface.length),py=new Float32Array(surface.length)
 const uv=(textureSize-1)/440
 function triangle(a:number,b:number,c:number){
  const x0=px[a],y0=py[a],bx=px[b]-x0,by=py[b]-y0,cx=px[c]-x0,cy=py[c]-y0
  const det=bx*cy-by*cx
  if(Math.abs(det)<.0001)return
  const left=Math.max(0,Math.ceil(Math.min(x0,px[b],px[c]))),right=Math.min(size-1,Math.floor(Math.max(x0,px[b],px[c])))
  const top=Math.max(0,Math.ceil(Math.min(y0,py[b],py[c]))),bottom=Math.min(size-1,Math.floor(Math.max(y0,py[b],py[c])))
  const u0=surface[a].x*uv,v0=surface[a].y*uv
  const du=(surface[b].x-surface[a].x)*uv,dv=(surface[c].y-surface[a].y)*uv
  for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
   const u=((x-x0)*cy-(y-y0)*cx)/det,v=(bx*(y-y0)-by*(x-x0))/det
   if(u<-.00001||v<-.00001||u+v>1.00001)continue
   const tx=u0+u*du,ty=v0+v*dv
   const ix=Math.min(textureSize-2,tx|0),iy=Math.min(textureSize-2,ty|0)
   const i=(iy*textureSize+ix)*4,j=i+textureSize*4,off=(y*size+x)*4
   const fx=tx-ix,fy=ty-iy
   for(let k=0;k<4;k++)output[off+k]=(1-fy)*((1-fx)*texture[i+k]+fx*texture[i+4+k])+fy*((1-fx)*texture[j+k]+fx*texture[j+4+k])
  }
 }
 return (p:Pose)=>{
  output.fill(0);texture.set(source);eyes(texture,textureSize,p)
  const cy=Math.cos(p.yaw),sy=Math.sin(p.yaw),cp=Math.cos(p.pitch),sp=Math.sin(p.pitch)
  const cr=Math.cos(p.roll),sr=Math.sin(p.roll),scale=(size-1)/440
  for(let i=0;i<surface.length;i++){
   const {x,y,z,head,arm}=surface[i],dx=x-220,dy=y-192
   const rx=dx*cy+z*sy,ry=dy*cp+(z*cy-dx*sy)*sp
   px[i]=scale*(x+head*(rx*cr-ry*sr-dx)+arm*Math.sign(dx)*p.lift*10)
   py[i]=scale*(y+head*(rx*sr+ry*cr-dy)-arm*(p.lift*14+(dx<0?p.paw*18:0)))
  }
  const step=side+1
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
   const index=y*step+x
   triangle(index,index+1,index+step)
   triangle(index+step+1,index+step,index+1)
  }
  return output
 }
}
