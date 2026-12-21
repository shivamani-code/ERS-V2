'use strict'
const path=require('node:path')
const fs=require('node:fs')
const {hash,point}=require('./dispatch')
const short=id=>hash(String(id)).slice(0,8).toUpperCase()
const ms=value=>{
  const t=typeof value?.toMillis==='function'?value.toMillis():value
  return Number.isFinite(t)&&t>0?t:null
}
const stamp=row=>ms(row.timestamp)||ms(row.time)||ms(row.created_at)||ms(row.paired_at)||row.created||null
const reference=id=>hash('incoming_calls/'+id)
const limits={users:null,incoming_calls:250,app_triggers:500,locations:500,private_locations:500,gateway_devices:100,connection_tests:100}
function project(rows,now,citizens=false){
  const requestsLog=[]
  const profiles=new Map()
  const events=[],locations=[],records=[],calls=new Map(),byUser=new Map()
  const event=(at,kind,label,ref,state)=>events.push({at,kind,label,ref,state})
  const users=(rows.users||[]).map(u=>{
    const valid=u.user_id===u.id&&u.device_token===u.id&&!!u.phone
    const user={id:short(u.id),created:stamp(u),last:ms(u.last_location?.time),valid}
    if(citizens){
      user.name=typeof u.name==='string'?u.name.trim().slice(0,150):''
      user.phone=typeof u.phone==='string'?u.phone.slice(0,32):''
      user.sharing=typeof u.location_sharing==='boolean'?u.location_sharing:null
      if(valid)profiles.set(u.id,user.id)
    }
    if(valid)byUser.set(u.id,u)
    event(user.created,'Citizen',valid?'Profile registered':'Incomplete user record',user.id,valid?'Registered':'Review')
    return user
  }).sort((a,b)=>b.created-a.created)
  const privateByTrigger=new Map()
  for(const u of rows.private_locations||[]){
    const key=u.owner+'|'+u.trigger_id
    if(u.trigger_id&&(!privateByTrigger.has(key)||ms(u.time)>ms(privateByTrigger.get(key)?.time)))privateByTrigger.set(key,u)
  }
  for(const c of rows.incoming_calls||[]){
    const ref=short(c.id)
    calls.set(reference(c.id),c)
    event(stamp(c),'Gateway',c.test||c.paired_test?'Test call':'Incoming call',ref,'Received')
    if(c.outcome)event(ms(c.processed_at)||c.updated||stamp(c),'Call','Backend result',ref,String(c.outcome).replaceAll('_',' '))
  }
  const requests=new Map()
  for(const r of rows.app_triggers||[]){
    const c=calls.get(r.id),u=byUser.get(r.device_token),at=stamp(r)
    const ref=c?short(c.id):short(r.id)
    const completed=r.status==='completed'
    const pending=['pending','active'].includes(r.status)
    const test=!!(r.test||r.paired_test||c?.test||c?.paired_test)
    requests.set(r.id,{ref,test})
    event(at,'Request','Location request',ref,completed?'Completed':pending&&at&&now-at>=120000?'Expired':r.status||'Unknown')
    if(citizens&&r.action==='SEND_LOCATION'){
      const fix=u&&(privateByTrigger.get(u.id+'|'+r.id)||u.last_location)
      const uploaded=fix&&fix.trigger_id===r.id&&point(fix)?ms(fix.time):null
      requestsLog.push({ref,id:ref+'-'+r.id.slice(0,8),user:profiles.get(r.device_token)||null,
        at,received:c?stamp(c):null,test,uploaded,
        state:completed?(uploaded?'Location received':'Request completed'):pending?(at&&now-at>=120000?'Expired':'Pending'):String(r.status||'Unknown').slice(0,40)})
    }
    if(!c||!u||test||c.outcome!=='trigger_created'||!completed||r.action!=='SEND_LOCATION')continue
    const received=ms(c.created)||stamp(c)
    if(!received||!at||at<received||now-received>=120000)continue
    const p=privateByTrigger.get(u.id+'|'+r.id)||u.last_location
    const time=ms(p?.time)
    if(!point(p)||p.test||p.paired_test||p.trigger_id!==r.id||!time||time<at||time>now)continue
    records.push({id:ref+'-'+r.id.slice(0,8),ref,user:short(u.id),time,lat:p.lat,lng:p.lng,accuracy:Number.isFinite(p.accuracy)?p.accuracy:null})
  }
  for(const name of ['locations','private_locations']){
    for(const d of rows[name]||[]){
      const priv=name==='private_locations',link=requests.get(d.trigger_id),test=!!d.test||!!d.paired_test||!!link?.test
      const p={lat:priv?d.lat:d.latitude,lng:priv?d.lng:d.longitude}
      const id=short(name+'/'+(d.owner||'')+'/'+d.id)
      const time=stamp(d),ref=link?.ref||id,kind=priv?'Private':'Legacy'
      event(time,'Upload',kind+' location'+(test?' · test':''),ref,point(p)?'Saved':'Invalid')
      if(point(p))locations.push({id,ref,time,kind,test,accuracy:Number.isFinite(d.accuracy)?Math.round(d.accuracy):null,...p})
    }
  }
  for(const d of rows.gateway_devices||[])event(stamp(d),'Device','Gateway pairing',short(d.id),d.enabled?'Enabled':'Disabled')
  for(const d of rows.connection_tests||[])event(stamp(d),'Diagnostic','Connection test',short(d.id),'Saved')
  const datasets=Object.entries(limits).map(([name,limit])=>{
    const docs=rows[name]||[]
    return {name,count:docs.length,limit,latest:Math.max(0,...docs.map(stamp))}
  })
  return {...(citizens?{requestsLog:requestsLog.sort((a,b)=>b.at-a.at)}:{}),users,records,locations:locations.sort((a,b)=>b.time-a.time),events:events.sort((a,b)=>b.at-a.at),datasets}
}
function source(test,hostedDb=null,listenerReady=null){
  const state={users:[],records:[],events:[],db:false,connected:false,monitor:false,checked:0}
  if(test)return ()=>state
  const rows={},ready=new Set(),problems=new Map()
  const required=['users','incoming_calls','app_triggers']
  try{
    let db=hostedDb
    if(!db){
      const file=path.join(process.env.LOCALAPPDATA,'ERS-demo-runtime/cloud/auth/application_default_credentials.json')
      if(process.env.FIRESTORE_EMULATOR_HOST)throw Error('Emulator environment')
      if(!process.env.GOOGLE_APPLICATION_CREDENTIALS&&fs.existsSync(file))process.env.GOOGLE_APPLICATION_CREDENTIALS=file
      const backend=require('node:module').createRequire(path.resolve(__dirname,'../EmergencyBackend/package.json'))
      const {initializeApp,applicationDefault}=backend('firebase-admin/app')
      db=backend('firebase-admin/firestore').getFirestore(initializeApp({projectId:'emergency-response-11a1c',credential:applicationDefault()}))
    }
    for(const [name,limit] of Object.entries(limits)){
      function listen(){
        const base=name==='private_locations'?db.collectionGroup(name):db.collection(name)
        // User records can predate created_at. An ordered query omits these.
        const query=['incoming_calls','app_triggers','locations'].includes(name)?base.orderBy('timestamp','desc'):base
        const subscription=limit?query.limit(limit):query
        subscription.onSnapshot(s=>{
          rows[name]=s.docs.filter(d=>name!=='private_locations'||/^users\/[^/]+\/private_locations\/[^/]+$/.test(d.ref.path))
            .map(d=>({...d.data(),id:d.id,owner:d.ref.parent.parent?.id,created:ms(d.createTime),updated:ms(d.updateTime)}))
          ready.add(name);problems.delete(name);state.changed=Date.now()
        },()=>{
          ready.delete(name);delete rows[name];problems.set(name,true);setTimeout(listen,30000)
        })
      }
      listen()
    }
    async function check(){
      try{
        const snap=await db.collection('incoming_calls').select().limit(1).get()
        state.checked=ms(snap.readTime)||Date.now()
      }catch{state.checked=0}
      setTimeout(check,20000)
    }
    check()
  }catch{problems.set('cloud configuration',true)}
  async function refresh(){
    try{
      const res=await fetch('http://127.0.0.1:4318/status',{signal:AbortSignal.timeout(6500),redirect:'error'})
      if(!res.ok)throw Error()
      const m=await res.json()
      state.monitor=true;state.connected=m.connected===true&&m.db===true;state.monitorAt=ms(m.now)
    }catch{state.monitor=false;state.connected=false}
    setTimeout(refresh,10000)
  }
  if(!listenerReady)refresh()
  return (citizens=false)=>{
    const now=Date.now()
    const db=!!state.checked&&Math.abs(now-state.checked)<45000
    if(listenerReady){
      state.monitor=state.connected=listenerReady()&&db
      state.monitorAt=state.monitor?state.checked:null
    }
    const feed=required.every(k=>ready.has(k))&&db
    const result=project(rows,now,citizens)
    // Monitor availability and historical reads are independent. Stale data cannot create work.
    const connected=state.connected&&state.monitor&&!!state.monitorAt&&Math.abs(now-state.monitorAt)<30000
    if(!feed||!connected)result.records=[]
    return {...state,...result,db,feed,connected,loaded:[...ready],problems:[...problems.keys()]}
  }
}
module.exports={project,source}
