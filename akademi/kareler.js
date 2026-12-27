(()=>{
 const el=id=>document.getElementById(id),modal=document.createElement('dialog');
 modal.className='kare-modal';modal.setAttribute('aria-label','Büyütülmüş fotoğraf');
 modal.innerHTML='<img alt=""><div><span></span><button type="button">Kapat</button></div>';
 document.body.append(modal);
 modal.querySelector('button').onclick=()=>modal.close();
 modal.addEventListener('click',e=>{if(e.target===modal||e.target.tagName==='IMG')modal.close()});
 document.querySelectorAll('.buyut').forEach(b=>b.onclick=()=>{
  const img=b.querySelector('img'),pic=modal.querySelector('img');pic.src=img.src;pic.alt=img.alt;
  modal.querySelector('span').textContent=img.alt;modal.showModal()
 });
 if(!el('floatingBackTop')){
  const bt=document.createElement('button');
  bt.id='floatingBackTop';bt.type='button';bt.className='floating-back-top';bt.hidden=true;
  bt.title='Yukarı dön';bt.setAttribute('aria-label','Sayfanın başına dön');
  bt.innerHTML='<span aria-hidden="true">↑</span><span class="back-label">YUKARI</span>';
  document.body.append(bt);
  const toggleBt=()=>{bt.hidden=window.scrollY<220};
  window.addEventListener('scroll',toggleBt,{passive:true});
  window.addEventListener('resize',toggleBt,{passive:true});
  toggleBt();
  bt.onclick=()=>window.scrollTo({top:0,behavior:'smooth'});
 }
 const slider=el('sureler');if(!slider)return;
 const steps=JSON.parse(el('adimlar').textContent),frame=el('selale').querySelector('img'),keys=el('selale').querySelectorAll('.sec button');
 let images=[],current=0;
 function prepare(){
  if(images.length)return;
  images=steps.map(s=>{let img=new Image();img.src=s.src;return img})
 }
 function select(index){
  prepare();slider.value=index;let step=steps[index];current=index;
  slider.setAttribute('aria-valuetext',step.time+' saniye');
  keys.forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.step)===index));
  function show(){
   if(current!==index)return;
   frame.src=step.src;frame.alt='Şelale · '+step.time+' sn';
   el('sure').textContent=step.time+' sn';el('sira').textContent='Kare '+(index+1)+' / '+steps.length;
   el('fnum').textContent=step.f;el('isoDegeri').textContent=step.iso;
   el('gozlem').textContent=step.tip
  }
  if(images[index].complete&&images[index].naturalWidth)show();
  else{images[index].onload=show;images[index].onerror=()=>{if(current===index)el('gozlem').textContent='Kare yüklenemedi. Bağlantını kontrol edip sayfayı yenile.'}}
 }
 slider.oninput=()=>select(+slider.value);
 keys.forEach(b=>b.onclick=()=>select(+b.dataset.step));
 if('IntersectionObserver' in window){let obs=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){prepare();obs.disconnect()}},{rootMargin:'650px'});obs.observe(el('selale'))}else prepare()
})();
