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
      }
    };
  })();

  // =========================================================================
  // ANİMASYONLU KEŞİF DÜNYASI (OVERWORLD RENDERER)
  // =========================================================================
  function drawOverworld(ctx, W, H, state, t) {
    const curLv = LEVELS[state.curIdx];
    // Gökyüzü
    const skyG = ctx.createLinearGradient(0, 0, 0, H * 0.72);
    skyG.addColorStop(0, curLv.skyTop);
    skyG.addColorStop(1, curLv.skyBot);
    ctx.fillStyle = skyG;
    ctx.fillRect(0, 0, W, H);

    // Güneş / Ay
    const isNight = curLv.key === 'night' || curLv.key === 'hdr';
    const sunX = W * 0.76 - (state.playerX * 0.08);
    const sunY = curLv.key === 'hdr' ? H * 0.44 : H * 0.22;
    ctx.save();
    const rg = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, isNight ? 58 : 74);
    rg.addColorStop(0, curLv.key === 'night' ? '#eef5ff' : '#fff2c7');
    rg.addColorStop(0.38, curLv.key === 'night' ? 'rgba(180,210,255,.26)' : 'rgba(246,195,120,.32)');
    rg.addColorStop(1, 'rgba(246,195,120,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(sunX, sunY, 74, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = curLv.key === 'night' ? '#f5f9ff' : '#fff4cf';
    ctx.beginPath(); ctx.arc(sunX, sunY, isNight ? 18 : 24, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Gece yıldızları
    if (curLv.key === 'night') {
      ctx.fillStyle = 'rgba(255,250,235,.75)';
      for (let i = 0; i < 36; i++) {
        const sx = ((i * 197 + 41) % W);
        const sy = ((i * 89 + 19) % (H * 0.45));
        const tw = 0.5 + 0.5 * Math.sin(t * 2.5 + i);
        ctx.globalAlpha = 0.25 + tw * 0.65;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
    }

    // Süzülen bulutlar
    ctx.fillStyle = curLv.key === 'night' ? 'rgba(80,95,125,.25)' : 'rgba(255,248,236,.35)';
    for (let i = 0; i < 5; i++) {
      const cx = ((i * 230 + t * (10 + i * 2) - state.playerX * 0.12) % (W + 180) + (W + 180)) % (W + 180) - 90;
      const cy = 62 + (i % 3) * 34;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 48 + i * 5, 14, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 28, cy - 6, 30, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Paralaks uzak dağlar
    const shiftFar = -(state.playerX * 0.18) % W;
    ctx.fillStyle = curLv.key === 'snow' ? '#7b99b5' : (curLv.key === 'night' ? '#171d2e' : '#2c3d46');
    for (let rep = -1; rep <= 1; rep++) {
      const ox = shiftFar + rep * W;
      ctx.beginPath();
      ctx.moveTo(ox, H);
      ctx.lineTo(ox, H * 0.60);
      ctx.lineTo(ox + 150, H * 0.34);
      ctx.lineTo(ox + 300, H * 0.52);
      ctx.lineTo(ox + 490, H * 0.28);
      ctx.lineTo(ox + 680, H * 0.49);
      ctx.lineTo(ox + 840, H * 0.35);
      ctx.lineTo(ox + W, H * 0.54);
      ctx.lineTo(ox + W, H);
      ctx.closePath();
      ctx.fill();
    }

    // Orta tepeler + ağaçlar
    const shiftMid = -(state.playerX * 0.42) % W;
    ctx.fillStyle = curLv.key === 'snow' ? '#c8d9e6' : (curLv.key === 'night' ? '#121821' : '#1f2e28');
    for (let rep = -1; rep <= 1; rep++) {
      const ox = shiftMid + rep * W;
      ctx.beginPath();
      ctx.moveTo(ox, H);
      ctx.quadraticCurveTo(ox + W * 0.25, H * 0.56, ox + W * 0.5, H * 0.65);
      ctx.quadraticCurveTo(ox + W * 0.78, H * 0.74, ox + W, H * 0.60);
      ctx.lineTo(ox + W, H);
      ctx.closePath();
      ctx.fill();
    }

    // Zemin ve patika
    const groundY = H * 0.76;
    ctx.fillStyle = curLv.key === 'snow' ? '#e7f0f7' : (curLv.key === 'night' ? '#14171c' : '#1c241e');
    ctx.fillRect(0, groundY, W, H - groundY);
    ctx.fillStyle = curLv.key === 'snow' ? '#c5d6e4' : '#2a2824';
    ctx.fillRect(0, groundY + 18, W, 38);
    // Patika kesik çizgi
    ctx.strokeStyle = 'rgba(232,194,136,.32)';
    ctx.setLineDash([12, 12]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, groundY + 37);
    ctx.lineTo(W, groundY + 37);
    ctx.stroke();
    ctx.setLineDash([]);

    // Dünya kamerası: 12 istasyon her 260 px aralıklı
    const SPACING = 260;
    const camX = state.playerX - W * 0.36;

    // İstasyon işaretleri ve sahne ikonları
    LEVELS.forEach((lv, idx) => {
      const wx = 180 + idx * SPACING;
      const sx = wx - camX;
      if (sx < -120 || sx > W + 120) return;

      const unlocked = state.freeMode || idx <= state.maxUnlocked;
      const stars = (state.stars[lv.id] || 0);
      const isNear = Math.abs(state.playerX - wx) < 58;

      // Sahneye özel arka siluet süsü
      ctx.save();
      ctx.translate(sx, groundY);
      drawStationProp(ctx, lv.key, t, unlocked);
      ctx.restore();

      // İstasyon direği + tabela
      ctx.save();
      ctx.translate(sx, groundY + 14);
      ctx.strokeStyle = unlocked ? '#e8c288' : '#525753';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -48); ctx.stroke();

      // Tabela kutusu
      const bw = 96, bh = 34;
      ctx.fillStyle = isNear ? '#2b251a' : (unlocked ? '#181c19' : '#141615');
      ctx.strokeStyle = isNear ? '#f2d096' : (stars > 0 ? '#6ec28f' : (unlocked ? '#6c634f' : '#333834'));
      ctx.lineWidth = isNear ? 2 : 1.3;
      roundRect(ctx, -bw / 2, -82, bw, bh, 7);
      ctx.fill(); ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = '700 10px ui-monospace,monospace';
      ctx.fillStyle = unlocked ? '#e8c288' : '#6c706b';
      ctx.fillText(`BÖLÜM ${String(lv.id).padStart(2, '0')}`, 0, -68);
      ctx.font = '600 11.5px system-ui,sans-serif';
      ctx.fillStyle = unlocked ? '#faf6ee' : '#6f746f';
      ctx.fillText(unlocked ? lv.short : '🔒 Kilitli', 0, -54);

      // Yıldızlar
      if (stars > 0) {
        ctx.font = '12px system-ui';
        ctx.fillStyle = '#f2c86b';
        ctx.fillText('★'.repeat(stars) + '☆'.repeat(3 - stars), 0, -89);
      }

      // Yakınsa zıplayan kamera uyarısı
      if (isNear && unlocked) {
        const bob = Math.sin(t * 5) * 4;
        ctx.fillStyle = '#e8c288';
        roundRect(ctx, -64, -124 + bob, 128, 25, 12);
        ctx.fill();
        ctx.fillStyle = '#131514';
        ctx.font = '700 11px system-ui,sans-serif';
        ctx.fillText('📷 Makineyi Kaldır', 0, -108 + bob);
      }
      ctx.restore();
    });

    // Kar taneleri (Kar bölümünde)
    if (curLv.key === 'snow') {
      ctx.fillStyle = 'rgba(255,255,255,.8)';
      for (let i = 0; i < 45; i++) {
        const fx = ((i * 97 + t * (28 + (i % 4) * 9)) % W);
        const fy = ((i * 61 + t * (40 + (i % 3) * 14)) % H);
        ctx.beginPath(); ctx.arc(fx, fy, 1.5 + (i % 3) * 0.7, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Fotoğrafçı karakteri
    const px = state.playerX - camX;
    const py = groundY + 34;
    drawPhotographer(ctx, px, py, state.walkPhase, state.facing, state.raisingCam, t);
  }

  function drawStationProp(ctx, key, t, unlocked) {
    ctx.globalAlpha = unlocked ? 0.85 : 0.35;
    if (key === 'waterfall') {
      ctx.fillStyle = '#33494a';
      ctx.fillRect(28, -90, 44, 90);
      ctx.fillStyle = '#8be0e0';
      for (let i = 0; i < 5; i++) {
        const y = -86 + ((t * 90 + i * 20) % 82);
        ctx.fillRect(42 + (i % 3) * 6, y, 4, 14);
      }
    } else if (key === 'architecture' || key === 'hdr') {
      ctx.fillStyle = '#4c453c';
      ctx.fillRect(32, -88, 56, 88);
      ctx.fillStyle = '#1b1d1e';
      ctx.beginPath(); ctx.arc(60, -34, 16, Math.PI, 0); ctx.lineTo(76, 0); ctx.lineTo(44, 0); ctx.closePath(); ctx.fill();
    } else if (key === 'macro' || key === 'focus_stack') {
      ctx.strokeStyle = '#538a4f'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(46, 0); ctx.lineTo(46, -28); ctx.stroke();
      ctx.fillStyle = '#e85d52';
      ctx.beginPath(); ctx.arc(46, -32, 9, 0, Math.PI * 2); ctx.fill();
    } else if (key === 'bird') {
      const bx = 54 + Math.sin(t * 2) * 18;
      const by = -95 + Math.cos(t * 3) * 8;
      const flap = Math.sin(t * 10) * 6;
      ctx.strokeStyle = '#1b222a'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(bx - 12, by + flap); ctx.quadraticCurveTo(bx - 4, by - 8, bx, by); ctx.quadraticCurveTo(bx + 4, by - 8, bx + 12, by + flap); ctx.stroke();
    } else if (key === 'night') {
      ctx.fillStyle = '#202636';
      ctx.fillRect(34, -85, 20, 85); ctx.fillRect(58, -62, 18, 62);
      ctx.fillStyle = '#f2c872';
      ctx.fillRect(39, -74, 4, 5); ctx.fillRect(46, -58, 4, 5); ctx.fillRect(63, -48, 4, 5);
    } else {
      // Çam ağacı
      ctx.fillStyle = '#1f3626';
      ctx.beginPath(); ctx.moveTo(52, -74); ctx.lineTo(34, -14); ctx.lineTo(70, -14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#473324'; ctx.fillRect(49, -14, 6, 14);
    }
    ctx.globalAlpha = 1;
  }

  function drawPhotographer(ctx, x, y, walkPhase, facing, raising, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(facing, 1);

    const stride = Math.sin(walkPhase) * 9;
    const bounce = Math.abs(Math.cos(walkPhase)) * 2.5;

    // Gölge
    ctx.fillStyle = 'rgba(0,0,0,.42)';
    ctx.beginPath(); ctx.ellipse(0, 2, 18, 5, 0, 0, Math.PI * 2); ctx.fill();

    // Bacaklar
    ctx.strokeStyle = '#2a3238'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-4, -26 - bounce); ctx.lineTo(-4 - stride, -2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5, -26 - bounce); ctx.lineTo(5 + stride, -2); ctx.stroke();

    // Sırt çantası
    ctx.fillStyle = '#6c4228';
    roundRect(ctx, -18, -56 - bounce, 14, 28, 5); ctx.fill();

    // Mont / Gövde
    ctx.fillStyle = '#c87c3e';
    roundRect(ctx, -10, -60 - bounce, 22, 36, 8); ctx.fill();

    // Baş + Bere
    ctx.fillStyle = '#f2caa6';
    ctx.beginPath(); ctx.arc(2, -70 - bounce, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#232c28';
    ctx.beginPath(); ctx.arc(2, -72 - bounce, 10.5, Math.PI, 0); ctx.fill();

    // Kollar & Fotoğraf Makinesi
    const raise = clamp(raising, 0, 1);
    const camX = 11 + raise * 7;
    const camY = -44 - bounce - raise * 25;
    ctx.strokeStyle = '#b46930'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(4, -52 - bounce); ctx.lineTo(camX, camY + 3); ctx.stroke();

    // Makine gövdesi + objektif
    ctx.fillStyle = '#181b1a';
    ctx.strokeStyle = '#e8c288'; ctx.lineWidth = 1.4;
    roundRect(ctx, camX - 6, camY - 5, 16, 11, 2.5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#323835';
    ctx.fillRect(camX + 9, camY - 3, 6, 7);

    // Makineyi kaldırınca minik ışık konisi
    if (raise > 0.3) {
      ctx.fillStyle = `rgba(232,194,136,${0.12 * raise})`;
      ctx.beginPath();
      ctx.moveTo(camX + 15, camY);
      ctx.lineTo(camX + 85, camY - 26);
      ctx.lineTo(camX + 85, camY + 26);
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
    calcCameraEV, calcMeterEV, clamp, Sound,
    drawOverworld, renderViewfinderScene, getSceneMotion,
    evaluateShot, evaluateBracketShot
  };
})(typeof window !== 'undefined' ? window : globalThis);
