import {mkdir,copyFile,appendFile,readFile,writeFile,cp} from 'node:fs/promises'
await mkdir('dist',{recursive:true})
for(const file of ['icon.svg','style.css'])
  await copyFile('public/'+file,'dist/'+file)
await copyFile('cloud/app.js','dist/app.js')
await appendFile('dist/style.css',await readFile('cloud/style.css'))
import {build} from 'esbuild'
await build({entryPoints:['cloud/desktop.js'],bundle:true,minify:true,format:'esm',outfile:'dist/desktop.js'})
for(const file of ['LICENSE.txt','AUTHORS','docs'])await cp('node_modules/@novnc/novnc/'+file,'dist/novnc/'+file,{recursive:true})
await copyFile('cloud/manifest.webmanifest','dist/manifest.webmanifest')
const html=await readFile('public/index.html','utf8')
await writeFile('dist/index.html',html.replace('initial-scale=1','initial-scale=1,viewport-fit=cover').replace('</head>',`<meta name="theme-color" content="#0e1629">
<link rel="manifest" href="/manifest.webmanifest">
</head>`))
