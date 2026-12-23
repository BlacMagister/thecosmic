use futures_util::{SinkExt, StreamExt};
use std::{error::Error,fs,time::Duration};
use tokio::{io::{AsyncReadExt,AsyncWriteExt},net::UnixStream,process::Command,time::{sleep,timeout}};
use tokio_tungstenite::{connect_async,tungstenite::{client::IntoClientRequest,Message}};
type Result<T> = std::result::Result<T,Box<dyn Error>>;
const SOCK:&str="/tmp/orbit.sock";

async fn connect_display() -> Result<UnixStream> {
    for _ in 0..100 {
        if let Ok(s)=UnixStream::connect(SOCK).await {return Ok(s)}
        sleep(Duration::from_millis(100)).await;
    }
    Err("display unavailable".into())
}

async fn serve(key:&str) -> Result<()> {
    let mut req="wss://thecosmic.my.id/api/agent".into_client_request()?;
    req.headers_mut().insert("Authorization",format!("Bearer {}",key).parse()?);
    let (mut ws,_)=timeout(Duration::from_secs(20),connect_async(req)).await??;
    eprintln!("VPS connected");
    let mut display:Option<UnixStream>=None;
    let mut buf=[0u8;65536];
    let mut tick=tokio::time::interval(Duration::from_secs(40));
    loop {
        tokio::select! {
            data=ws.next()=>match data.ok_or("disconnected")?? {
                Message::Text(s) if s.starts_with("open:")=>{
                    let id=s[5..].parse::<u64>()?;
                    if id==0 {return Err("profile".into())}
                    drop(display.take());
                    if !Command::new("/launch").arg(id.to_string()).status().await?.success(){
                        return Err("launch".into())
                    }
                    display=Some(connect_display().await?);
                    ws.send(Message::text(format!("ready:{id}"))).await?;
                },
                Message::Text(s) if s=="stop"=>{
                    display=None;
                    Command::new("/launch").arg("stop").status().await?;
                },
                Message::Binary(data)=>if let Some(v)=display.as_mut(){
                    timeout(Duration::from_secs(15),v.write_all(&data)).await??;
                },
                Message::Close(_)=>return Ok(()),
                _=>{}
            },
            n=async{display.as_mut().unwrap().read(&mut buf).await},if display.is_some()=>{
                let size=n?;
                if size==0 {return Err("display closed".into())}
                timeout(Duration::from_secs(20),ws.send(Message::binary(buf[..size].to_vec()))).await??;
            },
            _=tick.tick()=>ws.send(Message::Ping(Vec::new().into())).await?,
        }
    }
}
#[tokio::main(flavor="current_thread")]
async fn main()->Result<()>{
    rustls::crypto::ring::default_provider().install_default()
        .map_err(|_| "TLS initialization failed")?;
    if std::env::args().nth(1).as_deref()==Some("--check") {
        // No pairing secret is read. The Worker must reject a missing Authorization header.
        let result=timeout(Duration::from_secs(20),connect_async("wss://thecosmic.my.id/api/agent")).await?;
        match result {
            Err(tokio_tungstenite::tungstenite::Error::Http(res)) if res.status().as_u16()==401=>{
                println!("Cloudflare TLS and WebSocket route OK");
                return Ok(())
            }
            Err(e)=>return Err(e.into()),
            Ok(_)=>return Err("Agent endpoint accepted an unauthenticated connection".into()),
        }
    }
    let key=fs::read_to_string("/run/pair")?;
    loop {
        if let Err(e)=serve(key.trim()).await {
            match e.downcast_ref::<tokio_tungstenite::tungstenite::Error>() {
                Some(tokio_tungstenite::tungstenite::Error::Http(res))=>eprintln!("Cloudflare HTTP {}",res.status()),
                _=>eprintln!("Connection failed: {e}"),
            }
        }
        Command::new("/launch").arg("stop").status().await?;
        sleep(Duration::from_secs(10)).await;
    }
}
