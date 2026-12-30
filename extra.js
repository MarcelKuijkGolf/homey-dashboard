// extra.js: extra onderdelen voor index.html (Nest Hub) en app.html (telefoon)
// 20-12-2026 MK energiestromen, fasebelasting, winstreeks, prijscurve, systeemgezondheid
// 30-12-2026 MK laadplan op de Niro-tab: wanneer de auto laadt, knop Nu laden, klaartijd bij Reis vol
// 27-12-2026 MK keuze op de Niro-tab: auto laden van het net (batterij sparen) of via de batterij
// 20-12-2026 MK leeftijd gegevens, rode balk, Alfen kleiner, vol om, nachtstand Nest Hub
//
// Uitzetten zonder iets weg te halen:
//  - in de link: &uit=fase,winst (namen: stromen, fase, winst, curve, systeem, leeftijd, balk,
//    alfen, volom, nacht, laadkeuze, laadplan), of &uit=alles
//  - nachtstand testen overdag: &nacht=aan
//  - of hieronder in EXTRA_AAN een onderdeel op false zetten
// Helemaal weghalen: de regel <script src="extra.js..."> in index.html en app.html verwijderen.
// De pagina's werken zonder dit bestand gewoon zoals voor 20-12-2026.
// Alle gegevens komen uit Dashboard data (dashboard-data.js, veld x). Geen extra
// aanroepen naar GivEnergy of Kia. Alleen de fasestroom wordt, als de sleutel dat mag,
// elke minuut rechtstreeks bij Homey gelezen (Pulse), anders elke 10 min uit de data.

const EXTRA_AAN = { stromen: true, fase: true, winst: true, curve: true, systeem: true,
  leeftijd: true, balk: true, alfen: true, volom: true, nacht: true, laadkeuze: true, laadplan: true };
(function () {
  const p = new URLSearchParams(location.hash.slice(1));
  const q = new URLSearchParams(location.search);
  const uit = String(p.get('uit') || q.get('uit') || '').split(',').map(s => s.trim());
  for (const k of Object.keys(EXTRA_AAN)) if (uit.includes(k) || uit.includes('alles')) EXTRA_AAN[k] = false;
})();

// ---------- hulpjes ----------
function xMaat(svg) {
  const W = svg.clientWidth || 600, H = svg.clientHeight || 200;
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  return [W, H];
}
const xKw = w => (Math.abs(w) / 1000).toFixed(1).replace('.', ',') + ' kW';
const xEur = v => (v < 0 ? '- ' : '+ ') + '€ ' + Math.abs(Number(v)).toFixed(2).replace('.', ',');
const xUur = ms => new Date(ms).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' });
const xDatum = ms => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Amsterdam' });
const xTekst = (x, y, t, kl, fs, extra) => '<text x="' + x + '" y="' + y + '" fill="' + kl
  + '" font-size="' + fs + '"' + (extra || '') + '>' + t + '</text>';
const xLeeg = (svg, t, k) => {
  const [W, H] = xMaat(svg);
  svg.innerHTML = xTekst(W / 2, H / 2, t, k.muted, 16, ' text-anchor="middle"');
};

