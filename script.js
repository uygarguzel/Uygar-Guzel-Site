/* Uygar Güzel — v13 interaction layer */
(() => {
  'use strict';
  const backTop = document.getElementById('floatingBackTop');
  const cards = Array.from(document.querySelectorAll('#workGrid .work-card'));

  const lightbox = document.getElementById('lightbox');
  const img = document.getElementById('lightboxImage');
  const title = document.getElementById('lightboxTitle');
  const subtitle = document.getElementById('lightboxSub');
  const originalLink = document.getElementById('lightboxOriginal');
  const closeButton = document.getElementById('lightboxClose');
  const prevButton = document.getElementById('lightboxPrev');
  const nextButton = document.getElementById('lightboxNext');
  const otherImages = Array.from(document.querySelectorAll('.project-photo-link.lightbox-card'));
  let current = null;
  let previousFocus = null;

  const updateBackTop = () => {
    if (!backTop) return;
    // Show only once the user has moved beyond the home cover.
    const cover = document.getElementById('anasayfa');
    const bottomOfCover = cover ? cover.getBoundingClientRect().bottom + window.scrollY : window.innerHeight;
    backTop.hidden = window.scrollY < Math.max(350,bottomOfCover - 80);
  };
  window.addEventListener('scroll',updateBackTop,{passive:true});
  window.addEventListener('resize',updateBackTop,{passive:true});
  updateBackTop();
  backTop?.addEventListener('click', () => {
    const prev = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    document.documentElement.style.scrollBehavior = prev;
  });

  function bindFilters(section,items) {
  const filters = Array.from(document.querySelectorAll(section+' .filter-button'));
  filters.forEach(button => button.addEventListener('click', () => {
    const category = button.dataset.filter;
    filters.forEach(b => {
      const active = b === button;
      b.classList.toggle('is-active',active);
      b.setAttribute('aria-pressed',String(active));
    });
    items.forEach(card => {
      card.hidden = category !== 'all' && card.dataset.category !== category;
    });
  }));
  }
  const more = document.getElementById('moreWorks');
  const load = document.getElementById('loadWorks');
  const workGrid = document.getElementById('workGrid');
  const portfolioBar = document.querySelector('#portfoy .filter-bar');
  const filters = document.querySelectorAll('#portfoy .filter-button');
  let shown = 24;
  function renderWorks(category) {
    if (!workGrid || !more || !load) return;
    cards.forEach((card,i) => {
      card.hidden = category === 'all' ? i >= shown : card.dataset.category !== category;
    });
    more.hidden = category !== 'all';
    load.hidden = shown >= cards.length;
    const wc = document.getElementById('workCount');
    if (wc) wc.textContent = cards.length + ' fotoğraftan ' + shown + ' tanesi gösteriliyor';
  }
  const updatePortfolioBar = () => {
    if (!portfolioBar || !workGrid) return;
    const barRect = portfolioBar.getBoundingClientRect();
    const gridRect = workGrid.getBoundingClientRect();
    portfolioBar.classList.toggle('is-stuck', barRect.top <= 1 && gridRect.top < barRect.bottom + 8);
  };
  if (portfolioBar && workGrid) {
    window.addEventListener('scroll', updatePortfolioBar, {passive: true});
    window.addEventListener('resize', updatePortfolioBar, {passive: true});
    updatePortfolioBar();
  }

  filters.forEach(button => button.addEventListener('click', () => {
    filters.forEach(b => {
      b.classList.toggle('is-active',b === button);
      b.setAttribute('aria-pressed',String(b === button));
    });
    shown = 24;
    renderWorks(button.dataset.filter);
    if (portfolioBar && workGrid) {
      const barRect = portfolioBar.getBoundingClientRect();
      const gridRect = workGrid.getBoundingClientRect();
      if (gridRect.top < barRect.bottom) {
        const targetY = window.scrollY + gridRect.top - portfolioBar.offsetHeight - 16;
        window.scrollTo({top: Math.max(0, targetY), behavior: 'smooth'});
      }
    }
  }));
  if (load) {
    load.addEventListener('click', () => {
      const start = shown;
      shown = Math.min(cards.length, shown + 24);
      renderWorks('all');
      cards[start]?.focus({preventScroll:true});
    });
  }
  if (workGrid && more && load) renderWorks('all');
  bindFilters('#videolar',document.querySelectorAll('.ug-films article'));


  const allLightboxCards = [...cards,...otherImages];
  const activeSeries = () => current?.dataset.gallery === 'project' ? otherImages : cards.filter(card => !card.hidden);
  const show = card => {
    if (!lightbox || !img || !card) return;
    current = card;
    img.src = card.getAttribute('href') || '';
    img.alt = card.querySelector('img')?.alt || card.dataset.title || 'Fotoğraf';
    if (title) title.textContent = card.dataset.title || '';
    if (subtitle) subtitle.textContent = card.dataset.subtitle || '';
    if (originalLink) originalLink.href = card.getAttribute('href') || '#';
    lightbox.classList.add('is-open');
    lightbox.setAttribute('aria-hidden','false');
    document.body.style.overflow='hidden';
    if (prevButton) prevButton.hidden = activeSeries().length <= 1;
    if (nextButton) nextButton.hidden = activeSeries().length <= 1;
    closeButton?.focus({preventScroll:true});
  };
  const close = () => {
    if (!lightbox || !lightbox.classList.contains('is-open')) return;
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden','true');
    document.body.style.overflow='';
    img?.removeAttribute('src');
    current=null;
    previousFocus?.focus({preventScroll:true});
  };
  const step = change => {
    const series=activeSeries();
    if (!current || !series.length) return;
    const index=series.indexOf(current);
    show(series[(index+change+series.length)%series.length]);
  };
  allLightboxCards.forEach(card => card.addEventListener('click',e=>{
    e.preventDefault(); previousFocus=card;show(card);
  }));
  closeButton?.addEventListener('click',close);
  prevButton?.addEventListener('click',()=>step(-1));
  nextButton?.addEventListener('click',()=>step(1));
  lightbox?.addEventListener('click',e=>{if(e.target===lightbox) close();});
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){close();}
    if (!lightbox?.classList.contains('is-open')) return;
    if(e.key==='ArrowRight') step(1);
    if(e.key==='ArrowLeft') step(-1);
    if(e.key==='Tab') {
      // Keep focus on lightbox controls while the overlay is active.
      const focusable=[closeButton,prevButton,nextButton,originalLink].filter(el=>el && !el.hidden);
      const index=focusable.indexOf(document.activeElement);
      if (index<0){e.preventDefault();closeButton?.focus();return;}
      if (!e.shiftKey && index===focusable.length-1){e.preventDefault();focusable[0].focus();}
      if (e.shiftKey && index===0){e.preventDefault();focusable[focusable.length-1].focus();}
    }
  });
  // A static HTML file cannot submit to an external form endpoint reliably.
  // Hosted HTTP(S) pages use FormSubmit's regular POST, without pretending delivery.
  const contactForm = document.getElementById('contactForm');
  const localNotice = document.getElementById('contactFormLocalNotice');
  if (contactForm && location.protocol === 'file:') {
    if (localNotice) localNotice.hidden = false;
    contactForm.addEventListener('submit', event => {
      event.preventDefault();
      if (localNotice) {
        localNotice.hidden = false;
        localNotice.scrollIntoView({behavior:'smooth',block:'nearest'});
      }
    });
  }

  const year=document.getElementById('year');
  if (year) year.textContent=String(new Date().getFullYear());
})();

