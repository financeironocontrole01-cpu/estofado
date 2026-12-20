import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const stage = document.querySelector('#stage')
const section = document.querySelector('#cama')
const meter = document.querySelector('#meter')
const {clamp, smoothstep} = T.MathUtils
const {abs, sin, cos, exp, PI, sqrt, max} = Math

function progress() {
  const range = section.offsetHeight - section.firstElementChild.offsetHeight
  return clamp(-section.getBoundingClientRect().top / range, 0, 1)
}

// Linho em escala física. Os fios alternam entre trama e urdume, com pequenas
// variações de espessura e de cor. O relevo usa o mesmo padrão da cor.
function linen(renderer) {
  const size = 512
  let seed = 314159
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const threads = Array.from({length:128}, () => random() - .5)
  const pixels = new Uint8Array(size * size * 4)
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const u = x/4 + .15*sin(y*PI/32) + .1*sin(x*PI/16)
    const v = y/4 + .14*cos(x*PI/64)
    const stitch = cos(PI*u) * cos(PI*v)
    const grain = 23*(threads[x>>2]+threads[y>>2]) + 50*(random()-.5)
    const light = clamp(202 + 32*stitch + 14*(cos(2*PI*u)+cos(2*PI*v)) + grain, 60, 255)
    pixels.set([light,light,light,255], (y*size+x)*4)
  }
  const tex = new T.DataTexture(pixels, size, size)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

