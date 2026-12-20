const access=$('access')
access.oncancel=e=>e.preventDefault()
$('accessForm').onsubmit=async e=>{
  e.preventDefault()
  const field=$('adminAccess')
  const candidate=field.value
  field.value=''
  if(!/^[a-f0-9]{64}$/.test(candidate))return
  $('accessError').textContent='Connecting…'
  try{
    const r=await fetch('/api/ers?route=status',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+candidate},body:'{}',redirect:'error',signal:AbortSignal.timeout(15000)})
    if(r.ok && (await r.json()).now){
      sessionStorage.setItem('ersKey',candidate)
      location.reload()
      return
    }
    $('accessError').textContent=r.status===401?'Access denied. Check your key.':'Dispatch is unavailable. Check the server configuration.'
  }catch{$('accessError').textContent='Could not reach dispatch. Try again.'}
}
if(!key)access.showModal()
else load()