// ---------- energiestromen: zon, net, batterij en auto rond het huis ----------
// 20-12-2026 MK alles uit de bestaande Dashboard data (sW, bW, gW, autoW),
// geen extra aanroepen naar GivEnergy of Kia. Huis = zon + batterij - net
// (wat er binnenkomt min wat er uitgaat), min de auto als die thuis laadt.
function stromen(svg, d, k) {
  const [W, H] = xMaat(svg);
  const num = v => (v == null || isNaN(v)) ? null : Number(v);
  if (num(d.sW) == null && num(d.bW) == null && num(d.gW) == null) {
    svg.innerHTML = '<text x="' + W / 2 + '" y="' + H / 2 + '" fill="' + k.muted
      + '" font-size="16" text-anchor="middle">Nog geen vermogens bekend</text>';
    return;
  }
  const z = Math.max(0, num(d.sW) || 0);
  const b = num(d.bW) || 0; // + ontladen, - laden
  const g = num(d.gW) || 0; // + verkopen, - kopen
  const bijAlfen = !!(d.alfen && d.alfen.vandaag && d.alfen.vandaag.laadt);
  const totaal = Math.max(0, z + b - g); // huis en auto samen
  const a = (!bijAlfen && d.lader === 'Laden')
    ? Math.min(totaal, Math.max(0, num(d.autoW) || 0)) : 0;
  const huis = Math.max(0, totaal - a);
  const MIN = 50; // onder 50 W geen stroom tekenen
  const smal = W < 520;
  const nw = smal ? Math.max(92, W * 0.27) : Math.min(180, W * 0.2);
  const nh = smal ? 50 : 56;
  const cx = W / 2, cy = H / 2;
  const xL = Math.max(4 + nw / 2, cx - 340), xR = W - xL;
  const yT = 6 + nh / 2, yB = H - 6 - nh / 2;
  const fsW = smal ? 16 : 21, fsL = smal ? 11 : 13;
  const pct = v => (v == null ? '' : ' ' + Math.round(v) + '%');

  // van -> naar, w = watt, kleur
  const lijnen = [
    { x: xL, y: yT, w: z, naarHuis: true, kl: k.zon },
    { x: xL, y: yB, w: Math.abs(g), naarHuis: g < 0, kl: g < 0 ? k.kopen : k.verkopen },
    { x: xR, y: yT, w: Math.abs(b), naarHuis: b > 0, kl: b > 0 ? k.vast : k.laden },
    { x: xR, y: yB, w: a, naarHuis: false, kl: k.warm },
  ];
  let s = '';
  lijnen.forEach(l => {
    const mx = (l.x + cx) / 2;
    const heen = 'M' + l.x + ' ' + l.y + ' C' + mx + ' ' + l.y + ' ' + mx + ' ' + cy + ' ' + cx + ' ' + cy;
    const terug = 'M' + cx + ' ' + cy + ' C' + mx + ' ' + cy + ' ' + mx + ' ' + l.y + ' ' + l.x + ' ' + l.y;
    s += '<path d="' + heen + '" fill="none" stroke="' + k.lijn + '" stroke-width="3" stroke-linecap="round"/>';
    if (l.w < MIN) return;
    const dik = 3 + 6 * Math.min(1, l.w / 10000);
    const tijd = (2.2 - 1.5 * Math.min(1, l.w / 10000)).toFixed(2);
    s += '<path class="vloei" d="' + (l.naarHuis ? heen : terug) + '" fill="none" stroke="' + l.kl
      + '" stroke-width="' + dik.toFixed(1) + '" stroke-linecap="round" stroke-dasharray="2 14"'
      + ' style="animation-duration:' + tijd + 's"/>';
  });

  const knoop = (x, y, w, h, label, waarde, kleur, sub) => {
    let t = '<rect x="' + (x - w / 2) + '" y="' + (y - h / 2) + '" width="' + w + '" height="' + h
      + '" rx="14" fill="' + k.vlak + '" stroke="' + (kleur || k.lijn) + '" stroke-width="' + (kleur ? 2 : 1) + '"/>';
    const yl = sub ? y - h / 2 + fsL + 4 : y - fsW / 2 + 2;
    t += '<text x="' + x + '" y="' + yl + '" fill="' + k.muted + '" font-size="' + fsL
      + '" text-anchor="middle">' + label + '</text>';
    t += '<text x="' + x + '" y="' + (yl + fsW + 2) + '" fill="' + k.tekst + '" font-size="' + fsW
      + '" font-weight="700" text-anchor="middle">' + waarde + '</text>';
    if (sub) t += '<text x="' + x + '" y="' + (y + h / 2 - 6) + '" fill="' + k.muted + '" font-size="'
      + fsL + '" text-anchor="middle">' + sub + '</text>';
    return t;
  };
  s += knoop(xL, yT, nw, nh, 'Zon', xKw(z), z >= MIN ? k.zon : null);
  s += knoop(xL, yB, nw, nh, g < -MIN ? 'Net · kopen' : g > MIN ? 'Net · verkopen' : 'Net',
    xKw(g), g < -MIN ? k.kopen : g > MIN ? k.verkopen : null);
  s += knoop(xR, yT, nw, nh, (b > MIN ? 'Batterij · levert' : b < -MIN ? 'Batterij · laadt' : 'Batterij')
    + (smal ? '' : pct(num(d.soc))), xKw(b), b > MIN ? k.vast : b < -MIN ? k.laden : null);
  s += knoop(xR, yB, nw, nh, 'Niro' + (smal ? '' : pct(num(d.niro))),
    bijAlfen ? 'bij Alfen' : a >= MIN ? xKw(a) : 'laadt niet', a >= MIN ? k.warm : null);
  // deel van huis en auto dat niet van het net komt (net naar de batterij telt niet mee)
  const eigen = totaal > MIN ? Math.round(100 * (1 - Math.min(totaal, Math.max(0, -g)) / totaal)) : null;
  s += knoop(cx, cy, nw, nh + 18, 'Huis', xKw(huis), k.tekst,
    eigen == null ? '' : eigen + (smal ? '% eigen' : '% eigen stroom'));
  svg.innerHTML = s;
}

