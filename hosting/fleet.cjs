'use strict'
// Single-dispatcher snapshot. Publish a state transition only after Firestore acknowledges it.
// A stale instance cannot overwrite newer state during a rolling deploy.
function fleetStore(ref,initial){
  let last, revision, loaded=false, checked=0
  let tail=Promise.resolve()
  async function change(fn){
    if(!loaded || Date.now()-checked>30000){
      const snap=await ref.get()
      revision=snap.updateTime
      last=snap.exists?snap.get('state'):JSON.stringify(initial())
      loaded=true
      checked=Date.now()
    }
    const s=JSON.parse(last)
    const result=fn(s,Date.now())
    const next=JSON.stringify(s)
    if(next!==last){
      if(Buffer.byteLength(next)>950000)throw Error('Dispatch state limit')
      try{
        const saved=revision?await ref.update({state:next},{lastUpdateTime:revision}):await ref.create({state:next})
        revision=saved.writeTime
        checked=Date.now()
        last=next
      }catch(e){
        loaded=false
        throw Object.assign(Error('Dispatch write not confirmed'),{status:503})
      }
    }
    return result
  }
  return fn=>{
    const result=tail.then(()=>change(fn))
    tail=result.catch(()=>{})
    return result
  }
}
module.exports={fleetStore}
