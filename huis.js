// huis.js: ons huis getekend, met de live energiestromen erin (stijl van Homey Energy)
// 31-12-2026 MK derde volledig scherm voor de Nest Hub, na dashboard en luchtfoto
//
// Alles is getekend, er staan geen foto's van het huis in. De plek van meterkast en batterij is schematisch.
// Gegevens: alleen de bestaande Dashboard data. Gebruikt zon en rekenwijze uit luchtfoto.js.
// Uitzetten: &uit=huis in de link. Alleen dit scherm bekijken: &huis=vast
'use strict';
const HuisScherm = (function () {
  const klem = (v, a, b) => Math.min(b, Math.max(a, v));
  const zacht = (a, b, v) => { const t = klem((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const kleur = (a, b, t, alfa) => { const c = a.map((v, i) => Math.round(v + (b[i] - v) * t)); return alfa == null ? 'rgb(' + c + ')' : 'rgba(' + c + ',' + alfa + ')'; };
  const LETTER = '"Segoe UI",Roboto,Helvetica,Arial,sans-serif';

  // ---------- maten in meters: x langs de voorgevel, y naar achteren, z omhoog ----------
  const B = 10.5, D = 10, HO = 6.2;
  const OOG = [21.5, -23, 10.5], KIJK = [8.2, 1.5, 2.2];
  const min = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const kruis = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
  const V = norm(min(KIJK, OOG)), R = norm(kruis(V, [0, 0, 1])), O = kruis(R, V);
  const plat = p => { const d = min(p, OOG), k = 1 / dot(d, V); return [dot(d, R) * k, -dot(d, O) * k]; };

  // punten van de leidingen; M = meterkast op de zijgevel
  const M = [B, 1.5, 1.6];
  const LEIDING = {
    net: [[-5, -4.2, 0], [11.1, -4.2, 0], [11.1, 1.5, 0], [B, 1.5, 0], M],
    zon: [[8.2, 3.2, HO + .12], [B, 3.2, HO + .05], [B, 3.2, 1.6], M],
    batterij: [[B, 4.35, 1.6], M],
    huis: [M, [B, 0, 1.6], [9.6, 0, 1.6]],
    auto: [M, [B, 1.5, .02], [13.6, 1.5, .02], [13.6, .4, .02]]
  };
  const ANKER = { huis: [1.4, 0, 4.4], zon: [7, 5.5, HO], batterij: [B, 4.35, 2.3], net: [-3, -4.2, 0], auto: [15.2, -1, 1.55] };

  const CSS = `.hs{position:absolute;inset:0;overflow:hidden;background:#111218;color:#fff;font-family:${LETTER};user-select:none;-webkit-user-select:none}
  .hs canvas{position:absolute;left:0;top:0;width:100%;height:100%}
  .hs-kop{position:absolute;left:26px;right:26px;top:14px;display:flex;justify-content:space-between;align-items:baseline}
  .hs-kop b{font-size:44px;font-weight:600;line-height:1.1;letter-spacing:-.5px;font-variant-numeric:tabular-nums}
  .hs-kop span{font-size:18px;color:#c3c7d1;margin-left:12px}.hs-kop div:last-child b{font-size:26px;margin-left:8px}
  .hs-voet{position:absolute;left:20px;right:20px;bottom:16px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
  .hs-voet div{background:rgba(44,45,56,.9);border-radius:16px;padding:10px 16px 11px;font-size:15px;color:#b9bdc8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .hs-voet b{display:block;color:#fff;font-size:21px;font-weight:600;overflow:hidden;text-overflow:ellipsis}
  @media(min-width:1200px){.hs-kop b{font-size:56px}.hs-voet div{font-size:18px;padding:14px 20px}.hs-voet b{font-size:26px}}`;

  function laad(src) { return new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }); }

  function maak(plaats, opties) {
    opties = Object.assign({ fps: 20 }, opties);
    if (!document.getElementById('hs-css')) { const s = document.createElement('style'); s.id = 'hs-css'; s.textContent = CSS; document.head.append(s); }
    const el = document.createElement('div'); el.className = 'hs';
    el.innerHTML = '<canvas></canvas><canvas></canvas><div class="hs-kop"><div><b></b><span></span></div><div><span>Stroom nu</span><b></b></div></div>'
      + '<div class="hs-voet">' + '<div><span></span><b></b></div>'.repeat(4) + '</div>';
    plaats.append(el);
    const [cv, ov] = el.querySelectorAll('canvas'), kop = el.querySelectorAll('.hs-kop b'), datum = el.querySelector('.hs-kop span');
    const vak = [...el.querySelectorAll('.hs-voet div')];
    let c, W = 0, H = 0, S = 1, sch = 1, ox = 0, oy = 0, d = null, tijd = null, aan = false, raf = 0, vorige = 0, T = 0, sleutel = '', auto = null, batt = null, dag = 0;
    const P = p => { const q = plat(p); return [ox + q[0] * S, oy + q[1] * S]; };
    const ms = () => (tijd == null ? Date.now() : tijd);

    function maat() {
      W = el.clientWidth; H = el.clientHeight; if (!W || !H) return;
      sch = Math.min(window.devicePixelRatio || 1, 1.5, 1600 / W);
      [cv, ov].forEach(k => { k.width = Math.round(W * sch); k.height = Math.round(H * sch); });
      // het huis met oprit past tussen de labels en de vakken onderin
      const pt = [[0, 0, HO], [0, D, HO], [16.6, 14, 3], [15, -3.4, 0], [-2, -4, 0], [B, 0, HO]].map(plat);
      const x0 = Math.min(...pt.map(p => p[0])), x1 = Math.max(...pt.map(p => p[0])), y0 = Math.min(...pt.map(p => p[1])), y1 = Math.max(...pt.map(p => p[1]));
      const boven = H * .285, onder = H * .84;
      S = Math.min((onder - boven) / (y1 - y0), W * .9 / (x1 - x0));
      ox = W * .5 - (x0 + x1) / 2 * S; oy = (boven + onder) / 2 - (y0 + y1) / 2 * S; sleutel = '';
    }

    // ---------- tekenen van vlakken ----------
    function pad(pts, dicht) { c.beginPath(); pts.forEach((p, i) => { const q = P(p); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); if (dicht !== false) c.closePath(); }
    function vlak(pts, vul, rand, dik) { pad(pts); if (vul) { c.fillStyle = vul; c.fill(); } if (rand) { c.strokeStyle = rand; c.lineWidth = dik || 1; c.lineJoin = 'round'; c.stroke(); } }
    // gevel: assen 'x' (voorkant, vaste y) of 'y' (zijkant, vaste x)
    const op = (as, vast) => (u, z) => (as === 'x' ? [u, vast, z] : [vast, u, z]);
    const recht = (f, u0, u1, z0, z1) => [f(u0, z0), f(u1, z0), f(u1, z1), f(u0, z1)];
    function steen(f, u0, u1, z0, z1, licht) {
      const a = P(f(u0, z1)), b = P(f(u0, z0)), g = c.createLinearGradient(a[0], a[1], b[0], b[1]);
      const hoog = kleur([74, 74, 86], [150, 143, 132], dag * .82), laag = kleur([50, 50, 61], [116, 110, 102], dag * .82);
      g.addColorStop(0, hoog); g.addColorStop(1, laag); vlak(recht(f, u0, u1, z0, z1), g);
      c.save(); pad(recht(f, u0, u1, z0, z1)); c.clip();
      if (licht < 1) { c.fillStyle = 'rgba(8,8,16,' + (1 - licht) + ')'; c.fill(); }
      c.lineWidth = Math.max(.5, S * .0006); c.strokeStyle = 'rgba(0,0,0,.17)'; c.beginPath();
      for (let z = z0, r = 0; z < z1; z += .2, r++) {
        let p = P(f(u0, z)), q = P(f(u1, z)); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]);
        for (let u = u0 + (r % 2) * .25; u < u1; u += .5) { p = P(f(u, z)); q = P(f(u, z + .2)); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); }
      }
      c.stroke(); c.restore();
    }
    const band = (f, u0, u1, z) => vlak(recht(f, u0, u1, z, z + .16), kleur([27, 27, 35], [78, 74, 74], dag));
    // raam met wit kozijn; blauw = draaiend deel in het donkerblauw
    function raam(f, u0, u1, z0, z1, delen, blauw) {
      const nacht = 1 - dag; vlak(recht(f, u0 - .07, u1 + .07, z0 - .07, z1 + .07), kleur([150, 152, 160], [240, 240, 238], dag));
      const a = P(f(u0, z1)), b = P(f(u1, z0)), g = c.createLinearGradient(a[0], a[1], b[0], b[1]);
      g.addColorStop(0, kleur([255, 240, 196], [142, 168, 194], dag)); g.addColorStop(1, kleur([226, 190, 120], [58, 72, 92], dag));
      const w = kleur([150, 152, 160], [240, 240, 238], dag);
      (delen || [[0, 1, 0, 1]]).forEach((q, i) => {
        const m = .03, r = recht(f, u0 + (u1 - u0) * q[0] + m, u0 + (u1 - u0) * q[1] - m, z0 + (z1 - z0) * q[2] + m, z0 + (z1 - z0) * q[3] - m);
        vlak(r, g, w, 1.2); if (blauw && blauw.includes(i)) { c.save(); pad(r); c.clip(); vlak(r, null, kleur([30, 38, 78], [32, 44, 100], dag), S * .009); c.restore(); }
      });
      if (nacht > .3) { const m = P(f((u0 + u1) / 2, (z0 + z1) / 2)), r = S * .075, gl = c.createRadialGradient(m[0], m[1], 0, m[0], m[1], r); gl.addColorStop(0, 'rgba(255,214,140,' + .2 * nacht + ')'); gl.addColorStop(1, 'rgba(255,214,140,0)'); c.fillStyle = gl; c.fillRect(m[0] - r, m[1] - r, 2 * r, 2 * r); }
    }
    function blad(f, n, kl, zaad, r) {     // struiken en blauweregen, elke keer hetzelfde
      let s = zaad; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < n; i++) { const p = P(f(rnd(), rnd())), k = kl[Math.floor(rnd() * kl.length)]; c.fillStyle = kleur(k.map(v => v * .34), k, dag); c.beginPath(); c.ellipse(p[0], p[1], S * r * (.6 + rnd()), S * r * (.45 + rnd() * .7), rnd() * 3, 0, 7); c.fill(); }
    }
    const doos = (x0, x1, y0, y1, z, licht) => {
      steen(op('x', y0), x0, x1, 0, z, 1); steen(op('y', x1), y0, y1, 0, z, licht);
      vlak([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], kleur([50, 51, 61], [126, 126, 128], dag * .9), kleur([92, 94, 106], [214, 214, 212], dag), 2);
    };

    function achtergrond() {
      c = cv.getContext('2d'); c.setTransform(sch, 0, 0, sch, 0, 0); c.clearRect(0, 0, W, H);
      const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, kleur([15, 16, 22], [44, 66, 98], dag)); g.addColorStop(.6, kleur([27, 27, 36], [104, 128, 154], dag)); g.addColorStop(1, kleur([15, 15, 20], [40, 48, 58], dag));
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      // grond op een eigen laag, met een zachte rand
      const hoofd = c, laag = document.createElement('canvas'); laag.width = cv.width; laag.height = cv.height;
      c = laag.getContext('2d'); c.setTransform(sch, 0, 0, sch, 0, 0);
      vlak([[-14, -5.4, 0], [30, -5.4, 0], [30, 26, 0], [-14, 26, 0]], kleur([25, 29, 31], [84, 108, 76], dag));
      vlak([[-14, -3.4, 0], [24, -3.4, 0], [24, -9, 0], [-14, -9, 0]], kleur([30, 30, 38], [104, 108, 116], dag));
      vlak([[B, 5.5, 0], [17, 5.5, 0], [17, -3.4, 0], [9.6, -3.4, 0], [9.6, -1, 0], [B, 0, 0]], kleur([42, 39, 46], [146, 126, 114], dag));
      pad([[-12, -4.2, 0], [30, -4.2, 0]], false); c.strokeStyle = 'rgba(190,196,212,.5)'; c.lineWidth = 2.5; c.stroke();
      const m = P([8, 1, 0]); c.globalCompositeOperation = 'destination-in'; c.translate(m[0], m[1]); c.scale(1, .52);
      const rg = c.createRadialGradient(0, 0, W * .2, 0, 0, W * .47); rg.addColorStop(0, '#000'); rg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = rg; c.fillRect(-W, -H * 2, W * 2, H * 4);
      c = hoofd; c.drawImage(laag, 0, 0, W, H);
      vlak([[0, 0, 0], [B, 0, 0], [B, -1.3, 0], [0, -1.3, 0]], 'rgba(0,0,0,.28)'); vlak([[B, 0, 0], [B + 1, 0, 0], [B + 1, 5.5, 0], [B, 5.5, 0]], 'rgba(0,0,0,.28)');

      const V0 = op('x', 0), Z0 = op('y', B), F = u => u * B;
      // ---------- hoofdgebouw ----------
      steen(Z0, 0, D, 0, HO, .72); steen(V0, 0, B, 0, HO, 1);
      [2.72, 5.62].forEach(z => { band(V0, 0, B, z); band(Z0, 0, D, z); });
      const dak = kleur([46, 47, 57], [140, 138, 134], dag * .9), rand = kleur([104, 107, 120], [226, 226, 222], dag);
      vlak([[0, 0, HO], [B, 0, HO], [B, D, HO], [0, D, HO]], dak, rand, 2.6);
      // lager deel linksachter
      vlak([[.35, 5, HO], [5.1, 5, HO], [5.1, 9.65, HO], [.35, 9.65, HO]], kleur([25, 25, 33], [84, 82, 82], dag), rand, 1.2);
      vlak([[.35, 9.65, HO], [5.1, 9.65, HO], [5.1, 9.65, HO - 1.4], [.35, 9.65, HO - 1.4]], kleur([38, 38, 48], [112, 107, 100], dag));
      // zonnepanelen
      const paneel = (x0, x1, y0, y1, nx, ny) => { for (let i = nx - 1; i >= 0; i--) for (let j = ny - 1; j >= 0; j--) {
        const a = x0 + (x1 - x0) * i / nx, b = x0 + (x1 - x0) * (i + 1) / nx - .07, e = y0 + (y1 - y0) * j / ny, h = y0 + (y1 - y0) * (j + 1) / ny - .07, z = HO + .12;
        const p = P([a, h, z]), q = P([b, e, z]), k = c.createLinearGradient(p[0], p[1], q[0], q[1]); k.addColorStop(0, kleur([33, 42, 76], [58, 88, 150], dag)); k.addColorStop(1, kleur([17, 21, 42], [22, 34, 72], dag));
        vlak([[a, e, z], [b, e, z], [b, h, z], [a, h, z]], k, kleur([66, 76, 112], [128, 152, 200], dag), .8); } };
      paneel(5.7, 10.1, .5, 9.6, 4, 5); paneel(.5, 5.2, .5, 4.6, 4, 2);
      // ---------- ramen voorgevel ----------
      raam(V0, F(.05), F(.265), .75, 2.4, [[0, .22, 0, .5], [0, .22, .5, 1], [.22, .78, 0, 1], [.78, 1, 0, .5], [.78, 1, .5, 1]], [1, 4]);
      raam(V0, F(.355), F(.405), .95, 2.4, [[0, 1, 0, .5], [0, 1, .5, 1]], [1]); raam(V0, F(.452), F(.502), .95, 2.4, [[0, 1, 0, .5], [0, 1, .5, 1]], [1]);
      raam(V0, F(.835), F(.895), .95, 2.4, [[0, 1, 0, .5], [0, 1, .5, 1]], [1]);
      raam(V0, F(.285), F(.362), 3.95, 5.35); raam(V0, F(.372), F(.41), 3.4, 5.35, [[0, 1, 0, .33], [0, 1, .33, .66], [0, 1, .66, 1]]);
      raam(V0, F(.452), F(.49), 3.4, 5.35, [[0, 1, 0, .33], [0, 1, .33, .66], [0, 1, .66, 1]]); raam(V0, F(.503), F(.6), 3.95, 5.35, null, [0]);
      // zonweringen en de gemetselde kolom ertussen
      [[.03, .285, 2.52], [.265, .62, 5.46]].forEach(q => { const y = -.32; vlak([[F(q[0]), 0, q[2] + .13], [F(q[1]), 0, q[2] + .13], [F(q[1]), y, q[2] + .13], [F(q[0]), y, q[2] + .13]], rand);
        vlak(recht(op('x', y), F(q[0]), F(q[1]), q[2], q[2] + .13), kleur([128, 131, 142], [232, 232, 230], dag)); vlak([[F(q[1]), y, q[2]], [F(q[1]), 0, q[2]], [F(q[1]), 0, q[2] + .13], [F(q[1]), y, q[2] + .13]], kleur([84, 86, 98], [186, 186, 184], dag)); });
      steen(op('x', -.3), F(.415), F(.444), .8, 5.45, 1); steen(op('y', F(.444)), -.3, 0, .8, 5.45, .6);
      // blauweregen op het klimrek, struiken onder het raam, beukenhaag
      blad((u, v) => V0(F(.52 + u * .45), 2.55 + v * .95 * (1 - .4 * Math.abs(u - .5))), 260, [[120, 128, 84], [96, 112, 70], [150, 126, 178], [128, 104, 164], [138, 134, 98]], 11, .0042);
      blad((u, v) => V0(F(.6 + u * .16 + Math.sin(v * 5) * .012), .2 + v * 2.5), 70, [[112, 98, 78], [104, 116, 72], [142, 118, 172]], 29, .003);
      blad((u, v) => [.2 + u * 5.6, -.9 + v * .5, .1 + v * .75], 220, [[86, 122, 58], [104, 142, 70], [70, 102, 52]], 5, .0062);
      // ---------- lage bijgebouwen rechts ----------
      doos(B, 14, 5.5, 12, 2.8, .72); raam(op('x', 5.5), 11.2, 12.2, .15, 2.2, null, [0]);
      doos(14, 16.6, 5.4, 14, 3, .72); band(op('x', 5.4), 14, 16.6, 2.5); raam(op('x', 5.4), 14.5, 16.1, .1, 2.2, [[0, .5, 0, 1], [.5, 1, 0, 1]], [0, 1]);
      // meterkast en batterij op de zijgevel
      vlak([[B, 1.2, 1.3], [B, 1.8, 1.3], [B, 1.8, 1.95], [B, 1.2, 1.95]], kleur([22, 22, 29], [40, 42, 52], dag), 'rgba(255,255,255,.35)', 1.2);
      if (batt) { const a = P([B + .05, 3.95, 2.15]), b = P([B + .05, 4.75, 0]), h = b[1] - a[1], w = h * batt.width / batt.height; c.globalAlpha = .62 + .38 * dag; c.drawImage(batt, (a[0] + b[0]) / 2 - w / 2, a[1], w, h); c.globalAlpha = 1; }
      Object.values(LEIDING).forEach(l => { pad(l, false); c.strokeStyle = 'rgba(190,196,212,.42)'; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke(); });
      if (auto && thuis()) {
        const v = P([14.6, -1.3, 0]), h = S * .1, w = h * auto.width / auto.height; c.fillStyle = 'rgba(0,0,0,.42)'; c.beginPath(); c.ellipse(v[0], v[1] + h * .1, w * .47, h * .13, 0, 0, 7); c.fill();
        c.drawImage(auto, v[0] - w / 2, v[1] - h * .84, w, h);
        if (dag < .95) { const t = document.createElement('canvas'); t.width = auto.width; t.height = auto.height; const q = t.getContext('2d'); q.drawImage(auto, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#10111a'; q.fillRect(0, 0, t.width, t.height); c.globalAlpha = .46 * (1 - dag); c.drawImage(t, v[0] - w / 2, v[1] - h * .84, w, h); c.globalAlpha = 1; }
      }
    }
    const thuis = () => { const n = d && d.niroStatus; return !n || (!n.rijdt && (n.plek == null || n.plek === 'thuis')); };

    // ---------- bewegende laag: stroom en labels ----------
    function lagen() {
      c = ov.getContext('2d'); c.setTransform(sch, 0, 0, sch, 0, 0); c.clearRect(0, 0, W, H);
      if (!d) return;
      const e = Luchtfoto.rekenEnergie(d), G = '#5fd17a', kwh = v => (v == null ? '' : Number(v).toFixed(1).replace('.', ',') + ' kWh');
      const rijen = {
        huis: { naam: 'Huis', w: e.huis, kl: '#ffe2a0' },
        zon: { naam: 'Zon', w: e.z, kl: '#ffd84a', sub: d.zon && d.zon.vandaag != null ? kwh(d.zon.vandaag) + ' vandaag' : '' },
        batterij: { naam: 'Batterij' + (d.soc == null ? '' : ' ' + Math.round(d.soc) + '%'), w: Math.abs(e.b), om: e.b < 0, kl: e.b > 0 ? '#ffb454' : '#6aa8ff', sub: Math.abs(e.b) < e.MIN ? 'in rust' : e.b > 0 ? 'levert' : 'laadt' },
        net: { naam: 'Stroomnet', w: Math.abs(e.g), om: e.g > 0, kl: e.g > 0 ? G : '#ff8f5a', sub: Math.abs(e.g) < e.MIN ? 'in balans' : e.g > 0 ? 'verkopen' : 'kopen' },
        auto: { naam: 'Niro' + (d.niro == null ? '' : ' ' + Math.round(d.niro) + '%'), w: e.a, kl: '#7ee0c0', sub: e.alfen ? 'laadt bij Alfen' : e.a >= e.MIN ? 'laadt' : d.niroStatus && d.niroStatus.rijdt ? 'rijdt' : thuis() ? 'laadt niet' : 'niet thuis' }
      };
      for (const k in LEIDING) {
        const r = rijen[k]; if (r.w < e.MIN) continue;
        let pts = LEIDING[k].map(P); if (r.om) pts = pts.reverse();
        const pd = () => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); }, st = Math.min(1, r.w / 8000);
        c.lineJoin = c.lineCap = 'round'; c.strokeStyle = r.kl; pd(); c.globalAlpha = .22; c.lineWidth = 11 + st * 5; c.stroke(); c.globalAlpha = .75; c.lineWidth = 3.4 + st * 2; c.stroke();
        c.globalAlpha = 1; c.strokeStyle = '#fff'; c.lineWidth = 2.6 + st * 1.6; c.setLineDash([9, 34]); c.lineDashOffset = -(T * (34 + st * 95)) % 43; pd(); c.stroke(); c.setLineDash([]);
      }
      const m = P(M); c.fillStyle = '#ffd84a'; const q = S * .0085; c.beginPath(); [[.25, -1], [-.6, .15], [-.05, .15], [-.25, 1], [.6, -.2], [.05, -.2]].forEach((p, i) => (i ? c.lineTo(m[0] + p[0] * q, m[1] + p[1] * q) : c.moveTo(m[0] + p[0] * q, m[1] + p[1] * q))); c.closePath(); c.fill();
      // labels bovenin met een dunne lijn naar de plek, van links naar rechts verdeeld
      const L = Object.keys(rijen).map(k => ({ k, p: P(ANKER[k]), r: rijen[k] })).sort((a, b) => a.p[0] - b.p[0]);
      const fs = klem(H * .037, 15, 32), y = H * .165, br = (W - 40) / L.length;
      L.forEach((l, i) => {
        const x = 20 + br * i + 14, onder = y + fs * 2.75; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
        c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x - 9, y - fs * .8); c.lineTo(x - 9, onder); c.lineTo(l.p[0], l.p[1]); c.stroke();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(l.p[0], l.p[1], 2.6, 0, 7); c.fill();
        const uit = l.k === 'auto' && l.r.w < e.MIN, w = uit ? l.r.sub : e.kw(l.r.w);
        c.font = '600 ' + fs + 'px ' + LETTER; c.fillStyle = l.r.w >= e.MIN ? l.r.kl : '#fff'; c.fillText(w.charAt(0).toUpperCase() + w.slice(1), x, y);
        c.font = fs * .74 + 'px ' + LETTER; c.fillStyle = 'rgba(255,255,255,.86)'; c.fillText(l.r.naam, x, y + fs * .98); if (!uit && l.r.sub) { c.fillStyle = 'rgba(255,255,255,.66)'; c.fillText(l.r.sub, x, y + fs * 1.88); }
      });
    }

    function tekst() {
      const n = new Date(ms()), eur = v => (v < 0 ? '\u2212 ' : '') + '€ ' + Math.abs(Number(v)).toFixed(2).replace('.', ','), k1 = v => Number(v || 0).toFixed(1).replace('.', ',') + ' kWh';
      kop[0].textContent = n.toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }); datum.textContent = n.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
      if (!d) return;
      kop[1].textContent = d.prijs == null ? '-' : eur(d.prijs);
      const g = d.dag || {}, na = String(d.advies || '').split('|')[1];
      [['Vandaag gekocht', k1(g.kwhIn)], ['Vandaag verkocht', k1(g.kwhUit)], [g.saldo > 0 ? 'Winst vandaag' : 'Kosten vandaag', g.saldo == null ? '-' : eur(Math.abs(g.saldo))], na ? ['Batterij nu ' + (d.sturingTekst || '-'), na.trim()] : ['Batterijplan', d.sturingTekst || '-']]
        .forEach((r, i) => { vak[i].firstChild.textContent = r[0]; vak[i].lastChild.textContent = r[1]; });
    }
    function beeld(dt) {
      if (W !== el.clientWidth || H !== el.clientHeight) maat(); if (!W || !H) return; T += dt;
      const s = Math.floor(ms() / 60000) + '/' + thuis() + (d && d.t) + !!auto;
      if (s !== sleutel) { sleutel = s; dag = zacht(-5, 9, Luchtfoto.stand(ms(), Luchtfoto.zonPlek).alt); achtergrond(); tekst(); }
      lagen();
    }
    function lus(t) { if (!aan) return; raf = requestAnimationFrame(lus); if (t - vorige < 1000 / opties.fps - 4) return; const dt = Math.min(.12, (t - vorige) / 1000); vorige = t; try { beeld(dt); } catch (e) { api.stop(); throw e; } }
    const klaar = Promise.all([laad(opties.auto || 'niro.png'), laad(opties.batterij || 'batterij.png')]).then(r => { [auto, batt] = r; sleutel = ''; });
    const api = { el, klaar, start() { if (aan) return; aan = true; vorige = performance.now(); raf = requestAnimationFrame(lus); }, stop() { aan = false; cancelAnimationFrame(raf); },
      stap: beeld, zet(o) { if ('tijd' in o) tijd = o.tijd; if ('energie' in o) d = o.energie; sleutel = ''; } };
    return api;
  }
  return { maak };
})();
