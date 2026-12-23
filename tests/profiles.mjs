import assert from 'node:assert/strict'
const origin='http://localhost:8787'
let cookie=''
async function api(path,data={},status=200){
  const res=await fetch(origin+'/api/'+path,{method:'POST',headers:{origin,cookie,'Content-Type':'application/json'},body:JSON.stringify(data)})
  if(res.headers.get('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
  assert.equal(res.status,status,path+' '+res.status)
  return res.json()
}
const tab=crypto.randomUUID(),other=crypto.randomUUID()
await api('list',{tab},401)
const {profiles}=await api('login',{password:process.env.TEST_PASSWORD})
const connection=await api('status',{tab})
assert.equal(typeof connection.paired,'boolean')
const first=profiles[0].id
const name='Test '+Date.now()
const {savedId}=await api('create',{tab,name,avatar:2})
const second=(await api('list',{tab})).profiles.at(-1).id
assert.equal(second,savedId)
assert.equal((await api('status',{tab:other})).paired,connection.paired)
const a=await api('open',{tab,profile:first})
const b=await api('open',{tab:other,profile:second})
const update={tab,profile:first,ticket:a.ticket,version:a.version,message:'Testing A',content:{}}
await api('room',{...update,profile:second,version:b.version},409)
await api('room',{...update,tab:other},409)
await api('room',update)
await api('room',update,409)
await api('list',{tab})
await api('room',{...update,version:a.version+1},409)
assert.equal((await api('open',{tab,profile:second})).message,b.message)
assert.equal((await api('open',{tab,profile:first})).message,'Testing A')
const old=cookie
await api('logout',{tab})
cookie=old
await api('list',{tab},401)
console.log('PASS')
