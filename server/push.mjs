import {generateKeyPairSync,sign,createPrivateKey} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
// An empty push is only a wake-up signal. The service worker fetches an authenticated inbox.
export function setupPush(folder,db){
 const file=folder+'/webpush.json'
 if(!existsSync(file))writeFileSync(file,JSON.stringify(generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey.export({format:'jwk'})),{mode:0o600})
 const jwk=JSON.parse(readFileSync(file))
 const key=createPrivateKey({key:jwk,format:'jwk'})
 const pub=Buffer.concat([Buffer.of(4),Buffer.from(jwk.x,'base64url'),Buffer.from(jwk.y,'base64url')]).toString('base64url')
 const part=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
 function origin(endpoint){
  const u=new URL(endpoint)
  if(u.protocol!=='https:'||u.port||u.username||u.password||!(/^(fcm\.googleapis\.com|(?:[\w-]+\.)*push\.apple\.com|(?:[\w-]+\.)*push\.services\.mozilla\.com|(?:[\w-]+\.)*notify\.windows\.com)$/.test(u.hostname)))throw Error('Unsupported push provider')
  return u.origin
 }
 async function deliver(endpoint){
  const body=part({typ:'JWT',alg:'ES256'})+'.'+part({aud:origin(endpoint),exp:Math.floor(Date.now()/1000)+3600,sub:process.env.VAPID_CONTACT||'mailto:admin@localhost.localdomain'})
  const signature=sign('sha256',Buffer.from(body),{key,dsaEncoding:'ieee-p1363'}).toString('base64url')
  const result=await fetch(endpoint,{method:'POST',headers:{TTL:'300',Urgency:'high',Authorization:'vapid t='+body+'.'+signature+', k='+pub},redirect:'error',signal:AbortSignal.timeout(9000)})
  if([410,404].includes(result.status))db.prepare('DELETE FROM devices WHERE endpoint=?').run(endpoint)
  return result.ok
 }
 db.exec('CREATE TABLE IF NOT EXISTS devices(endpoint TEXT PRIMARY KEY, uid INTEGER, sid TEXT, due INTEGER, retries INTEGER DEFAULT 0); CREATE INDEX IF NOT EXISTS dueIndex ON devices(due);')
 let busy=false
 async function tick(){
  if(busy)return
  busy=true
  try{
   const now=Date.now()
   db.prepare('DELETE FROM devices WHERE sid NOT IN (SELECT sid FROM sessions WHERE expires>?)').run(now)
   for(const device of db.prepare('SELECT * FROM devices WHERE due IS NOT NULL AND due<=? AND retries<4 LIMIT 60').all(now)){
    const sent=await deliver(device.endpoint).catch(()=>false)
    db.prepare('UPDATE devices SET due=?, retries=retries+1 WHERE endpoint=? AND due=?').run(sent?null:now+30000,device.endpoint,device.due)
   }
  }finally{busy=false}
 }
 if(process.env.TASKIFY_TEST!=='yes')setInterval(()=>tick().catch(()=>console.warn('Reminder service unavailable')),15000).unref()
 return {pub,origin,deliver}
}