function install(parent, geometry, material, x=0, y=0, z=0) {
  const mesh = new T.Mesh(geometry,material)
  mesh.position.set(x,y,z)
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

// Os painéis se encontram nas quinas arredondadas. Calculamos a mesma
// deformação para a superfície, os debruns e o sombreado das dobras.
function upholstered(parent, material, half, divisions, radius, shape) {
  const geometry = new T.BoxGeometry(2,2,2,...divisions)
  const {position,uv} = geometry.attributes
  const colors = new Float32Array(position.count*3)
  const inner = half.clone().subScalar(radius)
  const lower = inner.clone().negate()
  const core = new T.Vector3()
  const pt = new T.Vector3()
  const edges = new Map()

  function surface(x,y,z) {
    pt.set(x,y,z).multiply(half)
    core.copy(pt).clamp(lower,inner)
    pt.sub(core).setLength(radius).add(core)
    return shape(pt,x,y,z)
  }
  function spread(t) { return t*(1.28-.28*t*t) }
  for (let i=0; i<position.count; i++) {
    const x=spread(position.getX(i)), y=spread(position.getY(i)), z=spread(position.getZ(i))
    const shade = surface(x,y,z)
    position.setXYZ(i,pt.x,pt.y,pt.z)
    colors.set([shade,shade,shade],i*3)
    const side = geometry.attributes.normal.getX(i) !== 0
    const top = geometry.attributes.normal.getY(i) !== 0
    uv.setXY(i, (side?z*half.z:x*half.x)/.39, (top?z*half.z:y*half.y)/.39)
    if ((abs(x)===1)+(abs(y)===1)+(abs(z)===1)>1) {
      const key = [x,y,z].join(',')
      if (!edges.has(key)) edges.set(key,[])
      edges.get(key).push(i)
    }
  }
  geometry.setAttribute('color',new T.BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  const normals = geometry.attributes.normal
  for (const indices of edges.values()) {
    core.set(0,0,0)
    for (const i of indices) core.add(pt.fromBufferAttribute(normals,i))
    core.normalize()
    for (const i of indices) normals.setXYZ(i,core.x,core.y,core.z)
  }
  const part = install(parent,geometry,material)
  function seam(axis,level,cord,thickness) {
    const points=[]
    for (let side=0;side<4;side++) for (let j=0;j<50;j++) {
      const t=spread(j/25-1)
      const a=[t,1,-t,-1][side], b=[-1,t,1,-t][side]
      if (axis==='x') surface(level,a,b)
      else surface(a,level,b)
      points.push(pt.clone())
    }
    const curve = new T.CatmullRomCurve3(points,true)
    const edge = install(part,new T.TubeGeometry(curve,260,thickness,6,true),cord)
    edge.castShadow=false
  }
  return {part,seam}
}

function cushion(parent, cloth, cord, side, backrest) {
  const depth = backrest ? .38 : .412
  const {part,seam} = upholstered(parent,cloth,new T.Vector3(.52,.103,depth),
    [84,14,58],.071,(p,x,y,z)=>{
      const u=abs(x), v=abs(z)
      const crown=(1-x*x)*(1-z*z)
      const edge = max(u,v)
      const wrinkle = .004*(sin(39*x+9*z)+.46*sin(65*x-11*z)+sin(53*z+7*x))*edge**7
      const upper = smoothstep(y,.1,1)
      let indent = 0
      // Três pontos de repuxo, com vincos que se dissipam no estofamento.
      if (upper>0 && u<.95) {
        const dx=(x-Math.round(x/.56)*.56)*.52
        const dz=(z-(backrest?-.07:.01))*depth
        const r=sqrt(dx*dx+dz*dz)
        const folds=sin(5*Math.atan2(dx,dz)+r*16+side)
        indent = (.72*exp(-r*r/.0038) + .28*exp(-r*r/.00032)
          + .14*folds*exp(-r*r/.0045)*smoothstep(r,0,.025))*(backrest?1:.62)
      }
      p.y += upper*((backrest ? .065 : .041)*crown - .043*indent + wrinkle)
      p.x += x*(1-z*z)*.005*(1-y*y)
      p.z += z*(1-x*x)*.007*(1-y*y)
      const gap = .52*exp(-((1+side*x)**2)/.009)
      const crease = .37*exp(-((1+(backrest?-z:z))**2)/.045)
      const sides = .24*exp(-((1-side*x)**2)/.025)
      const shade=1-gap-sides-crease-.45*indent
      return max(.19,shade)*(.65+.35*smoothstep(y,-1,.12))
    })
  part.position.set(side*.523,backrest ? 0 : .35,backrest ? -.382 : 0)
  seam('y',.47,cord,.0044)
  seam('y',-.54,cord,.0036)
  if (backrest) {
    const button=new T.SphereGeometry(.016,14,8)
    for (const x of [-.56,0,.56]) {
      const tuft=install(part,button,cord,x*.52,.103+.065*(1-x*x)-.034,-.07*depth)
      tuft.scale.y=.52
    }
  }

  // A sombra das almofadas sai do assento conforme o encosto reclina.
  // Guardamos apenas os vértices afetados e interpolamos entre os dois apoios.
  const {position,color}=part.geometry.attributes
  const affected=[]
  for (let i=0;i<position.count;i++) {
    if (position.getY(i)<.035) continue
    const dx=position.getX(i)-side*.227
    const z=position.getZ(i)
    const width=exp(-((dx/.29)**4))
    const closed=(backrest ? .69*exp(-(((z-.102)/.31)**4))
                           : .8*exp(-(((z+.164)/.146)**2)))*width
    const open=backrest ? .74*exp(-(((z+.045)/.295)**4))*width : 0
    if (max(closed,open)>.002) {
      const shade=color.getX(i)
      affected.push([i,shade*(1-closed),shade*(closed-open)])
    }
  }
  let last=-1
  return recline=>{
    const t=smoothstep(recline,0,.72)
    if (last===t) return
    last=t
    for (const [i,from,delta] of affected) {
      const shade=from+delta*t
      color.setXYZ(i,shade,shade,shade)
    }
    color.needsUpdate=true
  }
}

function pillow(parent, side, fabric, piping) {
  const {part,seam}=upholstered(parent,fabric,new T.Vector3(.275,.03,.265),
    [82,8,44],.026,(p,x,y,z)=>{
      const fill=max(0,(1-x*x)*(1-z*z))
      const press = .009*exp(-((x+.24*side)**2+(z-.25)**2)*15)
      const fold = (.006*sin(33*x-5*z)+.004*cos(51*x+12*z))*(abs(z)**6)
                 + (.006*sin(27*z+5*x)+.003*cos(54*z-9*x))*(abs(x)**6)
      const rib=cos(32*PI*x)
      p.y += y*(.105*fill**.53-press+fold+.0017*rib)
      p.x -= .023*x*(1-z*z)
      p.z -= .021*z*(1-x*x)
      return .46+.51*smoothstep(y,-1,.6)-.18*abs(z)**8+.067*rib
    })
  seam('y',0,piping,.0038)
  part.position.x=side*.733
  part.rotation.y=side>0 ? .13 : -.08
  return part
}

function arm(parent,side,cloth,cord) {
  const {part,seam}=upholstered(parent,cloth,new T.Vector3(.127,.245,.567),
    [14,18,40],.064,(p,x,y,z)=>{
      p.y+=.016*y*(1-x*x)*(1-z*z)-.037*z*smoothstep(y,-1,.9)
      p.x+=.008*x*(1-y*y)*(1-z*z)
      return (.66+.34*smoothstep(y,-1,.05))*(1-.5*smoothstep(-x*side,.2,1)*smoothstep(1-z,0,.32))
    })
  part.position.set(side*1.17,.395,-.102)
  seam('x',side*.61,cord,.004)
  seam('x',-side*.61,cord,.004)
}

// Sombras difusas de contato acompanham os pés e a extensão do assento.
function shadowMap() {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const ctx=canvas.getContext('2d')
  const gradient=ctx.createRadialGradient(128,128,0,128,128,128)
  gradient.addColorStop(0,'#1e0e07')
  gradient.addColorStop(.42,'#23120ae6')
  gradient.addColorStop(.72,'#331c1040')
  gradient.addColorStop(1,'#331c1000')
  ctx.fillStyle=gradient
  ctx.fillRect(0,0,256,256)
  return new T.CanvasTexture(canvas)
}

const schemes = {
  Caramelo: ['#be8b61','#efdebf'],
  Verde:    ['#315850','#dec19c'],
  Areia:    ['#dcd0b9','#a57553'],
  Grafite:  ['#494849','#b4b1a4']
}

function init() {
  const renderer = new T.WebGLRenderer({alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  stage.replaceChildren(renderer.domElement)
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(23,1,.1,40)
  const root=new T.Group(), seat=new T.Group(), back=new T.Group()
  scene.add(root)
  root.add(seat,back)

  const key=new T.DirectionalLight(0xfff4e8,3.05)
  key.position.set(-5,5,3.7)
  key.castShadow=true
  key.shadow.mapSize.set(1024,1024)
  Object.assign(key.shadow.camera,{left:-1.9,right:1.9,top:1.9,bottom:-1.9,near:3,far:12})
  key.shadow.normalBias=.009
  key.shadow.radius=4
  const rim=new T.DirectionalLight(0xfff8ed,2.28)
  rim.position.set(2,2,-4)
  scene.add(new T.HemisphereLight(0xfffaff,0xf5e2d5,1.03),key,rim)

  const weave=linen(renderer)
  const fabricOptions={map:weave,bumpMap:weave,bumpScale:.0025,vertexColors:true,roughness:.92}
  const fabric=new T.MeshStandardMaterial(fabricOptions)
  const pillowcase=new T.MeshStandardMaterial(fabricOptions)
  const cord=new T.MeshStandardMaterial({roughness:.96})
  const piping=cord.clone()
  const base=new T.MeshStandardMaterial({map:weave,roughness:.9})
  const wood=new T.MeshStandardMaterial({color:0x61361e,roughness:.52})
  const trim=new T.MeshStandardMaterial({color:0xa97943,metalness:.35})
  const ao=shadowMap()
  function contact(parent,x,z,w,d,opacity) {
    const shadow=new T.Mesh(new T.PlaneGeometry(w,d),
      new T.MeshBasicMaterial({map:ao,transparent:true,opacity,depthWrite:false}))
    shadow.position.set(x,.002,z)
    shadow.rotation.x=-PI/2
    parent.add(shadow)
  }
  function foot(parent,x,z,size) {
    const leg = install(parent,new T.CylinderGeometry(size,size*.68,.13,24),wood,x,.07,z)
    leg.rotation.z=Math.sign(x)*.13
    install(leg,new T.CylinderGeometry(size*.71,size*.69,.014,24),trim,0,-.062,0)
    contact(parent,x,z,.42,.27,.58)
    contact(parent,x,z,.21,.14,.87)
  }
  function plank(parent,w,h,d,x,y,z,r,m) {
    return install(parent,new RoundedBoxGeometry(w,h,d,3,r),m,x,y,z)
  }
  plank(root,2.13,.095,.74,0,.19,-.30,.017,base)
  plank(seat,2.075,.116,.83,0,.19,0,.029,base)
  plank(seat,2.04,.033,.792,0,.12,0,.009,wood)
  contact(root,0,-.13,3.94,1.91,.53)
  contact(seat,0,0,3.64,1.44,.55)
  contact(seat,.16,-.1,3.9,2.07,.19)
  const cushions=[], contactShadows=[]
  for (const side of [-1,1]) {
    arm(root,side,fabric,cord)
    plank(root,.216,.048,1.06,side*1.17,.142,-.1,.009,wood)
    for (const z of [-.55,.35]) foot(root,side*1.17,z,.056)
    foot(seat,side*.89,.326,.043)
    contact(root,side*1.14,-.09,.68,1.9,.49)
    contactShadows.push(cushion(seat,fabric,cord,side,false))
    contactShadows.push(cushion(back,fabric,cord,side,true))
    cushions.push(pillow(back,side,pillowcase,piping))
  }
  let queued=false
  let lastPosition=-1
  let dirty=true
  function draw() {
    queued=false
    const w=stage.clientWidth,h=stage.clientHeight
    if(!w || !h) return
    const t=progress()
    if(!dirty && t===lastPosition) return
    dirty=false
    lastPosition=t
    if(renderer.domElement.clientWidth!==w || renderer.domElement.clientHeight!==h) renderer.setSize(w,h)
    const slide=smoothstep(t,.025,.62)
    const recline=smoothstep(t,.32,.965)
    seat.position.z=.052+.535*slide
    back.position.set(0,.35,-.425+.595*slide)
    back.rotation.x=1.33*(1-recline)
    for(const cushion of cushions) {
      const side=Math.sign(cushion.position.x)
      cushion.rotation.x=-.21*(1-recline)
      cushion.rotation.z=side*(.27-.25*recline)
      cushion.position.y=.251-.017*recline
      cushion.position.z=-.235-.185*smoothstep(recline,.22,.94)+.043*sin(PI*recline)
    }
    for (const update of contactShadows) update(recline)
    const travel=smoothstep(t,0,1)
    const angle=.48-.81*travel
    const pitch=.31+.47*travel
    const center=new T.Vector3(0,.428-.148*travel,-.04+.21*slide)
    camera.aspect=w/h
    const span=max(3.24/camera.aspect,2.04+.51*travel)
    const distance=span/(2*Math.tan(camera.fov*PI/360))
    camera.position.set(sin(angle)*cos(pitch),sin(pitch),cos(angle)*cos(pitch))
      .multiplyScalar(distance).add(center)
    camera.lookAt(center)
    camera.updateProjectionMatrix()
    renderer.render(scene,camera)
    meter.value=t
  }
  function schedule() {
    if(!queued) { queued=true; requestAnimationFrame(draw) }
  }
  function refresh() {dirty=true; schedule()}
  const palette=document.createElement('div')
  palette.className='colors'
  palette.setAttribute('role','group')
  palette.setAttribute('aria-label','Cor do sofá')
  for (const [label,[color,accent]] of Object.entries(schemes)) {
    const button=document.createElement('button')
    button.style.background=color
    button.title=label
    button.setAttribute('aria-label',label)
    button.onclick=()=>{
      for(const other of palette.children) other.setAttribute('aria-pressed',String(other===button))
      fabric.color.set(color)
      cord.color.copy(fabric.color).multiplyScalar(.66)
      base.color.copy(fabric.color).multiplyScalar(.7)
      pillowcase.color.set(accent)
      piping.color.copy(pillowcase.color).multiplyScalar(.59)
      refresh()
    }
    palette.append(button)
  }
  stage.after(palette)
  palette.firstElementChild.click()
  new ResizeObserver(refresh).observe(stage)
  addEventListener('scroll',schedule,{passive:true})
}

function fallback() {
  const frames=['sofa.jpg','meio.jpg','cama.jpg'].map(src=>{
    const image=new Image()
    image.src=src
    image.alt=''
    return image
  })
  stage.replaceChildren(...frames)
  function update() {
    const t=progress()
    frames.forEach((img,i)=>img.hidden=Math.round(t*2)!==i)
    meter.value=t
  }
  addEventListener('scroll',update,{passive:true})
  addEventListener('resize',update)
  update()
}

try { init() } catch(error) { console.warn(error); fallback() }
