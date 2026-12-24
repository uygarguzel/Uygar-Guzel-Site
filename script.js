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
  filters.forEach(button => button.addEventListener('click', () => {
    filters.forEach(b => {
      b.classList.toggle('is-active',b === button);
      b.setAttribute('aria-pressed',String(b === button));
    });
    shown = 24;
    renderWorks(button.dataset.filter);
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
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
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
