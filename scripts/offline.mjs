import net from 'node:net'

// For rehearsals. A connection to anything but this computer fails, whichever
// module or library asks for it. Counted, so that a run can prove there were none.
export const blocked=[]
const local=host=>!host||['localhost','127.0.0.1','::1'].includes(host)
export function goOffline(){
 const connect=net.Socket.prototype.connect
 net.Socket.prototype.connect=function(...args){
  const given=Array.isArray(args[0])?args[0][0]:args[0],host=given&&typeof given==='object'?given.path?undefined:given.host:typeof args[1]==='string'?args[1]:undefined
  if(!local(host)){blocked.push(String(host));const error=Error('Offline rehearsal blocked '+host);process.nextTick(()=>this.destroy(error));return this}
  return connect.apply(this,args)
 }
 return ()=>{net.Socket.prototype.connect=connect}
}
