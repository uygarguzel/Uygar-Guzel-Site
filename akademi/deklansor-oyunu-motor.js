/* Kadraj Yolculuğu · 12 Seviyeli İnteraktif Fotoğrafçılık Oyunu Motoru
 * Sıfır dış bağımlılık · Gerçek pozlama (EV) fiziği · 60 FPS Canvas2D · Web Audio API
 */
(function (global) {
  'use strict';

  const APERTURES = [1.8, 2.0, 2.8, 4.0, 5.6, 8.0, 11, 16, 22];
  const FOCAL_LENGTHS = [16, 24, 35, 50, 70, 85, 105, 135, 200];
  const SHUTTERS = [
    { v: 4, lbl: '4"' }, { v: 2, lbl: '2"' }, { v: 1, lbl: '1"' },
    { v: 0.5, lbl: '1/2' }, { v: 0.25, lbl: '1/4' }, { v: 0.125, lbl: '1/8' },
    { v: 1 / 15, lbl: '1/15' }, { v: 1 / 30, lbl: '1/30' }, { v: 1 / 60, lbl: '1/60' },
    { v: 1 / 125, lbl: '1/125' }, { v: 1 / 250, lbl: '1/250' }, { v: 1 / 500, lbl: '1/500' },
    { v: 1 / 1000, lbl: '1/1000' }, { v: 1 / 2000, lbl: '1/2000' }, { v: 1 / 4000, lbl: '1/4000' }
  ];
  const ISOS = [100, 200, 400, 800, 1600, 3200, 6400, 12800];

  function calcCameraEV(ap, shV, iso, ndOn) {
    return Math.log2((ap * ap) / shV) - Math.log2(iso / 100) + (ndOn === true ? 6.0 : 0);
  }
  function calcMeterEV(level, cam) {
    const camEV = calcCameraEV(APERTURES[cam.apIdx], SHUTTERS[cam.shIdx].v, ISOS[cam.isoIdx], cam.ndOn);
    return level.sceneEV - camEV;
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function formatMeters(m) {
    if (!isFinite(m) || m >= 45) return '∞';
    if (m >= 10) return `${Math.round(m)} m`;
    if (m >= 1) return `${m.toFixed(1).replace('.', ',')} m`;
    return `${Math.round(m * 100)} cm`;
  }

  // Gerçek objektif mesafe skalası: 0 = ∞ (Sonsuz) -> 100 = 20 cm (eski yardımcı)
  function formatFocusDistance(val) {
    if (val <= 14) return '∞ (Sonsuz)';
    const m = 15 * Math.pow(0.20 / 15, (val - 15) / 85);
    return formatMeters(m);
  }

  // Çift yönlü MF Netleme Halkası (-100 = Yakın ... 0 = Orta Başlangıç ... +100 = Uzak / ∞)
  // Her bölümde 0 noktası kasıtlı olarak hafif flu başlar; sola veya sağa çevirdikçe netlik yakalanır ve aşılırsa tekrar bulanıklaşır!
  function getLevelMfProfile(level) {
    if (level.key === 'macro') {
      return { subjM: 0.35, zeroM: 1.9, minM: 0.18, maxM: 15, sweetLo: -78, sweetHi: -42, sweetCenter: -60, dirHint: 'sola (Yakın)' };
    }
    if (level.key === 'portrait') {
      return { subjM: 2.2, zeroM: 9.0, minM: 0.45, maxM: 60, sweetLo: -60, sweetHi: -26, sweetCenter: -44, dirHint: 'sola (Yakın)' };
    }
    if (level.key === 'focus_stack') {
      // 3 mantar düzlemi (yosunlu kütük makro odak basamaklama): Ön (-95..-50 -> ~25 cm), Orta (+16..+48 -> ~60 cm), Uzak (+64..+100 -> ~1,4 m)
      return { subjM: 0.60, zeroM: 0.42, minM: 0.20, maxM: 2.2, sweetLo: -95, sweetHi: -50, sweetCenter: -72, dirHint: 'sola/sağa (3 mantar)' };
    }
    return { subjM: 35, zeroM: 2.6, minM: 0.35, maxM: 80, sweetLo: 42, sweetHi: 100, sweetCenter: 72, dirHint: 'sağa (Uzak · ∞)' };
  }

  function mfRingToMeters(level, mfRing) {
    const p = getLevelMfProfile(level);
    const r = clamp(mfRing || 0, -100, 100);
    if (r < 0) {
      const u = (-r) / 100; // 0 -> 1 (zeroM -> minM)
      return p.zeroM * Math.pow(p.minM / p.zeroM, u);
    }
    const u = r / 100; // 0 -> 1 (zeroM -> maxM)
    return p.zeroM * Math.pow(p.maxM / p.zeroM, u);
  }

  function getCurrentFocusDistM(level, cam) {
    const p = getLevelMfProfile(level);
    if (cam.af === 'MF') return mfRingToMeters(level, cam.mfRing || 0);
    if (cam.af === 'AF-S') {
      if (!cam.afLocked) return p.zeroM;
      if (level.key === 'focus_stack') {
        if (cam.focus >= 78) return 0.25;
        if (cam.focus >= 38) return 0.60;
        return 1.40;
      }
      if (!cam.afOnSubject) return level.key === 'macro' ? 4.5 : (level.key === 'portrait' ? 16 : 2.2);
      return p.subjM;
    }
    if (cam.af === 'AF-C') {
      if (cam.afTracking) return p.subjM;
      return p.zeroM;
    }
    return p.subjM;
  }

  function isMfSharp(level, cam) {
    const r = cam.mfRing || 0;
    if (level.key === 'focus_stack') {
      return (r <= -50) || (r >= 16 && r <= 48) || (r >= 64);
    }
    const p = getLevelMfProfile(level);
    return r >= p.sweetLo && r <= p.sweetHi;
  }

  // Gerçek Tam Kare (Full-Frame · CoC = 0,030 mm) Optik Alan Derinliği (DOF) Hesabı
  function calcOpticalDOF(focalMm, ap, focusDistM) {
    const coc = 0.030;
    const f = Math.max(10, focalMm || 35);
    const N = Math.max(1.2, ap || 2.8);
    const s = clamp(focusDistM || 3, 0.18, 120) * 1000; // mm
    const H = (f * f) / (N * coc) + f; // mm
    const nearMm = (s * (H - f)) / (H + s - 2 * f);
    const farMm = s >= H ? Infinity : (s * (H - f)) / (H - s);
    const nearM = Math.max(0.15, nearMm / 1000);
    const farM = farMm === Infinity ? Infinity : farMm / 1000;
    const dofM = farM === Infinity ? Infinity : Math.max(0.01, farM - nearM);
    return { focalMm: f, ap: N, focusDistM: s / 1000, hyperfocalM: H / 1000, nearM, farM, dofM };
  }

  // Optik düzlem bulanıklığı: Düzlem [nearM, farM] içindeyse 0 px (orijinal görsel kalitesi %100 korunur!)
  function calcPlaneBlurPx(dof, planeDistM) {
    const d = Math.max(0.15, planeDistM);
    if (d >= dof.nearM && d <= dof.farM) return 0;
    const invDiff = Math.abs((1 / Math.max(0.15, dof.focusDistM)) - (1 / d));
    const cocMm = ((dof.focalMm * dof.focalMm) / dof.ap) * invDiff * 0.001;
    const excess = Math.max(0, cocMm - 0.030);
    return clamp(excess * 42, 0, 12.5);
  }

  // =========================================================================
  // 12 SEVİYE TANIMI (KOLAYDAN ZORA)
  // Standart başlangıç: f/2.8 · 1/125 sn · ISO 100 · 35 mm; AF / Destek / ND seçimi oyuncudadır.
  // =========================================================================
  const BASE_CAM = {
    apIdx: 2, shIdx: 9, isoIdx: 0, focalIdx: 2,
    af: null, afPoint: null, afLocked: false, afTracking: false, afOnSubject: false,
    burst: false, focus: 0, mfRing: 0, tripod: null, ndOn: null, tilt: 0
  };

  // 12 Bölümün Mario 3B Stilize Sahne Varlıkları (akademi/oyun-sahneler/*.jpg)
  const SCENE_SRC = {
    landscape: 'oyun-sahneler/01-manzara.jpg?v=2',
    portrait: 'oyun-sahneler/02-portre.jpg?v=2',
    snow: 'oyun-sahneler/03-kar.jpg?v=2',
    street: 'oyun-sahneler/04-sokak.jpg?v=4',
    architecture: 'oyun-sahneler/05-mimari.jpg?v=2',
    macro: 'oyun-sahneler/06-makro.jpg?v=2',
    waterfall: 'oyun-sahneler/07-selale.jpg?v=2',
    panning: 'oyun-sahneler/08-panning.jpg?v=2',
    bird: 'oyun-sahneler/09-kus.jpg?v=2',
    night: 'oyun-sahneler/10-gece.jpg?v=2',
    hdr: 'oyun-sahneler/11-hdr.jpg?v=2',
    focus_stack: 'oyun-sahneler/12-odak-stack.jpg?v=3'
  };
  const SCENE_IMGS = {};
  if (typeof Image !== 'undefined') {
    Object.keys(SCENE_SRC).forEach(k => {
      const im = new Image();
      im.decoding = 'async';
      im.src = SCENE_SRC[k];
      SCENE_IMGS[k] = im;
    });
  }
  function getSceneImg(key) {
    const im = SCENE_IMGS[key];
    return (im && im.complete && im.naturalWidth > 0) ? im : null;
  }

  // 3B Mario-Uygar Kahraman Sprite'ları (4 kareli tam yürüyüş döngüsü: Sağ Adım -> Geçiş -> Sol Adım -> Geçiş + Çekim!)
  const HERO_SRC = {
    idle: 'oyun-sahneler/hero-idle.jpg?v=1',
    walkL: 'oyun-sahneler/hero-walk-l.jpg?v=1',
    walkR: 'oyun-sahneler/hero-walk-r.jpg?v=1',
    shoot: 'oyun-sahneler/hero-shoot.jpg?v=1'
  };
  const HERO_SPRITES = {};
  const SUBJECT_SPRITES = {};

  function buildBorderKeyedSprite(img, opts) {
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (!natW || !natH) return null;
    const srcX = opts.cropX || 0;
    const srcY = opts.cropY || 0;
    const w = opts.cropW || natW;
    const h = opts.cropH || natH;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, srcX, srcY, w, h, 0, 0, w, h);
    let id;
    try { id = g.getImageData(0, 0, w, h); } catch (_) { return null; }
    const d = id.data;
    const n = w * h;
    const bg = new Uint8Array(n);
    const q = new Int32Array(n);
    let head = 0, tail = 0;

    const isWhiteBg = (idx, thr, chroma) => {
      const o = idx * 4;
      const r = d[o], gr = d[o + 1], b = d[o + 2];
      const mx = r > gr ? (r > b ? r : b) : (gr > b ? gr : b);
      const mn = r < gr ? (r < b ? r : b) : (gr < b ? gr : b);
      return mn > (thr || 226) && (mx - mn) < (chroma || 26);
    };
    // 1. Dış kenar flood-fill (tüm dış beyaz dikdörtgeni tertemiz kaldırır!)
    const pushOuter = (idx) => {
      if (!bg[idx] && isWhiteBg(idx, opts.outerThr || 228, opts.outerChroma || 24)) {
        bg[idx] = 1; q[tail++] = idx;
      }
    };
    for (let x = 0; x < w; x++) { pushOuter(x); pushOuter((h - 1) * w + x); }
    for (let y = 1; y < h - 1; y++) { pushOuter(y * w); pushOuter(y * w + (w - 1)); }
    while (head < tail) {
      const cur = q[head++];
      const x = cur % w, y = (cur - x) / w;
      if (x > 0) pushOuter(cur - 1);
      if (x + 1 < w) pushOuter(cur + 1);
      if (y > 0) pushOuter(cur - w);
      if (y + 1 < h) pushOuter(cur + w);
    }

    // 2. İç beyaz boşluklar (bisiklet jant telleri ve kadro üçgeni içi — kask, eldiven, çorap hariç!)
    if (opts.clearInteriorHoles) {
      const isProtected = opts.isProtected || (() => false);
      head = 0; tail = 0;
      const pushInner = (idx) => {
        if (bg[idx]) return;
        const x = idx % w, y = (idx - x) / w;
        if (isProtected(x / w, y / h)) return;
        if (isWhiteBg(idx, 238, 16)) { bg[idx] = 1; q[tail++] = idx; }
      };
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          pushInner(y * w + x);
        }
      }
      while (head < tail) {
        const cur = q[head++];
        const x = cur % w, y = (cur - x) / w;
        if (x > 0) pushInner(cur - 1);
        if (x + 1 < w) pushInner(cur + 1);
        if (y > 0) pushInner(cur - w);
        if (y + 1 < h) pushInner(cur + w);
      }
    }

    // Dış arka planı şeffaf yap + 1 piksellik kenar halelerini yumuşat (beyaz hale bırakmadan!)
    for (let i = 0; i < n; i++) {
      if (bg[i]) d[i * 4 + 3] = 0;
    }
    let minX = w, minY = h, maxX = 0, maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (bg[i]) continue;
        const o = i * 4;
        const adjBg = (x > 0 && bg[i - 1]) || (x + 1 < w && bg[i + 1]) || (y > 0 && bg[i - w]) || (y + 1 < h && bg[i + w]);
        if (adjBg) {
          const r = d[o], gr = d[o + 1], b = d[o + 2];
          const mn = r < gr ? (r < b ? r : b) : (gr < b ? gr : b);
          const mx = r > gr ? (r > b ? r : b) : (gr > b ? gr : b);
          if (mn > 175 && (mx - mn) < 42) {
            const a = clamp((246 - mn) / 72, 0, 1);
            d[o + 3] = Math.round(a * 255);
            d[o] = Math.max(0, Math.round(r * 0.88));
            d[o + 1] = Math.max(0, Math.round(gr * 0.88));
            d[o + 2] = Math.max(0, Math.round(b * 0.88));
          }
        }
        if (d[o + 3] > 28) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    g.putImageData(id, 0, 0);
    if (opts.tightCrop && maxX > minX && maxY > minY) {
      const pad = 2;
      const sx = Math.max(0, minX - pad), sy = Math.max(0, minY - pad);
      const sw = Math.min(w - sx, maxX - sx + 1 + pad);
      const sh = Math.min(h - sy, maxY - sy + 1 + pad);
      return { canvas: c, sx, sy, sw, sh, footY: 1 };
    }
    // Yatay (X) kırpma YAPMA! Tüm 4 kare aynı 512x512 tuvalde kafa/gövde hizalı kalır -> yürürken SIFIR yalpalama / takılma!
    return { canvas: c, sx: 0, sy: 0, sw: w, sh: h, footY: maxY > 0 ? (maxY / h) : 0.97 };
  }

  if (typeof Image !== 'undefined') {
    Object.keys(HERO_SRC).forEach(k => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => {
        const sp = buildBorderKeyedSprite(im);
        if (sp) HERO_SPRITES[k] = sp;
      };
      im.src = HERO_SRC[k];
    });
    // Bölüm 8 (Pan Çekim) 3B Bisikletli Sprite (dış beyaz fon + jant/kadro boşlukları şeffaf; kask/eldiven/çorap korunur!)
    const cycIm = new Image();
    cycIm.decoding = 'async';
    cycIm.onload = () => {
      const sp = buildBorderKeyedSprite(cycIm, {
        tightCrop: true,
        outerThr: 236,
        outerChroma: 18,
        clearInteriorHoles: true,
        isProtected: (nx, ny) =>
          (nx > 0.51 && nx < 0.74 && ny > 0.01 && ny < 0.27) || // beyaz kask & dişler
          (nx > 0.60 && nx < 0.75 && ny > 0.36 && ny < 0.48) || // beyaz eldivenler
          (nx > 0.36 && nx < 0.50 && ny > 0.56 && ny < 0.83)    // beyaz çoraplar
      });
      if (sp) SUBJECT_SPRITES.cyclist = sp;
    };
    cycIm.src = 'oyun-sahneler/sprite-cyclist.jpg?v=1';

    // Bölüm 6 (Makro) 3B Tüylü Mario Arısı (kanatsız gövde + donmuş 3B kanatlı çift sprite!)
    [
      ['beeBody', 'oyun-sahneler/sprite-bee-body.jpg?v=1'],
      ['beeWings', 'oyun-sahneler/sprite-bee-wings.jpg?v=1']
    ].forEach(([key, src]) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => {
        // Her iki görsel aynı 512x512 hizada -> kırpma olmadan kenar flood-fill ile göz parıltıları & şeffaf mavi kanatlar korunur!
        const sp = buildBorderKeyedSprite(im, { outerThr: 234, outerChroma: 18 });
        if (sp) SUBJECT_SPRITES[key] = sp;
      };
      im.src = src;
    });

    // Bölüm 9 (Uçan Kuş) 2x2 4-Kareli 3B Mavi Kuş Sprite Sheet (Yukarı -> Orta-Yukarı -> Düz -> Aşağı!)
    const birdIm = new Image();
    birdIm.decoding = 'async';
    birdIm.onload = () => {
      const bw = birdIm.naturalWidth || birdIm.width;
      const bh = birdIm.naturalHeight || birdIm.height;
      const hw = Math.floor(bw / 2), hh = Math.floor(bh / 2);
      const frames = [
        buildBorderKeyedSprite(birdIm, { cropX: 0, cropY: 0, cropW: hw, cropH: hh, outerThr: 234, outerChroma: 18 }),
        buildBorderKeyedSprite(birdIm, { cropX: hw, cropY: 0, cropW: hw, cropH: hh, outerThr: 234, outerChroma: 18 }),
        buildBorderKeyedSprite(birdIm, { cropX: 0, cropY: hh, cropW: hw, cropH: hh, outerThr: 234, outerChroma: 18 }),
        buildBorderKeyedSprite(birdIm, { cropX: hw, cropY: hh, cropW: hw, cropH: hh, outerThr: 234, outerChroma: 18 })
      ].filter(Boolean);
      if (frames.length === 4) SUBJECT_SPRITES.birdFrames = frames;
    };
    birdIm.src = 'oyun-sahneler/sprite-bird-sheet.jpg?v=1';

    // Bölüm 4 (Sokak) 2x2 4-Kareli 3B Yürüyen Yaya Sprite Sheet (Temas1 -> Geçiş1 -> Temas2 -> Geçiş2!)
    const walkIm = new Image();
    walkIm.decoding = 'async';
    walkIm.onload = () => {
      const ww = walkIm.naturalWidth || walkIm.width;
      const wh = walkIm.naturalHeight || walkIm.height;
      const hw = Math.floor(ww / 2), hh = Math.floor(wh / 2);
      const frames = [
        buildBorderKeyedSprite(walkIm, { cropX: 0, cropY: 0, cropW: hw, cropH: hh, outerThr: 234, outerChroma: 18 }),
        buildBorderKeyedSprite(walkIm, { cropX: hw, cropY: 0, cropW: hw, cropH: hh, outerThr: 234, outerChroma: 18 }),
        buildBorderKeyedSprite(walkIm, { cropX: 0, cropY: hh, cropW: hw, cropH: hh, outerThr: 234, outerChroma: 18 }),
        buildBorderKeyedSprite(walkIm, { cropX: hw, cropY: hh, cropW: hw, cropH: hh, outerThr: 234, outerChroma: 18 })
      ].filter(Boolean);
      if (frames.length === 4) SUBJECT_SPRITES.walkerFrames = frames;
    };
    walkIm.src = 'oyun-sahneler/sprite-walker-sheet.jpg?v=1';

    // Giriş Haritası 12 Adet 3B Mario Durak Konu İkonları (2 adet 3x2 sprite sheet)
    const OVERWORLD_PROPS = new Array(12).fill(null);
    SUBJECT_SPRITES.props = OVERWORLD_PROPS;
    const loadPropSheet = (src, offsetIdx, holeIndices) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => {
        const w = im.naturalWidth || im.width;
        const h = im.naturalHeight || im.height;
        const cw = Math.floor(w / 3), ch = Math.floor(h / 2);
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 3; c++) {
            const idx = offsetIdx + r * 3 + c;
            const clearHoles = holeIndices.indexOf(idx) !== -1;
            const sp = buildBorderKeyedSprite(im, {
              cropX: c * cw, cropY: r * ch,
              cropW: c === 2 ? (w - 2 * cw) : cw,
              cropH: r === 1 ? (h - ch) : ch,
              tightCrop: true,
              outerThr: 236,
              outerChroma: 16,
              clearInteriorHoles: clearHoles
            });
            if (sp) OVERWORLD_PROPS[idx] = sp;
          }
        }
      };
      im.src = src;
    };
    // Index 4 = Mimari Taş Kemer (kemer içi kapalı beyaz boşluğu şeffaf yap!)
    loadPropSheet('oyun-sahneler/props-1.jpg?v=1', 0, [4]);
    loadPropSheet('oyun-sahneler/props-2.jpg?v=1', 6, []);

    // Giriş Haritası 3B Mario Panoramik Dünya Arka Planı (yüklendiğinde haritada paralaksla akar!)
    const owBgIm = new Image();
    owBgIm.decoding = 'async';
    owBgIm.onload = () => { SUBJECT_SPRITES.overworldBg = owBgIm; };
    owBgIm.src = 'oyun-sahneler/overworld-bg.jpg?v=1';

    // Bölüm 10 (Gece Işık İzleri) 2x3 6-Kareli 3B Mario Arabalar Sprite Sheet
    // Sol sütun = Ön 3/4 (beyaz farlı gelen araçlar), Sağ sütun = Arka 3/4 (kırmızı stoplu giden araçlar)
    // Ölçülen tam satır sınırları: Sarı Vosvos (0..207), Bavullu Minibüs (207..445), Kırmızı Spor (445..640)
    const carsIm = new Image();
    carsIm.decoding = 'async';
    carsIm.onload = () => {
      const cw = carsIm.naturalWidth || carsIm.width;
      const ch = carsIm.naturalHeight || carsIm.height;
      const halfW = Math.floor(cw / 2);
      const rows = [
        [0, Math.round(ch * 0.323)],
        [Math.round(ch * 0.323), Math.round(ch * 0.695)],
        [Math.round(ch * 0.695), ch]
      ];
      const front = [];
      const rear = [];
      rows.forEach(([y0, y1]) => {
        const rh = y1 - y0;
        const fSp = buildBorderKeyedSprite(carsIm, { cropX: 0, cropY: y0, cropW: halfW, cropH: rh, tightCrop: true, outerThr: 234, outerChroma: 18 });
        const rSp = buildBorderKeyedSprite(carsIm, { cropX: halfW, cropY: y0, cropW: cw - halfW, cropH: rh, tightCrop: true, outerThr: 234, outerChroma: 18 });
        if (fSp) front.push(fSp);
        if (rSp) rear.push(rSp);
      });
      if (front.length === 3 && rear.length === 3) {
        SUBJECT_SPRITES.cars = { front, rear };
      }
    };
    carsIm.src = 'oyun-sahneler/sprite-cars-sheet.jpg?v=1';
  }

  // Her bölümün ideal netleme mesafesi ve MF açılış (kasıtlı flu) mesafesi
  function getLevelFocusTarget(level) {
    if (level.key === 'portrait') return { center: 50, lo: 38, hi: 62, label: '1,5–4 m (Model)' };
    if (level.key === 'macro') return { center: 92, lo: 78, hi: 100, label: '20–55 cm (Çiçek & Arı)' };
    if (level.key === 'focus_stack') return { center: 92, lo: 78, hi: 100, label: '25 cm / 2,5 m / ∞' };
    return { center: 8, lo: 0, hi: 26, label: '∞ (Sonsuz)' };
  }
  function getMfStartFocus(level) {
    if (level.key === 'portrait') return 4;     // ∞ -> yüz flu başlar
    if (level.key === 'macro') return 6;        // ∞ -> çiçek/arı flu & uzak başlar
    if (level.key === 'focus_stack') return 30; // ~7 m -> 3 düzlem arası flu başlar
    return 76;                                  // ~65 cm -> uzak manzara/yapı flu başlar!
  }
  const LEVELS = [
    {
      id: 1, key: 'landscape', badge: 'BÖLÜM 01 · BAŞLANGIÇ',
      name: 'Güneşli Manzara', short: 'Manzara', diff: 'Kolay',
      sceneEV: 14.0, targetEV: [ -0.6, 0.6 ],
      brief: 'Ön plandaki çamlardan uzaktaki karlı zirvelere kadar her katmanın net, temiz ve dengeli pozlandığı bir manzara karesi yakala.',
      hint: 'Geniş bir manzarada hem ön planı hem ufku net tutabilmek için diyaframı kısmayı düşün. Gün ışığı bol olduğundan görüntü temizliğini korumak için ISO’yu tabanda tutabilir, elde çekiyorsan titreşime yol açmayacak bir enstantane hızı seçebilirsin.',
      startCam: Object.assign({}, BASE_CAM),
      features: { focus: false, tilt: false, pan: false, timing: false, bracket: null },
      accent: '#e8c288', skyTop: '#35608a', skyBot: '#d9b587'
    },
    {
      id: 2, key: 'portrait', badge: 'BÖLÜM 02 · ALAN DERİNLİĞİ',
      name: 'Parkta Portre', short: 'Portre', diff: 'Kolay',
      sceneEV: 12.0, targetEV: [ -0.6, 0.6 ],
      brief: 'Ağaçlı parkta yüzü keskin biçimde öne çıkarırken arkadaki kalabalık yaprakları yumuşakça erit; odak mesafene ve alan derinliğine dikkat et.',
      hint: 'Modeli arka plandan ayırmak için alan derinliğini olabildiğince sığlaştırman gerekir; bunun yolu diyaframı açmaktır. Odak halkasını modelin bulunduğu orta mesafeye getir, yüzü netleştir ve el titreşimi ya da hafif hareket riskini önleyecek kadar hızlı bir enstantane ile ışığı dengele.',
      startCam: Object.assign({}, BASE_CAM),
      features: { focus: true, focusTarget: [38, 62], tilt: false, pan: false, timing: false, bracket: null },
      accent: '#e8a888', skyTop: '#4e7971', skyBot: '#d6c39c'
    },
    {
      id: 3, key: 'snow', badge: 'BÖLÜM 03 · %18 GRİ TUZAĞI',
      name: 'Karlı Geçit', short: 'Kar', diff: 'Orta',
      sceneEV: 15.3, targetEV: [ 0.9, 1.85 ],
      brief: 'Bembeyaz kar örtüsünü soluk griye düşürmeden, gerçek parlaklığında ve temiz dokusuyla kaydet; pozometrenin seni nasıl yanıltabileceğine dikkat et.',
      hint: 'Makinenin pozometresi her sahneyi orta griye eşitlemeye çalışır; bu yüzden karı 0 EV’de çekersen kirli gri görünür. Karın gerçek beyazında çıkması için bilinçli olarak pozometreye göre biraz daha fazla ışık (artı pozlama) vermeli, manzara derinliği için orta-kısık bir diyafram ve temiz doku için düşük ISO tercih etmelisin.',
      startCam: Object.assign({}, BASE_CAM),
      features: { focus: false, tilt: false, pan: false, timing: false, bracket: null },
      accent: '#a8d4f0', skyTop: '#5b84ab', skyBot: '#dce8f2'
    },
    {
      id: 4, key: 'street', badge: 'BÖLÜM 04 · KARAR ANI',
      name: 'Sokak Lambaları ve Karar Anı', short: 'Sokak', diff: 'Orta',
      sceneEV: 11.0, targetEV: [ -0.8, 0.5 ],
      brief: 'Alacakaranlık sokakta yürüyen yayayı takip et; tam sokak lambalarından birinin altın ışığının altına girdiğinde hareketini dondurarak yakala.',
      hint: 'Bu sahnede iki şeyi birlikte yönetiyorsun: zamanlama ve hareket hızı. Yürüyen bir insanı bulanıklaşmadan dondurabilecek kadar hızlı bir enstantane seç, alacakaranlık ışığına göre pozlamayı dengele ve yaya sokak lambasının aydınlattığı alandan geçerken deklanşöre bas.',
      startCam: Object.assign({}, BASE_CAM),
      features: { focus: false, tilt: false, pan: false, timing: true, bracket: null },
      accent: '#e08b63', skyTop: '#262b33', skyBot: '#73533d'
    },
    {
      id: 5, key: 'architecture', badge: 'BÖLÜM 05 · TERAZİ & DİKEYLER',
      name: 'Tarihi Taş Cephe', short: 'Mimari', diff: 'Orta',
      sceneEV: 14.0, targetEV: [ -0.6, 0.6 ],
      brief: 'Tarihi taş cephenin dikey sütunlarını ve ufkunu düzleştir; köşeden köşeye keskin ve temiz dokulu bir mimari kare oluştur.',
      hint: 'Mimari fotoğrafta en küçük eğim bile gözü hemen rahatsız eder; önce elektronik teraziyle kadrajı tam dengeye getir. Taş dokusunun hem ortada hem kenarlarda keskin kalması için lensin en keskin orta-kısık diyafram aralığını kullan ve temiz detay için düşük ISO’da kal.',
      startCam: Object.assign({}, BASE_CAM, { tilt: 4.2 }),
      features: { focus: false, tilt: true, pan: false, timing: false, bracket: null },
      accent: '#d8be90', skyTop: '#385d82', skyBot: '#c6d6e3'
    },
    {
      id: 6, key: 'macro', badge: 'BÖLÜM 06 · MİLİMETRİK ODAK',
      name: 'Çiçekte Arı (Makro)', short: 'Makro', diff: 'Orta-Zor',
      sceneEV: 13.0, targetEV: [ -0.6, 0.6 ],
      brief: 'Çiçeğe yaklaşan arı sürekli hareket hâlinde. Harekete, alan derinliğine ve odak mesafene dikkat ederek net bir makro kare yakala.',
      hint: 'Makro çekimde konuya çok yakınsın, bu yüzden odak mesafeni yakına çekmelisin. Yakınlık ve büyütme arttıkça alan derinliği kâğıt gibi incelir; çok açık bir diyafram çiçeğin ve arının büyük bölümünü flulaştırır, aşırı kısık diyafram ise kırınım yaratır. Kanat hareketini donduracak kadar hızlı bir enstantane seç; ışığı dengelemek için ISO’dan, en iyi kanat anını yakalamak için istersen Seri Çekim’den destek alabilirsin.',
      startCam: Object.assign({}, BASE_CAM),
      features: { focus: true, focusTarget: [78, 100], tilt: false, pan: false, timing: false, bracket: null },
      accent: '#f0cc6e', skyTop: '#355436', skyBot: '#739454'
    },
    {
      id: 7, key: 'waterfall', badge: 'BÖLÜM 07 · UZUN POZLAMA',
      name: 'İpeksi Şelale', short: 'Şelale', diff: 'Zor',
      sceneEV: 12.0, targetEV: [ -0.7, 0.7 ],
      brief: 'Gün ışığında hızla akan şelaleyi tül gibi ipeksi bir akışa dönüştürürken etraftaki kayaları jilet gibi sabit tut.',
      hint: 'Suyun ipeksi akması için perdeyi uzun süre açık tutman gerekir; ancak bu sürede elin mutlaka titrer, bu yüzden makineyi sabitlemelisin. Gündüz ışığında uzun pozlama yaptığında kare aşırı patlayacağından, objektifin önüne giren ışığı azaltan uygun bir filtre desteği kullanman şart.',
      startCam: Object.assign({}, BASE_CAM),
      features: { focus: false, tilt: false, pan: false, timing: false, bracket: null },
      accent: '#7bc9c7', skyTop: '#233d3b', skyBot: '#5c8a7e'
    },
    {
      id: 8, key: 'panning', badge: 'BÖLÜM 08 · HIZ TAKİBİ',
      name: 'Caddede Pan Çekim', short: 'Pan Çekim', diff: 'Zor',
      sceneEV: 12.8, targetEV: [ -0.7, 0.7 ],
      brief: 'Hızla geçen bisikletliyi net tutarken arka planı hareket çizgilerine dönüştür; enstantane hızına ve vizördeki takip ritmine dikkat et.',
      hint: 'Çok hızlı enstantane arka planı da dondurur, çok yavaş enstantane ise bisikletliyi de bozar; orta-yavaş bir enstantane aralığı seçmelisin. Önce tüm ayarlarını ve sürekli takibi (AF-C) hazırla, dilersen Seri Çekim’i aç; ardından bisikletliyi takip edip çekimi tamamla.',
      startCam: Object.assign({}, BASE_CAM),
      features: { focus: false, tilt: false, pan: true, timing: false, bracket: null },
      accent: '#eb7065', skyTop: '#3e536b', skyBot: '#d99e6c'
    },
    {
      id: 9, key: 'bird', badge: 'BÖLÜM 09 · YABAN HAYATI',
      name: 'Gökyüzünde Uçan Kuş', short: 'Uçan Kuş', diff: 'Zor',
      sceneEV: 13.0, targetEV: [ -0.7, 0.7 ],
      brief: 'Gökyüzünden hızla süzülen kuşu kanat uçlarına kadar net yakala; hız, netleme takibi ve kadraj zamanlamasına odaklan.',
      hint: 'Hızlı uçan bir kuşta hem konunun hareketi hem kanat çırpışı çok yüksektir; perdeyi son derece hızlı tutmalı ve hareketli konuyu bırakmamak için sürekli netleme modunu seçip kuşun üzerine tıklayarak takibe almalısın. Kısa sürede ışığı telafi etmek için diyaframı açabilir, ISO’dan ve istersen Seri Çekim’den destek alabilirsin.',
      startCam: Object.assign({}, BASE_CAM),
      features: { focus: false, tilt: false, pan: false, timing: true, bracket: null },
      accent: '#8cbce8', skyTop: '#244b78', skyBot: '#94bee0'
    },
    {
      id: 10, key: 'night', badge: 'BÖLÜM 10 · GECE FOTOĞRAFI',
      name: 'Gece Şehri Işık İzleri', short: 'Gece', diff: 'Zor',
      sceneEV: 5.5, targetEV: [ -0.7, 0.7 ],
      brief: 'Gece köprüsünden geçen araçların farlarını kesintisiz ışık nehirlerine dönüştürürken şehir silüetini tertemiz ve kumlanmasız kaydet.',
      hint: 'Farların uzun ve kesintisiz çizgilere dönüşmesi için saniyelerle ölçülen bir pozlama süresi gerekir. Bu kadar uzun bir sürede makineyi mutlaka sabitlemelisin; makine sabit olduğuna göre görüntüyü bozacak yüksek ISO’lara çıkmana gerek yok, düşük ISO ve orta-kısık diyaframla ışığı zamana yay.',
      startCam: Object.assign({}, BASE_CAM),
      features: { focus: false, tilt: false, pan: false, timing: false, bracket: null },
      accent: '#f0b868', skyTop: '#0d1424', skyBot: '#29223a'
    },
    {
      id: 11, key: 'hdr', badge: 'BÖLÜM 11 · USTALIK I (HDR)',
      name: 'Pozlama Basamaklama (AEB)', short: 'HDR · AEB', diff: 'Usta',
      sceneEV: 11.0, targetEV: [ -0.6, 0.6 ],
      brief: 'Karanlık taş kemer ile çok parlak gün batımı gökyüzü tek kareye sığmıyor; kadrajı bozmadan farklı pozlama katmanları toplayarak HDR birleştir.',
      hint: 'Üç karenin sonradan birebir üst üste oturması için makine sabit olmalı; ayrıca alan derinliğinin kareler arasında değişmemesi için diyaframı ve ISO’yu sabit tut. Yalnızca enstantaneyi değiştirerek önce parlak gökyüzü için koyu, sonra dengeli orta ton, en son karanlık taş duvarlar için aydınlık üç ayrı kare çek.',
      startCam: Object.assign({}, BASE_CAM),
      features: { focus: false, tilt: false, pan: false, timing: false, bracket: 'hdr' },
      accent: '#f09459', skyTop: '#26213d', skyBot: '#e87f47'
    },
    {
      id: 12, key: 'focus_stack', badge: 'BÖLÜM 12 · FİNAL (USTALIK II)',
      name: 'Odak Basamaklama (Stacking)', short: 'Odak Stack', diff: 'Usta',
      sceneEV: 13.0, targetEV: [ -0.7, 0.7 ],
      brief: 'Yosunlu kütükteki ön kırmızı mantar, ortadaki sarı mantar ve uzaktaki küçük kırmızı mantar tek karede aynı anda keskin olamıyor; odak düzlemini kaydırarak üç mantar için üç katman topla.',
      hint: 'Karelerin kaymadan birleşmesi için makineyi sabitle. Odak düzlemini ister Manuel Netleme (MF) halkasıyla elle kaydırabilir, ister Tek Nokta AF-S ile vizörde sırayla ön kırmızı mantara, ortadaki sarı mantara ve uzaktaki küçük mantara dokunarak netleyebilirsin. Pozlamayı ve lensin en keskin orta-kısık diyaframını sabit tutarak üç katman çek.',
      startCam: Object.assign({}, BASE_CAM),
      features: { focus: true, tilt: false, pan: false, timing: false, bracket: 'focus' },
      accent: '#7ee0a8', skyTop: '#24486b', skyBot: '#d9b98c'
    }
  ];

  // =========================================================================
  // WEB AUDIO API SES SENTEZLEYİCİ (DEKLANŞÖR, AF BİP, KADRAN TIK, MARİO BGM)
  // =========================================================================
  const Sound = (() => {
    let ctx = null;
    let enabled = true;
    let bgmEnabled = true;
    let bgmPlaying = false;
    let bgmTimer = null;
    let bgmStep = 0;
    let bgmNight = 0;

    // Neşeli, hafif, özgün Mario-platformer yürüyüş melodisi (C Majör · 32 adım · sıcak marimba tınısı!)
    const N = {
      _: 0,
      C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.00, A3: 220.00, B3: 246.94,
      C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
      C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00, B5: 987.77,
      C6: 1046.50, D6: 1174.66, E6: 1318.51
    };
    const LEAD_SEQ = [
      N.E5, N._, N.G5, N.C6, N._, N.A5, N.G5, N._,
      N.E5, N.D5, N.E5, N.G5, N._, N.E5, N._, N._,
      N.F5, N._, N.A5, N.G5, N._, N.E5, N.D5, N._,
      N.B4, N.D5, N.G5, N.E5, N._, N.C5, N._, N._,
      N.E5, N._, N.G5, N.C6, N._, N.D6, N.E6, N._,
      N.C6, N.A5, N.G5, N.E5, N._, N.G5, N._, N._,
      N.A5, N._, N.G5, N.F5, N._, N.E5, N.D5, N.G5,
      N.C6, N._, N.G5, N.E5, N.C5, N._, N._, N._
    ];
    const BASS_SEQ = [
      N.C3, N._, N.G3, N._, N.C3, N._, N.G3, N._,
      N.C3, N._, N.G3, N._, N.E3, N._, N.G3, N._,
      N.F3, N._, N.C4, N._, N.F3, N._, N.A3, N._,
      N.G3, N._, N.D4, N._, N.C3, N._, N.G3, N._,
      N.C3, N._, N.G3, N._, N.A3, N._, N.E3, N._,
      N.F3, N._, N.C4, N._, N.C3, N._, N.G3, N._,
      N.F3, N._, N.A3, N._, N.G3, N._, N.B3, N._,
      N.C3, N._, N.G3, N._, N.C3, N._, N._, N._
    ];

    function ensure() {
      if (!enabled) return null;
      if (!ctx) {
        const AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }

    function playBgmStep() {
      if (!bgmPlaying || !enabled || !bgmEnabled) return;
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime + 0.02;
      const idx = bgmStep % LEAD_SEQ.length;
      const lf = LEAD_SEQ[idx];
      const bf = BASS_SEQ[idx];
      const isNight = bgmNight > 0.45;
      // Sıcak ahşap marimba / gece çelesta tınısı (hafif arka plan seviyesi!)
      if (lf > 0) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = isNight ? 'sine' : 'triangle';
        o.frequency.setValueAtTime(lf, now);
        const vol = isNight ? 0.026 : 0.036;
        const dur = isNight ? 0.34 : 0.19;
        g.gain.setValueAtTime(0.0008, now);
        g.gain.linearRampToValueAtTime(vol, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
        o.connect(g); g.connect(ctx.destination);
        o.start(now); o.stop(now + dur + 0.02);
        // Yumuşak 2. harmonik ışıltısı
        const o2 = ctx.createOscillator();
        const g2 = ctx.createGain();
        o2.type = 'sine';
        o2.frequency.setValueAtTime(lf * 2, now);
        g2.gain.setValueAtTime(0.0005, now);
        g2.gain.linearRampToValueAtTime(vol * 0.28, now + 0.01);
        g2.gain.exponentialRampToValueAtTime(0.0005, now + dur * 0.65);
        o2.connect(g2); g2.connect(ctx.destination);
        o2.start(now); o2.stop(now + dur * 0.7);
      }
      if (bf > 0) {
        const ob = ctx.createOscillator();
        const gb = ctx.createGain();
        ob.type = 'triangle';
        ob.frequency.setValueAtTime(bf, now);
        const bVol = isNight ? 0.016 : 0.024;
        gb.gain.setValueAtTime(0.0008, now);
        gb.gain.linearRampToValueAtTime(bVol, now + 0.012);
        gb.gain.exponentialRampToValueAtTime(0.0008, now + 0.21);
        ob.connect(gb); gb.connect(ctx.destination);
        ob.start(now); ob.stop(now + 0.23);
      }
      bgmStep = (bgmStep + 1) % LEAD_SEQ.length;
    }

    function stopBgmLoop() {
      bgmPlaying = false;
      if (bgmTimer !== null) {
        clearInterval(bgmTimer);
        bgmTimer = null;
      }
    }

    function startBgmLoop() {
      if (!enabled || !bgmEnabled) return;
      const c = ensure();
      if (!c) return;
      if (bgmPlaying && bgmTimer !== null) return;
      bgmPlaying = true;
      bgmTimer = setInterval(playBgmStep, 225);
    }
    function clickBurst(c, startTime, dur, freq, gainVal) {
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
      }
      const src = c.createBufferSource(); src.buffer = buf;
      const flt = c.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = freq; flt.Q.value = 1.4;
      const g = c.createGain(); g.gain.setValueAtTime(gainVal, startTime); g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
      src.connect(flt); flt.connect(g); g.connect(c.destination);
      src.start(startTime);
    }
    return {
      setEnabled(v) {
        enabled = !!v;
        if (!enabled) stopBgmLoop();
      },
      isEnabled() { return enabled; },
      setBgmEnabled(v) {
        bgmEnabled = !!v;
        if (!bgmEnabled) stopBgmLoop();
      },
      isBgmEnabled() { return bgmEnabled; },
      startBgm() { startBgmLoop(); },
      stopBgm() { stopBgmLoop(); },
      setBgmNight(v) { bgmNight = clamp(v || 0, 0, 1); },
      dial() {
        const c = ensure(); if (!c) return;
        clickBurst(c, c.currentTime, 0.018, 2800, 0.14);
      },
      focusBeep() {
        const c = ensure(); if (!c) return;
        const now = c.currentTime;
        [0, 0.085].forEach(off => {
          const o = c.createOscillator(); const g = c.createGain();
          o.type = 'sine'; o.frequency.value = 2350;
          g.gain.setValueAtTime(0.09, now + off);
          g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.055);
          o.connect(g); g.connect(c.destination);
          o.start(now + off); o.stop(now + off + 0.06);
        });
      },
      shutter(shutterSec) {
        const c = ensure(); if (!c) return;
        const now = c.currentTime;
        // 1. Perde açılışı
        clickBurst(c, now, 0.032, 1900, 0.38);
        clickBurst(c, now + 0.004, 0.02, 4200, 0.22);
        // 2. Perde kapanışı (uzun pozlamada gerçekçi bekleme hissi, maks 0.55 sn)
        const delay = clamp(shutterSec, 0.038, 0.55);
        clickBurst(c, now + delay, 0.036, 1450, 0.34);
      },
      burstShutter(shutterSec) {
        const c = ensure(); if (!c) return;
        const now = c.currentTime;
        const delay = clamp(shutterSec, 0.025, 0.06);
        [0, 0.095, 0.19].forEach(off => {
          clickBurst(c, now + off, 0.026, 2000, 0.34);
          clickBurst(c, now + off + delay, 0.028, 1500, 0.28);
        });
      },
      win() {
        const c = ensure(); if (!c) return;
        const now = c.currentTime;
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          const o = c.createOscillator(); const g = c.createGain();
          o.type = 'triangle'; o.frequency.value = f;
          const t = now + idx * 0.08;
          g.gain.setValueAtTime(0.11, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
          o.connect(g); g.connect(c.destination);
          o.start(t); o.stop(t + 0.28);
        });
      },
      fail() {
        const c = ensure(); if (!c) return;
        const now = c.currentTime;
        [310, 245].forEach((f, idx) => {
          const o = c.createOscillator(); const g = c.createGain();
          o.type = 'sine'; o.frequency.value = f;
          const t = now + idx * 0.11;
          g.gain.setValueAtTime(0.09, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
          o.connect(g); g.connect(c.destination);
          o.start(t); o.stop(t + 0.2);
        });
      },
      jump() {
        const c = ensure(); if (!c) return;
        const now = c.currentTime;
        const o = c.createOscillator(); const g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(290, now);
        o.frequency.exponentialRampToValueAtTime(620, now + 0.13);
        g.gain.setValueAtTime(0.08, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        o.connect(g); g.connect(c.destination);
        o.start(now); o.stop(now + 0.17);
      },
      stageIntro() {
        const c = ensure(); if (!c) return;
        const now = c.currentTime;
        [440, 554.37, 659.25].forEach((f, idx) => {
          const o = c.createOscillator(); const g = c.createGain();
          o.type = 'triangle'; o.frequency.value = f;
          const t = now + idx * 0.055;
          g.gain.setValueAtTime(0.065, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
          o.connect(g); g.connect(c.destination);
          o.start(t); o.stop(t + 0.24);
        });
      }
    };
  })();

  // =========================================================================
  // ANİMASYONLU 2.5D MACERA HARİTASI (SUPER MARIO TARZI OVERWORLD RENDERER)
  // =========================================================================
  const WORLD_START_X = 200;
  const WORLD_SPACING = 300;
  function stationX(idx) { return WORLD_START_X + idx * WORLD_SPACING; }
  function getRoadY(wx, H) {
    const u = (wx - WORLD_START_X) / WORLD_SPACING;
    // 3B Mario yürüyüş zemininin çim rafına (y ≈ 0.685*H) pürüzsüz oturur
    return H * 0.686 + Math.sin(u * 1.25) * (H * 0.008);
  }

  // Her 12 bölümün zengin renk atmosferi (yürürken yumuşak geçişli)
  const BIOME_PALETTE = [
    { skyT: '#2a72b8', skyB: '#c8e5f5', far: '#3f6e8c', mid: '#3a7d56', turf: '#59a653', turfHi: '#85cc6c', earth: '#4e3927', road: '#ebd3a3' }, // 1 Manzara
    { skyT: '#3e848c', skyB: '#f5d9b8', far: '#4e777d', mid: '#4b8265', turf: '#67ab61', turfHi: '#9ad47e', earth: '#573e2c', road: '#f0d8af' }, // 2 Portre (Park)
    { skyT: '#457cb3', skyB: '#dcecf7', far: '#7ca0c4', mid: '#aec8de', turf: '#eef6fc', turfHi: '#ffffff', earth: '#5d738a', road: '#cfddeb' }, // 3 Kar
    { skyT: '#363b52', skyB: '#d99364', far: '#463f54', mid: '#4f3e3b', turf: '#80695b', turfHi: '#a68c7b', earth: '#3d302a', road: '#d4bfa6' }, // 4 Sokak
    { skyT: '#2d689e', skyB: '#d4e2ed', far: '#4d6f8a', mid: '#63756a', turf: '#7c9665', turfHi: '#a2bd84', earth: '#574636', road: '#e3d2b6' }, // 5 Mimari
    { skyT: '#2f6e52', skyB: '#b9e096', far: '#356649', mid: '#3b804a', turf: '#4fa84c', turfHi: '#82d669', earth: '#453521', road: '#e6d39c' }, // 6 Makro
    { skyT: '#1f5a61', skyB: '#9ed6c6', far: '#28575c', mid: '#2d6b59', turf: '#448f60', turfHi: '#74bd84', earth: '#37423c', road: '#d4c9aa' }, // 7 Şelale
    { skyT: '#345882', skyB: '#ebaa75', far: '#455973', mid: '#47525e', turf: '#606b73', turfHi: '#8a959e', earth: '#31373d', road: '#c9c4bc' }, // 8 Panning
    { skyT: '#1d5691', skyB: '#a8d5f2', far: '#3a6a91', mid: '#3c6e5c', turf: '#5a9958', turfHi: '#87c47a', earth: '#4d3b2b', road: '#e3cf9f' }, // 9 Uçan Kuş
    { skyT: '#0b132b', skyB: '#262b4d', far: '#161e38', mid: '#1a233b', turf: '#263147', turfHi: '#3d4f70', earth: '#121624', road: '#4d556b' }, // 10 Gece
    { skyT: '#33224a', skyB: '#f0894d', far: '#5c334a', mid: '#7a4035', turf: '#a35737', turfHi: '#d47c48', earth: '#4f281c', road: '#ebb57a' }, // 11 HDR
    { skyT: '#1e5082', skyB: '#f0cfa1', far: '#3d6185', mid: '#3c735a', turf: '#529c5c', turfHi: '#86cc7e', earth: '#4b3b2c', road: '#edd8a8' }  // 12 Odak Stack
  ];

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function lerpHex(h1, h2, f) {
    const a = hexToRgb(h1), b = hexToRgb(h2);
    const r = Math.round(a[0] + (b[0] - a[0]) * f);
    const g = Math.round(a[1] + (b[1] - a[1]) * f);
    const bl = Math.round(a[2] + (b[2] - a[2]) * f);
    return `rgb(${r},${g},${bl})`;
  }
  function samplePalette(playerX) {
    const u = clamp((playerX - WORLD_START_X) / WORLD_SPACING, 0, BIOME_PALETTE.length - 1);
    const i0 = Math.floor(u), i1 = Math.min(BIOME_PALETTE.length - 1, i0 + 1);
    const f = u - i0;
    const p0 = BIOME_PALETTE[i0], p1 = BIOME_PALETTE[i1];
    const out = {};
    for (const k in p0) out[k] = lerpHex(p0[k], p1[k], f);
    out.nightAmt = i0 === 9 ? (1 - f) : (i1 === 9 ? f : 0);
    out.snowAmt = i0 === 2 ? (1 - f) : (i1 === 2 ? f : 0);
    out.parkAmt = i0 === 1 ? (1 - f) : (i1 === 1 ? f : 0);
    out.streetAmt = i0 === 3 ? (1 - f) : (i1 === 3 ? f : 0);
    out.sunsetAmt = i0 === 10 ? (1 - f) : (i1 === 10 ? f : 0);
    return out;
  }

  function drawPuffyCloud(ctx, x, y, s, nightAmt) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // Alt gölge
    ctx.fillStyle = nightAmt > 0.45 ? 'rgba(60,76,115,0.34)' : 'rgba(180,205,228,0.45)';
    roundRect(ctx, -42, 0, 84, 15, 8);
    ctx.fill();
    // Parlak Mario bulutu üst katman
    const cg = ctx.createLinearGradient(0, -28, 0, 14);
    if (nightAmt > 0.45) {
      cg.addColorStop(0, 'rgba(128,148,195,0.45)');
      cg.addColorStop(1, 'rgba(72,88,130,0.32)');
    } else {
      cg.addColorStop(0, 'rgba(255,255,255,0.94)');
      cg.addColorStop(1, 'rgba(235,244,252,0.82)');
    }
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(-22, -2, 16, 0, Math.PI * 2);
    ctx.arc(0, -10, 22, 0, Math.PI * 2);
    ctx.arc(23, -1, 15, 0, Math.PI * 2);
    ctx.fill();
    roundRect(ctx, -37, -3, 74, 15, 7);
    ctx.fill();
    ctx.restore();
  }

  // Giriş Haritası Mario 3B Dünya Yardımcıları (Her istasyona özgü küçük 3B konu sembolleri + zengin Mario zemin!)
  function drawMarioHill(ctx, cx, baseY, w, h, colTop, colBot, spotCol) {
    ctx.save();
    const g = ctx.createRadialGradient(cx - w * 0.14, baseY - h * 0.65, w * 0.08, cx, baseY - h * 0.35, Math.max(w, h) * 0.85);
    g.addColorStop(0, colTop);
    g.addColorStop(1, colBot);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.5, baseY);
    ctx.bezierCurveTo(cx - w * 0.46, baseY - h * 1.08, cx + w * 0.46, baseY - h * 1.08, cx + w * 0.5, baseY);
    ctx.closePath();
    ctx.fill();
    // İkonik Mario tepe benekleri (yuvarlak kapsül desenler)
    if (spotCol) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = spotCol;
      [[-0.18, 0.52, 10, 18], [0.12, 0.66, 9, 16], [0.22, 0.34, 11, 18], [-0.04, 0.28, 8, 14]].forEach(([ox, oy, rx, ry]) => {
        ctx.beginPath();
        ctx.ellipse(cx + w * ox, baseY - h * oy, rx, ry, 0.12, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }
    ctx.restore();
  }

  function drawMarioBush(ctx, x, y, s, colA, colB) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    const g = ctx.createRadialGradient(-6, -16, 3, 0, -8, 28);
    g.addColorStop(0, colA); g.addColorStop(1, colB);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(-15, -6, 12, 0, Math.PI * 2);
    ctx.arc(0, -14, 16, 0, Math.PI * 2);
    ctx.arc(15, -6, 12, 0, Math.PI * 2);
    ctx.fill();
    // Küçük çiçek noktaları
    ctx.fillStyle = '#fff5b8';
    ctx.beginPath(); ctx.arc(-9, -8, 2.2, 0, Math.PI * 2); ctx.arc(8, -12, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawMarioPipe(ctx, x, y, h, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // Gövde
    const pg = ctx.createLinearGradient(-15, 0, 15, 0);
    pg.addColorStop(0, '#1e6e32'); pg.addColorStop(0.28, '#52d468'); pg.addColorStop(0.52, '#8ef596');
    pg.addColorStop(0.78, '#289140'); pg.addColorStop(1, '#144a22');
    ctx.fillStyle = pg;
    ctx.fillRect(-13, -h, 26, h);
    ctx.strokeStyle = 'rgba(12,38,18,0.55)'; ctx.lineWidth = 1.4;
    ctx.strokeRect(-13, -h, 26, h);
    // Üst dudak
    const rimG = ctx.createLinearGradient(-18, 0, 18, 0);
    rimG.addColorStop(0, '#1b632d'); rimG.addColorStop(0.26, '#5ee074'); rimG.addColorStop(0.50, '#a6ffa8');
    rimG.addColorStop(0.78, '#258a3c'); rimG.addColorStop(1, '#12401d');
    ctx.fillStyle = rimG;
    roundRect(ctx, -17, -h - 11, 34, 13, 4); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function drawStationLandmark(ctx, lv, idx, sx, ry, t) {
    ctx.save();
    // 3B Mario çim rafı üstünde, durağın hemen arkasında kompakt 3B konu işareti
    ctx.translate(sx, ry - 22);
    const k = lv.key;
    const props = SUBJECT_SPRITES.props;
    const sp = props && props[idx];

    if (sp) {
      // Her 3B prop için dengeli kompakt yükseklik (haritada ferah ve şık durur!)
      const hMap = {
        landscape: 108, portrait: 112, snow: 108, street: 116,
        architecture: 106, macro: 98, waterfall: 106, panning: 104,
        bird: 102, night: 112, hdr: 106, focus_stack: 92
      };
      const targetH = hMap[k] || 104;
      const targetW = targetH * (sp.sw / sp.sh);

      // Çim üzerinde yumuşak 3B temas gölgesi
      ctx.fillStyle = 'rgba(10,22,12,0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 2, targetW * 0.42, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Gece bölümünde (veya akşam sokakta) prop ışık uyumu
      if (k === 'street') {
        // 3B fenerden aşağı süzülen sıcak altın sokak lambası ışığı!
        const cone = ctx.createLinearGradient(0, -targetH * 0.72, 0, 14);
        cone.addColorStop(0, 'rgba(255,222,130,0.44)');
        cone.addColorStop(1, 'rgba(255,196,90,0)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(-10, -targetH * 0.72);
        ctx.lineTo(10, -targetH * 0.72);
        ctx.lineTo(44, 14);
        ctx.lineTo(-44, 14);
        ctx.closePath();
        ctx.fill();
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sp.canvas, sp.sx, sp.sy, sp.sw, sp.sh, -targetW * 0.5, -targetH + 4, targetW, targetH);

      // Canlı küçük konu animasyonları (3B Sokak fener parlaması, 3B Makro arısı, 3B Uçan mavi kuş, 3B Gece ışık yayı!)
      if (k === 'street') {
        const lg = ctx.createRadialGradient(0, -targetH * 0.75, 2, 0, -targetH * 0.75, 28);
        lg.addColorStop(0, 'rgba(255,244,185,0.72)');
        lg.addColorStop(1, 'rgba(255,200,90,0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(0, -targetH * 0.75, 28, 0, Math.PI * 2); ctx.fill();
      } else if (k === 'macro') {
        const beeSp = SUBJECT_SPRITES.beeWings;
        const bx = targetW * 0.44 + Math.sin(t * 4.6) * 6;
        const by = -targetH * 0.74 + Math.cos(t * 5.4) * 5;
        if (beeSp) {
          ctx.save(); ctx.translate(bx, by); ctx.scale(-1, 1);
          ctx.drawImage(beeSp.canvas, 0, 0, beeSp.sw, beeSp.sh, -23, -23, 46, 46);
          ctx.restore();
        }
      } else if (k === 'bird') {
        const bFrames = SUBJECT_SPRITES.birdFrames;
        const bSeq = [0, 1, 2, 3, 2, 1];
        const bsp = bFrames && bFrames[bSeq[Math.floor(t * 9) % bSeq.length]];
        const bx = Math.sin(t * 1.9) * 28;
        const by = -targetH - 18 + Math.cos(t * 3.1) * 7;
        if (bsp) {
          ctx.save(); ctx.translate(bx, by);
          ctx.drawImage(bsp.canvas, 0, 0, bsp.sw, bsp.sh, -26, -26, 52, 52);
          ctx.restore();
        }
      } else if (k === 'night') {
        ctx.save();
        ctx.lineWidth = 2.6; ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(255,88,76,0.90)';
        ctx.beginPath(); ctx.moveTo(-46, 2); ctx.quadraticCurveTo(0, -10, 48, 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,232,155,0.92)';
        ctx.beginPath(); ctx.moveTo(-46, -2); ctx.quadraticCurveTo(0, -14, 48, -2); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    // Yedek basit görünüm (3B prop görseli yüklenene kadar milisaniyelik geçiş)
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(0, -30, 18, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawOverworld(ctx, W, H, state, t) {
    const pal = samplePalette(state.playerX);
    const camX = state.playerX - W * 0.36;
    const owImg = SUBJECT_SPRITES.overworldBg;

    // 1. GERÇEK 3B MARIO DÜNYASI PANORAMİK ARKA PLAN + ZEMİN (İki katmanlı kesintisiz ayna-paralaks!)
    // Üst katman (gökyüzü, 3B kabarık bulutlar, benekli Mario tepeleri, ağaçlar): 0.34x paralaks
    // Alt katman (3B çim rafı + dalgalı çim kenarı + 3B taş/tuğla blok duvarı): 1.00x yürüyüş hızına birebir kilitli!
    if (owImg && owImg.complete && owImg.naturalWidth > 0) {
      const iw = owImg.naturalWidth;
      const ih = owImg.naturalHeight;
      const tileW = Math.round(H * (iw / ih)); // H=540 -> 810 px pürüzsüz karo
      const splitSrcY = Math.round(ih * 0.645);
      const splitDstY = Math.round(H * 0.645);

      const drawTiledBand = (scrollX, sy, sh, dy, dh) => {
        const startTile = Math.floor(scrollX / tileW) - 1;
        const endTile = Math.ceil((scrollX + W) / tileW) + 1;
        for (let k = startTile; k <= endTile; k++) {
          const dx = Math.round(k * tileW - scrollX);
          ctx.save();
          if ((k & 1) !== 0) {
            // Çift/tek karolarda yatay aynalama -> 3600 px boyunca SIFIR ek yeri!
            ctx.translate(dx + tileW, dy);
            ctx.scale(-1, 1);
            ctx.drawImage(owImg, 0, sy, iw, sh, 0, 0, tileW + 1, dh);
          } else {
            ctx.drawImage(owImg, 0, sy, iw, sh, dx, dy, tileW + 1, dh);
          }
          ctx.restore();
        }
      };

      // A) Üst 3B Mario Gökyüzü, Bulutlar & Benekli Tepeler (yumuşak paralaks)
      drawTiledBand(camX * 0.34, 0, splitSrcY, 0, splitDstY + 2);
      // B) Alt 3B Mario Çim Rafı & Taş/Tuğla Yeraltı Blokları (yürüyüşle birebir kayar!)
      drawTiledBand(camX, splitSrcY, ih - splitSrcY, splitDstY, H - splitDstY);
    } else {
      // Yedek gradyan (overworld-bg.jpg yüklenene kadar)
      const skyG = ctx.createLinearGradient(0, 0, 0, H);
      skyG.addColorStop(0, pal.skyT); skyG.addColorStop(1, pal.skyB);
      ctx.fillStyle = skyG; ctx.fillRect(0, 0, W, H);
    }

    // 2. BİYOMLARA GÖRE CANLI 3B ATMOSFER TONLAMASI (Gece kararır + yıldızlar/ay çıkar; Gün batımı kızarır; Kar soğur!)
    if (pal.nightAmt > 0.04) {
      // Geceye geçerken tüm 3B Mario dünyası yıldızlı gece mavisine bürünür!
      ctx.save();
      const nSky = ctx.createLinearGradient(0, 0, 0, H);
      nSky.addColorStop(0, `rgba(7,12,34,${(0.84 * pal.nightAmt).toFixed(3)})`);
      nSky.addColorStop(0.62, `rgba(14,22,52,${(0.68 * pal.nightAmt).toFixed(3)})`);
      nSky.addColorStop(1, `rgba(8,11,24,${(0.62 * pal.nightAmt).toFixed(3)})`);
      ctx.fillStyle = nSky;
      ctx.fillRect(0, 0, W, H);

      // Parıldayan gece yıldızları & dolunay
      for (let i = 0; i < 52; i++) {
        const sx = ((i * 157) % W);
        const sy = ((i * 67) % (H * 0.44)) + 14;
        const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 2.3 + i));
        ctx.fillStyle = `rgba(255,248,215,${(pal.nightAmt * tw).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(sx, sy, (i % 3 === 0 ? 1.9 : 1.15), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = pal.nightAmt;
      const mg = ctx.createRadialGradient(W * 0.80, H * 0.17, 6, W * 0.80, H * 0.17, 54);
      mg.addColorStop(0, 'rgba(255,248,212,0.96)'); mg.addColorStop(0.42, 'rgba(255,232,165,0.34)'); mg.addColorStop(1, 'rgba(255,220,140,0)');
      ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(W * 0.80, H * 0.17, 54, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff9dc'; ctx.beginPath(); ctx.arc(W * 0.80, H * 0.17, 17, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    if (pal.sunsetAmt > 0.04) {
      ctx.save();
      const sG = ctx.createLinearGradient(0, 0, 0, H * 0.72);
      sG.addColorStop(0, `rgba(68,28,72,${(0.46 * pal.sunsetAmt).toFixed(3)})`);
      sG.addColorStop(0.6, `rgba(240,118,52,${(0.38 * pal.sunsetAmt).toFixed(3)})`);
      sG.addColorStop(1, `rgba(255,165,78,${(0.18 * pal.sunsetAmt).toFixed(3)})`);
      ctx.fillStyle = sG;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (pal.streetAmt > 0.04) {
      ctx.save();
      const stG = ctx.createLinearGradient(0, 0, 0, H);
      stG.addColorStop(0, `rgba(34,26,64,${(0.52 * pal.streetAmt).toFixed(3)})`);
      stG.addColorStop(0.6, `rgba(180,104,68,${(0.24 * pal.streetAmt).toFixed(3)})`);
      stG.addColorStop(1, `rgba(20,16,32,${(0.30 * pal.streetAmt).toFixed(3)})`);
      ctx.fillStyle = stG;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (pal.snowAmt > 0.04) {
      ctx.save();
      ctx.fillStyle = `rgba(220,238,255,${(0.28 * pal.snowAmt).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (pal.parkAmt > 0.04) {
      ctx.save();
      ctx.fillStyle = `rgba(255,214,158,${(0.14 * pal.parkAmt).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    // 3. HER İSTASYONDA KOMPAKT 3B MARIO KONU İŞARETLERİ (12 gerçek 3B prop!)
    for (let idx = 0; idx < LEVELS.length; idx++) {
      const wx = stationX(idx);
      const sx = wx - camX;
      if (sx > -160 && sx < W + 160) {
        drawStationLandmark(ctx, LEVELS[idx], idx, sx, getRoadY(wx, H), t);
      }
    }

    // 3. KIVRIMLI SUPER MARIO TARZI MACERA YOLU (3B gölgeli patika + ışıklı taş adımları)
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(10,10,12,0.52)';
    ctx.lineWidth = 36;
    ctx.beginPath();
    for (let sx = -20; sx <= W + 40; sx += 14) {
      const y = getRoadY(sx + camX, H) + 5;
      if (sx === -20) ctx.moveTo(sx, y); else ctx.lineTo(sx, y);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(72,52,32,0.78)';
    ctx.lineWidth = 30;
    ctx.beginPath();
    for (let sx = -20; sx <= W + 40; sx += 14) {
      const y = getRoadY(sx + camX, H);
      if (sx === -20) ctx.moveTo(sx, y); else ctx.lineTo(sx, y);
    }
    ctx.stroke();

    ctx.strokeStyle = pal.road;
    ctx.lineWidth = 22;
    ctx.beginPath();
    for (let sx = -20; sx <= W + 40; sx += 14) {
      const y = getRoadY(sx + camX, H);
      if (sx === -20) ctx.moveTo(sx, y); else ctx.lineTo(sx, y);
    }
    ctx.stroke();
    ctx.restore();

    // Bölümler arası ışıklı altın adım taşları
    for (let idx = 0; idx < LEVELS.length - 1; idx++) {
      const xA = stationX(idx), xB = stationX(idx + 1);
      const segUnlocked = state.freeMode || (idx + 1) <= state.maxUnlocked;
      const dots = 7;
      for (let d = 1; d < dots; d++) {
        const wx = xA + ((xB - xA) * d) / dots;
        const sx = wx - camX;
        if (sx < -20 || sx > W + 20) continue;
        const ry = getRoadY(wx, H);
        const pulse = segUnlocked ? (0.72 + 0.28 * Math.sin(t * 4.2 - d * 0.7)) : 0.38;
        ctx.fillStyle = segUnlocked ? `rgba(255,214,112,${pulse})` : 'rgba(90,86,80,0.45)';
        ctx.beginPath();
        ctx.ellipse(sx, ry, segUnlocked ? 5.2 : 3.6, segUnlocked ? 3.0 : 2.1, 0, 0, Math.PI * 2);
        ctx.fill();
        if (segUnlocked) {
          ctx.fillStyle = 'rgba(255,250,224,0.88)';
          ctx.beginPath(); ctx.ellipse(sx - 1, ry - 1, 2.1, 1.1, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // 4. ŞIK 3B MARIO SEVİYE DURAĞI DİSKLERİ & CAM PİL KARTLARI (Tamamlanınca yeşil ✓ tik işareti!)
    LEVELS.forEach((lv, idx) => {
      const wx = stationX(idx);
      const sx = wx - camX;
      if (sx < -150 || sx > W + 150) return;
      const ry = getRoadY(wx, H);
      const unlocked = state.freeMode || idx <= state.maxUnlocked;
      const done = (state.stars[lv.id] || 0) > 0;
      const isNear = Math.abs(state.playerX - wx) <= 36;
      const isCur = idx === state.curIdx;

      ctx.save();
      ctx.translate(sx, ry);

      // Aktif istasyon etrafında yayılan altın halka
      if (isNear && unlocked) {
        const rp = (t * 1.15) % 1;
        ctx.strokeStyle = `rgba(255,222,126,${(1 - rp) * 0.88})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, 1, 29 + rp * 24, 11.5 + rp * 9.5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 3B Disk Ped Gölgesi & Silindiri
      ctx.fillStyle = 'rgba(0,0,0,0.44)';
      ctx.beginPath(); ctx.ellipse(0, 8, 28, 11, 0, 0, Math.PI * 2); ctx.fill();

      const sideCol = !unlocked ? '#363b3e' : (done ? '#226b44' : (isCur ? '#b57b24' : '#8a6432'));
      const topColA = !unlocked ? '#596066' : (done ? '#8cf0b2' : (isCur ? '#ffeba8' : '#f2d491'));
      const topColB = !unlocked ? '#3e444a' : (done ? '#35a365' : (isCur ? '#d69736' : '#bd8a3c'));
      ctx.fillStyle = sideCol;
      ctx.beginPath(); ctx.ellipse(0, 5, 25, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(-25, -1, 50, 6);

      const pg = ctx.createRadialGradient(-7, -5, 2, 0, 0, 26);
      pg.addColorStop(0, topColA); pg.addColorStop(1, topColB);
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.ellipse(0, -1, 25, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = unlocked ? 'rgba(255,252,235,0.82)' : 'rgba(180,185,190,0.28)';
      ctx.lineWidth = 1.6; ctx.stroke();

      // Ped ortası: Tamamlandıysa ✓, açıksa bölüm numarası, kilitliyse 🔒
      ctx.textAlign = 'center';
      ctx.font = done ? '900 13px system-ui,sans-serif' : '800 11px ui-monospace,monospace';
      ctx.fillStyle = done ? '#0d2b1a' : (unlocked ? '#1b160d' : '#b7bec4');
      ctx.fillText(done ? '✓' : (unlocked ? String(lv.id).padStart(2, '0') : '🔒'), 0, done ? 3.5 : 2.5);

      // ŞIK CAM PİL TABELA (Pedin hemen altında — 3 yıldız yerine sade tik ✓ rozeti!)
      const pw = 122, ph = 32;
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      roundRect(ctx, -pw / 2 + 1, 20, pw, ph, 16); ctx.fill();

      const cardG = ctx.createLinearGradient(0, 17, 0, 17 + ph);
      if (isNear && unlocked) {
        cardG.addColorStop(0, 'rgba(58,46,24,0.95)'); cardG.addColorStop(1, 'rgba(28,22,12,0.95)');
      } else if (done) {
        cardG.addColorStop(0, 'rgba(22,48,34,0.92)'); cardG.addColorStop(1, 'rgba(14,28,20,0.92)');
      } else if (unlocked) {
        cardG.addColorStop(0, 'rgba(28,33,30,0.90)'); cardG.addColorStop(1, 'rgba(16,19,17,0.90)');
      } else {
        cardG.addColorStop(0, 'rgba(24,26,28,0.82)'); cardG.addColorStop(1, 'rgba(15,17,19,0.82)');
      }
      ctx.fillStyle = cardG;
      ctx.strokeStyle = (isNear && unlocked) ? '#ffd980' : (done ? '#6ee09a' : (unlocked ? 'rgba(232,194,136,0.45)' : 'rgba(255,255,255,0.12)'));
      ctx.lineWidth = (isNear && unlocked) ? 2 : 1.3;
      roundRect(ctx, -pw / 2, 17, pw, ph, 16);
      ctx.fill(); ctx.stroke();

      // Kart metni: sol numara/tik + bölüm adı
      ctx.textAlign = 'center';
      ctx.font = '700 12px system-ui,-apple-system,sans-serif';
      ctx.fillStyle = unlocked ? '#fcf8f0' : '#858b90';
      const labelTxt = done
        ? `✓ ${lv.short}`
        : (unlocked ? `${String(lv.id).padStart(2, '0')} · ${lv.short}` : `🔒 ${lv.short}`);
      if (done) {
        // Yeşil tik + beyaz isim vurgusu
        ctx.fillStyle = '#7bf0a8';
      }
      ctx.fillText(labelTxt, 0, 37);

      ctx.restore();
    });

    // 5. BİYOMA ÖZEL CANLI ATMOSFER PARÇACIKLARI (Kar, Yapraklar, Altın Işık)
    if (pal.snowAmt > 0.15) {
      ctx.fillStyle = `rgba(255,255,255,${0.88 * pal.snowAmt})`;
      for (let i = 0; i < 52; i++) {
        const fx = ((i * 97 + t * (26 + (i % 4) * 9) + Math.sin(t * 1.6 + i) * 16) % W + W) % W;
        const fy = ((i * 61 + t * (42 + (i % 3) * 14)) % H);
        ctx.beginPath(); ctx.arc(fx, fy, 1.5 + (i % 3) * 0.85, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (pal.parkAmt > 0.15) {
      for (let i = 0; i < 18; i++) {
        const px = ((i * 131 + t * (24 + (i % 3) * 8)) % (W + 40)) - 20;
        const py = ((i * 73 + t * 20 + Math.sin(t * 2.2 + i) * 18) % (H * 0.82));
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(t * 1.8 + i);
        ctx.fillStyle = i % 2 === 0
          ? `rgba(255,190,206,${0.72 * pal.parkAmt})`
          : `rgba(255,224,148,${0.52 * pal.parkAmt})`;
        ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 2.3, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    // 11. 3B GÖLGELİ FOTOĞRAFÇI KARAKTERİ (Eğri yol üstünde yürür, sırtında fotoğraf çantası + tripod!)
    const px = state.playerX - camX;
    const roadPy = getRoadY(state.playerX, H);
    const jumpY = state.jumpY || 0;
    const isMoving = Boolean(state.isMoving);
    drawPhotographer(ctx, px, roadPy - 2, state.walkPhase, state.facing, state.raisingCam, t, jumpY, isMoving);

    // 12. YAKIN İSTASYON ÜSTÜNDE YÜZEN "MAKİNEYİ KALDIR" ÇAĞRI BALONU (Karakterin başının üstünde, temiz boşlukla!)
    const nearWx = stationX(state.curIdx);
    const nearUnlocked = state.freeMode || state.curIdx <= state.maxUnlocked;
    if (Math.abs(state.playerX - nearWx) <= 36 && nearUnlocked && state.raisingCam < 0.15) {
      const bx = nearWx - camX;
      const bob = Math.sin(t * 5.2) * 4.5;
      const by = Math.max(76, roadPy - 142 - jumpY * 0.4 + bob);
      ctx.save();
      ctx.translate(bx, by);
      // Altın parlak kapsül
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      roundRect(ctx, -74, -12, 148, 28, 14); ctx.fill();
      const bg = ctx.createLinearGradient(0, -14, 0, 14);
      bg.addColorStop(0, '#ffe69e'); bg.addColorStop(1, '#d9a44c');
      ctx.fillStyle = bg;
      roundRect(ctx, -74, -14, 148, 28, 14); ctx.fill();
      ctx.strokeStyle = '#fff7db'; ctx.lineWidth = 1.4; ctx.stroke();
      // Küçük aşağı ok ucu
      ctx.fillStyle = '#d9a44c';
      ctx.beginPath(); ctx.moveTo(-6, 13); ctx.lineTo(6, 13); ctx.lineTo(0, 20); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#18140c';
      ctx.textAlign = 'center';
      ctx.font = '800 11.5px system-ui,-apple-system,sans-serif';
      ctx.fillText('📷 Makineyi Kaldır', 0, 4);
      ctx.restore();
    }

    // 13. KUTLAMA PARILTI PARÇACIKLARI (Yeni seviye açılışı / varış zıplaması)
    if (state.sparkleT && state.sparkleT > 0) {
      const p = 1 - clamp(state.sparkleT, 0, 1);
      ctx.save();
      ctx.translate(px, roadPy - 42 - jumpY);
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + p * 0.6;
        const rad = 18 + p * 68;
        const sx = Math.cos(ang) * rad;
        const sy = Math.sin(ang) * rad - p * 18;
        ctx.globalAlpha = (1 - p) * 0.95;
        ctx.fillStyle = i % 2 === 0 ? '#ffe078' : '#8df2b5';
        ctx.beginPath();
        ctx.arc(sx, sy, (1 - p) * 4.2 + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 14. MARIO TARZI SEVİYE AÇILIŞ ŞERİDİ (Üstte zarif giriş banner'ı — yolu ve yazıları asla kapatmaz)
    if (state.bannerTimer && state.bannerTimer > 0) {
      const lv = LEVELS[state.curIdx];
      const dur = 2.6;
      const elapsed = dur - state.bannerTimer;
      const inF = clamp(elapsed / 0.35, 0, 1);
      const outF = clamp(state.bannerTimer / 0.45, 0, 1);
      const alpha = Math.min(inF, outF);
      const slideY = (1 - inF) * -28;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(W / 2, 16 + slideY);
      const bw = 370, bh = 52;
      ctx.fillStyle = 'rgba(15,18,16,0.88)';
      ctx.strokeStyle = lv.accent || '#e8c288';
      ctx.lineWidth = 1.8;
      roundRect(ctx, -bw / 2, 0, bw, bh, 14);
      ctx.fill(); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = '700 10.5px ui-monospace,monospace';
      ctx.fillStyle = lv.accent || '#e8c288';
      ctx.fillText(`✦  ${lv.badge}  ✦`, 0, 18);
      ctx.font = '700 18px Georgia,serif';
      ctx.fillStyle = '#faf6ee';
      ctx.fillText(lv.name, 0, 41);
      ctx.restore();
    }
  }

  // 12 BÖLÜMÜN HER BİRİNE ÖZEL CANLI 2.5D MİNYATÜR DİORAMA
  function drawStationProp(ctx, key, t, unlocked) {
    ctx.save();
    ctx.globalAlpha = unlocked ? 0.96 : 0.42;
    if (key === 'landscape') {
      // İkiz çam ağacı + dönen ahşap yel değirmeni + kır çiçekleri
      drawPine(ctx, -54, 0, 0.95, '#1f5e39', '#38854d');
      drawPine(ctx, 56, 2, 0.85, '#194d2f', '#2e7343');
      // Minik ahşap değirmen
      ctx.fillStyle = '#85583a';
      ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(24, -46); ctx.lineTo(42, -46); ctx.lineTo(48, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#b5493a';
      ctx.beginPath(); ctx.moveTo(20, -45); ctx.lineTo(33, -62); ctx.lineTo(46, -45); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(33, -44); ctx.rotate(t * 1.1);
      ctx.strokeStyle = '#f5e7ca'; ctx.lineWidth = 2.6;
      for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -24); ctx.stroke(); }
      ctx.restore();
    } else if (key === 'portrait') {
      // Çiçek açmış sakura / park ağacı + ahşap park bankı + poz veren portre silüeti + altın bokeh
      ctx.fillStyle = '#5c3b28';
      ctx.fillRect(-52, -52, 10, 52);
      const blossoms = [[-48, -68, 26, '#f29eb4'], [-66, -54, 20, '#f7b7c8'], [-30, -56, 21, '#e87e9b'], [-46, -80, 18, '#ffd1dc']];
      blossoms.forEach(([bx, by, r, col]) => {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(bx + Math.sin(t * 1.4 + bx) * 1.8, by, r, 0, Math.PI * 2); ctx.fill();
      });
      // Park bankı
      ctx.fillStyle = '#7d4e2d';
      ctx.fillRect(22, -16, 44, 5); ctx.fillRect(22, -25, 44, 4);
      ctx.fillStyle = '#2a2e2c';
      ctx.fillRect(26, -16, 3, 16); ctx.fillRect(59, -16, 3, 16);
      // Yüzen yumuşak altın bokeh küreleri
      for (let b = 0; b < 4; b++) {
        ctx.fillStyle = 'rgba(255,230,150,0.28)';
        ctx.beginPath(); ctx.arc(28 + b * 14, -52 - (b % 2) * 16 + Math.sin(t * 2 + b) * 4, 7 + (b % 2) * 3, 0, Math.PI * 2); ctx.fill();
      }
    } else if (key === 'snow') {
      // Karlı çamlar + sıcak ışıklı ahşap dağ evi + tüten baca
      drawPine(ctx, -56, 0, 0.95, '#3b5b73', '#eef7ff');
      // Dağ evi (Chalet)
      ctx.fillStyle = '#6e4930'; ctx.fillRect(18, -40, 48, 40);
      ctx.fillStyle = '#ffcf70'; ctx.fillRect(27, -28, 12, 12); ctx.fillRect(46, -28, 12, 12);
      ctx.fillStyle = '#eaf5ff';
      ctx.beginPath(); ctx.moveTo(10, -38); ctx.lineTo(42, -66); ctx.lineTo(74, -38); ctx.closePath(); ctx.fill();
      // Baca dumanı
      for (let s = 0; s < 3; s++) {
        const sy = -68 - ((t * 18 + s * 16) % 36);
        ctx.fillStyle = `rgba(255,255,255,${0.55 - ((sy + 68) / -42) * 0.4})`;
        ctx.beginPath(); ctx.arc(54 + Math.sin(t * 2 + s) * 4, sy, 5 + s * 1.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (key === 'street') {
      // Sıcak eski şehir binaları + parlayan sokak feneri + çapraz altın güneş hüzmesi
      ctx.fillStyle = '#8c4f3b'; ctx.fillRect(-62, -74, 38, 74);
      ctx.fillStyle = '#c4864b'; ctx.fillRect(22, -64, 42, 64);
      ctx.fillStyle = '#ffd580';
      ctx.fillRect(-52, -56, 9, 13); ctx.fillRect(-38, -56, 9, 13);
      ctx.fillRect(31, -48, 9, 13); ctx.fillRect(46, -48, 9, 13);
      // Çapraz güneş hüzmesi
      ctx.fillStyle = 'rgba(255,214,125,0.22)';
      ctx.beginPath(); ctx.moveTo(-18, -96); ctx.lineTo(14, -96); ctx.lineTo(36, 0); ctx.lineTo(-10, 0); ctx.closePath(); ctx.fill();
      // Sokak feneri
      ctx.strokeStyle = '#202426'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(16, -54); ctx.lineTo(8, -54); ctx.stroke();
      ctx.fillStyle = '#ffe599'; ctx.beginPath(); ctx.arc(8, -50, 5, 0, Math.PI * 2); ctx.fill();
    } else if (key === 'architecture') {
      // Tarihi taş kemerli cephe + kubbe + sütunlar
      ctx.fillStyle = '#b59d7e'; ctx.fillRect(-52, -62, 104, 62);
      ctx.fillStyle = '#8f795e';
      ctx.beginPath(); ctx.arc(0, -62, 28, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#383029';
      [-28, 0, 28].forEach(ax => {
        ctx.beginPath(); ctx.arc(ax, -22, 10, Math.PI, 0); ctx.lineTo(ax + 10, 0); ctx.lineTo(ax - 10, 0); ctx.closePath(); ctx.fill();
      });
    } else if (key === 'macro') {
      // Dev kır çiçekleri + 8 çizen canlı altın arı!
      ctx.strokeStyle = '#2f7a38'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-42, 0); ctx.quadraticCurveTo(-48, -28, -38, -52); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(42, 0); ctx.quadraticCurveTo(48, -24, 38, -46); ctx.stroke();
      // Dev gelincik & papatya
      ctx.fillStyle = '#eb4d42';
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(-38 + Math.cos(a) * 10, -56 + Math.sin(a) * 10, 8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#291e1a'; ctx.beginPath(); ctx.arc(-38, -56, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff5d6';
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(38 + Math.cos(a) * 9, -48 + Math.sin(a) * 9, 6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#f2b830'; ctx.beginPath(); ctx.arc(38, -48, 6, 0, Math.PI * 2); ctx.fill();
      // Vızıldayan arı
      const bx = Math.sin(t * 2.6) * 34, by = -68 + Math.sin(t * 5.2) * 10;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.ellipse(bx - 2, by - 5, 5, 3, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f5c236'; ctx.beginPath(); ctx.ellipse(bx, by, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1b1a18'; ctx.fillRect(bx - 1, by - 3.5, 2, 7);
    } else if (key === 'waterfall') {
      // Kayalık uçurum + çok şeritli akan canlı şelale + köpük buharı
      ctx.fillStyle = '#405452';
      ctx.beginPath(); ctx.moveTo(-64, 0); ctx.lineTo(-56, -86); ctx.lineTo(62, -82); ctx.lineTo(68, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#538a60'; ctx.fillRect(-56, -88, 118, 10);
      // Şelale su şeridi
      const wg = ctx.createLinearGradient(0, -82, 0, 0);
      wg.addColorStop(0, '#c2f7f5'); wg.addColorStop(1, '#5ec4cc');
      ctx.fillStyle = wg; ctx.fillRect(-16, -80, 34, 80);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 6; i++) {
        const wy = -78 + ((t * 110 + i * 16) % 74);
        ctx.fillRect(-12 + (i % 4) * 8, wy, 3.5, 13);
      }
      // Köpük bulutları
      for (let m = 0; m < 4; m++) {
        ctx.fillStyle = 'rgba(230,252,255,0.55)';
        ctx.beginPath(); ctx.arc(-18 + m * 12, -2 + Math.sin(t * 5 + m) * 3, 9, 0, Math.PI * 2); ctx.fill();
      }
    } else if (key === 'panning') {
      // Şehir bulvarı + trafik levhası + hızla geçen minyatür kırmızı bisikletli!
      ctx.fillStyle = '#4c5763'; ctx.fillRect(-58, -56, 32, 56); ctx.fillRect(28, -66, 36, 66);
      const bx = -58 + ((t * 95) % 124);
      ctx.strokeStyle = 'rgba(255,220,160,0.45)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(bx - 24, -14); ctx.lineTo(bx - 8, -14); ctx.stroke();
      ctx.strokeStyle = '#ff5e52'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(bx - 6, -7, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(bx + 8, -7, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx - 6, -7); ctx.lineTo(bx + 1, -17); ctx.lineTo(bx + 8, -7); ctx.stroke();
      ctx.fillStyle = '#ffe0b8'; ctx.beginPath(); ctx.arc(bx + 2, -22, 4, 0, Math.PI * 2); ctx.fill();
    } else if (key === 'bird') {
      // Yüksek uçurum kayası + süzülen iki atmaca
      ctx.fillStyle = '#524941';
      ctx.beginPath(); ctx.moveTo(-64, 0); ctx.lineTo(-42, -52); ctx.lineTo(-10, -44); ctx.lineTo(4, 0); ctx.closePath(); ctx.fill();
      for (let b = 0; b < 2; b++) {
        const bx = -12 + b * 44 + Math.sin(t * (1.8 + b * 0.4) + b) * 26;
        const by = -86 - b * 14 + Math.cos(t * 2.5 + b) * 8;
        const flap = Math.sin(t * 9 + b * 2) * 7;
        ctx.strokeStyle = '#182433'; ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(bx - 14, by + flap); ctx.quadraticCurveTo(bx - 5, by - 7, bx, by);
        ctx.quadraticCurveTo(bx + 5, by - 7, bx + 14, by + flap);
        ctx.stroke();
      }
    } else if (key === 'night') {
      // Gece gökdelenleri + ışıklı pencereler + köprü ışık izleri
      const blds = [[-60, 78, 22], [-34, 56, 20], [18, 86, 24], [46, 62, 20]];
      blds.forEach(([bx, bh, bw], idx) => {
        ctx.fillStyle = '#1a233d'; ctx.fillRect(bx, -bh, bw, bh);
        ctx.fillStyle = '#ffd573';
        for (let wy = -bh + 8; wy < -10; wy += 12) {
          for (let wx = bx + 4; wx < bx + bw - 5; wx += 7) {
            if (((wx + wy + idx) & 3) !== 0) ctx.fillRect(wx, wy, 4, 5);
          }
        }
      });
      // Kırmızı-altın ışık izleri
      ctx.strokeStyle = '#ff6b57'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-58, -6); ctx.lineTo(62, -6); ctx.stroke();
      ctx.strokeStyle = '#ffde8a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-58, -11); ctx.lineTo(62, -11); ctx.stroke();
    } else if (key === 'hdr') {
      // Kanyon doğal taş kemeri + içinden parlayan kızıl gün batımı
      ctx.fillStyle = '#6e3425';
      ctx.beginPath();
      ctx.moveTo(-64, 0); ctx.lineTo(-54, -76); ctx.quadraticCurveTo(0, -104, 54, -76); ctx.lineTo(64, 0);
      ctx.lineTo(30, 0); ctx.arc(0, -18, 30, 0, Math.PI, true); ctx.lineTo(-30, 0);
      ctx.closePath(); ctx.fill();
      const sg = ctx.createRadialGradient(0, -34, 4, 0, -34, 28);
      sg.addColorStop(0, '#fff3bf'); sg.addColorStop(0.5, 'rgba(255,152,74,0.75)'); sg.addColorStop(1, 'rgba(255,112,56,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, -34, 28, 0, Math.PI * 2); ctx.fill();
    } else if (key === 'focus_stack') {
      // Final zirvesi + ahşap dağ kulübesi + dalgalanan altın zafer bayrağı!
      ctx.fillStyle = '#486a87';
      ctx.beginPath(); ctx.moveTo(-62, 0); ctx.lineTo(-18, -88); ctx.lineTo(28, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f2f7fc';
      ctx.beginPath(); ctx.moveTo(-18, -88); ctx.lineTo(-32, -62); ctx.lineTo(-18, -68); ctx.lineTo(-4, -62); ctx.closePath(); ctx.fill();
      // Final altın bayrağı
      ctx.strokeStyle = '#e8c288'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-18, -88); ctx.lineTo(-18, -114); ctx.stroke();
      ctx.fillStyle = '#ffcf59';
      ctx.beginPath();
      ctx.moveTo(-17, -114);
      ctx.lineTo(6, -108 + Math.sin(t * 6) * 2.5);
      ctx.lineTo(-17, -100);
      ctx.closePath(); ctx.fill();
      // Küçük kulübe + kırmızı gelincik
      ctx.fillStyle = '#7a4d30'; ctx.fillRect(26, -26, 26, 26);
      ctx.fillStyle = '#a83c32'; ctx.beginPath(); ctx.moveTo(22, -26); ctx.lineTo(39, -40); ctx.lineTo(56, -26); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff5247'; ctx.beginPath(); ctx.arc(-48, -12, 6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawPine(ctx, x, y, s, darkCol, lightCol) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = '#523824'; ctx.fillRect(-4, -14, 8, 14);
    for (let tier = 0; tier < 3; tier++) {
      const ty = -14 - tier * 18, w = 22 - tier * 4, h = 26 - tier * 2;
      ctx.fillStyle = darkCol;
      ctx.beginPath(); ctx.moveTo(0, ty - h); ctx.lineTo(-w, ty); ctx.lineTo(w, ty); ctx.closePath(); ctx.fill();
      ctx.fillStyle = lightCol;
      ctx.beginPath(); ctx.moveTo(0, ty - h); ctx.lineTo(0, ty); ctx.lineTo(w, ty); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  // =========================================================================
  // 3B GÖLGELİ FOTOĞRAFÇI KARAKTERİ (SIRT ÇANTASI + TRİPOD + MARIO CANLILIĞI)
  // =========================================================================
  function drawPhotographer(ctx, x, y, walkPhase, facing, raising, t, jumpY, isMoving) {
    ctx.save();
    ctx.translate(x, y);

    const jY = jumpY || 0;
    const stride = isMoving ? Math.sin(walkPhase) * 10.5 : 0;
    const bounce = isMoving ? Math.abs(Math.cos(walkPhase)) * 3.8 : Math.sin(t * 2.6) * 1.1;
    const bobY = -bounce - jY;

    // 1. Dinamik Zemin Gölgesi (Zıpladıkça küçülür ve yumuşar — gerçek 3B derinlik hissi!)
    const shScale = clamp(1 - jY / 90, 0.48, 1);
    ctx.fillStyle = `rgba(0,0,0,${0.44 * shScale})`;
    ctx.beginPath(); ctx.ellipse(0, 2, 22 * shScale, 6.2 * shScale, 0, 0, Math.PI * 2); ctx.fill();

    // 2. Yürürken ayak arkasından çıkan neşeli toz bulutları
    if (isMoving && jY < 2) {
      for (let d = 0; d < 2; d++) {
        const dp = ((walkPhase * 0.45 + d * 0.5) % 1);
        ctx.fillStyle = `rgba(245,236,214,${(1 - dp) * 0.52})`;
        ctx.beginPath();
        ctx.arc(-facing * (12 + dp * 22), -2 - dp * 9, 2.5 + dp * 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.scale(facing, 1);
    const raise = clamp(raising, 0, 1);

    // 3B MARIO-UYGAR 4-KARELİ GERÇEK YÜRÜYÜŞ DÖNGÜSÜ:
    // Dururken -> idle (ayaklar yan yana), Yürürken -> Sağ Adım -> Geçiş -> Sol Adım -> Geçiş, Çekimde -> shoot!
    const cycle = [HERO_SPRITES.walkR, HERO_SPRITES.idle, HERO_SPRITES.walkL, HERO_SPRITES.idle];
    const stepIdx = ((Math.floor(walkPhase * 1.15) % 4) + 4) % 4;
    const activeHero = raise > 0.18
      ? (HERO_SPRITES.shoot || HERO_SPRITES.idle)
      : (isMoving
          ? (cycle[stepIdx] || HERO_SPRITES.idle || HERO_SPRITES.walkR)
          : (HERO_SPRITES.idle || HERO_SPRITES.walkR));

    if (activeHero) {
      // Gerçek yürüyüş biyomekaniği: Geçiş karesinde (stepIdx 1 ve 3) baş hafif yükselir, geniş adımda (0 ve 2) alçalır!
      const isPassing = isMoving && (stepIdx === 1 || stepIdx === 3);
      const strideBob = isMoving ? (isPassing ? 4.5 : 0) : Math.sin(t * 2.4) * 1.0;
      const lean = isMoving ? (isPassing ? 0.015 : 0.032) : 0;
      const breath = isMoving ? 1 : (1 + Math.sin(t * 2.4) * 0.012);
      const size = 128;
      const footOffset = size * (activeHero.footY || 0.96);
      ctx.save();
      ctx.translate(0, -jY - strideBob);
      ctx.rotate(lean);
      ctx.scale(1 / Math.sqrt(breath), breath);
      // Makineyi kaldırırken altın görüş konisi (objektifin önünden)
      if (raise > 0.25) {
        const lensX = size * 0.34;
        const lensY = -size * 0.66;
        const cg = ctx.createLinearGradient(lensX, lensY, lensX + 125, lensY);
        cg.addColorStop(0, `rgba(255,224,142,${0.32 * raise})`);
        cg.addColorStop(1, 'rgba(255,224,142,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.moveTo(lensX, lensY);
        ctx.lineTo(lensX + 130, lensY - 40);
        ctx.lineTo(lensX + 130, lensY + 40);
        ctx.closePath(); ctx.fill();
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        activeHero.canvas,
        0, 0, activeHero.sw, activeHero.sh,
        -size * 0.49, -footOffset + 4, size, size
      );
      ctx.restore();
      ctx.restore();
      return;
    }

    // Yedek vektör karakter (görseller yüklenirken anlık fallback)
    const lean = isMoving ? 0.06 : 0;
    ctx.translate(0, bobY);
    ctx.rotate(lean);

    // 3. ARKA BACAK & BOT (3B hacimli)
    const backFootX = -4 - stride;
    const backFootY = jY > 2 ? -6 : -2;
    ctx.strokeStyle = '#202830'; ctx.lineWidth = 8.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-3, -25); ctx.lineTo(backFootX, backFootY - 3); ctx.stroke();
    // Arka yürüyüş botu
    ctx.fillStyle = '#3d281c';
    roundRect(ctx, backFootX - 6, backFootY - 6, 15, 8, 3.5); ctx.fill();
    ctx.fillStyle = '#d9c5a0'; ctx.fillRect(backFootX - 5, backFootY, 13, 2);

    // 4. SIRTTA 3B FOTOĞRAF ÇANTASI + YANINA BAĞLI KOMPAKT TRİPOD!
    // Tripod (çantanın arkasından dikey uzanan 3 karbon bacak + bilyalı kafa)
    ctx.strokeStyle = '#282d30'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-22, -29); ctx.lineTo(-24, -67); ctx.stroke();
    ctx.strokeStyle = '#576066'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-19, -30); ctx.lineTo(-21, -66); ctx.stroke();
    // Tripod kafa topuzu
    ctx.fillStyle = '#e8c288';
    ctx.beginPath(); ctx.arc(-22.5, -69, 3.2, 0, Math.PI * 2); ctx.fill();
    // 3B Hacimli Fotoğraf Çantası gövdesi (koyu zeytin/deri gradyan)
    const packG = ctx.createLinearGradient(-26, -59, -8, -28);
    packG.addColorStop(0, '#9e683e');
    packG.addColorStop(0.55, '#6e4425');
    packG.addColorStop(1, '#472a16');
    ctx.fillStyle = packG;
    roundRect(ctx, -25, -59, 17, 32, 6); ctx.fill();
    ctx.strokeStyle = '#361f0f'; ctx.lineWidth = 1.4; ctx.stroke();
    // Çanta üst kapağı + alt fermuarlı objektif cebi + pirinç toka
    ctx.fillStyle = '#b57b4a';
    roundRect(ctx, -25, -59, 17, 11, 5); ctx.fill();
    ctx.fillStyle = '#5c381f';
    roundRect(ctx, -24, -41, 14, 12, 3.5); ctx.fill();
    ctx.fillStyle = '#f2cc7e';
    ctx.fillRect(-19, -49, 4, 3.5); // pirinç toka parıltısı

    // 5. ÖN BACAK & BOT
    const frontFootX = 5 + stride;
    const frontFootY = jY > 2 ? -9 : -2;
    ctx.strokeStyle = '#2c3842'; ctx.lineWidth = 8.5;
    ctx.beginPath(); ctx.moveTo(4, -25); ctx.lineTo(frontFootX, frontFootY - 3); ctx.stroke();
    ctx.fillStyle = '#523424';
    roundRect(ctx, frontFootX - 6, frontFootY - 6, 16, 8, 3.5); ctx.fill();
    ctx.fillStyle = '#e8d7b7'; ctx.fillRect(frontFootX - 5, frontFootY, 14, 2);

    // 6. 3B GÖVDE / FOTOĞRAFÇI YELEĞİ (Silindirik ışık-gölge gradyanı)
    const vestG = ctx.createLinearGradient(-11, -60, 15, -26);
    vestG.addColorStop(0, '#eb9f52');
    vestG.addColorStop(0.52, '#c97834');
    vestG.addColorStop(1, '#8c4c1b');
    ctx.fillStyle = vestG;
    roundRect(ctx, -11, -61, 25, 37, 9); ctx.fill();
    ctx.strokeStyle = '#593012'; ctx.lineWidth = 1.4; ctx.stroke();
    // Yelek ön cebi + omuz çanta askısı
    ctx.fillStyle = 'rgba(255,235,200,0.22)';
    roundRect(ctx, 1, -43, 10, 9, 2.5); ctx.fill();
    ctx.strokeStyle = '#472a16'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(-6, -60); ctx.quadraticCurveTo(0, -47, -8, -32); ctx.stroke();

    // 7. DALGALANAN KIRMIZI ATKISI (Canlı hareket hissi!)
    const flutter = Math.sin(t * (isMoving ? 14 : 4)) * (isMoving ? 5 : 2);
    ctx.fillStyle = '#d9453b';
    ctx.beginPath();
    ctx.moveTo(-8, -58);
    ctx.quadraticCurveTo(-22, -55 + flutter, -29, -46 + flutter);
    ctx.lineTo(-24, -42 + flutter);
    ctx.quadraticCurveTo(-17, -49 + flutter * 0.6, -6, -53);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8554a';
    roundRect(ctx, -8, -61, 20, 6.5, 3); ctx.fill();

    // 8. 3B KÜRESEL BAŞ + FOTOĞRAFÇI ŞAPKASI (Mario oranları & canlı ifade)
    const headG = ctx.createRadialGradient(5, -76, 2, 2, -72, 13);
    headG.addColorStop(0, '#ffe4c7');
    headG.addColorStop(0.7, '#f2c39b');
    headG.addColorStop(1, '#cf9468');
    ctx.fillStyle = headG;
    ctx.beginPath(); ctx.arc(2, -72, 12.2, 0, Math.PI * 2); ctx.fill();
    // Kulak
    ctx.fillStyle = '#e6b187';
    ctx.beginPath(); ctx.arc(-9, -71, 3.2, 0, Math.PI * 2); ctx.fill();
    // Göz & pembe yanak
    ctx.fillStyle = '#1b1d1c';
    ctx.beginPath(); ctx.ellipse(8.2, -73, 1.7, 2.4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(8.7, -74, 0.7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(232,118,108,0.42)';
    ctx.beginPath(); ctx.ellipse(9.5, -68.5, 2.8, 1.7, 0, 0, Math.PI * 2); ctx.fill();
    // Şapka (3B hacimli lacivert-zümrüt vizörlü kasket + altın rozet!)
    const capG = ctx.createRadialGradient(0, -83, 2, 2, -78, 16);
    capG.addColorStop(0, '#3a6657');
    capG.addColorStop(1, '#1b332b');
    ctx.fillStyle = capG;
    ctx.beginPath(); ctx.arc(1.5, -75, 13.2, Math.PI * 1.05, Math.PI * 1.98); ctx.closePath(); ctx.fill();
    // Şapka siperliği (ileri uzanan vizör)
    ctx.fillStyle = '#142620';
    ctx.beginPath(); ctx.ellipse(11, -76.5, 10, 3.3, 0.14, 0, Math.PI * 2); ctx.fill();
    // Altın minik deklanşör amblemi
    ctx.fillStyle = '#ffd978';
    ctx.beginPath(); ctx.arc(8, -80.5, 2.3, 0, Math.PI * 2); ctx.fill();

    // 9. KOL + 3B FOTOĞRAF MAKİNESİ + CAM OBJEKTİF PARILTISI
    const camX = 12 + raise * 7;
    const camY = -44 - raise * 27 - (jY > 4 ? 5 : 0);
    // Boyun askısı
    ctx.strokeStyle = '#252927'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(4, -58); ctx.lineTo(camX - 2, camY - 4); ctx.stroke();
    // Ön kol
    ctx.strokeStyle = '#d9843b'; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(2, -52); ctx.lineTo(camX - 1, camY + 3); ctx.stroke();
    // El
    ctx.fillStyle = '#f2c39b';
    ctx.beginPath(); ctx.arc(camX, camY + 3, 3.6, 0, Math.PI * 2); ctx.fill();

    // 3B Kamera gövdesi + üst tepe prizması + gümüş objektif halkası
    const bodyG = ctx.createLinearGradient(camX - 7, camY - 7, camX + 10, camY + 7);
    bodyG.addColorStop(0, '#3a403d');
    bodyG.addColorStop(1, '#141716');
    ctx.fillStyle = bodyG;
    roundRect(ctx, camX - 7, camY - 6, 17, 12, 3); ctx.fill();
    ctx.strokeStyle = '#e8c288'; ctx.lineWidth = 1.2; ctx.stroke();
    // Vizör çıkıntısı
    ctx.fillStyle = '#262b28';
    roundRect(ctx, camX - 2, camY - 9, 8, 3.5, 1.5); ctx.fill();
    // Objektif namlusu + parlak mavi cam yansıması
    ctx.fillStyle = '#232826';
    roundRect(ctx, camX + 9, camY - 4, 8, 8, 1.8); ctx.fill();
    ctx.fillStyle = '#79c7f0';
    ctx.fillRect(camX + 15.5, camY - 3, 2, 6);

    // Makineyi kaldırırken altın görüş konisi
    if (raise > 0.25) {
      const cg = ctx.createLinearGradient(camX + 17, camY, camX + 110, camY);
      cg.addColorStop(0, `rgba(255,224,142,${0.26 * raise})`);
      cg.addColorStop(1, 'rgba(255,224,142,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(camX + 17, camY);
      ctx.lineTo(camX + 115, camY - 34);
      ctx.lineTo(camX + 115, camY + 34);
      ctx.closePath(); ctx.fill();
    }

    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // =========================================================================
  // CANLI VİZÖR SAHNE MOTORU (12 ÖZEL ANİMASYONLU SAHNE + GERÇEK OPTİK)
  // =========================================================================
  function blurAmount(ap, distDiff) {
    // Açık diyafram = daha fazla bulanıklık (f/1.8 büyük bokeh, f/11 keskin)
    const dofFactor = clamp(4.2 / ap, 0.14, 2.4);
    return clamp(Math.abs(distDiff) * dofFactor * 9.5, 0, 14);
  }

  // Çapraz tarayıcı güvenli katman bulanıklığı (ctx.filter yoksa yumuşak ölçekleme)
  const layerC = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const layerCtx = layerC ? layerC.getContext('2d') : null;
  function drawLayerBlurred(targetCtx, W, H, blurPx, drawFn) {
    if (!layerC || blurPx < 0.65) {
      drawFn(targetCtx);
      return;
    }
    if (layerC.width !== W || layerC.height !== H) { layerC.width = W; layerC.height = H; }
    layerCtx.clearRect(0, 0, W, H);
    drawFn(layerCtx);

    const scale = clamp(1 / (1 + blurPx * 0.42), 0.12, 0.72);
    const sw = Math.max(24, Math.round(W * scale));
    const sh = Math.max(16, Math.round(H * scale));
    const tmp = drawLayerBlurred._t || (drawLayerBlurred._t = document.createElement('canvas'));
    if (tmp.width !== sw || tmp.height !== sh) { tmp.width = sw; tmp.height = sh; }
    const tctx = tmp.getContext('2d');
    tctx.clearRect(0, 0, sw, sh);
    tctx.imageSmoothingEnabled = true; tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(layerC, 0, 0, sw, sh);
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = true; targetCtx.imageSmoothingQuality = 'high';
    targetCtx.drawImage(tmp, 0, 0, W, H);
    targetCtx.restore();
  }

  // Her bölümün canlı hareketli durumunu hesaplar (zamanlama / pan / AF-C takip için)
  function getSceneMotion(level, t) {
    if (level.key === 'street') {
      // Yaya soldan sağa taş kaldırımda yürür; iki sokak lambası x = 0.245 ve x = 0.790!
      const u = ((t * 0.15) % 1.18) - 0.08; // -0.08..1.10
      const d1 = u - 0.245, d2 = u - 0.790;
      const nearLamp = Math.abs(d1) <= Math.abs(d2) ? { x: 0.245, dx: d1 } : { x: 0.790, dx: d2 };
      const dist = Math.abs(nearLamp.dx);
      const lampGlow = clamp(1 - dist / 0.145, 0, 1);
      return { walkerX: u, walkerY: 0.77, inBeam: dist <= 0.105, lampGlow, lampDx: nearLamp.dx };
    }
    if (level.key === 'panning') {
      const u = ((t * 0.25) % 1.32) - 0.16;
      return { bikeX: u, bikeY: 0.77, inZone: u >= 0.12 && u <= 0.88 };
    }
    if (level.key === 'bird') {
      const u = ((t * 0.27) % 1.28) - 0.14;
      const y = 0.36 + Math.sin(t * 2.6) * 0.085;
      return { birdX: u, birdY: y, inZone: u >= 0.12 && u <= 0.88 };
    }
    if (level.key === 'macro') {
      return { beeX: 0.64 + Math.sin(t * 4.2) * 0.014, beeY: 0.42 + Math.cos(t * 5.0) * 0.018 };
    }
    return {};
  }

  // Optik zoom (Odak Uzaklığı) dönüşümünü normalize (0..1) koordinata uygular — AF-C tıklama ve takip kutusu her zoom'da tam konunun üstünde oturur!
  function getZoomParams(level, cam) {
    const fIdx = clamp(cam && cam.focalIdx !== undefined ? cam.focalIdx : 2, 0, FOCAL_LENGTHS.length - 1);
    const scale = 1 + (fIdx / (FOCAL_LENGTHS.length - 1)) * 0.44;
    let cx = 0.5, cy = 0.5;
    if (level.key === 'macro') { cx = 0.46; cy = 0.48; }
    else if (level.key === 'portrait') { cx = 0.50; cy = 0.40; }
    else if (level.key === 'focus_stack') { cx = 0.46; cy = 0.56; }
    return { scale, cx, cy };
  }
  function worldToScreenNorm(level, cam, wx, wy) {
    const z = getZoomParams(level, cam);
    return {
      x: z.cx + (wx - z.cx) * z.scale,
      y: z.cy + (wy - z.cy) * z.scale,
      scale: z.scale
    };
  }

  // Aktif ana konunun ekrandaki gerçek (zoom dahil 0..1) koordinatı (AF-C canlı takip & AF-S konu isabeti)
  function getSubjectPos(level, motion, cam) {
    const mapPt = (wx, wy, rx, ry, name) => {
      const p = worldToScreenNorm(level, cam, wx, wy);
      return { x: p.x, y: p.y, rx: rx * p.scale, ry: ry * p.scale, name };
    };
    if (level.key === 'portrait') return mapPt(0.50, 0.37, 0.17, 0.27, 'Modelin yüzü');
    if (level.key === 'macro') {
      const sh = cam && SHUTTERS[cam.shIdx] ? SHUTTERS[cam.shIdx].v : 1 / 125;
      const hoverAmp = sh <= (1 / 200) ? 0 : (sh <= (1 / 120) ? 0.55 : 1.0);
      const bx = 0.64 + ((motion.beeX ?? 0.64) - 0.64) * hoverAmp;
      const by = 0.42 + ((motion.beeY ?? 0.42) - 0.42) * hoverAmp;
      return mapPt(bx, by, 0.14, 0.19, 'Bal arısı');
    }
    if (level.key === 'street') return mapPt(motion.walkerX ?? 0.5, 0.74, 0.12, 0.22, 'Yürüyen yaya');
    if (level.key === 'bird') return mapPt(motion.birdX ?? 0.5, motion.birdY ?? 0.36, 0.15, 0.17, 'Uçan kuş');
    if (level.key === 'panning') {
      return mapPt(motion.bikeX ?? 0.5, 0.75, 0.16, 0.18, 'Bisikletli sporcu');
    }
    return { x: 0.50, y: 0.50, rx: 0.48, ry: 0.48, name: 'Sahne' };
  }

  // Vizörde tıklamayla AF-S (nokta kilitleme) veya AF-C (hareketli konu takibi)
  function handleViewfinderFocusClick(level, cam, nx, ny, motion) {
    if (cam.af !== 'AF-S' && cam.af !== 'AF-C') return { handled: false };
    const subj = getSubjectPos(level, motion, cam);
    const dx = (nx - subj.x) / subj.rx;
    const dy = (ny - subj.y) / subj.ry;
    let hitSubject = (dx * dx + dy * dy) <= 1.45;
    // Makro AF-S modunda çiçeğin merkezine tıklamak da geçerli netleme sayılır; AF-C ise doğrudan hareketli arıya kilitlenir!
    if (!hitSubject && level.key === 'macro' && cam.af === 'AF-S') {
      const fl = worldToScreenNorm(level, cam, 0.39, 0.50);
      const fdx = (nx - fl.x) / (0.20 * fl.scale);
      const fdy = (ny - fl.y) / (0.28 * fl.scale);
      if ((fdx * fdx + fdy * fdy) <= 1.25) hitSubject = true;
    }

    if (cam.af === 'AF-S') {
      cam.afPoint = { x: clamp(nx, 0.05, 0.95), y: clamp(ny, 0.08, 0.92) };
      cam.afLocked = true;
      cam.afTracking = false;
      cam.afOnSubject = hitSubject;
      if (level.key === 'portrait') {
        cam.focus = hitSubject ? 50 : 8;
      } else if (level.key === 'macro') {
        cam.focus = hitSubject ? 92 : 12;
      } else if (level.key === 'focus_stack') {
        // 3 mantarın zoom dahil ekran konumlarına göre en yakın mantara AF-S kilitle!
        const pNear = worldToScreenNorm(level, cam, 0.20, 0.57);
        const pMid = worldToScreenNorm(level, cam, 0.525, 0.43);
        const pFar = worldToScreenNorm(level, cam, 0.79, 0.31);
        const dNear = Math.hypot((nx - pNear.x) / (0.20 * pNear.scale), (ny - pNear.y) / (0.36 * pNear.scale));
        const dMid = Math.hypot((nx - pMid.x) / (0.16 * pMid.scale), (ny - pMid.y) / (0.24 * pMid.scale));
        const dFar = Math.hypot((nx - pFar.x) / (0.13 * pFar.scale), (ny - pFar.y) / (0.18 * pFar.scale));
        let planeName = '';
        if (dNear <= dMid && dNear <= dFar) {
          cam.focus = 92;
          planeName = '1. Ön Mantar (Büyük Kırmızı · 25 cm)';
        } else if (dMid <= dFar) {
          cam.focus = 50;
          planeName = '2. Orta Mantar (Sarı Mantar · 60 cm)';
        } else {
          cam.focus = 8;
          planeName = '3. Uzak Mantar (Küçük Kırmızı · 1,4 m)';
        }
        cam.afOnSubject = true;
        return {
          handled: true,
          locked: true,
          onSubject: true,
          msg: `AF-S kilitlendi: ${planeName} net!`
        };
      } else {
        cam.focus = 8;
      }
      return {
        handled: true,
        locked: true,
        onSubject: hitSubject,
        msg: hitSubject
          ? `AF-S kilitlendi: ${subj.name} net!`
          : `AF-S arka plana kilitlendi — ${subj.name} flu kaldı; konunun üzerine tıkla!`
      };
    }

    // AF-C: Hareketli veya sabit konuyu tıklayınca sürekli takip kilidi!
    if (hitSubject) {
      cam.afPoint = { x: subj.x, y: subj.y };
      cam.afLocked = true;
      cam.afTracking = true;
      cam.afOnSubject = true;
      if (level.key === 'portrait') cam.focus = 50;
      else if (level.key === 'macro') cam.focus = 92;
      else cam.focus = 8;
      return {
        handled: true,
        locked: true,
        onSubject: true,
        msg: `✓ AF-C Takip Kilitlendi: ${subj.name} sürekli izleniyor!`
      };
    }
    cam.afPoint = { x: clamp(nx, 0.05, 0.95), y: clamp(ny, 0.08, 0.92) };
    cam.afLocked = true;
    cam.afTracking = false;
    cam.afOnSubject = false;
    return {
      handled: true,
      locked: false,
      onSubject: false,
      msg: `AF-C boş alana tıkladın — takibi başlatmak için doğrudan ${subj.name.toLowerCase()} üzerine tıkla!`
    };
  }

  // Seçili AF/MF moduna göre ana konudaki netlik hatasını (0 = jilet) gerçek optik DOF ile hesaplar
  function calcSubjectFocusBlur(level, cam, motion, ap, dof) {
    if (level.key === 'focus_stack') return 0; // 3 katmanlı gerçek DOF kullanır
    const p = getLevelMfProfile(level);
    if (cam.af === 'MF') {
      if (isMfSharp(level, cam)) return 0;
      const optB = dof ? calcPlaneBlurPx(dof, p.subjM) : 4;
      const distRing = Math.abs((cam.mfRing || 0) - p.sweetCenter);
      return clamp(Math.max(optB, distRing * 0.095), 1.4, 11.5);
    }
    if (cam.af === 'AF-S') {
      if (!cam.afLocked) return 2.6; // Henüz tıklayıp netlemedi
      if (!cam.afOnSubject) return clamp(dof ? Math.max(2.6, calcPlaneBlurPx(dof, p.subjM)) : blurAmount(ap, 0.72), 2.6, 11);
      // Hareketli konuda AF-S sabit noktada kalır, konu uzaklaşınca netlik kaçar!
      if (level.key === 'bird' && cam.afPoint) {
        const drift = Math.abs((motion.birdX ?? 0.5) - cam.afPoint.x);
        return clamp(drift * 14, 0, 8.5);
      }
      if (level.key === 'street' && cam.afPoint) {
        const drift = Math.abs((motion.walkerX ?? 0.5) - cam.afPoint.x);
        return clamp(drift * 10, 0, 6.5);
      }
      return 0;
    }
    if (cam.af === 'AF-C') {
      if (cam.afTracking) return 0; // Canlı kilitli takip!
      if (!cam.afLocked) return 2.6;
      return 4.4;
    }
    return 0; // Henüz AF modu seçilmediğinde sahne temiz görünür
  }

  function drawCoverImg(ctx, img, W, H, dx, dy, scale) {
    dx = dx || 0; dy = dy || 0; scale = scale || 1;
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const s = Math.max(W / iw, H / ih) * scale;
    const dw = iw * s, dh = ih * s;
    const ox = (W - dw) / 2 + dx;
    const oy = (H - dh) / 2 + dy;
    ctx.drawImage(img, ox, oy, dw, dh);
  }

  function drawFeatheredLayer(targetCtx, W, H, blurPx, maskFn, drawFn) {
    const off = drawFeatheredLayer._o || (drawFeatheredLayer._o = document.createElement('canvas'));
    const msk = drawFeatheredLayer._m || (drawFeatheredLayer._m = document.createElement('canvas'));
    if (off.width !== W || off.height !== H) { off.width = W; off.height = H; }
    if (msk.width !== W || msk.height !== H) { msk.width = W; msk.height = H; }
    const octx = off.getContext('2d');
    const mctx = msk.getContext('2d');
    octx.clearRect(0, 0, W, H);
    drawLayerBlurred(octx, W, H, blurPx, drawFn);
    mctx.clearRect(0, 0, W, H);
    mctx.save();
    maskFn(mctx, W, H);
    mctx.restore();
    octx.save();
    octx.globalCompositeOperation = 'destination-in';
    octx.drawImage(msk, 0, 0);
    octx.restore();
    targetCtx.drawImage(off, 0, 0);
  }

  function drawAfOverlay(ctx, W, H, level, cam, motion, t) {
    if (!cam.af || cam.af === 'MF') return;
    ctx.save();
    if (cam.af === 'AF-S') {
      if (cam.afLocked && cam.afPoint) {
        const px = cam.afPoint.x * W, py = cam.afPoint.y * H;
        const col = cam.afOnSubject ? '#6ee09a' : '#f2b85c';
        drawFocusBrackets(ctx, px, py, 34, 34, col, cam.afOnSubject ? 'AF-S ✓' : 'AF-S');
      } else {
        const pulse = 0.5 + 0.4 * Math.sin(t * 5);
        drawFocusBrackets(ctx, W * 0.5, H * 0.5, 44, 44, `rgba(232,194,136,${pulse})`, 'AF-S · KONUYA TIKLA');
      }
    } else if (cam.af === 'AF-C') {
      if (cam.afTracking) {
        const subj = getSubjectPos(level, motion, cam);
        const px = clamp(subj.x, 0.04, 0.96) * W;
        const py = clamp(subj.y, 0.08, 0.92) * H;
        const bw = clamp(subj.rx * W * 1.15, 44, 150);
        const bh = clamp(subj.ry * H * 1.15, 44, 150);
        drawFocusBrackets(ctx, px, py, bw, bh, '#6ee09a', 'AF-C TAKİP ✓');
      } else if (cam.afLocked && cam.afPoint) {
        drawFocusBrackets(ctx, cam.afPoint.x * W, cam.afPoint.y * H, 40, 40, '#f2a45c', 'AF-C · KONUYA TIKLA');
      } else {
        const pulse = 0.5 + 0.4 * Math.sin(t * 5);
        drawFocusBrackets(ctx, W * 0.5, H * 0.5, 50, 50, `rgba(232,194,136,${pulse})`, 'AF-C · KONUYA TIKLA');
      }
    }
    ctx.restore();
  }

  function drawFocusBrackets(ctx, cx, cy, w, h, color, label) {
    const x0 = cx - w / 2, y0 = cy - h / 2, x1 = cx + w / 2, y1 = cy + h / 2;
    const arm = Math.min(12, w * 0.28, h * 0.28);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x0, y0 + arm); ctx.lineTo(x0, y0); ctx.lineTo(x0 + arm, y0);
    ctx.moveTo(x1 - arm, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + arm);
    ctx.moveTo(x0, y1 - arm); ctx.lineTo(x0, y1); ctx.lineTo(x0 + arm, y1);
    ctx.moveTo(x1 - arm, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 - arm);
    ctx.stroke();
    // Merkez artı
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy); ctx.lineTo(cx + 4, cy);
    ctx.moveTo(cx, cy - 4); ctx.lineTo(cx, cy + 4);
    ctx.stroke();
    if (label) {
      ctx.font = '700 10.5px ui-monospace,monospace';
      const tw = ctx.measureText(label).width + 12;
      const ly = y0 > 24 ? y0 - 19 : y1 + 5;
      ctx.fillStyle = 'rgba(10,13,11,0.78)';
      roundRect(ctx, cx - tw / 2, ly, tw, 15, 4); ctx.fill();
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.fillText(label, cx, ly + 11);
    }
  }

  function renderViewfinderScene(ctx, W, H, level, cam, t, opts) {
    opts = opts || {};
    const ap = APERTURES[cam.apIdx];
    const sh = SHUTTERS[cam.shIdx].v;
    const iso = ISOS[cam.isoIdx];
    const focalMm = FOCAL_LENGTHS[cam.focalIdx !== undefined ? cam.focalIdx : 2];
    const focusDistM = getCurrentFocusDistM(level, cam);
    const dof = calcOpticalDOF(focalMm, ap, focusDistM);
    const meterEV = opts.forceEV !== undefined ? opts.forceEV : calcMeterEV(level, cam);
    const motion = getSceneMotion(level, t);
    const isHdrMerged = Boolean(opts.hdrMerged);
    const isStackMerged = Boolean(opts.stackMerged);
    const img = getSceneImg(level.key);
    const subjFocusBlur = calcSubjectFocusBlur(level, cam, motion, ap, dof);

    // Elde titreşim (Tripod seçili değilse ve enstantane < 1/60 sn -> canlı titrer, Tripod seçilince sabitlenir!)
    let shakeX = 0, shakeY = 0;
    const hasShake = cam.tripod !== true && sh > (1 / 59) && level.key !== 'panning' && !opts.noShake;
    if (hasShake) {
      const mag = clamp(Math.log2(sh * 60) * 3.8, 1.5, 16);
      shakeX = Math.sin(t * 23) * mag + Math.cos(t * 37) * mag * 0.4;
      shakeY = Math.cos(t * 29) * mag * 0.8;
    }

    // Odak Uzaklığı (mm) Optik Zoom Ölçeği (16 mm = 1.00x tam kadraj -> 200 mm = 1.44x tele yakınlaştırma; görsel kalitesini bozmaz!)
    const fIdx = clamp(cam.focalIdx !== undefined ? cam.focalIdx : 2, 0, FOCAL_LENGTHS.length - 1);
    const zoomScale = 1 + (fIdx / (FOCAL_LENGTHS.length - 1)) * 0.44;
    let zoomCx = W * 0.5, zoomCy = H * 0.5;
    if (level.key === 'macro') { zoomCx = W * 0.46; zoomCy = H * 0.48; }
    else if (level.key === 'portrait') { zoomCx = W * 0.50; zoomCy = H * 0.40; }
    else if (level.key === 'focus_stack') { zoomCx = W * 0.46; zoomCy = H * 0.56; }

    ctx.save();
    ctx.fillStyle = '#080909';
    ctx.fillRect(0, 0, W, H);

    // Odak uzaklığı optik zoom + mimari eğim + el titreşimi
    if (Math.abs(zoomScale - 1) > 0.002) {
      ctx.translate(zoomCx, zoomCy);
      ctx.scale(zoomScale, zoomScale);
      ctx.translate(-zoomCx, -zoomCy);
    }
    if (Math.abs(cam.tilt || 0) > 0.01 || hasShake) {
      ctx.translate(W / 2 + shakeX, H / 2 + shakeY);
      if (Math.abs(cam.tilt || 0) > 0.01) {
        ctx.rotate((cam.tilt * Math.PI) / 180);
        ctx.scale(1.13, 1.13);
      }
      ctx.translate(-W / 2, -H / 2);
    }

    // =========================================================================
    // 12 BÖLÜMÜN MARİO 3B + GERÇEK OPTİK ALAN DERİNLİĞİ SAHNELERİ
    // =========================================================================
    if (level.key === 'landscape') {
      const drawBg = c => {
        if (img) drawCoverImg(c, img, W, H);
        else { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2a5a8a'); g.addColorStop(1, '#223b4d'); c.fillStyle = g; c.fillRect(0, 0, W, H); }
      };
      // Gerçek DOF hesabı: Dağlar (~80 m) vs Ön plan kır çiçekleri (~1,6 m)
      drawLayerBlurred(ctx, W, H, subjFocusBlur, drawBg);
      const fgBlur = Math.max(subjFocusBlur, calcPlaneBlurPx(dof, 1.6));
      if (img && fgBlur > 0.8 && typeof document !== 'undefined') {
        drawFeatheredLayer(ctx, W, H, fgBlur, (m, w, h) => {
          const mg = m.createLinearGradient(0, h * 0.65, 0, h * 0.96);
          mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(1, 'rgba(0,0,0,1)');
          m.fillStyle = mg; m.fillRect(0, 0, w, h);
        }, drawBg);
      }
      // Göl üzerinde canlı hafif güneş parıltısı
      ctx.strokeStyle = 'rgba(255,244,205,.24)'; ctx.lineWidth = 1.6;
      for (let i = 0; i < 6; i++) {
        const wy = H * 0.59 + i * 7.5;
        const wx = W * 0.50 + Math.sin(t * 1.9 + i * 1.3) * 24;
        ctx.beginPath(); ctx.moveTo(wx - 22, wy); ctx.lineTo(wx + 22, wy); ctx.stroke();
      }
    } else if (level.key === 'portrait') {
      const drawPhoto = c => {
        if (img) drawCoverImg(c, img, W, H);
        else { c.fillStyle = '#2d4733'; c.fillRect(0, 0, W, H); }
      };
      // Gerçek DOF hesabı: Model (2,2 m) vs Park arka planı (14 m) — diyafram + odak uzaklığı + netleme noktası birlikte etkiler!
      const focusedOnBg = cam.af === 'AF-S' && cam.afLocked && !cam.afOnSubject;
      const bgBlur = focusedOnBg ? 0 : clamp(calcPlaneBlurPx(dof, 14), 0, 12.5);
      drawLayerBlurred(ctx, W, H, bgBlur, drawPhoto);

      // Model (yüz + saç + omuzlar): Net alanda 0 px jilet gibi korunur!
      if (img && typeof document !== 'undefined') {
        drawFeatheredLayer(ctx, W, H, subjFocusBlur, (m, w, h) => {
          const hg = m.createRadialGradient(w * 0.50, h * 0.36, w * 0.11, w * 0.50, h * 0.36, w * 0.21);
          hg.addColorStop(0, 'rgba(0,0,0,1)'); hg.addColorStop(0.76, 'rgba(0,0,0,0.98)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
          m.fillStyle = hg; m.beginPath(); m.ellipse(w * 0.50, h * 0.36, w * 0.195, h * 0.31, 0, 0, Math.PI * 2); m.fill();
          const tg = m.createRadialGradient(w * 0.50, h * 0.84, w * 0.14, w * 0.50, h * 0.84, w * 0.27);
          tg.addColorStop(0, 'rgba(0,0,0,1)'); tg.addColorStop(0.76, 'rgba(0,0,0,0.98)'); tg.addColorStop(1, 'rgba(0,0,0,0)');
          m.fillStyle = tg; m.beginPath(); m.ellipse(w * 0.50, h * 0.84, w * 0.25, h * 0.36, 0, 0, Math.PI * 2); m.fill();
        }, drawPhoto);
      }
      // Açık diyafram + bokeh yüksekse arka planda zarif altın bokeh parıltıları
      if (bgBlur >= 3.2 && !focusedOnBg) {
        ctx.save();
        for (let i = 0; i < 14; i++) {
          const bx = i < 7 ? (W * 0.05 + (i * 41) % (W * 0.26)) : (W * 0.70 + (i * 43) % (W * 0.26));
          const by = H * 0.08 + (i * 57) % (H * 0.52);
          const br = 10 + bgBlur * 1.4 + (i % 3) * 4;
          ctx.fillStyle = `rgba(255,232,162,${clamp(bgBlur / 55, 0.06, 0.20)})`;
          ctx.beginPath(); ctx.arc(bx + Math.sin(t + i) * 2.5, by, br, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(255,246,210,.12)'; ctx.lineWidth = 1.2; ctx.stroke();
        }
        ctx.restore();
      }
    } else if (level.key === 'snow') {
      const drawSnow = c => {
        if (img) drawCoverImg(c, img, W, H);
        else { c.fillStyle = '#aeb9c2'; c.fillRect(0, 0, W, H); }
      };
      drawLayerBlurred(ctx, W, H, subjFocusBlur, drawSnow);
      const fgSnowBlur = Math.max(subjFocusBlur, calcPlaneBlurPx(dof, 1.8));
      if (img && fgSnowBlur > 0.8 && typeof document !== 'undefined') {
        drawFeatheredLayer(ctx, W, H, fgSnowBlur, (m, w, h) => {
          const mg = m.createLinearGradient(0, h * 0.68, 0, h * 0.98);
          mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(1, 'rgba(0,0,0,1)');
          m.fillStyle = mg; m.fillRect(0, 0, w, h);
        }, drawSnow);
      }
      // Hafif yağan kış kar taneleri
      for (let i = 0; i < 42; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(242,248,255,.78)' : 'rgba(225,236,246,.48)';
        const fx = (i * 83 + t * (24 + (i % 3) * 8) + Math.sin(t * 2 + i) * 9) % W;
        const fy = (i * 53 + t * (38 + (i % 4) * 11)) % H;
        ctx.beginPath(); ctx.arc(fx, fy, 1.3 + (i % 3) * 0.75, 0, Math.PI * 2); ctx.fill();
      }
    } else if (level.key === 'street') {
      // Alacakaranlık Mario 3B sokak lambalı sahne (04-sokak.jpg) — yapay perde yok, gerçek lamba ışıkları!
      const bgBlur = cam.af === 'MF' ? subjFocusBlur : (cam.af === 'AF-S' && !cam.afLocked ? 2.5 : 0);
      drawLayerBlurred(ctx, W, H, bgBlur, c => {
        if (img) drawCoverImg(c, img, W, H);
        else { c.fillStyle = '#221f1d'; c.fillRect(0, 0, W, H); }
      });

      // 4-Kareli 3B Yürüyen Yaya — İki sokak lambasının (x=0.245 ve x=0.790) altından geçerken dinamik aydınlanma & dönen gölge!
      const wx = motion.walkerX * W;
      const wy = H * 0.905;
      const lampGlow = motion.lampGlow || 0;
      const lampDx = motion.lampDx || 0;
      const blurTaps = sh > (1 / 180) ? 7 : 1;
      const spread = clamp(sh * 560, 0, 52);
      const walkerBlur = subjFocusBlur;
      const walkerFrames = SUBJECT_SPRITES.walkerFrames;
      const walkIdx = Math.floor(t * 7.2) % 4;
      drawLayerBlurred(ctx, W, H, walkerBlur, c => {
        for (let k = 0; k < blurTaps; k++) {
          const off = blurTaps === 1 ? 0 : ((k / (blurTaps - 1)) - 0.5) * spread;
          c.save(); c.globalAlpha = 1 / blurTaps; c.translate(wx + off, wy);
          const lit = motion.inBeam;
          // Lamba yönüne göre dinamik dönen gerçekçi kaldırım gölgesi!
          const shShift = clamp(lampDx * 260, -34, 34);
          const shWidth = 28 + Math.abs(shShift) * 0.65;
          c.fillStyle = `rgba(12,10,18,${0.34 + lampGlow * 0.20})`;
          c.beginPath(); c.ellipse(shShift, 2, shWidth, 7.5, 0, 0, Math.PI * 2); c.fill();

          if (walkerFrames && walkerFrames[walkIdx]) {
            const sp = walkerFrames[walkIdx];
            const sprH = 186;
            const footOff = sprH * (sp.footY || 0.97);
            const bob = (walkIdx === 1 || walkIdx === 3) ? 4 : 0;
            c.imageSmoothingEnabled = true;
            c.imageSmoothingQuality = 'high';
            // Alacakaranlık gölgesinden sokak lambası altın ışığına pürüzsüz geçiş!
            if (typeof c.filter !== 'undefined') {
              const br = (0.56 + lampGlow * 0.60).toFixed(2);
              const sat = (0.78 + lampGlow * 0.36).toFixed(2);
              c.filter = `brightness(${br}) saturate(${sat})`;
            }
            c.drawImage(sp.canvas, 0, 0, sp.sw, sp.sh, -sprH * 0.50, -footOff + 3 - bob, sprH, sprH);
            if (typeof c.filter !== 'undefined') c.filter = 'none';
            c.restore();
            continue;
          }
          const step = Math.sin(t * 7.2) * 14;
          const bob = Math.abs(Math.cos(t * 7.2)) * 4.5;
          c.translate(0, -bob);
          // 3B Mario tarzı bacaklar ve iri kahverengi botlar
          c.strokeStyle = lit ? '#2b3446' : '#1b202b'; c.lineWidth = 10.5; c.lineCap = 'round';
          c.beginPath(); c.moveTo(-5, -42); c.lineTo(-7 - step, -4); c.stroke();
          c.fillStyle = lit ? '#6e3f24' : '#3a2215';
          roundRect(c, -15 - step, -9, 22, 11, 5); c.fill();
          c.strokeStyle = lit ? '#364359' : '#222836'; c.lineWidth = 10.5;
          c.beginPath(); c.moveTo(5, -42); c.lineTo(7 + step, -4); c.stroke();
          const bootG = c.createLinearGradient(0, -10, 0, 3);
          bootG.addColorStop(0, lit ? '#9a5b32' : '#52301b'); bootG.addColorStop(1, lit ? '#593017' : '#2d190e');
          c.fillStyle = bootG;
          roundRect(c, -2 + step, -9, 23, 11, 5); c.fill();
          c.fillStyle = lit ? '#efe1c2' : '#7a705f'; c.fillRect(0 + step, -1, 19, 2.5);
          // 3B şişkin yuvarlak kırmızı trençkot (Illumination/Mario 3B gölgeleme)
          const cg = c.createRadialGradient(4, -84, 6, 0, -68, 52);
          cg.addColorStop(0, lit ? '#ff6a52' : '#6c2b25');
          cg.addColorStop(0.55, lit ? '#d93729' : '#451a17');
          cg.addColorStop(1, lit ? '#8a1e16' : '#260e0d');
          c.fillStyle = cg;
          c.beginPath();
          c.moveTo(-18, -102); c.quadraticCurveTo(0, -108, 18, -102);
          c.quadraticCurveTo(28, -68, 26, -34); c.quadraticCurveTo(0, -28, -24, -34);
          c.quadraticCurveTo(-26, -68, -18, -102); c.closePath(); c.fill();
          // Altın düğmeler ve kemer
          c.fillStyle = lit ? '#5c1a14' : '#240b09';
          roundRect(c, -21, -67, 42, 7, 3); c.fill();
          c.fillStyle = lit ? '#ffe082' : '#857042';
          roundRect(c, -2, -68, 9, 9, 2.5); c.fill();
          if (lit) {
            c.strokeStyle = 'rgba(255,238,176,.78)'; c.lineWidth = 2.8;
            c.beginPath(); c.moveTo(15, -101); c.quadraticCurveTo(25, -72, 24, -40); c.stroke();
          }
          // Dalgalanan altın örgü atkı
          const scFl = Math.sin(t * 10) * 3.5;
          c.fillStyle = lit ? '#f7c948' : '#735e28';
          c.beginPath(); c.moveTo(-12, -98); c.quadraticCurveTo(-30, -92 + scFl, -38, -78 + scFl);
          c.lineTo(-29, -73 + scFl); c.quadraticCurveTo(-20, -84 + scFl, -8, -90); c.closePath(); c.fill();
          const scG = c.createLinearGradient(-15, -106, 15, -92);
          scG.addColorStop(0, lit ? '#ffe078' : '#8a7236'); scG.addColorStop(1, lit ? '#d99a26' : '#57451d');
          c.fillStyle = scG; roundRect(c, -16, -106, 32, 13, 6); c.fill();
          // 3B Mario oranlı sevimli baş + parlak göz + yanak
          const headG = c.createRadialGradient(6, -126, 3, 2, -120, 20);
          headG.addColorStop(0, lit ? '#ffebd4' : '#8c6e58');
          headG.addColorStop(0.68, lit ? '#f5c299' : '#6b513e');
          headG.addColorStop(1, lit ? '#c98b60' : '#453226');
          c.fillStyle = headG; c.beginPath(); c.arc(2, -120, 17, 0, Math.PI * 2); c.fill();
          // Burun, göz & gülümseme
          c.fillStyle = lit ? '#f0b186' : '#634937';
          c.beginPath(); c.ellipse(17, -118, 4.5, 3.6, 0, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#1b1d22'; c.beginPath(); c.ellipse(11, -122, 2.5, 3.6, 0, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#ffffff'; c.beginPath(); c.arc(12, -123.5, 1.1, 0, Math.PI * 2); c.fill();
          c.fillStyle = lit ? 'rgba(240,115,105,.45)' : 'rgba(130,65,60,.25)';
          c.beginPath(); c.ellipse(11, -115, 3.8, 2.2, 0, 0, Math.PI * 2); c.fill();
          // 3B parlak fötr şapka & altın kurdele
          const hatG = c.createRadialGradient(0, -142, 3, 2, -136, 22);
          hatG.addColorStop(0, lit ? '#495266' : '#2a2f3b'); hatG.addColorStop(1, '#151820');
          c.fillStyle = hatG;
          c.beginPath(); c.ellipse(2, -132, 28, 6.2, -0.05, 0, Math.PI * 2); c.fill();
          roundRect(c, -14, -149, 32, 18, 8); c.fill();
          c.fillStyle = lit ? '#f5c249' : '#755d27';
          c.fillRect(-14, -137, 32, 4.2);
          c.restore();
        }
      });
      // İnce ışık alanı zemin vurgusu (sadece vizörde, lamba altındayken)
      if (!opts.snapshot && motion.inBeam) {
        ctx.save();
        const lx = motion.walkerX < 0.5 ? W * 0.245 : W * 0.790;
        ctx.fillStyle = 'rgba(255,220,132,.11)';
        ctx.beginPath(); ctx.ellipse(lx, H * 0.89, 108, 22, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    } else if (level.key === 'architecture') {
      drawLayerBlurred(ctx, W, H, subjFocusBlur, c => {
        if (img) drawCoverImg(c, img, W, H);
        else { c.fillStyle = '#8aa8c4'; c.fillRect(0, 0, W, H); }
      });
    } else if (level.key === 'macro') {
      // Gerçek yüksek detaylı kırmızı gelincik makro fotoğrafı (06-makro.jpg)
      const drawFlower = c => {
        if (img) drawCoverImg(c, img, W, H);
        else { c.fillStyle = '#2d4b26'; c.fillRect(0, 0, W, H); }
      };
      // Gerçek DOF hesabı: Gelincik merkezi (0,35 m) vs dış yapraklar & çayır (1,4 m)
      drawLayerBlurred(ctx, W, H, subjFocusBlur, drawFlower);
      const edgeBlur = calcPlaneBlurPx(dof, 1.4);
      if (img && edgeBlur > 0.7 && subjFocusBlur < 2.5 && typeof document !== 'undefined') {
        drawFeatheredLayer(ctx, W, H, edgeBlur, (m, w, h) => {
          const mg = m.createRadialGradient(w * 0.39, h * 0.50, w * 0.08, w * 0.39, h * 0.50, w * 0.28);
          mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(1, 'rgba(0,0,0,1)');
          m.fillStyle = mg; m.fillRect(0, 0, w, h);
        }, drawFlower);
      }

      // Mario/Illumination 3B tarzı sevimli tüylü bal arısı — KANAT FİZİĞİ!
      // sh > 1/400 (ör. 1/250, 1/125) -> hızla titreşen, şeffaf çoklu hareket izi (BULANIK KANAT!)
      // sh <= 1/500 (ör. 1/500, 1/1000) -> havada JİLET GİBİ DONMUŞ keskin damarlı kanat!
      // Enstantaneye göre arı gövde hareketi:
      //  - 1/250 ve üzeri (sh <= 1/200): Arı gövdesi havada sabit ve donuk!
      //  - 1/125: Gövde hafif süzülüyor
      //  - 1/60 ve daha yavaş: Gövde hem hareketli hem hareket bulanıklığı başlıyor!
      const hoverAmp = sh <= (1 / 200) ? 0 : (sh <= (1 / 120) ? 0.55 : 1.0);
      const bx = (0.64 + Math.sin(t * 4.2) * 0.014 * hoverAmp) * W;
      const by = (0.42 + Math.cos(t * 5.0) * 0.018 * hoverAmp) * H;
      const bodyMotionBlur = sh > (1 / 120) ? clamp(Math.log2(sh * 125) * 2.2, 1.6, 9.5) : 0;
      const beeBlur = subjFocusBlur + (ap < 4.0 ? (4.0 - ap) * 0.9 : 0) + bodyMotionBlur;
      const beeBodySp = SUBJECT_SPRITES.beeBody;
      const beeWingsSp = SUBJECT_SPRITES.beeWings;
      drawLayerBlurred(ctx, W, H, beeBlur, c => {
        // Kanat donma kademeleri:
        //  - 1/500 ve daha yavaş (sh > 1/900): Kanatlar donmaz, hızlı bulanık çırpış!
        //  - 1/1000 (1/1500 < sh <= 1/900): Donmaya yakın (net kanat + ince uç titreşimi)
        //  - 1/2000 ve daha hızlı (sh <= 1/1500): Kanatlar cam gibi tam donuk!
        const wingBlurred = sh > (1 / 900);
        const wingAlmost = !wingBlurred && sh > (1 / 1500);
        if (beeBodySp && beeWingsSp) {
          c.save();
          c.translate(bx, by);
          // Arı soldaki dev kırmızı gelinciğe doğru gülümseyerek baksın (-1 yatay ayna!)
          c.scale(-1, 1);
          const sprSize = 148;
          c.imageSmoothingEnabled = true;
          c.imageSmoothingQuality = 'high';
          if (wingBlurred) {
            // 1/500 ve daha yavaş: Gövde arkasına şeffaf hızlı titreşen bulanık kanat yelpazesi!
            const fanSpread = sh <= (1 / 450) ? 0.12 : 0.17;
            const jitter = Math.sin(t * 62) * (sh <= (1 / 450) ? 0.15 : 0.23);
            c.save();
            c.translate(-8, -14);
            for (let g = -3; g <= 3; g++) {
              c.save();
              c.globalAlpha = (sh <= (1 / 450) ? 0.24 : 0.19) - Math.abs(g) * 0.022;
              c.rotate(g * fanSpread + jitter);
              const wg = c.createRadialGradient(-10, -24, 4, -8, -22, 42);
              wg.addColorStop(0, 'rgba(215,246,255,.95)');
              wg.addColorStop(0.65, 'rgba(135,218,255,.65)');
              wg.addColorStop(1, 'rgba(135,218,255,0)');
              c.fillStyle = wg;
              c.beginPath(); c.ellipse(-18, -24, 24, 38, -0.55, 0, Math.PI * 2); c.fill();
              c.beginPath(); c.ellipse(4, -28, 22, 34, -0.18, 0, Math.PI * 2); c.fill();
              c.restore();
            }
            c.restore();
            // Tüylü 3B arı gövdesi (1/125'ten yavaşsa dış katman bodyMotionBlur ile gövde de bulanıklaşır)
            c.drawImage(beeBodySp.canvas, 0, 0, beeBodySp.sw, beeBodySp.sh, -sprSize / 2, -sprSize / 2, sprSize, sprSize);
          } else if (wingAlmost) {
            // 1/1000 sn: Gövde ve antenler tamamen SABİT — yalnızca kanat bölgesinde ince donmaya yakın titreşim!
            const flt = Math.sin(t * 48) * 0.065;
            c.save();
            // Sadece mavi kanat alanını maskele (kafa ve antenler asla kıpırdamaz!)
            c.beginPath();
            c.ellipse(-24, -26, 42, 34, -0.25, 0, Math.PI * 2);
            c.clip();
            c.globalAlpha = 0.34;
            c.save();
            c.rotate(flt - 0.065);
            c.drawImage(beeWingsSp.canvas, 0, 0, beeWingsSp.sw, beeWingsSp.sh, -sprSize / 2, -sprSize / 2 - 3, sprSize, sprSize);
            c.restore();
            c.save();
            c.rotate(flt + 0.065);
            c.drawImage(beeWingsSp.canvas, 0, 0, beeWingsSp.sw, beeWingsSp.sh, -sprSize / 2, -sprSize / 2 + 2, sprSize, sprSize);
            c.restore();
            c.restore();
            // Sabit gövde + antenler + ana kanat
            c.drawImage(beeWingsSp.canvas, 0, 0, beeWingsSp.sw, beeWingsSp.sh, -sprSize / 2, -sprSize / 2, sprSize, sprSize);
          } else {
            // 1/2000 ve üzeri: Cam gibi tamamen donmuş 3B şeffaf kanatlı arı!
            c.drawImage(beeWingsSp.canvas, 0, 0, beeWingsSp.sw, beeWingsSp.sh, -sprSize / 2, -sprSize / 2, sprSize, sprSize);
          }
          c.restore();
          return;
        }
        const wingSlow = wingBlurred;
        c.save(); c.translate(bx, by); c.scale(1.32, 1.32);
        if (wingSlow) {
          // YAVAŞ ENSTANTANE (1/250 ve daha yavaş): Kanatlar çoklu şeffaf hareket yelpazesi olarak bulanık çırpar!
          const jitter = Math.sin(t * 58) * 0.24;
          for (let g = -3; g <= 3; g++) {
            const ang = g * 0.18 + jitter;
            c.save();
            c.globalAlpha = 0.16 - Math.abs(g) * 0.016;
            c.fillStyle = '#f2faff';
            c.rotate(ang);
            c.beginPath(); c.ellipse(-3, -24, 14, 27, -0.35, 0, Math.PI * 2); c.fill();
            c.beginPath(); c.ellipse(11, -22, 13, 25, 0.35, 0, Math.PI * 2); c.fill();
            c.restore();
          }
        } else {
          // HIZLI ENSTANTANE (1/500 ve daha hızlı): Kanatlar havada JİLET GİBİ DONUK, damarları tek tek seçilir!
          const drawCrispWing = (wx, wy, rx, ry, rot) => {
            c.save(); c.translate(wx, wy); c.rotate(rot);
            const wg = c.createRadialGradient(-rx * 0.2, -ry * 0.3, 2, 0, 0, ry);
            wg.addColorStop(0, 'rgba(255,255,255,.94)'); wg.addColorStop(0.65, 'rgba(210,240,255,.72)'); wg.addColorStop(1, 'rgba(155,205,235,.55)');
            c.fillStyle = wg; c.strokeStyle = 'rgba(120,165,195,.92)'; c.lineWidth = 1.4;
            c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); c.fill(); c.stroke();
            c.strokeStyle = 'rgba(110,150,180,.62)'; c.lineWidth = 0.9;
            c.beginPath();
            c.moveTo(0, ry * 0.8); c.lineTo(-rx * 0.35, -ry * 0.55);
            c.moveTo(0, ry * 0.8); c.lineTo(rx * 0.25, -ry * 0.72);
            c.moveTo(-rx * 0.15, 0); c.lineTo(rx * 0.45, -ry * 0.25);
            c.stroke();
            c.restore();
          };
          drawCrispWing(-5, -20, 10.5, 24, -0.40);
          drawCrispWing(10, -18, 9.8, 22, 0.44);
        }
        // Minik yuvarlak bacaklar & kıvrımlı sevimli antenler
        c.strokeStyle = '#2a1d14'; c.lineWidth = 2.4; c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-7, 13); c.quadraticCurveTo(-12, 22, -16, 25);
        c.moveTo(3, 14); c.quadraticCurveTo(5, 23, 1, 26);
        c.moveTo(13, 12); c.quadraticCurveTo(17, 21, 21, 24);
        c.moveTo(-22, -8); c.quadraticCurveTo(-30, -21, -37, -15);
        c.moveTo(-18, -11); c.quadraticCurveTo(-24, -24, -31, -20);
        c.stroke();
        c.fillStyle = '#2a1d14';
        c.beginPath(); c.arc(-37, -15, 2.3, 0, Math.PI * 2); c.arc(-31, -20, 2.3, 0, Math.PI * 2); c.fill();
        // 3B tombul altın-siyah Mario arı gövdesi + üst güneş parlaması
        const bgBee = c.createRadialGradient(-2, -9, 4, 5, 1, 28);
        bgBee.addColorStop(0, '#fff29c'); bgBee.addColorStop(0.45, '#ffca28'); bgBee.addColorStop(0.85, '#d68910'); bgBee.addColorStop(1, '#7a4406');
        c.fillStyle = bgBee; c.beginPath(); c.ellipse(5, 0, 25, 16.5, -0.08, 0, Math.PI * 2); c.fill();
        c.save(); c.beginPath(); c.ellipse(5, 0, 25, 16.5, -0.08, 0, Math.PI * 2); c.clip();
        const stG = c.createLinearGradient(0, -17, 0, 17);
        stG.addColorStop(0, '#3a2b20'); stG.addColorStop(1, '#140e0a');
        c.fillStyle = stG;
        c.fillRect(-8, -18, 6.5, 36); c.fillRect(4.5, -18, 7, 36); c.fillRect(17, -18, 11, 36);
        // Parlak üst ışık şeridi
        c.fillStyle = 'rgba(255,255,230,.28)';
        c.beginPath(); c.ellipse(3, -10, 18, 4.5, -0.08, 0, Math.PI * 2); c.fill();
        c.restore();
        // Tüylü yumuşak yaka + iri 3B baş + Pixar/Mario parlak gözler
        const neckG = c.createRadialGradient(-12, -5, 2, -11, 0, 13);
        neckG.addColorStop(0, '#ffe885'); neckG.addColorStop(1, '#a86b14');
        c.fillStyle = neckG; c.beginPath(); c.ellipse(-11, 0, 10, 13.5, 0, 0, Math.PI * 2); c.fill();
        const bhG = c.createRadialGradient(-23, -7, 2, -20, -2, 13);
        bhG.addColorStop(0, '#4f3a2a'); bhG.addColorStop(0.7, '#261b14'); bhG.addColorStop(1, '#120c08');
        c.fillStyle = bhG; c.beginPath(); c.arc(-20, -2, 11.2, 0, Math.PI * 2); c.fill();
        // İri parlak göz + çift beyaz parıltı + sevimli yanak
        c.fillStyle = '#0d0b0a'; c.beginPath(); c.ellipse(-25, -4, 4.2, 5.2, -0.15, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#ffffff'; c.beginPath(); c.arc(-26.2, -6.2, 1.8, 0, Math.PI * 2); c.arc(-23.6, -2.2, 0.9, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(255,145,125,.55)'; c.beginPath(); c.ellipse(-22, 2.5, 3, 1.8, 0, 0, Math.PI * 2); c.fill();
        c.restore();
      });
    } else if (level.key === 'waterfall') {
      // Mario 3B yosunlu kanyon şelalesi (07-selale.jpg):
      // Hızlı enstantanede (1/250..1/4000) jilet gibi donmuş uçuşan su damlacıkları;
      // Yavaş enstantanede (1/8..4") gerçek dikey tül akışı + pamuksu uzun pozlama buğusu!
      drawLayerBlurred(ctx, W, H, subjFocusBlur, c => {
        if (img) drawCoverImg(c, img, W, H);
        else { c.fillStyle = '#1a332e'; c.fillRect(0, 0, W, H); }
      });

      // 0 = tamamen donmuş damlalar (<=1/250), 0.1..0.55 = uzayan su iplikleri (1/125..1/15), 0.65..1.0 = ipeksi gelin tülü (1/8..4")
      const silky = sh <= (1 / 240) ? 0
        : clamp(Math.log2(sh * 220) / 8.2, 0, 1);

      // 07-selale.jpg piksel doğrulamalı şelale su sütunu: üst dudak (0.445..0.562, y=0.268) -> gölet tabanı (0.41..0.595, y=0.775)
      const clipWaterfall = (c) => {
        c.beginPath();
        c.moveTo(W * 0.442, H * 0.265);
        c.lineTo(W * 0.564, H * 0.265);
        c.quadraticCurveTo(W * 0.585, H * 0.50, W * 0.605, H * 0.785);
        c.lineTo(W * 0.398, H * 0.785);
        c.quadraticCurveTo(W * 0.422, H * 0.50, W * 0.442, H * 0.265);
        c.closePath();
      };

      if (silky > 0.10 && img && typeof document !== 'undefined') {
        // A) Şelale sütununda dikey uzun pozlama ipeksi akış + yumuşak gelin tülü katmanları!
        ctx.save();
        clipWaterfall(ctx);
        ctx.clip();
        // Dikey çoklu örtüşen smear -> pütürlü su sıçramalarını pürüzsüz ipeğe çevirir
        const smSteps = 14;
        const smSpan = 18 + silky * 76;
        ctx.filter = `blur(${(silky * 3.8).toFixed(1)}px)`;
        ctx.globalAlpha = clamp(0.18 + silky * 0.11, 0.16, 0.32);
        for (let s = 0; s < smSteps; s++) {
          const dy = ((s / (smSteps - 1)) - 0.5) * smSpan + ((t * (16 + silky * 24)) % 14) - 7;
          drawCoverImg(ctx, img, W, H, 0, dy, 1);
        }
        ctx.filter = 'none';

        // Yarı saydam akışkan inci-beyaz & turkuaz gelin tülü şeritleri (yavaşladıkça güçlenir!)
        const veilAlpha = clamp((silky - 0.15) * 1.15, 0, 1);
        if (veilAlpha > 0.02) {
          // Yumuşak temel ipek parlaklığı
          const baseVeil = ctx.createLinearGradient(W * 0.42, H * 0.27, W * 0.59, H * 0.27);
          baseVeil.addColorStop(0, 'rgba(220,248,255,0)');
          baseVeil.addColorStop(0.22, `rgba(235,252,255,${(veilAlpha * 0.44).toFixed(3)})`);
          baseVeil.addColorStop(0.50, `rgba(255,255,255,${(veilAlpha * 0.62).toFixed(3)})`);
          baseVeil.addColorStop(0.78, `rgba(225,248,255,${(veilAlpha * 0.46).toFixed(3)})`);
          baseVeil.addColorStop(1, 'rgba(220,248,255,0)');
          ctx.globalAlpha = 1;
          ctx.fillStyle = baseVeil;
          ctx.fillRect(W * 0.39, H * 0.26, W * 0.23, H * 0.54);

          // 8 paralel akışkan ipek lifi (yukarıdan aşağı süzülen tül dokusu)
          for (let i = 0; i < 8; i++) {
            const fx = W * (0.445 + i * 0.0175);
            const flowY = ((t * (28 + (i % 3) * 10) + i * 37) % (H * 0.52));
            const sg = ctx.createLinearGradient(fx, H * 0.26, fx, H * 0.78);
            sg.addColorStop(0, `rgba(255,255,255,${(veilAlpha * 0.55).toFixed(3)})`);
            sg.addColorStop(0.5, `rgba(225,250,255,${(veilAlpha * 0.40).toFixed(3)})`);
            sg.addColorStop(1, `rgba(255,255,255,${(veilAlpha * 0.65).toFixed(3)})`);
            ctx.strokeStyle = sg;
            ctx.lineWidth = (4.5 + (i % 3) * 2.5) * (0.5 + silky * 0.7);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(fx, H * 0.268);
            ctx.quadraticCurveTo(fx + Math.sin(t * 1.4 + i) * 4, H * 0.52, fx + (i - 3.5) * 4.2, H * 0.785);
            ctx.stroke();
            // İpek lifi üzerinde yavaşça aşağı kayan yumuşak parıltı
            const glY = H * 0.27 + flowY;
            const pg = ctx.createLinearGradient(fx, glY - 26, fx, glY + 26);
            pg.addColorStop(0, 'rgba(255,255,255,0)');
            pg.addColorStop(0.5, `rgba(255,255,255,${(veilAlpha * 0.48).toFixed(3)})`);
            pg.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.strokeStyle = pg; ctx.lineWidth = 5;
            ctx.beginPath(); ctx.moveTo(fx, glY - 26); ctx.lineTo(fx, glY + 26); ctx.stroke();
          }
        }
        ctx.restore();

        // B) Gölet tabanında uzun pozlama pamuksu sis / ipeksi su yüzeyi!
        const mistAmt = clamp((silky - 0.12) * 1.15, 0, 1);
        if (mistAmt > 0.02) {
          ctx.save();
          // Gölet yüzeyini yumuşatan yatay pürüzsüzleştirme
          const poolG = ctx.createRadialGradient(W * 0.505, H * 0.78, 16, W * 0.505, H * 0.78, W * 0.24);
          poolG.addColorStop(0, `rgba(248,255,255,${(mistAmt * 0.78).toFixed(3)})`);
          poolG.addColorStop(0.42, `rgba(218,248,252,${(mistAmt * 0.46).toFixed(3)})`);
          poolG.addColorStop(0.75, `rgba(175,235,240,${(mistAmt * 0.20).toFixed(3)})`);
          poolG.addColorStop(1, 'rgba(175,235,240,0)');
          ctx.fillStyle = poolG;
          ctx.beginPath(); ctx.ellipse(W * 0.505, H * 0.78, W * 0.24, H * 0.10, 0, 0, Math.PI * 2); ctx.fill();

          // Orta kaya basamağında tül köpük bulutu (y = 0.50)
          const midMist = ctx.createRadialGradient(W * 0.505, H * 0.50, 8, W * 0.505, H * 0.50, W * 0.10);
          midMist.addColorStop(0, `rgba(255,255,255,${(mistAmt * 0.52).toFixed(3)})`);
          midMist.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = midMist;
          ctx.beginPath(); ctx.ellipse(W * 0.505, H * 0.50, W * 0.105, H * 0.055, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }

      // C) Hızlı ve orta enstantanede (silky < 0.65): Havada DONMUŞ parlak su damlaları & sıçrama incileri!
      const dropVis = clamp(1 - silky * 1.55, 0, 1);
      if (dropVis > 0.02) {
        ctx.save();
        // Hızlı enstantanede yuvarlak cam gibi donuk damlalar; 1/125..1/30'da dikey uzayan su izleri!
        const streakLen = sh <= (1 / 500) ? 0 : clamp(sh * 580, 0, 22);
        // 1. Şelale gövdesinden düşen canlı parıltılı damlalar (38 adet)
        for (let i = 0; i < 38; i++) {
          const seed = (i * 0.6180339) % 1;
          const speed = 0.42 + (i % 5) * 0.09;
          const prog = (t * speed + seed) % 1;
          const xSpan = 0.10 + prog * 0.05;
          const dx = W * (0.504 + (((i * 37) % 100) / 100 - 0.5) * xSpan);
          const dy = H * (0.275 + prog * 0.495);
          const r = 1.6 + (i % 3) * 0.85;
          ctx.fillStyle = `rgba(255,255,255,${(dropVis * 0.90).toFixed(3)})`;
          ctx.strokeStyle = `rgba(180,238,255,${(dropVis * 0.65).toFixed(3)})`;
          ctx.lineWidth = 1;
          if (streakLen < 2.2) {
            ctx.beginPath(); ctx.arc(dx, dy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          } else {
            ctx.lineCap = 'round';
            ctx.strokeStyle = `rgba(245,253,255,${(dropVis * 0.78).toFixed(3)})`;
            ctx.lineWidth = r * 1.15;
            ctx.beginPath(); ctx.moveTo(dx, dy - streakLen * 0.5); ctx.lineTo(dx, dy + streakLen * 0.5); ctx.stroke();
          }
        }
        // 2. Gölet çarpmasından ve orta basamaktan dışa sıçrayan parabolik inci damlacıklar (28 adet)
        for (let i = 0; i < 28; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          const isMid = i < 10;
          const baseX = W * (isMid ? 0.505 : 0.504) + side * W * (isMid ? 0.048 : 0.062);
          const baseY = H * (isMid ? 0.505 : 0.755);
          const phase = (t * (0.95 + (i % 4) * 0.18) + i * 0.31) % 1;
          const vx = side * (22 + (i % 7) * 14);
          const vy = -(26 + (i % 5) * 11);
          const gx = 92;
          const px = baseX + vx * phase;
          const py = baseY + vy * phase + 0.5 * gx * phase * phase;
          const fade = Math.sin(phase * Math.PI);
          const r = 1.5 + (i % 3) * 0.8;
          ctx.fillStyle = `rgba(255,255,255,${(dropVis * fade * 0.95).toFixed(3)})`;
          if (streakLen < 2.2) {
            ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
            // Küçük cam parıltısı
            ctx.fillStyle = `rgba(195,245,255,${(dropVis * fade * 0.75).toFixed(3)})`;
            ctx.beginPath(); ctx.arc(px - 0.6, py - 0.6, r * 0.45, 0, Math.PI * 2); ctx.fill();
          } else {
            const tvx = vx * 0.02 * (streakLen / 4);
            const tvy = (vy + gx * phase) * 0.02 * (streakLen / 4);
            ctx.strokeStyle = `rgba(245,253,255,${(dropVis * fade * 0.82).toFixed(3)})`;
            ctx.lineWidth = r; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(px - tvx, py - tvy); ctx.lineTo(px + tvx, py + tvy); ctx.stroke();
          }
        }
        ctx.restore();
      }
    } else if (level.key === 'panning') {
      // GERÇEK PAN ÇEKİM FİZİĞİ (08-panning.jpg):
      // - Kamera SABİTKEN (panVel ≈ 0): Evler 100% NET kalır, bisikletli yavaş enstantanede BULANIK geçer!
      // - Kamera BİSİKLETLİYLE AYNI HIZDA KAYDIRILIRKEN (panVel ≈ 0.25): Evler hız çizgisine dönüşür, BİSİKLETLİ JİLET GİBİ NETLEŞİR!
      const panX = cam.panX || 0.5;
      const panVel = cam.panVel || 0; // ekran genişliği / sn (+ sağa kaydırma)
      const BIKE_VEL = 0.25;          // bisikletlinin gerçek yatay hızı (getSceneMotion ile birebir)
      const bikeX = motion.bikeX;
      const isPanSpeed = sh >= (1 / 85) && sh <= (1 / 12);

      // İki gerçek bağıl hız + doğal insan eli pan toleransı:
      // 1) Arka plan (evler) yalnızca KAMERA HAREKET EDERSE (|panVel| > 0) yatay hız çizgisine dönüşür!
      // 2) Bisikletli: Kamera hızı bisikletliye yaklaştığında (doğal pan eşleşme penceresi) 0 px JİLET GİBİ NETLEŞİR;
      //    hız farkı pencereyi aşarsa (veya kamera sabitken) bisikletli belirgin biçimde bulanıklaşır!
      const bgRelSpeed = Math.abs(panVel);
      const slowPenalty = sh > (1 / 12) ? clamp((1 / 15) / sh, 0.22, 1) : 1;
      const matchTol = (cam.burst ? 0.105 : 0.085) * slowPenalty;
      const rawBikeDiff = Math.abs(BIKE_VEL - panVel);
      const excessBikeSpeed = Math.max(0, rawBikeDiff - matchTol);
      const bgSpreadPx = clamp(bgRelSpeed * sh * 3200, 0, 145);
      const bikeSpreadPx = clamp(excessBikeSpeed * sh * 2800, 0, 118);
      const bgShift = (panX - 0.5) * -170;

      if (img) {
        const bgTaps = bgSpreadPx < 2.2 ? 1 : (bgSpreadPx < 14 ? 7 : (bgSpreadPx < 36 ? 11 : 15));
        ctx.save();
        for (let k = 0; k < bgTaps; k++) {
          const off = bgTaps === 1 ? 0 : ((k / (bgTaps - 1)) - 0.5) * bgSpreadPx;
          ctx.globalAlpha = k === 0 ? 1 : (1 / (k + 1));
          drawCoverImg(ctx, img, W, H, bgShift + off, 0, 1.24);
        }
        // Güçlü pan hareketinde arka planda ince yatay hız izleri parıltısı
        if (bgSpreadPx > 14) {
          const lineAmt = clamp((bgSpreadPx - 14) / 42, 0, 0.55);
          ctx.globalAlpha = 1;
          for (let i = 0; i < 16; i++) {
            const ly = H * (0.12 + ((i * 37) % 72) / 100);
            const lx = ((i * 193 - panX * W * 1.4) % (W + 240) + (W + 240)) % (W + 240) - 120;
            const lw = 45 + bgSpreadPx * 1.6;
            const lg = ctx.createLinearGradient(lx, ly, lx + lw, ly);
            lg.addColorStop(0, 'rgba(255,245,220,0)');
            lg.addColorStop(0.5, `rgba(255,242,210,${(lineAmt * 0.34).toFixed(3)})`);
            lg.addColorStop(1, 'rgba(255,245,220,0)');
            ctx.strokeStyle = lg; ctx.lineWidth = 1.6 + (i % 2);
            ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + lw, ly); ctx.stroke();
          }
        }
        ctx.restore();
      } else {
        ctx.fillStyle = '#384654'; ctx.fillRect(0, 0, W, H);
      }

      // Yarış bisikletlisi asfalt şeritte doğal olarak soldan sağa gider (mouse çerçevesi 1:1 bisikletliyi kovalar!)
      const relX = bikeX * W;
      const boxX = clamp(panX, 0.08, 0.92) * W;
      const by = H * 0.78;
      const matchErr = Math.abs(bikeX - panX);
      const bikeBlurTaps = bikeSpreadPx < 2.2 ? 1 : (bikeSpreadPx < 12 ? 5 : (bikeSpreadPx < 30 ? 7 : 11));
      const cycSp = SUBJECT_SPRITES.cyclist;
      for (let k = 0; k < bikeBlurTaps; k++) {
        const off = bikeBlurTaps === 1 ? 0 : ((k / (bikeBlurTaps - 1)) - 0.5) * bikeSpreadPx;
        ctx.save(); ctx.globalAlpha = 1 / bikeBlurTaps; ctx.translate(relX + off, by);
        const ped = t * 13;
        // Yumuşak 3B asfalt gölgesi
        ctx.fillStyle = 'rgba(12,14,20,.42)';
        ctx.beginPath(); ctx.ellipse(0, 52, 86, 11, 0, 0, Math.PI * 2); ctx.fill();
        if (cycSp) {
          const bob = Math.sin(ped) * 1.8;
          const sprH = 164;
          const sprW = sprH * (cycSp.sw / cycSp.sh);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(cycSp.canvas, cycSp.sx, cycSp.sy, cycSp.sw, cycSp.sh, -sprW * 0.50, -sprH + 56 + bob, sprW, sprH);
          // Dönen jant hareket hissi (ince yarı saydam parlama halkaları)
          if (sh > 1 / 500) {
            ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 2.2;
            [-sprW * 0.29, sprW * 0.26].forEach(wx => {
              ctx.beginPath(); ctx.arc(wx, 23 + bob, 26, ped, ped + 1.8); ctx.stroke();
              ctx.beginPath(); ctx.arc(wx, 23 + bob, 26, ped + Math.PI, ped + Math.PI + 1.8); ctx.stroke();
            });
          }
          ctx.restore();
          continue;
        }
        // Yedek bisiklet çizimi (sprite yüklenene kadar)
        ctx.fillStyle = '#eb3428';
        ctx.beginPath(); ctx.arc(-40, 23, 24, 0, Math.PI * 2); ctx.arc(40, 23, 24, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      if (!opts.snapshot) {
        // Birebir gerçek görsel netlik koşulu: bisikletli 0 px NET + arka plan akıyor + çerçeve içinde -> PARLAK YEŞİL!
        const bikeSharpNow = bikeSpreadPx <= 0.5;
        const bgStreakingNow = bgSpreadPx >= 9.0;
        const velMatched = panVel >= 0.12 && bikeSharpNow;
        const onBike = matchErr <= (cam.burst ? 0.16 : 0.135) && motion.inZone;
        const locked = onBike && isPanSpeed && velMatched && bgStreakingNow;
        const boxCol = locked ? '#5ef296' : (onBike && velMatched ? '#ffd366' : '#f2c777');
        const fw = 192, fh = 152;
        const fx0 = boxX - fw / 2, fy0 = by - 84;
        const fx1 = fx0 + fw, fy1 = fy0 + fh;
        const arm = 24;

        ctx.save();
        // Koyu kontrast kontur (parlak binalar üzerinde çerçeve net seçilsin)
        ctx.strokeStyle = 'rgba(0,0,0,0.58)';
        ctx.lineWidth = locked ? 8.5 : 7.0;
        ctx.strokeRect(fx0, fy0, fw, fh);

        // Kalın ana takip çerçevesi (mouse'u 1:1 takip eder!)
        ctx.strokeStyle = boxCol;
        ctx.lineWidth = locked ? 5.0 : 4.0;
        ctx.strokeRect(fx0, fy0, fw, fh);

        // Kalın köşe L-parantezleri
        ctx.strokeStyle = locked ? '#ffffff' : boxCol;
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'square';
        ctx.beginPath();
        ctx.moveTo(fx0, fy0 + arm); ctx.lineTo(fx0, fy0); ctx.lineTo(fx0 + arm, fy0);
        ctx.moveTo(fx1 - arm, fy0); ctx.lineTo(fx1, fy0); ctx.lineTo(fx1, fy0 + arm);
        ctx.moveTo(fx0, fy1 - arm); ctx.lineTo(fx0, fy1); ctx.lineTo(fx0 + arm, fy1);
        ctx.moveTo(fx1 - arm, fy1); ctx.lineTo(fx1, fy1); ctx.lineTo(fx1, fy1 - arm);
        ctx.stroke();

        // Alt canlı Pan Hız Eşleşme Çubuğu (Çerçevenin hemen altında birlikte akar!)
        const barW = 186, barH = 20;
        const bx0 = clamp(boxX - barW / 2, 10, W - barW - 10), by0 = fy1 + 8;
        ctx.fillStyle = 'rgba(10,13,11,0.88)';
        roundRect(ctx, bx0, by0, barW, barH, 6); ctx.fill();
        ctx.strokeStyle = locked ? 'rgba(94,242,150,0.65)' : 'rgba(255,255,255,0.20)'; ctx.lineWidth = 1.2; ctx.stroke();
        const ratio = clamp(panVel / BIKE_VEL, 0, 1.5);
        const fillW = clamp(ratio / 1.5, 0, 1) * (barW - 6);
        ctx.fillStyle = locked ? '#52e087' : (velMatched ? '#e8b658' : '#7b8288');
        roundRect(ctx, bx0 + 3, by0 + 3, Math.max(4, fillW), barH - 6, 4); ctx.fill();
        // İdeal bisiklet hızı hedef çizgisi (ratio = 1.0 -> 2/3 noktası)
        const targetX = bx0 + 3 + (1 / 1.5) * (barW - 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(targetX - 1, by0 + 1, 2.2, barH - 2);
        ctx.font = '700 10px ui-monospace,monospace';
        ctx.fillStyle = '#f8f5ee';
        ctx.textAlign = 'center';
        const statusTxt = panVel < 0.04
          ? 'BİSİKLETLİYLE SAĞA KAYDIR →'
          : (locked ? '✓ NET & EŞLEŞTİ — ÇEK!' : (!onBike ? 'ÇERÇEVEYİ BİSİKLETLİDE TUT' : (panVel < BIKE_VEL ? 'BİRAZ DAHA HIZLI KAYDIR →' : 'BİRAZ YAVAŞLA ←')));
        ctx.fillText(statusTxt, bx0 + barW / 2, by0 + 13.5);
        ctx.restore();
      }
    } else if (level.key === 'bird') {
      // Gerçek Alp gökyüzü ve bulut fotoğrafı (09-kus.jpg) + süzülen atmaca
      if (img) drawCoverImg(ctx, img, W, H);
      else { ctx.fillStyle = '#2d68a0'; ctx.fillRect(0, 0, W, H); }

      const bx = motion.birdX * W;
      const by = motion.birdY * H;
      const flap = Math.sin(t * 10.5) * 26;
      const blurTaps = sh > (1 / 1200) ? 7 : 1;
      const spread = clamp(sh * 1800, 0, 58);
      const birdBlur = subjFocusBlur + (cam.af !== 'AF-C' ? 2.8 : 0);
      const birdFrames = SUBJECT_SPRITES.birdFrames;
      // 6 vuruşlu pürüzsüz kanat çırpma döngüsü: Yukarı(0) -> Orta-Yukarı(1) -> Düz(2) -> Aşağı(3) -> Düz(2) -> Orta-Yukarı(1)
      const birdSeq = [0, 1, 2, 3, 2, 1];
      const wingIdx = birdSeq[Math.floor(t * 11) % birdSeq.length];

      drawLayerBlurred(ctx, W, H, birdBlur, c => {
        for (let k = 0; k < blurTaps; k++) {
          const off = blurTaps === 1 ? 0 : ((k / (blurTaps - 1)) - 0.5) * spread;
          c.save(); c.globalAlpha = 1 / blurTaps; c.translate(bx + off, by);
          if (birdFrames && birdFrames[wingIdx]) {
            const sp = birdFrames[wingIdx];
            const bSize = 158;
            const tiltPitch = Math.cos(t * 2.6) * 0.08;
            c.rotate(tiltPitch);
            c.imageSmoothingEnabled = true;
            c.imageSmoothingQuality = 'high';
            c.drawImage(sp.canvas, 0, 0, sp.sw, sp.sh, -bSize / 2, -bSize / 2, bSize, bSize);
            c.restore();
            continue;
          }
          c.scale(1.12, 1.12);
          // 3B çizgili kuyruk yelpazesi
          const tailG = c.createLinearGradient(-20, 4, -64, 14);
          tailG.addColorStop(0, '#784e2d'); tailG.addColorStop(1, '#3d2413');
          c.fillStyle = tailG;
          c.beginPath(); c.moveTo(-20, 3); c.lineTo(-64, 18); c.quadraticCurveTo(-66, 6, -58, -4); c.closePath(); c.fill();
          c.strokeStyle = '#f2d39c'; c.lineWidth = 2.2;
          c.beginPath(); c.moveTo(-54, 14); c.lineTo(-50, -2); c.stroke();
          // 3B Mario tarzı hacimli kanatlar + sıcak güneş rim ışığı
          const wg = c.createLinearGradient(0, -44, 0, 20);
          wg.addColorStop(0, '#593820'); wg.addColorStop(0.45, '#99653c'); wg.addColorStop(1, '#e6bd88');
          c.fillStyle = wg;
          c.beginPath();
          c.moveTo(-12, 0);
          c.quadraticCurveTo(-58, -46 + flap, -108, -18 + flap * 1.18);
          c.quadraticCurveTo(-54, 18, -6, 12);
          c.closePath(); c.fill();
          c.strokeStyle = 'rgba(255,235,190,.65)'; c.lineWidth = 2;
          c.beginPath(); c.moveTo(-14, -2); c.quadraticCurveTo(-58, -44 + flap, -104, -18 + flap * 1.15); c.stroke();
          c.beginPath();
          c.moveTo(8, 0);
          c.quadraticCurveTo(56, -42 - flap * 0.8, 104, -14 - flap);
          c.quadraticCurveTo(50, 18, 6, 12);
          c.closePath(); c.fill();
          c.strokeStyle = 'rgba(255,235,190,.65)'; c.lineWidth = 2;
          c.beginPath(); c.moveTo(10, -2); c.quadraticCurveTo(56, -40 - flap * 0.8, 100, -14 - flap); c.stroke();
          // 3B gövde & krem göğüs tüyleri
          const bgBird = c.createRadialGradient(4, -2, 3, 2, 4, 34);
          bgBird.addColorStop(0, '#fce6c2'); bgBird.addColorStop(0.55, '#b88352'); bgBird.addColorStop(1, '#54341e');
          c.fillStyle = bgBird; c.beginPath(); c.ellipse(0, 4, 32, 13.5, -0.05, 0, Math.PI * 2); c.fill();
          // 3B beyaz-kahverengi baş + parlak altın gaga + keskin göz parıltısı
          const hdG = c.createRadialGradient(26, -3, 2, 24, 1, 13);
          hdG.addColorStop(0, '#fff7e6'); hdG.addColorStop(0.65, '#cfa06e'); hdG.addColorStop(1, '#613c22');
          c.fillStyle = hdG; c.beginPath(); c.arc(24, 1, 11.2, 0, Math.PI * 2); c.fill();
          const bkG = c.createLinearGradient(32, -2, 44, 10);
          bkG.addColorStop(0, '#ffe86b'); bkG.addColorStop(1, '#d98a18');
          c.fillStyle = bkG; c.beginPath(); c.moveTo(32, -2); c.quadraticCurveTo(47, 1, 42, 11); c.quadraticCurveTo(36, 8, 32, 6); c.closePath(); c.fill();
          c.fillStyle = '#181410'; c.beginPath(); c.arc(27.5, -1, 3.1, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#ffffff'; c.beginPath(); c.arc(28.4, -2.1, 1.2, 0, Math.PI * 2); c.fill();
          c.restore();
        }
      });
    } else if (level.key === 'night') {
      // Mario 3B gece gökdelenleri ve kıvrımlı köprü otoyolu (10-gece.jpg)!
      drawLayerBlurred(ctx, W, H, subjFocusBlur, c => {
        if (img) drawCoverImg(c, img, W, H);
        else { c.fillStyle = '#0d1324'; c.fillRect(0, 0, W, H); }
      });

      // Köprünün 3 parçalı gerçek S-eğrisi (10-gece.jpg piksel doğrulamalı):
      // u=0.00 sağ-alt ön plan -> u=0.33 sol viraj -> u=0.67 sağ S-virajı -> u=1.00 uzak şehir ufku
      const innerCenter = [
        [[1.02, 0.808], [0.68, 0.752], [0.32, 0.685], [0.232, 0.595]],
        [[0.232, 0.595], [0.205, 0.542], [0.348, 0.500], [0.405, 0.463]],
        [[0.405, 0.463], [0.422, 0.449], [0.394, 0.438], [0.362, 0.430]]
      ];
      const outerCenter = [
        [[1.02, 0.915], [0.60, 0.828], [0.18, 0.728], [0.145, 0.618]],
        [[0.145, 0.618], [0.130, 0.552], [0.305, 0.498], [0.382, 0.460]],
        [[0.382, 0.460], [0.402, 0.448], [0.380, 0.437], [0.352, 0.430]]
      ];
      const evalMultiBez = (segs, u) => {
        const n = segs.length;
        const scaled = clamp(u, 0, 0.9999) * n;
        const idx = Math.floor(scaled);
        const tLoc = scaled - idx;
        const p = segs[idx];
        const mu = 1 - tLoc;
        return [
          mu * mu * mu * p[0][0] + 3 * mu * mu * tLoc * p[1][0] + 3 * mu * tLoc * tLoc * p[2][0] + tLoc * tLoc * tLoc * p[3][0],
          mu * mu * mu * p[0][1] + 3 * mu * mu * tLoc * p[1][1] + 3 * mu * tLoc * tLoc * p[2][1] + tLoc * tLoc * tLoc * p[3][1]
        ];
      };
      const evalTangent = (segs, u) => {
        const eps = 0.006;
        const a = evalMultiBez(segs, Math.max(0, u - eps));
        const b = evalMultiBez(segs, Math.min(1, u + eps));
        const dx = (b[0] - a[0]) * W;
        const dy = (b[1] - a[1]) * H;
        const len = Math.hypot(dx, dy) || 1;
        return [dx / len, dy / len];
      };
      const perspScale = (u) => 0.13 + 0.87 * Math.pow(1 - clamp(u, 0, 1), 1.9);

      // Gerçekçi enstantane fiziği (1/4000 -> 4"):
      // - 1/4000..1/250: Arabalar jilet gibi net, ışık izi YOK (sadece far/stop parıltısı)
      // - 1/125..1/30:   Arabalar yol eğrisi boyunca hafif->orta bulanıklaşır, kısa ışık şeritleri belirir
      // - 1/15..1/4:     Arabalar iyice uzayıp yarı saydam hayalete dönüşür, parlak çift ışık izleri uzar
      // - 1/2..4":       Arabalar tamamen kaybolur, köprü boyunca ipeksi kesintisiz neon ışık nehirleri kalır!
      const blurSpan = sh <= (1 / 240) ? 0
        : clamp(Math.pow(sh * 125, 0.72) * 0.0135, 0.008, 0.30);
      const trailSpan = sh <= (1 / 240) ? 0
        : clamp(Math.pow(sh * 125, 0.82) * 0.016, 0.010, 0.68);
      const carAlpha = sh <= (1 / 240) ? 1.0
        : sh <= (1 / 120) ? 0.96
        : sh <= (1 / 55) ? 0.88
        : sh <= (1 / 28) ? 0.74
        : sh <= (1 / 14) ? 0.54
        : sh <= (1 / 7) ? 0.34
        : sh <= (1 / 3.5) ? 0.16
        : sh <= 0.55 ? 0.04
        : 0;
      const carTaps = blurSpan <= 0 ? 1
        : (sh <= (1 / 120) ? 3 : (sh <= (1 / 55) ? 5 : (sh <= (1 / 28) ? 7 : (sh <= (1 / 14) ? 9 : 11))));
      const fullRibbonAlpha = sh < 0.45 ? 0
        : clamp((Math.log2(sh * 2.4)) / 3.2, 0.22, 1.0);

      // Eğriye tam oturan perspektifli çift far / stop ışık izi çizer
      const drawTwinTrail = (segs, uStart, uEnd, isIncoming, strength, laneOff) => {
        const uA = clamp(uStart, 0, 1);
        const uB = clamp(uEnd, 0, 1);
        const span = Math.abs(uB - uA);
        if (span < 0.003 || strength <= 0.01) return;
        const steps = Math.max(8, Math.round(span * 42));
        const glowCol = isIncoming ? 'rgba(255,212,120,' : 'rgba(255,52,42,';
        const coreCol = isIncoming ? 'rgba(255,248,218,' : 'rgba(255,140,120,';
        const lOff = laneOff || 0;
        [-1, 1].forEach(side => {
          const pts = [];
          for (let i = 0; i <= steps; i++) {
            const frac = i / steps;
            const u = uA + (uB - uA) * frac;
            const pt = evalMultiBez(segs, u);
            const tg = evalTangent(segs, u);
            const sc = perspScale(u);
            // Normal yönüyle aracın şerit konumu + iki far/stop arası perspektifli genişlik
            const nx = -tg[1], ny = tg[0];
            const centerOff = lOff * 10 * sc;
            const halfGap = 7.2 * sc;
            pts.push([
              pt[0] * W + nx * (centerOff + side * halfGap),
              pt[1] * H + ny * (centerOff + side * halfGap) - 14 * sc,
              sc, frac
            ]);
          }
          // Dış neon hale
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (let i = 0; i < pts.length - 1; i++) {
            const p0 = pts[i], p1 = pts[i + 1];
            const sc = (p0[2] + p1[2]) * 0.5;
            // Kuyruğa doğru yumuşak sönüm (tam şerit hariç)
            const fade = span > 0.92 ? 1 : (0.18 + 0.82 * Math.sin(Math.min(1, p1[3] * 1.15) * Math.PI * 0.5));
            ctx.beginPath();
            ctx.moveTo(p0[0], p0[1]);
            ctx.lineTo(p1[0], p1[1]);
            ctx.strokeStyle = `${glowCol}${(strength * fade * 0.36).toFixed(3)})`;
            ctx.lineWidth = Math.max(2.4, (7 + 9 * strength) * sc);
            ctx.stroke();
            ctx.strokeStyle = `${coreCol}${(strength * fade * 0.92).toFixed(3)})`;
            ctx.lineWidth = Math.max(1.1, (2.2 + 2.4 * strength) * sc);
            ctx.stroke();
          }
        });
      };

      ctx.save();
      // 1) Uzun pozlamada (1/2" - 4") köprü boyunca kesintisiz ipeksi ışık nehirleri
      if (fullRibbonAlpha > 0) {
        drawTwinTrail(innerCenter, 0, 1, true, fullRibbonAlpha);
        drawTwinTrail(outerCenter, 0, 1, false, fullRibbonAlpha);
      }

      // 2) Trafik araç listesi (2 gelen iç şerit + 2 giden dış şerit) -> şerit içi eşit hız & 0.50 faz farkıyla ASLA çarpışmazlar!
      const carsSp = SUBJECT_SPRITES.cars;
      const fleet = [
        // İç şerit: u=1 -> u=0 (şehir yönünden kameraya doğru GELEN — ön 3/4, beyaz farlar!)
        { segs: innerCenter, incoming: true,  model: 0, phase: 0.10, speed: 0.135, laneOff: 0 },
        { segs: innerCenter, incoming: true,  model: 1, phase: 0.60, speed: 0.135, laneOff: 0 },
        // Dış şerit: u=0 -> u=1 (kameradan uzaklaşıp şehre doğru GİDEN — arka 3/4, kırmızı stoplar!)
        { segs: outerCenter, incoming: false, model: 2, phase: 0.25, speed: 0.145, laneOff: 0 },
        { segs: outerCenter, incoming: false, model: 0, phase: 0.75, speed: 0.145, laneOff: 0 }
      ].map(v => {
        const raw = (t * v.speed + v.phase) % 1;
        const u = v.incoming ? (1 - raw) : raw; // incoming: 1 -> 0, outgoing: 0 -> 1
        return Object.assign({}, v, { u });
      }).sort((a, b) => b.u - a.u); // Büyük u (uzak) önce, küçük u (yakın) üstte!

      // Araç gövdesini belirli bir u konumuna çizer
      const drawSingleCarAt = (v, uPos, alphaMul) => {
        const pt = evalMultiBez(v.segs, uPos);
        const tg = evalTangent(v.segs, uPos); // u artarkenki teğet
        const sc = perspScale(uPos);
        // Hareket yönü teğeti: incoming'de u azalır -> (-tg[0], -tg[1])
        const mdx = v.incoming ? -tg[0] : tg[0];
        const mdy = v.incoming ? -tg[1] : tg[1];
        const nx = -tg[1], ny = tg[0];
        const px = pt[0] * W + nx * (v.laneOff * 10 * sc);
        const py = pt[1] * H + ny * (v.laneOff * 10 * sc);
        const carH = 54 * sc;
        // Sprite yön uyumu:
        // Front sprite doğal olarak sağ-alta (mdx > 0) bakar -> sol viraj üstünde (mdx < 0) aynala!
        // Rear sprite doğal olarak sol-yukarı (mdx < 0) gider -> üst virajda (mdx > 0) aynala!
        const flipX = v.incoming ? (mdx < -0.05 ? -1 : 1) : (mdx > 0.05 ? -1 : 1);
        const tiltRad = clamp(mdy * 0.10, -0.09, 0.09) * flipX;
        const bob = Math.sin(t * 22 + v.phase * 10) * 0.8 * sc;
        // Uzak şehir ufkuna girerken (u > 0.85) yumuşakça gözden kaybolur
        const horizonFade = uPos > 0.85 ? clamp((1 - uPos) / 0.15, 0, 1) : 1;
        const effAlpha = alphaMul * horizonFade;
        if (effAlpha <= 0.01) return;

        ctx.save();
        ctx.globalAlpha = effAlpha;
        ctx.translate(px, py + bob);

        // Asfalt temas gölgesi
        ctx.fillStyle = 'rgba(6,8,16,.58)';
        ctx.beginPath();
        ctx.ellipse(0, 2 * sc, carH * 0.62, carH * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();

        const sp = carsSp ? (v.incoming ? carsSp.front[v.model] : carsSp.rear[v.model]) : null;
        if (sp) {
          const carW = carH * (sp.sw / sp.sh);
          ctx.save();
          ctx.rotate(tiltRad);
          ctx.scale(flipX, 1);
          // Gece köprü ışığına uyumlu yumuşak gece tonlaması
          ctx.filter = 'brightness(0.76) contrast(1.06) saturate(0.92)';
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(sp.canvas, sp.sx, sp.sy, sp.sw, sp.sh, -carW * 0.50, -carH * 0.92, carW, carH);
          ctx.filter = 'none';
          ctx.restore();
        } else {
          // Sprite yüklenirken minimal yedek gövde
          ctx.fillStyle = v.model === 0 ? '#e5b82e' : (v.model === 1 ? '#42b8a0' : '#d63a30');
          roundRect(ctx, -carH * 0.55, -carH * 0.72, carH * 1.1, carH * 0.64, carH * 0.22);
          ctx.fill();
        }

        // Far / stop canlı ışık parlaması (hızlı enstantanede net nokta ışıkları + ön asfalt hüzmesi!)
        const lampOffX = (v.incoming ? 0.34 : 0.30) * carH * flipX;
        const lampY = -0.30 * carH;
        const sepX = 0.22 * carH * flipX;
        const sepY = 0.08 * carH;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        if (v.incoming) {
          // Asfalta düşen kısa sıcak far hüzmesi
          const beamX = lampOffX + mdx * 24 * sc;
          const beamY = lampY + mdy * 24 * sc + 5 * sc;
          const bm = ctx.createRadialGradient(beamX, beamY, 1.5 * sc, beamX, beamY, 28 * sc);
          bm.addColorStop(0, `rgba(255,232,165,${0.32 * alphaMul})`);
          bm.addColorStop(1, 'rgba(255,220,130,0)');
          ctx.fillStyle = bm;
          ctx.beginPath(); ctx.ellipse(beamX, beamY, 26 * sc, 10 * sc, Math.atan2(mdy, mdx), 0, Math.PI * 2); ctx.fill();
        }
        [[lampOffX - sepX * 0.45, lampY + sepY], [lampOffX + sepX * 0.55, lampY - sepY * 0.35]].forEach(([lx, ly]) => {
          const rGlow = Math.max(3.2, (v.incoming ? 10 : 9.5) * sc);
          const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, rGlow);
          if (v.incoming) {
            lg.addColorStop(0, `rgba(255,252,232,${0.95 * alphaMul})`);
            lg.addColorStop(0.35, `rgba(255,220,135,${0.55 * alphaMul})`);
            lg.addColorStop(1, 'rgba(255,200,90,0)');
          } else {
            lg.addColorStop(0, `rgba(255,155,135,${0.95 * alphaMul})`);
            lg.addColorStop(0.38, `rgba(255,46,38,${0.62 * alphaMul})`);
            lg.addColorStop(1, 'rgba(255,30,24,0)');
          }
          ctx.fillStyle = lg;
          ctx.beginPath(); ctx.arc(lx, ly, rGlow, 0, Math.PI * 2); ctx.fill();
        });
        ctx.restore();
        ctx.restore();
      };

      fleet.forEach(v => {
        const dirSign = v.incoming ? -1 : 1; // hareket yönünde u değişimi
        // A) Enstantaneye göre arabanın arkasından uzayan kavisli far / stop ışık izi
        if (trailSpan > 0) {
          const uTail = v.u - dirSign * trailSpan;
          const trailStrength = clamp(0.32 + Math.pow(sh * 60, 0.45) * 0.45, 0.32, 1.0);
          drawTwinTrail(v.segs, uTail, v.u, v.incoming, trailStrength, v.laneOff);
        }
        // B) Araç gövdesi: hızlıda tamamen net, yavaşladıkça eğri boyunca çoklu bulanık iz -> 1"+ tamamen kaybolur!
        if (carAlpha > 0.01) {
          if (carTaps === 1) {
            drawSingleCarAt(v, v.u, carAlpha);
          } else {
            // Çoklu hareket bulanıklığı: önde en belirgin, arkaya doğru uzayıp eriyen araba izi
            for (let k = carTaps - 1; k >= 0; k--) {
              const frac = k / (carTaps - 1); // 0 = araç başı, 1 = kuyruk ucu
              const uSample = clamp(v.u - dirSign * blurSpan * frac, 0.002, 0.998);
              const wAlpha = carAlpha * (1.28 / carTaps) * (1 - frac * 0.58);
              drawSingleCarAt(v, uSample, clamp(wAlpha, 0.02, 0.95));
            }
          }
        }
      });
      ctx.restore();
    } else if (level.key === 'hdr') {
      // Mario 3B antik kesme taş kemer ve gün batımı kanyonu (11-hdr.jpg)!
      // Kemer açıklığı maskesi: cx=0.50, cy=0.47, rx=0.155*W, ry=0.245*H, taban y=0.745*H
      drawLayerBlurred(ctx, W, H, subjFocusBlur, c => {
        if (img) drawCoverImg(c, img, W, H);
        else { c.fillStyle = '#3c2e24'; c.fillRect(0, 0, W, H); }
      });
      if (!isHdrMerged) {
        const archPath = () => {
          ctx.beginPath();
          ctx.moveTo(W * 0.345, H * 0.745);
          ctx.lineTo(W * 0.345, H * 0.47);
          ctx.ellipse(W * 0.50, H * 0.47, W * 0.155, H * 0.245, 0, Math.PI, 0, false);
          ctx.lineTo(W * 0.655, H * 0.745);
          ctx.closePath();
        };
        // 1. Kemer İÇİ (Gün batımı): -2 EV'de zengin detaylı, 0 EV'de parlak, +2 EV'de patlak beyaz!
        ctx.save();
        archPath(); ctx.clip();
        if (meterEV > -0.6) {
          const blow = clamp((meterEV + 0.6) / 2.7, 0, 0.94);
          ctx.fillStyle = `rgba(255,252,242,${blow})`;
          ctx.fillRect(0, 0, W, H);
        } else if (meterEV < -2.3) {
          const dk = clamp((-meterEV - 2.3) / 2.2, 0, 0.65);
          ctx.fillStyle = `rgba(8,6,12,${dk})`;
          ctx.fillRect(0, 0, W, H);
        }
        ctx.restore();

        // 2. Kemer DIŞI (Taş duvarlar): +2 EV'de sıcak taş dokusu tertemiz, 0 EV'de karanlık, -2 EV'de koyu silüet!
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, W, H);
        ctx.moveTo(W * 0.345, H * 0.745);
        ctx.lineTo(W * 0.345, H * 0.47);
        ctx.ellipse(W * 0.50, H * 0.47, W * 0.155, H * 0.245, 0, Math.PI, 0, false);
        ctx.lineTo(W * 0.655, H * 0.745);
        ctx.closePath();
        ctx.clip('evenodd');
        if (meterEV < 1.6) {
          const shad = clamp((1.6 - meterEV) / 3.8, 0, 0.90);
          ctx.fillStyle = `rgba(8,7,6,${shad})`;
          ctx.fillRect(0, 0, W, H);
        } else if (meterEV > 2.4) {
          const ov = clamp((meterEV - 2.4) / 2.4, 0, 0.62);
          ctx.fillStyle = `rgba(255,250,240,${ov})`;
          ctx.fillRect(0, 0, W, H);
        }
        ctx.restore();
      }
    } else if (level.key === 'focus_stack') {
      // Mario 3B 3 Mantar Odak Basamaklama (12-odak-stack.jpg) — Çakışmasız 3 bağımsız optik derinlik düzlemi!
      // 1. Ön Mantar (0,25 m · sol kırmızı), 2. Orta Mantar (0,60 m · sarı), 3. Uzak Mantar (1,40 m · sağ küçük kırmızı)
      const drawStackPhoto = c => {
        if (img) drawCoverImg(c, img, W, H);
        else { c.fillStyle = '#334e38'; c.fillRect(0, 0, W, H); }
      };
      if (isStackMerged || !img || typeof document === 'undefined') {
        drawStackPhoto(ctx);
      } else {
        // Makro yakın mesafede gerçek optik DOF: yalnız seçili mantar 0 px jilet gibi, diğer iki mantar belirgin bulanık!
        const stackDof = calcOpticalDOF(Math.max(85, focalMm), Math.min(ap, 4.0), focusDistM);
        const nearB = calcPlaneBlurPx(stackDof, 0.25);
        const midB = calcPlaneBlurPx(stackDof, 0.60);
        const farB = calcPlaneBlurPx(stackDof, 1.40);
        const bgB = clamp(Math.max(2.2, Math.min(nearB, midB, farB) + 3.2), 2.2, 8.5);
        // Zemin: Orman arka planı & kütük genel yumuşaklık
        drawLayerBlurred(ctx, W, H, bgB, drawStackPhoto);
        // 3. Uzak Mantar (Sağ üst küçük kırmızı mantar · 1,40 m)
        drawFeatheredLayer(ctx, W, H, farB, (m, w, h) => {
          m.save();
          m.translate(w * 0.80, h * 0.34);
          m.scale(w * 0.14, h * 0.21);
          const g = m.createRadialGradient(0, 0, 0.48, 0, 0, 1);
          g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.74, 'rgba(0,0,0,0.96)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          m.fillStyle = g; m.beginPath(); m.arc(0, 0, 1, 0, Math.PI * 2); m.fill();
          m.restore();
        }, drawStackPhoto);
        // 2. Orta Mantar (Ortadaki altın sarı mantar · 0,60 m)
        drawFeatheredLayer(ctx, W, H, midB, (m, w, h) => {
          m.save();
          m.translate(w * 0.525, h * 0.46);
          m.scale(w * 0.165, h * 0.27);
          const g = m.createRadialGradient(0, 0, 0.52, 0, 0, 1);
          g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.76, 'rgba(0,0,0,0.96)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          m.fillStyle = g; m.beginPath(); m.arc(0, 0, 1, 0, Math.PI * 2); m.fill();
          m.restore();
        }, drawStackPhoto);
        // 1. Ön Mantar (Sol öndeki büyük kırmızı benekli mantar · 0,25 m)
        drawFeatheredLayer(ctx, W, H, nearB, (m, w, h) => {
          m.save();
          m.translate(w * 0.20, h * 0.59);
          m.scale(w * 0.20, h * 0.37);
          const g = m.createRadialGradient(0, 0, 0.56, 0, 0, 1);
          g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.78, 'rgba(0,0,0,0.96)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          m.fillStyle = g; m.beginPath(); m.arc(0, 0, 1, 0, Math.PI * 2); m.fill();
          m.restore();
        }, drawStackPhoto);
      }
    }

    // =========================================================================
    // GENEL POZLAMA PARLAKLIĞI + ISO GÜRÜLTÜSÜ (HDR BİRLEŞİMİNDE NÖTR)
    // =========================================================================
    if (!isHdrMerged && level.key !== 'hdr') {
      // Kar sahnesinde +1.3 EV gerçek dengeli beyaz olacak şekilde görsel offset uygula
      const visualEV = level.key === 'snow' ? (meterEV - 1.3) : meterEV;
      // Gerçekçi üstel (asimptotik) pozlama eğrisi: ±2.4 EV'de asla kilitlenmez!
      // Her diyafram (f), enstantane ve ISO tıkında ekran parlaklığı canlı ve kademeli değişir.
      if (visualEV > 0.04) {
        const tOver = 1 - Math.pow(2, -visualEV * 0.42);
        const maxOver = opts.snapshot ? 0.96 : 0.93;
        const aScreen = clamp(tOver * 0.48, 0, 0.46);
        const aWash = clamp(tOver * 0.88, 0, maxOver);
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = `rgba(255,250,236,${aScreen.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
        ctx.fillStyle = `rgba(255,253,246,${aWash.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      } else if (visualEV < -0.04) {
        const tUnder = 1 - Math.pow(2, visualEV * 0.36);
        const maxUnder = opts.snapshot ? 0.96 : 0.94;
        const aDark = clamp(tUnder, 0, maxUnder);
        ctx.fillStyle = `rgba(3,5,8,${aDark.toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    // Yüksek ISO kumlanma (ISO >= 1600)
    if (iso >= 1600) {
      const nAlpha = clamp((Math.log2(iso / 800)) * 0.085, 0.05, 0.34);
      ctx.fillStyle = `rgba(255,255,255,${nAlpha})`;
      for (let i = 0; i < 420; i++) {
        const gx = ((i * 199 + Math.floor(t * 60) * 37) % W);
        const gy = ((i * 131 + Math.floor(t * 60) * 23) % H);
        ctx.fillRect(gx, gy, 2.2, 2.2);
      }
    }

    ctx.restore();

    // Canlı AF-S / AF-C netleme kutusu (snapshot'ta çizilmez!)
    if (!opts.snapshot) {
      drawAfOverlay(ctx, W, H, level, cam, motion, t);
    }
  }

  // =========================================================================
  // DEĞERLENDİRME & PUANLAMA MOTORU (12 SEVİYE)
  // =========================================================================
  function evaluateShot(level, cam, motion) {
    const ap = APERTURES[cam.apIdx];
    const sh = SHUTTERS[cam.shIdx].v;
    const shLbl = SHUTTERS[cam.shIdx].lbl;
    const iso = ISOS[cam.isoIdx];
    const meterEV = calcMeterEV(level, cam);
    const checks = [];

    const add = (ok, label, msg) => checks.push({ ok: !!ok, label, msg });

    // Pozlama kontrolü (HDR ayrı yönetilir)
    if (level.features.bracket !== 'hdr') {
      const [lo, hi] = level.targetEV;
      const evOk = meterEV >= lo && meterEV <= hi;
      const evStr = (meterEV >= 0 ? '+' : '') + meterEV.toFixed(1) + ' EV';
      if (level.key === 'snow') {
        add(evOk, `Kar Pozlaması (${evStr})`, evOk
          ? 'Harika! Pozometrenin %18 gri tuzağını +EV ile aşıp karı saf beyaz çektin.'
          : (meterEV < lo ? 'Kar gri ve soluk kaldı! Karlı sahnede +1.0 ile +1.7 EV arası artı pozlama vermelisin.' : 'Kar fazla patladı (+1.8 EV üstü). Pozlamayı hafifçe kıs.'));
      } else {
        add(evOk, `Pozlama (${evStr})`, evOk
          ? 'Pozlama dengeli ve detaylar korunmuş.'
          : (meterEV < lo ? 'Kare karanlık (eksik pozlama) çıktı; daha fazla ışık almalısın.' : 'Kare fazla aydınlık (aşırı pozlama) çıktı; ışığı kısmalısın.'));
      }
    }

    // Genel MF netlik yardımcısı (uzak sahnelerde MF seçildiyse ∞ netliği kontrol eder)
    const checkMfDistant = () => {
      if (cam.af !== 'MF') return;
      const mfOk = isMfSharp(level, cam);
      const distStr = formatMeters(getCurrentFocusDistM(level, cam));
      add(mfOk, `Manuel Netleme (${distStr})`, mfOk
        ? 'Netleme halkasıyla sahneyi sonsuza kusursuz netledin!'
        : `MF netleme halkası şu an ${distStr} mesafesinde kaldı — uzak sahne için halkayı sağa (Uzak · ∞) çevir!`);
    };

    // Seviyeye özel teknik kriterler
    if (level.key === 'landscape') {
      add(ap >= 8 && ap <= 16, `Diyafram (f/${ap})`, ap >= 8 && ap <= 16
        ? 'Manzara için baştan sona netlik sağlayan ideal diyafram.'
        : (ap < 8
          ? `f/${ap} manzara için fazla açık kalır; baştan sona geniş alan derinliği için f/8–f/16 arası seç.`
          : `f/${ap} aşırı kısık (kırınım keskinliği azaltır); manzarada f/8–f/16 arası idealdir.`));
      add(iso <= 400, `ISO (${iso})`, iso <= 400 ? 'Temiz, gürültüsüz görüntü.' : `ISO ${iso} gündüz manzarası için gereksiz yüksek; ISO 100–400 en temiz kaliteyi verir.`);
      add(cam.tripod || sh <= 1 / 60, `Titreşim (${shLbl})`, (cam.tripod || sh <= 1 / 60) ? 'Kare net ve titreşimsiz.' : `Elde ${shLbl} sn titreme yapar; enstantaneyi hızlandır veya Tripod aç.`);
      checkMfDistant();
    } else if (level.key === 'portrait') {
      add(ap <= 2.8, `Arka Plan Bokeh (f/${ap})`, ap <= 2.8 ? 'Harika! Açık diyafram arka planı kremsi biçimde eritti.' : `f/${ap} arka planı yeterince eritmez; portrede bokeh için f/1.8–f/2.8 gibi açık diyafram seç.`);
      if (cam.af === 'MF') {
        const focOk = isMfSharp(level, cam);
        const r = cam.mfRing || 0;
        const distStr = formatMeters(getCurrentFocusDistM(level, cam));
        add(focOk, `Yüz Netliği (MF · ${distStr})`, focOk
          ? 'Gözler ve yüz jilet gibi net.'
          : (r > -26
            ? `Netleme ${distStr} ile modelin arkasında (fazla uzak) kaldı; yüzü netlemek için netleme halkasını sola (Yakın) çevir.`
            : `Netleme ${distStr} ile modelin önünde (fazla yakın) kaldı; yüzü netlemek için netleme halkasını sağa (Uzak) çevir.`));
      } else {
        const afOk = cam.afLocked && cam.afOnSubject;
        add(afOk, `Yüz Netliği (${cam.af})`, afOk
          ? 'Gözler ve yüz tam isabetle netlendi!'
          : 'Netleme noktası arka planda kaldı — vizörde doğrudan modelin yüzüne tıklayarak netle!');
      }
      add(cam.tripod || sh <= 1 / 125, `Enstantane (${shLbl})`, (cam.tripod || sh <= 1 / 125) ? 'Portre net ve titreşimsiz.' : `Portrede ${shLbl} sn titreme riski taşır; güvenli netlik için en az 1/125 sn kullan.`);
    } else if (level.key === 'snow') {
      add(ap >= 5.6 && ap <= 16, `Diyafram (f/${ap})`, ap >= 5.6 && ap <= 16
        ? 'Karlı geçitte derinlik ve netlik harika.'
        : (ap < 5.6
          ? `f/${ap} karlı manzara için fazla açık kalır; derinlik için f/5.6–f/16 arası idealdir.`
          : `f/${ap} aşırı kısık (kırınım başlar); karlı manzarada f/5.6–f/16 arası idealdir.`));
      add(iso <= 400, `ISO (${iso})`, iso <= 400 ? 'Temiz ve pürüzsüz kar dokusu.' : `Parlak karda ISO ${iso} gereksiz yüksek; ISO 100–400 yeterlidir.`);
      checkMfDistant();
    } else if (level.key === 'street') {
      add(sh <= 1 / 250, `Hareket Dondurma (${shLbl})`, sh <= 1 / 250 ? 'Yürüyen yaya net biçimde dondu.' : `${shLbl} sn hareketi dondurmak için yavaş; sokakta en az 1/250 sn kullan.`);
      const trackOrBeam = Boolean(motion.inBeam) || (cam.af === 'AF-C' && cam.afTracking);
      add(trackOrBeam, cam.af === 'AF-C' && cam.afTracking ? 'AF-C Takip & An Yakalama' : 'Karar Anı (Sokak Lambası)',
        (cam.af === 'AF-C' && cam.afTracking)
          ? (motion.inBeam ? 'Harika! AF-C yayayı kesintisiz takip etti ve tam sokak lambasının altın ışığında yakaladın!' : 'AF-C ile yürüyen yayayı kesintisiz takip edip net yakaladın!')
          : (motion.inBeam ? 'Tam anında! Yaya sokak lambasının altın ışığının altında yakalandı.' : 'Yaya gölgede kaldı — sokak lambalarının aydınlattığı altın alandan geçerken çekebilir ya da AF-C ile takip edebilirsin!'));
      checkMfDistant();
    } else if (level.key === 'architecture') {
      const tiltOk = Math.abs(cam.tilt || 0) <= 0.7;
      add(tiltOk, `Elektronik Terazi (${(cam.tilt || 0).toFixed(1)}°)`, tiltOk ? 'Dikeyler ve ufuk tam 0° dengede!' : 'Bina eğik duruyor! Elektronik teraziyi 0.0° civarına getir.');
      add(ap >= 8 && ap <= 16, `Mimari Keskinlik (f/${ap})`, ap >= 8 && ap <= 16
        ? 'Taş detayları köşeden köşeye keskin.'
        : (ap < 8
          ? `f/${ap} mimari cephe için fazla açık; köşeden köşeye keskinlik için f/8–f/16 aralığı idealdir.`
          : `f/${ap} aşırı kısık (kırınım keskinliği düşürür); mimaride f/8–f/16 aralığı idealdir.`));
      add(iso <= 400, `ISO (${iso})`, iso <= 400 ? 'Gürültüsüz, temiz mimari doku.' : `ISO ${iso} taş dokusunda kumlanma yapar; düşük ISO (100–400) seç.`);
      checkMfDistant();
    } else if (level.key === 'macro') {
      if (cam.af === 'MF') {
        const nearOk = isMfSharp(level, cam);
        const distStr = formatMeters(getCurrentFocusDistM(level, cam));
        add(nearOk, `Makro Netleme (${distStr})`, nearOk
          ? 'Çiçek ve arı milimetrik netlikte!'
          : `Makro çekim için çok yakın mesafeye (25–45 cm) netlemen gerekiyor; şu an ${distStr} mesafedesin — netleme halkasını sola (Yakın) çevir!`);
      } else {
        const afOk = cam.afLocked && cam.afOnSubject;
        add(afOk, `Makro Netleme (${cam.af})`, afOk
          ? 'Çiçek ve arı üzerine netleme başarıyla kilitlendi!'
          : 'Netleme noktası arka plan yeşilliğinde kaldı — çiçeğin ya da arının üzerine tıkla!');
      }
      add(ap >= 5.6 && ap <= 11, `Makro Alan Derinliği (f/${ap})`, ap >= 5.6 && ap <= 11
        ? 'Çok ince makro alan derinliği başarıyla dengelendi.'
        : (ap < 5.6
          ? `Makroda f/${ap} fazla sığ kalır, çiçeğin ve arının büyük kısmı flulaşır; f/5.6–f/11 arası idealdir.`
          : `Makroda f/${ap} aşırı kısık kalır (kırınım keskinliği yumuşatır ve ışık çok düşer); f/5.6–f/11 arası idealdir.`));
      add(sh <= 1 / 1500, `Kanat Dondurma (${shLbl})`, sh <= 1 / 1500
        ? (cam.burst ? 'Arının kanatları havada jilet gibi dondu! (⚡ Seri Çekim 3 kareden en net kanat anını yakaladı.)' : 'Arının kanatları havada jilet gibi dondu!')
        : (sh <= 1 / 900
          ? '1/1000 sn kanatları donmaya çok yaklaştırdı ama hâlâ hafif titreşim var; tam dondurmak için 1/2000 sn veya üzeri kullan.'
          : (sh > 1 / 120
            ? `${shLbl} sn hem kanatları hem de havada süzülen arının gövdesini bulanıklaştırdı; kanatları dondurmak için en az 1/2000 sn gerekir.`
            : `${shLbl} sn hızlı çırpan arı kanatlarını dondurmaya yetmez; tam dondurmak için en az 1/2000 sn gerekir.`)));
    } else if (level.key === 'waterfall') {
      add(cam.tripod, 'Tripod Desteği', cam.tripod ? 'Tripod sayesinde kayalar jilet gibi sabit.' : 'Uzun pozlamada elde çekim titrer! Önce Tripod’u seç.');
      add(cam.ndOn, 'ND64 Filtre (6 Durak)', cam.ndOn ? 'ND filtre gündüz ışığını kesip uzun pozlamaya izin verdi.' : 'Gündüz ışığında 1/2"–4" çekmek için ND64 Filtre seçmelisin.');
      add(sh >= 0.5, `İpeksi Su Süresi (${shLbl})`, sh >= 0.5 ? 'Su tül gibi ipeksi akıyor!' : `${shLbl} sn suyu ipeksi akıtmaya yetmez; en az 1/2 sn veya daha uzun süre (1"–2") seç.`);
      checkMfDistant();
    } else if (level.key === 'panning') {
      const panSpd = sh >= 1 / 65 && sh <= 1 / 14;
      add(panSpd, `Pan Çekim Enstantanesi (${shLbl})`, panSpd
        ? 'Arka planı hız çizgisine çeviren kusursuz pan çekim süresi!'
        : (sh < 1 / 65
          ? `${shLbl} sn fazla hızlı — arka planda hız çizgisi oluşmaz; pan çekim için 1/15–1/60 sn arası (özellikle 1/30–1/60) kullan.`
          : `${shLbl} sn fazla yavaş — bisikletli de bulanıklaşır; pan çekim için 1/15–1/60 sn arası (özellikle 1/30–1/60) kullan.`));
      const BIKE_VEL = 0.25;
      const err = Math.abs((motion.bikeX || 0) - (cam.panX || 0.5));
      const panVel = cam.panVel || 0;
      // Görselde kullanılan BİREBİR aynı netlik formülü:
      // Fotoğrafta bisikletli 0 px jilet gibi net değilse ASLA başarılı demez; geçiyorsa bisikletli GERÇEKTEN NETTİR!
      const slowPenalty = sh > (1 / 12) ? clamp((1 / 15) / sh, 0.22, 1) : 1;
      const matchTol = (cam.burst ? 0.105 : 0.085) * slowPenalty;
      const excessBikeSpeed = Math.max(0, Math.abs(BIKE_VEL - panVel) - matchTol);
      const bgSpreadPx = Math.abs(panVel) * sh * 3200;
      const bikeSpreadPx = excessBikeSpeed * sh * 2800;
      const bikeIsSharp = bikeSpreadPx <= 0.5;
      const bgHasStreak = bgSpreadPx >= 9.0;
      const posTol = cam.burst ? 0.16 : 0.135;
      const inFrame = err <= posTol && Boolean(motion.inZone);
      const trackOk = inFrame && bikeIsSharp && bgHasStreak;
      add(trackOk, 'Pan Hareketi & Bisikletli Netliği', trackOk
        ? (cam.burst ? 'Süper pan çekim! Bisikletli jilet gibi net, arka plan akıyor (⚡ Seri Çekim isabeti artırdı)!' : 'Süper pan çekim! Kamerayı bisikletliyle aynı hızda kaydırarak arka planı akıttın, bisikletli jilet gibi net!')
        : (!bgHasStreak
          ? 'Kamera yeterince hareket etmediği için evler sabit kaldı — fareyi bisikletliyle birlikte sağa kaydırırken SPACE’e bas veya tıkla!'
          : (!inFrame
            ? 'Bisikletli kalın takip çerçevesinin dışındaydı — çerçeveyi doğrudan bisikletlinin üstünde tutarak çek!'
            : 'Bisikletli fotoğrafta bulanık çıktı — kamerayı bisikletlinin hızına daha yakın kaydırıp çerçeve yeşil yandığında (SPACE veya tıkla) çek!')));
      checkMfDistant();
    } else if (level.key === 'bird') {
      add(sh <= 1 / 1500, `Hızlı Enstantane (${shLbl})`, sh <= 1 / 1500
        ? (cam.burst ? 'Atmacanın kanatları havada donduruldu! (⚡ Seri Çekim en keskin kanat açıklığını seçti.)' : 'Atmacanın kanatları havada donduruldu!')
        : `${shLbl} sn uçan kuş için yavaş; kanatları dondurmak için en az 1/2000 sn gerekir.`);
      add(cam.af === 'AF-C', `Netleme Modu (${cam.af})`, cam.af === 'AF-C' ? 'Sürekli netleme (AF-C) hareketli kuşu takip etti.' : `Şu an ${cam.af} seçili; hızlı uçan konu için mutlaka AF-C (Sürekli Netleme) seç.`);
      const birdLockOk = (cam.af === 'AF-C' && cam.afTracking) || Boolean(motion.inZone);
      add(birdLockOk, 'AF-C Kuş Takibi', birdLockOk ? 'Atmaca AF-C ile kilitlenip havada jilet gibi yakalandı!' : 'Kuşu takip etmek için vizörde doğrudan atmacanın üzerine tıkla!');
    } else if (level.key === 'night') {
      add(cam.tripod, 'Tripod Desteği', cam.tripod ? 'Gece uzun pozlamada şehir silüeti jilet gibi.' : '2–4 sn gece pozlaması elde çekilemez; Tripod’u seç!');
      add(sh >= 1.0, `Işık İzleri Süresi (${shLbl})`, sh >= 1.0 ? 'Araç farları uzun ışık nehirlerine dönüştü!' : `${shLbl} sn kesintisiz far izi için kısa; en az 1"–4" pozlama süresi seç.`);
      add(iso <= 400, `Gece Temizliği (ISO ${iso})`, iso <= 400 ? 'Tripod sayesinde düşük ISO ile sıfır kumlanma!' : `Tripod varken ISO ${iso} gereksiz yüksek; temiz gece karesi için ISO 100–400 seç.`);
      checkMfDistant();
    }

    const passedCount = checks.filter(c => c.ok).length;
    const passed = passedCount === checks.length;
    const stars = passed ? 3 : (passedCount >= checks.length - 1 ? 1 : 0);
    return { passed, stars, checks, meterEV };
  }

  // Basamaklama (HDR & Odak Stack) adım değerlendirme
  function evaluateBracketShot(level, cam, slots) {
    const ap = APERTURES[cam.apIdx];
    const iso = ISOS[cam.isoIdx];
    const meterEV = calcMeterEV(level, cam);

    if (!cam.tripod) {
      return { ok: false, msg: 'Basamaklamada 3 karenin birebir üst üste oturması için önce Tripod’u seçmelisin!' };
    }
    if (level.features.bracket === 'hdr') {
      if (ap < 5.6) return { ok: false, msg: `f/${ap} HDR manzara için fazla açık; diyaframı f/5.6–f/16 arasında sabit tut (ör. f/8).` };
      if (ap > 16) return { ok: false, msg: `f/${ap} aşırı kısık (kırınım başlar); HDR manzara için f/5.6–f/16 arasında sabit tut (ör. f/8).` };
      if (iso > 400) return { ok: false, msg: `ISO ${iso} yüksek kalır; temiz HDR birleştirmesi için ISO’yu 100–400 arası sabit tut.` };
      let slotIdx = -1;
      if (meterEV >= -2.55 && meterEV <= -1.45) slotIdx = 0;      // -2 EV (Gökyüzü)
      else if (meterEV >= -0.55 && meterEV <= 0.55) slotIdx = 1;  //  0 EV (Orta)
      else if (meterEV >= 1.45 && meterEV <= 2.55) slotIdx = 2;   // +2 EV (Gölge)
      if (slotIdx === -1) {
        return { ok: false, msg: `Şu an ${(meterEV >= 0 ? '+' : '') + meterEV.toFixed(1)} EV’desin. Enstantaneyi değiştirerek −2 EV (koyu), 0 EV (orta) veya +2 EV (aydınlık) çek!` };
      }
      if (slots[slotIdx]) {
        const names = ['−2 EV (Gökyüzü)', '0 EV (Orta Ton)', '+2 EV (Kemer Gölgesi)'];
        return { ok: false, msg: `${names[slotIdx]} karesini zaten aldın! Şimdi eksik kalan diğer pozlama basamağını çek.` };
      }
      return { ok: true, slotIdx, meterEV };
    }

    if (level.features.bracket === 'focus') {
      if (cam.af !== 'MF' && cam.af !== 'AF-S') {
        return { ok: false, msg: 'Odak basamaklamada sabit odak düzlemleri için MF (Manuel Netleme) ya da AF-S (Tek Nokta) seçmelisin!' };
      }
      if (meterEV < -0.75 || meterEV > 0.75) return { ok: false, msg: `Pozlama ${(meterEV >= 0 ? '+' : '') + meterEV.toFixed(1)} EV’de. Önce 0 EV’ye dengele.` };
      if (ap < 5.6) return { ok: false, msg: `f/${ap} odak basamaklama için fazla açık; lensin en keskin aralığı f/5.6–f/11 idealdir.` };
      if (ap > 11) return { ok: false, msg: `f/${ap} aşırı kısık (kırınım keskinliği azaltır); odak basamaklamada f/5.6–f/11 idealdir.` };
      const distStr = formatMeters(getCurrentFocusDistM(level, cam));
      let slotIdx = -1;
      if (cam.af === 'MF') {
        const r = cam.mfRing || 0;
        if (r <= -50) slotIdx = 0;                       // 1. Ön Mantar (25 cm)
        else if (r >= 16 && r <= 48) slotIdx = 1;        // 2. Orta Sarı Mantar (60 cm)
        else if (r >= 64) slotIdx = 2;                   // 3. Uzak Küçük Mantar (1,4 m)
      } else {
        // AF-S ile vizörde tıklanan mantara göre
        if (cam.focus >= 78) slotIdx = 0;
        else if (cam.focus >= 38 && cam.focus <= 62) slotIdx = 1;
        else if (cam.focus <= 20) slotIdx = 2;
      }
      if (slotIdx === -1) {
        return { ok: false, msg: cam.af === 'MF'
          ? `Şu an netleme ${distStr} mesafesinde. Netleme halkasını sırayla sola (1. Ön Kırmızı Mantar), hafif sağa (2. Orta Sarı Mantar) ve tam sağa (3. Uzak Küçük Mantar) çevirip 3 katman çek!`
          : 'AF-S ile vizörde sırayla soldaki büyük kırmızı mantara, ortadaki sarı mantara ve sağdaki küçük kırmızı mantara tıklayıp 3 katman çek!' };
      }
      if (slots[slotIdx]) {
        const names = ['1. Ön Mantar (Büyük Kırmızı · 25 cm)', '2. Orta Mantar (Sarı Mantar · 60 cm)', '3. Uzak Mantar (Küçük Kırmızı · 1,4 m)'];
        return { ok: false, msg: `${names[slotIdx]} odak katmanını zaten çektin! Şimdi eksik kalan diğer mantara netleyip çek.` };
      }
      return { ok: true, slotIdx, meterEV };
    }
    return { ok: false, msg: 'Bilinmeyen basamaklama türü.' };
  }

  global.DeklansorEngine = {
    APERTURES, FOCAL_LENGTHS, SHUTTERS, ISOS, LEVELS,
    WORLD_START_X, WORLD_SPACING, stationX, getRoadY,
    calcCameraEV, calcMeterEV, clamp, formatMeters, formatFocusDistance,
    getLevelMfProfile, mfRingToMeters, getCurrentFocusDistM, isMfSharp,
    calcOpticalDOF, calcPlaneBlurPx,
    getLevelFocusTarget, getMfStartFocus, getSubjectPos, handleViewfinderFocusClick,
    Sound, drawOverworld, renderViewfinderScene, getSceneMotion,
    evaluateShot, evaluateBracketShot
  };
})(typeof window !== 'undefined' ? window : globalThis);