;(()=>{
const modal=document.querySelector('#ug-player');
if(!modal?.showModal)return;
const screen=modal.querySelector('#ug-screen');
document.querySelectorAll('.ug-play').forEach(link=>link.addEventListener('click',e=>{
 if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 e.preventDefault();
 const player=document.createElement('iframe');
 player.title=modal.querySelector('strong').textContent=link.closest('article').querySelector('h3').textContent;
 player.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
 player.allowFullscreen=true;
 player.referrerPolicy='strict-origin-when-cross-origin';
 player.src='https://www.youtube-nocookie.com/embed/'+link.dataset.yt+'?autoplay=1&rel=0';
 modal.querySelector('a').href=link.href;
 screen.replaceChildren(player);
 modal.showModal();
}));
modal.querySelector('button').onclick=()=>modal.close();
modal.addEventListener('close',()=>screen.replaceChildren());
})();

;(()=>{
const modBar=document.getElementById('temelFilters');
const rows=Array.from(document.querySelectorAll('#lessonIndex .lesson-row'));
if(modBar&&rows.length){
 const btns=Array.from(modBar.querySelectorAll('button[data-mod]'));
 btns.forEach(btn=>btn.addEventListener('click',()=>{
  const mod=btn.dataset.mod;
  btns.forEach(b=>{
   const active=b===btn;
   b.classList.toggle('is-active',active);
   b.setAttribute('aria-pressed',String(active));
  });
  rows.forEach(r=>{r.hidden=mod!=='all'&&r.dataset.mod!==mod;});
 }));
 const PROGRESS_KEY='ug_akademi_progress_v1';
 const LEGACY_KEYS={'04':['ug_ders04_state_v1'],'08':['ug_akademi_08-isik'],'09':['ug_akademi_09-diyafram'],'10':['ug_akademi_10-enstantane']};
 const safeJson=s=>{try{const v=JSON.parse(s);return v&&typeof v==='object'?v:null;}catch(e){return null;}};
 const readUnifiedProgress=()=>{
  let store={};
  try{store=safeJson(localStorage.getItem(PROGRESS_KEY)||'{}')||{};}catch(e){}
  let changed=false;
  for(let i=1;i<=30;i++){
   const id=String(i).padStart(2,'0');
   const keys=['ug_akademi_'+id].concat(LEGACY_KEYS[id]||[]);
   for(const k of keys){
    let raw=null;
    try{raw=localStorage.getItem(k);}catch(e){}
    if(!raw)continue;
    const old=safeJson(raw);
    if(!old)continue;
    const cur=store[id];
    const oldDone=Number(old.quizDone)||0;
    const curDone=cur?(Number(cur.quizDone)||0):-1;
    const oldTasks=Array.isArray(old.tasks)?old.tasks:[];
    const curTasks=cur&&Array.isArray(cur.tasks)?cur.tasks:[];
    if(!cur||oldDone>curDone||(oldDone===curDone&&oldTasks.length>curTasks.length)){
     const qTot=Number(old.quizTotal)||(cur&&Number(cur.quizTotal))||(id==='03'?12:4);
     store[id]={
      quizDone:oldDone,
      quizTotal:qTot,
      quizPicks:(old.quizPicks&&typeof old.quizPicks==='object')?old.quizPicks:(cur&&cur.quizPicks)||{},
      tasks:oldTasks.length>=curTasks.length?oldTasks:curTasks,
      tasksTotal:Number(old.tasksTotal)||(cur&&Number(cur.tasksTotal))||0,
      completed:qTot>0&&oldDone>=qTot,
      updatedAt:Number(old.updatedAt)||Date.now()
     };
     changed=true;
    }
   }
  }
  if(changed){try{localStorage.setItem(PROGRESS_KEY,JSON.stringify(store));}catch(e){}}
  return store;
 };
 const summaryEl=document.getElementById('eduProgressSummary');
 const syncDone=()=>{
  const store=readUnifiedProgress();
  let doneCount=0;
  rows.forEach(r=>{
   const num=String(r.dataset.lessonNum||'').padStart(2,'0');
   if(!num)return;
   const st=store[num];
   const badge=r.querySelector('.lesson-done');
   if(!badge)return;
   const qDone=st?Number(st.quizDone)||0:0;
   const qTot=st&&Number(st.quizTotal)?Number(st.quizTotal):(num==='03'?12:4);
   const tDone=st&&Array.isArray(st.tasks)?st.tasks.length:0;
   const isDone=Boolean(st&&(st.completed===true||(qTot>0&&qDone>=qTot)));
   if(isDone){
    doneCount++;
    badge.textContent='✓ Tamamlandı';
    badge.classList.remove('is-partial');
    badge.hidden=false;
   }else if(qDone>0){
    badge.textContent=qDone+'/'+qTot+' soru';
    badge.classList.add('is-partial');
    badge.hidden=false;
   }else if(tDone>0){
    badge.textContent=tDone+' pratik';
    badge.classList.add('is-partial');
    badge.hidden=false;
   }else{
    badge.hidden=true;
    badge.classList.remove('is-partial');
   }
  });
  if(summaryEl){
   summaryEl.textContent=doneCount+' / '+rows.length+' ders tamamlandı';
   summaryEl.classList.toggle('has-progress',doneCount>0);
  }
 };
 syncDone();
 window.addEventListener('focus',syncDone);
 window.addEventListener('pageshow',syncDone);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncDone();});
 window.addEventListener('storage',syncDone);
}

