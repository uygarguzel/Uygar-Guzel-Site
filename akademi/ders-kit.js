/* Uygar Güzel Fotoğraf Akademisi · Ortak Etkileşim Kiti (ders-kit.js) */
(() => {
  'use strict';
  const toc = document.querySelector('.contents');
  if (toc && matchMedia('(max-width:880px)').matches) toc.open = false;

  // 1. Üst menü (#ugTop) açma/kapama ve aktif dersi ortalama
  const topMenu = document.querySelector('#ugTop details');
  if (topMenu) {
    const menuList = topMenu.querySelector('.ugMenu');
    const curLink = menuList?.querySelector('[aria-current]');
    document.addEventListener('click', e => {
      if (!topMenu.contains(e.target) || e.target.closest('.ugMenu a')) topMenu.open = false;
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && topMenu.open) {
        topMenu.open = false;
        topMenu.querySelector('summary')?.focus();
      }
    });
    topMenu.addEventListener('toggle', () => {
      if (topMenu.open && curLink && menuList) {
        menuList.scrollTop = curLink.offsetTop - (menuList.clientHeight - curLink.offsetHeight) / 2;
      }
    });
  }

  // 2. Tıklanabilir terim ipuçları (data-term, data-def)
  let termBox = document.getElementById('termBox');
  const termBtns = [...document.querySelectorAll('.term-btn')];
  if (termBtns.length && !termBox) {
    termBox = document.createElement('div');
    termBox.id = 'termBox';
    termBox.className = 'term-box';
    termBox.hidden = true;
    termBox.setAttribute('role', 'region');
    termBox.setAttribute('aria-live', 'polite');
    termBox.innerHTML = '<div><strong id="termTitle"></strong><span id="termDesc"></span></div><button type="button" id="termClose" aria-label="Açıklamayı kapat">Kapat ×</button>';
    document.querySelector('main.copy')?.prepend(termBox);
  }
  if (termBox) {
    const tTitle = termBox.querySelector('#termTitle');
    const tDesc = termBox.querySelector('#termDesc');
    termBtns.forEach(btn => btn.addEventListener('click', () => {
      tTitle.textContent = btn.dataset.term || btn.textContent;
      tDesc.textContent = btn.dataset.def || '';
      termBox.hidden = false;
      const anchor = btn.closest('p,td,li,div');
      if (anchor) anchor.after(termBox);
    }));
    termBox.querySelector('#termClose')?.addEventListener('click', () => { termBox.hidden = true; });
  }

  // 3. 00 / Isınma tahmin kutuları
  document.querySelectorAll('.warmup-item').forEach(item => {
    const btns = [...item.querySelectorAll('.warmup-opts button')];
    const fb = item.querySelector('.warmup-fb');
    btns.forEach(b => b.addEventListener('click', () => {
      btns.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      if (fb) {
        fb.hidden = false;
        fb.textContent = b.dataset.msg || '';
        fb.classList.toggle('hint', b.dataset.ok !== 'yes');
      }
    }));
  });

  // 4. Sekmeli paneller (.read-light + .panes) — birden fazla blok destekler
  document.querySelectorAll('.read-light[data-auto-tabs], .read-light:not([data-manual])').forEach(tabBar => {
    const panesWrap = tabBar.nextElementSibling;
    if (!panesWrap || !panesWrap.classList.contains('panes')) return;
    const panes = [...panesWrap.querySelectorAll(':scope > article')];
    if (!panes.length) return;
    tabBar.innerHTML = '';
    const selectPane = id => {
      panes.forEach(p => { p.hidden = p.id !== id; });
      [...tabBar.children].forEach(b => b.setAttribute('aria-pressed', String(b.getAttribute('aria-controls') === id)));
    };
    panes.forEach((p, idx) => {
      if (!p.id) p.id = 'pane-' + Math.random().toString(36).slice(2, 7) + '-' + idx;
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-controls', p.id);
      b.textContent = p.dataset.name || ('Bölüm ' + (idx + 1));
      b.addEventListener('click', () => selectPane(p.id));
      tabBar.append(b);
    });
    selectPane(panes[0].id);
  });

  // 5. İki/çok seçenekli eşleştirme oyunları (.sort-game)
  document.querySelectorAll('.sort-game').forEach(game => {
    const rows = [...game.querySelectorAll('.sort-row')];
    const score = game.querySelector('.sort-score');
    const winMsg = game.dataset.win || ('Harika! ' + rows.length + '/' + rows.length + ' doğru eşleştirdin.');
    const update = () => {
      if (!score) return;
      const ok = rows.filter(r => r.dataset.state === 'ok').length;
      score.textContent = ok === rows.length ? winMsg : rows.length + ' maddeden ' + ok + ' tanesini doğru eşleştirdin.';
    };
    rows.forEach(row => {
      const btns = [...row.querySelectorAll('.sort-btns button')];
      const why = row.querySelector('.sort-why');
      const baseText = why ? why.textContent : '';
      btns.forEach(b => b.addEventListener('click', () => {
        const good = b.dataset.pick === row.dataset.ans;
        btns.forEach(x => x.classList.remove('ok', 'no'));
        b.classList.add(good ? 'ok' : 'no');
        row.dataset.state = good ? 'ok' : 'no';
        if (why) {
          why.hidden = false;
          why.textContent = (good ? '✓ Doğru: ' : '✗ Tekrar düşün — ') + (b.dataset.why || baseText);
        }
        update();
      }));
    });
    update();
  });

  // 6. Yerel ilerleme kaydı (localStorage) + Pratik Görev Listesi + Kavram Quizleri
  const lessonId = document.body.dataset.lesson || location.pathname.split('/').pop();
  const storeKey = 'ug_akademi_' + lessonId;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(storeKey) || '{}'); } catch (e) {}
  const persist = () => { try { localStorage.setItem(storeKey, JSON.stringify(saved)); } catch (e) {} };

  const taskBoxes = [...document.querySelectorAll('.tasks input[type="checkbox"]')];
  const quizzes = [...document.querySelectorAll('.quiz[data-key]')];
  const progressPill = document.getElementById('progressPill');

  const refreshProgress = () => {
    if (!progressPill) return;
    const qOk = quizzes.filter(q => q.dataset.done === 'yes').length;
    const tOk = taskBoxes.filter(i => i.checked).length;
    const qTot = quizzes.length;
    const tTot = taskBoxes.length;
    if (qTot > 0 && qOk === qTot) {
      progressPill.textContent = '✓ Tamamlandı · ' + qOk + '/' + qTot + ' soru';
      progressPill.classList.add('is-done');
    } else if (qOk > 0 || tOk > 0) {
      const parts = [];
      if (qTot) parts.push(qOk + '/' + qTot + ' soru');
      if (tTot) parts.push(tOk + '/' + tTot + ' pratik');
      progressPill.textContent = 'İlerleme · ' + parts.join(' · ');
      progressPill.classList.remove('is-done');
    } else {
      progressPill.textContent = 'Durum · İnceleniyor';
      progressPill.classList.remove('is-done');
    }
  };

  document.querySelectorAll('.tasks').forEach(box => {
    const items = [...box.querySelectorAll('input[type="checkbox"]')];
    const status = box.querySelector('.tasks-foot p');
    const clearBtn = box.querySelector('.tasks-foot button');
    const refresh = () => {
      const done = items.filter(i => i.checked).length;
      if (status) {
        status.textContent = done === items.length
          ? 'Tüm ' + items.length + ' pratik adımı tamamladın ✓'
          : done + ' / ' + items.length + ' adım tamamlandı';
      }
      saved.tasks = items.filter(i => i.checked).map((i, idx) => i.dataset.task || ('t' + idx));
      persist();
      refreshProgress();
    };
    items.forEach((i, idx) => {
      const key = i.dataset.task || ('t' + idx);
      if (Array.isArray(saved.tasks) && saved.tasks.includes(key)) i.checked = true;
      i.addEventListener('change', refresh);
    });
    clearBtn?.addEventListener('click', () => {
      items.forEach(i => { i.checked = false; });
      refresh();
    });
    refresh();
  });

  // 7. Kavram odaklı konu sonu soruları (şıkka özel geri bildirim + ilgili bölüme link)
  if (quizzes.length) {
    const scoreEl = document.getElementById('quizScore') || document.querySelector('.quiz-score');
    const resetBtn = document.getElementById('resetQuiz') || document.getElementById('reset');
    const picks = (saved.quizPicks && typeof saved.quizPicks === 'object') ? saved.quizPicks : {};
    const updateQuiz = (isInit = false) => {
      const domDone = quizzes.filter(q => q.dataset.done === 'yes').length;
      const done = isInit && !Object.keys(picks).length ? Math.max(domDone, Number(saved.quizDone) || 0) : domDone;
      if (scoreEl) {
        scoreEl.textContent = done >= quizzes.length
          ? 'Tebrikler! ' + quizzes.length + ' kavram sorusunun tamamını doğru yanıtladın.'
          : 'Doğru yanıt · ' + done + ' / ' + quizzes.length;
      }
      if (!isInit) {
        saved.quizDone = domDone;
        saved.quizPicks = picks;
        persist();
      }
      refreshProgress();
    };
    const applyChoice = (q, qi, opts, res, back, idx, silent = false) => {
      const b = opts[idx];
      if (!b) return;
      const ok = idx === Number(q.dataset.key);
      opts.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      q.dataset.done = ok ? 'yes' : 'no';
      if (res) {
        res.classList.toggle('good', ok);
        res.innerHTML = '<strong>' + (ok ? 'Doğru. ' : 'Tekrar düşün. ') + '</strong>'
          + (b.dataset.why || '')
          + (ok || !back ? '' : '<br><a href="' + back + '">İlgili bölümü tekrar gör ↑</a>');
      }
      picks[qi] = idx;
      if (!silent) updateQuiz(false);
    };
    quizzes.forEach((q, qi) => {
      const opts = [...q.querySelectorAll('.answers button')];
      const res = q.querySelector('.result');
      const back = q.dataset.back;
      opts.forEach((b, idx) => b.addEventListener('click', () => applyChoice(q, qi, opts, res, back, idx, false)));
      if (typeof picks[qi] === 'number') applyChoice(q, qi, opts, res, back, picks[qi], true);
    });
    resetBtn?.addEventListener('click', () => {
      Object.keys(picks).forEach(k => delete picks[k]);
      quizzes.forEach(q => {
        q.dataset.done = '';
        const res = q.querySelector('.result');
        if (res) { res.textContent = ''; res.classList.remove('good'); }
        q.querySelectorAll('.answers button').forEach(b => b.setAttribute('aria-pressed', 'false'));
      });
      updateQuiz(false);
      const firstQ = quizzes[0];
      firstQ?.previousElementSibling?.scrollIntoView({ behavior: 'smooth' });
    });
    updateQuiz(true);
  } else {
    refreshProgress();
  }
})();
