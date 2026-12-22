import sharp from 'sharp'
for(const [size,name] of [[512,'icon512'],[192,'icon192'],[180,'apple'],[512,'maskable']]){
 const mask=name==='maskable'
 await sharp('public/mark.svg').resize(mask?380:size).extend(mask?{top:66,bottom:66,left:66,right:66,background:'#f3f4f6'}:{top:0,bottom:0,left:0,right:0}).flatten({background:'#f3f4f6'}).png().toFile('public/'+name+'.png')
}
