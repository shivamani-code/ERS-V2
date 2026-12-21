'use strict'
const fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const {DatabaseSync}=require('node:sqlite')
const D=require('./dispatch')
const assets={'/streetmap.js':'streetmap.js','/':'index.html','/app.js':'app.js','/style.css':'style.css','/leaflet.js':'node_modules/leaflet/dist/leaflet.js','/leaflet.css':'node_modules/leaflet/dist/leaflet.css'}
function create({test,root,key,port,source,practiceApi=null,persist=null}){
  const practice=!!practiceApi
  if(practice&&!test)throw Error('Practice requires isolation')
  const started=Date.now(),stats={polls:0,errors:0,requests:0,lastDriver:0,storageCheck:0}
  const storage=persist?'Firestore':test&&!practice?'memory':'SQLite'
  const db=new DatabaseSync(persist||test&&!practice?':memory:':path.join(root,'dispatch.sqlite'))
  db.exec('PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS fleet (id INTEGER PRIMARY KEY, data TEXT)')
  const save=db.prepare('INSERT OR REPLACE INTO fleet VALUES(1,?)')
  let previous=db.prepare('SELECT data FROM fleet WHERE id=1').get()?.data
  let state=previous?JSON.parse(previous):D.fleet()
  // A restarted service requires fresh presence before a new offer.
  for(const u of state.units){u.at=0;delete u.lat;delete u.lng}
  if(!test){
    // Preserve earlier simulations in storage, outside the active dispatch state.
    const simulated=new Set(state.jobs.filter(j=>j.demo).map(j=>j.id))
    const oldEvent=e=>simulated.has(e.id)||e.id.startsWith('TEST-')
    state.archivedTests??={jobs:[],events:[]}
    state.archivedTests.jobs.push(...state.jobs.filter(j=>j.demo))
    state.archivedTests.events.push(...state.events.filter(oldEvent))
    state.jobs=state.jobs.filter(j=>!j.demo)
    state.events=state.events.filter(e=>!oldEvent(e))
  }
  function commit(s){
    const json=JSON.stringify(s)
    if(json!==previous){save.run(json);previous=json;state=s}
  }
  function update(fn){
    const apply=(s,t)=>{
      if(practice)practiceApi.prepare(s,t)
      D.tick(s,t)
      s.jobs=s.jobs.filter(j=>!['completed','cancelled'].includes(j.state)||t-j.created<86400000)
      return fn(s,t)
    }
    if(persist)return persist(apply)
    const s=structuredClone(state)
    const result=apply(s,Date.now())
    commit(s)
    return result
  }
  const probe=db.prepare('SELECT length(data) AS bytes FROM fleet WHERE id=1')
  let refreshing=false
  const timer=setInterval(async()=>{
    if(refreshing)return
    refreshing=true
    try{
      await update(()=>{})
      if(!persist)probe.get()
      stats.storageCheck=Date.now()
    }catch{stats.errors++;stats.storageCheck=0}
    finally{refreshing=false}
  },1000)
  const attempts=[]
  function server(isAdmin){
    const host='127.0.0.1:'+(isAdmin?port:port+1)
    return http.createServer(async(req,res)=>{
      res.setHeader('Cache-Control','no-store')
      res.setHeader('X-Content-Type-Options','nosniff')
      res.setHeader('Referrer-Policy','strict-origin-when-cross-origin')
      res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: https://tile.openstreetmap.org; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'")
      try{
        D.check(req.headers.host===host&&(!req.headers.origin||req.headers.origin==='http://'+host)&&req.headers['sec-fetch-site']!=='cross-site',403)
        if(req.method==='GET'&&req.url==='/favicon.ico'){res.writeHead(204);return res.end()}
        if(req.method==='GET'&&/^\/streets\/1[23]-[0-9]{4}-[0-9]{4}\.json$/.test(req.url)){
          const file=path.join(__dirname,'hyderabad',req.url.slice('/streets/'.length)+'.gz')
          if(!fs.existsSync(file)){res.writeHead(404);return res.end()}
          res.setHeader('Content-Type','application/json')
          res.setHeader('Content-Encoding','gzip')
          res.setHeader('Cache-Control','public, max-age=86400')
          return fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res)
        }
        const files=isAdmin?assets:{'/streetmap.js':'streetmap.js','/leaflet.js':assets['/leaflet.js'],'/leaflet.css':assets['/leaflet.css'],'/':'../EmergencyAmbulanceConsole/index.html','/driver.js':'../EmergencyAmbulanceConsole/driver.js','/driver.css':'../EmergencyAmbulanceConsole/driver.css'}
        if(req.method==='GET'&&Object.hasOwn(files,req.url)){
          const file=files[req.url]
          res.setHeader('Content-Type',({'.css':'text/css','.js':'text/javascript','.html':'text/html'})[path.extname(file)]+'; charset=utf-8')
          return res.end(fs.readFileSync(path.join(__dirname,file)))
        }
        if(req.method==='GET'){res.writeHead(404);return res.end()}
        D.check(req.method==='POST'&&req.headers['content-type']?.split(';')[0]==='application/json',400)
        let raw=''
        for await(const chunk of req){raw+=chunk;D.check(raw.length<4096,413)}
        const b=JSON.parse(raw)
        D.check(b&&typeof b==='object',400)
        const token=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
        const data=await update((s,t)=>{
          if(isAdmin){
            D.check(token===key,401)
            const snapshot=practice?practiceApi.view(s,t):source(req.url==='/status'&&b.citizens===true)
            if(req.url==='/status'){
              const fleet=D.view(s,t)
              return {...snapshot,...fleet,now:t,test,health:{...stats,started,storage,driverPort:port+1,uptime:t-started,version:3}}
            }
            D.check(req.url==='/manage',404)
            if(practice&&['register','call','share','deny'].includes(b.action))return practiceApi.manage(s,b,t)
            if(!test){
              D.check(b.action!=='demo',403)
              if(b.action==='send'||b.action==='retry')D.check(snapshot.feed&&snapshot.connected,409)
            }
            const result=D.admin(s,b,snapshot.records,t)
            if(practice&&b.action==='send')s.scenarios.find(c=>c.id===b.id).state='dispatched'
            return result
          }
          if(req.url==='/pair'){
            while(attempts[0]<t-60000)attempts.shift()
            D.check(attempts.length<15,429);attempts.push(t)
            return D.pair(s,b.code,t)
          }
          D.check(req.url==='/driver',404)
          if(b.action==='online')D.check(practice?b.simulated===true:!b.simulated,403)
          const result=D.driver(s,token||'',b,t)
          stats.lastDriver=t
          if(b.action==='poll')stats.polls++
          return {...result,practice,serverTime:t}
        })
        stats.requests++
        res.setHeader('Content-Type','application/json')
        res.end(JSON.stringify(data))
      }catch(e){stats.errors++;res.writeHead(e.status||(e instanceof SyntaxError?400:500));res.end('{}')}
    })
  }
  const servers=[server(true),server(false)]
  servers.forEach((sv,i)=>sv.listen(port+i,'127.0.0.1'))
  return ()=>{clearInterval(timer);servers.forEach(sv=>sv.close());db.close()}
}
if(require.main===module){
  if(process.argv.length>2)throw Error('Unexpected launch options. Use npm test for isolated checks.')
  const port=4319
  const root=path.join(process.env.LOCALAPPDATA,'ERS-demo-runtime','operations')
  fs.mkdirSync(root,{recursive:true})
  const key=D.secret()
  const stop=create({test:false,root,key,port,source:require('./source').source(false)})
  setTimeout(()=>{
    fs.writeFileSync(path.join(root,'admin.key'),key,{mode:0o600})
    console.log('ERS operations ready on loopback '+port+' / '+(port+1)+'. Use Open-Admin.ps1.')
  },250)
  process.once('SIGINT',()=>{stop();process.exit(0)})
}
module.exports={create}
