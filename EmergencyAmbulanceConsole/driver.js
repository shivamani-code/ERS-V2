'use strict';
const el=id=>document.getElementById(id);
const mode=location.protocol==='https:'?'CLOUD':'LOCAL';
el('mode').textContent=mode;
const key='ers.driver.v1';
const linkCode=location.hash.slice(1).toUpperCase();
if(location.hash)history.replaceState(null,'','/');
const stations=[{lat:17.3901,lng:78.479},{lat:17.438,lng:78.509},{lat:17.42,lng:78.438}];
let clockOffset=0,waitingAction=false;
let token=localStorage.getItem(key),state=null,sharing=false,position=null,fixAt=0,epoch=0,getting=false;
let pending=false,connected=false,queue=Promise.resolve(),lastPoll=0,confirmId=null;
if(!token&&/^[A-F0-9]{12}$/.test(linkCode))el('code').value=linkCode;

function notice(text=''){el('notice').textContent=text;el('notice').hidden=!text}
function stop(){sharing=false;position=null;getting=false;epoch++;fixAt=0}
function clearDevice(){
  stop();token=null;state=null;localStorage.removeItem(key);connected=false;confirmId=null;render();
}
async function post(path,body){
  const headers={'Content-Type':'application/json'};
  if(path==='/driver')headers.Authorization='Bearer '+token;
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),token ? 15000 : 75000);
  try{
    const response=await fetch(path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store',redirect:'error',signal:ctrl.signal});
    if(!response.ok)throw Object.assign(Error(),{status:response.status});
    return await response.json();
  }finally{clearTimeout(timer)}
}
function send(action,extra={}){
  const session=token,cycle=epoch;
  queue=queue.then(async()=>{
    if(!session||session!==token||(action==='online'&&(!sharing||cycle!==epoch||(document.hidden&&!state?.practice)||Date.now()-fixAt>20000)))return;
    pending=true;
    try{
      const next=await post('/driver',{action,...extra});
      if(!next.unit||typeof next.online!=='boolean')throw Error();
      if(session!==token)return;
      if(next.job?.id!==state?.job?.id||next.job?.state!==state?.job?.state)confirmId=null;
      if(next.serverTime)clockOffset=next.serverTime-Date.now();
      const pairedBefore=state?.unit;
      const newOffer=next.job?.state==='offered'&&next.job?.expires!==state?.job?.expires;
      state=next;connected=true;lastPoll=Date.now();
      if(!pairedBefore&&state.practice)el('station').value=localStorage.getItem(key+'.station')||'0';
      document.title=next.job?.state==='offered'?'New request · ERS Drive':'ERS Drive · '+next.unit;
      if(newOffer)el('card').scrollIntoView({block:'nearest'});
      notice();
    }catch(err){
      connected=false;
      if(err.status===401){clearDevice();notice('Device access expired. Request a new pairing code.')}
      else if(err.status===409)notice('The offer or trip changed. Refreshing its status…');
      else notice('Dispatch connection unavailable. Actions are unconfirmed. Check your internet connection.');
    }finally{pending=false;render()}
  });
  return queue;
}
el('pair').querySelector('form').onsubmit=async e=>{
  e.preventDefault();
  const code=el('code').value.trim().toUpperCase();
  if(!/^[A-F0-9]{12}$/.test(code))return notice('Enter the 12-character code from dispatch.');
  const button=e.target.querySelector('button');button.disabled=true;
  try{
    const result=await post('/pair',{code});
    if(!result.token)throw Error();
    localStorage.setItem(key,result.token);token=result.token;
    el('code').value='';notice();render();await send('poll');
  }catch(err){notice(err.status===401?'Code expired or already used. Ask for a new code.':'Cannot reach dispatch. Check your internet connection and try again.')}
  finally{button.disabled=false}
};
function locate(){
  if(!sharing||getting||(document.hidden&&!state?.practice))return;
  if(state?.practice){
    position=stations[Number(el('station').value)];
    fixAt=Date.now();
    send('online',{...position,simulated:true});
    return;
  }
  const cycle=epoch;getting=true;
  function failed(){
    if(cycle!==epoch)return;
    getting=false;
    el('gps').textContent='No fresh GPS fix. Check location access. Dispatch expires old positions after 60 seconds.';
    if(!position){stop();render();el('gps').textContent='Location unavailable. Allow location and try again.'}
  }
  if(!navigator.geolocation)return failed();
  navigator.geolocation.getCurrentPosition(p=>{
    if(cycle!==epoch)return;
    getting=false;
    if(document.hidden)return;
    if(!Number.isFinite(p.timestamp)||Math.abs(Date.now()-p.timestamp)>20000)return failed();
    position={lat:p.coords.latitude,lng:p.coords.longitude};
    fixAt=p.timestamp;
    send('online',position);
  },failed,{enableHighAccuracy:true,maximumAge:0,timeout:12000});
}
function begin(){
  if(sharing)return;
  if(state?.practice)localStorage.setItem(key+'.station',el('station').value);
  sharing=true;render();locate();
}
function action(text,run,secondary=false){
  const b=document.createElement('button');b.textContent=text;
  if(secondary)b.className='alt';
  b.disabled=waitingAction;
  b.onclick=async()=>{
    if(waitingAction)return;
    waitingAction=true;
    el('actions').querySelectorAll('button').forEach(x=>x.disabled=true);
    try{await run()}finally{waitingAction=false;render()}
  };
  el('actions').append(b);return b;
}
let roadMap,markers,lastPin='',fitPoints=[];
el('recenter').onclick=()=>{
  if(fitPoints.length)roadMap.fitBounds(fitPoints,{padding:[46,48],maxZoom:16,animate:false});
};
function map(job){
  const c=el('street');
  const own=position&&Date.now()-fixAt<60000?position:null;
  const dest=job&&job.state!=='offered'&&Number.isFinite(job.lat)&&Number.isFinite(job.lng)?job:null;
  c.hidden=!dest&&!own;el('recenter').hidden=c.hidden;
  const nav=el('navigate');nav.hidden=!dest;nav.removeAttribute('href');
  if(dest)nav.href='https://www.google.com/maps/dir/?api=1&destination='+dest.lat+','+dest.lng+'&travelmode=driving';
  el('maptext').textContent=dest?'Pickup · '+dest.lat.toFixed(5)+', '+dest.lng.toFixed(5)+(own?' · Direct line, not a road route.':' · Your position is unavailable.'):own?'Your position · '+own.lat.toFixed(5)+', '+own.lng.toFixed(5):'';
  if(c.hidden){markers?.clearLayers();lastPin='';fitPoints=[];return}
  if(!roadMap){
    window.ERS_EMBEDDED=true;
    roadMap=L.map(c,{minZoom:10,maxZoom:18,attributionControl:false,scrollWheelZoom:false}).setView([17.4,78.48],13);
    L.control.attribution({prefix:false}).addTo(roadMap);
    window.ersStreets(roadMap);
    markers=L.layerGroup().addTo(roadMap);
  }
  roadMap.invalidateSize();
  const signature=[own?.lat,own?.lng,dest?.lat,dest?.lng].join('/');
  if(signature===lastPin)return;
  lastPin=signature;markers.clearLayers();fitPoints=[];
  const pin=(p,name,color)=>{
    const xy=[p.lat,p.lng];fitPoints.push(xy);
    L.circleMarker(xy,{radius:9,weight:3,color:'white',fillColor:color,fillOpacity:1})
      .bindTooltip(name,{permanent:true,direction:'top',offset:[0,-10]}).addTo(markers);
  };
  if(own)pin(own,'You','#006a54');
  if(dest)pin(dest,'Pickup','#c64725');
  if(fitPoints.length===2)L.polyline(fitPoints,{color:'#345ea6',weight:3,dashArray:'5 7'}).addTo(markers);
  el('recenter').click();
}
function countdown(){
  const job=state?.job;
  if(job?.state!=='offered')return;
  const secs=Math.max(0,Math.ceil((job.expires-Date.now()-clockOffset)/1000));
  el('timer').textContent=secs?secs+'s':'Expired';
  if(!secs)el('actions').querySelectorAll('button').forEach(b=>b.disabled=true);
}
function render(){
  el('pair').hidden=!!token;el('shift').hidden=!state;
  el('retry').hidden=!token||connected;
  el('actions').replaceChildren();el('timer').textContent='';
  if(!state){map(null);if(token)el('retry').hidden=false;return}
  const j=state.job;
  el('mode').textContent=state.practice?'PRACTICE':mode;
  if(state.practice)document.querySelector('footer').textContent='Practice dispatch · Keep this screen open for updates. Positions are fictional. No real emergency service is connected.';
  el('stationRow').hidden=!state.practice||sharing||!!j||state.online;
  el('network').textContent=connected?'Connected':'Last known status';
  el('unit').textContent=state.unit;
  el('forget').hidden=!!j||state.online||sharing||!connected;
  el('gps').textContent=sharing?(fixAt?'Last fix '+new Date(fixAt).toLocaleTimeString()+'. Updates every 15 seconds while visible.':'Getting your position…'):'Off. Going online shares your position with dispatch while this screen is open.';
  if(state.practice)el('gps').textContent=sharing?'Using '+el('station').selectedOptions[0].text+'. No device GPS is used.':'Practice uses a fictional position. Your GPS stays off.';
  el('resume').textContent=state.practice?'Resume practice position':'Resume location sharing';
  el('total').textContent=(state.completed||0)+' completed';
  el('events').replaceChildren();
  for(const e of state.history||[]){
    const row=document.createElement('div');
    const title=document.createElement('strong');
    title.textContent=e.id+' · '+e.state;
    const at=document.createElement('span');
    at.textContent=new Date(e.at).toLocaleTimeString();
    row.append(title,at);el('events').append(row);
  }
  if(!state.history?.length)el('events').textContent='No recent offers.';
  el('resume').hidden=sharing||!connected||(!j&&!state.online);
  el('trip').hidden=!j&&(!position||Date.now()-fixAt>=60000);
  el('reference').textContent=j?'#'+j.id:'';
  el('distance').textContent=j?Number(j.km).toFixed(2)+' km direct at offer':'Unit position';
  map(j);
  const stage=j?.state||(state.online?'available':'offline');
  el('card').dataset.stage=stage;
  el('stage').textContent=(j?.demo&&!state.practice?'DEMO · ':'')+stage.toUpperCase();
  const copy={
    offline:['Start your shift','Go online to receive nearby requests.'],
    available:['Ready for calls','Dispatch can offer this unit a nearby pickup.'],
    offered:['New pickup request','Accept to see the pickup location.'],
    accepted:['Head to pickup','Confirm arrival only after reaching the pickup point.'],
    arrived:['At pickup','Complete this trip when your response is finished.']
  };
  [el('title').textContent,el('detail').textContent]=copy[stage]||['Unknown status','Contact dispatch.'];
  if(j?.place&&j.state!=='offered')el('detail').textContent=j.place+' · '+el('detail').textContent;
  el('steps').hidden=!j;
  const current=['offered','accepted','arrived'].indexOf(stage);
  [...el('steps').children].forEach((s,i)=>s.classList.toggle('done',i<=current));
  if(state.practice&&stage==='offline')el('detail').textContent='Choose a station to test how dispatch finds the closest available unit.';
  if(!connected)return;
  const task=a=>()=>send(a,{id:j.id,...(stage==='offered'?{offer:j.expires}:{})});
  if(!j){
    if(sharing||state.online)action('Go offline',()=>{stop();return send('offline')},true);
    else action(state.practice?'Use practice position':'Go online',begin);
  }else if(stage==='offered'){
    action('Accept request',task('accept'));action('Decline',task('decline'),true);countdown();
  }else if(stage==='accepted')action('Mark arrived',task('arrive'));
  else if(stage==='arrived'){
    if(confirmId===j.id){
      action('Confirm completion',task('complete'));
      action('Keep trip open',()=>{confirmId=null;render()},true);
    }else action('Complete trip',()=>{confirmId=j.id;render()});
  }
}
el('forget').onclick=()=>{if(!state?.job&&!state?.online&&!sharing){clearDevice();notice('Local access removed. Dispatch must reset this unit before pairing again.')}};
el('resume').onclick=begin;
el('retry').onclick=()=>send('poll');
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&token){send('poll');locate()}});
setInterval(()=>{if(token&&(!document.hidden||state?.practice)&&!pending&&Date.now()-lastPoll>=3800)send('poll')},1000);
setInterval(countdown,1000);
setInterval(locate,15000);
render();if(token)send('poll');
if(token&&linkCode)notice('Already paired. Use another browser profile to connect a different driver.');
