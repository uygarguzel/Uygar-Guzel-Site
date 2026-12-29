/* Kadraj Uygulamaları Ortak Yardım, Kısayollar ve Tema Yöneticisi */
(() => {
  const cfg = window.KADRAJ_HELP;
  if (!cfg) return;

  // 1. Ortak Yardım Modalını oluştur
  const dlg = document.createElement('dialog');
  dlg.id = 'helpModal';
  dlg.setAttribute('aria-labelledby', 'helpModalTitle');
  const hasKeys = Array.isArray(cfg.shortcuts) && cfg.shortcuts.length > 0;
  dlg.innerHTML =
    '<div class="hm-head">' +
      '<h2 class="hm-title" id="helpModalTitle">Kadraj <em>' + cfg.name + '</em> · Yardım</h2>' +
      (hasKeys
        ? '<div class="hm-tabs" role="tablist" aria-label="Yardım bölümleri">' +
            '<button type="button" id="helpTabGuide" role="tab" aria-selected="true">📖 Kullanım Kılavuzu</button>' +
            '<button type="button" id="helpTabKeys" role="tab" aria-selected="false">⌨️ Klavye Kısayolları</button>' +
          '</div>'
        : '') +
      '<button type="button" class="hm-close" id="closeHelp" aria-label="Yardım penceresini kapat">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
      '</button>' +
    '</div>' +
    '<div class="hm-body">' +
      '<div class="hm-guide-wrap" id="helpGuidePane">' +
        '<nav class="hm-nav" id="helpCatNav" aria-label="Araç kategorileri"></nav>' +
        '<div class="hm-content" id="helpGuideContent"></div>' +
      '</div>' +
      (hasKeys ? '<div class="hm-keys-wrap" id="helpKeysPane" hidden></div>' : '') +
    '</div>';
  document.body.appendChild(dlg);

  const q = id => document.getElementById(id);
  let activeCat = cfg.guide[0]?.id || '';

  function renderGuide(catId) {
    activeCat = catId || activeCat;
    const nav = q('helpCatNav'), content = q('helpGuideContent');
    nav.replaceChildren();
    cfg.guide.forEach(cat => {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = '<span>' + cat.title + '</span><small>' + cat.tools.length + '</small>';
      b.setAttribute('aria-current', cat.id === activeCat ? 'true' : 'false');
      b.onclick = () => renderGuide(cat.id);
      nav.appendChild(b);
    });
    const cur = cfg.guide.find(c => c.id === activeCat) || cfg.guide[0];
    if (!cur) return;
    content.scrollTop = 0;
    content.innerHTML =
      '<h3 class="hm-sec-head">' + cur.title + '</h3>' +
      '<p class="hm-sec-lead">' + cur.lead + '</p>' +
      '<div class="hm-tool-list">' +
      cur.tools.map(t =>
        '<div class="hm-tool-card"><h4>' + t.name + (t.badge ? '<span>' + t.badge + '</span>' : '') + '</h4>' +
        '<p>' + t.desc + '</p>' +
        (t.tip ? '<div class="hm-tip">' + t.tip + '</div>' : '') +
        '</div>'
      ).join('') +
      '</div>';
  }

  function fmtCell(mainKey, altKey) {
    return '<kbd>' + mainKey + '</kbd>' + (altKey ? '<span class="k-alt">veya</span><kbd>' + altKey + '</kbd>' : '');
  }

  function renderKeys() {
    if (!hasKeys) return;
    const box = q('helpKeysPane');
    box.innerHTML =
      '<p class="hm-keys-intro">' + (cfg.keysIntro || 'Mac ve Windows için klavye kısayollarını iki ayrı sütunda görebilirsin.') + '</p>' +
      cfg.shortcuts.map(gr =>
        '<div class="hm-kgroup"><h3>' + gr.title + '</h3>' +
        '<table class="hm-ktable"><thead><tr><th>İşlem</th><th>macOS</th><th>Windows</th></tr></thead><tbody>' +
        gr.rows.map(([lbl, mac, win, alt]) =>
          '<tr><td>' + lbl + '</td><td>' + fmtCell(mac, alt) + '</td><td>' + fmtCell(win, alt) + '</td></tr>'
        ).join('') +
        '</tbody></table></div>'
      ).join('');
  }

  function switchTab(which) {
    const isKeys = which === 'keys' && hasKeys;
    if (hasKeys) {
      q('helpTabGuide').setAttribute('aria-selected', String(!isKeys));
      q('helpTabKeys').setAttribute('aria-selected', String(isKeys));
      q('helpKeysPane').hidden = !isKeys;
    }
    q('helpGuidePane').hidden = isKeys;
    if (isKeys) renderKeys(); else renderGuide(activeCat);
  }

  function openHelp(which = 'guide') {
    switchTab(which);
    if (!dlg.open) dlg.showModal();
  }

  if (hasKeys) {
    q('helpTabGuide').addEventListener('click', () => switchTab('guide'));
    q('helpTabKeys').addEventListener('click', () => switchTab('keys'));
  }
  q('closeHelp').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

  // 2. Üst araç çubuğuna Tema ve Yardım düğmelerini ekle
  const toolsBar = document.querySelector('#ugTop .ugTools');
  if (toolsBar) {
    if (!document.getElementById('theme')) {
      const tBtn = document.createElement('button');
      tBtn.type = 'button';
      tBtn.id = 'theme';
      tBtn.textContent = '◐ Tema';
      tBtn.title = 'Açık / Koyu tema değiştir';
      tBtn.onclick = () => document.body.classList.toggle('light');
      toolsBar.prepend(tBtn);
    }
    const hBtn = document.createElement('button');
    hBtn.type = 'button';
    hBtn.id = 'openHelpBtn';
    hBtn.className = 'ug-help-btn';
    hBtn.textContent = '? Yardım';
    hBtn.title = 'Kullanım kılavuzu ve klavye kısayolları (?)';
    hBtn.onclick = () => openHelp('guide');
    toolsBar.appendChild(hBtn);
  }

  // 3. Klavye kısayolları (?, F, ve uygulamaya özel kısayollar)
  document.addEventListener('keydown', e => {
    const tag = document.activeElement?.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();

    if (!typing && !mod && (e.key === '?' || (e.key === '/' && e.shiftKey))) {
      e.preventDefault();
      if (dlg.open) dlg.close();
      else openHelp('guide');
      return;
    }
    if (typing || dlg.open) return;
    // Başka bir dialog açıksa kısayol çalıştırma
    const otherDlg = document.querySelector('dialog[open]:not(#helpModal)');
    if (otherDlg) return;

    if (!mod && k === 'f') {
      e.preventDefault();
      if (document.fullscreenElement) document.exitFullscreen?.();
      else document.documentElement.requestFullscreen?.();
      return;
    }
    if (typeof cfg.onKey === 'function') cfg.onKey(e, { mod, k });
  });

  window.openKadrajHelp = openHelp;
})();
