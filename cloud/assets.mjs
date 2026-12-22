import {mkdir,copyFile,appendFile,readFile} from 'node:fs/promises'
await mkdir('dist',{recursive:true})
for(const file of ['index.html','icon.svg','style.css'])
  await copyFile('public/'+file,'dist/'+file)
await copyFile('cloud/app.js','dist/app.js')
await appendFile('dist/style.css',await readFile('cloud/style.css'))
