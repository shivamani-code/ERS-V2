'use strict'
const {randomBytes,createHash}=require('node:crypto')
const hash=x=>createHash('sha256').update(x).digest('hex')
const secret=()=>randomBytes(32).toString('hex')
function check(condition,status=409){
  if(!condition) throw Object.assign(Error('Request rejected'),{status})
}
function point(p){
  return Number.isFinite(p?.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180
}
function distance(a,b){
  const r=Math.PI/180
  const h=Math.sin((a.lat-b.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((a.lng-b.lng)*r/2)**2
  return 12742*Math.asin(Math.min(1,Math.sqrt(h)))
}
const active=j=>!['completed','cancelled'].includes(j.state)
const online=(u,t)=>point(u)&&t-u.at<60000&&t>=u.at
function fleet(){return {units:[],jobs:[],events:[],codes:[]}}
function log(s,j,t){
  s.events.unshift({at:t,id:j.id,state:j.state,unit:j.unit})
  s.events.length=Math.min(300,s.events.length)
}
function release(s,j,t,state){
  log(s,{...j,state},t)
  j.skipped.push(j.unit)
  j.unit=null
  delete j.km
  j.state='waiting'
  j.expires=0
}
function tick(s,t){
  s.codes=s.codes.filter(c=>c.until>t)
  for(const u of s.units)if(!online(u,t)){delete u.lat;delete u.lng}
  for(const j of s.jobs){
    if(j.state==='offered'&&(t>=j.expires||!s.units.some(u=>u.unit===j.unit&&online(u,t)))) release(s,j,t,'expired')
    if(j.state!=='waiting')continue
    if(t-j.at>=300000){j.state='review';log(s,j,t);continue}
    const candidates=s.units.filter(u=>online(u,t)&&!j.skipped.includes(u.unit)&&!s.jobs.some(k=>active(k)&&k.unit===u.unit))
    candidates.sort((a,b)=>distance(a,j)-distance(b,j)||a.unit.localeCompare(b.unit))
    const u=candidates[0]
    if(!u)continue
    Object.assign(j,{unit:u.unit,state:'offered',km:+distance(u,j).toFixed(2),expires:t+45000})
    log(s,j,t)
  }
}
function admin(s,b,records,t){
  tick(s,t)
  if(b.action==='pair'){
    check(typeof b.unit==='string'&&/^[A-Z0-9-]{2,18}$/.test(b.unit),400)
    check(!s.units.some(u=>u.unit===b.unit))
    const code=randomBytes(6).toString('hex').toUpperCase()
    s.codes=s.codes.filter(c=>c.unit!==b.unit)
    s.codes.push({unit:b.unit,key:hash(code),until:t+300000})
    return {code}
  }
  if(b.action==='revoke'){
    check(!s.jobs.some(j=>active(j)&&j.unit===b.unit))
    s.units=s.units.filter(u=>u.unit!==b.unit)
    s.codes=s.codes.filter(c=>c.unit!==b.unit)
    return {}
  }
  const j=s.jobs.find(x=>x.id===b.id)
  if(b.action==='cancel'){
    check(j&&active(j))
    j.state='cancelled';log(s,j,t);delete j.lat;delete j.lng
  }else if(b.action==='retry'){
    check(j&&['waiting','review'].includes(j.state)&&t-j.created<600000)
    j.skipped=[];j.at=t;j.state='waiting';log(s,j,t)
  }else{
    const demo=b.action==='demo'
    check(demo||b.action==='send',400)
    const p=demo?{id:'TEST-'+secret().slice(0,6),lat:17.385,lng:78.4867}:records.find(r=>r.id===b.id)
    check(p&&point(p)&&!s.jobs.some(k=>k.id===p.id)&&(demo||t-p.time<120000&&p.time<=t))
    const job={id:p.id,demo:demo||!!p.demo,place:p.name,lat:p.lat,lng:p.lng,state:'waiting',at:t,created:t,skipped:[],unit:null,expires:0}
    s.jobs.push(job);log(s,job,t)
  }
  tick(s,t)
  return {}
}
function pair(s,code,t){
  tick(s,t)
  const c=s.codes.find(c=>c.key===hash(String(code).trim().toUpperCase()))
  check(c,401)
  s.codes=s.codes.filter(v=>v!==c)
  const token=secret()
  s.units.push({unit:c.unit,key:hash(token),at:0,pairedAt:t,seen:t})
  return {token}
}
function driver(s,token,b,t){
  const u=s.units.find(x=>x.key===hash(token))
  check(u,401)
  tick(s,t)
  if(!u.seen||t-u.seen>=4000)u.seen=t
  const current=()=>s.jobs.find(j=>active(j)&&j.unit===u.unit)
  const j=current()
  if(b.action==='online'){
    check(point(b),400)
    Object.assign(u,{at:t,lat:b.lat,lng:b.lng,simulated:b.simulated===true})
  }else if(b.action==='offline'){
    check(!j||j.state==='offered')
    u.at=0;delete u.lat;delete u.lng
  }else if(b.action!=='poll'){
    check(j&&j.id===b.id)
    if(b.offer!=null)check(j.state==='offered'&&j.expires===b.offer)
    if(b.action==='decline'){
      check(j.state==='offered');release(s,j,t,'declined')
    }else{
      const next={offered:['accept','accepted'],accepted:['arrive','arrived'],arrived:['complete','completed']}[j.state]
      check(next&&next[0]===b.action)
      j.state=next[1];j.expires=0;log(s,j,t)
      if(!active(j)){delete j.lat;delete j.lng}
    }
  }
  tick(s,t)
  const k=current()
  const job=k?{id:k.id,state:k.state,km:k.km,expires:k.expires,demo:k.demo}:null
  if(k&&k.state!=='offered')Object.assign(job,{lat:k.lat,lng:k.lng,place:k.place})
  return {unit:u.unit,online:online(u,t),job,completed:s.events.filter(e=>e.unit===u.unit&&e.state==='completed').length,history:s.events.filter(e=>e.unit===u.unit).slice(0,8)}
}
function view(s,t){
  return {jobs:s.jobs,history:s.events,units:s.units.map(({key,...u})=>({...u,online:online(u,t),reachable:t-u.seen<15000}))}
}
module.exports={check,secret,point,distance,fleet,tick,admin,pair,driver,view,hash}
