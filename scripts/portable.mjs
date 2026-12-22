import {build} from 'esbuild'
import {cpSync,writeFileSync,mkdirSync,readFileSync,mkdtempSync} from 'node:fs'
import {join,resolve} from 'node:path'
const root=resolve('artifacts')
mkdirSync(root,{recursive:true})
const folder=mkdtempSync(join(root,'windows-'))
await build({entryPoints:['server/main.mjs'],bundle:true,format:'esm',target:'node24',platform:'node',outfile:join(folder,'taskify.mjs')})
for(const path of ['dist','portfolio','Launch-Owner.cmd','Launch-Taskify-AI.cmd','Prepare-Local-AI.cmd','START-PL.txt'])cpSync(path,join(folder,path),{recursive:true})
const launch=readFileSync('Launch-Taskify.cmd','utf8').replace(/if not exist node_modules[^]*?node server\/main\.mjs --open/,'node taskify.mjs --open')
writeFileSync(join(folder,'Launch-Taskify.cmd'),launch.replace(/\r?\n/g,'\r\n'))
const notices=['react','react-dom','scheduler','lucide-react','zod'].map(pkg=>pkg+'\n'+readFileSync('node_modules/'+pkg+'/LICENSE','utf8')).join('\n\n')
writeFileSync(join(folder,'Licences.txt'),notices)
console.log(folder)
