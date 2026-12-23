import {pose,renderTeddy} from './teddy'
import {gift} from './tasky-gifts'
import type {Action,Frame,Point} from './play-motion'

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
 const mask=new Path2D('M0 0H440V203Q372 269 219 268Q68 269 0 203Z')
 function patch(x:number,y:number,w:number,height:number,u:number,v:number,rx:number,ry:number,angle=0,depth=0){
  c.save();c.translate(x,y);c.rotate(angle)
  c.beginPath();c.ellipse(0,0,w,height,0,0,tau);c.clip()
  c.drawImage(atlas,u-rx,v-ry,rx*2,ry*2,-w,-height,2*w,2*height)
  if(depth){
   c.scale(w,height)
   const light=c.createRadialGradient(-.31,-.37,.11,0,0,1.07)
   light.addColorStop(0,'#ffffff18');light.addColorStop(.53,'#24182e00')
   light.addColorStop(1,'rgba(29,21,35,'+depth+')')
   c.fillStyle=light;c.fillRect(-1,-1,2,2)
  }
  c.restore()
 }
 // Turn the visor around the curved skull. The rear uses the plush's
 // own fur, with a stitched centre line and the plain backs of both ears.
 function turnedHead(back:number,direction:number){
  const angle=back*Math.PI,profile=Math.sin(angle)
  const radius=150-21*profile
  for(const s of [-1,1]){
   const x=s*113*Math.cos(angle)-direction*44*profile
   patch(x,-83,55,60,176,78,24,24,s*.23,.46)
  }
  c.save()
  c.beginPath()
  c.moveTo(0,-116)
  c.bezierCurveTo(radius*.68,-116,radius,-40,radius,23)
  c.bezierCurveTo(radius,100,radius*.57,108,0,108)
  c.bezierCurveTo(-radius*.57,108,-radius,100,-radius,23)
  c.bezierCurveTo(-radius,-40,-radius*.68,-116,0,-116)
  c.clip()
  patch(0,0,radius*1.12,144,178,78,25,25,0,.42)
  const seam=-direction*profile*radius
  c.beginPath();c.moveTo(0,-116);c.bezierCurveTo(seam*1.38,-93,seam*1.38,86,0,109)
  c.lineWidth=4;c.strokeStyle='#473c494a';c.stroke()
  c.setLineDash([3,5]);c.lineWidth=2.6;c.strokeStyle='#fffbf6bd';c.stroke()
  if(back<.53){
   const width=117*Math.cos(back*Math.PI/.53/2)
   const center=direction*radius*Math.sin(angle)
   c.beginPath();c.ellipse(center,16,width,58,0,0,tau);c.clip()
   c.drawImage(atlas,103,115,234,119,center-width,-42,width*2,116)
  }
  c.restore()
 }
 const limb=(x:number,y:number,tx:number,ty:number,r:number,bend:number)=>{
  const dx=tx-x,dy=ty-y
  // Bend perpendicular to the line of reach so elbows also articulate
  // on a horizontal reach, and ease the bend as the limb straightens.
  const d=Math.hypot(dx,dy)
  const offset=bend*Math.sqrt(Math.max(.08,1-(d/190)**2))/Math.max(1,d)
  const midX=(x+tx)*.5+Math.abs(dy)*offset,midY=(y+ty)*.5-dx*offset*Math.tanh(dy/30)
  const bone=(ax:number,ay:number,bx:number,by:number)=>{
   const len=Math.hypot(ax-bx,ay-by)
   patch((ax+bx)/2,(ay+by)/2,r,r+len/2,119,304,27,22,Math.atan2(ax-bx,by-ay),.17)
  }
  bone(x,y,midX,midY);bone(midX,midY,tx,ty)
 }
 return (f:Frame,act:Action,age:number)=>{
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height)
  c.setTransform(canvas.width/1320,0,0,canvas.height/1320,canvas.width/2,canvas.height*2/3)
  const {stand,hold,kiss,smile,turn,hang,air,wave,offer,pull,back}=f
  const balloon=act==='balloon'||act==='flight'
  const walking=f.phase==='walk'||f.phase==='buttons'||f.phase==='deliver'
  const side=stand*Math.abs(turn)
  const weight=f.sway
  const hipX=weight*19
  const hipY=-96-51*stand+f.crouch*30-Math.abs(weight)*4
  const twist=walking?Math.sin(Math.PI*f.steps):0
  const shoulderX=hipX+(f.lean+f.roll)*70
  const shoulderY=hipY-53
  const headX=shoulderX+(f.lean+f.roll*.6)*110
  const headY=hipY-186+12*hold+f.crouch*8
  const p=pose('idle',0)
  p.yaw=turn*.374+twist*.04+f.shake*.38+hold*.045*Math.sin(age*3)
  p.pitch=f.nod+stand*.035
  p.gazeX=turn*10+f.shake*8;p.gazeY=f.nod*46
  p.happy=smile;p.blink=Math.max(0,f.phase==='hug'?hold*1.7-.83:0,Math.sin(age*2.1)**70)
  if(back<.1){pixels.data.set(render(p));h.putImageData(pixels,0,0)}
  function shade(x:number,y:number,w:number,opacity:number){
   c.save();c.translate(x,y);c.scale(w,10)
   const g=c.createRadialGradient(0,0,0,0,0,1)
   g.addColorStop(0,'rgba(0,0,10,'+opacity+')');g.addColorStop(1,'transparent')
   c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
  }
  if(!pull&&!f.reach)shade(0,-2,156,.41*(1-hang)*(1-air))
  c.save();c.translate(0,-120);c.rotate(f.tilt);c.translate(0,120)
  const leg=(s:number)=>{
   const foot=f.feet[s===-1?0:1]
   const fx=s*(88-32*stand-31*side)+foot.x+hang*Math.sin(age*4+s)*21-air*s*35
   const fy=foot.y-53+stand*20-air*(34+s*13)-hang*(12+9*Math.sin(age*5+s))
   const knee=turn*(13*stand+Math.max(0,-foot.y)*.5+air*23)
   if(foot.load>0)shade(fx,0,71,foot.load*.58)
   limb(hipX+s*(47-side*20),hipY+47,fx,fy,36,knee)
   const angle=foot.pitch+s*.16*(1-stand)+hang*s*.24+air*.25*s
   // Seated soles turn down as the legs straighten. The ankle rolls from
   // heel to toe only while that paw is off the ground.
   c.save();c.translate(fx,fy);c.rotate(angle)
   patch(0,0,59-stand*6,53-stand*20,220+s*88,381,58,51)
   if(stand){
    c.globalAlpha=stand
    patch(turn*4,-6,51,28,221+s*101,308,26,17,0,.25)
    c.globalAlpha=1
   }
   c.restore()
  }
  const paw=(s:number)=>{
   const j=s===-1?0:1
   const taking=act==='flower'&&f.phase==='flower'&&f.exchange<.5
   const giftArm=act==='flower'?(taking?s===1:s===-1):balloon?s===1:true
   const carry=giftArm?hold:0
   const swing=walking?-f.feet[j].x*.98:0
   let x=s*(102-38*side)+swing*(1-carry)+shoulderX
   let y=shoulderY+34+stand*49-Math.abs(swing)*.28
   if(balloon&&s>0){
    x+=(153-x)*carry;y+=(-171-85*hang-y)*carry
   }else if(act==='flower'&&giftArm){
    x+=(s*110+hipX-x)*carry-60*offer
    y+=(hipY-13-y)*carry-31*offer
   }else{
    x+=(s*67-x)*carry;y+=(-151-y)*carry
   }
   if(s===1&&wave>0){
    x+=(171+Math.sin(age*12)*36-x)*wave
    y+=(-240+Math.cos(age*12)*15-y)*wave
   }
   if(f.phase==='flower'){
    x+=s*f.reach*32
    y+=23*f.reach
   }else{
    x+=s*(62*f.reach+37*air+54*pull)
    y-=f.reach*98+187*f.grip[j]+air*32
   }
   return {x,y}
  }
  const arm=(s:number,end:Point,front:boolean)=>{
   const x=shoulderX+s*(87-side*29)
   if(!front)limb(x,shoulderY-6,end.x,end.y,34,s*(14+hold*15+wave*20)-turn*17*stand)
   else patch(end.x,end.y,38,37,220+s*102,306,29,21,s*hold*.6,.32)
  }
  const far=turn<0?-1:1,near=-far
  const l=paw(-1),r=paw(1)
  if(stand>.5)leg(far)
  const rear=back>.5
  const behind=!rear&&side>.6&&!pull&&!hold&&!f.reach
  const blossom=(behindBack:boolean)=>{
   if(act!=='flower'||hold<=0)return
   const first=f.phase==='flower'&&f.exchange<.5
   const hand=first?r:l
   const hidden=f.phase==='flower'?f.reach:0
   if(behindBack!==(hidden>.32))return
   c.save()
   c.globalAlpha=fade(hold*4)
   const s=first?1:-1
   c.translate(hand.x+s*(32-126*hidden),hand.y-55+77*hidden)
   c.rotate(s*(.34+hidden)+.11*Math.sin(age*4))
   gift(c,act,0,0,fade(hold*3)*(152+99*offer))
   c.restore()
  }
  blossom(true)
  if(behind){arm(far,far===1?r:l,false);arm(far,far===1?r:l,true)}
  if(rear){
   arm(-1,l,false);arm(1,r,false)
   arm(-1,l,true);arm(1,r,true)
   leg(near)
   patch(hipX,hipY-31,110-11*side,98,178,78,25,25,f.roll+f.lean,.39)
   const tailX=hipX+(turn<0?1:-1)*97*Math.sin(back*Math.PI)
   shade(tailX,hipY+52,46,.37)
   patch(tailX,hipY+25,32,31,177,78,22,22,0,.41)
  }else{
   patch(hipX,hipY-31,110-11*side,98,219+turn*9,313,54,50,f.roll+f.lean,.3)
   if(stand<=.5){leg(-1);leg(1)}else leg(near)
   if(behind)arm(near,near===1?r:l,false)
   else{arm(-1,l,false);arm(1,r,false)}
  }
  shade(headX,headY+103,112,.30)
  c.save();c.translate(headX,headY);c.rotate(f.roll*.44+f.shake*.078)
  if(back<.1){
   c.translate(-220,-158);c.clip(mask);c.drawImage(head,0,0,440,440)
  }else turnedHead(back,turn<0?-1:1)
  c.restore()
  if(rear){c.restore();return}
  if(hold>0){
   c.save()
   c.globalAlpha=fade(hold*3)
   if(act==='heart'||act==='sweet'){
    c.translate(0,-127-7*hold);c.rotate(.105*Math.sin(age*3))
    c.shadowColor='#30061b77';c.shadowBlur=4;c.shadowOffsetY=3
    gift(c,act,0,0,hold*173*(1+.046*Math.sin(age*7)),.51*Math.cos(age*2.1))
   }else if(act==='flower'){
    blossom(false)
   }else if(balloon){
    const x=155+Math.sin(age*2.2)*31-42*hang,y=-417-77*hang-215*f.fly
    c.strokeStyle='#ffe3c7';c.lineWidth=3;c.beginPath();c.moveTo(r.x,r.y-200*f.fly)
    c.quadraticCurveTo(204-44*hang,-280-204*f.fly,x,y+36);c.stroke()
    gift(c,'balloon',x,y,hold*211)
   }
   c.restore()
  }
  if(behind)arm(near,near===1?r:l,true)
  else{arm(-1,l,true);arm(1,r,true)}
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
