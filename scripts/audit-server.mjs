import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const folder=mkdtempSync(join(tmpdir(),'taskify-layout-'))
process.env.TASKIFY_TEST='yes'
process.env.TASKIFY_DATA=folder
process.on('exit',()=>{try{rmSync(folder,{recursive:true,force:true})}catch{}})
export const {server}=await import('../server/main.mjs')
