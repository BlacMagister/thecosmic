import {schema,listSQL} from './profiles.js'
export {Relay} from './relay.js'
const encoder = new TextEncoder()
const cookie = "__Host-orbit2"
const ttl = 400*86400

function reply(status, data={}, token,remember=false) {
  const headers = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
  if(token !== undefined)
    headers['Set-Cookie'] = cookie+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict'+(!token?'; Max-Age=0':remember?'; Max-Age='+ttl:'')
  return Response.json(data,{headers,status})
}

async function hash(value) {
  return crypto.subtle.digest('SHA-256',encoder.encode(value))
}

async function handle(req,env) {
  const url = new URL(req.url)
  const path = url.pathname
  const ws=req.headers.get('Upgrade')?.toLowerCase()==='websocket'
  const relay=()=>env.RELAY.get(env.RELAY.idFromName('owner'))
  if(path==='/api/agent'&&ws){
    const auth=req.headers.get('Authorization')||''
    if(!/^Bearer [a-f0-9]{64}$/.test(auth))return reply(401)
    const key=await env.DB.prepare('SELECT 1 FROM browser_key WHERE id=1 AND digest=?').bind(await hash(auth.slice(7))).first()
    if(!key)return reply(401)
    return relay().fetch('https://relay/agent',{headers:{Upgrade:'websocket'}})
  }
  if(!['/api/login','/api/logout','/api/room','/api/list','/api/open','/api/create','/api/edit','/api/remote','/api/pair','/api/status'].includes(path)) return reply(404)
  if(req.headers.get('Origin')!==url.origin)return reply(403)
  if(path==='/api/remote'?!ws:(req.method!=='POST'||req.headers.get('Content-Type')!=='application/json')) return reply(403)
  if(!env.DB || !env.COSMIC_PASSWORD || env.COSMIC_PASSWORD.length<16) return reply(503)
  if(path==='/api/login'||path==='/api/pair'){
    const check = await env.LOGIN.limit({key:req.headers.get('CF-Connecting-IP') || 'local'})
    if(!check.success) return reply(429)
  }
  const limit = path==='/api/room'?256000:4096
  if(Number(req.headers.get('Content-Length') ?? 0)>limit) return reply(413)
  let body={tab:url.searchParams.get("tab")}
  if(!ws){
  const reader = req.body?.getReader()
  if(!reader) return reply(400)
  const chunks=[]
  let size=0
  while(true){
    const {done,value}=await reader.read()
    if(done) break
    if((size+=value.length)>limit) return reply(413)
    chunks.push(value)
  }
  body = await new Response(new Blob(chunks)).json().catch(()=>null)
  if(!body || typeof body!=='object') return reply(400)
  }
  const db = env.DB
  const now = Math.floor(Date.now()/1000)
  const sessionHash = token=>hash(token+':'+env.COSMIC_PASSWORD)
  if(path==='/api/login'){
    if(typeof body.password!=='string' || !crypto.subtle.timingSafeEqual(
      await hash(body.password),await hash(env.COSMIC_PASSWORD))) return reply(401)
    const remember=body.remember===true
    const expires=now+(remember?ttl:3600)
    const token = (remember?"a-":"b-")+crypto.randomUUID()+crypto.randomUUID()
    const results = await db.batch([
      ...schema(db),
      db.prepare('DELETE FROM sessions WHERE expires<=?').bind(now),
      db.prepare('INSERT INTO sessions VALUES(?,?)').bind(await sessionHash(token),expires),
      db.prepare(listSQL)
    ])
    return reply(200,{profiles:results.at(-1).results,expires},token,remember)
  }
  const token = req.headers.get('Cookie')?.match(/(?:^|; *)__Host-orbit2=([a-f0-9-]{74})(?:;|$)/)?.[1]
  if(!token) return reply(401)
  const id = await sessionHash(token)
  if(path==='/api/logout'){
    await db.prepare('DELETE FROM sessions WHERE id=?').bind(id).run()
    await relay().fetch('https://relay/lock').catch(()=>{})
    return reply(200,{},'')
  }
  const session = await db.prepare('SELECT expires FROM sessions WHERE id=? AND expires>?').bind(id,now).first()
  if(!session) return reply(401)
  const renew=token.startsWith("a-") && session.expires<now+ttl-3600
  if(renew){
    session.expires=now+ttl
    await db.prepare('UPDATE sessions SET expires=? WHERE id=?').bind(session.expires,id).run()
  }
  const ok=data=>reply(200,data,renew?token:undefined,true)
  const {tab,profile,name,avatar,ticket,version,message}=body
  if(typeof tab!=='string'|| !/^[a-f0-9-]{36}$/.test(tab)) return reply(400)
  if(path==='/api/remote'){
    const row=await db.prepare('SELECT profile,ticket FROM profile_sessions WHERE parent=? AND tab=?')
      .bind(id,tab).first()
    if(!row||String(row.profile)!==url.searchParams.get('profile'))return reply(403)
    return relay().fetch('https://relay/viewer',{headers:{Upgrade:'websocket',
      session:JSON.stringify({...row,tab,parent:[...new Uint8Array(id)]})}})
  }
  if(path==='/api/status'){
    const exists=await db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='browser_key'").first()
    const paired=!!(exists && await db.prepare('SELECT 1 FROM browser_key WHERE id=1').first())
    const state=paired?await (await relay().fetch('https://relay/status')).json():{online:false,busy:false}
    return ok({...state,paired})
  }
  if(path==='/api/pair'){
    if(typeof body.key!=='string'||!/^[a-f0-9]{64}$/.test(body.key))return reply(400)
    if(typeof body.password!=='string'||!crypto.subtle.timingSafeEqual(await hash(body.password),await hash(env.COSMIC_PASSWORD)))return reply(401)
    await db.batch([
      db.prepare('CREATE TABLE IF NOT EXISTS browser_key(id INTEGER PRIMARY KEY,digest BLOB NOT NULL)'),
      db.prepare('INSERT OR REPLACE INTO browser_key VALUES(1,?)').bind(await hash(body.key))
    ])
    await relay().fetch('https://relay/reset')
    return ok({})
  }
  if(path==='/api/list'){
    const [,data]=await db.batch([
      db.prepare('DELETE FROM profile_sessions WHERE parent=? AND tab=?').bind(id,tab),
      db.prepare(listSQL)
    ])
    return ok({profiles:data.results,...session})
  }
  if(path==='/api/open'){
    if(!Number.isSafeInteger(profile)) return reply(400)
    const next=crypto.randomUUID()
    const [,data]=await db.batch([
      db.prepare(`INSERT OR REPLACE INTO profile_sessions(parent,tab,profile,ticket)
        SELECT ?,?,id,? FROM profiles WHERE id=?`).bind(id,tab,next,profile),
      db.prepare('SELECT * FROM profiles WHERE id=?').bind(profile)
    ])
    if(!data.results.length) return reply(404)
    return ok({...session,...data.results[0],ticket:next})
  }
  if(path==='/api/create'||path==='/api/edit'){
    if(typeof name!=='string'||!name.trim()||name.length>32||
       !Number.isInteger(avatar)||avatar<0||avatar>7) return reply(400)
    const query = path==='/api/create'
      ? db.prepare('INSERT OR IGNORE INTO profiles(name,avatar,message) VALUES (?,?,?) RETURNING id')
        .bind(name.trim(),avatar,'Selamat datang di semestamu.')
      : db.prepare('UPDATE OR IGNORE profiles SET name=?,avatar=? WHERE id=? RETURNING id')
        .bind(name.trim(),avatar,profile)
    const [changed,data]=await db.batch([query,db.prepare(listSQL)])
    if(!changed.results.length) return reply(409)
    return ok({profiles:data.results,savedId:changed.results[0].id,...session})
  }
  if(typeof message!=='string'||!message.trim()||message.length>300||
    !Number.isSafeInteger(profile)||!Number.isSafeInteger(version)||typeof ticket!=='string') return reply(400)
  const {notes='',links=[]}=body.content??{}
  if(typeof notes!=='string'||notes.length>30000||!Array.isArray(links)||links.length>100||
    links.some(l=>!l||typeof l.name!=='string'||l.name.length>80||typeof l.url!=='string'||
      l.url.length>2048||!/^https?:\/\//i.test(l.url)||!URL.canParse(l.url))) return reply(400)
  const content=JSON.stringify({notes,links})
  if(content.length>60000) return reply(413)
  const result=await db.prepare(`UPDATE profiles SET message=?,content=?,version=version+1
    WHERE id=? AND version=? AND EXISTS (
      SELECT 1 FROM profile_sessions WHERE parent=? AND tab=? AND ticket=? AND profile=profiles.id
    ) RETURNING version`).bind(message,content,profile,version,id,tab,ticket).first()
  return result ? ok(result) : reply(409)
}
export default {async fetch(req,env){
  try {return await handle(req,env)} catch {return reply(500)}
}}
