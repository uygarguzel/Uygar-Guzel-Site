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
    cards.forEach((card,i) => {
      card.hidden = category === 'all' ? i >= shown : card.dataset.category !== category;
    });
    more.hidden = category !== 'all';
    load.hidden = shown >= cards.length;
    document.getElementById('workCount').textContent = cards.length + ' fotoğraftan ' + shown + ' tanesi gösteriliyor';
  }
  const updatePortfolioBar = () => {
    if (!portfolioBar || !workGrid) return;
    const barRect = portfolioBar.getBoundingClientRect();
    const gridRect = workGrid.getBoundingClientRect();
    portfolioBar.classList.toggle('is-stuck', barRect.top <= 1 && gridRect.top < barRect.bottom + 8);
  };
  window.addEventListener('scroll', updatePortfolioBar, {passive: true});
  window.addEventListener('resize', updatePortfolioBar, {passive: true});
  updatePortfolioBar();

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
  load.addEventListener('click', () => {
    const start = shown;
    shown = Math.min(cards.length, shown + 24);
    renderWorks('all');
    cards[start]?.focus({preventScroll:true});
  });
  renderWorks('all');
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
