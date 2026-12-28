/* 전투 화면. 계산은 sim.js 가 하고 여기서는 그리기만 한다. */
const BATTLE = (() => {
  const { W, H, DT } = SIM;
  /* 폭발 색: 무기의 효과를 보고 고른다 */
  const HUE = { blast: '#ff9a3d', root: '#9c7448', ram: '#e8d9b0' }, boomC = c => typeof c === 'string' ? HUE[c] || '#ffd27a' : c.hit.burn ? '#d7d65a' : c.hit.zone ? '#8fae4a' : c.hit.shred ? '#c3e04f' : c.hit.slow ? '#f2a7c0' : c.hit.stun ? '#8d78ff' : '#ffb347';
  /* 칠하는 순서: 개체(q.lk 의 id) 다음 종(q.look) 다음 아미. 무늬와 장식은 개체에게만 있다 */
  function lookOf(a, q, id) { const s = (q && q.look) || {}, i = id != null && q.lk && q.lk[id] || {}, c = v => Number.isInteger(v) && LOOK.colors[v] || null; return { main: c(i.m) || c(s.m) || c(a.pm), accent: c(i.a) || c(s.a) || c(a.pa), p: i.p || s.p, c: c(i.c) || c(s.c), h: i.h || s.h, b: i.b || s.b }; }
  const nameOf = q => q.nm || BUILD.def(q.u).name;
  /* 땅 그림 한 장: 배치 화면과 전투 화면이 같이 쓴다. s: 판 1칸의 화소 수 */
  function ground(field, s) {
    const c = document.createElement('canvas'); c.width = Math.round(W * s); c.height = Math.round(H * s); const q = c.getContext('2d'); q.scale(s, s); q.fillStyle = '#d9c190'; q.fillRect(0, 0, W, H);
    const R = SIM.rng(field * 77 + 5); for (let i = 0; i < 60; i++) { q.fillStyle = ['#e4d0a2', '#cfb681', '#d2ba87'][i % 3]; q.beginPath(); q.ellipse(R() * W, R() * H, 3 + R() * 14, 2 + R() * 7, 0, 0, 7); q.fill(); }
    for (let i = 0; i < 28; i++) { const x = R() * W, y = R() * H, z = .8 + R() * 1.6; q.fillStyle = '#a98f62'; q.beginPath(); q.ellipse(x + z * .3, y + z * .3, z * 1.1, z * .7, 0, 0, 7); q.fill(); q.fillStyle = '#c4ab7d'; q.beginPath(); q.ellipse(x, y, z, z * .7, 0, 0, 7); q.fill(); }
    q.strokeStyle = 'rgba(80,52,30,.22)'; q.lineWidth = .5; q.setLineDash([2.5, 2.5]); q.beginPath(); q.moveTo(0, H / 2); q.lineTo(W, H / 2); q.stroke(); q.setLineDash([]);
    q.setTransform(1, 0, 0, 1, 0, 0); FIELD.paint(q, FIELDS[field], x => x * s, y => y * s, s, s); return c;
  }
  /* arms: 두 아미(내 아미가 아래쪽). me: 내 아미가 몇 번째인가. first: 선공인 쪽 */
  function start(root, arms, me, seed, field, first, done, show) {
    const S = SIM.create(arms, seed, true, field, first, show), cv = document.createElement('canvas'), g = cv.getContext('2d'); let k = 1, dpr = 1, raf = 0, dead = false;
    const stage = root.querySelector('.stage'); stage.prepend(cv);
    // 카메라: cam 은 화면 가운데에 놓이는 판 위의 점, k 는 1칸의 화소 수. auto 면 싸우는 곳을 따라간다
    const cam = { x: W / 2, y: H / 2, auto: true }; let cw = 1, ch = 1, kFit = 1, kMax = 3, gs = 1;
    const VX = x => ((me === 0 ? x : W - x) - cam.x) * k + cw / 2, VY = y => ((me === 0 ? y : H - y) - cam.y) * k + ch / 2;
    let land, still = false, selT = null;
    function size() { still = false;
      const r = stage.getBoundingClientRect(), k0 = k / kFit; dpr = Math.min(2, devicePixelRatio || 1); cw = Math.max(50, r.width); ch = Math.max(50, r.height); cv.width = cw * dpr; cv.height = ch * dpr; cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
      kFit = Math.min(cw / W, ch / H); kMax = Math.max(kFit * 1.9, 4.4); k = Math.max(kFit, Math.min(kMax, k0 * kFit)); gs = Math.min(kMax * dpr, 7); land = ground(field, gs); clamp();
    }
    // 판 밖이 보이지 않게 카메라를 붙든다. 판이 화면보다 작으면 가운데에 둔다
    function clamp() { const hx = cw / 2 / k, hy = ch / 2 / k; cam.x = hx * 2 >= W ? W / 2 : Math.min(W - hx, Math.max(hx, cam.x)); cam.y = hy * 2 >= H ? H / 2 : Math.min(H - hy, Math.max(hy, cam.y)); }
    size(); k = kFit; clamp();
    /* 싸우는 유닛들의 가운데와 퍼진 정도로 볼 곳을 정하고 천천히 따라간다 */
    function follow(dt) {
      if (!cam.auto) return; let n = 0, x = 0, y = 0, xx = 0, yy = 0; for (const e of S.m) if (!e.dead && !e.off) { const w = e.act > 0 || e.hurt < 2 ? 1 : S.t < 4 ? .3 : .02, q = me === 0 ? e : { x: W - e.x, y: H - e.y }; n += w; x += q.x * w; y += q.y * w; xx += q.x * q.x * w; yy += q.y * q.y * w; }
      if (!n) return; x /= n; y /= n; const sx = Math.sqrt(Math.max(0, xx / n - x * x)), sy = Math.sqrt(Math.max(0, yy / n - y * y)); const z = S.over ? kFit : Math.max(kFit, Math.min(kMax, cw / (sx * 3.4 + 34), ch / (sy * 3.4 + 50))), a = 1 - Math.exp(-dt * 1.3); k += (z - k) * a; cam.x += (x - cam.x) * a; cam.y += (y - cam.y) * a; clamp();
    } const ro = new ResizeObserver(() => { if (cv.width === Math.trunc(Math.max(50, stage.getBoundingClientRect().width) * dpr) && cv.height === Math.trunc(Math.max(50, stage.getBoundingClientRect().height) * dpr)) return; size(); draw(1); }); ro.observe(stage); // 주소창이 접히거나 펴질 때 화면이 한 번 비지 않게 바로 다시 그린다
    let acc = 0, last = 0, speed = 1, paused = false, sel = null, fx = [], decal = [], zones = [], noted = {}, snaps = [], evi = 0;
    const call = root.querySelector('.call'), info = root.querySelector('.info'), tug = root.querySelectorAll('.tug i'), clock = root.querySelector('.clock'), now = root.querySelectorAll('.now span');
    const note = (m, t) => { const k = m.side + '/' + m.si + t; if (noted[k]) return; noted[k] = 1; say((m.side === me ? '내 ' : '상대 ') + nameOf(m.q) + ' ' + t, m.side === me); };
  const say = (t, good) => { const d = document.createElement('div'); d.textContent = t; d.className = good ? 'f' : 'b'; call.append(d); while (call.children.length > 3) call.firstChild.remove(); setTimeout(() => d.remove(), 1900 / Math.min(speed, 2)); };
    function events() {
      for (; evi < S.ev.length; evi++) {
        const e = S.ev[evi], a = S.m[e.a], b = S.m[e.b];
        if (e.k === 'miss' || e.k === 'bounce') { const m = S.m[e.id]; if (S.t - (m.tx || -9) > .5) { m.tx = S.t; fx.push({ k: 'txt', x: m.x, y: m.y, t: e.k === 'miss' ? TEXT.dice.miss : TEXT.dice.bounce, c: e.k === 'miss' ? '#fff' : '#ffd054', l: .7, z: .7 }); } continue; }
        if (e.k === 'flee') { say(e.side === me ? '퇴각' : '상대 퇴각', false); continue; } if (e.k === 'out') { fx.push({ k: 'ring', x: S.m[e.id].x, y: S.m[e.id].y, r: 4, l: .4, z: .4, c: '#fff1c4' }); continue; }
        if (e.k === 'hit') { const w = e.w; if (w.line || w.chain) continue; if (w.cone) fx.push({ k: 'flame', a, x: b.x, y: b.y, r: w.rg, c: w.pure ? '#ff8a3a' : w.hit.burn ? '#c3e04f' : '#fff1c4', l: .3, z: .3 }); else if (w.ramp) fx.push({ k: 'ray', a, b, w: 1 + Math.min(4, e.g.rk * .3), l: .3, z: .3 }); else if (w.rg > 12) fx.push({ k: 'shot', a, x: b.x, y: b.y, l: .13, z: .13, c: w.hit.stun ? '#c9c2ff' : w.hit.burn ? '#d9ef8a' : w.hit.root ? '#ffffff' : { hum: '#fff2b8', bug: '#f7e6bd', pla: '#f5f0c0' }[a.u.f], w: w.dm > 26 ? 2.6 : 1.3 }); else fx.push({ k: 'cut', x: b.x, y: b.y, l: .16, z: .16, s: a.u.big ? 3.6 : 2 }); }
        else if (e.k === 'lob') fx.push({ k: 'lob', a, x0: a.x, y0: a.y, x: e.x, y: e.y, l: e.d, z: e.d, c: boomC(e.w) });
        else if (e.k === 'boom') fx.push({ k: 'boom', x: e.x, y: e.y, r: e.r, l: .35, z: .35, c: boomC(e.c) });
        else if (e.k === 'heal') fx.push({ k: 'heal', a, b, l: .3, z: .3 });
        else if (e.k === 'bolt') fx.push({ k: 'bolt', p: e.p, l: .22, z: .22 });
      else if (e.k === 'beam') fx.push({ k: 'beam', a, x: e.x, y: e.y, l: .55, z: .55 });
      else if (e.k === 'hook') fx.push({ k: 'rope', a, x: e.x, y: e.y, l: .4, z: .4 });
      else if (e.k === 'roar') fx.push({ k: 'ring', x: e.x, y: e.y, r: e.r, l: .6, z: .6, c: '#fff1c4' });
      else if (e.k === 'gulp') fx.push({ k: 'ring', x: e.x, y: e.y, r: 5, l: .35, z: .35, c: '#ff8aa0' });
      else if (e.k === 'tide') say((e.side === me ? '내 ' : '상대 ') + nameOf(S.sq[e.side][e.si].q) + ' 다시 몰려옴', e.side === me);
      else if (e.k === 'raise') { const m = S.m[e.id], i = decal.indexOf(m); if (i >= 0) decal.splice(i, 1); fx.push({ k: 'ring', x: m.x, y: m.y, r: 5, l: .6, z: .6, c: '#a5e07c' }); }
      else if (e.k === 'dig') { fx.push({ k: 'boom', x: e.x, y: e.y, r: 9, l: .5, z: .5, c: '#a98f62' }); const m = S.m[e.id]; if (!m.sum) note(m, '땅에서 솟음'); }
      else if (e.k === 'zone') zones.push({ x: e.x, y: e.y, r: e.r, end: S.t + e.d, side: e.side });
      else if (e.k === 'wipe') { if (show || S.sq[e.side][e.si].q.ids && S.sq[e.side][e.si].n < 3) continue; const q = S.sq[e.side][e.si]; if (q.cost >= 90) say((e.side === me ? '내 ' : '상대 ') + nameOf(q.q) + (q.n > 1 ? ' 전멸' : ' 쓰러짐'), e.side !== me); }
      else if (e.k === 'blink') fx.push({ k: 'boom', x: e.x, y: e.y, r: 4, l: .3, z: .3, c: '#c9c2ff' });
        else if (e.k === 'charm') { const m = S.m[e.id]; fx.push({ k: 'heal', a: S.m[e.a], b: m, c: '#ff7ac8', l: .5, z: .5 }); if (m.pts > 25 && !show) say((m.side === me ? '내 ' : '상대 ') + nameOf(m.q) + ' 조종당함', m.side !== me); }
        else if (e.k === 'die') { const m = S.m[e.id]; if (m.wl && !m.sum) say((m.side === me ? '내 ' : '상대 ') + '워로드 쓰러짐', m.side !== me); else if (m.side === me && !m.sum && m.q.tags && m.q.tags[m.man]) say(m.q.tags[m.man] + ' 쓰러짐', false); decal.push(m); if (decal.length > 140) decal.shift(); fx.push({ k: 'fall', m, l: .4, z: .4 }); }
        else if (e.k === 'revive') note(S.m[e.id], '뒤집혀 다시 일어섬');
      }
    }
    function sprite(e, x, y, al, rot) {
      const u = e.q.u, base = 38 / 3.9 * (kMax * .8), z = k / (kMax * .8); // 그림은 한 크기로 만들어 두고 배율만 바꾼다
      const s = ART.sprite(u, lookOf(arms[e.side], e.q, e.man), Math.max(8, Math.round(base * dpr / 2) * 2), e.side === me ? '#ffd95e' : '#ff5a43'); const fx_ = me === 0 ? e.fx : -e.fx;
      g.globalAlpha = al; const c = rot ? Math.cos(rot) : 1, n = rot ? Math.sin(rot) * fx_ : 0; g.setTransform(c * fx_ * z, n * fx_ * z, -n * z, c * z, x * dpr, y * dpr); g.drawImage(s.cut, -s.cx, -s.cy); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; return s.top / dpr * z;
    }
    /* 계급은 받침 앞에 갈매기로, 전쟁영웅은 별로 붙는다 */
    function mark(x, y, [n, hero]) { const z = Math.min(2.2, Math.max(1.1, k * .34)), w = (n + (hero ? 1 : 0)) * 4.4 * z; let q = x - w / 2 + 2.2 * z; y += 2.6 * z; for (const [c, l] of [['#231a24', 3.4], ['#ffd95e', 1.5]]) { g.strokeStyle = g.fillStyle = c; g.lineWidth = l * z * .8; let p = q; g.lineCap = g.lineJoin = 'round'; for (let i = 0; i < n; i++, p += 4.4 * z) { g.beginPath(); g.moveTo(p - 1.6 * z, y + z); g.lineTo(p, y - .8 * z); g.lineTo(p + 1.6 * z, y + z); g.stroke(); } if (hero) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * .6283 - 1.571, r = (i % 2 ? 1 : 2.3) * z; g.lineTo(p + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.lineWidth = c === '#231a24' ? 2 * z : .1; g.stroke(); g.fill(); } } }
    function draw(al) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0d3236'; g.fillRect(0, 0, cv.width, cv.height); { const z = k * dpr / gs, x = (cw / 2 - cam.x * k) * dpr, y = (ch / 2 - cam.y * k) * dpr; g.setTransform(z, 0, 0, z, x, y); g.drawImage(land, 0, 0); } g.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const m of decal) { g.fillStyle = { mil: 'rgba(110,60,50,.3)', psy: 'rgba(90,80,150,.28)', mon: 'rgba(130,35,60,.32)', pla: 'rgba(70,110,50,.3)' }[m.u.f]; g.beginPath(); g.ellipse(VX(m.x), VY(m.y), m.st.sz * k * .8, m.st.sz * k * .45, 0, 0, 7); g.fill(); }
      const vx = cw / 2 / k + 12, vy = ch / 2 / k + 16, L = S.m.filter(e => !e.dead && !e.off && Math.abs((me === 0 ? e.x : W - e.x) - cam.x) < vx && Math.abs((me === 0 ? e.y : H - e.y) - cam.y) < vy).sort((a, b) => (!!a.u.fly - !!b.u.fly) * 999 + (a.y - b.y) * (me === 0 ? 1 : -1));
      const pos = e => [VX(e.px + (e.x - e.px) * al), VY(e.py + (e.y - e.py) * al)];
      zones = zones.filter(z => z.end > S.t); for (const z of zones) { g.fillStyle = z.side === me ? 'rgba(72,120,48,.34)' : 'rgba(120,70,40,.36)'; g.beginPath(); g.ellipse(VX(z.x), VY(z.y), z.r * k, z.r * k * .8, 0, 0, 7); g.fill(); g.strokeStyle = z.side === me ? '#5d8a3a' : '#a8492f'; g.lineWidth = 1.5; for (let i = 0; i < 7; i++) { const a = i * .9 + z.x, q = z.r * k * (.35 + (i % 3) * .25), x = VX(z.x) + Math.cos(a) * q, y = VY(z.y) + Math.sin(a) * q * .8; g.beginPath(); g.moveTo(x - 3, y + 2); g.lineTo(x, y - 5); g.lineTo(x + 3, y + 2); g.stroke(); } }
    for (const e of L) if (e.u.au.length && e.u.n < 4 && !e.sum) { const a = e.u.au[0], [x, y] = pos(e); g.strokeStyle = e.side === me ? 'rgba(255,248,215,.5)' : 'rgba(200,60,50,.42)'; g.lineWidth = 1.3; g.setLineDash([4, 5]); g.beginPath(); g.ellipse(x, y, a.r * k, a.r * k, 0, 0, 7); g.stroke(); g.setLineDash([]); }
      for (const e of L) { // 받침
        const [x, y] = pos(e), r = Math.max(1.9, e.st.sz * .95) * k; g.fillStyle = 'rgba(50,30,25,.35)'; g.beginPath(); g.ellipse(x + r * .15, y + r * .16, r * 1.08, r * .58, 0, 0, 7); g.fill();
        g.fillStyle = e.side === me ? '#ffd054' : '#e8503c'; g.beginPath(); g.ellipse(x, y, r, r * .52, 0, 0, 7); g.fill(); g.fillStyle = '#4b3a3a'; g.beginPath(); g.ellipse(x, y, r * .76, r * .38, 0, 0, 7); g.fill();
        if (sel && e.side === sel[0] && e.si === sel[1]) { g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.ellipse(x, y, r * 1.35, r * .75, 0, 0, 7); g.stroke(); }
      }
      const t = S.t, tags = [];
      for (const e of L) {
        let [x, y] = pos(e); const mv = Math.abs(e.x - e.px) + Math.abs(e.y - e.py) > .15; const bob = mv ? Math.abs(Math.sin(t * 9 + e.id)) * k * .7 : 0;
        if (e.act > 0 && e.st.rg < 12 && e.tg) { const d = Math.hypot(e.tg.x - e.x, e.tg.y - e.y) || 1, q = Math.sin(e.act / .22 * 3.1) * k * 1.6 * (me === 0 ? 1 : -1); x += (e.tg.x - e.x) / d * q; y += (e.tg.y - e.y) / d * q; }
        if (e.lp > 0) y -= Math.sin(Math.min(1, e.lp * 2) * 3.1) * k * 5;
        if (e.u.fly) y -= k * (3.4 + Math.sin(t * 3 + e.id) * .5);
      const top = sprite(e, x, y - bob, e.hid ? (e.side === me ? .5 : .28) : e.u.taunt ? .7 : 1, mv ? Math.sin(t * 9 + e.id) * .06 : 0);
        if (e.sh > 6) { g.strokeStyle = 'rgba(150,245,240,.8)'; g.lineWidth = 1.3; g.beginPath(); g.ellipse(x, y - top * .45, Math.max(top * .42, e.st.sz * k * .9), top * .62, 0, 0, 7); g.stroke(); }
        if (e.dotT > 0) { g.fillStyle = '#c9d44a'; g.beginPath(); g.arc(x + k, y - top - 2, 2.2, 0, 7); g.fill(); }
        if (e.cf > 0) { g.fillStyle = '#ff7ac8'; g.beginPath(); g.arc(x, y - top - 5, 3.4, 0, 7); g.fill(); g.strokeStyle = '#231a24'; g.lineWidth = 1; g.stroke(); }
      if (e.mk > 0) { g.strokeStyle = '#ff3b30'; g.lineWidth = 1.6; const q = Math.max(6, e.st.sz * k * .9); g.beginPath(); g.moveTo(x - q, y - top * .5); g.lineTo(x - q * .4, y - top * .5); g.moveTo(x + q * .4, y - top * .5); g.lineTo(x + q, y - top * .5); g.stroke(); }
      if (e.stun > 0 || e.rootT > 0) { g.fillStyle = e.stun > 0 ? '#fff27a' : '#7a5536'; for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; g.beginPath(); g.arc(x + Math.cos(a) * 6, y - (e.stun > 0 ? top + 3 : 0) + Math.sin(a) * 2.4, 1.9, 0, 7); g.fill(); } }
        if (e.st.sz > 3) { const w = Math.max(18, e.st.sz * k * 1.9), yy = y - top - 7; g.fillStyle = '#231a24'; g.fillRect(x - w / 2 - 1, yy - 1, w + 2, 5); g.fillStyle = e.side === me ? '#ffd054' : '#ff6a52'; g.fillRect(x - w / 2, yy, w * Math.max(0, e.hp / e.mhp), 3);
          if (e.u.big && !e.sum && (e.u.boss || k > kFit * 1.5)) tags.push([e, x, yy - 4]); }
        if (!e.sum && e.q.rk && e.q.rk[e.man]) mark(x, y, e.q.rk[e.man]); if (!e.sum && e.side === me && e.q.own && e.q.own[e.man] && !(tags.length && tags[tags.length - 1][0] === e)) tags.push([e, x, y - top - (e.st.sz > 3 ? 11 : 4)]);
      }
      // 이름표: 보스 먼저, 겹치면 엘리트는 생략
      const used = []; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#231a24'; g.lineJoin = 'round';
      for (const [e, x, y] of tags.sort((a, b) => !!b[0].u.boss - !!a[0].u.boss)) {
        g.font = '700 ' + (e.u.boss ? 14 : 13) + "px 'IBM Plex Sans KR',sans-serif"; const n = e.q.own && e.q.own[e.man] || nameOf(e.q), w = g.measureText(n).width / 2, tx = Math.min(cw - w - 2, Math.max(w + 2, x));
        if (!e.u.boss && used.some(r => Math.abs(r[0] - tx) < r[2] + w && Math.abs(r[1] - y) < 14)) continue;
        used.push([tx, y, w]); g.strokeText(n, tx, y); g.fillStyle = e.side === me ? '#ffe9a6' : '#ffc4b8'; g.fillText(n, tx, y);
      }
      for (const f of fx) {
        const p = 1 - f.l / f.z;
        if (f.k === 'shot') { const x0 = VX(f.a.x), y0 = VY(f.a.y) - 5 * k * .8, x1 = VX(f.x), y1 = VY(f.y) - 3 * k * .8; g.strokeStyle = f.c; g.globalAlpha = 1 - p * .6; g.lineWidth = f.w; g.beginPath(); g.moveTo(x0 + (x1 - x0) * p * .6, y0 + (y1 - y0) * p * .6); g.lineTo(x0 + (x1 - x0) * Math.min(1, p * .6 + .5), y0 + (y1 - y0) * Math.min(1, p * .6 + .5)); g.stroke(); g.globalAlpha = 1; }
        else if (f.k === 'flame') { const x0 = VX(f.a.x), y0 = VY(f.a.y) - 4 * k * .8, a = Math.atan2(VY(f.y) - y0, VX(f.x) - x0), q = f.r * k * (.55 + p * .5); g.globalAlpha = (1 - p) * .7; g.fillStyle = f.c; g.beginPath(); g.moveTo(x0, y0); g.arc(x0, y0, q, a - .45, a + .45); g.closePath(); g.fill(); g.globalAlpha = 1; }
      else if (f.k === 'ray') { g.globalAlpha = 1 - p; g.strokeStyle = '#b9fffb'; g.lineWidth = f.w; g.beginPath(); g.moveTo(VX(f.a.x), VY(f.a.y) - 5 * k); g.lineTo(VX(f.b.x), VY(f.b.y) - 3 * k); g.stroke(); g.globalAlpha = 1; }
      else if (f.k === 'bolt') { g.globalAlpha = 1 - p; g.strokeStyle = '#fff6a0'; g.lineWidth = 2.2; g.beginPath(); for (let i = 0; i < f.p.length; i += 2) { const x = VX(f.p[i]), y = VY(f.p[i + 1]) - 4 * k; if (i) { const u = VX(f.p[i - 2]), v = VY(f.p[i - 1]) - 4 * k; g.lineTo((u + x) / 2 + 4, (v + y) / 2 - 4); g.lineTo((u + x) / 2 - 3, (v + y) / 2 + 3); g.lineTo(x, y); } else g.moveTo(x, y); } g.stroke(); g.globalAlpha = 1; }
      else if (f.k === 'beam') { g.globalAlpha = 1 - p; g.strokeStyle = '#ffe27a'; g.lineWidth = 5.5 * k * (1 - p * .6); g.beginPath(); g.moveTo(VX(f.a.x), VY(f.a.y) - 8 * k); g.lineTo(VX(f.x), VY(f.y)); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 1.8 * k * (1 - p); g.stroke(); g.globalAlpha = 1; }
      else if (f.k === 'rope') { g.globalAlpha = 1 - p * .7; g.strokeStyle = '#8a2f45'; g.lineWidth = 3; g.beginPath(); g.moveTo(VX(f.a.x), VY(f.a.y) - 6 * k); const x = f.x + (f.a.x - f.x) * p, y = f.y + (f.a.y - f.y) * p; g.lineTo(VX(x), VY(y) - 2 * k); g.stroke(); g.globalAlpha = 1; }
      else if (f.k === 'ring') { g.globalAlpha = 1 - p; g.strokeStyle = f.c; g.lineWidth = 3; g.beginPath(); g.ellipse(VX(f.x), VY(f.y), f.r * k * (.2 + p * .8), f.r * k * (.2 + p * .8) * .8, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
      else if (f.k === 'cut') { g.strokeStyle = '#fff'; g.globalAlpha = 1 - p; g.lineWidth = 2; g.beginPath(); g.arc(VX(f.x), VY(f.y) - 3 * k, f.s * k, -1 + p, 1 + p); g.stroke(); g.globalAlpha = 1; }
        else if (f.k === 'lob') { const x = VX(f.x0 + (f.x - f.x0) * p), y = VY(f.y0 + (f.y - f.y0) * p) - Math.sin(p * 3.14) * 22 * k; g.fillStyle = 'rgba(50,30,25,.25)'; g.beginPath(); g.ellipse(VX(f.x0 + (f.x - f.x0) * p), VY(f.y0 + (f.y - f.y0) * p), 3, 1.6, 0, 0, 7); g.fill(); g.fillStyle = '#231a24'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.fillStyle = f.c; g.beginPath(); g.arc(x, y, 2.7, 0, 7); g.fill(); }
        else if (f.k === 'boom') { g.globalAlpha = (1 - p) * .6; g.fillStyle = f.c; g.beginPath(); g.ellipse(VX(f.x), VY(f.y), f.r * k * (.5 + p * .5), f.r * k * (.5 + p * .5) * .8, 0, 0, 7); g.fill(); g.globalAlpha = 1 - p; g.strokeStyle = '#fff8e0'; g.lineWidth = 1.5; g.stroke(); g.globalAlpha = 1; }
        else if (f.k === 'heal') { g.globalAlpha = 1 - p; g.strokeStyle = f.c || '#8be06a'; g.lineWidth = 2; g.beginPath(); g.moveTo(VX(f.a.x), VY(f.a.y) - 5 * k); g.lineTo(VX(f.b.x), VY(f.b.y) - 4 * k); g.stroke(); g.globalAlpha = 1; }
        else if (f.k === 'txt') { if (k < 2.2) continue; g.globalAlpha = 1 - p * p; g.font = "700 12px 'IBM Plex Sans KR',sans-serif"; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(35,26,36,.85)'; const y = VY(f.y) - 9 * k - p * 14; g.strokeText(f.t, VX(f.x), y); g.fillStyle = f.c; g.fillText(f.t, VX(f.x), y); g.globalAlpha = 1; }
        else if (f.k === 'fall') sprite(f.m, VX(f.m.x), VY(f.m.y), 1 - p, -p * 1.3);
      }
    }
    /* 작은 지도: 화면이 판 전체를 다 못 보여 줄 때만 */
    const mm = root.querySelector('.mini'); let mg = null, ml = null; if (mm) { mm.width = W; mm.height = H; mg = mm.getContext('2d'); ml = ground(field, .5); }
    function miniMap() { if (!mm) return; const big = k < kFit * 1.08; mm.style.opacity = big ? 0 : 1; if (big) return; mg.drawImage(ml, 0, 0, W, H); for (const e of S.m) if (!e.dead && !e.off) { const x = me === 0 ? e.x : W - e.x, y = me === 0 ? e.y : H - e.y, r = e.u.big ? 4 : 2.4; mg.fillStyle = e.side === me ? '#7a5200' : '#a3201a'; mg.fillRect(x - r, y - r, r * 2, r * 2); } mg.strokeStyle = '#231a24'; mg.lineWidth = 4; mg.strokeRect(cam.x - cw / 2 / k, cam.y - ch / 2 / k, cw / k, ch / k); }
    function hud() { miniMap();
      const p = [0, 0]; for (const e of S.m) if (!e.dead) p[e.side] += e.pts * (e.hp / e.mhp * .5 + .5);
      tug[0].style.transform = 'scaleX(' + p[me] / S.pts0[me] + ')'; tug[1].style.transform = 'scaleX(' + p[1 - me] / S.pts0[1 - me] + ')'; clock.textContent = Math.floor(S.t) + '초';
      if (show) { info.hidden = true; return; }
      if (sel) { const l = S.sq[sel[0]][sel[1]]; info.hidden = false; info.textContent = (sel[0] === me ? '내 ' : '상대 ') + nameOf(l.q) + ' · ' + (l.n - l.lost) + '/' + l.n + ' 생존 · 준 피해 ' + Math.round(l.dealt) + ' · 잡은 적 ' + Math.round(l.kill) + '점'; } else info.hidden = true;
    // 지금 싸움을 끌고 가는 부대를 양쪽에서 하나씩 보여준다 (최근 6초 동안 잡은 점수)
    while (snaps.length > 1 && S.t - snaps[0].t > 6) snaps.shift();
    if (!snaps.length || S.t - snaps[snaps.length - 1].t > .5) snaps.push({ t: S.t, k: S.sq.map(l => l.map(q => q.kill)) });
    [me, 1 - me].forEach((s, z) => { let b = null, bs = 12; S.sq[s].forEach((l, i) => { const v = l.kill - snaps[0].k[s][i]; if (v > bs) { bs = v; b = l; } }); now[z].textContent = b ? nameOf(b.q) + ' +' + Math.round(bs) : ''; });
    }
    // 끌면 옮기고, 두 손가락이나 휠이면 키운다. 손대는 순간 따라가기를 멈추고, 단추로 다시 켠다
    const fb = root.querySelector('.follow'), manual = v => { cam.auto = !v; still = false; if (fb) fb.hidden = !v; }; if (fb) fb.onclick = () => manual(false);
    const P = new Map(); let moved = 0, pin = 0;
    const zoom = (z, x, y) => { const bx = (x - cw / 2) / k + cam.x, by = (y - ch / 2) / k + cam.y; k = Math.max(kFit, Math.min(kMax, k * z)); cam.x = bx - (x - cw / 2) / k; cam.y = by - (y - ch / 2) / k; clamp(); manual(true); };
    cv.onpointerdown = e => { P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) moved = 0; pin = 0; try { cv.setPointerCapture(e.pointerId); } catch (x) { } };
    cv.onpointermove = e => { const o = P.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; P.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
      if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = cv.getBoundingClientRect(); if (pin) zoom(d / pin, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); pin = d; }
      else if (moved > 8) { cam.x -= dx / k; cam.y -= dy / k; clamp(); manual(true); } };
    cv.onpointerup = cv.onpointercancel = e => { P.delete(e.pointerId); pin = 0; };
    cv.onwheel = e => { e.preventDefault(); const r = cv.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top); };
    cv.onclick = ev => { if (moved > 8) return; const r = cv.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top; let b = null, bs = 34; for (const e of S.m) if (!e.dead && !e.off) { const d = Math.hypot(VX(e.x) - x, VY(e.y) - 3 * k - y); if (d < bs) { bs = d; b = e; } } sel = b ? [b.side, b.si] : null; hud(); };
    let hudT = 0, endT = 0;
    function loop(now) {
      if (dead) return; raf = requestAnimationFrame(loop); const el = Math.min(.1, (now - last) / 1000 || 0); last = now;
      if (!paused) { const d = el * speed; acc += d; while (acc >= DT) { acc -= DT; S.step(); } events(); for (const f of fx) f.l -= d; fx = fx.filter(f => f.l > 0); if (S.over) { endT += el; if (endT > 1.3) return finish(); } }
      if (!paused) follow(el * Math.min(2, speed)); if (!paused || !still || selT !== sel) { draw(S.over ? 1 : acc / DT); still = paused; selT = sel; } if (now - hudT > 120) { hudT = now; hud(); }
    }
    const stop = () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); };
    const finish = () => { if (dead && !S.over) return; while (!S.over) S.step(); stop(); done(S); };
    hud(); raf = requestAnimationFrame(loop);
    return { speed: v => { speed = v; }, pause: v => { paused = v; }, skip: finish, stop, S };
  }
  return { start, lookOf, nameOf, ground };
})();