// ---------- fasebelasting ----------
// a = [L1, L2, L3] in ampère. Grens 25 A per fase, fasebewaking pauzeert boven 23 A,
// herstart na pauze onder 15 A.
const FASE = { max: 25, pauze: 23, herstart: 15 };
let xFaseLive = null, xFaseLiveKapot = false;
async function faseLive(homey, key, id) {
  if (xFaseLiveKapot || !homey || !key || !id) return null;
  try {
    const r = await fetch('https://' + homey + '.connect.athom.com/api/manager/devices/device/' + id,
      { headers: { Authorization: 'Bearer ' + key } });
    if (!r.ok) { xFaseLiveKapot = true; return null; }
    const c = (await r.json()).capabilitiesObj || {};
    const a = ['L1', 'L2', 'L3'].map(f => c['measure_current.' + f] ? c['measure_current.' + f].value : null);
    if (a.every(v => typeof v !== 'number')) { xFaseLiveKapot = true; return null; }
    xFaseLive = { a, t: Date.now() };
    return xFaseLive;
  } catch (e) { xFaseLiveKapot = true; return null; }
}
function faseGegevens(d) {
  const f = d.x && d.x.fase;
  if (xFaseLive && Date.now() - xFaseLive.t < 5 * 60000) return { a: xFaseLive.a, t: xFaseLive.t, live: true };
  if (!f || !f.a || f.a.every(v => typeof v !== 'number')) return null;
  return { a: f.a, t: f.t || (d.t ? new Date(d.t).getTime() : null), live: false };
}
function faseTekst(d) {
  const f = faseGegevens(d);
  if (!f) return '';
  const mx = Math.max(...f.a.map(v => v || 0));
  return (d.laadmodus === 'pauze' ? 'laden gepauzeerd · ' : '') + 'hoogste ' + Math.round(mx) + ' A van '
    + FASE.max + ' A · ' + (f.live ? 'live' : 'stand ' + (f.t ? xUur(f.t) : '-'));
}
function fase(svg, d, k) {
  const f = faseGegevens(d);
  if (!f) return xLeeg(svg, 'Nog geen fasestroom bekend', k);
  const [W, H] = xMaat(svg);
  const smal = W < 520;
  const links = smal ? 34 : 46, rechts = smal ? 56 : 80, boven = 18, onder = 18;
  const rij = (H - boven - onder) / 3;
  const bh = Math.min(30, rij * 0.55);
  const x = v => links + (W - links - rechts) * Math.min(1, Math.max(0, v) / FASE.max);
  let s = '';
  // grenzen
  [[FASE.herstart, 'herstart', k.muted], [FASE.pauze, 'pauze', k.leeg]].forEach(([v, t, kl]) => {
    s += '<line x1="' + x(v) + '" x2="' + x(v) + '" y1="' + (boven - 4) + '" y2="' + (H - onder + 2)
      + '" stroke="' + kl + '" stroke-width="2" stroke-dasharray="4 4"/>';
    s += xTekst(x(v), boven - 6, t + ' ' + v + ' A', kl, 11, ' text-anchor="middle"');
  });
  f.a.forEach((a, i) => {
    const yc = boven + rij * i + rij / 2;
    const v = typeof a === 'number' ? a : 0;
    const kl = v >= FASE.pauze ? k.leeg : v >= FASE.herstart ? k.vast : k.verkopen;
    s += xTekst(links - 8, yc + 5, 'L' + (i + 1), k.tekst, smal ? 13 : 15, ' text-anchor="end" font-weight="700"');
    s += '<rect x="' + links + '" y="' + (yc - bh / 2) + '" width="' + (W - links - rechts) + '" height="' + bh
      + '" rx="' + bh / 2 + '" fill="' + k.lijn + '" fill-opacity="0.6"/>';
    s += '<rect x="' + links + '" y="' + (yc - bh / 2) + '" width="' + Math.max(bh, x(v) - links) + '" height="' + bh
      + '" rx="' + bh / 2 + '" fill="' + kl + '"/>';
    s += xTekst(W - rechts + 10, yc + 6, typeof a === 'number' ? Math.round(a) + ' A' : '-', k.tekst,
      smal ? 16 : 20, ' font-weight="700"');
  });
  svg.innerHTML = s;
}

// ---------- winstreeks ----------
// verwacht saldo vandaag = saldo tot nu + wat het plan voor de rest van vandaag verwacht
function verwachtVandaag(d) {
  if (!d.dag || typeof d.dag.saldo !== 'number') return null;
  const plan = d.plan || [];
  if (!plan.some(p => typeof p.ve === 'number' || typeof p.ke === 'number')) return null;
  const vandaag = xDatum(Date.now());
  const minNu = new Date().getMinutes();
  let rest = 0, eerste = true;
  for (const p of plan) {
    if (p.d !== vandaag) { eerste = false; continue; }
    const deel = eerste ? Math.max(0, 1 - minNu / 60) : 1;
    rest += ((p.ve || 0) - (p.ke || 0)) * deel;
    eerste = false;
  }
  return Math.round((d.dag.saldo + rest) * 100) / 100;
}
function winstTekst(d) {
  const w = d.x && d.x.winst;
  if (!w) return '';
  const v = verwachtVandaag(d);
  return (w.n === 1 ? '1 dag' : w.n + ' dagen') + ' op rij winst'
    + (v != null ? ' · vandaag verwacht ' + xEur(v) : '');
}
function winst(svg, d, k) {
  const w = d.x && d.x.winst;
  if (!w || !w.dagen || !w.dagen.length) return xLeeg(svg, 'Nog geen saldo per dag', k);
  const [W, H] = xMaat(svg);
  const v = verwachtVandaag(d);
  const rijen = w.dagen.map(x => ({ d: x.d, s: x.s }));
  rijen.push({ d: xDatum(Date.now()), s: v != null ? v : (d.dag ? d.dag.saldo : 0), vandaag: true });
  const onder = 22, boven = 20;
  const ext = Math.max(0.5, ...rijen.map(x => Math.abs(x.s || 0))) * 1.25;
  const y0 = boven + (H - onder - boven) / 2;
  const sc = (H - onder - boven) / 2 / ext;
  const bw = W / rijen.length;
  // dagen die bij de lopende reeks horen
  const inReeks = new Set(rijen.slice(-1 - w.n, -1).map(x => x.d));
  let s = '<line x1="0" x2="' + W + '" y1="' + y0 + '" y2="' + y0 + '" stroke="' + k.lijn + '"/>';
  rijen.forEach((x, i) => {
    const h = Math.max(2, Math.abs(x.s || 0) * sc);
    const yy = x.s >= 0 ? y0 - h : y0;
    const kl = x.s >= 0 ? k.verkopen : k.kopen;
    const bx = i * bw + bw * 0.18, bb = bw * 0.64;
    s += x.vandaag
      ? '<rect x="' + bx + '" y="' + yy + '" width="' + bb + '" height="' + h + '" rx="4" fill="' + kl
        + '" fill-opacity="0.25" stroke="' + kl + '" stroke-width="2" stroke-dasharray="4 3"/>'
      : '<rect x="' + bx + '" y="' + yy + '" width="' + bb + '" height="' + h + '" rx="4" fill="' + kl
        + '" fill-opacity="' + (inReeks.has(x.d) || x.s < 0 ? 1 : 0.45) + '"/>';
    if (bw > 26) s += xTekst(i * bw + bw / 2, x.s >= 0 ? yy - 4 : yy + h + 12,
      Math.abs(x.s).toFixed(2).replace('.', ','), k.muted, 10, ' text-anchor="middle"');
    s += xTekst(i * bw + bw / 2, H - 5, x.vandaag ? 'nu' : String(Number(x.d.substring(8))),
      x.vandaag ? k.tekst : k.muted, 12, ' text-anchor="middle"' + (x.vandaag ? ' font-weight="700"' : ''));
  });
  svg.innerHTML = s;
}

