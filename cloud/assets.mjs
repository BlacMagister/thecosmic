import {mkdir,copyFile,appendFile,readFile} from 'node:fs/promises'
await mkdir('dist',{recursive:true})
for(const file of ['index.html','icon.svg','style.css'])
  await copyFile('public/'+file,'dist/'+file)
await copyFile('cloud/app.js','dist/app.js')
await appendFile('dist/style.css',await readFile('cloud/style.css'))
import {build} from 'esbuild'
import {cp} from 'node:fs/promises'
await build({entryPoints:['cloud/desktop.js'],bundle:true,minify:true,format:'esm',outfile:'dist/desktop.js'})
for(const file of ['LICENSE.txt','AUTHORS','docs'])await cp('node_modules/@novnc/novnc/'+file,'dist/novnc/'+file,{recursive:true})
