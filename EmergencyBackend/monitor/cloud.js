'use strict';
const http = require('node:http');
const {triggerId} = require('../server');
const crypto = require('node:crypto');
const port = 4318;
const pid = Number(process.argv[2]);
if (!Number.isSafeInteger(pid) || pid < 1) throw Error('Supply the verified server.js PID');
const short = id => crypto.createHash('sha256').update(id).digest('hex').slice(0,8).toUpperCase();
if(process.env.FIRESTORE_EMULATOR_HOST)throw Error("Cloud monitor requires live Firestore");
const db=require("firebase-admin/app").getApps().length ? require("firebase-admin/firestore").getFirestore() : require("../server").database();
async function snapshot(){
  const [calls,requests,profiles]=await Promise.all([
    db.collection("incoming_calls").orderBy("timestamp","desc").select("timestamp","processed_at","test","outcome").limit(50).get(),
    db.collection("app_triggers").orderBy("timestamp","desc").select("timestamp","status").limit(50).get(),
    db.collection("users").orderBy("created_at","desc").select("created_at").limit(50).get()
  ]);
  const now=Date.now(),events=[],links=new Map();
  const outcomes={test_received:"Test verified",trigger_created:"Matched",invalid_caller:"No caller ID",no_match:"No match",
    ambiguous_match:"Multiple matches",ignored_old:"Expired",invalid_profile:"Invalid profile",duplicate:"Duplicate"};
  for(const c of calls.docs){
    const ref=short(c.id),at=c.get("timestamp").toMillis();
    links.set(triggerId(c.id),{ref,at});
    events.push({kind:"Gateway",at,ref,label:c.get("test")?"Gateway test saved":"Incoming call saved",state:"Received"});
    if(c.get("processed_at"))events.push({kind:"Call",at:c.get("processed_at").toMillis(),ref,
      label:"Backend processed event",state:outcomes[c.get("outcome")]||"Unknown"});
  }
  let delay=null;
  for(const r of requests.docs){
    const link=links.get(r.id),at=r.get("timestamp").toMillis(),ref=link?.ref||short(r.id);
    if(link && delay===null)delay=at-link.at;
    const done=r.get("status")==="completed";
    events.push({kind:"Request",at,ref,label:"Location request",state:done?"Completed":now-at>120000?"Expired":"Pending"});
    if(done)events.push({kind:"Upload",at:r.updateTime.toMillis(),ref,label:"Citizen completed location request",state:"Completed"});
  }
  for(const p of profiles.docs)events.push({kind:"Citizen",at:p.get("created_at").toMillis(),ref:short(p.id),label:"Profile registered",state:"Registered"});
  let connected=false;
  try{process.kill(pid,0);connected=true}catch{}
  const counts=["Gateway","Call","Request","Upload","Citizen"].map(k=>events.filter(e=>e.kind===k).length);
  return {now,connected,db:true,counts,delay,events:events.sort((a,b)=>b.at-a.at)};
}
let inflight,cache;
async function current(){
  if(cache && Date.now()-cache.now<9500)return cache;
  if(!inflight)inflight=snapshot().then(s=>cache=s).finally(()=>inflight=null);
  return inflight;
}
http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'");
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='GET'||!['127.0.0.1:4318','localhost:4318'].includes(req.headers.host)||req.headers['sec-fetch-site']==='cross-site'){
    res.writeHead(403);return res.end();
  }
  if(req.url!=='/status'){res.writeHead(404);return res.end();}
  try {
    const data=await current();
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify(data));
  }catch{res.writeHead(503);res.end();}
}).listen(port,'127.0.0.1',()=>console.log('ERS status endpoint on loopback port '+port+' • PID '+pid));