/* #egitim Hızlı Konu / Terim Arama Motoru (30 Ders + 12 Simülatör + 4 Atölye + Oyun + Cep Kartları + 5 Uygulama) */
const eduInput=document.getElementById('eduSearch');
const eduClear=document.getElementById('eduSearchClear');
const eduOut=document.getElementById('eduSearchResults');
if(eduInput&&eduOut){
 const normTr=s=>String(s||'')
  .replace(/İ/g,'i').replace(/I/g,'i').replace(/ı/g,'i')
  .replace(/Ş/g,'s').replace(/ş/g,'s').replace(/Ğ/g,'g').replace(/ğ/g,'g')
  .replace(/Ü/g,'u').replace(/ü/g,'u').replace(/Ö/g,'o').replace(/ö/g,'o')
  .replace(/Ç/g,'c').replace(/ç/g,'c').toLowerCase();

 const synMap={
  '01':'fotograf isik kadraj zaman anlam',
  '02':'tarih karanlik oda camera obscura film dijital sensor',
  '03':'kompozisyon ucler altin oran fibonacci spiral denge simetri kadraj',
  '04':'makine govde objektif dslr aynasiz vizor diyoptri deklansor',
  '05':'hazirlik canta pil hafiza karti kontrol listesi saha',
  '06':'raw jpeg jpg kalite boyut cozunurluk en boy orani dng cr3 raf',
  '07':'dosya arsiv yedekleme klasor isimlendirme kart',
  '08':'isik golge sert yumusak yon ters isik altin saat mavi saat',
  '09':'diyafram alan derinligi bokeh fluluk f stop f/1.8 yildiz etkisi',
  '10':'enstantane perde sure hareket dondurma panning selale uzun pozlama tripod',
  '11':'iso gurultu gren kumlanma gece dusuk isik',
  '12':'pozlama ucgeni ev durak parlaklik manuel',
  '13':'objektif lens odak uzakligi mm genis aci telefoto prime zoom',
  '14':'perspektif cekim noktasi mesafe bozulma mimari',
  '15':'sensor full frame aps-c orta format mft carpan faktoru crop',
  '16':'optik kusur kromatik vinyet filtre polarize cpl nd filtre uv',
  '17':'olcum modu noktasal merkez coklu histogram kar +1 ev pozometre',
  '18':'cekim modlari p a av s tv m manuel yari otomatik oto iso',
  '19':'netleme odak af-s af-c mf tek nokta bolge goz takip hiperfokal',
  '20':'beyaz ayari dengesi wb kelvin renk sicakligi mavi turuncu sari tint',
  '21':'renk kontrast doygunluk siyah beyaz monokrom ton',
  '22':'flas yapay isik studiyo rembrandt hss ttl senkron dolgu kontur',
  '23':'saha karar verme cekim akisi refleks',
  '24':'portre insan goz 85mm 50mm bokeh isik studiyo',
  '25':'manzara doga ufuk genis aci filtre nd tripod',
  '26':'sokak belgesel karar ani yaya seri hikaye',
  '27':'kavramsal fikir soyut yaratici',
  '28':'duzenleme lightroom raw isleme pozlama kontrast kirpma',
  '29':'sorun cozme hata flu titreme odak kacma patlama',
  '30':'fotograf okuma elestiri analiz hikaye'
 };

 const items=[];
 document.querySelectorAll('#lessonIndex .lesson-row').forEach(el=>{
  const num=el.dataset.lessonNum||'';
  const title=el.querySelector('strong')?.textContent.trim()||'';
  const desc=el.querySelector('small')?.textContent.trim()||'';
  items.push({tag:'DERS '+num,cls:'',title,desc,href:el.getAttribute('href'),keys:normTr(num+' '+title+' '+desc+' '+(synMap[num]||''))});
 });
 document.querySelectorAll('.sim-panel-grid .sim-panel').forEach(el=>{
  const title=el.querySelector('h4')?.textContent.trim()||'';
  const desc=el.querySelector('p')?.textContent.trim()||'';
  const href=el.getAttribute('href')||'';
  const extra=href.includes('portre')?'rembrandt kelebek split studiyo low key high key yapay isik':
              href.includes('kelvin')?'wb beyaz dengesi gun isigi altin saat mavi saat':
              href.includes('histogram')?'patlama golge zebra detay kaybi hdr':
              href.includes('olcum')?'noktasal merkez coklu kar +ev ae-l':
              href.includes('netleme')?'af-s af-c mf tek nokta bolge takip kus':
              href.includes('alan-derinligi')?'diyafram bokeh fluluk f/1.8':
              href.includes('enstantane')?'panning selale hareket dondurma nd':
              href.includes('sensor')?'full frame aps-c orta format mft crop carpan':
              href.includes('cekim-modlari')?'p av tv m oto iso telafi':'';
  items.push({tag:'SİMÜLATÖR',cls:'t-sim',title,desc,href,keys:normTr('simulator '+title+' '+desc+' '+extra)});
 });
 document.querySelectorAll('.workshop-grid .workshop-banner').forEach(el=>{
  const title=el.querySelector('h4')?.textContent.trim()||'';
  const desc=el.querySelector('p')?.textContent.trim()||'';
  const href=el.getAttribute('href')||'';
  const extra=href.includes('filtre-atolyesi')?'filtre nd cpl polarize gnd dereceli uv koruyucu black mist difuzyon yildiz cross ir kizilotesi wood close up diyoptri uzun pozlama bulb sayac vnd':
              href.includes('netleme-planlama')?'bolgesel zone focusing gobek hizasi sokak hiperfokal sonsuza netleme mf mesafe koridoru adim':
              href.includes('makine-rehberi')?'sony canon nikon fujifilm a6000 r6 z6 xh2 dugme menu':
              href.includes('cekim-doktoru')?'hata teshis exif buyutec histogram doktor':
              href.includes('testler')?'test soru sinav kavram':'atolye karar exif';
  items.push({tag:'ATÖLYE',cls:'t-work',title,desc,href,keys:normTr('atolye '+title+' '+desc+' '+extra)});
 });
 const gameEl=document.querySelector('.game-spotlight');
 if(gameEl){
  items.push({
   tag:'OYUN · 12 SEVİYE',cls:'t-work',
   title:'Kadraj Yolculuğu (İnteraktif Oyun)',
   desc:'Manzara, portre, kar, sokak, mimari, makro, şelale, pan çekim, kuş, gece, HDR ve odak basamaklama.',
   href:gameEl.getAttribute('href'),
   keys:normTr('oyun kadraj yolculugu manzara portre kar sokak mimari makro selale panning pan cekim seri cekim kus gece hdr aeb odak basamaklama focus stack tripod nd')
  });
 }
 items.push(
  {tag:'CEP KARTI',cls:'t-card',title:'Sahada Hızlı Başvuru Cep Kartları (12 Reçete)',desc:'Manzara, portre, kar, sokak, mimari, makro, şelale, panning, kuş, gece, siluet ve HDR ayar reçeteleri + PDF yazdır.',href:'akademi/saha-kartlari.html',keys:normTr('cep karti saha recete pdf yazdir manzara portre kar sokak mimari makro selale panning kus gece siluet hdr nd tripod kelvin ev +1')},
  {tag:'UYGULAMA',cls:'t-work',title:'Kadraj Lab (Fotoğraf Düzenleyici)',desc:'Pozlama, beyaz dengesi, kırpma, maskeleme ve Fujifilm film benzetimleri.',href:'kadraj-lab.html',keys:normTr('kadraj lab lightroom duzenleme raw fujifilm preset kirpma maske')},
  {tag:'UYGULAMA',cls:'t-work',title:'Kadraj EXIF (EXIF Okuyucu)',desc:'Fotoğrafın kamera, lens, diyafram, enstantane ve ISO bilgisini incele.',href:'kadraj-exif.html',keys:normTr('kadraj exif metadata cekim bilgisi kamera lens')},
  {tag:'UYGULAMA',cls:'t-work',title:'Kadraj Analiz (Kompozisyon & Işık)',desc:'Fotoğrafına üçler, altın oran, Fibonacci ve ton analizi uygula.',href:'kadraj-analyze.html',keys:normTr('kadraj analiz kompozisyon altin oran ucler histogram')},
  {tag:'UYGULAMA',cls:'t-work',title:'Kadraj Paylaş (Çerçeve & Filigran)',desc:'EXIF çerçeveli ve logolu/filigranlı sosyal medya paylaşımı hazırla.',href:'kadraj-social.html',keys:normTr('kadraj paylas social cerceve filigran logo instagram')},
  {tag:'UYGULAMA',cls:'t-work',title:'Kadraj Plan (Işık, Rota & Saha Raporu)',desc:'Güneş/ay açısı, 3B gölge haritası, hava durumu, yol süresi ve yazdırılabilir A4 saha raporu.',href:'kadraj-plan.html',keys:normTr('kadraj plan isik haritasi gun dogumu batimi altin saat mavi saat hava durumu rota canta rapor pdf')},
  {tag:'3B SERGİ',cls:'t-card',title:'3B Sanal Sergi Salonu (136 Eser)',desc:'Açık planlı, giriş afişli ve spot aydınlatmalı 3 boyutlu sergiyi gez.',href:'sergi.html',keys:normTr('3b sergi sanal galeri portfoy')}
 );

 const runSearch=qRaw=>{
  const q=normTr(qRaw.trim());
  if(eduClear)eduClear.hidden=!qRaw;
  if(!q){eduOut.hidden=true;eduOut.innerHTML='';return;}
  const toks=q.split(/\s+/).filter(Boolean);
  const hits=items.filter(it=>toks.every(t=>it.keys.includes(t))).slice(0,12);
  eduOut.hidden=false;
  if(!hits.length){
   eduOut.innerHTML='<p class="edu-res-empty">“'+qRaw.replace(/</g,'&lt;')+'” için eşleşme bulunamadı. Örn: bokeh, kelvin, panning, ND filtre, histogram veya RAW deneyebilirsin.</p>';
   return;
  }
  eduOut.innerHTML=hits.map(it=>`<a class="edu-res-item" href="${it.href}" target="_blank" rel="noopener noreferrer"><span class="edu-res-copy"><span class="edu-res-tag ${it.cls}">${it.tag}</span><strong>${it.title}</strong><small>${it.desc}</small></span><span class="edu-res-go" aria-hidden="true">↗</span></a>`).join('');
 };
 eduInput.addEventListener('input',()=>runSearch(eduInput.value));
 eduClear?.addEventListener('click',()=>{eduInput.value='';runSearch('');eduInput.focus();});
 document.getElementById('eduQuickTags')?.addEventListener('click',e=>{
  const b=e.target.closest('button[data-q]');
  if(!b)return;
  eduInput.value=b.dataset.q;
  runSearch(eduInput.value);
 });
}

