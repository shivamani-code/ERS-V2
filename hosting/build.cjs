'use strict'
const fs=require('node:fs'),path=require('node:path'),{gunzipSync}=require('node:zlib')
const ops='EmergencyLogMonitor_Web',driver='EmergencyAmbulanceConsole',out='dist'
function read(file){return fs.readFileSync(file,'utf8')}
function put(name,body){
  const file=path.join(out,name)
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,body)
}
function swap(text,a,b){
  if(!text.includes(a))throw Error('Missing frontend integration point: '+a)
  return text.replaceAll(a,b)
}
for(const name of ['style.css','streetmap.js']) put(name,read(ops+'/'+name))
for(const name of ['leaflet.js','leaflet.css','../LICENSE']){
  put(path.basename(name),read(ops+'/node_modules/leaflet/dist/'+name))
}
for(const name of fs.readdirSync(ops+'/hyderabad')){
  if(/^1[23]-[0-9]{4}-[0-9]{4}\.json\.gz$/.test(name))
    put('streets/'+name.slice(0,-3),gunzipSync(fs.readFileSync(ops+'/hyderabad/'+name)))
}
put('access.css',read('hosting/access.css'))
put('index.html',swap(read(ops+'/index.html').replace('</head>','<link rel="stylesheet" href="/access.css"></head>'),'</body>',read('hosting/signin.html')+'</body>'))
let admin=swap(read(ops+'/app.js'),"location.hash.slice(1)||sessionStorage.getItem('ersKey')","sessionStorage.getItem('ersKey')")
admin=swap(admin,'fetch(url,',"fetch('/api/ers?route='+url.slice(1),")
admin=swap(admin,"'Locked. Run Open-Admin.ps1 on this computer.'","'Access denied. Check the admin key.'")
admin=swap(admin,'AbortSignal.timeout(6000)','AbortSignal.timeout(15000)')
admin=swap(admin,'load();setInterval(',read('hosting/signin.js')+'\nsetInterval(')
put('app.js',admin)
const html=read(driver+'/index.html').replace('LOCAL','WEB')
put('drive/index.html',html)
put('driver.css',read(driver+'/driver.css'))
let js=swap(read(driver+'/driver.js'),'fetch(path,',"fetch('/api/ers?route='+path.slice(1),")
js=swap(js,"history.replaceState(null,'','/')","history.replaceState(null,'','/drive/')")
put('driver.js',js.replace("'CLOUD'","'WEB'"))