// ---------- prijscurve vandaag en morgen ----------
// x.curve = { t0, ms: minuten na t0, p: prijs in tiende cent (koop), m: modi als letters }
function curveTekst(d) {
  const c = d.x && d.x.curve;
  if (!c || !c.p || !c.p.length) return '';
  const t0 = new Date(c.t0).getTime();
  const nu = Date.now();
  const toek = c.p.filter((p, i) => t0 + c.ms[i] * 60000 + 15 * 60000 > nu);
  if (!toek.length) return '';
  const e = v => '€ ' + (v / 1000).toFixed(2).replace('.', ',');
  return 'vanaf nu laagste ' + e(Math.min(...toek)) + ', hoogste ' + e(Math.max(...toek));
}
function curve(svg, d, k) {
  const c = d.x && d.x.curve;
  if (!c || !c.p || c.p.length < 2) return xLeeg(svg, 'Nog geen prijzen', k);
  const [W, H] = xMaat(svg);
  const smal = W < 520;
  const links = smal ? 34 : 40, rechts = 6, boven = 22, onder = 34, band = 10;
  const t0 = new Date(c.t0).getTime();
  const tijd = i => t0 + c.ms[i] * 60000;
  const tEind = tijd(c.p.length - 1) + 15 * 60000;
  const x = t => links + (W - links - rechts) * (t - t0) / (tEind - t0);
  const pr = c.p.map(v => v / 1000);
  const top = Math.ceil(Math.max(...pr) * 1.08 * 20) / 20;
  const bodem = Math.max(0, Math.floor(Math.min(...pr) * 0.9 * 20) / 20);
  const yb = H - onder - band - 4;
  const y = v => boven + (yb - boven) * (1 - (v - bodem) / ((top - bodem) || 1));
  let s = '';
  // raster
  const stap = (top - bodem) > 0.25 ? 0.1 : 0.05;
  for (let v = bodem; v <= top + 0.0001; v += stap) {
    s += '<line x1="' + links + '" x2="' + W + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="' + k.lijn + '"/>'
      + xTekst(links - 5, y(v) + 4, v.toFixed(2).replace('.', ','), k.muted, 11, ' text-anchor="end"');
  }
  // vlak en lijn (trap per kwartier), plankleur in een band eronder
  let lijn = '', vlak = 'M' + x(t0) + ' ' + yb;
  pr.forEach((p, i) => {
    const a = x(tijd(i)), b = x(tijd(i) + 15 * 60000);
    lijn += (i ? 'L' : 'M') + a + ' ' + y(p) + ' L' + b + ' ' + y(p) + ' ';
    vlak += ' L' + a + ' ' + y(p) + ' L' + b + ' ' + y(p);
    s += '<rect x="' + a + '" y="' + (yb + 4) + '" width="' + Math.max(0.5, b - a + 0.3) + '" height="' + band
      + '" fill="' + (k.modus[c.m[i]] || k.modus.E) + '"/>';
  });
  vlak += ' L' + x(tEind) + ' ' + yb + ' Z';
  s = '<path d="' + vlak + '" fill="' + k.tekst + '" fill-opacity="0.06"/>' + s
    + '<path d="' + lijn + '" fill="none" stroke="' + k.tekst + '" stroke-width="2" stroke-linejoin="round"/>';
  // verleden grijs
  const nu = Date.now();
  if (nu > t0) {
    const xn = x(Math.min(nu, tEind));
    s += '<rect x="' + links + '" y="' + (boven - 6) + '" width="' + (xn - links) + '" height="' + (yb + band + 4 - boven + 6)
      + '" fill="' + k.vlak + '" fill-opacity="0.55"/>';
    if (nu < tEind) s += '<line x1="' + xn + '" x2="' + xn + '" y1="' + (boven - 8) + '" y2="' + (yb + band + 4)
      + '" stroke="' + k.tekst + '" stroke-width="2"/>' + xTekst(xn + 4, boven - 10, 'nu', k.tekst, 11, ' font-weight="700"');
  }
  // uren en middernacht
  const elk = smal ? 6 : 3;
  for (let t = Math.ceil(t0 / 3600000) * 3600000; t < tEind; t += 3600000) {
    const u = Number(new Date(t).toLocaleString('nl-NL', { hour: 'numeric', hour12: false, timeZone: 'Europe/Amsterdam' }));
    if (u === 0 && t > t0 && x(t) < W - 60) {
      s += '<line x1="' + x(t) + '" x2="' + x(t) + '" y1="' + (boven - 8) + '" y2="' + (yb + band + 4)
        + '" stroke="' + k.muted + '" stroke-dasharray="2 4"/>' + xTekst(x(t) + 4, boven - 10, xDatum(t) === xDatum(Date.now() + 86400000) ? 'morgen' : 'overmorgen', k.muted, 11);
    }
    if (u % elk === 0) s += xTekst(x(t), H - 8, String(u).padStart(2, '0') + ':00', k.muted, 11, ' text-anchor="middle"');
  }
  // laagste en hoogste prijs vanaf nu
  const idx = pr.map((p, i) => i).filter(i => tijd(i) + 15 * 60000 > nu);
  if (idx.length) {
    const iMin = idx.reduce((a, b) => pr[b] < pr[a] ? b : a), iMax = idx.reduce((a, b) => pr[b] > pr[a] ? b : a);
    [iMin, iMax].forEach(i => {
      const xm = x(tijd(i) + 7.5 * 60000);
      s += '<circle cx="' + xm + '" cy="' + y(pr[i]) + '" r="3.5" fill="' + k.tekst + '"/>'
        + xTekst(xm, y(pr[i]) - 7, pr[i].toFixed(2).replace('.', ','), k.tekst, 12, ' text-anchor="middle" font-weight="700"');
    });
  }
  svg.innerHTML = s;
}

