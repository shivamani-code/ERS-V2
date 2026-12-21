'use strict'
const $=id=>document.getElementById(id)
const icons={
  Overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  Dispatch:'M3 12L21 3l-7 18-3-7z M11 14L21 3',
  Fleet:'M3 17H2V5h12v12H8 M14 9h4l4 5v3h-2 M4 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M16 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M8 8v5M5.5 10.5h5',
  'Citizen Data':'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M4 21v-2a8 5 0 0 1 16 0v2z',
  Records:'M3 6h18v15H3z M2 3h20v4H2z M9 11h6',
  System:'M3 6h8m4 0h6M3 18h3m4 0h11M3 12h12m4 0h2M11 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M6 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M15 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  pulse:'M2 12h5l3-9 4 18 3-9h5',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3',
  refresh:'M20 6v5h-5 M4 18v-5h5 M20 11a8 8 0 0 0-14-4 M4 13a8 8 0 0 0 14 4',
  phone:'M8 2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2V4q0-2 2-2z M11 18h2',
  cloud:'M7 18a5 5 0 0 1-1-10 7 7 0 0 1 13 2 4 4 0 0 1-1 8z',
  server:'M3 3h18v7H3z M3 14h18v7H3z M6 6.5h2M6 17.5h2',
  map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15M15 6v15',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  focus:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  check:'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M8 12l3 3 5-6',
  call:'M4 3h4l2 5-3 2a15 15 0 0 0 7 7l2-3 5 2v4q0 2-3 1A20 20 0 0 1 3 6Q2 3 4 3Z'
}
const icon=name=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[name]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))
const groups={Overview:[],Dispatch:[],Fleet:[],'Citizen Data':['Registered','Request Log'],Records:['Calls','Locations','Activity'],System:['Services','Performance','Database']}
const section=name=>Object.keys(groups).find(k=>groups[k].includes(name))||name
document.querySelector('nav').innerHTML=Object.keys(groups).map(name=>
  (name==='Overview'?'<small>Operations</small>':'')+
  '<button data-page="'+name+'">'+icon(name)+name+'</button>').join('')
function views(name){
  return groups[name].filter(p=>!data.test||!['Calls','Locations'].includes(p))
}
function navigation(){
  const active=section(page)
  document.querySelectorAll('nav button').forEach(b=>{
    if(b.dataset.page===active)b.setAttribute('aria-current','page')
    else b.removeAttribute('aria-current')
  })
  document.querySelector('h1').textContent=active
  document.title=active+' · ERS Admin'
  const sub=$('subnav')
  sub.hidden=!groups[active].length
  if(sub.dataset.current!==page){
    sub.dataset.current=page
    sub.innerHTML=views(active).map(p=>'<button data-page="'+p+'" '+(page===p?'aria-current="page"':'')+'>'+p+'</button>').join('')
  }
  $('environment').hidden=!data.test
  $('environment').textContent=data.practice?'Practice':'Simulation'
}
let key=location.hash.slice(1)||sessionStorage.getItem('ersKey')
history.replaceState(null,'','/')
if(key)sessionStorage.setItem('ersKey',key)
let page='Overview',data,busy=false,last=''
const esc=x=>String(x??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const time=t=>t?new Date(t).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}):'—'
const caseRef=id=>/^[A-F0-9]{8}-[a-f0-9]{8}$/.test(id)?id.slice(0,8):id
const dispatchEvent=e=>({...e,kind:'Dispatch',label:e.unit||'Queue',ref:caseRef(e.id)})
const tag=v=>'<span class="tag '+(/^(online|registered|location received|completed|connected|available|matched|ready)$/i.test(v)?'good':/offline|cancelled|denied|declined|review|waiting|expired|failed|no match|pending|unavailable/i.test(v)?'warn':'')+'">'+esc(v)+'</span>'
const button=(label,action,id='',primary=false)=>'<button class="'+(primary?'primary':'')+'" data-action="'+action+'" data-id="'+esc(id)+'">'+label+'</button>'
const empty=(a,b)=>'<div class="empty"><b>'+a+'</b>'+b+'</div>'
const map=L.map('map',{minZoom:10,maxZoom:18,zoomAnimation:false}).setView([17.40,78.475],12),markers=L.layerGroup().addTo(map)
const streets=window.ersStreets(map)
L.control.scale({imperial:false}).addTo(map)
const idle=L.DomUtil.create('div','idle',map.getContainer())
idle.textContent='No active pickups or online units'
idle.hidden=true
const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>',referrerPolicy:'strict-origin-when-cross-origin',maxZoom:18})
$('tiles').onchange=()=>{
  if($('tiles').checked&&confirm('OpenStreetMap will receive the visible map area and your IP address. Load street tiles?'))tiles.addTo(map)
  else{$('tiles').checked=false;tiles.remove()}
  if(map.hasLayer(tiles))streets.remove();else streets.addTo(map)
  idle.hidden=!!points.length||map.hasLayer(tiles)
}
tiles.on('tileerror',()=>{if(map.hasLayer(tiles)){tiles.remove();$('tiles').checked=false;streets.addTo(map)}})
let points=[]
$('fit').onclick=()=>{if(points.length)map.fitBounds(points,{padding:[35,35],maxZoom:15,animate:false});else map.setView([17.40,78.475],12,{animate:false})}
function draw(list){
  const signature=JSON.stringify(list.map(p=>[p.name,p.lat,p.lng,p.color,p.target?.lat,p.target?.lng]))
  if(map._ersSignature===signature){map.invalidateSize();return}
  map._ersSignature=signature
  map.closePopup();markers.clearLayers();points=[]
  idle.hidden=!!list.length||map.hasLayer(tiles)
  for(const p of list){
    const xy=[p.lat,p.lng];points.push(xy)
    L.circleMarker(xy,{radius:9,color:'white',weight:3,fillColor:p.color,fillOpacity:1}).bindTooltip(esc(p.name),{permanent:list.length<=5,direction:'top',offset:[0,-9]}).bindPopup(esc(p.name)+'<br>'+p.lat.toFixed(5)+', '+p.lng.toFixed(5)).addTo(markers)
    if(p.target)L.polyline([xy,[p.target.lat,p.target.lng]],{color:'#2766dc',dashArray:'5 7'}).addTo(markers)
  }
  map.invalidateSize()
  const names=list.map(p=>p.name).join(',')
  if(names!==last){if(points.length)$('fit').click();else map.setView([17.40,78.475],12,{animate:false});last=names}
}
function table(headers,rows,filter=true){
  const q=$('search').value.trim().toLowerCase()
  if(filter&&q)rows=rows.filter(r=>r.join(' ').replace(/<[^>]+>/g,'').toLowerCase().includes(q))
  return rows.length?'<table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>':empty('No records to show','Check your filters or try again later.')
}

