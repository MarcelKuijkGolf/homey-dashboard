// huis.js: foto van het huis met live energie op kaartjes en bewegende stroomlijnen
// 31-12-2026 MK derde volledig scherm voor de Nest Hub, na dashboard en luchtfoto
//
// Overdag het dagbeeld, rond zonsondergang het avondbeeld, 's nachts donkerder (berekende zonnestand).
// Foto van de voorkant, kentekens en straatnaam zijn weggehaald. De Niro-lijn loopt langs de echte laadpaal; plek van batterij en net is schematisch.
// Gegevens: alleen de bestaande Dashboard data en het weer uit luchtfoto.js.
// Uitzetten: &uit=huis in de link. Alleen dit scherm bekijken: &huis=vast
'use strict';
const HuisScherm = (function () {
  const FW = 1740, FH = 1024;                                 // maat van het beeld (voorkant)
  const KAART = { zon: [650, 120], net: [1545, 130], huis: [860, 800], batterij: [1545, 500], auto: [1545, 880] };
  const LIJN = { zon: [[800, 160], [900, 200], [780, 470], [850, 715]], net: [[1395, 160], [1200, 300], [1060, 480], [930, 715]], batterij: [[1395, 500], [1200, 520], [1080, 620], [980, 715]],
    auto: [[1010, 790], [1120, 690], [1195, 600], [1300, 720], [1400, 850]] };   // de auto-lijn loopt langs de laadpaal aan de gevel
  const ICOON = {
    zon: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    net: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>', huis: '<path d="M3 11l9-8 9 8M5.5 9.5V21h13V9.5M10 21v-6h4v6"/>',
    batterij: '<rect x="6" y="5" width="12" height="16" rx="2"/><path d="M10 2.5h4M9.5 17h5M9.5 13h5"/>',
    auto: '<path d="M4 16v-4l2.5-5.5h11L20 12v4zM4 12h16M6 16v2.5M18 16v2.5"/>' };
  const CSS = `.hf{position:absolute;inset:0;overflow:hidden;background:#15141c;color:#fff;font-family:"Segoe UI",Roboto,Helvetica,Arial,sans-serif;user-select:none;-webkit-user-select:none}
  .hf>img{position:absolute;max-width:none}.hf canvas{position:absolute;left:0;top:0;width:100%;height:100%}
  .hf-k,.hf-w,.hf-d{position:absolute;background:rgba(18,28,40,.84);border:1px solid rgba(255,255,255,.16);border-radius:12px;box-shadow:0 6px 20px rgba(0,0,0,.4)}
  .hf-k{width:172px;padding:8px 13px 9px;transform:translate(-50%,-50%)}
  .hf svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}
  .hf-k div{display:flex;align-items:center;gap:7px;font-size:15px;font-weight:600;color:var(--kl)}.hf-k div span{color:#fff;white-space:nowrap}
  .hf-k b{display:block;font-size:24px;line-height:1.2;font-weight:700}.hf-k small{display:block;font-size:14px;color:#c9d0da;white-space:nowrap}
  .hf-k.aan{border-color:var(--kl);box-shadow:0 0 16px -2px var(--kl),0 6px 20px rgba(0,0,0,.4)}
  .hf-w{left:20px;top:18px;padding:10px 18px 11px}.hf-w b{display:block;font-size:46px;line-height:1;font-weight:600;font-variant-numeric:tabular-nums}
  .hf-w span{display:block;font-size:16px;margin-top:5px;color:#dfe4eb}
  .hf-d{left:20px;bottom:18px;width:262px;padding:10px 16px 11px;font-size:15px}.hf-d h2{margin:0 0 3px;font-size:17px}
  .hf-d p{margin:0;display:flex;justify-content:space-between;line-height:1.65;color:#d3d9e1;white-space:nowrap}.hf-d p b{color:#fff}
  @media(min-width:1200px){.hf-k{width:215px;padding:11px 16px}.hf-k div{font-size:18px}.hf-k b{font-size:30px}.hf-k small{font-size:17px}.hf-w b{font-size:58px}.hf-w span{font-size:20px}.hf-d{width:325px;font-size:19px}.hf-d h2{font-size:21px}}`;
  function maak(plaats, opties) {
    opties = Object.assign({ fps: 20 }, opties);
    if (!document.getElementById('hf-css')) { const s = document.createElement('style'); s.id = 'hf-css'; s.textContent = CSS; document.head.append(s); }
    const el = document.createElement('div'); el.className = 'hf';
    el.innerHTML = '<img alt=""><img alt=""><canvas></canvas>' + Object.keys(KAART).map(k => '<div class="hf-k" data-k="' + k + '"><div><svg viewBox="0 0 24 24">' + ICOON[k] + '</svg><span></span></div><b></b><small></small></div>').join('')
      + '<div class="hf-w"><b></b><span></span><span></span></div><div class="hf-d"><h2>Vandaag</h2>' + '<p><span></span><b></b></p>'.repeat(6) + '</div>';
    plaats.append(el);
    const [img, dagImg] = el.querySelectorAll('img'), cv = el.querySelector('canvas'), x = cv.getContext('2d'), w3 = el.querySelector('.hf-w').children, rij = [...el.querySelectorAll('.hf-d p')], krt = {};
    el.querySelectorAll('.hf-k').forEach(k => { krt[k.dataset.k] = k; });
    let W = 0, H = 0, s = 1, ox = 0, oy = 0, sch = 1, d = null, weer = null, tijd = null, r = null, aan = false, vorige = 0, T = 0, raf = 0, minuut = '';
    const P = p => [ox + p[0] * s, oy + p[1] * s];
    function maat() {
      W = el.clientWidth; H = el.clientHeight; if (!W || !H) return; s = Math.max(W / FW, H / FH); ox = (W - FW * s) / 2; oy = (H - FH * s) / 2;
      sch = Math.min(window.devicePixelRatio || 1, 1.5); cv.width = W * sch; cv.height = H * sch;
      for (const q of [img, dagImg]) Object.assign(q.style, { left: ox + 'px', top: oy + 'px', width: FW * s + 'px', height: FH * s + 'px' });
      for (const k in KAART) { const p = P(KAART[k]); krt[k].style.left = p[0] + 'px'; krt[k].style.top = p[1] + 'px'; }
    }
    function tekst() {
      const n = new Date(tijd == null ? Date.now() : tijd), t = weer && weer.temp != null ? weer.temp : d && d.temp;
      w3[0].textContent = n.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }); w3[1].textContent = n.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
      w3[2].textContent = [t == null ? '' : Number(t).toFixed(1).replace('.', ',') + '°', weer && !weer.onbekend ? Luchtfoto.weerTekst(weer) : ''].filter(Boolean).join(', ');
      if (!d) return;
      const e = Luchtfoto.rekenEnergie(d), M = e.MIN, k1 = v => (v == null ? '-' : Number(v).toFixed(1).replace('.', ',') + ' kWh'), eur = v => (v == null ? '-' : '€ ' + Math.abs(v).toFixed(2).replace('.', ','));
      const pct = v => (v == null ? '' : Math.round(v) + '%'), weg = d.niroStatus && (d.niroStatus.rijdt || (d.niroStatus.plek && d.niroStatus.plek !== 'thuis'));
      r = { zon: ['Zonnepanelen', e.z, '#ffd84a', e.z >= M ? 'wekt op' : 'geen opbrengst'], huis: ['Huis', e.huis, '#8fc7ff', 'verbruikt nu'],
        net: ['Stroomnet', Math.abs(e.g), e.g > 0 ? '#5fd17a' : '#ff8f5a', Math.abs(e.g) < M ? 'in balans' : e.g > 0 ? 'verkopen' : 'kopen', e.g > 0],
        batterij: ['Batterij ' + pct(d.soc), Math.abs(e.b), '#7be08a', Math.abs(e.b) < M ? 'in rust' : e.b > 0 ? 'levert' : 'laadt', e.b < 0],
        auto: ['Niro ' + pct(d.niro), e.a, '#c79bff', e.alfen ? 'laadt bij Alfen' : e.a >= M ? 'laadt' : weg ? 'niet thuis' : 'laadt niet'] };
      for (const k in r) { const q = krt[k]; q.style.setProperty('--kl', r[k][2]); q.classList.toggle('aan', r[k][1] >= M); q.querySelector('span').textContent = r[k][0]; q.querySelector('b').textContent = e.kw(r[k][1]); q.querySelector('small').textContent = r[k][3]; }
      const g = d.dag || {}, na = String(d.advies || '').split('|')[1];
      [['Zon opgewekt', k1(d.zon && d.zon.vandaag)], ['Gekocht', k1(g.kwhIn)], ['Verkocht', k1(g.kwhUit)], [g.saldo > 0 ? 'Winst' : 'Kosten', eur(g.saldo)], ['Stroomprijs nu', eur(d.prijs)], ['Batterij', na ? na.trim() : d.sturingTekst || '-']]
        .forEach((q, i) => { rij[i].firstChild.textContent = q[0]; rij[i].lastChild.textContent = q[1]; });
    }
    function beeld(dt) {
      if (W !== el.clientWidth || H !== el.clientHeight) maat(); if (!W || !H) return; T += dt;
      const m = Math.floor((tijd == null ? Date.now() : tijd) / 60000) + ''; if (m !== minuut) {
        minuut = m; tekst();
        // overdag het dagbeeld, rond zonsondergang het avondbeeld, 's nachts donkerder
        const alt = Luchtfoto.stand(tijd == null ? Date.now() : tijd, Luchtfoto.zonPlek).alt, k = v => Math.min(1, Math.max(0, v));
        dagImg.style.opacity = k((alt - 1) / 6).toFixed(2); img.style.filter = 'brightness(' + (1 - .38 * k((-alt - 5) / 8)).toFixed(2) + ')';
      }
      x.setTransform(sch, 0, 0, sch, 0, 0); x.clearRect(0, 0, W, H); if (!r) return;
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
