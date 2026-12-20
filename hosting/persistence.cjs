'use strict'
const assert=require('node:assert/strict')
const {fleetStore}=require('./fleet.cjs')
const D=require('../EmergencyLogMonitor_Web/dispatch')
const {database}=require('../EmergencyBackend/server')
async function run(){
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8381')
  const db=database()
  try{
    const open=()=>fleetStore(db.doc('ers_dispatch/test'),D.fleet)
    const first=open(),other=open()
    await other(()=>{})
    const {code}=await first((s,t)=>D.admin(s,{action:'pair',unit:'CHECK-01'},[],t))
    await assert.rejects(other((s,t)=>D.admin(s,{action:'pair',unit:'CHECK-02'},[],t)))
    const {token}=await open()((s,t)=>D.pair(s,code,t))
    const update=open()
    await update((s,t)=>D.driver(s,token,{action:'online',lat:17.39,lng:78.48},t))
    await update((s,t)=>D.admin(s,{action:'demo'},[],t))
    const offered=await open()((s,t)=>D.driver(s,token,{action:'poll'},t))
    assert.equal(offered.job.state,'offered')
    assert.equal(offered.job.lat,undefined)
    for(const action of ['accept','arrive','complete']){
      await open()((s,t)=>D.driver(s,token,{id:offered.job.id,action},t))
    }
    await open()(s=>{assert.equal(s.jobs[0].state,'completed');assert.equal(s.jobs[0].lat,undefined)})
    console.log('PASS Firestore restart recovery, stale-writer protection, pairing, trip and pickup removal')
  }finally{await db.terminate()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
