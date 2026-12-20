'use strict'
// Local Hyderabad vector streets, rendered in the Leaflet pixel coordinate system.
window.ersStreets=function(map){
  const cache=new Map()
  const credit='© OpenStreetMap contributors · OpenMapTiles · OpenFreeMap'
  const osm=typeof window.ERS_EMBEDDED==='undefined'?
    '<a href="https://openfreemap.org/" rel="noreferrer" target="_blank">OpenFreeMap</a> · <a href="https://openmaptiles.org/" rel="noreferrer" target="_blank">OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" rel="noreferrer" target="_blank">© OpenStreetMap</a>':credit
  function load(z,x,y){
    const path='/streets/'+z+'-'+x+'-'+y+'.json'
    if(cache.has(path))return cache.get(path)
    const data=fetch(path,{signal:AbortSignal.timeout(10000)}).then(r=>{
      if(!r.ok)throw Error()
      return r.json()
    }).catch(()=>{cache.delete(path);return null})
    if(cache.size>=128)cache.delete(cache.keys().next().value)
    cache.set(path,data)
    return data
  }
  const Roads=L.Layer.extend({
    options:{attribution:osm},
    onAdd(m){
      this.canvas=L.DomUtil.create('canvas','leaflet-layer leaflet-zoom-hide',m.getPane('tilePane'))
      this.canvas.setAttribute('aria-hidden','true')
      m.on('moveend resize',this.paint,this);this.paint()
    },
    onRemove(m){m.off('moveend resize',this.paint,this);this.canvas.remove();this.sequence++},
    async paint(){
      const m=this._map
      if(!m)return
      const size=m.getSize()
      if(!size.x||!size.y)return
      const sequence=this.sequence=(this.sequence||0)+1
      const origin=m.getPixelBounds().min,zoom=m.getZoom()
      const z=zoom>=13?13:12,span=256*Math.pow(2,zoom-z)
      const nw=m.project([17.71,78.18],z).divideBy(256).floor()
      const se=m.project([17.18,78.79],z).divideBy(256).floor()
      const tasks=[]
      for(let x=Math.max(nw.x,Math.floor(origin.x/span));x<=Math.min(se.x,Math.floor((origin.x+size.x)/span));x++)
        for(let y=Math.max(nw.y,Math.floor(origin.y/span));y<=Math.min(se.y,Math.floor((origin.y+size.y)/span));y++)
          tasks.push(load(z,x,y).then(tile=>({tile,x:x*span-origin.x,y:y*span-origin.y})))
      const tiles=await Promise.all(tasks)
      if(this.sequence!==sequence||!this._map)return
      const canvas=this.canvas
      const dpr=Math.min(window.devicePixelRatio||1,2)
      L.DomUtil.setPosition(canvas,m.containerPointToLayerPoint([0,0]))
      canvas.width=size.x*dpr;canvas.height=size.y*dpr
      canvas.style.width=size.x+'px';canvas.style.height=size.y+'px'
      const g=canvas.getContext('2d');g.scale(dpr,dpr)
      g.fillStyle='#f3f2ed';g.fillRect(0,0,size.x,size.y)
      const scale=span/4096,labels=[],weight=Math.min(3.4,Math.max(.45,2**((zoom-13)*.52)))
      const roads=[['service',.9],['minor',1.4],['tertiary',2.4],['secondary',3],['primary',3.7],['trunk',4.4],['motorway',4.8]]
      for(const {x,y,tile} of tiles){
        if(!tile)continue
        g.save();g.translate(x,y);g.beginPath();g.rect(0,0,span+.5,span+.5);g.clip()
        g.lineCap='round';g.lineJoin='round'
        function draw(key,color,width=0){
          const shapes=tile.groups[key]
          if(!shapes)return
          g.beginPath()
          for(const pts of shapes){
            g.moveTo(pts[0]*scale,pts[1]*scale)
            for(let j=2;j<pts.length;j+=2)g.lineTo(pts[j]*scale,pts[j+1]*scale)
          }
          if(!width){g.fillStyle=color;g.fill('evenodd')}
          else{g.strokeStyle=color;g.lineWidth=width;g.stroke()}
        }
        draw('block','#e7e5e0');draw('green','#cae5c6');draw('water','#a7d8ef');draw('waterway','#99cfe8',1.5*weight)
        for(const [name,width] of roads)if(zoom>=12||width>1.5)draw(name,'#d4d2c9',width*weight+1.3)
        for(const [name,width] of roads)if(zoom>=12||width>1.5)draw(name,width>=3.7?'#ffe1a1':'#fff',width*weight)
        g.setLineDash([4,3]);draw('rail','#a6a3ae',weight);draw('transit','#ac9ece',weight);g.restore()
        for(const [a,b,label,type] of tile.labels)labels.push({x:x+a*scale,y:y+b*scale,label,type})
      }
      const boxes=[],priority={city:1,town:2,suburb:3,village:4,hamlet:5,road:6}
      g.textAlign='center';g.textBaseline='middle'
      for(const {x,y,label,type} of labels.sort((a,b)=>(priority[a.type]||7)-(priority[b.type]||7))){
        if(type==='road'&&zoom<13)continue
        if(x<0||y<10||x>size.x||y>size.y-12)continue
        g.font=(type==='city'?'700 16px':type==='road'?'11px':'600 12px')+' sans-serif'
        const w=g.measureText(label).width/2+6
        if(boxes.some(p=>Math.abs(p.x-x)<p.w+w&&Math.abs(p.y-y)<20))continue
        boxes.push({x,y,w});g.lineWidth=3;g.strokeStyle='#ffffffed';g.strokeText(label,x,y)
        g.fillStyle=type==='road'?'#715d42':'#445764';g.fillText(label,x,y)
      }
      const available=tiles.filter(t=>t.tile).length
      const local=m.getBounds().intersects([[17.18,78.18],[17.71,78.79]])
      canvas.dataset.loaded=String(available)
      if(!local||available!==tiles.length||!available){
        const note=local?'Local street data unavailable':'Outside Hyderabad map coverage'
        g.fillStyle='#794817';g.font='bold 12px sans-serif';g.fillText(note,size.x/2,22)
      }
    }
  })
  return new Roads().addTo(map)
}