function jobCard(j){
  const note=[esc(j.unit||'Unassigned'),j.km!=null?esc(j.km)+' km':'',j.accuracy!=null?'±'+esc(j.accuracy)+' m':'',
    j.state==='offered'?Math.max(0,Math.ceil((j.expires-data.now)/1000))+'s left':''].filter(Boolean).join(' · ')
  const retry=['waiting','review'].includes(j.state)&&data.now-j.created<600000
  return '<div class="card"><b>'+esc(j.id)+'</b> '+tag(j.state||'New')+
    '<p>'+(j.place||j.name?esc(j.place||j.name)+'<br>':'')+note+'</p><div class="actions">'+
    button('Locate','locate',j.id)+button('Trace','trace',j.id)+(j.state?
      (retry?button('Retry','retry',j.id):'')+button('Cancel','cancel',j.id):button('Offer to nearest','send',j.id,true))+'</div></div>'
}
function renderOverview({assigned,avail}){
  const {units,events,now,health}=data
  // There is no phone heartbeat in the Citizen/Gateway schema. Show evidence, not a guessed connection.
  const latest=events.find(e=>['Gateway','Upload'].includes(e.kind)&&e.at&&!/test/i.test(e.label))
  const age=at=>{
    if(!at||at>now)return 'Unknown'
    const minutes=Math.floor((now-at)/60000)
    if(minutes<1)return 'Just now'
    if(minutes<60)return minutes+' min ago'
    if(minutes<1440)return Math.floor(minutes/60)+' h ago'
    return time(at).split(',')[0]
  }
  const steps=[
    ['phone','Apps',data.test?'Simulated':latest?'Last event · '+age(latest.at):'No activity','neutral'],
    ['cloud','Firebase',data.test?'Isolated':data.db?'Connected':'Unavailable',data.test?'neutral':data.db?'ok':'issue'],
    ['server','Backend',data.test?'Simulated':data.connected?'Listening':'Intake paused',data.test?'neutral':data.connected?'ok':'issue']
  ]
  $('serviceStatus').innerHTML=steps.map(([symbol,label,value,cls])=>
    '<div class="node '+cls+'"><span class="nodeIcon">'+icon(symbol)+'</span><b>'+label+'</b><span>'+value+'</span></div>').join('')
  const call=events.find(e=>e.kind==='Gateway'&&e.label!=='Test call')
  const recent=$('recentCall')
  if(!call)recent.innerHTML='<span class="muted">No incoming calls to show</span>'
  else{
    const upload=events.find(e=>e.ref===call.ref&&e.kind==='Upload'&&e.state!=='Invalid'&&!/test/i.test(e.label))
    const result=events.find(e=>e.ref===call.ref&&['Request','Call'].includes(e.kind))
    const summary=upload&&call.at&&upload.at>=call.at?'Location in '+((upload.at-call.at)/1000).toFixed(1)+' s':result?.state||'Received'
    recent.innerHTML='<div class="caption"><b>Latest incoming call</b><span>'+time(call.at)+' · '+esc(summary)+'</span></div>'+button('Trace call','trace',call.ref)
  }
  const assignedCount=units.filter(assigned).length
  const counts=[['Paired',units.length],['Connected',units.filter(u=>u.reachable).length],['Available',avail.length],['Assigned',assignedCount]]
  const storageReady=health?.storageCheck&&Math.abs(now-health.storageCheck)<5000
  $('fleetSummary').innerHTML='<div class="totals">'+counts.map(([label,n])=>'<div><strong>'+n+'</strong>'+label+'</div>').join('')+'</div>'+
    '<div class="dispatchHealth"><span class="'+(storageReady?'ok':'issue')+'">'+(storageReady?'Dispatch ready':'Checking dispatch storage')+'</span><span>Last driver update · '+(health?.lastDriver?age(health.lastDriver):'None')+'</span></div>'
  const rank=u=>assigned(u)?0:u.online?1:u.reachable?2:3
  const sorted=[...units].sort((a,b)=>rank(a)-rank(b)||a.unit.localeCompare(b.unit))
  // Keep the most active unit on Overview. Fleet holds the complete roster.
  const u=sorted[0],roster=$('roster')
  if(!u){
    roster.innerHTML='<span class="muted">No paired units</span>'+(data.practice?'':button('Pair driver device','pair','',true))
    return
  }
  const job=assigned(u)
  const label=job?job.state:u.online?'Available':'Offline'
  const device=u.reachable?'Connected':'Last seen'
  roster.innerHTML='<div class="caption"><div><b>'+esc(u.unit)+'</b>'+tag(label)+'</div>'+
    '<span><span>'+device+'</span>'+(u.seen?' · '+time(u.seen):'')+'</span></div>'+
    '<div class="right">'+(job?button('Trace trip','trace',job.id):'')+(u.online?button('Locate unit','unitPin',u.unit):'')+
    (!job&&!u.online&&data.history.some(e=>e.unit===u.unit)?button('Trip history','unitHistory',u.unit):'')+'</div>'
}
function render(){
  if(!data)return
  const {jobs,records,units,events,history,users,now}=data
  const live=jobs.filter(j=>!['completed','cancelled'].includes(j.state))
  const incoming=records.filter(r=>!jobs.some(j=>j.id===r.id))
  const online=units.filter(u=>u.online),assigned=u=>live.find(j=>j.unit===u.unit)
  const avail=online.filter(u=>!assigned(u))
  const cloud=!data.test,archive=page==='Locations',locs=data.locations||[]
  const home=page==='Overview',performance=page==='Performance'
  navigation()
  $('sync').classList.remove('lost')
  $('sync').textContent='Updated '+time(now).split(' ').at(-1)+' IST'
  $('kind').hidden=page!=='Activity'
  $('caseStatus').hidden=page!=='Request Log'
  if(page!=='Request Log')$('caseStatus').value=''
  $('clearFilter').hidden=!$('search').value&&!$('kind').value&&!$('caseStatus').value
  $('pairFleet').hidden=page!=='Fleet'
  $('details').hidden=home||performance
  $('overview').hidden=!home
  $('workspace').hidden=!home&&page!=='Dispatch'&&!archive
  $('workspace').classList.toggle('archive',archive)
  $('queue').hidden=archive
  if(home)renderOverview({assigned,avail})
  renderPractice()
  renderBackend()
  const warnings=[]
  if(cloud&&!data.feed)warnings.push('Firebase feed unavailable. New pickups are paused.')
  else if(cloud&&!data.connected&&['Dispatch','Services'].includes(page))warnings.push('The call listener is unconfirmed. New pickups are paused.')
  if(live.some(j=>j.unit&&!online.some(u=>u.unit===j.unit)))warnings.push('An assigned unit stopped sharing its position. Contact the driver.')
  if(data.problems?.length)warnings.push('Cannot read '+data.problems.join(', ')+'.')
  $('warning').textContent=warnings.join(' ')
  $('metrics').hidden=!['Dispatch','Fleet'].includes(page)
  if(!$('metrics').hidden){
    const totals=page==='Fleet'?[['Paired units',units.length],['Connected phones',units.filter(u=>u.reachable).length],['Available',avail.length],['Assigned',units.filter(assigned).length]]:
      [['Fresh pickups',incoming.length],['Awaiting assignment',live.filter(j=>['waiting','review'].includes(j.state)).length],['Assigned',live.filter(j=>j.unit).length],['Available units',avail.length]]
    $('metrics').innerHTML=totals.map(([label,value])=>'<div class="stat">'+label+'<strong>'+value+'</strong></div>').join('')
  }
  if(!$('workspace').hidden){
    idle.textContent=archive?'No matching historical positions':'No current positions'
    $('mapTitle').textContent=archive?'Location history':'Operations map'
    $('queueCount').textContent=incoming.length+live.length
    $('queueLink').hidden=!home
    $('queueLink').innerHTML='View all '+icon('arrow')
    $('historyLegend').hidden=!archive
    $('activeLegend').hidden=archive
    if(!archive){
      const positions=[...incoming,...live].map(j=>({...j,name:j.id,color:'#da4945'}))
      draw(positions.concat(online.map(u=>({...u,name:u.unit,target:assigned(u),color:assigned(u)?'#2766dc':'#009675'}))))
      const cases=[...incoming,...live]
      $('cards').classList.toggle('clear',!cases.length)
      $('cards').innerHTML=cases.map(jobCard).join('')||
        '<div class="empty"><span class="clearIcon">'+icon('check')+'</span><b>Queue clear</b>No active pickups or open trips.</div>'
    }else $('cards').replaceChildren()
  }
  if(home||performance){$('content').replaceChildren();return}
  let title='',html='',note=''
  const calls=events.filter(e=>e.kind==='Gateway')
  const testCalls=calls.filter(e=>e.label==='Test call').length
  if(page==='Activity'){
    title='Case timeline'
    const all=events.concat(history.map(dispatchEvent)).sort((a,b)=>b.at-a.at)
    const start=new Map(all.filter(e=>e.at).map(e=>[e.ref,e.at]))
    const filtered=all.filter(e=>!$('kind').value||e.kind===$('kind').value)
    html=table(['Time · IST','Case','Stage','Result','Elapsed'],filtered.map(e=>[
      time(e.at),esc(e.ref),esc(e.kind)+' · '+esc(e.label),tag(e.state),e.at?'+'+((e.at-start.get(e.ref))/1000).toFixed(1)+' s':'—'
    ]))
    note='Elapsed time starts at the first recorded event in each case.'
  }else if(page==='Calls'){
    title='Gateway call history'
    const outcomes=new Map(events.filter(e=>e.kind==='Call').map(e=>[e.ref,e]))
    const requests=new Map(events.filter(e=>e.kind==='Request').map(e=>[e.ref,e]))
    const fixes=new Map()
    for(const p of locs)if(p.kind==='Private'&&!fixes.has(p.ref))fixes.set(p.ref,p)
    html=table(['Received · IST','Case','Source','Backend','Request','Private upload','Review'],calls.map(e=>{
      const req=requests.get(e.ref),fix=fixes.get(e.ref),outcome=outcomes.get(e.ref)
      return [time(e.at),esc(e.ref),tag(e.label),outcome?tag(outcome.state):'No result',req?tag(req.state):'—',time(fix?.time),
        button('Trace','trace',e.ref)+(fix?' '+button('Map','caseMap',e.ref):'')]
    }))
    note='Marked tests · '+testCalls+'. Map opens the location linked to each call.'
  }else if(archive){
    title='Saved locations'
    const q=$('search').value.trim().toLowerCase()
    const label=p=>p.kind+(p.test?' · test':'')
    const visible=locs.filter(p=>[label(p),p.ref,time(p.time),p.id].join(' ').toLowerCase().includes(q))
    const pins=new Map()
    for(const p of visible){
      const cell=p.lat.toFixed(4)+','+p.lng.toFixed(4)
      const pin=pins.get(cell)
      if(pin){pin.n++;pin.name=pin.ref+' · '+pin.n+' fixes'}
      else pins.set(cell,{...p,n:1,name:p.ref,color:p.test?'#8995a8':p.kind==='Private'?'#7044b9':'#227ca1'})
    }
    draw([...pins.values()])
    title='Saved locations · '+visible.length
    html=table(['Time · IST','Source','Case','Accuracy','Review'],visible.map(p=>[time(p.time),tag(label(p)),esc(p.ref),p.accuracy==null?'—':p.accuracy+' m',button('Locate','historyPin',p.id)+' '+button('Trace','trace',p.ref)]),false)
    note='Nearby positions share a pin. Select Locate for an individual point.'
  }else if(page==='Fleet'){
    title='Ambulance units'
    html=units.length?table(['Unit','Shift','Device','Last check-in · IST','Position','Trip','Access'],units.map(u=>{
      const job=assigned(u)
      return [esc(u.unit),tag(job?.state||(u.online?'Available':'Offline')),tag(u.reachable?'Connected':'No heartbeat'),time(u.seen),
        u.online?button('Locate unit','unitPin',u.unit):'—',
        job?button('Trace trip','trace',job.id):history.some(e=>e.unit===u.unit)?button('History','unitHistory',u.unit):'—',
        job?'On duty':button('Revoke','revoke',u.unit)]
    })):empty('No units paired','Use a one-time code to connect a driver.')
    note='Device connection and shift availability are tracked separately.'
  }else if(section(page)==='Citizen Data'){
    const log=data.requestsLog||data.scenarios?.map(c=>({...c,ref:c.id,test:true}))||[]
    const people=new Map(users.map(u=>[u.id,u]))
    const identity=u=>u?'<strong>'+esc(u.name||'Unnamed')+'</strong><br>'+esc(u.phone||'—')+'<br>'+esc(u.id):'Unlinked'
    const date=t=>t?time(t)+' · '+new Date(t).toLocaleString('en-IN',{year:'numeric',timeZone:'Asia/Kolkata'}):'—'
    const byJob=new Map(jobs.map(j=>[j.id,j]))
    const recent=new Map()
    for(const e of history)if(!recent.has(e.id))recent.set(e.id,e)
    const counts=new Map()
    for(const r of log)counts.set(r.user,(counts.get(r.user)||0)+1)
    if(page==='Registered'){
      title='Registered citizens · '+users.length
      html=table(['Citizen / phone / reference','Registered · IST','Profile','Sharing setting','Last position · IST','Requests'],users.map(u=>[
        identity(u),date(u.created),tag(data.practice?'Practice':u.valid?'Registered':'Needs review'),
        u.sharing==null?'—':u.sharing?'On':'Off',date(u.last),counts.has(u.id)?button('View log ('+counts.get(u.id)+')','citizenLog',u.id):'—']))
      note='Search by name, phone or reference. Sharing reflects the saved setting. Request counts cover the loaded log.'
    }else{
      title='Emergency requests · '+log.length
      html=table(['Citizen / phone / reference','Case','Requested · IST','Location request','Ambulance','Unit','Last dispatch event · IST','Details'],log.map(r=>{
        const j=byJob.get(r.id),e=recent.get(r.id)
        const state=j?.state||e?.state||(records.some(p=>p.id===r.id)?'Awaiting offer':'No dispatch record')
        const status=$('caseStatus').value.toLowerCase()
        if(status&&![state,r.state].some(v=>v.toLowerCase()===status))return null
        return [identity(people.get(r.user)),esc(r.ref)+(r.test?'<br>'+tag('Test'):''),date(r.at),tag(r.state)+(r.uploaded?'<br>'+date(r.uploaded):''),
          tag(state),esc(j?j.unit:e?.unit),date(e?.at),button('Trace','trace',r.ref)]
      }).filter(Boolean))
      note='Latest 500 request records. Trace opens the case timeline. Dispatch history is limited to retained trips and events.'
    }
    if(!data.test&&!data.requestsLog)html=empty('Citizen data unavailable','Waiting for the updated admin service.')
    else if(!data.test&&!data.loaded?.includes(page==='Registered'?'users':'app_triggers'))html=empty('Waiting for Firebase','This list is unavailable until the feed connects.')
  }else if(page==='Dispatch'){
    title='Dispatch history'
    html=(data.test?'<div class="card">'+button('Create test pickup','demo')+'</div>':'')+table(['Time','Job','Unit','State'],history.map(e=>[time(e.at),esc(e.id),esc(e.unit),tag(e.state)]))
    note='Offers last 45 seconds. Distance is measured in a straight line.'
  }else if(page==='Database'){
    title='Database activity'
    const rows=[['incoming_calls','Gateway'],['app_triggers','Request'],['Completed triggers','Upload'],['users','Citizen']].map(([name,kind])=>{
      const found=events.filter(e=>e.kind===kind)
      return [name,data.practice?'Practice SQLite':'Test memory',kind==='Citizen'?users.length:found.length,time(found[0]?.at)]
    })
    if(data.datasets)rows.splice(0,rows.length,...data.datasets.map(d=>[esc(d.name),'Firestore',data.loaded.includes(d.name)?d.count+(d.count===d.limit?'+':''):'Unavailable',time(d.latest)]))
    rows.push(['Dispatch jobs',data.health.storage,jobs.length,time(history[0]?.at)],['Paired devices',data.health.storage,units.length,time(Math.max(0,...units.map(u=>u.pairedAt||u.at)))])
    html=table(['Dataset','Storage','Records in view','Latest activity'],rows)
    note='Read-only summary. Counts show loaded records. A plus sign means the display limit was reached.'
    if(data.practice)note='Local practice records only. Calls and locations are simulated. Pairings and cases persist here across restarts.'
  }else if(page==='Services'){
    title='Services and app activity'
    const latest=k=>time(events.find(e=>e.kind===k&&!/test/i.test(e.label))?.at)
    html=table(['Component','Status','Last update · IST'],[
      ['Gateway app',tag('Last call'),latest('Gateway')],
      ['Citizen app',tag('Last upload'),latest('Upload')],
      ['Firebase',tag(data.db?'Connected':'Unavailable'),time(data.checked)],
      ['Emergency backend',tag(data.connected?'Listening':data.monitor?'Offline':'Unconfirmed'),time(data.monitorAt)],
      ['Ambulance backend',tag('Ready'),time(now)],
      ['Driver app',tag(units.filter(u=>u.reachable).length+' connected'),time(data.health.lastDriver)]
    ])
    if(data.test)html=serviceTable()
    note='App activity shows the last recorded event. Phone connectivity is checked separately.'
  }
  if(data.practice&&['Activity','Registered','Request Log'].includes(page))note='Practice records only. All times are in India Standard Time.'
  $('title').textContent=title;$('content').innerHTML=html;$('note').textContent=note
}
async function post(url,b){
  const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},body:JSON.stringify(b),signal:AbortSignal.timeout(6000)})
  if(!r.ok)throw Error(r.status===401?'Locked. Run Open-Admin.ps1 on this computer.':r.status===409?'Record unavailable or changed. Refresh and check again.':'Request failed. Check the service and input.')
  return r.json()
}
async function load(){
  if(busy)return
  busy=true
  try{
    const citizens=section(page)==='Citizen Data'
    const next=await post('/status',citizens?{citizens:true}:{})
    if(citizens!==(section(page)==='Citizen Data')){queueMicrotask(load);return}
    data=next;render()
  }
  catch(e){$('warning').textContent=e.message;$('sync').textContent='Disconnected';$('sync').classList.add('lost');data=null;$('workspace').hidden=true;$('metrics').hidden=true;$('details').hidden=true;$('overview').hidden=true;map.closePopup();markers.clearLayers();map._ersSignature=null;points=[];for(const i of ['practice','backend','cards','metrics','content','roster','serviceStatus','fleetSummary','recentCall'])$(i).replaceChildren()}
  finally{busy=false}
}
$('lock').onclick=()=>{sessionStorage.removeItem('ersKey');location.reload()}
$('refresh').onclick=load
function filterChanged(){$('content').scrollTop=0;render()}
$('caseStatus').onchange=filterChanged;$('search').oninput=filterChanged;$('kind').onchange=filterChanged
$('clearFilter').onclick=()=>{$('caseStatus').value='';$('kind').value='';$('search').value='';filterChanged()}
function dialog(title,msg,pair=false,code=''){
  const d=document.querySelector('dialog')
  $('dialogTitle').textContent=title;$('message').textContent=msg;$('unit').hidden=!pair;$('unit').value=''
  $('openDriver').hidden=!(data?.practice&&/^[A-F0-9]{12}$/.test(code));
  $('openDriver').removeAttribute('href');
  if(!$('openDriver').hidden)$('openDriver').href=driverUrl()+'#'+code;
  $('code').textContent=code;$('confirm').hidden=!!code
  d.returnValue='';d.showModal()
  return new Promise(resolve=>d.onclose=()=>{$('code').textContent='';$('openDriver').removeAttribute('href');resolve(d.returnValue==='ok')})
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button')
  if(!b||!data)return
  const {page:p,action,id}=b.dataset
  if(p){
    const previous=section(page)
    page=groups[p]?.length?views(p)[0]:p
    if(previous!==section(page)&&section(page)==='Citizen Data')load()
    $('caseStatus').value='';$('search').value='';$('kind').value='';filterChanged();window.scrollTo(0,0);return
  }
  if(!action)return
  if(action==='unitPin'){
    const unit=data.units.find(u=>u.unit===id&&u.online)
    if(unit){
      if(page==='Fleet'){page='Dispatch';$('search').value='';filterChanged()}
      map.setView([unit.lat,unit.lng],16,{animate:false});$('geo').scrollIntoView({block:'nearest'})
    }
    return
  }
  if(action==='citizenLog'){
    page='Request Log';$('search').value=id;filterChanged();window.scrollTo(0,0);return
  }
  if(action==='unitHistory'){
    page='Activity';$('kind').value='Dispatch';$('search').value=id;filterChanged();window.scrollTo(0,0)
    return
  }
  if(action==='trace'||action==='caseMap'){
    page=action==='caseMap'?'Locations':'Activity'
    $('kind').value='';$('search').value=caseRef(id);filterChanged()
    window.scrollTo(0,0)
    return
  }
  if(action==='practiceAction'){
    b.disabled=true
    try{
      const op=b.dataset.op
      await post('/manage',op==='register'?{action:op,site:Number(id)}:{action:op,id})
      await load()
    }catch(e){dialog('Could not update case',e.message,false,'Check details')}
    finally{b.disabled=false}
    return
  }
  if(action==='historyPin'){
    const point=data.locations.find(p=>p.id===id)
    if(point){
      map.setView([point.lat,point.lng],16,{animate:false})
      L.popup().setLatLng([point.lat,point.lng]).setContent('<strong>'+point.kind+' · '+point.ref+'</strong><br>'+time(point.time)+' IST<br>Historical position').openOn(map)
      $('geo').scrollIntoView({block:'nearest'})
    }
    return
  }
  if(action==='locate'){
    const j=[...data.records,...data.jobs].find(j=>j.id===id)
    if(j){map.setView([j.lat,j.lng],16,{animate:false});$('geo').scrollIntoView({block:'nearest'})}
    return
  }
  const prompts={pair:'Enter a verified ambulance unit ID using letters, numbers or hyphens.',revoke:'Disconnect this device?',demo:'Send a simulated Hyderabad pickup to available paired devices? Use only with test drivers.',send:'Caller numbers are self-reported. Confirm the emergency and permission to share this pickup with an accepting unit.',cancel:'Cancel this job? Contact any assigned driver directly.',retry:'Confirm the pickup is current and retry previously skipped drivers.'}
  if(data.practice&&action==='pair')prompts.pair='Choose a unit ID such as AMB-01. Use a different ID for each phone or browser.'
  if(data.practice&&action==='send')prompts.send='Offer this fictional pickup to the nearest available practice unit?'
  if(!await dialog(b.textContent+' '+id,prompts[action],action==='pair'))return
  if(action==='pair'&&!/^[A-Z0-9-]{2,18}$/.test($('unit').value.trim().toUpperCase()))return dialog('Enter a valid unit ID','Use 2–18 letters, numbers or hyphens.',false,'Check details')
  try{
    const result=await post('/manage',{action,id,unit:action==='pair'?$('unit').value.trim().toUpperCase():id})
    if(result.code)dialog('Pair driver','Enter this one-time code in the driver app within five minutes.',false,result.code)
    await load()
  }catch(e){$('warning').textContent=e.message;dialog('Unable to continue',e.message,false,'Check details')}
})
load();setInterval(()=>{if(!document.hidden&&key)load()},3000)

