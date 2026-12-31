// huis.js: foto van het huis met live energie op kaartjes en bewegende stroomlijnen
// 31-12-2026 MK derde volledig scherm voor de Nest Hub, na dashboard en luchtfoto
//
// Overdag het dagbeeld, rond zonsondergang het avondbeeld, 's nachts donkerder (berekende zonnestand).
// Foto van de voorkant, kentekens en straatnaam zijn weggehaald. De Niro-lijn loopt langs de echte laadpaal; plek van batterij en net is schematisch.
// 31-12-2026 MK regen, sneeuw, wind (bomen, blaadjes), wolken en zon/maan op de foto; kaartjes kleiner
// De foto kijkt bijna naar het noorden (350 graden, bepaald uit de luchtfoto): rechts is oost, links is west.
// Gegevens: alleen de bestaande Dashboard data en het weer uit luchtfoto.js.
// Uitzetten: &uit=huis in de link. Alleen dit scherm bekijken: &huis=vast
'use strict';
const HuisScherm = (function () {
  const FW = 1740, FH = 1024;                                 // maat van het beeld (voorkant)
  const KAART = { zon: [205, 372], net: [1545, 130], huis: [860, 800], batterij: [1545, 500], auto: [1545, 880] };
  const LIJN = { zon: [[318, 372], [560, 300], [760, 470], [850, 745]], net: [[1430, 150], [1200, 300], [1060, 480], [930, 745]], batterij: [[1430, 500], [1200, 520], [1080, 620], [980, 745]],
    auto: [[970, 790], [1120, 690], [1195, 600], [1300, 720], [1430, 865]] };   // de auto-lijn loopt langs de laadpaal aan de gevel
  // stukken groen die in de wind bewegen: midden x, y en halve breedte, hoogte op de foto
  const GROEN = [[1330, 235, 130, 120], [1500, 210, 150, 150], [1400, 430, 120, 150], [1560, 420, 130, 150], [1500, 650, 120, 130], [1610, 720, 120, 160], [1530, 900, 150, 130],
    [640, 790, 120, 130], [800, 720, 130, 110], [930, 790, 110, 120], [770, 890, 150, 90], [1010, 570, 160, 110]];
  const klem = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), RAD = Math.PI / 180, KIJK = 350;
  const ICOON = {
    zon: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    net: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>', huis: '<path d="M3 11l9-8 9 8M5.5 9.5V21h13V9.5M10 21v-6h4v6"/>',
    batterij: '<rect x="6" y="5" width="12" height="16" rx="2"/><path d="M10 2.5h4M9.5 17h5M9.5 13h5"/>',
    auto: '<path d="M4 16v-4l2.5-5.5h11L20 12v4zM4 12h16M6 16v2.5M18 16v2.5"/>' };
  const CSS = `.hf{position:absolute;inset:0;overflow:hidden;background:#15141c;color:#fff;font-family:"Segoe UI",Roboto,Helvetica,Arial,sans-serif;user-select:none;-webkit-user-select:none}
  .hf>img{position:absolute;max-width:none}.hf canvas{position:absolute;left:0;top:0;width:100%;height:100%}
  .hf-k,.hf-w,.hf-d{position:absolute;background:rgba(18,28,40,.78);border:1px solid rgba(255,255,255,.16);border-radius:10px;box-shadow:0 4px 14px rgba(0,0,0,.35);white-space:nowrap}
  .hf-k{min-width:118px;padding:5px 10px 6px;transform:translate(-50%,-50%)}
  .hf svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
  .hf-k div{display:flex;align-items:center;gap:5px;font-size:14px;font-weight:600;color:var(--kl)}.hf-k div span{color:#fff}
  .hf-k b{font-size:20px;line-height:1.15;font-weight:700}.hf-k small{font-size:13px;color:#d3d9e1;margin-left:6px}
  .hf-k.aan{border-color:var(--kl);box-shadow:0 0 12px -2px var(--kl),0 4px 14px rgba(0,0,0,.35)}
  .hf-w{left:16px;top:14px;padding:7px 13px 8px}.hf-w b{display:block;font-size:36px;line-height:1;font-weight:600;font-variant-numeric:tabular-nums}
  .hf-w span{display:block;font-size:14px;margin-top:3px;color:#dfe4eb}.hf-w span:empty{display:none}
  .hf-d{left:16px;bottom:14px;width:204px;padding:7px 12px 8px;font-size:13px}.hf-d h2{margin:0 0 1px;font-size:14px}
  .hf-d p{margin:0;display:flex;justify-content:space-between;line-height:1.55;color:#d3d9e1}.hf-d p b{color:#fff}
  @media(min-width:1200px){.hf-k{min-width:148px;padding:7px 13px 8px}.hf svg{width:19px;height:19px}.hf-k div{font-size:17px}.hf-k b{font-size:25px}.hf-k small{font-size:16px}.hf-w b{font-size:46px}.hf-w span{font-size:17px}.hf-d{width:256px;font-size:16px}.hf-d h2{font-size:17px}}`;
  function maak(plaats, opties) {
    opties = Object.assign({ fps: 20 }, opties);
    if (!document.getElementById('hf-css')) { const s = document.createElement('style'); s.id = 'hf-css'; s.textContent = CSS; document.head.append(s); }
    const el = document.createElement('div'); el.className = 'hf';
    el.innerHTML = '<img alt=""><img alt=""><canvas></canvas>' + Object.keys(KAART).map(k => '<div class="hf-k" data-k="' + k + '"><div><svg viewBox="0 0 24 24">' + ICOON[k] + '</svg><span></span></div><b></b><small></small></div>').join('')
      + '<div class="hf-w"><b></b><span></span><span></span><span></span></div><div class="hf-d"><h2>Vandaag</h2>' + '<p><span></span><b></b></p>'.repeat(6) + '</div>';
    plaats.append(el);
    const [img, dagImg] = el.querySelectorAll('img'), cv = el.querySelector('canvas'), x = cv.getContext('2d'), w3 = el.querySelector('.hf-w').children, rij = [...el.querySelectorAll('.hf-d p')], krt = {};
    el.querySelectorAll('.hf-k').forEach(k => { krt[k.dataset.k] = k; });
    let W = 0, H = 0, s = 1, ox = 0, oy = 0, sch = 1, d = null, weer = null, tijd = null, r = null, aan = false, vorige = 0, T = 0, raf = 0, minuut = '';
    let L = null, deel = [], spat = [], groen = [], flits = 0, wolkX = 0, vlek = null;
    const P = p => [ox + p[0] * s, oy + p[1] * s];
    function maat() {
      W = el.clientWidth; H = el.clientHeight; minuut = ''; if (!W || !H) return; s = Math.max(W / FW, H / FH); ox = (W - FW * s) / 2; oy = (H - FH * s) / 2;
      sch = Math.min(window.devicePixelRatio || 1, 1.5); cv.width = W * sch; cv.height = H * sch;
      for (const q of [img, dagImg]) Object.assign(q.style, { left: ox + 'px', top: oy + 'px', width: FW * s + 'px', height: FH * s + 'px' });
      for (const k in KAART) { const p = P(KAART[k]); krt[k].style.left = p[0] + 'px'; krt[k].style.top = p[1] + 'px'; }
      deel = []; spat = [];
    }
    function tekst() {
      if (weer && !weer.onbekend && weer.wind != null) w3[3].innerHTML = 'Wind ' + Luchtfoto.streek(weer.richting) + ' ' + Luchtfoto.bft(weer.wind) + ' Bft <svg viewBox="0 0 24 24" style="vertical-align:-2px;transform:rotate(' + Math.round(weer.richting + 180 - KIJK) + 'deg)"><path d="M12 21V4M6 10l6-6 6 6"/></svg>'; else w3[3].textContent = '';
      const n = new Date(tijd == null ? Date.now() : tijd), t = weer && weer.temp != null ? weer.temp : d && d.temp;
      w3[0].textContent = n.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }); w3[1].textContent = n.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
      w3[2].textContent = [t == null ? '' : Number(t).toFixed(1).replace('.', ',') + '°', weer && !weer.onbekend ? Luchtfoto.weerTekst(weer) : ''].filter(Boolean).join(', ');
      if (!d) return;
      const e = Luchtfoto.rekenEnergie(d), M = e.MIN, k1 = v => (v == null ? '-' : Number(v).toFixed(1).replace('.', ',') + ' kWh'), eur = v => (v == null ? '-' : '€ ' + Math.abs(v).toFixed(2).replace('.', ','));
      const pct = v => (v == null ? '' : Math.round(v) + '%'), weg = d.niroStatus && (d.niroStatus.rijdt || (d.niroStatus.plek && d.niroStatus.plek !== 'thuis'));
      r = { zon: ['Zonnepanelen', e.z, '#ffd84a', e.z >= M ? 'wekt op' : 'geen zon'], huis: ['Huis', e.huis, '#8fc7ff', 'verbruikt'],
        net: ['Stroomnet', Math.abs(e.g), e.g > 0 ? '#5fd17a' : '#ff8f5a', Math.abs(e.g) < M ? 'in balans' : e.g > 0 ? 'verkopen' : 'kopen', e.g > 0],
        batterij: ['Batterij ' + pct(d.soc), Math.abs(e.b), '#7be08a', Math.abs(e.b) < M ? 'in rust' : e.b > 0 ? 'levert' : 'laadt', e.b < 0],
        auto: ['Niro ' + pct(d.niro), e.a, '#c79bff', e.alfen ? 'bij Alfen' : e.a >= M ? 'laadt' : weg ? 'niet thuis' : 'laadt niet'] };
      for (const k in r) { const q = krt[k]; q.style.setProperty('--kl', r[k][2]); q.classList.toggle('aan', r[k][1] >= M); q.querySelector('span').textContent = r[k][0]; q.querySelector('b').textContent = e.kw(r[k][1]); q.querySelector('small').textContent = r[k][3]; }
      const g = d.dag || {}, na = String(d.advies || '').split('|')[1];
      [['Zon opgewekt', k1(d.zon && d.zon.vandaag)], ['Gekocht', k1(g.kwhIn)], ['Verkocht', k1(g.kwhUit)], [g.saldo > 0 ? 'Winst' : 'Kosten', eur(g.saldo)], ['Stroomprijs nu', eur(d.prijs)], ['Batterij', na ? na.trim() : d.sturingTekst || '-']]
        .forEach((q, i) => { rij[i].firstChild.textContent = q[0]; rij[i].lastChild.textContent = q[1]; });
    }
    // ---------- licht, zon en maan ----------
    // de laatste opkomst en eerstvolgende ondergang rond nu; null als hij niet op is
    function boog(ms, tijden) {
      const op = [], onder = []; for (const k of [-1, 0, 1]) { const t = tijden(ms + k * 86400000); if (t.op != null) op.push(t.op); if (t.onder != null) onder.push(t.onder); }
      const a = Math.max(...op.filter(t => t <= ms)), b = Math.min(...onder.filter(t => t > ms)), n = Math.min(...op.filter(t => t > ms));
      return { op: a, onder: b, straks: n, aan: isFinite(a) && isFinite(b) && n > b, f: (ms - a) / (b - a) };
    }
    function licht() {
      const ms = tijd == null ? Date.now() : tijd, w = weer || Luchtfoto.HELDER, alt = Luchtfoto.stand(ms, Luchtfoto.zonPlek).alt;
      const grijs = klem((w.wolken / 100 - .5) / .5), dag = klem((alt - 1) / 6), nat = w.regen > 0 ? 1 : 0;
      L = { w, alt, grijs, dag, zon: boog(ms, Luchtfoto.zonTijden), maan: boog(ms, Luchtfoto.maanTijden), fase: Luchtfoto.maanFase(ms), kant: Math.sin((w.richting + 180 - KIJK) * RAD), diep: -Math.cos((w.richting + 180 - KIJK) * RAD) * .45 };   // waar het heen waait: rechts en omlaag op het scherm
      // overdag het dagbeeld, rond zonsondergang het avondbeeld, 's nachts donkerder; bij bewolking grijzer
      L.fDag = 'brightness(' + (1 - .2 * grijs - .08 * nat).toFixed(2) + ') saturate(' + (1 - .35 * grijs).toFixed(2) + ')';
      L.fNacht = 'brightness(' + (1 - .38 * klem((-alt - 5) / 8)).toFixed(2) + ')';
      dagImg.style.opacity = dag.toFixed(2); dagImg.style.filter = L.fDag; img.style.filter = L.fNacht; knip();
    }
    function knip() {                        // stukken groen uit de foto, met zachte rand, voor de beweging in de wind
      if (!img.naturalWidth || !dagImg.naturalWidth) return;
      const q = img.naturalWidth / FW;
      groen = GROEN.map(([cx, cy, a, b]) => {
        const c = document.createElement('canvas'), g = c.getContext('2d'), k = s * sch; c.width = Math.ceil(2 * a * k); c.height = Math.ceil(2 * b * k);
        const zet = (beeld, f, al) => { if (!al) return; g.filter = f; g.globalAlpha = al; g.drawImage(beeld, (cx - a) * q, (cy - b) * q, 2 * a * q, 2 * b * q, 0, 0, c.width, c.height); };
        zet(img, L.fNacht, 1); zet(dagImg, L.fDag, L.dag); g.filter = 'none'; g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in';
        g.scale(c.width / 2, c.height / 2); const v = g.createRadialGradient(1, 1, .45, 1, 1, 1); v.addColorStop(0, '#000'); v.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = v; g.fillRect(0, 0, 2, 2);
        return { c, p: P([cx - a, cy - b]), b: 2 * a * s, h: 2 * b * s, f: cx * .013 + cy * .009 };
      });
    }
    function waai() {
      const v = klem((L.w.wind - .5) / 14); if (v <= 0) return;
      const vl = .6 + .4 * Math.sin(T * .55) * Math.sin(T * .23 + 1), A = (1 + v * 7) * vl * (W / 1024);
      for (const g of groen) { const u = Math.sin(T * (1.3 + v * 1.8) + g.f * 6), d = A * (u * .7 + .45 * L.kant), e = A * .35 * Math.cos(T * (1.7 + v) + g.f * 9);
        x.save(); x.translate(g.p[0], g.p[1] + g.h); x.transform(1, 0, -d / g.h * 1.4, 1, 0, 0); x.drawImage(g.c, 0, -g.h + e, g.b, g.h); x.restore(); }
    }
    function gloed(px, py, straal, stops) { const g = x.createRadialGradient(px, py, 0, px, py, straal); stops.forEach(q => g.addColorStop(q[0], q[1])); x.fillStyle = g; x.fillRect(px - straal, py - straal, 2 * straal, 2 * straal); }
    function wolken(dt) {                    // wolkenschaduw over de tuin en wolkjes langs de zon of maan
      if (!vlek) { vlek = [0, 255].map(k => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
        [[80, 70, 52], [128, 56, 54], [172, 70, 50], [110, 80, 44], [150, 82, 42]].forEach(([a, b, q]) => { const v = g.createRadialGradient(a, b, 0, a, b, q); v.addColorStop(0, `rgba(${k},${k},${k},.5)`); v.addColorStop(1, `rgba(${k},${k},${k},0)`); g.fillStyle = v; g.fillRect(0, 0, 256, 128); }); return c; }); }
      const w = L.w.wolken / 100; wolkX += dt * (L.kant < 0 ? -1 : 1) * Math.max(.35, Math.abs(L.kant)) * (3 + L.w.wind * 2.2) * W / 1024; if (w < .12) return;
      const rond = (v, n) => ((v % n) + n) % n;
      if (L.dag > .2 && w < .9) { x.globalAlpha = .55 * L.dag * (1 - L.grijs * .7); for (let i = 0; i < 3; i++) x.drawImage(vlek[0], rond(i * W * .6 + wolkX * 1.6, W * 1.8) - W * .6, H * (.12 + .27 * i), W * .6, H * .5); }
      x.globalAlpha = (.25 + .55 * w) * (.22 + .78 * L.dag); const n = Math.round(2 + w * 6);
      for (let i = 0; i < n; i++) { const b = W * (.13 + .05 * (i % 3)); x.drawImage(vlek[1], rond(i * W * 1.2 / n + wolkX * (.8 + .1 * (i % 3)), W * 1.2) - W * .15, H * (-.03 + .035 * (i % 3)), b, b * .42); }
      x.globalAlpha = 1;
    }
    function hemel() {                       // zon of maan op de boog, van opkomst rechts (oost) naar ondergang links (west)
      const isZon = L.zon.aan, b = isZon ? L.zon : L.maan, m = W / 1024, X = f => W * (.76 - .515 * f), Y = f => H * (.155 - .115 * Math.sin(Math.PI * f)), uu = t => new Date(t).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
      x.font = '600 ' + 13 * m + 'px "Segoe UI",Roboto,Arial,sans-serif'; x.textAlign = 'center'; x.shadowColor = 'rgba(0,0,0,.8)'; x.shadowBlur = 4 * sch; x.fillStyle = '#fff';
      if (!b.aan) { if (isFinite(L.maan.straks)) x.fillText('Maan komt op om ' + uu(L.maan.straks), X(.5), H * .06); x.shadowBlur = 0; return; }
      x.fillText(uu(b.op), X(0), Y(0) + 17 * m); x.fillText(uu(b.onder), X(1), Y(1) + 17 * m); x.shadowBlur = 0;
      x.strokeStyle = isZon ? 'rgba(255,226,140,.6)' : 'rgba(205,220,255,.45)'; x.lineWidth = 1.5 * m; x.setLineDash([2, 6]); x.beginPath(); for (let i = 0; i <= 30; i++) x.lineTo(X(i / 30), Y(i / 30)); x.stroke(); x.setLineDash([]);
      const px = X(b.f), py = Y(b.f), z = 1 - L.grijs * .7;
      if (isZon) {
        const q = 15 * m, warm = 1 - klem((L.alt - 1) / 20), kl = [255, Math.round(236 - 80 * warm), Math.round(160 - 95 * warm)].join(',');
        x.globalCompositeOperation = 'lighter'; gloed(px, py, q * (11 + .4 * Math.sin(T * .8)), [[0, `rgba(${kl},${.6 * z})`], [.2, `rgba(${kl},${.22 * z})`], [1, `rgba(${kl},0)`]]);
        x.strokeStyle = `rgba(${kl},${.5 * z})`; x.lineWidth = 2 * m; x.lineCap = 'round'; x.beginPath();
        for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + T * .05, l = q * (i % 2 ? 1.75 : 2.1); x.moveTo(px + Math.cos(a) * q * 1.35, py + Math.sin(a) * q * 1.35); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); } x.stroke();
        x.globalCompositeOperation = 'source-over'; x.globalAlpha = .45 + .55 * z; x.fillStyle = `rgb(${kl})`; x.beginPath(); x.arc(px, py, q, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,245,.75)'; x.beginPath(); x.arc(px, py, q * .72, 0, 7); x.fill(); x.globalAlpha = 1;
      } else {
        const q = 16 * m, f = L.fase.fase, c = Math.cos(f * 2 * Math.PI); gloed(px, py, q * 7, [[0, `rgba(190,212,255,${.5 * z * (.3 + .7 * L.fase.deel)})`], [1, 'rgba(190,212,255,0)']]);
        x.save(); x.globalAlpha = .45 + .55 * z; x.translate(px, py); x.fillStyle = 'rgba(52,60,78,.95)'; x.beginPath(); x.arc(0, 0, q, 0, 7); x.fill(); if (f >= .5) x.scale(-1, 1);      // wassend: rechts verlicht
        x.fillStyle = '#f1f0e6'; x.beginPath(); x.arc(0, 0, q, -Math.PI / 2, Math.PI / 2); x.ellipse(0, 0, Math.abs(c) * q, q, 0, Math.PI / 2, -Math.PI / 2, c > 0); x.fill(); x.clip();
        x.fillStyle = 'rgba(150,152,150,.45)'; [[.3, -.35, .2], [.5, .2, .25], [-.2, .4, .22], [-.35, -.2, .28]].forEach(k => { x.beginPath(); x.arc(k[0] * q, k[1] * q, k[2] * q, 0, 7); x.fill(); }); x.restore();
      }
    }
    // ---------- regen, sneeuw, wind, mist en onweer ----------
    function neerslag(dt) {
      const w = L.w, m = W / 1024, R = Math.random, kant = L.kant, hel = .45 + .55 * L.dag;
      const wil = { r: w.regen > 0 ? Math.round(150 + Math.min(w.regen, 12) * 26) : 0, s: w.sneeuw > 0 ? Math.round(120 + Math.min(w.sneeuw, 5) * 50) : 0, b: Math.round(klem((w.wind - 3) * 2, 0, 24)), v: Math.round(klem((w.wind - 2) * 1.3, 0, 12)) };
      const tel = { r: 0, s: 0, b: 0, v: 0 }; deel = deel.filter(d => ++tel[d.k] <= wil[d.k]);
      for (const k in wil) for (let i = tel[k]; i < wil[k]; i++) deel.push({ k, x: R() * W, y: R() * H, z: .45 + R() * .55, f: R() * 7, l: R() });
      if (w.code === 45 || w.code === 48) { x.fillStyle = L.dag > .5 ? 'rgba(215,222,228,.42)' : 'rgba(110,120,135,.34)'; x.fillRect(0, 0, W, H); }
      x.lineCap = 'round';
      if (wil.r) {
        const sch2 = kant * klem(w.wind * .035, .03, .6); x.strokeStyle = `rgba(214,228,248,${.62 * hel})`;
        for (const dik of [0, 1]) { x.lineWidth = (dik ? 1.7 : 1) * m; x.beginPath(); for (const d of deel) if (d.k === 'r' && (d.z > .75) == dik) {
          const v = 780 * d.z * m, l = 34 * d.z * m; d.y += v * dt; d.x += v * sch2 * dt; if (d.y > H + 20) { d.y = -20 - R() * 40; d.x = R() * W * 1.4 - W * .2; }
          x.moveTo(d.x, d.y); x.lineTo(d.x - l * sch2, d.y - l); } x.stroke(); }
        if (spat.length < 14 + w.regen * 6 && R() < dt * (60 + w.regen * 30)) for (let i = 0; i < 2; i++) { const p = P([1010 + R() * 420, 650 + R() * 360]); spat.push({ p, t: 0 }); }
        x.lineWidth = 1.1 * m; spat = spat.filter(q => (q.t += dt * 2.2) < 1);     // kringetjes op de oprit
        for (const q of spat) { x.strokeStyle = `rgba(220,232,250,${.55 * (1 - q.t) * hel})`; x.beginPath(); x.ellipse(q.p[0], q.p[1], (2 + q.t * 9) * m, (1 + q.t * 5) * m, 0, 0, 7); x.stroke(); }
      } else spat = [];
      if (wil.s) { x.fillStyle = `rgba(255,255,255,${.9 * hel})`; x.beginPath(); for (const d of deel) if (d.k === 's') {
        d.y += 62 * d.z * m * dt; d.x += (kant * w.wind * 9 * d.z + Math.sin(T * 1.3 + d.f) * 14) * m * dt; if (d.y > H + 6) { d.y = -6; d.x = R() * W; } if (d.x > W + 6) d.x = -6; if (d.x < -6) d.x = W + 6;
        const q = (1 + 2.3 * d.z * d.z) * m; x.moveTo(d.x + q, d.y); x.arc(d.x, d.y, q, 0, 7); } x.fill(); }
      for (const d of deel) if (d.k === 'v') {                                      // windvegen
        d.l += dt * (.3 + w.wind * .025); if (d.l > 1) { d.l = 0; d.x = R() * W - kant * W * .1; d.y = R() * H - L.diep * H * .1; }
        const v = (60 + w.wind * 22) * m, lang = (50 + w.wind * 7) * m; d.x += kant * v * dt; d.y += L.diep * v * dt; const n = Math.hypot(kant, L.diep), ux = kant / n, uy = L.diep / n; x.strokeStyle = `rgba(255,255,255,${Math.sin(Math.PI * d.l) * (.14 + w.wind * .012) * hel})`; x.lineWidth = 1.5 * m;
        x.beginPath(); for (let i = 0; i <= 6; i++) { const q = lang * n * i / 6, g = Math.sin(d.f + d.l * 5 - i * .5) * 5 * m; x.lineTo(d.x - ux * q - uy * g, d.y - uy * q + ux * g); } x.stroke();
      } else if (d.k === 'b') {                                                     // blaadjes
        d.f += dt * 4; d.x += kant * (30 + w.wind * 19) * d.z * m * dt; d.y += (L.diep * (30 + w.wind * 19) * d.z + 12 + 26 * Math.sin(d.f * .6)) * m * dt;
        if (d.x > W + 12 || d.x < -12 || d.y > H + 12 || d.y < -12) { if (R() < Math.abs(kant) / (Math.abs(kant) + Math.abs(L.diep))) { d.x = kant > 0 ? -10 : W + 10; d.y = R() * H; } else { d.x = R() * W; d.y = L.diep > 0 ? -10 : H + 10; } }
        x.save(); x.translate(d.x, d.y); x.rotate(d.f); x.globalAlpha = .4 + .5 * L.dag; x.fillStyle = ['#7fa33a', '#c99a4b', '#b5713a'][Math.floor(d.l * 3)]; x.beginPath(); x.ellipse(0, 0, 5 * d.z * m, (1 + 1.6 * Math.abs(Math.sin(d.f * 1.3))) * m, 0, 0, 7); x.fill(); x.restore();
      }
      if (w.code >= 95 && R() < dt * .12) flits = 1;
      if (flits > 0) { x.fillStyle = `rgba(215,228,255,${flits * .38})`; x.fillRect(0, 0, W, H); flits = Math.max(0, flits - dt * 3.2); }
    }
    function beeld(dt) {
      if (W !== el.clientWidth || H !== el.clientHeight) maat(); if (!W || !H) return; T += dt;
      const m = Math.floor((tijd == null ? Date.now() : tijd) / 60000) + ''; if (m !== minuut) {
        minuut = m; tekst(); licht();
      }
      x.setTransform(sch, 0, 0, sch, 0, 0); x.clearRect(0, 0, W, H); if (L) { waai(); wolken(dt); hemel(); }
      if (r) stroom(); if (L) neerslag(dt);
    }
    function stroom() {
      for (const k in LIJN) {
        const w = r[k][1], st = Math.min(1, w / 8000); let p = LIJN[k].map(P); if (r[k][4]) p = p.reverse();
        const pad = () => { x.beginPath(); x.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length - 1; i++) { const e = i === p.length - 2 ? p[i + 1] : [(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2]; x.quadraticCurveTo(p[i][0], p[i][1], e[0], e[1]); } if (p.length === 2) x.lineTo(p[1][0], p[1][1]); };
        x.lineCap = 'round'; pad(); if (w < 50) { x.strokeStyle = 'rgba(255,255,255,.28)'; x.lineWidth = 2; x.setLineDash([1, 9]); x.stroke(); x.setLineDash([]); continue; }
        x.strokeStyle = r[k][2]; x.globalAlpha = .28; x.lineWidth = 11; x.stroke(); x.globalAlpha = 1; x.lineWidth = 4 + st * 2; x.setLineDash([1, 12]); x.lineDashOffset = -(T * (26 + st * 70)) % 13; x.stroke(); x.setLineDash([]);
      }
    }
    function lus(t) { if (!aan) return; raf = requestAnimationFrame(lus); if (t - vorige < 1000 / opties.fps - 4) return; const dt = Math.min(.12, (t - vorige) / 1000); vorige = t; beeld(dt); }
    const laad = (q, src) => new Promise((ok, fout) => { q.onload = ok; q.onerror = () => fout(new Error('beeld ' + src.slice(0, 40))); q.src = src; });
    const klaar = Promise.all([laad(img, opties.avond || 'img/huis/avond.jpg'), laad(dagImg, opties.dag || 'img/huis/dag.jpg')]);
    return { el, klaar, start() { if (aan) return; aan = true; vorige = performance.now(); raf = requestAnimationFrame(lus); }, stop() { aan = false; cancelAnimationFrame(raf); }, stap: beeld,
      zet(o) { if ('tijd' in o) tijd = o.tijd; if ('energie' in o) d = o.energie; if (o.weer) weer = o.weer; minuut = ''; } };
  }
  return { maak };
})();
