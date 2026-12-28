/* Kadraj Yolculuğu · 12 Seviyeli İnteraktif Fotoğrafçılık Oyunu Motoru
 * Sıfır dış bağımlılık · Gerçek pozlama (EV) fiziği · 60 FPS Canvas2D · Web Audio API
 */
(function (global) {
  'use strict';

  const APERTURES = [1.8, 2.0, 2.8, 4.0, 5.6, 8.0, 11, 16, 22];
  const SHUTTERS = [
    { v: 4, lbl: '4"' }, { v: 2, lbl: '2"' }, { v: 1, lbl: '1"' },
    { v: 0.5, lbl: '1/2' }, { v: 0.25, lbl: '1/4' }, { v: 0.125, lbl: '1/8' },
    { v: 1 / 15, lbl: '1/15' }, { v: 1 / 30, lbl: '1/30' }, { v: 1 / 60, lbl: '1/60' },
    { v: 1 / 125, lbl: '1/125' }, { v: 1 / 250, lbl: '1/250' }, { v: 1 / 500, lbl: '1/500' },
    { v: 1 / 1000, lbl: '1/1000' }, { v: 1 / 2000, lbl: '1/2000' }, { v: 1 / 4000, lbl: '1/4000' }
  ];
  const ISOS = [100, 200, 400, 800, 1600, 3200, 6400, 12800];

  function calcCameraEV(ap, shV, iso, ndOn) {
    return Math.log2((ap * ap) / shV) - Math.log2(iso / 100) + (ndOn ? 6.0 : 0);
  }
  function calcMeterEV(level, cam) {
    const camEV = calcCameraEV(APERTURES[cam.apIdx], SHUTTERS[cam.shIdx].v, ISOS[cam.isoIdx], cam.ndOn);
    return level.sceneEV - camEV;
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  // =========================================================================
  // 12 SEVİYE TANIMI (KOLAYDAN ZORA)
  // =========================================================================
  const LEVELS = [
    {
      id: 1, key: 'landscape', badge: 'BÖLÜM 01 · BAŞLANGIÇ',
      name: 'Güneşli Manzara', short: 'Manzara', diff: 'Kolay',
      sceneEV: 14.0, targetEV: [ -0.6, 0.6 ],
      brief: 'Vadiyi baştan sona net ve dengeli pozlanmış çek. Manuel modda pozometreyi 0 EV’ye getir, manzara için kısık diyafram ve düşük ISO kullan.',
      hint: 'f/8 veya f/11, ISO 100–200 ve 1/125–1/250 sn civarı seni tam 0 EV’ye getirir.',
      startCam: { apIdx: 2, shIdx: 8, isoIdx: 2, af: 'AF-S', focus: 88, tripod: false, ndOn: false, tilt: 0 },
      features: { focus: false, tilt: false, pan: false, timing: false, bracket: null },
      accent: '#e8c288', skyTop: '#35608a', skyBot: '#d9b587'
    },
    {
      id: 2, key: 'portrait', badge: 'BÖLÜM 02 · ALAN DERİNLİĞİ',
      name: 'Parkta Portre', short: 'Portre', diff: 'Kolay',
      sceneEV: 12.0, targetEV: [ -0.6, 0.6 ],
      brief: 'Ağaçlı parkta modelin arkasındaki kalabalık yaprakları yumuşak bokeh ile erit; yüzü temiz ve 0 EV’de çek.',
      hint: 'Açık diyafram (f/1.8–f/2.8), düşük ISO (100–400) ve hızlı enstantaneyle (1/500–1/1000 sn) 0 EV’yi tuttur.',
      startCam: { apIdx: 6, shIdx: 9, isoIdx: 1, af: 'AF-S', focus: 50, tripod: false, ndOn: false, tilt: 0 },
      features: { focus: true, focusTarget: [38, 62], tilt: false, pan: false, timing: false, bracket: null },
      accent: '#e8a888', skyTop: '#4e7971', skyBot: '#d6c39c'
    },
    {
      id: 3, key: 'snow', badge: 'BÖLÜM 03 · %18 GRİ TUZAĞI',
      name: 'Karlı Geçit', short: 'Kar', diff: 'Orta',
      sceneEV: 15.3, targetEV: [ 0.9, 1.85 ],
      brief: 'Makinenin pozometresi bembeyaz karı orta gri yapmak ister! Karın kirli gri değil gerçek beyaz çıkması için bilinçli artı (+) pozlama ver.',
      hint: 'Pozometre 0 EV gösterirken kar gri durur. f/8–f/11 ve ISO 100’de enstantaneyi ayarlayıp +1.0 ile +1.7 EV arasına çık!',
      startCam: { apIdx: 5, shIdx: 11, isoIdx: 0, af: 'AF-S', focus: 85, tripod: false, ndOn: false, tilt: 0 },
      features: { focus: false, tilt: false, pan: false, timing: false, bracket: null },
      accent: '#a8d4f0', skyTop: '#5b84ab', skyBot: '#dce8f2'
    },
    {
      id: 4, key: 'street', badge: 'BÖLÜM 04 · KARAR ANI',
      name: 'Işık Hüzmesi Sokağı', short: 'Sokak', diff: 'Orta',
      sceneEV: 12.0, targetEV: [ -0.8, 0.5 ],
      brief: 'Dar sokaktan süzülen güneş hüzmesini bekle: Kırmızı paltolu yaya tam ışık huzmesinin içine girdiğinde hareketini dondurarak çek!',
      hint: 'Enstantaneyi en az 1/250 sn yap, pozlamayı dengeli tut ve yaya parlak ışık bandının ortasındayken deklanşöre bas.',
      startCam: { apIdx: 5, shIdx: 7, isoIdx: 0, af: 'AF-C', focus: 50, tripod: false, ndOn: false, tilt: 0 },
      features: { focus: false, tilt: false, pan: false, timing: true, bracket: null },
      accent: '#e08b63', skyTop: '#262b33', skyBot: '#73533d'
    },
    {
      id: 5, key: 'architecture', badge: 'BÖLÜM 05 · TERAZİ & DİKEYLER',
      name: 'Tarihi Taş Cephe', short: 'Mimari', diff: 'Orta',
      sceneEV: 14.0, targetEV: [ -0.6, 0.6 ],
      brief: 'Tarihi taş kemerli cephe şu an eğik görünüyor! Elektronik teraziyle ufku tam 0° düzleştir, keskin diyafram (f/8–f/11) ve düşük ISO ile çek.',
      hint: 'Terazi sürgüsünü 0.0° yeşil çizgiye getir; f/8–f/11, ISO 100–200 ve 0 EV ile jilet gibi mimari kare al.',
      startCam: { apIdx: 2, shIdx: 11, isoIdx: 2, af: 'AF-S', focus: 88, tripod: false, ndOn: false, tilt: 4.2 },
      features: { focus: false, tilt: true, pan: false, timing: false, bracket: null },
      accent: '#d8be90', skyTop: '#385d82', skyBot: '#c6d6e3'
    },
    {
      id: 6, key: 'macro', badge: 'BÖLÜM 06 · MİLİMETRİK ODAK',
      name: 'Çiçekte Arı (Makro)', short: 'Makro', diff: 'Orta-Zor',
      sceneEV: 13.0, targetEV: [ -0.6, 0.6 ],
      brief: 'Çiçeğe yaklaşan arının kanatlarını dondur, aşırı sığ makroda çiçeği kaybetmemek için diyaframı hafif kıs ve odak halkasını tam YAKIN’a getir.',
      hint: 'MF/Yakın odak (0–25), f/5.6–f/11 ve en az 1/500 sn kullan; ışığı dengelemek için ISO 200–800’e çıkabilirsin.',
      startCam: { apIdx: 1, shIdx: 8, isoIdx: 0, af: 'MF', focus: 78, tripod: false, ndOn: false, tilt: 0 },
      features: { focus: true, focusTarget: [0, 26], tilt: false, pan: false, timing: false, bracket: null },
      accent: '#f0cc6e', skyTop: '#355436', skyBot: '#739454'
    },
    {
      id: 7, key: 'waterfall', badge: 'BÖLÜM 07 · UZUN POZLAMA',
      name: 'İpeksi Şelale', short: 'Şelale', diff: 'Zor',
      sceneEV: 12.0, targetEV: [ -0.7, 0.7 ],
      brief: 'Gündüz ışığında akan şelaleyi tül gibi ipeksi çek! Yavaş enstantane için mutlaka Tripod ve 6 durak ND Filtre kullanmalısın.',
      hint: 'Tripod AÇ + ND64 AÇ! Sonra f/8–f/11, ISO 100–200 ve 1/2" – 2" arası bir süreyle tam 0 EV’ye ulaş.',
      startCam: { apIdx: 4, shIdx: 10, isoIdx: 2, af: 'AF-S', focus: 80, tripod: false, ndOn: false, tilt: 0 },
      features: { focus: false, tilt: false, pan: false, timing: false, bracket: null },
      accent: '#7bc9c7', skyTop: '#233d3b', skyBot: '#5c8a7e'
    },
    {
      id: 8, key: 'panning', badge: 'BÖLÜM 08 · HIZ TAKİBİ',
      name: 'Caddede Panning', short: 'Panning', diff: 'Zor',
      sceneEV: 12.8, targetEV: [ -0.7, 0.7 ],
      brief: 'Hızla geçen kırmızı bisikletliyi net, arka planı ise hız çizgisi yap! 1/30–1/60 sn seç, vizörde fareyle bisikletliyi takip ederken doğrudan vizöre TIKLA (veya Space’e bas).',
      hint: '1/30 veya 1/60 sn, f/11–f/16, ISO 100 seç; fareyi vizörde bisikletliyle birlikte kaydırıp kutu yeşil olunca doğrudan vizöre tıkla (ya da Space’e bas)!',
      startCam: { apIdx: 3, shIdx: 11, isoIdx: 1, af: 'AF-C', focus: 50, tripod: false, ndOn: false, tilt: 0 },
      features: { focus: false, tilt: false, pan: true, timing: false, bracket: null },
      accent: '#eb7065', skyTop: '#3e536b', skyBot: '#d99e6c'
    },
    {
      id: 9, key: 'bird', badge: 'BÖLÜM 09 · YABAN HAYATI',
      name: 'Gökyüzünde Atmaca', short: 'Uçan Kuş', diff: 'Zor',
      sceneEV: 13.0, targetEV: [ -0.7, 0.7 ],
      brief: 'Gökyüzünden hızla süzülen atmacayı kanat uçlarına kadar dondur! Sürekli netleme (AF-C) ve çok hızlı enstantane (1/2000+) şart.',
      hint: 'AF-C seç, enstantaneyi 1/2000 veya 1/4000 sn yap, diyaframı aç (f/2.8–f/5.6) + ISO 400–800 ile 0 EV’ye getirip kuş merkezdeyken çek!',
      startCam: { apIdx: 6, shIdx: 9, isoIdx: 0, af: 'AF-S', focus: 90, tripod: false, ndOn: false, tilt: 0 },
      features: { focus: false, tilt: false, pan: false, timing: true, bracket: null },
      accent: '#8cbce8', skyTop: '#244b78', skyBot: '#94bee0'
    },
    {
      id: 10, key: 'night', badge: 'BÖLÜM 10 · GECE FOTOĞRAFI',
      name: 'Gece Şehri Işık İzleri', short: 'Gece', diff: 'Zor',
      sceneEV: 4.0, targetEV: [ -0.7, 0.7 ],
      brief: 'Gece köprüsünden geçen araçların farlarını uzun ışık nehirlerine dönüştür; düşük ISO ile tertemiz bir uzun pozlama al.',
      hint: 'Tripod AÇ, ISO 100–400, f/8–f/11 ve 2" veya 4" enstantane seçerek tam 0 EV’de tertemiz ışık izleri yakala!',
      startCam: { apIdx: 2, shIdx: 8, isoIdx: 5, af: 'AF-S', focus: 88, tripod: false, ndOn: false, tilt: 0 },
      features: { focus: false, tilt: false, pan: false, timing: false, bracket: null },
      accent: '#f0b868', skyTop: '#0d1424', skyBot: '#29223a'
    },
    {
      id: 11, key: 'hdr', badge: 'BÖLÜM 11 · USTALIK I (HDR)',
      name: 'Pozlama Basamaklama (AEB)', short: 'HDR · AEB', diff: 'Usta',
      sceneEV: 11.0, targetEV: [ -0.6, 0.6 ],
      brief: 'Ters ışıkta taş kemerin içi çok karanlık, gün batımı gökyüzü çok parlak! Tripod üstünde diyaframı sabit tutup 3 kare çek: −2 EV, 0 EV ve +2 EV → HDR birleştir!',
      hint: 'Tripod AÇ, f/8 + ISO 100 sabit kalsın. Yalnızca enstantaneyi değiştir: 1/125 (−2 EV), 1/30 (0 EV) ve 1/8 (+2 EV) ile 3 basamağı tamamla!',
      startCam: { apIdx: 5, shIdx: 9, isoIdx: 0, af: 'AF-S', focus: 85, tripod: false, ndOn: false, tilt: 0 },
      features: { focus: false, tilt: false, pan: false, timing: false, bracket: 'hdr' },
      accent: '#f09459', skyTop: '#26213d', skyBot: '#e87f47'
    },
    {
      id: 12, key: 'focus_stack', badge: 'BÖLÜM 12 · FİNAL (USTALIK II)',
      name: 'Odak Basamaklama (Stacking)', short: 'Odak Stack', diff: 'Usta',
      sceneEV: 13.0, targetEV: [ -0.7, 0.7 ],
      brief: '20 cm önündeki gelincik, ortadaki dağ kulübesi ve uzaktaki karlı zirve tek karede aynı anda keskin olamaz! Tripod üstünde MF ile 3 ayrı odak düzlemi çek → birleştir!',
      hint: 'Tripod AÇ, MF seç, f/8 + 1/125 + ISO 100 (0 EV) sabit tut. Odak halkasını sırayla YAKIN (Çiçek), ORTA (Kulübe) ve UZAK (Zirve) yapıp 3 kare çek!',
      startCam: { apIdx: 5, shIdx: 9, isoIdx: 0, af: 'MF', focus: 12, tripod: false, ndOn: false, tilt: 0 },
      features: { focus: true, tilt: false, pan: false, timing: false, bracket: 'focus' },
      accent: '#7ee0a8', skyTop: '#24486b', skyBot: '#d9b98c'
    }
  ];

  // =========================================================================
  // WEB AUDIO API SES SENTEZLEYİCİ (DEKLANŞÖR, AF BİP, KADRAN TIK, BAŞARI)
  // =========================================================================
  const Sound = (() => {
    let ctx = null;
    let enabled = true;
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
      setEnabled(v) { enabled = !!v; },
      isEnabled() { return enabled; },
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
    return H * 0.70 + Math.sin(u * 1.25) * (H * 0.066) + Math.cos(u * 0.62) * (H * 0.024);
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

  function drawOverworld(ctx, W, H, state, t) {
    const pal = samplePalette(state.playerX);
    const curLv = LEVELS[state.curIdx];
    const camX = state.playerX - W * 0.36;

    // 1. GÖKYÜZÜ (Yumuşak biyom geçişli)
    const skyG = ctx.createLinearGradient(0, 0, 0, H * 0.78);
    skyG.addColorStop(0, pal.skyT);
    skyG.addColorStop(1, pal.skyB);
    ctx.fillStyle = skyG;
    ctx.fillRect(0, 0, W, H);

    // 2. GÜNEŞ / AY / IŞIK HÜZMELERİ
    const sunX = W * 0.78 - (state.playerX * 0.045) % (W * 0.32);
    const sunY = H * (0.20 + pal.sunsetAmt * 0.20);
    ctx.save();
    if (pal.nightAmt > 0.35) {
      // Gece yıldızları
      ctx.fillStyle = '#fff9e6';
      for (let i = 0; i < 48; i++) {
        const sx = (i * 197 + 41) % W;
        const sy = (i * 89 + 19) % (H * 0.48);
        const tw = 0.4 + 0.6 * Math.sin(t * 2.8 + i * 1.3);
        ctx.globalAlpha = pal.nightAmt * (0.25 + tw * 0.72);
        const r = (i % 5 === 0) ? 2.2 : 1.3;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // Dönen yumuşak güneş ışınları (gündüz / gün batımı)
    if (pal.nightAmt < 0.7) {
      ctx.save();
      ctx.translate(sunX, sunY);
      ctx.rotate(t * 0.09);
      ctx.fillStyle = `rgba(255,244,200,${0.09 * (1 - pal.nightAmt)})`;
      for (let r = 0; r < 10; r++) {
        ctx.rotate((Math.PI * 2) / 10);
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(-14, -145); ctx.lineTo(14, -145); ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    const rg = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 86);
    rg.addColorStop(0, pal.nightAmt > 0.5 ? '#f5f9ff' : '#fff8d9');
    rg.addColorStop(0.35, pal.nightAmt > 0.5 ? 'rgba(175,210,255,0.34)' : 'rgba(255,218,138,0.40)');
    rg.addColorStop(1, 'rgba(255,218,138,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(sunX, sunY, 86, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.nightAmt > 0.5 ? '#f5f9ff' : '#fff5cf';
    ctx.beginPath(); ctx.arc(sunX, sunY, pal.nightAmt > 0.5 ? 20 : 26, 0, Math.PI * 2); ctx.fill();
    if (pal.nightAmt > 0.5) {
      // Hilal gölgesi
      ctx.fillStyle = pal.skyT;
      ctx.beginPath(); ctx.arc(sunX + 8, sunY - 4, 17, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // 3. MARIO TARZI KABARIK 3B BULUTLAR (Paralaks)
    for (let i = 0; i < 6; i++) {
      const cx = ((i * 215 + t * (12 + (i % 3) * 4) - state.playerX * 0.14) % (W + 220) + (W + 220)) % (W + 220) - 110;
      const cy = 58 + (i % 3) * 34 + Math.sin(t * 0.9 + i) * 3;
      drawPuffyCloud(ctx, cx, cy, 0.72 + (i % 3) * 0.18, pal.nightAmt);
    }

    // 4. PARALAKS UZAK DAĞLAR (Karlı zirve vurgulu)
    const shiftFar = -((state.playerX * 0.17) % W + W) % W;
    for (let rep = -1; rep <= 1; rep++) {
      const ox = shiftFar + rep * W;
      ctx.fillStyle = pal.far;
      ctx.beginPath();
      ctx.moveTo(ox, H);
      ctx.lineTo(ox, H * 0.58);
      ctx.lineTo(ox + 135, H * 0.30);
      ctx.lineTo(ox + 285, H * 0.50);
      ctx.lineTo(ox + 465, H * 0.24);
      ctx.lineTo(ox + 645, H * 0.47);
      ctx.lineTo(ox + 820, H * 0.31);
      ctx.lineTo(ox + W, H * 0.52);
      ctx.lineTo(ox + W, H);
      ctx.closePath();
      ctx.fill();
      // Parlak kar zirve üçgenleri
      ctx.fillStyle = pal.nightAmt > 0.5 ? 'rgba(180,205,245,0.25)' : 'rgba(255,252,246,0.58)';
      [[135, H * 0.30, 34], [465, H * 0.24, 42], [820, H * 0.31, 32]].forEach(([px, py, sw]) => {
        ctx.beginPath();
        ctx.moveTo(ox + px, py);
        ctx.lineTo(ox + px - sw, py + sw * 1.15);
        ctx.lineTo(ox + px - sw * 0.25, py + sw * 0.88);
        ctx.lineTo(ox + px + sw * 0.15, py + sw * 1.12);
        ctx.lineTo(ox + px + sw, py + sw * 1.10);
        ctx.closePath(); ctx.fill();
      });
    }

    // 5. ORTA MARIO TEPELERİ (Yumuşak yuvarlak 2.5D tepeler + üst ışık çizgisi)
    const shiftMid = -((state.playerX * 0.38) % W + W) % W;
    for (let rep = -1; rep <= 1; rep++) {
      const ox = shiftMid + rep * W;
      ctx.fillStyle = pal.mid;
      ctx.beginPath();
      ctx.moveTo(ox, H);
      ctx.moveTo(ox, H * 0.64);
      ctx.bezierCurveTo(ox + 150, H * 0.47, ox + 300, H * 0.48, ox + 460, H * 0.63);
      ctx.bezierCurveTo(ox + 620, H * 0.49, ox + 810, H * 0.46, ox + W, H * 0.64);
      ctx.lineTo(ox + W, H); ctx.lineTo(ox, H); ctx.closePath();
      ctx.fill();
      // Tepelerde Mario tarzı yumuşak benekler (derinlik hissi)
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let d = 0; d < 4; d++) {
        ctx.beginPath();
        ctx.ellipse(ox + 170 + d * 215, H * 0.58 + (d % 2) * 14, 24, 11, -0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6. KIVRIMLI 2.5D ÖN ARAZİ & ÜÇ BOYUTLU ÇİM/KAR KENARI (getRoadY eğrisini takip eder!)
    const STEP = 18;
    // Alt toprak gövde
    ctx.fillStyle = pal.earth;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let sx = 0; sx <= W + STEP; sx += STEP) {
      const ry = getRoadY(sx + camX, H) - 18;
      ctx.lineTo(sx, ry);
    }
    ctx.lineTo(W + STEP, H); ctx.closePath(); ctx.fill();

    // Üst yeşil/kar/taş çim şeridi (kalın 3B kıvrımlı çimen yatağı)
    const turfG = ctx.createLinearGradient(0, H * 0.56, 0, H * 0.94);
    turfG.addColorStop(0, pal.turfHi);
    turfG.addColorStop(0.55, pal.turf);
    turfG.addColorStop(1, pal.earth);
    ctx.fillStyle = turfG;
    ctx.beginPath();
    ctx.moveTo(0, getRoadY(camX, H) - 22);
    for (let sx = 0; sx <= W + STEP; sx += STEP) {
      ctx.lineTo(sx, getRoadY(sx + camX, H) - 22);
    }
    for (let sx = W + STEP; sx >= 0; sx -= STEP) {
      ctx.lineTo(sx, getRoadY(sx + camX, H) + 38);
    }
    ctx.closePath(); ctx.fill();

    // Üst güneş vuran ince kenar ışığı
    ctx.strokeStyle = pal.turfHi;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let sx = 0; sx <= W + STEP; sx += STEP) {
      const y = getRoadY(sx + camX, H) - 22;
      if (sx === 0) ctx.moveTo(sx, y); else ctx.lineTo(sx, y);
    }
    ctx.stroke();

    // 7. 12 BÖLÜMÜN CANLI ARKA PLAN BİYOM DİORAMALARI (Yolun gerisinde yükselir)
    LEVELS.forEach((lv, idx) => {
      const wx = stationX(idx);
      const sx = wx - camX;
      if (sx < -220 || sx > W + 220) return;
      const ry = getRoadY(wx, H);
      const unlocked = state.freeMode || idx <= state.maxUnlocked;
      ctx.save();
      ctx.translate(sx, ry - 18);
      drawStationProp(ctx, lv.key, t, unlocked);
      ctx.restore();
    });

    // 8. KIVRIMLI SUPER MARIO TARZI MACERA YOLU (3B gölgeli patika + ışıklı taş adımları)
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // Yol alt gölgesi
    ctx.strokeStyle = 'rgba(18,14,10,0.42)';
    ctx.lineWidth = 34;
    ctx.beginPath();
    for (let sx = -20; sx <= W + 40; sx += 14) {
      const y = getRoadY(sx + camX, H) + 4;
      if (sx === -20) ctx.moveTo(sx, y); else ctx.lineTo(sx, y);
    }
    ctx.stroke();

    // Yol kenar çerçevesi
    ctx.strokeStyle = 'rgba(92,66,38,0.68)';
    ctx.lineWidth = 30;
    ctx.beginPath();
    for (let sx = -20; sx <= W + 40; sx += 14) {
      const y = getRoadY(sx + camX, H);
      if (sx === -20) ctx.moveTo(sx, y); else ctx.lineTo(sx, y);
    }
    ctx.stroke();

    // Ana sıcak patika yüzeyi
    ctx.strokeStyle = pal.road;
    ctx.lineWidth = 23;
    ctx.beginPath();
    for (let sx = -20; sx <= W + 40; sx += 14) {
      const y = getRoadY(sx + camX, H);
      if (sx === -20) ctx.moveTo(sx, y); else ctx.lineTo(sx, y);
    }
    ctx.stroke();
    ctx.restore();

    // Mario World stilinde bölümler arası ışıklı adım noktaları!
    for (let idx = 0; idx < LEVELS.length - 1; idx++) {
      const xA = stationX(idx), xB = stationX(idx + 1);
      const segUnlocked = state.freeMode || (idx + 1) <= state.maxUnlocked;
      const dots = 7;
      for (let d = 1; d < dots; d++) {
        const wx = xA + ((xB - xA) * d) / dots;
        const sx = wx - camX;
        if (sx < -20 || sx > W + 20) continue;
        const ry = getRoadY(wx, H);
        const pulse = segUnlocked ? (0.72 + 0.28 * Math.sin(t * 4.2 - d * 0.7)) : 0.4;
        ctx.fillStyle = segUnlocked ? `rgba(255,214,112,${pulse})` : 'rgba(90,86,80,0.45)';
        ctx.beginPath();
        ctx.ellipse(sx, ry, segUnlocked ? 5.2 : 3.8, segUnlocked ? 3.2 : 2.3, 0, 0, Math.PI * 2);
        ctx.fill();
        if (segUnlocked) {
          ctx.fillStyle = 'rgba(255,250,224,0.85)';
          ctx.beginPath(); ctx.ellipse(sx - 1, ry - 1, 2.2, 1.2, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
    }

    // 9. 3B MARIO SEVİYE PEDLERİ (Yol üstünde) & TABELALAR (PEDİN ALTINDA — ASLA KARAKTERLE ÇAKIŞMAZ!)
    LEVELS.forEach((lv, idx) => {
      const wx = stationX(idx);
      const sx = wx - camX;
      if (sx < -140 || sx > W + 140) return;
      const ry = getRoadY(wx, H);
      const unlocked = state.freeMode || idx <= state.maxUnlocked;
      const stars = state.stars[lv.id] || 0;
      const isNear = Math.abs(state.playerX - wx) <= 36;
      const isCur = idx === state.curIdx;

      ctx.save();
      ctx.translate(sx, ry);

      // Aktif istasyon etrafında yayılan altın halka (Mario sahne çağrısı)
      if (isNear && unlocked) {
        const rp = (t * 1.15) % 1;
        ctx.strokeStyle = `rgba(255,222,126,${(1 - rp) * 0.85})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, 1, 28 + rp * 22, 11 + rp * 9, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 3B Disk Ped Gölgesi
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath(); ctx.ellipse(0, 8, 28, 11, 0, 0, Math.PI * 2); ctx.fill();

      // 3B Ped Yan Silindiri (Derinlik kalınlığı)
      const sideCol = !unlocked ? '#363b3e' : (stars > 0 ? '#2b7a4f' : (isCur ? '#b57b24' : '#8f6934'));
      const topColA = !unlocked ? '#596066' : (stars > 0 ? '#85e6a7' : (isCur ? '#ffe9a3' : '#f2d491'));
      const topColB = !unlocked ? '#3e444a' : (stars > 0 ? '#3ea86c' : (isCur ? '#d69736' : '#bd8a3c'));
      ctx.fillStyle = sideCol;
      ctx.beginPath();
      ctx.ellipse(0, 5, 25, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-25, -1, 50, 6);

      // 3B Ped Üst Yüzeyi (Parlak gradyan + beyaz kenar rim)
      const pg = ctx.createRadialGradient(-7, -5, 2, 0, 0, 26);
      pg.addColorStop(0, topColA);
      pg.addColorStop(1, topColB);
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.ellipse(0, -1, 25, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = unlocked ? 'rgba(255,252,235,0.78)' : 'rgba(180,185,190,0.28)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Ped ortası numara / kilit
      ctx.textAlign = 'center';
      ctx.font = '800 11px ui-monospace,monospace';
      ctx.fillStyle = unlocked ? '#1b160d' : '#b7bec4';
      ctx.fillText(unlocked ? String(lv.id).padStart(2, '0') : '🔒', 0, 2.5);

      // TABELA: Pedin TAM ALTINDA (y = +18 .. +58) — Karakter yukarı doğru çıktığı için YAZI ASLA KAPANMAZ!
      const pw = 114, ph = 39;
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      roundRect(ctx, -pw / 2 + 2, 20, pw, ph, 10); ctx.fill();

      const cardG = ctx.createLinearGradient(0, 17, 0, 17 + ph);
      if (isNear && unlocked) {
        cardG.addColorStop(0, '#362c1c'); cardG.addColorStop(1, '#1e1911');
      } else if (unlocked) {
        cardG.addColorStop(0, '#232824'); cardG.addColorStop(1, '#151816');
      } else {
        cardG.addColorStop(0, '#1e2123'); cardG.addColorStop(1, '#141618');
      }
      ctx.fillStyle = cardG;
      ctx.strokeStyle = (isNear && unlocked) ? '#ffd980' : (stars > 0 ? '#6ec28f' : (unlocked ? '#8a7450' : '#3a4044'));
      ctx.lineWidth = (isNear && unlocked) ? 2.1 : 1.3;
      roundRect(ctx, -pw / 2, 17, pw, ph, 10);
      ctx.fill(); ctx.stroke();

      // Üst ince parlak cam kenarı
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-pw / 2 + 10, 18.5); ctx.lineTo(pw / 2 - 10, 18.5); ctx.stroke();

      // Seviye Adı
      ctx.font = '700 12px system-ui,-apple-system,sans-serif';
      ctx.fillStyle = unlocked ? '#fcf8f0' : '#858b90';
      ctx.fillText(unlocked ? `${String(lv.id).padStart(2, '0')} · ${lv.short}` : `🔒 ${lv.short}`, 0, 34);

      // Yıldızlar veya Durum
      if (stars > 0) {
        ctx.font = '12px system-ui';
        ctx.fillStyle = '#ffd15c';
        ctx.fillText('★'.repeat(stars) + '☆'.repeat(3 - stars), 0, 50);
      } else {
        ctx.font = '600 10px ui-monospace,monospace';
        ctx.fillStyle = isNear && unlocked ? '#ffd980' : (unlocked ? '#a8b0a8' : '#63686c');
        ctx.fillText(unlocked ? (isNear ? '▶ ÇEKİME HAZIR' : lv.diff.toUpperCase()) : 'KİLİTLİ', 0, 49);
      }

      ctx.restore();
    });

    // 10. BİYOMA ÖZEL CANLI ATMOSFER PARÇACIKLARI (Kar, Sakura Yaprağı, Altın Bokeh)
    if (pal.snowAmt > 0.15) {
      ctx.fillStyle = `rgba(255,255,255,${0.85 * pal.snowAmt})`;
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
      const by = Math.max(84, roadPy - 114 - jumpY * 0.4 + bob);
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
    // Hafif öne eğilme (yürürken enerjik Mario duruşu)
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
    const raise = clamp(raising, 0, 1);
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

  // Her bölümün canlı hareketli durumunu hesaplar (zamanlama / pan puanlaması için de kullanılır)
  function getSceneMotion(level, t) {
    if (level.key === 'street') {
      // Yaya soldan sağa yürür; ışık huzmesi x = 0.46..0.60
      const u = ((t * 0.19) % 1.25) - 0.12; // -0.12..1.13
      return { walkerX: u, inBeam: u >= 0.43 && u <= 0.61 };
    }
    if (level.key === 'panning') {
      // Bisikletli soldan sağa takip edilebilir hızda geçer
      const u = ((t * 0.27) % 1.35) - 0.17;
      return { bikeX: u, inZone: u >= 0.14 && u <= 0.86 };
    }
    if (level.key === 'bird') {
      // Atmaca soldan sağa hafif dalgalanarak uçar
      const u = ((t * 0.32) % 1.35) - 0.17;
      const y = 0.36 + Math.sin(t * 3.1) * 0.08;
      return { birdX: u, birdY: y, inZone: u >= 0.28 && u <= 0.72 };
    }
    return {};
  }

  function renderViewfinderScene(ctx, W, H, level, cam, t, opts) {
    opts = opts || {};
    const ap = APERTURES[cam.apIdx];
    const sh = SHUTTERS[cam.shIdx].v;
    const iso = ISOS[cam.isoIdx];
    const meterEV = opts.forceEV !== undefined ? opts.forceEV : calcMeterEV(level, cam);
    const motion = getSceneMotion(level, t);
    const isHdrMerged = Boolean(opts.hdrMerged);
    const isStackMerged = Boolean(opts.stackMerged);

    // Elde titreşim (Tripod kapalıysa ve enstantane < 1/60 sn)
    let shakeX = 0, shakeY = 0;
    const hasShake = !cam.tripod && sh > (1 / 59) && level.key !== 'panning' && !opts.noShake;
    if (hasShake) {
      const mag = clamp(Math.log2(sh * 60) * 3.8, 1.5, 16);
      shakeX = Math.sin(t * 23) * mag + Math.cos(t * 37) * mag * 0.4;
      shakeY = Math.cos(t * 29) * mag * 0.8;
    }

    ctx.save();
    ctx.fillStyle = '#080909';
    ctx.fillRect(0, 0, W, H);

    // Mimari eğim + el titreşimi
    if (Math.abs(cam.tilt || 0) > 0.01 || hasShake) {
      ctx.translate(W / 2 + shakeX, H / 2 + shakeY);
      if (Math.abs(cam.tilt || 0) > 0.01) {
        ctx.rotate((cam.tilt * Math.PI) / 180);
        ctx.scale(1.13, 1.13);
      }
      ctx.translate(-W / 2, -H / 2);
    }

    // 12 BÖLÜMÜN HER BİRİNE ÖZEL CANLI ÇİZİM
    if (level.key === 'landscape') {
      const bgB = blurAmount(ap, (100 - cam.focus) / 100);
      drawLayerBlurred(ctx, W, H, bgB, c => {
        const g = c.createLinearGradient(0, 0, 0, H * 0.65);
        g.addColorStop(0, '#2a5a8a'); g.addColorStop(0.65, '#8cb7d6'); g.addColorStop(1, '#e8cda4');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
        // Bulutlar
        c.fillStyle = 'rgba(255,252,245,.85)';
        for (let i = 0; i < 4; i++) {
          const cx = ((i * 250 + t * 14) % (W + 180)) - 90;
          c.beginPath(); c.ellipse(cx, 88 + (i % 2) * 34, 66, 20, 0, 0, Math.PI * 2); c.fill();
        }
        // Uzak dağlar
        c.fillStyle = '#3b5163';
        c.beginPath(); c.moveTo(0, H * 0.66); c.lineTo(180, H * 0.34); c.lineTo(360, H * 0.56); c.lineTo(590, H * 0.26); c.lineTo(790, H * 0.50); c.lineTo(W, H * 0.36); c.lineTo(W, H); c.lineTo(0, H); c.fill();
        // Kar tepeleri
        c.fillStyle = '#eef4fa';
        c.beginPath(); c.moveTo(590, H * 0.26); c.lineTo(632, H * 0.34); c.lineTo(604, H * 0.33); c.lineTo(586, H * 0.36); c.lineTo(564, H * 0.33); c.closePath(); c.fill();
        // Göl
        const lg = c.createLinearGradient(0, H * 0.64, 0, H);
        lg.addColorStop(0, '#4f7a99'); lg.addColorStop(1, '#223b4d');
        c.fillStyle = lg; c.fillRect(0, H * 0.64, W, H * 0.36);
        // Su parıltısı
        c.strokeStyle = 'rgba(255,244,210,.35)'; c.lineWidth = 2;
        for (let i = 0; i < 9; i++) {
          const wy = H * 0.68 + i * 16;
          const wx = W * 0.55 + Math.sin(t * 2 + i) * 26;
          c.beginPath(); c.moveTo(wx - 40, wy); c.lineTo(wx + 40, wy); c.stroke();
        }
      });
      // Ön plan çamlar ve kayalar
      const fgB = blurAmount(ap, Math.abs(20 - cam.focus) / 100);
      drawLayerBlurred(ctx, W, H, fgB, c => {
        c.fillStyle = '#1b2b20';
        c.beginPath(); c.moveTo(0, H); c.lineTo(0, H * 0.72); c.quadraticCurveTo(180, H * 0.70, 310, H); c.fill();
        c.beginPath(); c.moveTo(W, H); c.lineTo(W, H * 0.75); c.quadraticCurveTo(W - 150, H * 0.76, W - 240, H); c.fill();
        c.fillStyle = '#122117';
        [70, 128, W - 82].forEach((tx, k) => {
          const sway = Math.sin(t * 1.8 + k) * 3;
          c.beginPath(); c.moveTo(tx + sway, H * 0.44 + k * 14); c.lineTo(tx - 32, H * 0.85); c.lineTo(tx + 32, H * 0.85); c.closePath(); c.fill();
        });
      });
    } else if (level.key === 'portrait') {
      // Arka plan: Güneş süzülen park yaprakları + bokeh halkaları
      const bgBlur = blurAmount(ap, 0.82);
      drawLayerBlurred(ctx, W, H, bgBlur, c => {
        const g = c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#2e4d3a'); g.addColorStop(0.55, '#4c6e46'); g.addColorStop(1, '#243322');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
        // Parlak güneş benekleri (açık diyaframda kremsi bokeh)
        for (let i = 0; i < 24; i++) {
          const bx = (i * 113 + 37) % W;
          const by = (i * 67 + 25) % (H * 0.82);
          const br = 8 + (ap <= 2.8 ? 18 : 6) + (i % 4) * 4;
          c.fillStyle = i % 3 === 0 ? 'rgba(255,232,165,.42)' : 'rgba(182,226,158,.28)';
          c.beginPath(); c.arc(bx + Math.sin(t + i) * 3, by, br, 0, Math.PI * 2); c.fill();
        }
        // Ağaç gövdeleri
        c.fillStyle = '#2d231c';
        c.fillRect(110, 0, 34, H); c.fillRect(W - 165, 0, 42, H);
      });
      // Orta plan: Model portresi
      const subjBlur = blurAmount(ap, Math.abs(cam.focus - 50) / 100);
      drawLayerBlurred(ctx, W, H, subjBlur, c => {
        const cx = W * 0.5, cy = H * 0.46;
        // Omuzlar / Kazak
        c.fillStyle = '#9e4736';
        c.beginPath(); c.ellipse(cx, H * 0.96, 145, 165, 0, Math.PI, 0); c.fill();
        // Atkı
        c.fillStyle = '#e5cfa4';
        roundRect(c, cx - 64, cy + 88, 128, 34, 16); c.fill();
        // Boyun
        c.fillStyle = '#dca984'; c.fillRect(cx - 24, cy + 52, 48, 44);
        // Saç arka
        c.fillStyle = '#2b1e19';
        c.beginPath(); c.ellipse(cx, cy - 8, 76, 94, 0, 0, Math.PI * 2); c.fill();
        // Yüz
        c.fillStyle = '#ecc09d';
        c.beginPath(); c.ellipse(cx, cy, 56, 72, 0, 0, Math.PI * 2); c.fill();
        // Saç ön
        c.fillStyle = '#2b1e19';
        c.beginPath(); c.arc(cx, cy - 22, 60, Math.PI * 1.05, Math.PI * 1.95); c.fill();
        // Gözler (göz kırpma animasyonu!)
        const blink = (t % 4.2) > 4.04;
        c.fillStyle = '#241a15';
        if (blink) {
          c.strokeStyle = '#241a15'; c.lineWidth = 2.6;
          c.beginPath(); c.moveTo(cx - 28, cy - 4); c.lineTo(cx - 12, cy - 4); c.moveTo(cx + 12, cy - 4); c.lineTo(cx + 28, cy - 4); c.stroke();
        } else {
          c.beginPath(); c.arc(cx - 20, cy - 4, 5.5, 0, Math.PI * 2); c.arc(cx + 20, cy - 4, 5.5, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#fff';
          c.beginPath(); c.arc(cx - 18, cy - 6, 2, 0, Math.PI * 2); c.arc(cx + 22, cy - 6, 2, 0, Math.PI * 2); c.fill();
        }
        // Kaşlar ve tebessüm
        c.strokeStyle = '#38251d'; c.lineWidth = 3; c.lineCap = 'round';
        c.beginPath(); c.moveTo(cx - 30, cy - 18); c.quadraticCurveTo(cx - 20, cy - 23, cx - 10, cy - 18);
        c.moveTo(cx + 10, cy - 18); c.quadraticCurveTo(cx + 20, cy - 23, cx + 30, cy - 18); c.stroke();
        c.strokeStyle = '#995346'; c.lineWidth = 2.8;
        c.beginPath(); c.arc(cx, cy + 20, 15, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
      });
    } else if (level.key === 'snow') {
      // Karlı geçit: Pozometre 0 EV'de gri, +1.3 EV'de saf beyaz görünmesi için taban tonu orta-açık kurgulanır
      const g = ctx.createLinearGradient(0, 0, 0, H * 0.55);
      g.addColorStop(0, '#8ba9c4'); g.addColorStop(1, '#c8d6e2');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // Karlı dağ yamaçları (0 EV'de ~165 gri görünür, +1.3 EV'de parlak 240 beyaz olur!)
      ctx.fillStyle = '#aeb9c2';
      ctx.beginPath(); ctx.moveTo(0, H * 0.55); ctx.lineTo(240, H * 0.25); ctx.lineTo(480, H * 0.48); ctx.lineTo(720, H * 0.22); ctx.lineTo(W, H * 0.44); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
      ctx.fillStyle = '#bcc6ce';
      ctx.beginPath(); ctx.moveTo(0, H * 0.58); ctx.quadraticCurveTo(W * 0.45, H * 0.47, W, H * 0.62); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
      // Karda tek yürüyen kırmızı montlu figür (ölçek ve kontrast)
      ctx.fillStyle = '#8b9aa6';
      ctx.beginPath(); ctx.ellipse(W * 0.56, H * 0.78, 22, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#9e2c26';
      roundRect(ctx, W * 0.55 - 8, H * 0.67, 16, 28, 5); ctx.fill();
      ctx.fillStyle = '#1f2328';
      ctx.beginPath(); ctx.arc(W * 0.55, H * 0.65, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(W * 0.55 - 5, H * 0.73, 4, 15); ctx.fillRect(W * 0.55 + 1, H * 0.73, 4, 15);
      // Karlı çamlar
      ctx.fillStyle = '#33424c';
      [140, 195, W - 135].forEach((tx, k) => {
        ctx.beginPath(); ctx.moveTo(tx, H * 0.44 + k * 14); ctx.lineTo(tx - 26, H * 0.74); ctx.lineTo(tx + 26, H * 0.74); ctx.closePath(); ctx.fill();
      });
      // Yağan kar taneleri
      ctx.fillStyle = 'rgba(225,234,242,.9)';
      for (let i = 0; i < 40; i++) {
        const fx = (i * 83 + t * 34) % W;
        const fy = (i * 53 + t * 52) % H;
        ctx.beginPath(); ctx.arc(fx, fy, 2 + (i % 2), 0, Math.PI * 2); ctx.fill();
      }
    } else if (level.key === 'street') {
      // Dar sokak duvarları + çapraz güneş huzmesi + yürüyen yaya
      ctx.fillStyle = '#17191d'; ctx.fillRect(0, 0, W, H);
      // Sol & Sağ taş duvarlar
      ctx.fillStyle = '#2b2826';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.34, 0); ctx.lineTo(W * 0.24, H * 0.78); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#232120';
      ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W * 0.64, 0); ctx.lineTo(W * 0.76, H * 0.78); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
      // Arnavut kaldırımı zemin
      ctx.fillStyle = '#252629'; ctx.fillRect(0, H * 0.74, W, H * 0.26);
      // Güneş ışık huzmesi (altın çapraz bant)
      const beam = ctx.createLinearGradient(W * 0.32, 0, W * 0.64, H * 0.92);
      beam.addColorStop(0, 'rgba(255,222,155,.16)');
      beam.addColorStop(0.55, 'rgba(255,214,138,.42)');
      beam.addColorStop(1, 'rgba(255,204,120,.52)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(W * 0.36, 0); ctx.lineTo(W * 0.54, 0);
      ctx.lineTo(W * 0.68, H); ctx.lineTo(W * 0.42, H);
      ctx.closePath(); ctx.fill();

      // Yürüyen yaya (yavaş enstantanede hareket izi bırakır!)
      const wx = motion.walkerX * W;
      const wy = H * 0.80;
      const blurTaps = sh > (1 / 120) ? 7 : 1;
      const spread = clamp(sh * 580, 0, 48);
      for (let k = 0; k < blurTaps; k++) {
        const off = blurTaps === 1 ? 0 : ((k / (blurTaps - 1)) - 0.5) * spread;
        ctx.save();
        ctx.globalAlpha = 1 / blurTaps;
        ctx.translate(wx + off, wy);
        const step = Math.sin(t * 7) * 10;
        // Uzun gölge
        ctx.fillStyle = 'rgba(0,0,0,.5)';
        ctx.beginPath(); ctx.ellipse(-18, 4, 34, 6, 0, 0, Math.PI * 2); ctx.fill();
        // Bacaklar
        ctx.strokeStyle = '#181a1e'; ctx.lineWidth = 8; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-4, -36); ctx.lineTo(-4 - step, 0); ctx.moveTo(4, -36); ctx.lineTo(4 + step, 0); ctx.stroke();
        // Kırmızı palto (ışık huzmesine girince parlar!)
        ctx.fillStyle = motion.inBeam ? '#d9483b' : '#572420';
        roundRect(ctx, -16, -92, 32, 60, 9); ctx.fill();
        // Şapka & baş
        ctx.fillStyle = motion.inBeam ? '#f2caa6' : '#634f41';
        ctx.beginPath(); ctx.arc(0, -104, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#17191c';
        ctx.beginPath(); ctx.ellipse(0, -112, 20, 4.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(-10, -122, 20, 10);
        ctx.restore();
      }
      // İnce ışık hedef belirteci (sadece vizörde yardımcı)
      if (!opts.snapshot) {
        ctx.strokeStyle = motion.inBeam ? 'rgba(110,224,154,.65)' : 'rgba(232,194,136,.28)';
        ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5;
        ctx.strokeRect(W * 0.43, H * 0.46, W * 0.18, H * 0.42);
        ctx.setLineDash([]);
      }
    } else if (level.key === 'architecture') {
      // Tarihi taş cephe (dik kolonlar + simetrik kemerler + saat kulesi)
      const g = ctx.createLinearGradient(0, 0, 0, H * 0.7);
      g.addColorStop(0, '#2a5178'); g.addColorStop(1, '#a9c7de');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // Meydan zemini
      ctx.fillStyle = '#57524b'; ctx.fillRect(0, H * 0.80, W, H * 0.20);
      // Ana bina bloğu
      ctx.fillStyle = '#cfc3ae'; ctx.fillRect(W * 0.14, H * 0.24, W * 0.72, H * 0.56);
      // Üst korniş ve alınlık
      ctx.fillStyle = '#b6a78e'; ctx.fillRect(W * 0.12, H * 0.21, W * 0.76, H * 0.045);
      ctx.beginPath(); ctx.moveTo(W * 0.28, H * 0.21); ctx.lineTo(W * 0.5, H * 0.09); ctx.lineTo(W * 0.72, H * 0.21); ctx.closePath(); ctx.fill();
      // 5 simetrik sütun ve kemerli pencereler
      for (let i = 0; i < 5; i++) {
        const px = W * 0.20 + i * (W * 0.15);
        ctx.fillStyle = '#e3d8c3'; ctx.fillRect(px - 10, H * 0.26, 20, H * 0.54);
        ctx.fillStyle = '#9e907a'; ctx.fillRect(px + 6, H * 0.26, 4, H * 0.54);
        if (i < 4) {
          const ax = px + W * 0.075;
          ctx.fillStyle = '#2c343d';
          ctx.beginPath(); ctx.arc(ax, H * 0.52, 26, Math.PI, 0); ctx.lineTo(ax + 26, H * 0.80); ctx.lineTo(ax - 26, H * 0.80); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#3a4654';
          ctx.fillRect(ax - 16, H * 0.31, 32, 36);
        }
      }
    } else if (level.key === 'macro') {
      // Yumuşak yeşil çayır arka plan
      const bgBlur = blurAmount(ap, 0.95);
      drawLayerBlurred(ctx, W, H, bgBlur, c => {
        const g = c.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, '#274224'); g.addColorStop(0.55, '#4c7538'); g.addColorStop(1, '#263b1f');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
        for (let i = 0; i < 16; i++) {
          c.fillStyle = i % 2 ? 'rgba(240,214,110,.25)' : 'rgba(130,200,115,.22)';
          c.beginPath(); c.arc((i * 137) % W, (i * 89) % H, 22 + (i % 4) * 14, 0, Math.PI * 2); c.fill();
        }
      });
      // Yakın plan: Çiçek & kanat çırpan arı (Focus Ring = 0..25'te jilet!)
      const nearBlur = blurAmount(ap, Math.abs(cam.focus - 14) / 80);
      drawLayerBlurred(ctx, W, H, nearBlur, c => {
        const sway = Math.sin(t * 2.2) * 5;
        const fx = W * 0.48 + sway, fy = H * 0.58;
        // Sap
        c.strokeStyle = '#3b6b2e'; c.lineWidth = 10;
        c.beginPath(); c.moveTo(W * 0.45, H); c.quadraticCurveTo(W * 0.46, H * 0.78, fx, fy); c.stroke();
        // Taç yapraklar
        for (let p = 0; p < 8; p++) {
          const ang = (p / 8) * Math.PI * 2;
          c.save(); c.translate(fx, fy); c.rotate(ang);
          c.fillStyle = p % 2 ? '#e85d52' : '#d6453a';
          c.beginPath(); c.ellipse(54, 0, 48, 28, 0, 0, Math.PI * 2); c.fill();
          c.restore();
        }
        // Çiçek merkezi (polen)
        c.fillStyle = '#332419'; c.beginPath(); c.arc(fx, fy, 30, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#f2c852';
        for (let d = 0; d < 18; d++) {
          const a = d * 1.1; const r = 8 + (d % 4) * 5;
          c.beginPath(); c.arc(fx + Math.cos(a) * r, fy + Math.sin(a) * r, 3, 0, Math.PI * 2); c.fill();
        }
        // Arı (yavaş enstantanede kanatları flu bulanık, 1/500+ sn'de donuk!)
        const bx = fx + 62 + Math.sin(t * 5) * 8;
        const by = fy - 56 + Math.cos(t * 6) * 6;
        const wingBlur = sh > (1 / 400);
        c.save(); c.translate(bx, by);
        // Kanatlar
        c.fillStyle = wingBlur ? 'rgba(235,245,255,.28)' : 'rgba(235,245,255,.72)';
        const flap = wingBlur ? 0 : Math.sin(t * 48) * 10;
        c.beginPath(); c.ellipse(-6, -16 + flap * 0.4, wingBlur ? 24 : 15, wingBlur ? 18 : 8, -0.4, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.ellipse(8, -14 - flap * 0.4, wingBlur ? 22 : 14, wingBlur ? 16 : 7, 0.4, 0, Math.PI * 2); c.fill();
        // Gövde
        c.fillStyle = '#f0be3c'; c.beginPath(); c.ellipse(0, 0, 22, 13, -0.15, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#1b1815';
        c.fillRect(-10, -12, 6, 24); c.fillRect(2, -12, 6, 24);
        c.beginPath(); c.arc(-18, -2, 8, 0, Math.PI * 2); c.fill();
        c.restore();
      });
    } else if (level.key === 'waterfall') {
      // Orman kayalıkları + canlı şelale (yavaş enstantanede ipeksi tül, hızlıda damlalar!)
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#1f3632'); g.addColorStop(1, '#12211e');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // Sol & Sağ yosunlu kayalar
      ctx.fillStyle = '#2d332f';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.37, 0); ctx.lineTo(W * 0.33, H * 0.72); ctx.lineTo(0, H * 0.80); ctx.fill();
      ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W * 0.63, 0); ctx.lineTo(W * 0.68, H * 0.74); ctx.lineTo(W, H * 0.80); ctx.fill();
      ctx.fillStyle = '#385c3a';
      ctx.beginPath(); ctx.ellipse(W * 0.24, H * 0.22, 95, 42, 0.2, 0, Math.PI * 2); ctx.ellipse(W * 0.78, H * 0.28, 105, 46, -0.2, 0, Math.PI * 2); ctx.fill();

      // Şelale suyu: silkyFactor 0 (1/250+ donuk) -> 1 (1/2"+ ipeksi)
      const silky = clamp((Math.log2(sh * 250)) / 7.5, 0, 1);
      const wfX = W * 0.35, wfW = W * 0.30, wfH = H * 0.74;
      if (silky > 0.35) {
        // İpeksi uzun pozlama akışı
        const wg = ctx.createLinearGradient(wfX, 0, wfX + wfW, 0);
        wg.addColorStop(0, 'rgba(180,230,235,.22)');
        wg.addColorStop(0.25, `rgba(225,248,252,${0.48 + silky * 0.35})`);
        wg.addColorStop(0.55, `rgba(245,253,255,${0.55 + silky * 0.38})`);
        wg.addColorStop(0.85, `rgba(195,236,242,${0.40 + silky * 0.25})`);
        wg.addColorStop(1, 'rgba(170,220,230,.15)');
        ctx.fillStyle = wg;
        ctx.fillRect(wfX, 0, wfW, wfH);
        // Yumuşak tül şeritleri
        ctx.strokeStyle = `rgba(255,255,255,${0.25 + silky * 0.25})`;
        ctx.lineWidth = 4 + silky * 6;
        for (let s = 0; s < 10; s++) {
          const sx = wfX + 18 + s * (wfW - 36) / 9;
          ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx + Math.sin(t + s) * 3, wfH); ctx.stroke();
        }
      }
      // Damlalar / Köpük parçacıkları (hızlı enstantanede keskin noktalar, yavaşta uzun silik çizgiler)
      const streakLen = 8 + silky * 95;
      ctx.strokeStyle = `rgba(232,250,255,${0.82 - silky * 0.45})`;
      ctx.lineWidth = 2.2 + (1 - silky) * 1.6;
      for (let i = 0; i < 65; i++) {
        const px = wfX + 12 + ((i * 37) % (wfW - 24));
        const py = ((i * 59 + t * 240) % (wfH + 40)) - 30;
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py + streakLen); ctx.stroke();
      }
      // Alt gölet ve buğu
      const pool = ctx.createLinearGradient(0, wfH - 12, 0, H);
      pool.addColorStop(0, '#5a9ca0'); pool.addColorStop(1, '#152b2e');
      ctx.fillStyle = pool; ctx.fillRect(0, wfH - 6, W, H - wfH + 6);
      const mist = ctx.createRadialGradient(W * 0.5, wfH, 10, W * 0.5, wfH, 155);
      mist.addColorStop(0, `rgba(235,252,255,${0.32 + silky * 0.42})`);
      mist.addColorStop(1, 'rgba(235,252,255,0)');
      ctx.fillStyle = mist; ctx.fillRect(W * 0.2, wfH - 90, W * 0.6, 150);
    } else if (level.key === 'panning') {
      // Caddede Panning: panOffset = oyuncunun yatay takip açısı
      const panX = cam.panX || 0.5; // 0..1
      const bikeX = motion.bikeX;
      // Arka plan: yavaş enstantanede yatay hız çizgisi!
      const isPanSpeed = sh >= (1 / 85) && sh <= (1 / 12);
      const streakAmt = clamp(sh * 50, 0, 1);
      const bgShift = (panX - 0.5) * -280;

      const g = ctx.createLinearGradient(0, 0, 0, H * 0.62);
      g.addColorStop(0, '#3a516b'); g.addColorStop(1, '#d8a272');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // Binalar ve ağaçlar (yatay motion streak!)
      const taps = streakAmt > 0.15 ? 9 : 1;
      const spread = streakAmt * 68;
      for (let k = 0; k < taps; k++) {
        const off = taps === 1 ? 0 : ((k / (taps - 1)) - 0.5) * spread;
        ctx.save();
        ctx.globalAlpha = 1 / taps;
        for (let b = 0; b < 8; b++) {
          const bx = b * 170 - 120 + bgShift + off;
          const bh = 130 + (b % 3) * 52;
          ctx.fillStyle = b % 2 ? '#343c47' : '#43464f';
          ctx.fillRect(bx, H * 0.66 - bh, 128, bh);
          ctx.fillStyle = '#e8c288';
          ctx.fillRect(bx + 20, H * 0.66 - bh + 24, 18, 22);
          ctx.fillRect(bx + 62, H * 0.66 - bh + 24, 18, 22);
        }
        ctx.restore();
      }
      // Asfalt yol
      ctx.fillStyle = '#25272b'; ctx.fillRect(0, H * 0.66, W, H * 0.34);
      ctx.strokeStyle = 'rgba(240,210,145,.5)'; ctx.lineWidth = 4;
      ctx.setLineDash([42, 34]);
      ctx.beginPath(); ctx.moveTo(bgShift % 76, H * 0.83); ctx.lineTo(W + 100, H * 0.83); ctx.stroke();
      ctx.setLineDash([]);

      // Bisikletlinin vizör içindeki konumu (oyuncu bisikletliyi ortada tutmaya çalışır!)
      const relX = W * 0.5 + (bikeX - panX) * W * 1.15;
      const by = H * 0.72;
      const matchErr = Math.abs(bikeX - panX);
      // Hızlı enstantanede bisikletli zaten net; yavaşta sadece iyi pan yapılırsa net!
      const bikeBlurTaps = (sh > 1 / 120 && matchErr > 0.085) ? 7 : 1;
      const bikeSpread = matchErr * 160 * clamp(sh * 40, 0, 1);

      for (let k = 0; k < bikeBlurTaps; k++) {
        const off = bikeBlurTaps === 1 ? 0 : ((k / (bikeBlurTaps - 1)) - 0.5) * bikeSpread;
        ctx.save();
        ctx.globalAlpha = 1 / bikeBlurTaps;
        ctx.translate(relX + off, by);
        // Tekerlekler
        ctx.strokeStyle = '#121316'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(-44, 24, 28, 0, Math.PI * 2); ctx.arc(44, 24, 28, 0, Math.PI * 2); ctx.stroke();
        // Kırmızı kadro
        ctx.strokeStyle = '#df453a'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(-44, 24); ctx.lineTo(-4, -14); ctx.lineTo(34, -14); ctx.lineTo(44, 24);
        ctx.moveTo(-4, -14); ctx.lineTo(6, 22); ctx.lineTo(-44, 24); ctx.stroke();
        // Sürücü
        ctx.fillStyle = '#e55342';
        ctx.beginPath(); ctx.ellipse(-2, -38, 22, 13, -0.35, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f2caa6'; ctx.beginPath(); ctx.arc(18, -54, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#faf6ee'; ctx.beginPath(); ctx.arc(18, -58, 12, Math.PI, 0); ctx.fill();
        ctx.restore();
      }
      // Vizör pan takip rehberi
      if (!opts.snapshot) {
        const locked = matchErr <= 0.15 && isPanSpeed;
        ctx.strokeStyle = locked ? '#6ee09a' : 'rgba(232,194,136,.55)';
        ctx.lineWidth = locked ? 2.6 : 2;
        ctx.strokeRect(W * 0.5 - 92, by - 78, 184, 142);
      }
    } else if (level.key === 'bird') {
      // Gökyüzünde uçan atmaca
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#1e4b7a'); g.addColorStop(0.7, '#6ba3d1'); g.addColorStop(1, '#cfe1ef');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // İnce bulut şeritleri
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.beginPath(); ctx.ellipse(W * 0.25, H * 0.24, 120, 18, 0, 0, Math.PI * 2); ctx.ellipse(W * 0.74, H * 0.62, 150, 22, 0, 0, Math.PI * 2); ctx.fill();

      const bx = motion.birdX * W;
      const by = motion.birdY * H;
      const flap = Math.sin(t * 11) * 26;
      const blurTaps = sh > (1 / 1200) ? 7 : 1;
      const spread = clamp(sh * 1800, 0, 56);
      const afMiss = cam.af !== 'AF-C';

      drawLayerBlurred(ctx, W, H, afMiss ? 3.5 : 0, c => {
        for (let k = 0; k < blurTaps; k++) {
          const off = blurTaps === 1 ? 0 : ((k / (blurTaps - 1)) - 0.5) * spread;
          c.save();
          c.globalAlpha = 1 / blurTaps;
          c.translate(bx + off, by);
          // Kanatlar
          c.fillStyle = '#3b2b20';
          c.beginPath();
          c.moveTo(-12, 0);
          c.quadraticCurveTo(-55, -36 + flap, -94, -18 + flap * 1.2);
          c.quadraticCurveTo(-48, 12, -8, 10);
          c.closePath(); c.fill();
          c.beginPath();
          c.moveTo(8, 0);
          c.quadraticCurveTo(52, -32 - flap * 0.8, 90, -14 - flap);
          c.quadraticCurveTo(46, 12, 6, 10);
          c.closePath(); c.fill();
          // Gövde + kuyruk + gaga
          c.fillStyle = '#4e3929';
          c.beginPath(); c.ellipse(0, 4, 28, 11, 0, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#e8c474';
          c.beginPath(); c.moveTo(26, 2); c.lineTo(38, 6); c.lineTo(26, 9); c.closePath(); c.fill();
          c.restore();
        }
      });
      if (!opts.snapshot) {
        ctx.strokeStyle = motion.inZone ? '#6ee09a' : 'rgba(232,194,136,.35)';
        ctx.setLineDash([6, 5]); ctx.lineWidth = 1.6;
        ctx.strokeRect(W * 0.28, H * 0.18, W * 0.44, H * 0.44);
        ctx.setLineDash([]);
      }
    } else if (level.key === 'night') {
      // Gece şehri ve araba far ışık izleri (2–4 sn'de kesintisiz nehir!)
      const g = ctx.createLinearGradient(0, 0, 0, H * 0.65);
      g.addColorStop(0, '#0a1020'); g.addColorStop(1, '#26203a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // Şehir silüeti + ışıklı pencereler
      const bldgs = [[40, 210, 90], [140, 170, 76], [230, 260, 104], [350, 195, 86], [460, 285, 110], [590, 220, 92], [700, 245, 98], [815, 185, 110]];
      bldgs.forEach(([x, h, w], idx) => {
        ctx.fillStyle = '#121622';
        ctx.fillRect(x, H * 0.62 - h, w, h);
        ctx.fillStyle = '#f2c777';
        for (let r = 0; r < Math.floor(h / 26); r++) {
          for (let col = 0; col < 3; col++) {
            if ((idx + r * 3 + col) % 3 !== 0) {
              ctx.fillRect(x + 12 + col * 24, H * 0.62 - h + 16 + r * 24, 10, 11);
            }
          }
        }
      });
      // Köprü yolu (perspektif S-eğrisi)
      ctx.fillStyle = '#181a21';
      ctx.beginPath(); ctx.moveTo(0, H * 0.62); ctx.lineTo(W, H * 0.62); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();

      // Uzun pozlama ışık izleri (sh >= 1" -> uzun kesintisiz ışık nehirleri!)
      const trailFactor = clamp(Math.log2(sh * 30) / 7, 0, 1);
      ctx.lineCap = 'round';
      if (trailFactor > 0.45) {
        // Altın farlar (sağa akan) + Kırmızı stoplar (sola akan)
        const glow = 0.35 + trailFactor * 0.6;
        ctx.strokeStyle = `rgba(255,218,138,${glow})`; ctx.lineWidth = 4.5;
        [0.72, 0.77].forEach(ry => {
          ctx.beginPath(); ctx.moveTo(0, H * ry); ctx.bezierCurveTo(W * 0.35, H * (ry + 0.08), W * 0.65, H * (ry - 0.06), W, H * (ry + 0.04)); ctx.stroke();
        });
        ctx.strokeStyle = `rgba(255,74,64,${glow})`; ctx.lineWidth = 5;
        [0.84, 0.90].forEach(ry => {
          ctx.beginPath(); ctx.moveTo(0, H * ry); ctx.bezierCurveTo(W * 0.35, H * (ry + 0.06), W * 0.65, H * (ry - 0.04), W, H * (ry + 0.02)); ctx.stroke();
        });
      }
      // Hareketli araç far noktaları
      const seg = 14 + trailFactor * 190;
      for (let c = 0; c < 6; c++) {
        const cx = ((c * 190 + t * 180) % (W + 180)) - 90;
        const cy = H * (c % 2 ? 0.74 : 0.87);
        ctx.strokeStyle = c % 2 ? '#ffe59e' : '#ff564a';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(cx - seg, cy); ctx.lineTo(cx, cy); ctx.stroke();
      }
    } else if (level.key === 'hdr') {
      // Dev dinamik aralıklı gün batımı taş kemeri!
      // -2 EV'de gökyüzü enfes, kemer kapkaranlık; +2 EV'de kemer detaylı, gökyüzü beyaz; HDR'de İKİSİ BİRDEN MÜKEMMEL!
      const skyBias = isHdrMerged ? 0 : clamp(meterEV, -3, 3);
      const g = ctx.createLinearGradient(0, 0, 0, H * 0.78);
      if (isHdrMerged || skyBias <= -0.8) {
        g.addColorStop(0, '#2a335c'); g.addColorStop(0.45, '#c45b43'); g.addColorStop(1, '#f2b866');
      } else if (skyBias >= 0.8) {
        g.addColorStop(0, '#fffdf7'); g.addColorStop(1, '#ffffff');
      } else {
        g.addColorStop(0, '#6a6585'); g.addColorStop(0.5, '#e89d6b'); g.addColorStop(1, '#fff3cf');
      }
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // Güneş + bulutlar (sadece -2 EV veya HDR'de detaylı!)
      if (isHdrMerged || skyBias <= 0.3) {
        ctx.fillStyle = '#ffe59e';
        ctx.beginPath(); ctx.arc(W * 0.5, H * 0.44, 38, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,190,120,.55)';
        ctx.beginPath(); ctx.ellipse(W * 0.44 + Math.sin(t * 0.6) * 14, H * 0.32, 85, 16, 0, 0, Math.PI * 2); ctx.fill();
      }
      // Uzak dağ silüeti
      ctx.fillStyle = isHdrMerged ? '#3b2e3a' : (skyBias >= 1.2 ? '#9c8b85' : '#261e29');
      ctx.beginPath(); ctx.moveTo(0, H * 0.72); ctx.lineTo(W * 0.32, H * 0.54); ctx.lineTo(W * 0.52, H * 0.64); ctx.lineTo(W * 0.72, H * 0.50); ctx.lineTo(W, H * 0.68); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();

      // Ön plan taş kemer (içerisi gölgede! +2 EV veya HDR'de sıcak taş dokusu ortaya çıkar!)
      const archLum = isHdrMerged ? 1 : clamp((meterEV + 2.2) / 4.2, 0.06, 1);
      const r = Math.round(28 + archLum * 112);
      const gr = Math.round(24 + archLum * 92);
      const b = Math.round(22 + archLum * 70);
      ctx.fillStyle = `rgb(${r},${gr},${b})`;
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      // Kemer açıklığını oy
      ctx.moveTo(W * 0.25, H);
      ctx.lineTo(W * 0.25, H * 0.42);
      ctx.arc(W * 0.5, H * 0.42, W * 0.25, Math.PI, 0, false);
      ctx.lineTo(W * 0.75, H);
      ctx.closePath();
      ctx.fill('evenodd');

      // Taş duvar derz dokusu (+2 EV veya HDR'de net görünür)
      if (archLum > 0.32) {
        ctx.strokeStyle = `rgba(255,226,184,${(archLum - 0.25) * 0.32})`;
        ctx.lineWidth = 2;
        for (let row = 0; row < 10; row++) {
          const y = row * 64 + 20;
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W * 0.24, y); ctx.moveTo(W * 0.76, y); ctx.lineTo(W, y); ctx.stroke();
        }
      }
    } else if (level.key === 'focus_stack') {
      // 3 ayrı netlik düzlemi: Uzak (Karlı Zirve ~90), Orta (Kulübe ~50), Yakın (Gelincik ~12)
      const farB = isStackMerged ? 0 : blurAmount(ap * 0.45, Math.abs(cam.focus - 90) / 55);
      const midB = isStackMerged ? 0 : blurAmount(ap * 0.45, Math.abs(cam.focus - 50) / 55);
      const nearB = isStackMerged ? 0 : blurAmount(ap * 0.45, Math.abs(cam.focus - 14) / 55);

      // Katman 3: UZAK — Karlı Alpler
      drawLayerBlurred(ctx, W, H, farB, c => {
        const g = c.createLinearGradient(0, 0, 0, H * 0.65);
        g.addColorStop(0, '#224770'); g.addColorStop(0.7, '#7ca9ce'); g.addColorStop(1, '#e8d0ad');
        c.fillStyle = g; c.fillRect(0, 0, W, H);
        c.fillStyle = '#334659';
        c.beginPath(); c.moveTo(0, H * 0.62); c.lineTo(220, H * 0.24); c.lineTo(430, H * 0.50); c.lineTo(660, H * 0.16); c.lineTo(860, H * 0.45); c.lineTo(W, H * 0.34); c.lineTo(W, H); c.lineTo(0, H); c.fill();
        c.fillStyle = '#f2f6fa';
        c.beginPath(); c.moveTo(660, H * 0.16); c.lineTo(718, H * 0.29); c.lineTo(682, H * 0.27); c.lineTo(656, H * 0.32); c.lineTo(626, H * 0.27); c.closePath(); c.fill();
        c.beginPath(); c.moveTo(220, H * 0.24); c.lineTo(260, H * 0.33); c.lineTo(230, H * 0.31); c.lineTo(192, H * 0.33); c.closePath(); c.fill();
      });

      // Katman 2: ORTA — Dağ Kulübesi ve Çayır
      drawLayerBlurred(ctx, W, H, midB, c => {
        c.fillStyle = '#2d472c';
        c.beginPath(); c.moveTo(0, H * 0.56); c.quadraticCurveTo(W * 0.5, H * 0.50, W, H * 0.58); c.lineTo(W, H); c.lineTo(0, H); c.fill();
        // Ahşap dağ kulübesi
        const kx = W * 0.56, ky = H * 0.54;
        c.fillStyle = '#6e4930'; c.fillRect(kx - 46, ky - 34, 92, 52);
        c.fillStyle = '#38251a';
        c.beginPath(); c.moveTo(kx - 58, ky - 32); c.lineTo(kx, ky - 72); c.lineTo(kx + 58, ky - 32); c.closePath(); c.fill();
        c.fillStyle = '#f7d27a'; c.fillRect(kx - 16, ky - 18, 16, 16); c.fillRect(kx + 12, ky - 18, 14, 16);
      });

      // Katman 1: YAKIN — 20 cm Ön Planda Kırmızı Gelincikler
      drawLayerBlurred(ctx, W, H, nearB, c => {
        const sway = Math.sin(t * 2.1) * 4;
        const drawPoppy = (px, py, sc) => {
          c.strokeStyle = '#39682f'; c.lineWidth = 7 * sc;
          c.beginPath(); c.moveTo(px - 10, H + 10); c.quadraticCurveTo(px - 4, py + 70, px + sway, py); c.stroke();
          c.fillStyle = '#df3f35';
          for (let p = 0; p < 5; p++) {
            const a = (p / 5) * Math.PI * 2;
            c.beginPath(); c.ellipse(px + sway + Math.cos(a) * 24 * sc, py + Math.sin(a) * 18 * sc, 24 * sc, 18 * sc, a, 0, Math.PI * 2); c.fill();
          }
          c.fillStyle = '#1b1615'; c.beginPath(); c.arc(px + sway, py, 12 * sc, 0, Math.PI * 2); c.fill();
        };
        drawPoppy(W * 0.24, H * 0.72, 1.15);
        drawPoppy(W * 0.36, H * 0.80, 0.85);
      });
    }

    // =========================================================================
    // GENEL POZLAMA PARLAKLIĞI + ISO GÜRÜLTÜSÜ (HDR BİRLEŞİMİNDE NÖTR)
    // =========================================================================
    if (!isHdrMerged && level.key !== 'hdr') {
      // Kar sahnesinde +1.3 EV gerçek dengeli beyaz olacak şekilde görsel offset uygula
      const visualEV = level.key === 'snow' ? (meterEV - 1.3) : meterEV;
      if (visualEV > 0.06) {
        const a = clamp(visualEV / 3.1, 0, 0.88);
        ctx.fillStyle = `rgba(255,253,246,${a})`;
        ctx.fillRect(0, 0, W, H);
      } else if (visualEV < -0.06) {
        const a = clamp(-visualEV / 3.1, 0, 0.90);
        ctx.fillStyle = `rgba(4,6,8,${a})`;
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

    // Seviyeye özel teknik kriterler
    if (level.key === 'landscape') {
      add(ap >= 8 && ap <= 16, `Diyafram (f/${ap})`, ap >= 8 && ap <= 16 ? 'Manzara için baştan sona netlik sağlayan ideal diyafram.' : 'Manzarada geniş alan derinliği için f/8–f/16 arası seç.');
      add(iso <= 400, `ISO (${iso})`, iso <= 400 ? 'Temiz, gürültüsüz görüntü.' : 'Gündüz manzarasında ISO 100–400 arası en temiz kaliteyi verir.');
      add(cam.tripod || sh <= 1 / 60, `Titreşim (${shLbl})`, (cam.tripod || sh <= 1 / 60) ? 'Kare net ve titreşimsiz.' : 'Elde bu hız titreme yapar; enstantaneyi hızlandır veya Tripod aç.');
    } else if (level.key === 'portrait') {
      add(ap <= 2.8, `Arka Plan Bokeh (f/${ap})`, ap <= 2.8 ? 'Harika! Açık diyafram arka planı kremsi biçimde eritti.' : 'Portrede arka planı ayırmak için f/1.8–f/2.8 gibi açık diyafram seç.');
      const focOk = cam.focus >= 38 && cam.focus <= 62;
      add(focOk, `Yüz Netliği`, focOk ? 'Gözler ve yüz jilet gibi net.' : 'Odak halkasını ORTA (yüz) mesafesine getir.');
      add(cam.tripod || sh <= 1 / 125, `Enstantane (${shLbl})`, (cam.tripod || sh <= 1 / 125) ? 'Portre net ve titreşimsiz.' : 'Portrede güvenli netlik için en az 1/125 sn kullan.');
    } else if (level.key === 'snow') {
      add(ap >= 5.6 && ap <= 16, `Diyafram (f/${ap})`, ap >= 5.6 && ap <= 16 ? 'Karlı geçitte derinlik ve netlik harika.' : 'Manzara derinliği için f/5.6–f/16 arası idealdir.');
      add(iso <= 400, `ISO (${iso})`, iso <= 400 ? 'Temiz ve pürüzsüz kar dokusu.' : 'Parlak karda ISO 100–400 yeterlidir.');
    } else if (level.key === 'street') {
      add(sh <= 1 / 250, `Hareket Dondurma (${shLbl})`, sh <= 1 / 250 ? 'Yürüyen yaya net biçimde dondu.' : 'Sokakta yürüyen figürü dondurmak için en az 1/250 sn kullan.');
      add(Boolean(motion.inBeam), 'Karar Anı (Işık Hüzmesi)', motion.inBeam ? 'Tam anında! Yaya altın ışık hüzmesinin içinde yakalandı.' : 'Yaya ışık huzmesinin dışındayken bastın — tam parlak banda girdiğinde çek!');
    } else if (level.key === 'architecture') {
      const tiltOk = Math.abs(cam.tilt || 0) <= 0.7;
      add(tiltOk, `Elektronik Terazi (${(cam.tilt || 0).toFixed(1)}°)`, tiltOk ? 'Dikeyler ve ufuk tam 0° dengede!' : 'Bina eğik duruyor! Elektronik teraziyi 0.0° civarına getir.');
      add(ap >= 8 && ap <= 16, `Mimari Keskinlik (f/${ap})`, ap >= 8 && ap <= 16 ? 'Taş detayları köşeden köşeye keskin.' : 'Mimaride en keskin diyafram f/8–f/16 aralığıdır.');
      add(iso <= 400, `ISO (${iso})`, iso <= 400 ? 'Gürültüsüz, temiz mimari doku.' : 'Düşük ISO (100–400) ile daha temiz taş dokusu alırsın.');
    } else if (level.key === 'macro') {
      const nearOk = cam.focus <= 26;
      add(nearOk, 'Yakın Makro Odak', nearOk ? 'Çiçek ve arı milimetrik netlikte!' : 'Odak kaçtı! Odak halkasını en YAKIN (0–25) konumuna çevir.');
      add(ap >= 5.6 && ap <= 11, `Makro Alan Derinliği (f/${ap})`, ap >= 5.6 && ap <= 11 ? 'Çok ince makro alan derinliği başarıyla dengelendi.' : 'Makroda f/1.8 fazla sığ kalır; f/5.6–f/11 arası idealdir.');
      add(sh <= 1 / 500, `Kanat Dondurma (${shLbl})`, sh <= 1 / 500 ? 'Arının kanatları havada dondu!' : 'Uçan arıyı dondurmak için en az 1/500 sn gerekir.');
    } else if (level.key === 'waterfall') {
      add(cam.tripod, 'Tripod Desteği', cam.tripod ? 'Tripod sayesinde kayalar jilet gibi sabit.' : 'Uzun pozlamada elde çekim titrer! Önce Tripod’u aç.');
      add(cam.ndOn, 'ND64 Filtre (6 Durak)', cam.ndOn ? 'ND filtre gündüz ışığını kesip uzun pozlamaya izin verdi.' : 'Gündüz ışığında 1/2"–4" çekmek için ND Filtre takmalısın.');
      add(sh >= 0.5, `İpeksi Su Süresi (${shLbl})`, sh >= 0.5 ? 'Su tül gibi ipeksi akıyor!' : 'Suyun ipeksi görünmesi için en az 1/2 sn veya daha uzun süre (1"–2") seç.');
    } else if (level.key === 'panning') {
      const panSpd = sh >= 1 / 65 && sh <= 1 / 14;
      add(panSpd, `Pan Enstantanesi (${shLbl})`, panSpd ? 'Arka planı hız çizgisine çeviren kusursuz pan süresi!' : 'Panning için 1/15 – 1/60 sn arası (özellikle 1/30–1/60) kullan.');
      const err = Math.abs((motion.bikeX || 0) - (cam.panX || 0.5));
      const trackOk = err <= 0.16 && motion.inZone;
      add(trackOk, 'Vizör Takip İsabeti', trackOk ? 'Süper takip! Bisikletli net, arka plan akıyor!' : 'Fareyle vizörde bisikletliyi takip edip kutu yeşilken doğrudan vizöre tıkla (veya Space’e bas)!');
    } else if (level.key === 'bird') {
      add(sh <= 1 / 1500, `Hızlı Enstantane (${shLbl})`, sh <= 1 / 1500 ? 'Atmacanın kanatları havada donduruldu!' : 'Uçan kuşu dondurmak için en az 1/2000 sn gerekir.');
      add(cam.af === 'AF-C', `Netleme Modu (${cam.af})`, cam.af === 'AF-C' ? 'Sürekli netleme (AF-C) hareketli kuşu takip etti.' : 'Hızlı uçan konu için mutlaka AF-C (Sürekli Netleme) seç.');
      add(Boolean(motion.inZone), 'Kadraj Zamanlaması', motion.inZone ? 'Atmaca tam kadrajın kalbinde yakalandı!' : 'Kuş kadrajın kenarındaydı — merkez bölgeye girdiğinde bas!');
    } else if (level.key === 'night') {
      add(cam.tripod, 'Tripod Desteği', cam.tripod ? 'Gece uzun pozlamada şehir silüeti jilet gibi.' : '2–4 sn gece pozlaması elde çekilemez; Tripod’u aç!');
      add(sh >= 1.0, `Işık İzleri Süresi (${shLbl})`, sh >= 1.0 ? 'Araç farları uzun ışık nehirlerine dönüştü!' : 'Kesintisiz far izleri için en az 1"–4" pozlama süresi seç.');
      add(iso <= 400, `Gece Temizliği (ISO ${iso})`, iso <= 400 ? 'Tripod sayesinde düşük ISO ile sıfır kumlanma!' : 'Tripod varken yüksek ISO’ya gerek yok; ISO 100–400 seç.');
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
      return { ok: false, msg: 'Basamaklamada 3 karenin birebir üst üste oturması için önce Tripod’u açmalısın!' };
    }
    if (level.features.bracket === 'hdr') {
      if (ap < 5.6 || ap > 16) return { ok: false, msg: 'HDR manzara için diyaframı f/5.6–f/16 arasında sabit tut (ör. f/8).' };
      if (iso > 400) return { ok: false, msg: 'Temiz HDR birleştirmesi için ISO’yu 100–400 arası sabit tut.' };
      let slotIdx = -1;
      if (meterEV >= -2.55 && meterEV <= -1.45) slotIdx = 0;      // -2 EV (Gökyüzü)
      else if (meterEV >= -0.55 && meterEV <= 0.55) slotIdx = 1;  //  0 EV (Orta)
      else if (meterEV >= 1.45 && meterEV <= 2.55) slotIdx = 2;   // +2 EV (Gölge)
      if (slotIdx === -1) {
        return { ok: false, msg: `Şu an ${(meterEV >= 0 ? '+' : '') + meterEV.toFixed(1)} EV’desin. Enstantaneyi değiştirerek −2 EV (1/125), 0 EV (1/30) veya +2 EV (1/8) çek!` };
      }
      if (slots[slotIdx]) {
        const names = ['−2 EV (Gökyüzü)', '0 EV (Orta Ton)', '+2 EV (Kemer Gölgesi)'];
        return { ok: false, msg: `${names[slotIdx]} karesini zaten aldın! Şimdi eksik kalan diğer pozlama basamağını çek.` };
      }
      return { ok: true, slotIdx, meterEV };
    }

    if (level.features.bracket === 'focus') {
      if (cam.af !== 'MF') return { ok: false, msg: 'Odak basamaklamada odak düzlemlerini elle kaydırmak için MF (Manuel Netleme) seç!' };
      if (meterEV < -0.75 || meterEV > 0.75) return { ok: false, msg: `Pozlama ${(meterEV >= 0 ? '+' : '') + meterEV.toFixed(1)} EV’de. Önce 0 EV’ye dengele (ör. f/8, 1/125, ISO 100).` };
      if (ap < 5.6 || ap > 11) return { ok: false, msg: 'Odak basamaklamada lensin en keskin aralığı f/5.6–f/11 idealdir.' };
      let slotIdx = -1;
      if (cam.focus <= 26) slotIdx = 0;                        // Yakın (Gelincik)
      else if (cam.focus >= 38 && cam.focus <= 62) slotIdx = 1; // Orta (Kulübe)
      else if (cam.focus >= 76) slotIdx = 2;                    // Uzak (Zirve)
      if (slotIdx === -1) {
        return { ok: false, msg: 'Odak halkasını tam YAKIN (Çiçek), ORTA (Kulübe) veya UZAK (Zirve) noktasına getirip çek!' };
      }
      if (slots[slotIdx]) {
        const names = ['Yakın (Gelincik)', 'Orta (Kulübe)', 'Uzak (Zirve)'];
        return { ok: false, msg: `${names[slotIdx]} odak katmanını zaten çektin! Şimdi eksik kalan odak mesafesine geç.` };
      }
      return { ok: true, slotIdx, meterEV };
    }
    return { ok: false, msg: 'Bilinmeyen basamaklama türü.' };
  }

  global.DeklansorEngine = {
    APERTURES, SHUTTERS, ISOS, LEVELS,
    WORLD_START_X, WORLD_SPACING, stationX, getRoadY,
    calcCameraEV, calcMeterEV, clamp, Sound,
    drawOverworld, renderViewfinderScene, getSceneMotion,
    evaluateShot, evaluateBracketShot
  };
})(typeof window !== 'undefined' ? window : globalThis);
