// luchtfoto.js: bewegende luchtfoto van het huis met zon, maan, wind, regen en sneeuw
// 31-12-2026 MK tweede volledig scherm voor de Nest Hub (index.html) en los in luchtfoto.html
//
// Zon en maan: berekend uit datum en tijd, met echte schaduwen van huizen, bomen en auto's.
// Weer: Open-Meteo (gratis, zonder sleutel), elke 15 minuten, alleen een afgeronde plek.
// Energie: uit de bestaande Dashboard data, geen extra aanroepen naar GivEnergy of Kia.
// Uitzetten: &uit=luchtfoto in de link. Alleen de luchtfoto bekijken: &luchtfoto=vast
'use strict';
const Luchtfoto = (function () {
  const PLEK = { lat: 52.5, lon: 5.7 };
  const FW = 1694, FH = 1420;            // maat van de foto in pixels
  const PXM = 19;                        // pixels per meter
  const MAXH = 12;                       // hoogtekaart: 255 = 12 meter
  const MIDDEN = [785, 765];             // het huis op de foto
  const RAD = Math.PI / 180;
  const BEELD = window.LUCHTFOTO_BEELD || {
    foto: 'img/luchtfoto/foto.jpg', hoogte: 'img/luchtfoto/hoogte.png', licht: 'img/luchtfoto/licht.jpg' };
  const klem = (v, a, b) => Math.min(b, Math.max(a, v));
  const zacht = (a, b, v) => { const t = klem((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const meng = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

  // ---------- stand van zon en maan ----------
  const dagen = ms => ms / 86400000 - 10957.5;       // dagen sinds 1-1-2000 12:00 UTC
  const EPS = 23.4397 * RAD;
  const decl = (l, b) => Math.asin(Math.sin(b) * Math.cos(EPS) + Math.cos(b) * Math.sin(EPS) * Math.sin(l));
  const klimming = (l, b) => Math.atan2(Math.sin(l) * Math.cos(EPS) - Math.tan(b) * Math.sin(EPS), Math.cos(l));
  function zonPlek(d) {
    const M = (357.5291 + 0.98560028 * d) * RAD;
    const C = (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) * RAD;
    const L = M + C + 102.9372 * RAD + Math.PI;
    return { ra: klimming(L, 0), dec: decl(L, 0), afstand: 149598000 };
  }
  function maanPlek(d) {
    const L = (218.316 + 13.176396 * d) * RAD, M = (134.963 + 13.064993 * d) * RAD, F = (93.272 + 13.22935 * d) * RAD;
    const l = L + 6.289 * RAD * Math.sin(M), b = 5.128 * RAD * Math.sin(F);
    return { ra: klimming(l, b), dec: decl(l, b), afstand: 385001 - 20905 * Math.cos(M) };
  }
  // az = graden vanaf het noorden met de klok mee, alt = graden boven de horizon
  function stand(ms, plek) {
    const d = dagen(ms), c = plek(d), phi = PLEK.lat * RAD;
    const H = (280.16 + 360.9856235 * d) * RAD + PLEK.lon * RAD - c.ra;
    const alt = Math.asin(Math.sin(phi) * Math.sin(c.dec) + Math.cos(phi) * Math.cos(c.dec) * Math.cos(H));
    const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(c.dec) * Math.cos(phi)) + Math.PI;
    return { az: ((az / RAD) % 360 + 360) % 360, alt: alt / RAD };
  }
  function maanFase(ms) {
    const d = dagen(ms), s = zonPlek(d), m = maanPlek(d);
    const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
    const inc = Math.atan2(s.afstand * Math.sin(phi), m.afstand - s.afstand * Math.cos(phi));
    const hoek = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra),
      Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
    const fase = 0.5 + 0.5 * inc * (hoek < 0 ? -1 : 1) / Math.PI;
    const i = Math.round(fase * 8) % 8;
    return { deel: (1 + Math.cos(inc)) / 2, fase, naam: ['Nieuwe maan', 'Wassende sikkel', 'Eerste kwartier',
      'Wassende maan', 'Volle maan', 'Afnemende maan', 'Laatste kwartier', 'Afnemende sikkel'][i] };
  }
  // eerste op- en ondergang op de kalenderdag van ms; null als die er niet is
  function opOnder(ms, plek, grens) {
    const a = new Date(ms); a.setHours(0, 0, 0, 0);
    const b = new Date(a); b.setDate(b.getDate() + 1);
    let op = null, onder = null, v = stand(+a, plek).alt - grens;
    for (let t = +a + 300000; t <= +b; t += 300000) {
      const n = stand(t, plek).alt - grens;
      const nul = t - 300000 * n / (n - v);
      if (v < 0 && n >= 0 && op == null) op = nul;
      if (v >= 0 && n < 0 && onder == null) onder = nul;
      v = n;
    }
    return { op, onder };
  }
  const zonTijden = ms => opOnder(ms, zonPlek, -0.833);
  const maanTijden = ms => opOnder(ms, maanPlek, 0.133);

  // ---------- weer ----------
  function weerTekst(w) {
    const c = w.code;
    if (c >= 95) return 'Onweer';
    if (w.sneeuw > 0) return w.sneeuw > 2 ? 'Flinke sneeuw' : 'Sneeuw';
    if (w.regen > 0) return w.regen < 0.5 ? 'Motregen' : w.regen < 2.5 ? 'Regen' : w.regen < 7 ? 'Flinke regen' : 'Hoosbui';
    if (c === 45 || c === 48) return 'Mist';
    return w.wolken < 15 ? 'Helder' : w.wolken < 45 ? 'Licht bewolkt' : w.wolken < 80 ? 'Half bewolkt' : 'Bewolkt';
  }
  const bft = ms => [0.3, 1.6, 3.4, 5.5, 8, 10.8, 13.9, 17.2, 20.8, 24.5, 28.5, 32.7].filter(g => ms >= g).length;
  const streek = g => ['N', 'NO', 'O', 'ZO', 'Z', 'ZW', 'W', 'NW'][Math.round(g / 45) % 8];
  const HELDER = { temp: null, wolken: 20, regen: 0, sneeuw: 0, wind: 3, richting: 225, stoot: 5, code: 0, onbekend: true };
  async function haalWeer() {
    const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + PLEK.lat + '&longitude=' + PLEK.lon
      + '&current=temperature_2m,cloud_cover,precipitation,snowfall,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m'
      + '&wind_speed_unit=ms&timezone=GMT');
    if (!r.ok) throw new Error('Weer ' + r.status);
    const j = await r.json(), c = j.current;
    const perUur = 3600 / (c.interval || 900);
    // sneeuwval komt in cm; 1 cm sneeuw is ongeveer 1,43 mm water
    const sneeuw = (c.snowfall || 0) * perUur;
    return { temp: c.temperature_2m, wolken: c.cloud_cover, sneeuw,
      regen: Math.max(0, (c.precipitation || 0) * perUur - sneeuw * 1.43),
      wind: c.wind_speed_10m, richting: c.wind_direction_10m, stoot: c.wind_gusts_10m, code: c.weather_code, op: Date.now() };
  }

  // ---------- WebGL ----------
  const VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  // schaduwkaart: vanaf elk punt richting de zon (of maan) lopen en kijken of er iets hogers staat
  const FS_SCHADUW = `precision highp float;varying vec2 v;uniform sampler2D H;uniform vec2 dir;uniform float tanA,ver;
    float r(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vec2 u=vec2(v.x,1.-v.y);float h0=texture2D(H,u).r*${MAXH}.;float o=0.;float j=r(gl_FragCoord.xy);
      for(int i=0;i<56;i++){float k=(float(i)+.3+j*.7)/56.;float d=ver*k*(.35+.65*k);
        vec3 t=texture2D(H,u+dir*d/vec2(${FW}.,${FH}.)).rgb;
        float boven=t.r*${MAXH}.-(h0+d/${PXM}.*tanA);
        o=max(o,smoothstep(.0,.35,boven)*mix(1.,.72,smoothstep(.3,.7,t.g)));}
      gl_FragColor=vec4(1.-o,0.,0.,1.);}`;
  const FS = `precision highp float;varying vec2 v;
    uniform sampler2D F,H,L,S,N;uniform vec4 uit;uniform float t,wolk,nat,regen,sneeuw,mist,wind,flits,huis,lamp;
    uniform vec2 wr,drift;uniform vec3 amb,zon,lucht;
    float n(vec2 p){return texture2D(N,p).r;}
    float wk(vec2 p){return n(p)*.6+n(p*2.3+.37)*.28+n(p*5.1+.71)*.12;}
    float r1(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    float ring(vec2 p,float s){vec2 c=floor(p/s),f=fract(p/s)-.5;float k=floor(t*1.3+r1(c));vec3 q=vec3(r1(c+k*3.1),r1(c+k*1.7+9.),r1(c-k*2.3+4.));
      float a=fract(t*1.3+r1(c));vec2 o=(q.gb-.5)*.4;float d=length(f-o);
      return step(.52,q.r+q.b*.3)*smoothstep(.055,.0,abs(d-a*.3))*(1.-a)*(1.-a);}
    void main(){vec2 px=uit.xy+vec2(v.x,1.-v.y)*uit.zw;vec2 u=px/vec2(${FW}.,${FH}.);
      vec3 g=texture2D(H,u).rgb;
      float vlaag=.55+.9*n(u*.35-drift*1.6);
      float zw=g.g*wind*vlaag;
      vec2 w=vec2(sin(t*2.6+px.x*.045+px.y*.03),cos(t*2.1+px.y*.05-px.x*.02))*.8+wr*(.8+sin(t*1.7+px.x*.02))*.9;
      u+=w*zw*3.2/vec2(${FW}.,${FH}.);
      vec3 a=texture2D(F,u).rgb;a=pow(a,vec3(2.2));
      vec2 e=vec2(1.3/847.,1.3/710.);
      float s=(texture2D(S,vec2(u.x,1.-u.y)).r*2.+texture2D(S,vec2(u.x,1.-u.y)+e).r+texture2D(S,vec2(u.x,1.-u.y)-e).r
        +texture2D(S,vec2(u.x,1.-u.y)+vec2(e.x,-e.y)).r+texture2D(S,vec2(u.x,1.-u.y)-vec2(e.x,-e.y)).r)/6.;
      float gras=smoothstep(.3,.12,g.b)*(1.-smoothstep(.1,.4,g.r));
      a*=1.+gras*wind*.35*(n(u*1.4-drift*6.)-.5);
      float dek=smoothstep(.68-wolk*.55,.86-wolk*.42,wk(u*.42-drift));
      float zd=1.-dek*.8*smoothstep(.02,.2,wolk);
      float hard=smoothstep(.3,.6,g.b);
      a*=mix(1.,.6,nat*(.35+.65*hard));
      float sn=sneeuw*smoothstep(.12,.5,.35+n(u*3.)*.4+g.r*.6-g.g*.35);
      sn*=1.-.55*smoothstep(.35,.45,g.b)*step(g.r,.08);float gl=dot(a,vec3(.3,.6,.1));
      a=mix(a,vec3(.8,.85,.93)*(.5+.75*smoothstep(0.,.3,gl)),clamp(sn,0.,.86));
      vec3 c=a*(amb+zon*s*zd);
      float plas=nat*hard*(1.-sneeuw)*smoothstep(.5,.68,n(u*2.1+.2))*step(g.r,.3);
      float paneel=smoothstep(.93,.99,g.b);
      c=mix(c,lucht*(.55+.45*s*zd),plas*.3+paneel*.1);
      if(regen>0.){float r=ring(px,17.)+ring(px+7.3,23.)+ring(px*1.1+3.,31.);c+=lucht*r*regen*(.1+.4*hard)*.6;}
      vec3 l=texture2D(L,u).rgb;
      c+=(a*1.5+.05)*(vec3(1.,.62,.27)*l.r*l.r*huis*1.5+vec3(1.,.83,.6)*l.g*lamp);
      c+=a*flits*vec3(.8,.9,1.)*1.6;
      float ww=smoothstep(.62-wolk*.2,.98-wolk*.12,wk(u*.3-drift*1.7+.4))*wolk;
      float bij=smoothstep(.10,.42,distance(px,vec2(${MIDDEN}.))/1200.);
      c=mix(c,lucht,ww*(.08+.42*bij));
      c=mix(c,lucht*.9,mist*(.45+.35*wk(u*.5-drift*.6)));
      float vg=distance(v,vec2(.5));c*=1.-vg*vg*.35;
      gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}`.replace('vec2(' + MIDDEN + '.)', 'vec2(' + MIDDEN.join('.,') + '.)');

  function beeld(src) {
    return new Promise((ok, fout) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fout(new Error('Beeld ' + src.slice(0, 60))); i.src = src; });
  }
  function ruis() {                       // herhaalbare ruis voor wolken, vlagen en plassen
    const N = 256, uit = new Uint8Array(N * N * 4);
    let z = 7; const rnd = () => (z = (z * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 3; k++) {
      const som = new Float32Array(N * N);
      for (let o = 8, g = 1; o <= 128; o *= 2, g *= 0.55) {
        const r = Float32Array.from({ length: o * o }, rnd), s = N / o;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const X = Math.floor(x / s), Y = Math.floor(y / s); let fx = x / s - X, fy = y / s - Y;
          fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
          const a = r[Y * o + X], b = r[Y * o + (X + 1) % o], c = r[(Y + 1) % o * o + X], d = r[(Y + 1) % o * o + (X + 1) % o];
          som[y * N + x] += g * ((a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy);
        }
      }
      let mn = 1e9, mx = -1e9; for (const v of som) { if (v < mn) mn = v; if (v > mx) mx = v; }
      som.forEach((v, i) => { uit[i * 4 + k] = 255 * (v - mn) / (mx - mn); });
    }
    for (let i = 3; i < uit.length; i += 4) uit[i] = 255;
    return uit;
  }

  function schilder(canvas, foto, hoogte, licht) {
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) return null;
    const prog = fs => {
      const p = gl.createProgram();
      [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]].forEach(([t, b]) => {
        const s = gl.createShader(t); gl.shaderSource(s, b); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
        gl.attachShader(p, s);
      });
      gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shader koppelen');
      const loc = {}; return { p, u: k => (k in loc ? loc[k] : (loc[k] = gl.getUniformLocation(p, k))) };
    };
    const S = prog(FS_SCHADUW), M = prog(FS);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    const tex = (n, bron, herhaal) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t);
      const w = herhaal ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (bron instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, bron);
      else if (bron) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bron);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 847, 710, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      return t;
    };
    tex(0, foto); tex(1, hoogte); tex(2, licht); const st = tex(3, null); tex(4, ruis(), true);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, st, 0);
    let sleutel = '';
    return {
      gl,
      schaduw(az, alt) {                  // alleen opnieuw als de zon of maan merkbaar is verschoven
        const k = az.toFixed(0) + '/' + alt.toFixed(1); if (k === sleutel) return; sleutel = k;
        const tanA = Math.tan(Math.max(alt, 2.5) * RAD);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, 847, 710); gl.useProgram(S.p);
        // de schaduwkaart leest zijn eigen uitvoer niet: H staat op eenheid 1
        gl.uniform1i(S.u('H'), 1); gl.uniform2f(S.u('dir'), Math.sin(az * RAD), -Math.cos(az * RAD));
        gl.uniform1f(S.u('tanA'), tanA); gl.uniform1f(S.u('ver'), Math.min(620, 9.5 / tanA * PXM));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      teken(w) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(M.p);
        ['F', 'H', 'L', 'S', 'N'].forEach((k, i) => gl.uniform1i(M.u(k), i));
        for (const k in w) { const v = w[k]; if (typeof v === 'number') gl.uniform1f(M.u(k), v); else gl['uniform' + v.length + 'fv'](M.u(k), v); }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    };
  }

  // ---------- opmaak ----------
  const CSS = `.lf{position:absolute;inset:0;overflow:hidden;background:#0a0e14;color:#fff;
    font-family:"Segoe UI",Roboto,Helvetica,Arial,sans-serif;user-select:none;-webkit-user-select:none}
  .lf canvas,.lf .lf-foto{position:absolute;left:0;top:0;width:100%;height:100%}.lf .lf-foto{object-fit:cover}
  .lf::after{content:'';position:absolute;inset:0;pointer-events:none;z-index:1;
    background:linear-gradient(rgba(5,9,16,.62),transparent 27%,transparent 74%,rgba(5,9,16,.68))}
  .lf-l{position:absolute;z-index:2;text-shadow:0 1px 6px rgba(0,0,0,.65)}
  .lf-tijd{left:26px;top:14px}.lf-tijd b{font-size:64px;font-weight:600;line-height:1;letter-spacing:-1px;font-variant-numeric:tabular-nums}
  .lf-l span{display:block;font-size:19px;opacity:.92}
  .lf-weer{right:26px;top:14px;text-align:right}.lf-weer b{font-size:64px;font-weight:600;line-height:1}
  .lf-voet{left:26px;right:26px;bottom:16px;display:flex;justify-content:space-between;gap:20px;align-items:flex-end}
  .lf-voet div{font-size:16px;line-height:1.25}.lf-voet b{display:block;font-size:22px;font-weight:600;white-space:nowrap}
  .lf-voet i{font-style:normal}.lf-voet svg{width:22px;height:22px;vertical-align:-4px;margin-right:4px}
  @media(max-width:640px){.lf-tijd{left:16px;top:12px}.lf-weer{right:16px;top:12px}.lf-tijd b,.lf-weer b{font-size:42px}
    .lf-l span{font-size:15px}.lf-voet{left:16px;right:16px;gap:10px}.lf-voet div{font-size:13px}.lf-voet b{font-size:15px}.lf-voet i{display:none}}`;

  // plekken op de foto (pixels) en waar het label komt
  const PUNT = { huis: [735, 735], zon: [838, 740], batterij: [948, 640], net: [905, 1050], auto: [948, 873] };
  const LABEL = { huis: [560, 790], zon: [600, 590], batterij: [1130, 600], net: [1075, 1075], auto: [1140, 880] };

  // zelfde rekenwijze als stromen() in extra.js: huis = zon + batterij - net, min de auto als die thuis laadt
  function rekenEnergie(d) {
    const num = v => (v == null || isNaN(v) ? 0 : Number(v));
    const z = Math.max(0, num(d.sW)), b = num(d.bW), g = num(d.gW), tot = Math.max(0, z + b - g);
    const alfen = !!(d.alfen && d.alfen.vandaag && d.alfen.vandaag.laadt);
    const a = !alfen && d.lader === 'Laden' ? Math.min(tot, Math.max(0, num(d.autoW))) : 0;
    return { z, b, g, tot, a, alfen, huis: Math.max(0, tot - a), MIN: 50,
      kw: w => (Math.abs(w) / 1000).toFixed(1).replace('.', ',') + ' kW' };
  }

  function maak(plaats, opties) {
    opties = Object.assign({ balk: true, fps: 25 }, opties);
    if (!document.getElementById('lf-css')) { const s = document.createElement('style'); s.id = 'lf-css'; s.textContent = CSS; document.head.append(s); }
    const el = document.createElement('div'); el.className = 'lf';
    el.innerHTML = '<canvas></canvas><canvas></canvas><div class="lf-l lf-tijd"><b></b><span></span></div>'
      + '<div class="lf-l lf-weer"><b></b><span></span></div>'
      + '<div class="lf-l lf-voet"><div data-k="zon"></div><div data-k="maan"></div><div data-k="wind"></div></div>';
    plaats.append(el);
    const [cv, ov] = el.querySelectorAll('canvas'), x = ov.getContext('2d');
    const [tijdB, tijdS] = el.querySelector('.lf-tijd').children, [weerB, weerS] = el.querySelector('.lf-weer').children;
    const voet = {}; el.querySelectorAll('[data-k]').forEach(d => { voet[d.dataset.k] = d; });
    let P = null, foto = null, aan = false, raf = 0, vorige = 0, T = 0, W = 0, HH = 0, schaal = 1, kijk = [0, 0, 1, 1], k2 = 1;
    let kwal = 1, traag = [], tijd = null, energie = null, weer = Object.assign({}, HELDER), nu = null, hud = '', drift = [0, 0];
    let zt = null, mt = null, dagSleutel = '', flits = 0, laatst = 0;
    const deel = [];                       // regen, sneeuw, windvegen en blaadjes

    function maat() {
      W = el.clientWidth; HH = el.clientHeight; if (!W || !HH) return;
      const s = Math.max(W / FW, HH / FH) * (opties.zoom || 1);
      const vw = W / s, vh = HH / s, my = MIDDEN[1] + (opties.schuif || 0) / s;
      kijk = [klem(MIDDEN[0] - vw / 2, 0, FW - vw), klem(my - vh / 2, 0, FH - vh), vw, vh]; k2 = s;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      schaal = Math.min(dpr, 1500 / W);
      cv.width = Math.round(W * schaal * kwal); cv.height = Math.round(HH * schaal * kwal);
      ov.width = Math.round(W * schaal); ov.height = Math.round(HH * schaal);
    }
    const naar = p => [(p[0] - kijk[0]) * k2, (p[1] - kijk[1]) * k2];

    // licht: kleuren van zon, maan en lucht bij deze stand en dit weer
    function rekenLicht() {
      const ms = tijd == null ? Date.now() : tijd;
      const zon = stand(ms, zonPlek), maan = stand(ms, maanPlek), fase = maanFase(ms);
      const wolk = klem(weer.wolken / 100, 0, 1), grijs = zacht(0.55, 1, wolk);
      const dag = zacht(-7, 12, zon.alt), direct = zacht(-0.8, 14, zon.alt), warm = 1 - zacht(1, 22, zon.alt);
      const schemer = Math.exp(-(((zon.alt + 1.5) / 5) ** 2));
      let amb = meng([.026, .036, .068], [.34, .4, .5], dag);
      amb = amb.map((v, i) => v + schemer * [.10, .035, .03][i] * (1 - grijs));
      amb = meng(amb, [.52, .55, .6].map(v => v * (.09 + .91 * dag)), grijs);
      let kleur = meng([1.0, .93, .82], [1.05, .55, .24], warm).map(v => v * direct * (1 - grijs * .93) * 1.02);
      const maanlicht = zacht(0, 18, maan.alt) * fase.deel * (1 - dag) * (1 - grijs * .9);
      const opMaan = direct < .02;
      if (opMaan) kleur = [.075, .1, .155].map(v => v * maanlicht);
      const lucht = meng([.035, .045, .075], meng([.62, .72, .86], [.6, .62, .66], grijs), dag)
        .map((v, i) => v + schemer * [.2, .07, .03][i] * (1 - grijs));
      nu = { ms, zon, maan, fase, wolk, grijs, dag, direct, warm, amb, kleur, lucht, maanlicht, opMaan };
      return nu;
    }

    function hudBij() {
      const d = new Date(nu.ms), uu = t => (t == null ? '-' : new Date(t).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }));
      const dk = d.toDateString();
      if (dk !== dagSleutel) { dagSleutel = dk; zt = zonTijden(nu.ms); mt = maanTijden(nu.ms); }
      const temp = weer.temp != null ? weer.temp : energie && energie.temp;
      const k = uu(nu.ms) + dk + JSON.stringify(weer) + temp + Math.round(nu.zon.alt);
      if (k === hud) return; hud = k;
      tijdB.textContent = uu(nu.ms);
      tijdS.textContent = d.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
      weerB.textContent = temp == null ? '' : Number(temp).toFixed(1).replace('.', ',').replace('-', '\u2212') + '°';
      weerS.textContent = weer.onbekend ? 'Weer niet bekend' : weerTekst(weer);
      voet.zon.innerHTML = 'Zon<b>' + uu(zt.op) + ' tot ' + uu(zt.onder) + '</b>';
      voet.maan.innerHTML = 'Maan ' + (mt.op == null ? '' : 'op ' + uu(mt.op)) + '<b>' + nu.fase.naam + '<i>, ' + Math.round(nu.fase.deel * 100) + '%</i></b>';
      voet.maan.style.textAlign = 'center';
      voet.wind.style.textAlign = 'right';
      voet.wind.innerHTML = weer.onbekend ? '' : 'Wind<b><svg viewBox="0 0 24 24" style="transform:rotate(' + Math.round(weer.richting + 180)
        + 'deg)"><path d="M12 2l6 9h-4v11h-4V11H6z" fill="#fff"/></svg>' + streek(weer.richting) + ' ' + bft(weer.wind) + ' Bft</b>';
    }

    // ---------- tekenlaag ----------
    const koepel = () => { const c = naar(MIDDEN); return { c, r: Math.min(W * .44, HH * .355) }; };
    const opKoepel = (s, K) => { const r = K.r * (1 - klem(s.alt, 0, 90) / 90 * .85); return [K.c[0] + Math.sin(s.az * RAD) * r, K.c[1] - Math.cos(s.az * RAD) * r]; };
    function baan(plek, K, kleur) {
      const a = new Date(nu.ms); a.setHours(0, 0, 0, 0); let open = false; x.beginPath();
      for (let i = 0; i <= 96; i++) { const s = stand(+a + i * 900000, plek);
        if (s.alt < -.8) { open = false; continue; } const p = opKoepel(s, K); open ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); open = true; }
      x.strokeStyle = kleur; x.lineWidth = 2; x.setLineDash([2, 7]); x.lineCap = 'round'; x.stroke(); x.setLineDash([]);
    }
    function gloed(p, r, stops) { const g = x.createRadialGradient(p[0], p[1], 0, p[0], p[1], r); stops.forEach(s => g.addColorStop(s[0], s[1])); x.fillStyle = g; x.beginPath(); x.arc(p[0], p[1], r, 0, 7); x.fill(); }
    function hemel() {
      const K = koepel(), m = Math.min(W, HH);
      x.strokeStyle = 'rgba(255,255,255,.28)'; x.lineWidth = 1.2; x.beginPath(); x.arc(K.c[0], K.c[1], K.r, 0, 7); x.stroke();
      x.fillStyle = 'rgba(255,255,255,.8)'; x.font = '600 ' + Math.max(12, m * .024) + 'px "Segoe UI",Roboto,Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      [['N', 0], ['O', 90], ['Z', 180], ['W', 270]].forEach(([l, a]) => { const r = K.r + m * .024; x.fillText(l, K.c[0] + Math.sin(a * RAD) * r, K.c[1] - Math.cos(a * RAD) * r); });
      baan(zonPlek, K, 'rgba(255,214,110,.75)');
      if (nu.dag < .6) baan(maanPlek, K, 'rgba(200,218,255,.5)');
      if (nu.maan.alt > -.5) {
        const p = opKoepel(nu.maan, K), r = m * .03, zicht = (1 - nu.grijs * .6) * (nu.dag > .6 ? .55 : 1);
        x.globalAlpha = zicht; gloed(p, r * 4, [[0, 'rgba(190,212,255,' + .5 * nu.fase.deel * (1 - nu.dag * .8) + ')'], [1, 'rgba(190,212,255,0)']]);
        x.fillStyle = 'rgba(52,60,78,.95)'; x.beginPath(); x.arc(p[0], p[1], r, 0, 7); x.fill();
        const f = nu.fase.fase, was = f < .5, q = Math.cos(f * 2 * Math.PI);        // wassend: rechts verlicht
        x.save(); x.translate(p[0], p[1]); if (!was) x.scale(-1, 1);
        x.fillStyle = '#f1f0e6'; x.beginPath(); x.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
        x.ellipse(0, 0, Math.abs(q) * r, r, 0, Math.PI / 2, -Math.PI / 2, q > 0); x.fill(); x.clip();
        x.fillStyle = 'rgba(150,152,150,.45)'; [[.3, -.35, .2], [.5, .2, .25], [-.2, .4, .22], [-.35, -.2, .28], [.1, .05, .12]].forEach(k => { x.beginPath(); x.arc(k[0] * r, k[1] * r, k[2] * r, 0, 7); x.fill(); });
        x.restore(); x.globalAlpha = 1;
      }
      if (nu.zon.alt > -.8) {
        const p = opKoepel(nu.zon, K), r = m * .034, z = 1 - nu.grijs * .82, puls = 1 + Math.sin(T * .8) * .03;
        const kl = meng([255, 236, 170], [255, 150, 60], nu.warm).map(Math.round).join(',');
        x.globalCompositeOperation = 'lighter';
        gloed(p, r * 7 * puls, [[0, 'rgba(' + kl + ',' + .62 * z + ')'], [.25, 'rgba(' + kl + ',' + .2 * z + ')'], [1, 'rgba(' + kl + ',0)']]);
        x.strokeStyle = 'rgba(' + kl + ',' + .35 * z + ')'; x.lineWidth = r * .1;
        for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + T * .04, l = r * (i % 2 ? 1.9 : 2.5) * puls; x.beginPath(); x.moveTo(p[0] + Math.cos(a) * r * 1.3, p[1] + Math.sin(a) * r * 1.3); x.lineTo(p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l); x.stroke(); }
        x.globalCompositeOperation = 'source-over';
        x.globalAlpha = .35 + .65 * z; gloed(p, r, [[0, '#fffdf2'], [.7, 'rgb(' + kl + ')'], [1, 'rgba(' + kl + ',.85)']]); x.globalAlpha = 1;
      }
    }
    function neerslag(dt) {
      const wr = [-Math.sin(weer.richting * RAD), Math.cos(weer.richting * RAD)], opp = W * HH / 614400;
      const wil = { r: Math.round((weer.regen > 0 ? 70 + Math.min(weer.regen, 14) * 34 : 0) * Math.min(1.5, opp)),
        s: Math.round((weer.sneeuw > 0 ? 130 + Math.min(weer.sneeuw, 5) * 70 : 0) * Math.min(1.5, opp)),
        w: Math.round(klem((weer.wind - 1.5) * 2.6, 0, 42)), b: Math.round(klem((weer.wind - 5) * 2.2, 0, 26)) };
      const tel = { r: 0, s: 0, w: 0, b: 0 };
      for (let i = deel.length - 1; i >= 0; i--) { const d = deel[i]; if (++tel[d.k] > wil[d.k]) deel.splice(i, 1); }
      for (const k in wil) for (let i = tel[k]; i < wil[k]; i++) deel.push({ k, z: Math.random(), x: Math.random() * W, y: Math.random() * HH, l: Math.random(), f: Math.random() * 7, h: [] });
      const cx = W / 2, cy = HH / 2, helder = .35 + .65 * nu.dag;
      x.lineCap = 'round'; x.strokeStyle = 'rgba(205,222,245,' + (.5 * helder) + ')'; x.lineWidth = 1.3; x.beginPath();
      const plek = (d, z) => [cx + (d.x - cx) * (1 + z * .9) - wr[0] * z * weer.wind * 9, cy + (d.y - cy) * (1 + z * .9) - wr[1] * z * weer.wind * 9];
      for (const d of deel) if (d.k === 'r') {                      // van bovenaf: druppels vallen van de camera weg
        d.z -= dt * 2.3; if (d.z < 0) { d.z += 1; d.x = Math.random() * W; d.y = Math.random() * HH; }
        const a = plek(d, d.z), b = plek(d, d.z + .07); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]);
      }
      x.stroke();
      x.fillStyle = 'rgba(255,255,255,' + (.35 + .6 * nu.dag) + ')'; x.beginPath();
      for (const d of deel) if (d.k === 's') {
        d.z -= dt * .28; if (d.z < 0) { d.z += 1; d.x = Math.random() * W; d.y = Math.random() * HH; }
        const p = plek(d, d.z), r = 1 + d.z * 2.6 + d.l; const px = p[0] + Math.sin(T + d.f) * 7; x.moveTo(px + r, p[1]); x.arc(px, p[1], r, 0, 7);
      }
      x.fill();
      for (const d of deel) if (d.k === 'w' || d.k === 'b') {        // windvegen en blaadjes
        d.f += dt * (d.k === 'b' ? 5 : 1); d.l += dt * (.25 + weer.wind * .02);
        const v = (18 + weer.wind * 17) * (.7 + .5 * Math.sin(d.f * .7) ** 2), sl = Math.sin(d.f * 1.4 + d.y * .01) * v * .28;
        d.x += (wr[0] * v - wr[1] * sl) * dt; d.y += (wr[1] * v + wr[0] * sl) * dt;
        if (d.l > 1 || d.x < -60 || d.y < -60 || d.x > W + 60 || d.y > HH + 60) { d.l = 0; d.x = Math.random() * W; d.y = Math.random() * HH; d.h = []; }
        const al = Math.sin(Math.PI * klem(d.l, 0, 1));
        if (d.k === 'w') {
          d.h.push([d.x, d.y]); while (d.h.length > 16 || (d.h.length > 3 && Math.hypot(d.h[0][0] - d.x, d.h[0][1] - d.y) > 60 + weer.wind * 5)) d.h.shift(); if (d.h.length < 3) continue;
          x.strokeStyle = 'rgba(255,255,255,' + al * (.16 + weer.wind * .012) * (.5 + .5 * nu.dag) + ')'; x.lineWidth = 1.6; x.beginPath(); d.h.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.stroke();
        } else {
          x.save(); x.translate(d.x, d.y); x.rotate(d.f); x.globalAlpha = al * (.35 + .65 * nu.dag); x.fillStyle = ['#b5713a', '#c99a4b', '#8d5a34', '#d9a7b4'][Math.floor(d.y) & 3];
          x.beginPath(); x.ellipse(0, 0, 4.2, 1 + 1.4 * Math.abs(Math.sin(d.f * 1.3)), 0, 0, 7); x.fill(); x.restore();
        }
      }
    }
    function stroom() {
      const d = energie; if (!d) return;
      const { z, b, g, tot, a, alfen, MIN, kw } = rekenEnergie(d);
      const L = { zon: ['Zon', kw(z), z, 1, '#ffd84a'], batterij: ['Batterij' + (d.soc == null ? '' : ' ' + Math.round(d.soc) + '%'), Math.abs(b) < MIN ? 'rust' : (b > 0 ? 'levert ' : 'laadt ') + kw(b), Math.abs(b), b > 0, b > 0 ? '#ffb454' : '#6aa8ff'],
        net: [g > MIN ? 'Verkopen' : 'Net', kw(g), Math.abs(g), g < 0, g < 0 ? '#ff8f5a' : '#5fd17a'],
        auto: ['Niro' + (d.niro == null ? '' : ' ' + Math.round(d.niro) + '%'), alfen ? 'bij Alfen' : a >= MIN ? 'laadt ' + kw(a) : d.niroStatus && d.niroStatus.rijdt ? 'rijdt' : 'laadt niet', a, 0, '#7ee0c0'],
        huis: ['Huis', kw(Math.max(0, tot - a)), 0, 0, '#fff'] };
      const fs = Math.max(12, Math.min(W, HH) * .026), H = naar(PUNT.huis);
      for (const k in L) { const [naam, waarde, w, in_, kl] = L[k], p = naar(PUNT[k]), q = naar(LABEL[k]);
        if (w >= MIN) {
          x.strokeStyle = kl; x.lineCap = 'round'; x.globalAlpha = .3; x.lineWidth = 5; x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(H[0], H[1]); x.stroke();
          const van = in_ ? p : H, tot2 = in_ ? H : p, len = Math.hypot(p[0] - H[0], p[1] - H[1]), n = Math.max(2, Math.round(len / 20)); x.globalAlpha = 1; x.fillStyle = kl;
          for (let i = 0; i < n; i++) { const f = (i / n + T * (.25 + Math.min(1, w / 8000) * .7)) % 1; x.beginPath(); x.arc(van[0] + (tot2[0] - van[0]) * f, van[1] + (tot2[1] - van[1]) * f, 2.6 + Math.min(1, w / 8000) * 2, 0, 7); x.fill(); }
        }
        x.globalAlpha = .6; x.strokeStyle = '#fff'; x.lineWidth = 1; x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.stroke(); x.globalAlpha = 1;
        x.font = '700 ' + fs + 'px "Segoe UI",Roboto,Arial,sans-serif'; const b2 = x.measureText(waarde).width; x.font = fs * .82 + 'px "Segoe UI",Roboto,Arial,sans-serif'; const bw = Math.max(b2, x.measureText(naam).width) + fs * 1.1, bh = fs * 2.5;
        const X = klem(q[0] - bw / 2, 6, W - bw - 6), Y = q[1] - bh / 2, r = fs * .55;
        x.fillStyle = 'rgba(10,16,26,.74)'; x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + bw, Y, X + bw, Y + bh, r); x.arcTo(X + bw, Y + bh, X, Y + bh, r); x.arcTo(X, Y + bh, X, Y, r); x.arcTo(X, Y, X + bw, Y, r); x.fill();
        x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(255,255,255,.82)'; x.fillText(naam, X + bw / 2, Y + fs * .72);
        x.font = '700 ' + fs + 'px "Segoe UI",Roboto,Arial,sans-serif'; x.fillStyle = w >= MIN ? kl : '#fff'; x.fillText(waarde, X + bw / 2, Y + fs * 1.72);
      }
    }

    function beeldje(dt) {
      if (W !== el.clientWidth || HH !== el.clientHeight) maat();
      if (!W || !HH) return;
      if (!nu || nu.ms !== tijd || tijd == null) rekenLicht();
      hudBij();
      const wr = [-Math.sin(weer.richting * RAD), Math.cos(weer.richting * RAD)];
      const vaart = dt * (.0025 + weer.wind * .0011); drift = [drift[0] + wr[0] * vaart, drift[1] + wr[1] * vaart];
      if (weer.code >= 95 && Math.random() < dt * .12) flits = 1;
      flits = Math.max(0, flits - dt * 3.2);
      const u = new Date(nu.ms).getHours() + new Date(nu.ms).getMinutes() / 60, donker = 1 - zacht(-4, 3, nu.zon.alt - nu.grijs * 3);
      const wakker = u >= 6.5 && u < 23.5 ? 1 : .14;
      if (P) {
        const s = nu.opMaan ? nu.maan : nu.zon; P.schaduw(s.az, s.alt);
        P.teken({ uit: kijk, t: T % 3600, wolk: nu.wolk, nat: weer.regen > 0 ? klem(.45 + weer.regen * .15, 0, 1) : 0, regen: klem(weer.regen / 4, 0, 1) * (weer.regen > 0 ? 1 : 0) + (weer.regen > 0 ? .25 : 0),
          sneeuw: weer.sneeuw > 0 ? klem(.55 + weer.sneeuw * .15, 0, 1) : 0, mist: weer.code === 45 || weer.code === 48 ? 1 : 0, wind: klem(weer.wind / 14, 0, 1.3), flits: flits * (.6 + .4 * Math.sin(T * 60)),
          huis: donker * wakker, lamp: donker, wr, drift, amb: nu.amb, zon: nu.kleur, lucht: nu.lucht });
      } else if (foto) foto.style.filter = 'brightness(' + (.25 + .75 * nu.dag * (1 - nu.grijs * .25)).toFixed(2) + ') saturate(' + (.5 + .5 * nu.dag * (1 - nu.grijs * .4)).toFixed(2) + ')';
      x.setTransform(schaal, 0, 0, schaal, 0, 0); x.clearRect(0, 0, W, HH);
      hemel(); neerslag(dt); if (opties.energie !== false) stroom();
    }
    function lus(ms) {
      if (!aan) return; raf = requestAnimationFrame(lus);
      if (ms - vorige < 1000 / opties.fps - 4) return;
      const dt = Math.min(.12, (ms - vorige) / 1000 || .04); vorige = ms; T += dt; laatst = Date.now();
      try { beeldje(dt); } catch (e) { api.stop(); throw e; }
      // langzaam apparaat: stap voor stap grover tekenen
      traag.push(dt); if (traag.length >= 40) { const g = traag.slice(8).reduce((a, b) => a + b, 0) / 32; traag = []; if (g > .07 && kwal > .4) { kwal *= .75; maat(); } }
    }

    const klaar = Promise.all([beeld(BEELD.foto), beeld(BEELD.hoogte), beeld(BEELD.licht)]).then(b => {
      foto = b[0]; foto.className = 'lf-foto'; foto.alt = '';
      try { P = schilder(cv, b[0], b[1], b[2]); } catch (e) { P = null; console.warn('Luchtfoto zonder WebGL:', e.message); }
      const zonder = () => { P = null; cv.style.display = 'none'; el.prepend(foto); };
      if (!P) zonder(); else cv.addEventListener('webglcontextlost', zonder);
      maat();
    });
    const api = {
      el, klaar, get nu() { return nu; }, get gl() { return !!P; },
      start() { if (aan) return; aan = true; vorige = performance.now(); traag = []; raf = requestAnimationFrame(lus); },
      stop() { aan = false; cancelAnimationFrame(raf); },
      stap(dt) { T += dt; beeldje(dt); },
      zet(o) { if ('tijd' in o) tijd = o.tijd; if ('energie' in o) energie = o.energie; if (o.weer) weer = Object.assign({}, HELDER, o.weer, { onbekend: !!o.weer.onbekend }); if ('schuif' in o) { opties.schuif = o.schuif; maat(); } nu = null; },
      weg() { api.stop(); el.remove(); }
    };
    return api;
  }

  // weer elke 15 minuten; na 90 minuten zonder antwoord tonen we het niet meer als actueel
  function weerLus(fn) {
    let op = 0;
    const doe = async () => {
      let straks = 900000;
      try { const w = await haalWeer(); op = Date.now(); fn(w); } catch (e) {
        straks = 120000;                   // mislukt: over 2 minuten opnieuw
        if (op && Date.now() - op > 5400000) { op = 0; fn(HELDER); }
      }
      setTimeout(doe, straks);
    };
    doe();
  }
  return { maak, haalWeer, weerLus, stand, zonPlek, maanPlek, maanFase, zonTijden, maanTijden, weerTekst, bft, streek, rekenEnergie, HELDER };
})();