function driverUrl(){return 'http://127.0.0.1:'+data.health.driverPort+'/'}
function practiceButton(label,op,id,primary=false){
  return '<button data-action="practiceAction" data-op="'+op+'" data-id="'+esc(id)+'" class="'+(primary?'primary':'')+'">'+label+'</button>'
}
function renderPractice(){
  const root=$('practice')
  root.hidden=!data.practice||!['Overview','Dispatch'].includes(page)
  if(root.hidden)return
  const {users,sites,scenarios,units,now,jobs}=data
  const open=scenarios.filter(c=>['requested','ready'].includes(c.state))
  const drivers=units.filter(u=>u.online).length
  const run=sites.map((site,i)=>{
    const person=users.find(u=>u.site===i)
    const current=open.find(c=>c.site===i)
    const active=jobs.find(j=>!['completed','cancelled'].includes(j.state)&&scenarios.some(c=>c.id===j.id&&c.site===i))
    let controls,description
    if(!person){
      description='Fictional citizen '+(i+1)
      controls=practiceButton('Register citizen','register',i)
    }else if(current){
      const left=Math.max(0,Math.ceil((current.until-now)/1000))
      description=esc(current.id)+' · '+left+'s left'
      controls=current.state==='requested'?practiceButton('Share test location','share',current.id,true)+practiceButton('Deny','deny',current.id):button('Offer to nearest','send',current.id,true)
    }else if(active){
      description=esc(active.unit||'Awaiting unit')+' · '+esc(active.state)
      controls=button('View timeline','trace',active.id)
    }else{
      description=person.id+' · Registered'
      controls=practiceButton('Simulate call','call',person.id,true)
    }
    return '<div class="site"><b>'+esc(site.name)+'</b><p>'+description+'</p><div class="actions">'+controls+'</div></div>'
  }).join('')
  root.innerHTML='<div class="runhead"><div><small>ISOLATED PRACTICE</small><h2>Test a complete response</h2></div><div class="actions">'+
    (page==='Fleet'?'':button('Pair driver device','pair','',true))+'<a class="launch" href="'+driverUrl()+'" rel="noreferrer" target="_blank">Driver app ↗</a></div></div>'+
    '<p>'+(drivers?drivers+' online · ':units.length?'Open the paired driver app and choose “Use practice position”. ':'Pair a unit and choose “Use practice position” in the driver app. ')+
    'Register a citizen, simulate their call, share a fictional position and offer the pickup. No real calls or GPS needed.</p>'+
    '<div class="sites">'+run+'</div>'
}
function serviceTable(){
  const h=data.health
  const rows=[
    ['Dispatch API',tag('Ready'),'Updated '+time(data.now)],
    [h.storage==='Firestore'?'Dispatch database':'Local database',tag(h.storageCheck&&data.now-h.storageCheck<5000?'Ready':'Checking'),h.storage+' · '+time(h.storageCheck)],
    ['Driver API',tag(h.lastDriver?'Last response':'Waiting'),time(h.lastDriver)],
    ['Citizen and Gateway',tag('Simulated'),'Local test profiles and calls'],
    ['Cloud Firebase',tag('Isolated'),'No cloud reads or writes']
  ]
  return table(['Component','Status','Latest evidence'],rows)
}
function renderBackend(){
  const root=$('backend')
  root.hidden=page!=='Performance'
  if(root.hidden)return
  const h=data.health
  if(!h){root.textContent='Restart Operations to load the updated backend metrics.';return}
  const {now,units,history,events}=data
  const count=state=>history.filter(e=>e.state===state).length
  const waiting=data.jobs.filter(j=>['waiting','review'].includes(j.state)).length
  const samples=history.filter(e=>e.state==='accepted').map(e=>{
    const prior=history.find(o=>o.id===e.id&&o.state==='offered'&&o.unit===e.unit&&o.at<=e.at)
    return prior?e.at-prior.at:null
  }).filter(n=>n!=null)
  const avg=samples.length?(samples.reduce((a,b)=>a+b,0)/samples.length/1000).toFixed(1)+' s':'—'
  const metrics=[
    ['Driver heartbeats',units.filter(u=>u.reachable).length,units.length+' paired · last 15 seconds'],
    ['Waiting or review',waiting,count('expired')+' expired offers'],
    ['Mean acceptance',avg,samples.length+' matched offers'],
    ['Trips complete',count('completed'),count('cancelled')+' cancelled']
  ]
  const stages=[['Calls',events.filter(e=>e.kind==='Gateway').length],['Requests',events.filter(e=>e.kind==='Request').length],['Locations',events.filter(e=>e.kind==='Upload').length],...['offered','accepted','arrived','completed'].map(n=>[n[0].toUpperCase()+n.slice(1),count(n)])]
  const max=Math.max(1,...stages.map(x=>x[1]))
  const ok=h.storageCheck&&now-h.storageCheck<5000
  root.innerHTML='<div class="runhead"><div><small>'+(data.practice?'PRACTICE SERVER':'DISPATCH SERVER')+'</small><h2>Running since '+time(h.started)+' IST</h2></div>'+tag(ok?'Storage ready':'Checking storage')+'</div>'+
    '<section>'+metrics.map(([label,value,note])=>'<div class="stat">'+label+'<strong>'+value+'</strong><small>'+note+'</small></div>').join('')+'</section>'+
    '<div class="healthgrid"><article><div class="bar"><h2>Response activity</h2>Retained events</div><div class="activity">'+stages.map(([label,n])=>'<div><span>'+label+'</span><progress value="'+n+'" max="'+max+'"></progress><b>'+n+'</b></div>').join('')+'</div></article>'+
    '<article><div class="bar"><h2>Server checks</h2>Since startup</div><dl>'+
    [['Dispatch store',h.storage],['Last database check',time(h.storageCheck)],['Last driver response',time(h.lastDriver)],['Successful API requests',h.requests],['Driver polls',h.polls],['Rejected or failed requests',h.errors],['Input source',data.practice?'Practice only':data.test?'Memory only':data.feed?'Cloud connected':'Cloud unavailable']].map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl></article></div>'
}
