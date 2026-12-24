// Offline transfer for a running Taskify instance on Windows. Only a public key
// goes into the temporary page. The private half lives in this process only.
import {generateKeyPairSync,privateDecrypt,randomBytes,constants} from 'node:crypto'
import {existsSync,statSync,writeFileSync,readFileSync,unlinkSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {homedir} from 'node:os'
import {setTimeout as delay} from 'node:timers/promises'
import {profileName,saveCloudProfile,getCloudConfig,model,requestAI} from '../server/cloud.mjs'
import {guardCloud} from './request-budget.mjs'

const account=process.argv[2]
const demo=process.argv.includes('--trial')
if(process.platform!=='win32'||!/^[a-f0-9]{32}$/i.test(account))throw Error('Enter the Cloudflare account ID.')
const folder=resolve(process.env.TASKIFY_DATA||'.taskify')
if(!demo&&existsSync(join(folder,profileName)))throw Error('A profile already exists.')
const name='Taskify-connect-'+randomBytes(8).toString('hex')
const packet=join(homedir(),'Downloads',name+'.bin')
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:3072})
const pub=publicKey.export({type:'spki',format:'der'}).toString('base64')
const page=resolve('dist',name+'.html'),script=resolve('dist',name+'.js')
const expiry=Date.now()+15*60*1000
const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'unsafe-inline\'; form-action \'none\'; connect-src \'none\'"><title>Taskify · Windows pairing</title>'+
 '<style>body{background:#101113;color:white;font:16px/1.55 system-ui;margin:12vh auto;padding:22px;max-width:480px}main{background:#ffffff0c;border:1px solid #ffffff30;border-radius:24px;padding:32px}input,button{box-sizing:border-box;display:block;width:100%;margin-top:12px;border:1px solid #ffffff35;background:#111;color:white;padding:14px;border-radius:14px}button{font-weight:600;color:#131313;background:white}p{color:#ccc}</style>'+
 '<main><small>DevDul · Taskify</small><h1>Pair Workers AI</h1><p>One-time encrypted transfer to Taskify on this PC. Only an encrypted file goes to Downloads. No requests leave this page.</p>'+
 (demo?'<p>Trial with sample data only</p>':'<label>Workers AI token<input type="password" autocomplete="off" maxlength="220"></label>')+
 '<button disabled>Save encrypted transfer</button><p role="status"></p></main><script src="/'+name+'.js"></script>'
const js=[
 'const button=document.querySelector("button"),field=document.querySelector("input"),statusLine=document.querySelector("[role=status]");',
 'if(location.hostname==="127.0.0.1"&&Date.now()<'+expiry+'&&crypto.subtle)button.disabled=false;',
 'button.onclick=async()=>{',
 'button.disabled=true;',
 'try{',
 'if(Date.now()>='+expiry+')throw Error();',
 'const value=field?field.value.trim():"pairing-trial";',
 'if(field&&!/^[a-zA-Z0-9_\\-.]{20,220}$/.test(value))throw Error();',
 'const key=await crypto.subtle.importKey("spki",Uint8Array.from(atob("'+pub+'"),c=>c.charCodeAt(0)),{name:"RSA-OAEP",hash:"SHA-256"},false,["encrypt"]);',
 'const sealed=await crypto.subtle.encrypt({name:"RSA-OAEP"},key,new TextEncoder().encode(value));',
 'if(field)field.value="";',
 'const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([sealed],{type:"application/octet-stream"}));a.download="'+name+'.bin";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000);',
 'statusLine.textContent="Encrypted transfer created. Check the Taskify connector for verification.";',
 '}catch{statusLine.textContent="Check the token or restart the local pairing tool.";button.disabled=false}};'
].join('\n')
function cleanup(){
 for(const file of [page,script])if(existsSync(file))unlinkSync(file)
}
process.on('exit',cleanup)
writeFileSync(script,js,{flag:'wx'})
writeFileSync(page,html,{flag:'wx'})
console.log('Open http://127.0.0.1:'+(process.env.PORT||4173)+'/'+name+'.html')
while(!existsSync(packet)&&Date.now()<expiry)await delay(650)
if(!existsSync(packet)||statSync(packet).size!==384)throw Error('No valid encrypted transfer received.')
const token=privateDecrypt({key:privateKey,padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},readFileSync(packet)).toString()
cleanup()
if(demo){
 if(token!=='pairing-trial')throw Error('Unexpected trial data.')
 console.log('Offline encrypted transfer verified.')
}else{
 const config={account,token,free:true}
 saveCloudProfile(folder,config)
 if(getCloudConfig(folder,{})?.token!==token)throw Error('Could not confirm the Windows profile.')
 console.log('Taskify profile protected by Windows and verified.')
 try{
  guardCloud('pair-cloud',{model})
  const result=await requestAI(config,{instructions:'Respond with READY.',input:'Planner check.',max_output_tokens:1100})
  if(result.text)console.log('GPT-OSS 120B replied.')
 }catch(error){console.log(/^Workers AI HTTP \d+$/.test(error.message)?error.message:'No complete model response.')}
}
