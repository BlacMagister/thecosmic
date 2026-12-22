const encoder = new TextEncoder()
const cookie = '__Host-orbit'
const ttl = 3600

function reply(status, data={}, token) {
  const headers = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
  if(token !== undefined)
    headers['Set-Cookie'] = cookie+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+(token?ttl:0)
  return Response.json(data,{headers,status})
}

async function hash(value) {
  return crypto.subtle.digest('SHA-256',encoder.encode(value))
}

async function handle(req,env) {
  const url = new URL(req.url)
  const path = url.pathname
  if(!['/api/login','/api/logout','/api/room'].includes(path)) return reply(404)
  if(req.method!=='POST' || req.headers.get('Origin')!==url.origin ||
     req.headers.get('Content-Type')!=='application/json') return reply(403)
  if(!env.DB || !env.COSMIC_PASSWORD || env.COSMIC_PASSWORD.length<16) return reply(503)
  if(path==='/api/login'){
    const check = await env.LOGIN.limit({key:req.headers.get('CF-Connecting-IP') || 'local'})
    if(!check.success) return reply(429)
  }
  if(Number(req.headers.get('Content-Length') ?? Infinity)>4096) return reply(413)
  const body = await req.json().catch(()=>null)
  if(!body || typeof body!=='object') return reply(400)
  const db = env.DB
  const now = Math.floor(Date.now()/1000)
  const sessionHash = token=>hash(token+':'+env.COSMIC_PASSWORD)
  const room = () => db.prepare('SELECT message FROM room WHERE id=1').first('message')
  if(path==='/api/login'){
    if(typeof body.password!=='string' || !crypto.subtle.timingSafeEqual(
      await hash(body.password),await hash(env.COSMIC_PASSWORD))) return reply(401)
    const token = crypto.randomUUID()+crypto.randomUUID()
    await db.batch([
      db.prepare('CREATE TABLE IF NOT EXISTS room(id INTEGER PRIMARY KEY CHECK(id=1),message TEXT NOT NULL)'),
      db.prepare('CREATE TABLE IF NOT EXISTS sessions(id BLOB PRIMARY KEY,expires INTEGER NOT NULL)'),
      db.prepare('INSERT OR IGNORE INTO room VALUES(1,?)').bind('Selamat datang di semestamu.'),
      db.prepare('DELETE FROM sessions WHERE expires<=?').bind(now),
      db.prepare('INSERT INTO sessions VALUES(?,?)').bind(await sessionHash(token),now+ttl)
    ])
    return reply(200,{message:await room()},token)
  }
  const token = req.headers.get('Cookie')?.match(/(?:^|; *)__Host-orbit=([a-f0-9-]{72})(?:;|$)/)?.[1]
  if(!token) return reply(401)
  const id = await sessionHash(token)
  if(path==='/api/logout'){
    await db.prepare('DELETE FROM sessions WHERE id=?').bind(id).run()
    return reply(200,{},'')
  }
  if(typeof body.message!=='string' || !body.message.trim() || body.message.length>300) return reply(400)
  const result = await db.prepare('UPDATE room SET message=? WHERE id=1 AND EXISTS (SELECT 1 FROM sessions WHERE id=? AND expires>?) RETURNING message')
    .bind(body.message.trim(),id,now).first()
  return result ? reply(200,result) : reply(401)
}

export default {async fetch(req,env){
  try {return await handle(req,env)} catch {return reply(500)}
}}
