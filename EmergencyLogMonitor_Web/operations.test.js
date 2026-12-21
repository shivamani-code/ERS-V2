'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const D=require('./dispatch')
const {project}=require('./source')
const t=1800000000000
function register(s,unit,lat){
  const {code}=D.admin(s,{action:'pair',unit},[],t)
  const {token}=D.pair(s,code,t)
  assert.throws(()=>D.pair(s,code,t))
  D.driver(s,token,{action:'online',lat,lng:78.48},t)
  return token
}
test('nearest, privacy, decline, reassignment, ownership and trip sequence',()=>{
  const s=D.fleet(),far=register(s,'FAR',18),near=register(s,'NEAR',17.385)
  D.admin(s,{action:'demo'},[],t)
  const id=s.jobs[0].id
  const send=(token,action)=>D.driver(s,token,{action,id},t)
  assert.equal(send(far,'poll').job,null)
  assert.equal(send(near,'poll').job.lat,undefined)
  assert.throws(()=>send(far,'accept'))
  send(near,'decline')
  assert.equal(send(far,'accept').job.lat,17.385)
  assert.throws(()=>send(far,'complete'))
  assert.throws(()=>send(far,'offline'))
  send(far,'arrive')
  assert.equal(send(far,'complete').job,null)
  assert.equal(s.jobs[0].lat,undefined)
  assert.equal(D.view(s,t).units[0].key,undefined)
})
test('expiry, no double booking, stale GPS, revoked device',()=>{
  const s=D.fleet(),a=register(s,'A1',17),b=register(s,'B2',20)
  D.admin(s,{action:'demo'},[],t)
  D.tick(s,t+45001)
  assert.equal(s.jobs[0].unit,'B2')
  D.admin(s,{action:'demo'},[],t+46000)
  assert.equal(s.jobs[1].unit,'A1')
  D.tick(s,t+61000)
  assert.ok(s.jobs.every(j=>j.state==='waiting'))
  D.admin(s,{action:'revoke',unit:'A1'},[],t+62000)
  assert.throws(()=>D.driver(s,a,{action:'poll'},t+62000))
  assert.throws(()=>D.driver(s,b,{action:'online',lat:91,lng:1},t+62000))
})
test('only fresh completed linked non-test records can create one pickup',()=>{
  const id=D.hash('incoming_calls/abc'),time={toMillis:()=>t}
  const rows={users:[{id:'uid',user_id:'uid',device_token:'uid',phone:'private',last_location:{lat:1,lng:2,time,trigger_id:id}}],incoming_calls:[{id:'abc',timestamp:time,outcome:'trigger_created'}],app_triggers:[{id,action:'SEND_LOCATION',status:'completed',device_token:'uid',timestamp:time}]}
  const {records,users}=project(rows,t)
  assert.equal(records.length,1);assert.equal(users[0].phone,undefined)
  const s=D.fleet(),b={action:'send',id:records[0].id}
  D.admin(s,b,records,t);assert.throws(()=>D.admin(s,b,records,t))
  assert.equal(project(rows,t+120001).records.length,0)
  rows.incoming_calls[0].paired_test=true
  assert.equal(project(rows,t).records.length,0)
})
test('history links private uploads and keeps old, incomplete and test records out of dispatch',()=>{
  const id=D.hash('incoming_calls/gateway-case')
  const rows={
    users:[{id:'citizen-a',device_token:'citizen-a',user_id:'citizen-a',phone:'sensitive'}, {id:'incomplete'}],
    incoming_calls:[{id:'gateway-case',created:t-4000,timestamp:t-4000,outcome:'trigger_created',caller_number:'sensitive'}],
    app_triggers:[{id,timestamp:t-3000,action:'SEND_LOCATION',device_token:'citizen-a',status:'completed'}],
    locations:[{id:'old',latitude:12,longitude:67,timestamp:t-10000000,test:true}],
    private_locations:[{id:'private-id',owner:'citizen-a',trigger_id:id,time:t,lat:12,lng:68}],
    gateway_devices:[{id:'gw',enabled:true}],connection_tests:[{id:'saved'}]
  }
  const p=project(rows,t)
  assert.equal(p.records.length,1)
  assert.equal(p.locations.length,2)
  assert.equal(p.users.filter(x=>x.valid).length,1)
  assert.equal(p.datasets.length,7)
  assert.equal(p.locations[0].ref,p.records[0].ref)
  assert.equal(p.events.filter(e=>e.ref===p.records[0].ref).length,4)
  assert.doesNotMatch(JSON.stringify(p),/citizen-a|gateway-case|sensitive|private-id/)
  for(const [table,patch] of [
    ['users',{device_token:'other'}],['app_triggers',{status:'active'}],
    ['app_triggers',{timestamp:t-5000}],['app_triggers',{paired_test:true}],
    ['incoming_calls',{created:t-120000}],['private_locations',{owner:'other'}],
    ['private_locations',{test:true}],['private_locations',{time:t+1}],
    ['private_locations',{time:t-8000}],['private_locations',{lat:91}]
  ]){
    const copy=structuredClone(rows)
    Object.assign(copy[table][0],patch)
    assert.equal(project(copy,t).records.length,0,table+' '+Object.keys(patch))
  }
})
test('regular operations serve history while disconnected and isolate old simulations',async ctx=>{
  const fs=require('node:fs'),path=require('node:path')
  const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ers-isolation-'))
  const db=new (require('node:sqlite').DatabaseSync)(path.join(root,'dispatch.sqlite'))
  const state=D.fleet(),now=Date.now()
  D.admin(state,{action:'demo'},[],now)
  db.exec('CREATE TABLE fleet (id INTEGER PRIMARY KEY, data TEXT)')
  db.prepare('INSERT INTO fleet VALUES (1,?)').run(JSON.stringify(state));db.close()
  const port=25319,key=D.secret()
  const close=require('./operations').create({test:false,port,root,key,source:()=>({
    feed:true,connected:false,locations:[{kind:'Legacy'}],records:[{id:'fixture',time:now,lat:10,lng:11}]
  })})
  ctx.after(()=>{close();fs.rmSync(root,{recursive:true,force:true})})
  const post=(route,body)=>fetch('http://127.0.0.1:'+port+'/'+route,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(body)})
  const data=await (await post('status',{})).json()
  assert.equal((await fetch('http://127.0.0.1:'+port+'/backend')).status,404)
  assert.equal(data.locations.length,1)
  assert.deepEqual(data.jobs,[]);assert.deepEqual(data.history,[])
  assert.equal((await post('manage',{action:'demo'})).status,403)
  assert.equal((await post('manage',{action:'send',id:'fixture'})).status,409)
  assert.equal((await post('manage',{action:'retry',id:state.jobs[0].id})).status,409)
})
test('regular UI traces a linked case from the source to one driver using synthetic records',async ctx=>{
  const {chromium}=require('../EmergencyBackend/node_modules/playwright')
  const fs=require('node:fs'),path=require('node:path')
  const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'ers-dispatch-'))
  const port=27319,key=D.secret(),t=Date.now()
  const id=D.hash('incoming_calls/example')
  const rows={
    users:[{id:'u',device_token:'u',user_id:'u',name:'Test <Citizen>',phone:'private-profile'}],
    incoming_calls:[{id:'example',created:t-3000,timestamp:t-3000,outcome:'trigger_created',processed_at:t-1500},
      {id:'example-test',test:true,created:t-10000,timestamp:t-10000,outcome:'test_received'}],
    app_triggers:[{id,timestamp:t-2000,action:'SEND_LOCATION',device_token:'u',status:'completed'}],
    private_locations:[{id:'location',owner:'u',trigger_id:id,time:t,lat:17.385,lng:78.4867}]
  }
  const source=citizens=>({...project(rows,Date.now(),citizens),loaded:Object.keys(rows),db:true,connected:true,monitor:true,feed:true})
  const close=require('./operations').create({test:false,port,root,key,source})
  ctx.after(()=>{close();fs.rmSync(root,{recursive:true,force:true})})
  const browser=await chromium.launch()
  ctx.after(()=>browser.close())
  const a=await browser.newPage(),d=await browser.newPage({geolocation:{latitude:17.389,longitude:78.48},permissions:['geolocation']})
  const errors=[]
  const host=p=>'http://127.0.0.1:'+(p===a?port:port+1)
  for(const page of [a,d]){
    page.setDefaultTimeout(12000)
    page.on('pageerror',e=>errors.push(e.name))
    await page.route('**/*',r=>new URL(r.request().url()).origin===host(page)?r.continue():r.abort())
  }
  const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
  await a.addInitScript(k=>sessionStorage.setItem('ersKey',k),key)
  await a.goto(host(a))
  await a.locator('#emergency').getByText('Latest incoming call').waitFor()
  assert.deepEqual(await a.locator('nav button').allTextContents(),['Overview','Dispatch','Fleet','Citizen Data','Records','System'])
  assert.deepEqual(await a.locator('#serviceStatus b').allTextContents(),['Apps','Firebase','Backend'])
  assert.ok((await a.locator('#serviceStatus').innerText()).includes('Listening'))
  assert.ok(await a.locator('#ambulances').isVisible())
  assert.ok(await a.locator('#backend').isHidden())
  assert.ok(await a.locator('#details').isHidden())
  await click(a,'Service details')
  await a.getByText('Gateway app',{exact:true}).waitFor()
  await click(a,'Performance')
  await a.locator('#backend .healthgrid').waitFor()
  assert.equal(new URL(a.url()).pathname,'/')
  await click(a,'Overview')
  await click(a,'Trace call')
  assert.equal(await a.locator('#content tbody tr').count(),4)
  await a.selectOption('#kind',{label:'Request'})
  assert.equal(await a.locator('#content tbody tr').count(),1)
  await click(a,'Clear filter')
  assert.equal(await a.locator('#content tbody tr').count(),source().events.length)
  await click(a,'Calls')
  assert.equal(await a.locator('#content tbody tr').count(),2)
  await click(a,'Map')
  await a.waitForSelector('#map path.leaflet-interactive')
  assert.equal(await a.locator('#content tbody tr').count(),1)
  assert.equal(await a.locator('#cards [data-action=send]').count(),0)
  await click(a,'Overview');await click(a,'Pair driver device')
  await a.fill('#unit','UNIT-42');await click(a,'Confirm')
  await a.waitForSelector('#code:not(:empty)')
  const code=await a.textContent('#code')
  await click(a,'Close')
  await d.goto(host(d));await d.fill('#code',code);await click(d,'Connect unit')
  await d.getByText('Start your shift').waitFor()
  await click(a,'Refresh')
  await a.locator('#roster').getByText('Connected',{exact:true}).waitFor()
  assert.ok(await a.locator('#roster').getByText('Offline',{exact:true}).isVisible())
  assert.equal(await a.locator('#roster [data-action=unitPin]').count(),0)
  await click(d,'Go online');await d.getByText('Ready for calls').waitFor()
  await click(a,'Refresh')
  await a.locator('#roster').getByText('Available',{exact:true}).waitFor()
  await click(a,'Locate unit')
  await a.waitForSelector('#map path.leaflet-interactive[fill="#009675"]')
  await a.locator('#map .leaflet-tooltip').filter({hasText:'UNIT-42'}).first().waitFor()
  assert.equal(await a.locator('[data-action=demo]').count(),0)
  await click(a,'Offer to nearest');await click(a,'Confirm')
  await d.getByText('New pickup request').waitFor()
  assert.equal(await d.getAttribute('#navigate','href'),null)
  await click(d,'Accept request')
  await d.getByText('Head to pickup').waitFor()
  await click(a,'Refresh')
  await a.locator('#roster').getByText('accepted',{exact:true}).waitFor()
  await click(a,'Fit all')
  await a.waitForSelector('#map canvas[data-loaded]:not([data-loaded="0"])')
  await a.waitForFunction(()=>{
    const canvas=document.querySelector('#map canvas')
    if(!canvas||getComputedStyle(canvas).visibility!=='visible')return false
    const {data}=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height)
    const colors=new Set()
    for(let i=0;i<data.length;i+=196)colors.add(data[i])
    return colors.size>10
  })
  if(process.env.ERS_PREVIEW){
    await a.evaluate(()=>window.scrollTo(0,0))
    await a.screenshot({path:path.join(process.env.ERS_PREVIEW,'refined.png'),fullPage:true})
  }
  await click(a,'Trace trip')
  await a.locator('#content').getByText('accepted',{exact:true}).waitFor()
  assert.match(await d.getAttribute('#navigate','href'),/destination=17\.385,78\.4867/)
  await click(d,'Mark arrived');await click(d,'Complete trip');await click(d,'Confirm completion')
  await d.getByText('Ready for calls').waitFor()
  await click(a,'Refresh')
  await a.locator('#content').getByText('completed',{exact:true}).waitFor()
  await click(a,'Overview')
  await a.locator('#roster').getByText('Available',{exact:true}).waitFor()
  await a.setViewportSize({width:360,height:800})
  assert.ok(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await a.setViewportSize({width:1280,height:810})
  await click(a,'Citizen Data')
  await a.locator('#content').getByText('Test <Citizen>',{exact:true}).waitFor()
  assert.match(await a.innerText('#content'),/private-profile/)
  await click(a,'View log (1)')
  await a.locator('#content').getByText('Location received',{exact:true}).waitFor()
  assert.match(await a.innerText('#content'),/completed/i)
  await a.selectOption('#caseStatus','Pending')
  assert.match(await a.innerText('#content'),/No records/)
  await a.selectOption('#caseStatus','Completed')
  assert.match(await a.innerText('#content'),/private-profile/)
  await click(a,'Trace')
  assert.doesNotMatch(await a.innerText('#content'),/private-profile/)
  await click(a,'Records');await a.locator('#content tr').filter({hasText:'Incoming call'}).getByRole('button',{name:'Trace'}).click()
  await a.waitForSelector('#kind')
  const timeline=(await a.innerText('#content')).toLowerCase()
  for(const stage of ['gateway','request','upload','dispatch','offered','accepted','arrived','completed'])assert.ok(timeline.includes(stage),stage)
  assert.doesNotMatch(timeline,/private-profile|test received/)
  assert.deepEqual(errors,[])
})
test('admin and actual driver pages complete a simulated trip over isolated HTTP',async ctx=>{
  const {chromium}=require('../EmergencyBackend/node_modules/playwright')
  const key=D.secret(),port=15319
  const close=require('./operations').create({test:true,key,port,source:()=>({users:[],records:[],events:[]})})
  ctx.after(close)
  const url='http://127.0.0.1:'+port
  const driver='http://127.0.0.1:'+(port+1)
  for(const [host,route] of [[url,'status'],[driver,'driver']]){
    assert.equal((await fetch(host+'/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,401)
  }
  const browser=await chromium.launch()
  ctx.after(()=>browser.close())
  const errors=[]
  const a=await browser.newPage(),d=await browser.newPage({permissions:['geolocation'],geolocation:{latitude:17.38,longitude:78.48,accuracy:5},viewport:{width:390,height:844}})
  for(const p of [a,d]){p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(9500)}
  await a.goto(url+'/#'+key)
  const click=(p,name)=>p.getByRole('button',{name,exact:true}).click()
  await click(a,'Fleet');await click(a,'Pair driver device')
  await a.fill('#unit','TEST-1');await click(a,'Confirm')
  await a.waitForSelector('#code:not(:empty)')
  const code=await a.textContent('#code')
  await click(a,'Close')
  await d.goto(driver)
  await d.fill('#code',code);await d.press('#code','Enter')
  await click(d,'Go online')
  await d.getByText('Ready for calls').waitFor()
  await click(a,'Dispatch');await click(a,'Create test pickup');await click(a,'Confirm')
  await click(d,'Accept request');await click(d,'Mark arrived');await click(d,'Complete trip');await click(d,'Confirm completion')
  await d.getByText('Ready for calls').waitFor()
  await click(a,'Refresh');await a.locator('#content').getByText('completed',{exact:true}).waitFor()
  for(const name of ['Citizen Data','Registered','Request Log','Records','Activity','System','Database','Services','Overview'])await click(a,name)
  assert.deepEqual(errors,[])
})

test('citizen details stay opt-in and historical requests retain their location outcome',()=>{
  const t=1700000000000
  const rows={users:[{id:'device-42',user_id:'device-42',device_token:'device-42',name:'Sample Citizen',phone:'5550000',location_sharing:false}],
    app_triggers:['pending','completed','denied'].map((status,i)=>({id:'request-'+i,action:'SEND_LOCATION',device_token:'device-42',timestamp:t-200000+i,status,test:i===2}))}
  assert.doesNotMatch(JSON.stringify(project(rows,t)),/Sample Citizen|5550000|device-42|requestsLog/)
  const view=project(rows,t,true)
  assert.equal(view.users[0].name,'Sample Citizen')
  assert.equal(view.users[0].sharing,false)
  assert.deepEqual(view.requestsLog.map(r=>r.state),['denied','Request completed','Expired'])
  assert.ok(view.requestsLog[0].test)
  assert.ok(view.requestsLog.every(r=>r.user===view.users[0].id))
  assert.equal(view.records.length,0)
  assert.doesNotMatch(JSON.stringify(view),/device-42/)
})
