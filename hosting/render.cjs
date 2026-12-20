'use strict'
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const {spawn} = require('node:child_process')
const {createHash,randomBytes,timingSafeEqual} = require('node:crypto')
const {create} = require('../EmergencyLogMonitor_Web/operations')

function gateway({internalPort, adminHash, internalKey, ready}) {
  const routes = new Set(['/status','/manage','/pair','/driver'])
  return http.createServer(async (req,res) => {
    const send = (status, body='{}') => {
      res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
      res.end(body)
    }
    try {
      if (req.method==='GET' && req.url==='/healthz') return send(200,JSON.stringify({ok:true,configured:ready}))
      if (req.method!=='POST'||!routes.has(req.url)) return send(404)
      if (!ready) return send(503)
      if (req.headers['content-type']?.split(';')[0]!=='application/json') return send(415)
      const admin=req.url==='/status'||req.url==='/manage'
      const token=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
      if (req.url!=='/pair'&&!token) return send(401)
      if (admin&&!timingSafeEqual(createHash('sha256').update(token).digest(),adminHash)) return send(401)
      let body=''
      req.setEncoding('utf8')
      for await (const part of req) {
        body+=part
        if (Buffer.byteLength(body)>4096) return send(413)
      }
      const headers={'Content-Type':'application/json'}
      if (token) headers.Authorization='Bearer '+(admin?internalKey:token)
      const upstream=await fetch('http://127.0.0.1:'+(admin?internalPort:internalPort+1)+req.url,
        {method:'POST',headers,body,redirect:'error',signal:AbortSignal.timeout(8000)})
      send(upstream.status,await upstream.text())
    } catch {if(!res.headersSent) send(503)}
  })
}
if (require.main===module) {
  const env=process.env
  const digest=env.ERS_ADMIN_SHA256||''
  const live=env.ERS_LIVE_CALLS==='true'
  const root=env.ERS_DATA_DIR
  const internalPort=4319
  const internalKey=randomBytes(32).toString('hex')
  const ready=!!(root && path.isAbsolute(root) && fs.existsSync(root) && /^[a-f0-9]{64}$/.test(digest))
  if(live && (root==="/tmp" || !ready || !env.GOOGLE_APPLICATION_CREDENTIALS || !fs.existsSync(env.GOOGLE_APPLICATION_CREDENTIALS))) throw Error('Missing live configuration')
  let stop,listener
  if(ready){
    env.LOCALAPPDATA=root
    const source=env.GOOGLE_APPLICATION_CREDENTIALS ?
      require('../EmergencyLogMonitor_Web/source').source(false) :
      ()=>({users:[],records:[],locations:[],datasets:[],events:[],db:false,feed:false,connected:false,monitor:false})
    stop=create({test:false,port:internalPort,key:internalKey,root,source})
    if(live){
      listener=spawn(process.execPath,[path.resolve(__dirname,'../EmergencyBackend/start-cloud.js')],{stdio:'inherit'})
      listener.on('exit',()=>process.exit(1))
    }
  } else console.warn('Setup required. Dispatch and live processing are disabled.')
  const server=gateway({internalPort,internalKey,adminHash:Buffer.from(digest,'hex'),ready})
  server.listen(Number(env.PORT||10000),'0.0.0.0')
  process.once('SIGTERM',()=>{
    listener?.removeAllListeners('exit')
    listener?.kill()
    server.close()
    stop?.()
  })
}
module.exports={gateway}