// ---------- systeemgezondheid ----------
// ernst: 0 goed, 1 let op, 2 fout
function systeemRijen(d) {
  const x = d.x && d.x.systeem;
  if (!x) return null;
  const nu = Date.now();
  const min = t => t ? Math.round((nu - t) / 60000) : null;
  const oud = m => m == null ? 'onbekend' : m < 60 ? m + ' min geleden' : m < 1440 ? Math.round(m / 60) + ' uur geleden' : Math.round(m / 1440) + ' dagen geleden';
  const r = [];
  const tData = d.t ? new Date(d.t).getTime() : null;
  const mD = min(tData);
  r.push({ n: 'Dashboard data', t: oud(mD), e: mD == null || mD > 30 ? 2 : mD > 15 ? 1 : 0 });
  const limiet = x.limietTot && x.limietTot > nu;
  const mG = min(x.givVers);
  r.push({ n: 'GivEnergy gegevens', t: limiet ? 'limiet, weer om ' + xUur(x.limietTot) : oud(mG),
    e: limiet ? 2 : mG == null || mG > 60 ? 2 : mG > 25 ? 1 : 0 });
  if (x.aansturing != null || x.status != null) {
    const tot = (x.aansturing || 0) + (x.status || 0);
    r.push({ n: 'GivEnergy aanroepen', t: tot + ' van 333' + (x.status == null ? ' (alleen aansturing)' : ''),
      e: tot >= 310 ? 2 : tot >= 250 ? 1 : 0 });
  }
  let st = d.sturing === false ? { t: 'uit, omvormer op eco', e: 1 } : { t: 'werkt', e: 0 };
  if (x.handmatig) st = { t: 'handmatig blok', e: 1 };
  if (x.sturingFout > 0) st = { t: x.sturingFout + ' keer fout op rij', e: x.sturingFout >= 3 ? 2 : 1 };
  r.push({ n: 'Batterijsturing', t: st.t, e: st.e });
  const mP = x.plan ? min(new Date(x.plan).getTime()) : null;
  r.push({ n: 'Batterijplan', t: mP == null ? 'onbekend' : 'gemaakt om ' + xUur(new Date(x.plan).getTime()),
    e: mP == null || mP > 16 * 60 ? 2 : 0 });
  if (x.pulse && tData) {
    const mPu = Math.round((tData - x.pulse) / 60000);
    r.push({ n: 'Pulse (meterkast)', t: mPu > 5 ? 'geen meting sinds ' + xUur(x.pulse) : 'meet', e: mPu > 15 ? 2 : mPu > 5 ? 1 : 0 });
  }
  const mT = min(x.tibber);
  r.push({ n: 'Tibber', t: oud(mT), e: mT == null || mT > 120 ? 1 : 0 });
  const mN = min(x.niro);
  r.push({ n: 'Niro status', t: x.niroWeg ? 'onbeschikbaar' : oud(mN), e: x.niroWeg ? 2 : mN == null || mN > 6 * 60 ? 1 : 0 });
  const uur = Number(new Date().toLocaleString('nl-NL', { hour: 'numeric', hour12: false, timeZone: 'Europe/Amsterdam' }));
  if (x.hub) {
    for (const [h, t] of Object.entries(x.hub)) {
      if (!t) continue;
      const mH = min(t);
      r.push({ n: 'Nest Hub ' + h, t: mH < 15 ? 'in beeld' : 'laatst ' + oud(mH), e: mH >= 15 && uur >= 7 && uur < 23 ? 1 : 0 });
    }
  }
  return r;
}
function systeemErnst(d) {
  const r = systeemRijen(d);
  return r ? Math.max(0, ...r.map(x => x.e)) : null;
}
function systeemTekst(d) {
  const r = systeemRijen(d);
  if (!r) return '';
  const f = r.filter(x => x.e === 2).length, l = r.filter(x => x.e === 1).length;
  return f ? f + (f === 1 ? ' fout' : ' fouten') : l ? l + ' keer let op' : 'alles werkt';
}
function systeem(svg, d, k) {
  const r = systeemRijen(d);
  if (!r) return xLeeg(svg, 'Nog geen systeemgegevens', k);
  const [W, H] = xMaat(svg);
  const kol = W < 520 ? 1 : 2;
  const per = Math.ceil(r.length / kol);
  const rh = Math.min(30, (H - 6) / per);
  const kw = W / kol;
  const kl = [k.verkopen, k.vast, k.leeg];
  let s = '';
  r.forEach((x, i) => {
    const c = Math.floor(i / per), j = i % per;
    const x0 = c * kw + 4, yc = 4 + j * rh + rh / 2;
    s += '<circle cx="' + (x0 + 7) + '" cy="' + yc + '" r="6" fill="' + kl[x.e] + '"/>';
    s += xTekst(x0 + 20, yc + 5, x.n, k.muted, 14);
    s += xTekst(x0 + kw - 16, yc + 5, x.t, x.e ? kl[x.e] : k.tekst, 14, ' text-anchor="end" font-weight="700"');
  });
  svg.innerHTML = s;
}

