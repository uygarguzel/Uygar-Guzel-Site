/* Uygar Güzel Fotoğraf Akademisi · Ortak Etkileşim & İlerleme Kiti (ders-kit.js v3)
 * Tüm 30 ders için tek ortak ilerleme deposu: localStorage['ug_akademi_progress_v1']
 */
(() => {
  'use strict';

  const PROGRESS_KEY = 'ug_akademi_progress_v1';
  const LEGACY_KEYS = {
    '04': ['ug_ders04_state_v1'],
    '08': ['ug_akademi_08-isik'],
    '09': ['ug_akademi_09-diyafram'],
    '10': ['ug_akademi_10-enstantane']
  };
  const FILE_TO_ID = {
    'fotograf-nedir-ders-notu.html': '01',
    'yolculuk-ders-notu.html': '02',
    'kompozisyon-ders-notu.html': '03',
    'makine-ders-notu.html': '04',
    'hazirlik-ders-notu.html': '05',
    'kamera-ayarlari-ders-notu.html': '06',
    'dosya-yonetimi-ders-notu.html': '07',
    'isik-ders-notu.html': '08',
    'diyafram-ders-notu.html': '09',
    'enstantane-ders-notu.html': '10',
    'iso-ders-notu.html': '11',
    'pozlama-ders-notu.html': '12',
    'objektif-ders-notu.html': '13',
    'perspektif-ders-notu.html': '14',
    'sensor-ders-notu.html': '15',
    'optik-ders-notu.html': '16',
    'olcum-ders-notu.html': '17',
    'cekim-modlari-ders-notu.html': '18',
    'netleme-ders-notu.html': '19',
    'beyaz-ayari-ders-notu.html': '20',
    'renk-kontrast-ders-notu.html': '21',
    'flas-ders-notu.html': '22',
    'sahada-ders-notu.html': '23',
    'portre-ders-notu.html': '24',
    'manzara-ders-notu.html': '25',
    'sokak-ders-notu.html': '26',
    'kavramsal-ders-notu.html': '27',
    'duzenleme-ders-notu.html': '28',
    'sorun-cozme-ders-notu.html': '29',
    'okuma-ders-notu.html': '30'
  };

  function normalizeLessonId(raw) {
    const str = String(raw || '').trim();
    const m = str.match(/^(\d{1,2})/);
    if (m) return m[1].padStart(2, '0');
    const file = (location.pathname.split('/').pop() || '').toLowerCase();
    return FILE_TO_ID[file] || str || file;
  }

  function safeParse(str) {
    try {
      const v = JSON.parse(str);
      return v && typeof v === 'object' ? v : null;
    } catch (_) {
      return null;
    }
  }

  function readProgressStore() {
    let store = {};
    try { store = safeParse(localStorage.getItem(PROGRESS_KEY) || '{}') || {}; } catch (_) {}
    let changed = false;

    // Eski bireysel anahtarları tek ortak depoya otomatik aktar (veri kaybı sıfır!)
    for (let i = 1; i <= 30; i++) {
      const id = String(i).padStart(2, '0');
      const candidates = ['ug_akademi_' + id].concat(LEGACY_KEYS[id] || []);
      for (const oldKey of candidates) {
        let raw = null;
        try { raw = localStorage.getItem(oldKey); } catch (_) {}
        if (!raw) continue;
        const old = safeParse(raw);
        if (!old) continue;
        const cur = store[id];
        const oldDone = Number(old.quizDone) || 0;
        const curDone = cur ? (Number(cur.quizDone) || 0) : -1;
        const oldTasks = Array.isArray(old.tasks) ? old.tasks : [];
        const curTasks = cur && Array.isArray(cur.tasks) ? cur.tasks : [];
        if (!cur || oldDone > curDone || (oldDone === curDone && oldTasks.length > curTasks.length)) {
          const defaultTot = id === '03' ? 12 : 4;
          const qTot = Number(old.quizTotal) || (cur && Number(cur.quizTotal)) || defaultTot;
          store[id] = {
            quizDone: oldDone,
            quizTotal: qTot,
            quizPicks: (old.quizPicks && typeof old.quizPicks === 'object') ? old.quizPicks : (cur && cur.quizPicks) || {},
            tasks: oldTasks.length >= curTasks.length ? oldTasks : curTasks,
            tasksTotal: Number(old.tasksTotal) || (cur && Number(cur.tasksTotal)) || 0,
            completed: qTot > 0 && oldDone >= qTot,
            updatedAt: Number(old.updatedAt) || Date.now()
          };
          changed = true;
        }
      }
    }
    if (changed) {
      try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(store)); } catch (_) {}
    }
    return store;
  }

  function writeLessonProgress(id, patch) {
    // Çok sekmeli çalışmada diğer derslerin kaydını ezmemek için yazmadan önce taze oku
    const store = readProgressStore();
    const prev = store[id] || {};
    const next = Object.assign({}, prev, patch, { updatedAt: Date.now() });
    const qDone = Number(next.quizDone) || 0;
    const qTot = Number(next.quizTotal) || 0;
    next.completed = qTot > 0 && qDone >= qTot;
    store[id] = next;
    try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(store)); } catch (_) {}
    // Eski bireysel anahtarı da temiz tut (tekrar eski değerle ezilmesini önle)
    try {
      localStorage.removeItem('ug_akademi_' + id);
      (LEGACY_KEYS[id] || []).forEach(k => localStorage.removeItem(k));
    } catch (_) {}
    return next;
  }

  // Dışarıya da ortak API olarak sun
  window.UgProgress = {
    KEY: PROGRESS_KEY,
    normalizeLessonId,
    readAll: readProgressStore,
    writeLesson: writeLessonProgress
  };

  // =========================================================================
  // 1. İÇİNDEKİLER & ÜST MENÜ (#ugTop)
  // =========================================================================
  const toc = document.querySelector('.contents');
  if (toc && matchMedia('(max-width:880px)').matches) toc.open = false;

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

  // =========================================================================
  // 2. TIKLANABİLİR TERİM İPUÇLARI (data-term, data-def)
  // =========================================================================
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

  // =========================================================================
  // 3. 00 / ISINMA TAHMİN KUTULARI
  // =========================================================================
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

  // =========================================================================
  // 4. SEKMELİ PANELLER (.read-light + .panes)
  // =========================================================================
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

  // =========================================================================
  // 5. EŞLEŞTİRME OYUNLARI (.sort-game)
  // =========================================================================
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
      const baseText = why ? why.textContent.replace(/^(✓ Doğru: |✗ Tekrar düşün — )/, '') : '';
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

  // =========================================================================
  // 6. ORTAK İLERLEME SİSTEMİ (PRATİK GÖREVLER + KONU SONU SORULARI + ROZET)
  // =========================================================================
  const lessonId = normalizeLessonId(document.body.dataset.lesson);
  const taskBoxes = [...document.querySelectorAll('.tasks input[type="checkbox"]')];
  const quizzes = [...document.querySelectorAll('.quiz[data-key]')];
  const progressPill = document.getElementById('progressPill');

  let saved = readProgressStore()[lessonId] || {};

  const getQuizDoneCount = () => {
    const domDone = quizzes.filter(q => q.dataset.done === 'yes').length;
    const hasPicks = saved.quizPicks && Object.keys(saved.quizPicks).length > 0;
    return (!hasPicks && domDone === 0) ? Math.min(quizzes.length, Number(saved.quizDone) || 0) : domDone;
  };

  const refreshProgressPill = () => {
    if (!progressPill) return;
    const qTot = quizzes.length;
    const tTot = taskBoxes.length;
    const qOk = getQuizDoneCount();
    const tOk = taskBoxes.filter(i => i.checked).length;

    if (qTot > 0 && qOk >= qTot) {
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

  // Pratik görev kutuları (.tasks)
  document.querySelectorAll('.tasks').forEach(box => {
    const items = [...box.querySelectorAll('input[type="checkbox"]')];
    const status = box.querySelector('.tasks-foot p');
    const clearBtn = box.querySelector('.tasks-foot button');
    const syncTasks = (shouldPersist) => {
      const done = items.filter(i => i.checked).length;
      if (status) {
        status.textContent = done === items.length
          ? 'Tüm ' + items.length + ' pratik adımı tamamladın ✓'
          : done + ' / ' + items.length + ' adım tamamlandı';
      }
      if (shouldPersist) {
        const checkedKeys = taskBoxes.filter(i => i.checked).map((i, idx) => i.dataset.task || ('t' + idx));
        saved = writeLessonProgress(lessonId, {
          tasks: checkedKeys,
          tasksTotal: taskBoxes.length,
          quizTotal: quizzes.length
        });
      }
      refreshProgressPill();
    };
    items.forEach((i, idx) => {
      const key = i.dataset.task || ('t' + idx);
      if (Array.isArray(saved.tasks) && saved.tasks.includes(key)) i.checked = true;
      i.addEventListener('change', () => syncTasks(true));
    });
    clearBtn?.addEventListener('click', () => {
      items.forEach(i => { i.checked = false; });
      syncTasks(true);
    });
    syncTasks(false);
  });

  // Konu sonu kavram soruları (.quiz[data-key])
  if (quizzes.length) {
    const scoreEl = document.getElementById('quizScore') || document.querySelector('.quiz-score');
    const resetBtn = document.getElementById('resetQuiz') || document.getElementById('reset');
    let picks = (saved.quizPicks && typeof saved.quizPicks === 'object') ? Object.assign({}, saved.quizPicks) : {};

    const updateQuiz = (shouldPersist) => {
      const domDone = quizzes.filter(q => q.dataset.done === 'yes').length;
      const done = (!shouldPersist && !Object.keys(picks).length)
        ? Math.min(quizzes.length, Math.max(domDone, Number(saved.quizDone) || 0))
        : domDone;
      if (scoreEl) {
        scoreEl.textContent = done >= quizzes.length
          ? 'Tebrikler! ' + quizzes.length + ' kavram sorusunun tamamını doğru yanıtladın.'
          : 'Doğru yanıt · ' + done + ' / ' + quizzes.length;
      }
      if (shouldPersist) {
        saved = writeLessonProgress(lessonId, {
          quizDone: domDone,
          quizTotal: quizzes.length,
          quizPicks: Object.assign({}, picks),
          tasksTotal: taskBoxes.length
        });
      }
      refreshProgressPill();
    };

    const applyChoice = (q, qi, opts, res, back, idx, shouldPersist) => {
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
      picks[String(qi)] = idx;
      if (shouldPersist) updateQuiz(true);
    };

    const hydrateQuizFromSaved = () => {
      picks = (saved.quizPicks && typeof saved.quizPicks === 'object') ? Object.assign({}, saved.quizPicks) : {};
      quizzes.forEach((q, qi) => {
        const opts = [...q.querySelectorAll('.answers button')];
        const res = q.querySelector('.result');
        const back = q.dataset.back;
        const savedPick = picks[String(qi)];
        if (typeof savedPick === 'number') {
          applyChoice(q, qi, opts, res, back, savedPick, false);
        } else {
          q.dataset.done = '';
          if (res) { res.textContent = ''; res.classList.remove('good'); }
          opts.forEach(b => b.setAttribute('aria-pressed', 'false'));
        }
      });
      updateQuiz(false);
    };

    quizzes.forEach((q, qi) => {
      const opts = [...q.querySelectorAll('.answers button')];
      const res = q.querySelector('.result');
      const back = q.dataset.back;
      opts.forEach((b, idx) => b.addEventListener('click', () => applyChoice(q, qi, opts, res, back, idx, true)));
    });

    resetBtn?.addEventListener('click', () => {
      picks = {};
      quizzes.forEach(q => {
        q.dataset.done = '';
        const res = q.querySelector('.result');
        if (res) { res.textContent = ''; res.classList.remove('good'); }
        q.querySelectorAll('.answers button').forEach(b => b.setAttribute('aria-pressed', 'false'));
      });
      updateQuiz(true);
      const firstQ = quizzes[0];
      firstQ?.previousElementSibling?.scrollIntoView({ behavior: 'smooth' });
    });

    hydrateQuizFromSaved();

    // Başka sekmeden ilerleme değişirse bu dersi de canlı güncelle
    window.addEventListener('storage', e => {
      if (e.key !== PROGRESS_KEY) return;
      saved = readProgressStore()[lessonId] || {};
      hydrateQuizFromSaved();
      taskBoxes.forEach((i, idx) => {
        const key = i.dataset.task || ('t' + idx);
        i.checked = Array.isArray(saved.tasks) && saved.tasks.includes(key);
      });
      refreshProgressPill();
    });
  } else {
    refreshProgressPill();
  }
})();
