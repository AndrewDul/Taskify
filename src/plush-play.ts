import {pose,renderTeddy} from './teddy'
import {gift} from './tasky-gifts'
import type {Action,Frame} from './play-motion'

const tau=Math.PI*2
const fade=(x:number)=>Math.min(1,Math.max(0,x))
// Bone pivots and texture coordinates use the same 440-unit plush as the face rig.
export function playPainter(photo:HTMLImageElement,canvas:HTMLCanvasElement){
 const c=canvas.getContext('2d')!
 const atlas=document.createElement('canvas')
 atlas.width=atlas.height=440
 const a=atlas.getContext('2d')!
 a.drawImage(photo,0,0,440,440)
 const head=document.createElement('canvas')
 head.width=head.height=176
 const h=head.getContext('2d')!,pixels=h.createImageData(176,176)
 const render=renderTeddy(a.getImageData(0,0,440,440).data,440,176)
 const mask=new Path2D('M0 0H440V209C367 291 75 291 0 209Z')
 function patch(x:number,y:number,w:number,height:number,u:number,v:number,rx:number,ry:number,angle=0){
  c.save();c.translate(x,y);c.rotate(angle)
  c.beginPath();c.ellipse(0,0,w,height,0,0,tau);c.clip()
  c.drawImage(atlas,u-rx,v-ry,rx*2,ry*2,-w,-height,2*w,2*height)
  c.restore()
 }
 return (f:Frame,act:Action,age:number)=>{
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height)
  c.setTransform(canvas.width/1320,0,0,canvas.height/1320,canvas.width/2,canvas.height*2/3)
  const {stand,crawl,phaseAngle,hold,kiss,smile,turn}=f
  const stride=Math.sin(phaseAngle)*stand
  const shadow=c.createRadialGradient(0,-4,1,0,-4,180)
  shadow.addColorStop(0,'#05051680');shadow.addColorStop(1,'#05051600')
  c.save();c.scale(1,.13);c.fillStyle=shadow;c.fillRect(-180,-184,360,360);c.restore()
  c.save()
  // Rotate around the centre of mass while tumbling, the hips while seated.
  const pivot=f.phase==='roll'?218:102
  c.translate(0,-pivot);c.rotate(f.tilt);c.translate(0,pivot)
  c.scale(1+f.squish*.5,1-f.squish)
  const lift=stand*39-crawl*142
  const p=pose('idle',0)
  p.yaw=turn*.27+stride*.05+hold*.045*Math.sin(age*3)
  p.pitch=hold*.14+stand*.05
  p.gazeX=turn*9;p.gazeY=hold*7
  p.happy=smile;p.blink=Math.max(0,hold*1.7-.83,Math.sin(age*3.6)**52)
  pixels.data.set(render(p));h.putImageData(pixels,0,0)
  const arm=(s:number)=>{
   const reach=hold*(act==='balloon'?s<0 ? .12 : .82:1)
   const x=s*(101-34*reach)+stride*24
   const y=-128-23*reach+30*stride*s-lift+25*crawl
   // Upper arms pass behind the parcel, paws wrap over it.
   c.save();c.translate(x,y);c.rotate(s*reach*.65)
   patch(0,0,37,37,220+s*100,312,36,33)
   c.restore()
  }
  // A planted foot stays low for the supporting half of each step.
  function leg(s:number){
   const raise=stand*Math.max(0,s*Math.sin(phaseAngle))*38
   const x=s*(87-26*stand)+turn*stand*s*Math.cos(phaseAngle)*33-crawl*turn*60
   const y=-55+stand*14-raise
   patch(x,y-35,45,57,221,334,44,60,s*stride*.45)
   patch(x,y,59-10*stand,54-14*stand,220+s*88,382,58,51,s*.18+stride*.28)
  }
  if(stand>.45){leg(-1);leg(1)}
  patch(-turn*crawl*47,-132-lift*.63,110+17*crawl,102-27*crawl,219,335,72,79)
  for(const s of [-1,1])patch(s*93+stride*10,-145-lift,42,45,220+s*99,301,39,43,-s*.23)
  if(stand<=.45){leg(-1);leg(1)}
  c.save();c.translate(-220+turn*crawl*64,-440-lift+13*hold)
  c.clip(mask);c.drawImage(head,0,0,440,440);c.restore()
  if(hold>0){
   c.save()
   c.globalAlpha=fade(hold*3)
   if(act==='heart'||act==='sweet'||act==='flower'){
    const y=-127-7*hold
    c.save();c.translate(0,y);c.rotate(.105*Math.sin(age*3))
    c.shadowColor='#30061b77';c.shadowBlur=4;c.shadowOffsetY=3
    gift(c,act,0,0,hold*173*(1+.046*Math.sin(age*7)),.51*Math.cos(age*2.1))
    c.restore()
   }else if(act==='balloon'){
    const x=176+Math.sin(age*3)*22,y=-410-270*f.fly
    c.strokeStyle='#ffe3c7';c.lineWidth=3;c.beginPath();c.moveTo(95,-142-270*f.fly)
    c.quadraticCurveTo(185,-220-270*f.fly,x,y+32);c.stroke()
    gift(c,act,x,y,hold*211)
   }
   c.restore()
  }
  arm(-1);arm(1)
  if(kiss>0){
   const blow=Math.sin(Math.min(1,kiss*3)*Math.PI)
   c.fillStyle='#ff97b7';c.beginPath();c.ellipse(-10,-243,5+blow*9,blow*11,0,0,tau);c.fill()
   c.fillStyle='#451936';c.beginPath();c.ellipse(-10,-243,blow*6,blow*4,0,0,tau);c.fill()
  }
  c.restore()
  if(kiss>0)for(let i=0;i<3;i++){
   const t=fade((kiss-i*.105)/.78)
   c.globalAlpha=fade((1-t)*3)
   gift(c,'heart',-28-(287-i*136)*t,-243-(189+i*82)*t+Math.sin(t*7+i)*20,(79+i*20)*fade(t*6),.45*Math.sin(t*6+i))
  }
  c.globalAlpha=1
 }
}
