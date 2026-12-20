const $=s=>document.querySelector(s)
const photos=['8.jpg','0.jpg','6.jpg','3.jpg']
const products=[
 ['Sofá sob medida','A largura, a profundidade e o desenho dos braços podem ser definidos de acordo com a sua sala.',photos[1]],
 ['Sofá de canto','Aproveite duas paredes ou separe a sala de estar da sala de jantar com um sofá em L.',photos[0]],
 ['Sofá-cama','O assento avança e o encosto se transforma em uma superfície para dormir. Veja a abertura na demonstração 3D.', 'cama.jpg']
]
for(const logo of document.querySelectorAll('.logo'))logo.innerHTML='RONE<small>ESTOFADOS</small>'
let current=0
const pad=n=>String(n).padStart(2,'0')
const duration=9000
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
const autoplay=$('#autoplay')
let paused=reducedMotion.matches
let visible=false
let timer

// A própria animação da barra marca a hora da troca, inclusive após uma pausa.
function syncPlayback(){
 const label=paused?'Retomar fotos':'Pausar fotos'
 autoplay.title=label
 autoplay.setAttribute('aria-label',label)
 autoplay.classList.toggle('paused',paused)
 if(paused||!visible||document.hidden)timer.pause()
 else timer.play()
}
autoplay.onclick=()=>{paused=!paused;syncPlayback()}
reducedMotion.onchange=()=>{paused=reducedMotion.matches;syncPlayback()}

function show(n){
 current=(n+photos.length)%photos.length
 photos.forEach((_,i)=>{
 $('#slides').children[i].classList.toggle('active',current===i)
 $('#thumbs').children[i].setAttribute('aria-current',current===i)
 })
 $('#number').textContent=pad(current+1)
 timer?.cancel()
 timer=$('.controls b').animate(
   [{transform:'scaleX(0)'},{transform:'scaleX(1)'}],
   {duration,fill:'both'}
 )
 timer.onfinish=()=>show(current+1)
 syncPlayback()
}
photos.forEach((src,i)=>{
 const img=new Image(),btn=document.createElement('button')
 img.src=src;img.alt='';img.draggable=false
 $('#slides').append(img)
 btn.append(img.cloneNode())
 btn.setAttribute('aria-label','Ver foto '+(i+1))
 btn.onclick=()=>show(i)
 $('#thumbs').append(btn)
})
$('#total').textContent=pad(photos.length)
$('#next').onclick=()=>show(current+1)
$('#prev').onclick=()=>show(current-1)
show(0)
new IntersectionObserver(([entry])=>{
 visible=entry.isIntersecting
 syncPlayback()
}).observe($('#inicio'))
document.addEventListener('visibilitychange',syncPlayback)
let start
$('#inicio').onpointerdown=e=>start=e.target.closest('a,button')?null:e.clientX
$('#inicio').onpointerup=e=>{
 if(start!=null&&Math.abs(e.clientX-start)>45)show(current+Math.sign(start-e.clientX))
 start=null
}
document.onkeydown=e=>{
 if(e.key==='Escape')menuOpen(false)
 if($('dialog').open||$('#inicio').getBoundingClientRect().bottom<100||e.target.closest('form'))return
 if(e.key==='ArrowRight')show(current+1)
 if(e.key==='ArrowLeft')show(current-1)
}
function menuOpen(open){
 $('#menu').classList.toggle('open',open)
 $('#toggle').setAttribute('aria-expanded',open)
 $('#toggle').textContent=open?'×':'☰'
}
$('#toggle').onclick=()=>menuOpen(!$('#menu').classList.contains('open'))
$('header').addEventListener('click',e=>{if(e.target.closest('a'))menuOpen(false)})
$('#detail').src=photos[3]
products.forEach(([name,desc,src],i)=>{
 const card=document.createElement('button')
 card.className='card'
 card.innerHTML='<span class="photo-frame"><img alt="" src="'+src+'"></span><span class="caption">'+name+'<svg><use href="#arrow"/></svg></span>'
 card.onclick=()=>{
 $('#title').textContent=name
 $('#large').src=src
 $('#desc').textContent=desc
 $('#choose').onclick=()=>{$('#type').selectedIndex=i;$('dialog').close()}
 $('dialog').showModal()
 }
 $('#gallery').append(card)
 $('#type').add(new Option(name))
})
$('#type').add(new Option('Ainda estou decidindo'))

// Em navegadores sem animações ligadas à rolagem, a entrada tem duração fixa.
if(!CSS.supports('(animation-timeline:view()) and (animation-range:entry 0% cover 20svh)')){
 const reveal=new IntersectionObserver(entries=>{
  for(const entry of entries){
   if(entry.isIntersecting)entry.target.classList.add('entering')
   else if(entry.boundingClientRect.top>0)entry.target.classList.remove('entering')
  }
 })
 const blocks='#modelos h2,.card,.sticky>div:first-child,#stage,.detail-frame,#medida h2,details,#orcamento>div,form,footer a'
 document.querySelectorAll(blocks).forEach(block=>reveal.observe(block))
}

$('#close').onclick=()=>$('dialog').close()
const phone='556492606189'
$('#phone').textContent='(64) 9260-6189'
$('#phone').href='tel:+'+phone
$('form').onsubmit=e=>{
 e.preventDefault()
 const message=['Olá, Rone Estofados! Gostaria de solicitar um orçamento.','Modelo: '+$('#type').value,'Cidade: '+$('#city').value,$('#notes').value.trim()].filter(Boolean).join('\n')
 window.open('https://wa.me/'+phone+'?text='+encodeURIComponent(message),'_blank','noopener,noreferrer')
}
