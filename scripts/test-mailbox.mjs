import {createServer} from 'node:net'
import {createInterface} from 'node:readline'
import {once} from 'node:events'

// Minimal loopback-only SMTP receiver used by the local browser and delivery tests.
export async function mailbox(){
 const messages=[]
 const server=createServer(socket=>{
  socket.on('error',()=>{})
  const send=line=>socket.write(line+'\r\n')
  let body
  send('220 localhost test mailbox')
  createInterface({input:socket,crlfDelay:Infinity}).on('line',line=>{
   if(body){
    if(line!=='.'){body.push(line);return}
    messages.push(body.join('\n'))
    body=undefined
    send('250 accepted')
   }else if(/^DATA$/i.test(line)){body=[];send('354 ready')}
   else if(/^QUIT$/i.test(line))socket.end('221 bye\r\n')
   else send('250 localhost')
  })
 })
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 return {messages,port:String(server.address().port),close:()=>server.close()}
}
