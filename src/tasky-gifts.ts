import type {Gift} from './play-motion'
type Ctx=CanvasRenderingContext2D
// A closed heart with elliptical cross sections. Project the lit surface
// at a handful of angles and reuse the same small sprites for the kisses.
const hearts=new Map<number,HTMLCanvasElement>()
function heart(angle:number){
 const key=Math.round(angle*12)
 const ready=hearts.get(key)
 if(ready)return ready
 const surface=document.createElement('canvas')
 surface.width=surface.height=120
 const ctx=surface.getContext('2d')!
 const ca=Math.cos(key/12),sa=Math.sin(key/12)
 const point=(x:number,t:number)=>{
  const u=Math.abs(x),arch=Math.sqrt(1-(2*u-1)**2)
  const top=-.38-.56*arch,bottom=.98-1.36*u**1.34+.15*arch*u
  const y=(top+bottom)/2+(bottom-top)/2*Math.sin(t)
  const z=.58*Math.sqrt(1-x*x)*Math.cos(t)
  return {x:60+54*(x*ca+z*sa),y:59+54*y,z:z*ca-x*sa}
 }
 const slices=72,bands=44
 const cells=[]
 for(let i=0;i<slices;i++){
  const x=i*2/slices-1
  for(let j=0;j<bands;j++){
   const t=(j/bands-.5)*Math.PI*2,dx=2/slices,dt=2*Math.PI/bands
   const a=point(x,t),b=point(x+dx,t),c=point(x+dx,t+dt),d=point(x,t+dt)
   const ax=(b.x-a.x)/54,ay=(b.y-a.y)/54,az=b.z-a.z
   const bx=(d.x-a.x)/54,by=(d.y-a.y)/54,bz=d.z-a.z
   let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx
   if(nz<=0)continue
   const norm=Math.hypot(nx,ny,nz)
   nx/=norm;ny/=norm;nz/=norm
   const light=Math.max(0,-.43*nx-.67*ny+.61*nz)
   const gloss=Math.max(0,-.34*nx-.49*ny+.802*nz)**48
   const rim=(1-nz)**3*65
   const color='rgb('+(139+162*light+rim)+','+(4+43*light+180*gloss+rim)+','+(32+43*light+166*gloss+rim)+')'
   cells.push({a,b,c,d,color})
  }
 }
 cells.sort((a,b)=>a.a.z-b.a.z)
 for(const {a,b,c,d,color} of cells){
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.closePath()
  ctx.strokeStyle=ctx.fillStyle=color;ctx.lineWidth=1;ctx.stroke();ctx.fill()
 }
 hearts.set(key,surface)
 return surface
}
export function orb(c:Ctx,x:number,y:number,w:number,h:number,colour:string,shadow:string){
 const g=c.createRadialGradient(x-w*.38,y-h*.5,0,x,y,Math.max(w,h))
 g.addColorStop(0,'#fff9ef');g.addColorStop(.33,colour);g.addColorStop(1,shadow)
 c.fillStyle=g;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill()
}
export function gift(c:Ctx,kind:Gift,x:number,y:number,size:number,angle=0){
 c.save();c.translate(x,y);c.scale(size/100,size/100)
 if(kind==='heart')c.drawImage(heart(angle),-50,-50,100,100)
 if(kind==='balloon'){
  c.lineWidth=2;c.strokeStyle='#ffe2b9';c.beginPath();c.moveTo(0,23)
  c.bezierCurveTo(-9,32,15,45,0,48);c.stroke()
  orb(c,0,-10,32,37,'#ff88b4','#ad194e');orb(c,0,28,5,4,'#fe83ba','#d12172')
 }
 if(kind==='sweet'){
  c.rotate(-.34)
  for(const side of [-1,1]){
   c.save();c.scale(side,1)
   c.fillStyle='#49bedb';c.fill(new Path2D('M18 0L42 -20L48 -9L44 0L48 12L42 20Z'))
   c.fillStyle='#c3fbff';c.fill(new Path2D('M18 0L48 -9L44 0Z'));c.restore()
  }
  orb(c,0,0,27,27,'#ffe8ad','#d7652d')
  c.strokeStyle='#ef4969';c.lineWidth=6;c.beginPath()
  for(let i=0;i<110;i++)c.lineTo(Math.sin(i*.145)*i*.22,Math.cos(i*.145)*i*.22)
  c.stroke();orb(c,-10,-14,6,4,'#ffffff','#ffffff25')
 }
 if(kind==='flower'){
  c.strokeStyle='#48bc76';c.lineWidth=5;c.beginPath();c.moveTo(0,43);c.quadraticCurveTo(-10,20,2,-7);c.stroke()
  c.save();c.translate(7,25);c.rotate(-.6);orb(c,0,0,15,6,'#98ec75','#268340');c.restore()
  c.translate(0,-10)
  for(let i=0;i<8;i++){c.rotate(Math.PI/4);orb(c,0,-20,11,17,'#ffd7da','#de4c7b')}
  orb(c,0,0,14,14,'#ffe586','#e77923')
 }
 c.restore()
}
