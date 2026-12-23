import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const read=path=>readFileSync(path,'utf8').replace(/\r\n/g,'\n').trimEnd()
const names=['react','react-dom','scheduler','lucide-react','zod','nodemailer','xstate','minisearch']
const noticeFile='THIRD_PARTY_NOTICES.txt'

export function renderNotices(){
 const deps=JSON.parse(read('package.json')).dependencies
 for(const pkg of Object.keys(deps)){
  if(!names.includes(pkg))throw Error('Review the licence for the new dependency '+pkg)
 }
 const notices=names.map(pkg=>{
  const dir='node_modules/'+pkg+'/'
  const {version}=JSON.parse(read(dir+'package.json'))
  const heading=pkg+' '+version
  return [heading,'='.repeat(heading.length),'',read(dir+(pkg==='minisearch'?'LICENSE.txt':'LICENSE'))].join('\n')
 })
 return ['Third-party software distributed with Taskify',...notices].join('\n\n')+'\n'
}

export function bundleNotices(){
 const terms=read('LICENSE')
 const notices=renderNotices()
 if(notices.trimEnd()!==read(noticeFile))throw Error('Run npm run notices and review the changed licences.')
 writeFileSync('dist/LICENSE.txt',terms+'\n')
 writeFileSync('dist/'+noticeFile,notices)
 // The HTML also travels on its own and inside the phone builds.
 const text=terms+'\n\n'+notices
 if(text.includes('-->')||text.includes('<!--'))throw Error('Review the licence text before embedding it in HTML.')
 return '<!--\n'+text+'-->\n'
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 writeFileSync(noticeFile,renderNotices())
}