// ---------- waarschuwing bovenaan ----------
// rode balk bij een fasepauze, de GivEnergy-limiet of een andere fout (de storing
// "geen net" heeft al een eigen rode balk)
function extraWaarschuwing(d) {
  if (!EXTRA_AAN.balk) return null;
  if (d.laadmodus === 'pauze') return 'Laden gepauzeerd: een fase is te zwaar belast';
  if (EXTRA_AAN.systeem) {
    const r = systeemRijen(d);
    const f = r && r.find(x => x.e === 2);
    if (f) return 'Let op: ' + f.n.toLowerCase() + ', ' + f.t;
  }
  return null;
}

// ---------- voorbeeldgegevens (zonder koppeling met Homey) ----------
function extraDemo() {
  const nu = Date.now();
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const ms = [], p = []; let m = '';
  for (let i = 0; i < 192; i++) {
    const u = i / 4;
    const h = u % 24;
    ms.push(i * 15);
    p.push(Math.round(1000 * (0.21 + 0.07 * Math.sin((h - 9) / 24 * 2 * Math.PI)
      - (h > 11 && h < 15 ? 0.05 : 0) + 0.01 * Math.sin(i))));
    m += h >= 2 && h < 5 ? 'L' : h >= 12 && h < 15 ? 'Z' : h >= 17 && h < 20 ? 'V' : h >= 22 || h < 2 ? 'H' : 'E';
  }
  const dagen = [];
  const s = [0.42, -0.31, 0.18, 0.66, 0.12, -0.05, 0.38, 0.51, 0.22, 0.73, 0.09, 0.44, 0.61, 0.27];
  for (let i = 14; i >= 1; i--) dagen.push({ d: xDatum(nu - i * 86400000), s: s[14 - i] });
  return {
    fase: { id: null, a: [8.4, 13.9, 21.6], t: nu - 3 * 60000 },
    winst: { n: 7, dagen },
    curve: { t0: t0.toISOString(), ms, p, m },
    systeem: { givVers: nu - 6 * 60000, limietTot: null, aansturing: 96, status: 81,
      plan: new Date(nu - 3 * 3600000).toISOString(), sturingFout: 0, handmatig: false,
      niro: nu - 40 * 60000, niroWeg: false, pulse: nu - 60000, tibber: nu - 20 * 60000,
      hub: { woonkamer: nu - 3 * 60000, hal: nu - 50 * 60000 } },
  };
}

// ---------- leeftijd van de gegevens ----------
function leeftijdTekst(d) {
  if (!d.t) return '';
  const m = Math.round((Date.now() - new Date(d.t).getTime()) / 60000);
  return m < 2 ? 'net bijgewerkt' : m < 60 ? 'bijgewerkt ' + m + ' min geleden'
    : 'bijgewerkt ' + Math.round(m / 60) + ' uur geleden';
}
function leeftijdOud(d) {
  return d.t ? (Date.now() - new Date(d.t).getTime()) / 60000 > 25 : true;
}

