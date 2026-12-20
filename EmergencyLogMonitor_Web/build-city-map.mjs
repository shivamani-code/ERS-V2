import {VectorTile} from '@mapbox/vector-tile'
import Pbf from 'pbf'
import {gzipSync} from 'node:zlib'
import {mkdirSync,writeFileSync,existsSync} from 'node:fs'
const release='20261214_190122_pt'
const jobs=[]
mkdirSync('hyderabad',{recursive:true})
for(const z of [12,13]){
  const n=2**z
  const col=lon=>Math.floor((lon+180)/360*n)
  const row=lat=>Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n)
  for(let x=col(78.18);x<=col(78.79);x++)for(let y=row(17.71);y<=row(17.18);y++)jobs.push({z,x,y})
}
async function save({z,x,y}){
  const path='hyderabad/'+[z,x,y].join('-')+'.json.gz'
  if(existsSync(path))return
  const res=await fetch('https://tiles.openfreemap.org/planet/'+release+'/'+z+'/'+x+'/'+y+'.pbf',{signal:AbortSignal.timeout(15000)})
  if(!res.ok)throw Error('HTTP '+res.status)
  const vt=new VectorTile(new Pbf(new Uint8Array(await res.arrayBuffer())))
  const groups={},labels=[]
  for(const layer of ['landcover','landuse','water','waterway','transportation','place','transportation_name']){
    const src=vt.layers[layer]
    if(!src)continue
    for(let i=0;i<src.length;i++){
      const f=src.feature(i),p=f.properties,c=p.class
      let key=layer
      if(layer==='landcover'||layer==='landuse'){
        if(['wood','grass','park','forest','pitch'].includes(c))key='green'
        else if(['hospital','college','school','university','industrial'].includes(c))key='block'
        else continue
      }
      if(layer==='transportation'){
        if(!['motorway','trunk','primary','secondary','tertiary','minor','service','rail','transit'].includes(c))continue
        key=c
      }
      if(layer==='place'||layer==='transportation_name'){
        const label=p.name_en||p['name:latin']||p.name||p.ref
        if(!label||label.length>55)continue
        const g=f.loadGeometry()[0],q=g[Math.floor(g.length/2)]
        labels.push([Math.round(q.x*4096/f.extent),Math.round(q.y*4096/f.extent),label,layer==='place'?c:'road'])
      }else{
        for(const g of f.loadGeometry()){
          const flat=[]
          for(const q of g)flat.push(Math.round(q.x*4096/f.extent),Math.round(q.y*4096/f.extent))
          if(flat.length>=4)(groups[key]??=[]).push(flat)
        }
      }
    }
  }
  writeFileSync(path,gzipSync(JSON.stringify({groups,labels}),{level:9}))
}
let errors=0
console.log('Regional tiles',jobs.length)
async function work(){
  while(jobs.length){
    const tile=jobs.shift()
    for(let n=0;n<3;n++){
      try{await save(tile);break}
      catch(e){if(n===2){console.log(tile,e.message);errors++}else await new Promise(r=>setTimeout(r,1200))}
    }
  }
}
await Promise.all([work(),work(),work(),work()])
if(errors)process.exitCode=1
