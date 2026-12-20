'use strict'
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store')
  const route=req.query.route
  if(req.method!=='POST'||!['status','manage','driver','pair'].includes(route))return res.status(404).json({})
  const origin=process.env.ERS_RENDER_ORIGIN
  if(!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(origin||''))return res.status(503).json({error:'Backend setup required'})
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return res.status(415).json({})
  if(req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin')return res.status(403).json({})
  const body=JSON.stringify(req.body||{})
  if(Buffer.byteLength(body)>4096)return res.status(413).json({})
  const headers={'Content-Type':'application/json'}
  if(req.headers.authorization)headers.Authorization=req.headers.authorization
  try{
    const r=await fetch(origin+'/'+route,{method:'POST',headers,body,redirect:'error',signal:AbortSignal.timeout(9000)})
    res.status(r.status).json(await r.json())
  }catch{res.status(503).json({})}
}
