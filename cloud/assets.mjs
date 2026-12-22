import {mkdir,copyFile} from 'node:fs/promises'
await mkdir('dist',{recursive:true})
for(const file of ['index.html','icon.svg','style.css'])
  await copyFile('public/'+file,'dist/'+file)
await copyFile('cloud/app.js','dist/app.js')
