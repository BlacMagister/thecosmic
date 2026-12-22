// One browser per owner. Only the Worker can call this object.
export class Relay {
  constructor(ctx,env){this.ctx=ctx;this.env=env}
  socket(role){return this.ctx.getWebSockets(role).find(w=>w.readyState===1)}
  async fetch(req){
    const role=new URL(req.url).pathname.slice(1)
    const agent=this.socket('agent'), viewer=this.socket('viewer')
    if(role==='status')return Response.json({online:!!agent,busy:!!viewer})
    if(role==='reset'||role==='lock'){
      viewer?.close(1000,'Locked')
      if(role==='reset')agent?.close(1000,'New key')
      else agent?.send('stop')
      return new Response(null,{status:204})
    }
    if(role==='viewer'&&(!agent||viewer))return new Response(null,{status:409})
    if(role==='agent'&&agent)return new Response(null,{status:409})
    const [client,server]=Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server,[role])
    if(role==='viewer'){
      const info=JSON.parse(req.headers.get('session'))
      server.serializeAttachment(info)
      agent.send('open:'+info.profile)
      await this.ctx.storage.setAlarm(Date.now()+30000)
    }
    return new Response(null,{status:101,webSocket:client})
  }
  webSocketMessage(ws,data){
    const viewer=this.socket('viewer'),agent=this.socket('agent')
    if(!viewer||!agent)return
    const info=viewer.deserializeAttachment()
    if(ws===agent&&typeof data==='string'){
      if(data==='ready:'+info.profile)viewer.serializeAttachment({...info,ready:true})
      return
    }
    if(!info.ready||typeof data==='string')return
    if(ws===viewer)agent.send(data)
    if(ws===agent)viewer.send(data)
  }
  webSocketClose(ws){
    if(this.ctx.getTags(ws).includes('agent')){
      if(!this.socket('agent'))this.socket('viewer')?.close(1011,'VPS offline')
    } else if(!this.socket('viewer'))this.socket('agent')?.send('stop')
  }
  webSocketError(ws){this.webSocketClose(ws)}
  async alarm(){
    const viewer=this.socket('viewer')
    if(!viewer)return
    const {parent,tab,profile,ticket}=viewer.deserializeAttachment()
    const valid=await this.env.DB.prepare(`SELECT 1 FROM sessions s JOIN profile_sessions p ON s.id=p.parent
      WHERE s.id=? AND p.tab=? AND p.profile=? AND p.ticket=? AND s.expires>unixepoch()`)
      .bind(new Uint8Array(parent).buffer,tab,profile,ticket).first()
    if(!valid){viewer.close(1000,'Session ended');this.socket('agent')?.send('stop');return}
    await this.ctx.storage.setAlarm(Date.now()+30000)
  }
}