/* İlk ekran "Aşağı Kaydır" ipucu — kaydırma başlayınca gizlenir */
const scrollCue=document.getElementById('scrollCue');
if(scrollCue){
 const syncCue=()=>{scrollCue.classList.toggle('is-hidden',window.scrollY>40);};
 window.addEventListener('scroll',syncCue,{passive:true});
 syncCue();
}

/* Yalnızca fotoğraflar üzerinde sağ tık & sürükleme koruması + nazik telif bildirimi */
const protectSel='#workGrid .work-card, #workGrid img, #lightbox figure, #lightbox img, .project-photo-link, .project-photo-link img, .ug-face';
const toast=document.getElementById('ugProtectToast');
let toastTimer=0;
const showProtectToast=()=>{
 if(!toast)return;
 clearTimeout(toastTimer);
 toast.hidden=false;
 requestAnimationFrame(()=>toast.classList.add('is-visible'));
 toastTimer=setTimeout(()=>{
  toast.classList.remove('is-visible');
  setTimeout(()=>{if(!toast.classList.contains('is-visible'))toast.hidden=true;},240);
 },2400);
};
document.addEventListener('contextmenu',e=>{
 if(e.target&&e.target.closest&&e.target.closest(protectSel)){
  e.preventDefault();
  showProtectToast();
 }
});
document.addEventListener('dragstart',e=>{
 if(e.target&&e.target.closest&&e.target.closest(protectSel)){
  e.preventDefault();
 }
});
})();
