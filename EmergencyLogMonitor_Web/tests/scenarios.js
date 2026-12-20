'use strict'
// Practice is local only. No device identifiers, phone numbers or real coordinates are required.
const D=require('../dispatch')
const sites=[
  {name:'Central library · east gate',lat:17.385,lng:78.4867},
  {name:'Station · platform entrance',lat:17.4335,lng:78.5015},
  {name:'Park · north entrance',lat:17.412,lng:78.451}
]
function record(s,id,kind,label,state,at){
  s.activity.unshift({ref:id,kind,label,state,at})
  s.activity.length=Math.min(500,s.activity.length)
}
function prepare(s,t){
  s.activity??=[];s.scenarios??=[];s.people??=[]
  for(const c of s.scenarios){
    if(['requested','ready'].includes(c.state)&&t>=c.until){
      c.state='expired';record(s,c.id,'Request','Location window closed','expired',t)
    }
  }
  s.scenarios=s.scenarios.filter(c=>t-c.at<86400000)
}
function manage(s,b,t){
  prepare(s,t)
  if(b.action==='register'){
    D.check(Number.isInteger(b.site)&&sites[b.site],400)
    const id='CIT-'+(b.site+1)
    if(!s.people.some(p=>p.id===id)){
      s.people.push({id,site:b.site,created:t})
      record(s,id,'Citizen','Practice profile registered','ready',t)
    }
    return {id}
  }
  if(b.action==='call'){
    const person=s.people.find(p=>p.id===b.id)
    D.check(person||b.id==='unknown',400)
    const id='RUN-'+D.secret().slice(0,8).toUpperCase()
    record(s,id,'Gateway','Simulated incoming call','received',t)
    if(!person){record(s,id,'Request','Caller not registered','no match',t);return {id}}
    D.check(!s.scenarios.some(c=>c.user===person.id&&(['requested','ready'].includes(c.state)||s.jobs.some(j=>j.id===c.id&&!['cancelled','completed'].includes(j.state)))))
    s.scenarios.unshift({id,at:t,user:person.id,site:person.site,state:'requested',until:t+120000})
    record(s,id,'Request','Location requested from '+person.id,'pending',t)
    return {id}
  }
  const c=s.scenarios.find(c=>c.id===b.id)
  D.check(c&&c.state==='requested'&&['share','deny'].includes(b.action))
  if(b.action==='deny'){
    c.state='denied';record(s,c.id,'Request','Citizen declined location','declined',t)
    return {}
  }
  c.state='ready';c.time=t;c.until=t+120000
  s.people.find(p=>p.id===c.user).last=t
  record(s,c.id,'Upload','Simulated location received','completed',t)
  return {}
}
function view(s,t){
  prepare(s,t)
  const records=s.scenarios.filter(c=>c.state==='ready').map(c=>({...sites[c.site],id:c.id,user:c.user,time:c.time,ref:c.id,accuracy:12,demo:true}))
  return {records,events:s.activity,users:s.people,sites,scenarios:s.scenarios,practice:true,checked:t,db:true}
}
module.exports={manage,view,prepare}