// ---------- vol om ----------
// laadt de auto: nu + wat er nog in moet / laadvermogen.
// aangesloten maar wacht: bij laadmodus prijs de 16 goedkoopste kwartieren tussen
// 22:00 en 06:30 (flow Laden: start op prijs), bij vangnet vanaf 04:00.
const AUTO = { kwh: 64.8, kw: 10.8, prijsKwartieren: 16 };
function volOm(d) {
  const niro = Number(d.niro), doel = Number(d.laaddoel) || 100;
  if (isNaN(niro) || niro >= doel) return null;
  const nodig = (doel - niro) / 100 * AUTO.kwh;
  const alV = d.alfen && d.alfen.vandaag && d.alfen.vandaag.laadt ? d.alfen.vandaag : null;
  if (alV) return alV.vol ? { t: null, tekst: (alV.doel || doel) + '% om ' + alV.vol, laadt: true } : null;
  if (d.lader === 'Laden') {
    const kw = d.autoW > 1000 ? d.autoW / 1000 : AUTO.kw;
    return { t: Date.now() + nodig / kw * 3600000, tekst: doel + '% om ca. ' + xUur(Date.now() + nodig / kw * 3600000), laadt: true };
  }
  if (!d.lader || /niet aangesloten|onbekend/i.test(d.lader)) return null;
  const perK = AUTO.kw * 0.25;
  if (d.laadmodus === 'vangnet') {
    const s = new Date(); s.setHours(4, 0, 0, 0);
    if (s.getTime() < Date.now()) s.setDate(s.getDate() + 1);
    const t = s.getTime() + nodig / AUTO.kw * 3600000;
    return { t, tekst: 'verwacht ' + doel + '% om ca. ' + xUur(t) + ' (vangnet)' };
  }
  if (d.laadmodus !== 'prijs') return null;
  const c = d.x && d.x.curve;
  if (!c || !c.p) return null;
  const t0 = new Date(c.t0).getTime();
  // eerstvolgende venster 22:00-06:30
  const v = new Date(); v.setHours(22, 0, 0, 0);
  if (new Date().getHours() < 7) v.setDate(v.getDate() - 1);
  const van = v.getTime(), tot = van + 8.5 * 3600000;
  const kw = c.p.map((p, i) => ({ t: t0 + c.ms[i] * 60000, p }))
    .filter(q => q.t >= van && q.t < tot && q.t + 15 * 60000 > Date.now());
  if (!kw.length) return null;
  const gekozen = kw.sort((a, b) => a.p - b.p).slice(0, AUTO.prijsKwartieren).sort((a, b) => a.t - b.t);
  let nog = nodig;
  for (const q of gekozen) {
    nog -= perK;
    if (nog <= 0) return { t: q.t + 15 * 60000, tekst: 'verwacht ' + doel + '% om ca. ' + xUur(q.t + 15 * 60000) + ' (op prijs)' };
  }
  const pct = Math.round(niro + (nodig - nog) / AUTO.kwh * 100);
  return { t: null, tekst: 'verwacht ca. ' + pct + '% om ' + xUur(gekozen[gekozen.length - 1].t + 15 * 60000) + ' (op prijs)' };
}

// ---------- nachtstand (Nest Hub) ----------
function isNacht() {
  const p = new URLSearchParams(location.hash.slice(1)), q = new URLSearchParams(location.search);
  if ((p.get('nacht') || q.get('nacht')) === 'aan') return true;
  const u = Number(new Date().toLocaleString('nl-NL', { hour: 'numeric', hour12: false, timeZone: 'Europe/Amsterdam' }));
  return u >= 23 || u < 6;
}

// ---------- laadkeuze (app, tabblad Niro) ----------
// 27-12-2026 MK zet de Homey-variabele "Auto laden van net" (ja/nee). Batterij aansturing leest die:
// ja = batterij spaart zolang de auto thuis laadt, nee = batterij levert mee.
// Gebruikt haalVariabele uit app.html; op de Nest Hub (index.html) gebeurt er niets.
(function () {
  const VAR_KEUZE = 'Auto laden van net';
  const el = id => document.getElementById(id);
  const reis = el('reisAan');
  if (!EXTRA_AAN.laadkeuze || !reis) return;
  const paneel = document.createElement('div');
  paneel.className = 'paneel';
  paneel.innerHTML = '<h2>Auto laden</h2>'
    + '<p class="muted" style="margin:0" id="keuzeUitleg">Kies waar de stroom vandaan komt als de auto thuis laadt.</p>'
    + '<div class="rij"><span>Keuze</span><b id="keuzeStatus">-</b></div>'
    + '<div style="display:flex;gap:10px;flex-wrap:wrap">'
    + '<button id="keuzeNet" aria-pressed="false">Van het net, bewaar de accu</button>'
    + '<button id="keuzeBatterij" aria-pressed="false">Via de batterij</button></div>'
    + '<div class="fout" id="keuzeFout" role="status"></div>';
  reis.closest('.paneel').after(paneel);
  let demoNet = true, bezig = false;

  function teken(net) {
    el('keuzeStatus').textContent = net ? 'Van het net' : 'Via de batterij';
    el('keuzeUitleg').textContent = net
      ? 'Laadt de auto thuis, dan blijft de thuisbatterij op zijn stand en laadt de auto van het net.'
      : 'Laadt de auto thuis, dan levert de thuisbatterij mee tot er nog 15% in zit. De rest komt van het net.';
    for (const [id, actief] of [['keuzeNet', net], ['keuzeBatterij', !net]]) {
      el(id).classList.toggle('primary', actief);
      el(id).setAttribute('aria-pressed', String(actief));
    }
  }
  async function toonKeuze() {
    if (bezig || el('app').hidden) return;
    if (demoModus) { teken(demoNet); return; }
    try {
      const { v } = await haalVariabele(VAR_KEUZE);
      if (bezig) return; // intussen is er een keuze gemaakt
      teken(v.value === true);
      el('keuzeFout').textContent = '';
    } catch (e) { el('keuzeFout').textContent = e.message; }
  }
  async function zetKeuze(net) {
    if (bezig) return;
    if (demoModus) { demoNet = net; teken(net); return; }
    bezig = true;
    el('keuzeNet').disabled = el('keuzeBatterij').disabled = true;
    try {
      const { base, h, v } = await haalVariabele(VAR_KEUZE);
      const w = await fetch(base + v.id, { method: 'PUT', headers: h, body: JSON.stringify({ value: net }) });
      if (!w.ok) throw new Error('Homey ' + w.status);
      teken(net);
      el('keuzeFout').textContent = '';
    } catch (e) {
      el('keuzeFout').textContent = 'Niet opgeslagen: ' + e.message;
    } finally {
      bezig = false;
      el('keuzeNet').disabled = el('keuzeBatterij').disabled = false;
    }
  }
  el('keuzeNet').addEventListener('click', () => zetKeuze(true));
  el('keuzeBatterij').addEventListener('click', () => zetKeuze(false));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) toonKeuze(); });
  window.addEventListener('hashchange', toonKeuze);
  window.addEventListener('load', toonKeuze);
  for (const id of ['koppelKnop', 'demoKnop']) el(id).addEventListener('click', () => setTimeout(toonKeuze, 0));
  setInterval(toonKeuze, 60000);
})();

