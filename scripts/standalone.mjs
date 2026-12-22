import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {buildSync} from 'esbuild'
import {bundleNotices} from './notices.mjs'
const assets='artifacts'
mkdirSync(assets,{recursive:true})
function inlineScript(path){
 const result=buildSync({entryPoints:['dist'+path],bundle:true,write:false,format:'esm',minify:true,charset:'utf8',target:'es2020'})
 return result.outputFiles[0].text
}
const html=readFileSync('dist/index.html','utf8')
 .replace(/<link[^>]+(?:manifest|icon|modulepreload)[^>]*>/g,'')
 .replace(/<link rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/,(_,path)=>'<style>'+readFileSync('dist'+path,'utf8')+'</style>')
 .replace(/<script[^>]+src="([^"]+)"[^>]*><\/script>/,(_,path)=>'<script type="module">'+inlineScript(path).replace(/<\/script/gi,'<\\/script').replaceAll('"/mark.svg"','"mark.svg"')+'</script>')
 .replace('<div id="root"></div>','<div id="root"></div>')
const logo='data:image/svg+xml;base64,'+readFileSync('public/mark.svg').toString('base64')
const tasky='data:image/png;base64,'+readFileSync('public/tasky.png').toString('base64')
const notices=bundleNotices()
const standalone=html.replaceAll('"mark.svg"','"'+logo+'"').replaceAll('"/tasky.png"','"'+tasky+'"')
writeFileSync(assets+'/Taskify.html',standalone.replace('</body>',()=>notices+'</body>'))
