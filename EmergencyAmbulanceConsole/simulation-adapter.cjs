'use strict';
// The debug APK uses port 4320. adb reverse changes the TCP port only.
// Validate the exact phone origin here and use the simulation server's own origin upstream.
const http=require('node:http');
const target='http://127.0.0.1:14320';
http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const h=req.headers;
  if(req.method!=='POST'||!['/pair','/driver'].includes(req.url)||
     h.host!=='127.0.0.1:4320'||h.origin!=='http://127.0.0.1:4320'||
     h['sec-fetch-site']==='cross-site'||h['content-type']!=='application/json'){
    res.writeHead(403);return res.end();
  }
  try{
    let body='';
    for await(const part of req){body+=part;if(body.length>4096){res.writeHead(413);return res.end()}}
    const headers={'Content-Type':'application/json',Origin:target};
    if(req.url==='/driver')headers.Authorization=h.authorization||'';
    const r=await fetch(target+req.url,{method:'POST',redirect:'error',headers,body,signal:AbortSignal.timeout(5000)});
    res.writeHead(r.status,{'Content-Type':'application/json'});res.end(await r.text());
  }catch{res.writeHead(502);res.end()}
}).listen(14321,'127.0.0.1',()=>console.log('Driver simulation adapter ready on loopback 14321'));