// ---------- laadplan (app, tabblad Niro) ----------
// 30-12-2026 MK leest "Autolaadplan" (tekst van de flow Laden: autolaadplan) en "Laadmodus".
// Nu laden zet Laadmodus op nu, Wacht op goedkoop zet hem op uit; de flow doet de rest.
// Bij Reis een tijdveld voor "Reis vol klaar om". Op de Nest Hub gebeurt er niets.
(function () {
  const el = id => document.getElementById(id);
  const reis = el('reisAan');
  if (!EXTRA_AAN.laadplan || !reis) return;
  const paneel = document.createElement('div');
  paneel.className = 'paneel';
  paneel.innerHTML = '<h2>Laadplan</h2>'
    + '<p class="muted" style="margin:0">Thuis laadt de auto vanzelf op de goedkoopste kwartieren. Heb je hem eerder nodig, kies dan Nu laden.</p>'
    + '<p style="margin:0;font-weight:700" id="planTekst">-</p>'
    + '<div style="display:flex;gap:10px;flex-wrap:wrap">'
    + '<button id="planNu" aria-pressed="false">Nu laden</button>'
    + '<button id="planWacht" aria-pressed="false">Wacht op goedkoop</button></div>'
    + '<div class="fout" id="planFout" role="status"></div>';
  reis.closest('.paneel').before(paneel);
  const rij = document.createElement('div');
  rij.className = 'rij';
  rij.innerHTML = '<label for="reisTijd">Klaar om</label><input type="time" id="reisTijd" value="08:00"'
    + ' style="font:inherit;font-weight:700;color:var(--ink);background:transparent;border:1px solid var(--line2);border-radius:10px;padding:6px 10px;width:auto;flex:none">';
  el('reisStatus').closest('.rij').after(rij);
  let bezig = false, demo = 'uit';

  function teken(modus, tekst) {
    const nu = modus === 'nu';
    el('planTekst').textContent = modus === 'pauze' ? 'Gepauzeerd: een fase is te zwaar belast' : tekst;
    for (const [id, actief] of [['planNu', nu], ['planWacht', !nu]]) {
      el(id).classList.toggle('primary', actief);
      el(id).setAttribute('aria-pressed', String(actief));
    }
  }
  async function toon() {
    if (bezig || el('app').hidden) return;
    if (demoModus) { teken(demo, demo === 'nu' ? 'Laadt nu' : 'Tot 50%: laadt 02:45-03:45, gem. € 0,22'); return; }
    try {
      const [m, t, k] = await Promise.all(['Laadmodus', 'Autolaadplan', 'Reis vol klaar om'].map(haalVariabele));
      if (bezig) return;
      teken(m.v.value, t.v.value);
      if (document.activeElement !== el('reisTijd')) el('reisTijd').value = k.v.value;
      el('planFout').textContent = '';
    } catch (e) { el('planFout').textContent = e.message; }
  }
  async function zet(naam, waarde) {
    const { base, h, v } = await haalVariabele(naam);
    const w = await fetch(base + v.id, { method: 'PUT', headers: h, body: JSON.stringify({ value: waarde }) });
    if (!w.ok) throw new Error('Homey ' + w.status);
  }
  async function kies(modus) {
    if (bezig) return;
    if (demoModus) { demo = modus; toon(); return; }
    bezig = true;
    el('planNu').disabled = el('planWacht').disabled = true;
    try {
      await zet('Laadmodus', modus);
      teken(modus, modus === 'nu' ? 'Start met laden' : 'Zoekt de goedkoopste kwartieren');
      el('planFout').textContent = '';
      setTimeout(toon, 15000); // de flow heeft even nodig
    } catch (e) { el('planFout').textContent = 'Niet opgeslagen: ' + e.message; }
    finally { bezig = false; el('planNu').disabled = el('planWacht').disabled = false; }
  }
  el('planNu').addEventListener('click', () => kies('nu'));
  el('planWacht').addEventListener('click', () => kies('uit'));
  el('reisTijd').addEventListener('change', async () => {
    const t = el('reisTijd').value;
    if (!/^\d\d:\d\d$/.test(t) || demoModus) return;
    try { await zet('Reis vol klaar om', t); el('reisFout').textContent = ''; }
    catch (e) { el('reisFout').textContent = 'Tijd niet opgeslagen: ' + e.message; }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) toon(); });
  window.addEventListener('hashchange', toon);
  window.addEventListener('load', toon);
  for (const id of ['koppelKnop', 'demoKnop']) el(id).addEventListener('click', () => setTimeout(toon, 0));
  setInterval(toon, 60000);
})();
