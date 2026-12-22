import {build} from 'esbuild'
import {cpSync,writeFileSync,mkdirSync,readFileSync,mkdtempSync} from 'node:fs'
import {join,resolve} from 'node:path'
const root=resolve('artifacts')
mkdirSync(root,{recursive:true})
const folder=mkdtempSync(join(root,'windows-'))
await build({entryPoints:['server/main.mjs'],bundle:true,format:'esm',target:'node24',platform:'node',banner:{js:"import {createRequire as taskifyRequire} from 'node:module';const require=taskifyRequire(import.meta.url)"},outfile:join(folder,'taskify.mjs')})
for(const path of ['dist','portfolio','Launch-Owner.cmd','Launch-Taskify-AI.cmd','Prepare-Local-AI.cmd','START-PL.txt'])cpSync(path,join(folder,path),{recursive:true})
cpSync('server/semantic.py',join(folder,'semantic.py'))
cpSync('scripts/setup-memory.py',join(folder,'setup-memory.py'))
const launch=readFileSync('Launch-Taskify.cmd','utf8').replace(/if not exist node_modules[^]*?node server\/main\.mjs --open/,'node taskify.mjs --open')
writeFileSync(join(folder,'Launch-Taskify.cmd'),launch.replace(/\r?\n/g,'\r\n'))
for(const name of ['LICENSE','THIRD_PARTY_NOTICES.txt'])cpSync(name,join(folder,name))
console.log(folder)
