/* 전투 화면. 계산은 sim.js 가 하고 여기서는 그리기만 한다. */
const BATTLE = (() => {
  const { W, H, DT } = SIM;
  const BOOM = { mortar: '#ffb347', tank: '#ffd27a', pyro: '#ff7a33', acid: '#c3e04f', spore: '#d7c65a', root: '#9c7448', colos: '#9ff0ee', drone: '#ff9a3d', heli: '#ffd27a', grav: '#8d78ff', puff: '#fff1b0', bramble: '#8fae4a' };
  function lookOf(a, q, lead) { const base = { main: LOOK.colors[a.pm] || null, accent: LOOK.colors[a.pa] || null }; if (!lead || !q.look) return base; const l = q.look; return { main: LOOK.colors[l.m] || base.main, accent: LOOK.colors[l.a] || base.accent, head: l.h, back: l.b, face: l.f }; }
  const nameOf = q => q.nm || (q.tier ? TIERS[q.tier].name + ' ' : '') + UNITS[q.u].name;
  /* arms: 계산용 순서의 두 아미. me: 내 아미가 몇 번째인가. 내가 위쪽이면 화면을 뒤집는다. */
  function start(root, arms, me, seed, field, done) {
    const S = SIM.create(arms, seed, true, field), cv = document.createElement('canvas'), g = cv.getContext('2d'); let k = 1, dpr = 1, raf = 0, dead = false;
    const stage = root.querySelector('.stage'); stage.prepend(cv);
    const VX = x => (me === 0 ? x : W - x) * k, VY = y => (me === 0 ? y : H - y) * k;
    let ground, still = false, selT = null;
    function size() { still = false;
      const r = stage.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); const w = Math.min(r.width, r.height * W / H, 620); k = w / W; cv.width = W * k * dpr; cv.height = H * k * dpr; cv.style.width = W * k + 'px'; cv.style.height = H * k + 'px';
      ground = document.createElement('canvas'); ground.width = cv.width; ground.height = cv.height; const q = ground.getContext('2d'); q.scale(dpr * k, dpr * k); q.fillStyle = '#d9c190'; q.fillRect(0, 0, W, H);
      const R = SIM.rng(seed); for (let i = 0; i < 34; i++) { q.fillStyle = ['#e4d0a2', '#cfb681', '#d2ba87'][i % 3]; q.beginPath(); q.ellipse(R() * W, R() * H, 3 + R() * 12, 2 + R() * 6, 0, 0, 7); q.fill(); }
      for (let i = 0; i < 16; i++) { const x = R() * W, y = R() * H, z = .8 + R() * 1.6; q.fillStyle = '#a98f62'; q.beginPath(); q.ellipse(x + z * .3, y + z * .3, z * 1.1, z * .7, 0, 0, 7); q.fill(); q.fillStyle = '#c4ab7d'; q.beginPath(); q.ellipse(x, y, z, z * .7, 0, 0, 7); q.fill(); }
      q.strokeStyle = 'rgba(80,52,30,.22)'; q.lineWidth = .4; q.setLineDash([2, 2]); q.beginPath(); q.moveTo(0, H / 2); q.lineTo(W, H / 2); q.stroke(); q.setLineDash([]);
      q.setTransform(dpr, 0, 0, dpr, 0, 0); FIELD.paint(q, FIELDS[field], x => x * k, y => y * k, k, k); // 전장은 반 바퀴 돌려도 같은 모양이라 뒤집지 않아도 된다
    }
    size(); const ro = new ResizeObserver(size); ro.observe(stage);
    let acc = 0, last = 0, speed = 1, paused = false, sel = null, fx = [], decal = [], zones = [], noted = {}, snaps = [], evi = 0;
    const call = root.querySelector('.call'), info = root.querySelector('.info'), tug = root.querySelectorAll('.tug i'), clock = root.querySelector('.clock'), now = root.querySelectorAll('.now span');
    const note = (m, t) => { const k = m.side + '/' + m.si + t; if (noted[k]) return; noted[k] = 1; say((m.side === me ? '내 ' : '상대 ') + nameOf(m.q) + ' ' + t, m.side === me); };
  const say = (t, good) => { const d = document.createElement('div'); d.textContent = t; d.className = good ? 'f' : 'b'; call.append(d); while (call.children.length > 3) call.firstChild.remove(); setTimeout(() => d.remove(), 1900 / Math.min(speed, 2)); };
    function events() {
      for (; evi < S.ev.length; evi++) {
        const e = S.ev[evi], a = S.m[e.a], b = S.m[e.b];
        if (e.k === 'hit') { if (a.u.line || a.u.chain) continue; if (a.u.cone) fx.push({ k: 'flame', a, x: b.x, y: b.y, l: .3, z: .3 }); else if (a.u.ramp) fx.push({ k: 'ray', a, b, w: 1 + Math.min(4, a.rk * .3), l: .3, z: .3 }); else if (a.u.fly && a.u.splash) continue; else if (a.st.rg > 12) fx.push({ k: 'shot', a, x: b.x, y: b.y, l: .13, z: .13, c: { mil: '#fff2b8', psy: '#9ff0ee', mon: '#f7e6bd', pla: '#f5f0c0' }[a.u.f], w: a.tier || a.u.dm > 30 ? 2.4 : 1.2 }); else fx.push({ k: 'cut', x: b.x, y: b.y, l: .16, z: .16, s: a.tier ? 3.4 : 2 }); }
        else if (e.k === 'lob') fx.push({ k: 'lob', a, x0: a.x, y0: a.y, x: e.x, y: e.y, l: e.d, z: e.d, c: BOOM[a.q.u] || '#fff' });
        else if (e.k === 'boom') fx.push({ k: 'boom', x: e.x, y: e.y, r: e.r, l: .35, z: .35, c: BOOM[e.u] || '#ffd27a' });
        else if (e.k === 'heal') fx.push({ k: 'heal', a, b, l: .3, z: .3 });
        else if (e.k === 'bolt') fx.push({ k: 'bolt', p: e.p, l: .22, z: .22 });
      else if (e.k === 'beam') fx.push({ k: 'beam', a, x: e.x, y: e.y, l: .55, z: .55 });
      else if (e.k === 'hook') fx.push({ k: 'rope', a, x: e.x, y: e.y, l: .4, z: .4 });
      else if (e.k === 'roar') fx.push({ k: 'ring', x: e.x, y: e.y, r: 18, l: .6, z: .6, c: '#fff1c4' });
      else if (e.k === 'gulp') fx.push({ k: 'ring', x: e.x, y: e.y, r: 5, l: .35, z: .35, c: '#ff8aa0' });
      else if (e.k === 'tide') say((e.side === me ? '내 ' : '상대 ') + UNITS[S.sq[e.side][e.si].u].name + ' 다시 몰려옴', e.side === me);
      else if (e.k === 'raise') { const m = S.m[e.id], i = decal.indexOf(m); if (i >= 0) decal.splice(i, 1); fx.push({ k: 'ring', x: m.x, y: m.y, r: 5, l: .6, z: .6, c: '#a5e07c' }); }
      else if (e.k === 'dig') { fx.push({ k: 'boom', x: e.x, y: e.y, r: 9, l: .5, z: .5, c: '#a98f62' }); const m = S.m[e.id]; note(m, '땅에서 솟음'); }
      else if (e.k === 'zone') zones.push({ x: e.x, y: e.y, r: e.r, end: S.t + e.d, side: e.side });
      else if (e.k === 'wipe') { const q = S.sq[e.side][e.si]; if (q.q.tier !== 'boss' && q.cost >= 90) say((e.side === me ? '내 ' : '상대 ') + UNITS[q.u].name + ' 전멸', e.side !== me); }
      else if (e.k === 'blink') fx.push({ k: 'boom', x: e.x, y: e.y, r: 4, l: .3, z: .3, c: '#c9c2ff' });
        else if (e.k === 'drop') { fx.push({ k: 'boom', x: e.x, y: e.y, r: 12, l: .5, z: .5, c: '#fff' }); const m = S.m[e.id]; say('‘' + nameOf(m.q) + '’ 강습!', m.side === me); }
        else if (e.k === 'die') { const m = S.m[e.id]; decal.push(m); if (decal.length > 140) decal.shift(); fx.push({ k: 'fall', m, l: .4, z: .4 }); if (m.tier === 'elite') say((m.side === me ? '내' : '상대') + ' 엘리트 ‘' + nameOf(m.q) + '’ 쓰러짐', m.side !== me); }
        else if (e.k === 'revive') say('‘' + nameOf(S.m[e.id].q) + '’ 다시 일어남', S.m[e.id].side === me);
        else if (e.k === 'boss') { const m = S.m[e.id]; say((m.side === me ? '내' : '상대') + ' 보스 ‘' + nameOf(m.q) + '’ 쓰러짐', m.side !== me); }
      }
    }
    function sprite(e, x, y, al, rot) {
      const sc = (e.tier ? TIERS[e.tier].scale : 1) * (e.lead && e.q.look ? [.88, 1, 1.15][e.q.look.s ?? 1] : 1), px = 38 * k / 3.9 * sc, u = e.q.u;
      const s = ART.sprite(u, lookOf(arms[e.side], e.q, e.lead), Math.max(8, Math.round(px * dpr / 2) * 2), e.side === me ? '#ffd95e' : '#ff5a43'); const fx_ = me === 0 ? e.fx : -e.fx;
      g.globalAlpha = al; const c = rot ? Math.cos(rot) : 1, n = rot ? Math.sin(rot) * fx_ : 0; g.setTransform(c * fx_, n * fx_, -n, c, x * dpr, y * dpr); g.drawImage(s.cut, -s.cx, -s.cy); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; return s.top / dpr;
    }
    function draw(al) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(ground, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const m of decal) { g.fillStyle = { mil: 'rgba(110,60,50,.3)', psy: 'rgba(90,80,150,.28)', mon: 'rgba(130,35,60,.32)', pla: 'rgba(70,110,50,.3)' }[m.u.f]; g.beginPath(); g.ellipse(VX(m.x), VY(m.y), m.st.sz * k * .8, m.st.sz * k * .45, 0, 0, 7); g.fill(); }
      const L = S.m.filter(e => !e.dead && !e.off).sort((a, b) => (!!a.u.fly - !!b.u.fly) * 999 + (a.y - b.y) * (me === 0 ? 1 : -1));
      const pos = e => [VX(e.px + (e.x - e.px) * al), VY(e.py + (e.y - e.py) * al)];
      zones = zones.filter(z => z.end > S.t); for (const z of zones) { g.fillStyle = z.side === me ? 'rgba(72,120,48,.34)' : 'rgba(120,70,40,.36)'; g.beginPath(); g.ellipse(VX(z.x), VY(z.y), z.r * k, z.r * k * .8, 0, 0, 7); g.fill(); g.strokeStyle = z.side === me ? '#5d8a3a' : '#a8492f'; g.lineWidth = 1.5; for (let i = 0; i < 7; i++) { const a = i * .9 + z.x, q = z.r * k * (.35 + (i % 3) * .25), x = VX(z.x) + Math.cos(a) * q, y = VY(z.y) + Math.sin(a) * q * .8; g.beginPath(); g.moveTo(x - 3, y + 2); g.lineTo(x, y - 5); g.lineTo(x + 3, y + 2); g.stroke(); } }
    for (const e of L) if (e.tier === 'boss' && e.q.aura && e.q.aura !== 'summon') { const [x, y] = pos(e); g.strokeStyle = e.side === me ? 'rgba(255,248,215,.75)' : 'rgba(200,60,50,.55)'; g.lineWidth = 1.5; g.setLineDash([5, 5]); g.beginPath(); g.ellipse(x, y, 26 * k, 26 * k, 0, 0, 7); g.stroke(); g.setLineDash([]); }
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
        if (e.dotT > 0) { g.fillStyle = e.dotS && e.dotS.u.f === 'psy' ? '#ff7a33' : '#c9d44a'; g.beginPath(); g.arc(x + k, y - top - 2, 2.2, 0, 7); g.fill(); }
        if (e.cf > 0) { g.fillStyle = '#ff7ac8'; g.beginPath(); g.arc(x, y - top - 5, 3.4, 0, 7); g.fill(); g.strokeStyle = '#231a24'; g.lineWidth = 1; g.stroke(); }
      if (e.mk > 0) { g.strokeStyle = '#ff3b30'; g.lineWidth = 1.6; const q = Math.max(6, e.st.sz * k * .9); g.beginPath(); g.moveTo(x - q, y - top * .5); g.lineTo(x - q * .4, y - top * .5); g.moveTo(x + q * .4, y - top * .5); g.lineTo(x + q, y - top * .5); g.stroke(); }
      if (e.stun > 0 || e.rootT > 0) { g.fillStyle = e.stun > 0 ? '#fff27a' : '#7a5536'; for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; g.beginPath(); g.arc(x + Math.cos(a) * 6, y - (e.stun > 0 ? top + 3 : 0) + Math.sin(a) * 2.4, 1.9, 0, 7); g.fill(); } }
        if (e.tier || e.st.sz > 3) { const w = Math.max(18, e.st.sz * k * 1.9), yy = y - top - 7; g.fillStyle = '#231a24'; g.fillRect(x - w / 2 - 1, yy - 1, w + 2, 5); g.fillStyle = e.side === me ? '#ffd054' : '#ff6a52'; g.fillRect(x - w / 2, yy, w * Math.max(0, e.hp / e.mhp), 3);
          if (e.tier) tags.push([e, x, yy - 4]); }
      }
      // 이름표: 보스 먼저, 겹치면 엘리트는 생략
      const used = []; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = '#231a24'; g.lineJoin = 'round';
      for (const [e, x, y] of tags.sort((a, b) => (b[0].tier === 'boss') - (a[0].tier === 'boss'))) {
        g.font = '700 ' + (e.tier === 'boss' ? 14 : 13) + "px 'IBM Plex Sans KR',sans-serif"; const n = nameOf(e.q), w = g.measureText(n).width / 2, tx = Math.min(W * k - w - 2, Math.max(w + 2, x));
        if (e.tier !== 'boss' && used.some(r => Math.abs(r[0] - tx) < r[2] + w && Math.abs(r[1] - y) < 14)) continue;
        used.push([tx, y, w]); g.strokeText(n, tx, y); g.fillStyle = e.side === me ? '#ffe9a6' : '#ffc4b8'; g.fillText(n, tx, y);
      }
      for (const f of fx) {
        const p = 1 - f.l / f.z;
        if (f.k === 'shot') { const x0 = VX(f.a.x), y0 = VY(f.a.y) - 5 * k * .8, x1 = VX(f.x), y1 = VY(f.y) - 3 * k * .8; g.strokeStyle = f.c; g.globalAlpha = 1 - p * .6; g.lineWidth = f.w; g.beginPath(); g.moveTo(x0 + (x1 - x0) * p * .6, y0 + (y1 - y0) * p * .6); g.lineTo(x0 + (x1 - x0) * Math.min(1, p * .6 + .5), y0 + (y1 - y0) * Math.min(1, p * .6 + .5)); g.stroke(); g.globalAlpha = 1; }
        else if (f.k === 'flame') { const x0 = VX(f.a.x), y0 = VY(f.a.y) - 4 * k * .8, a = Math.atan2(VY(f.y) - y0, VX(f.x) - x0), q = f.a.st.rg * k * (.55 + p * .5); g.globalAlpha = (1 - p) * .7; g.fillStyle = p < .5 ? '#ffb347' : '#f0632b'; g.beginPath(); g.moveTo(x0, y0); g.arc(x0, y0, q, a - .45, a + .45); g.closePath(); g.fill(); g.globalAlpha = 1; }
      else if (f.k === 'ray') { g.globalAlpha = 1 - p; g.strokeStyle = '#b9fffb'; g.lineWidth = f.w; g.beginPath(); g.moveTo(VX(f.a.x), VY(f.a.y) - 5 * k); g.lineTo(VX(f.b.x), VY(f.b.y) - 3 * k); g.stroke(); g.globalAlpha = 1; }
      else if (f.k === 'bolt') { g.globalAlpha = 1 - p; g.strokeStyle = '#fff6a0'; g.lineWidth = 2.2; g.beginPath(); for (let i = 0; i < f.p.length; i += 2) { const x = VX(f.p[i]), y = VY(f.p[i + 1]) - 4 * k; if (i) { const u = VX(f.p[i - 2]), v = VY(f.p[i - 1]) - 4 * k; g.lineTo((u + x) / 2 + 4, (v + y) / 2 - 4); g.lineTo((u + x) / 2 - 3, (v + y) / 2 + 3); g.lineTo(x, y); } else g.moveTo(x, y); } g.stroke(); g.globalAlpha = 1; }
      else if (f.k === 'beam') { g.globalAlpha = 1 - p; g.strokeStyle = '#ffe27a'; g.lineWidth = 5.5 * k * (1 - p * .6); g.beginPath(); g.moveTo(VX(f.a.x), VY(f.a.y) - 8 * k); g.lineTo(VX(f.x), VY(f.y)); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 1.8 * k * (1 - p); g.stroke(); g.globalAlpha = 1; }
      else if (f.k === 'rope') { g.globalAlpha = 1 - p * .7; g.strokeStyle = '#8a2f45'; g.lineWidth = 3; g.beginPath(); g.moveTo(VX(f.a.x), VY(f.a.y) - 6 * k); const x = f.x + (f.a.x - f.x) * p, y = f.y + (f.a.y - f.y) * p; g.lineTo(VX(x), VY(y) - 2 * k); g.stroke(); g.globalAlpha = 1; }
      else if (f.k === 'ring') { g.globalAlpha = 1 - p; g.strokeStyle = f.c; g.lineWidth = 3; g.beginPath(); g.ellipse(VX(f.x), VY(f.y), f.r * k * (.2 + p * .8), f.r * k * (.2 + p * .8) * .8, 0, 0, 7); g.stroke(); g.globalAlpha = 1; }
      else if (f.k === 'cut') { g.strokeStyle = '#fff'; g.globalAlpha = 1 - p; g.lineWidth = 2; g.beginPath(); g.arc(VX(f.x), VY(f.y) - 3 * k, f.s * k, -1 + p, 1 + p); g.stroke(); g.globalAlpha = 1; }
        else if (f.k === 'lob') { const x = VX(f.x0 + (f.x - f.x0) * p), y = VY(f.y0 + (f.y - f.y0) * p) - Math.sin(p * 3.14) * 22 * k; g.fillStyle = 'rgba(50,30,25,.25)'; g.beginPath(); g.ellipse(VX(f.x0 + (f.x - f.x0) * p), VY(f.y0 + (f.y - f.y0) * p), 3, 1.6, 0, 0, 7); g.fill(); g.fillStyle = '#231a24'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.fillStyle = f.c; g.beginPath(); g.arc(x, y, 2.7, 0, 7); g.fill(); }
        else if (f.k === 'boom') { g.globalAlpha = (1 - p) * .6; g.fillStyle = f.c; g.beginPath(); g.ellipse(VX(f.x), VY(f.y), f.r * k * (.5 + p * .5), f.r * k * (.5 + p * .5) * .8, 0, 0, 7); g.fill(); g.globalAlpha = 1 - p; g.strokeStyle = '#fff8e0'; g.lineWidth = 1.5; g.stroke(); g.globalAlpha = 1; }
        else if (f.k === 'heal') { g.globalAlpha = 1 - p; g.strokeStyle = f.a.u.f === 'psy' ? '#9ff0ee' : '#8be06a'; g.lineWidth = 2; g.beginPath(); g.moveTo(VX(f.a.x), VY(f.a.y) - 5 * k); g.lineTo(VX(f.b.x), VY(f.b.y) - 4 * k); g.stroke(); g.globalAlpha = 1; }
        else if (f.k === 'fall') sprite(f.m, VX(f.m.x), VY(f.m.y), 1 - p, -p * 1.3);
      }
    }
    function hud() {
      const p = [0, 0]; for (const e of S.m) if (!e.dead) p[e.side] += e.pts * (e.hp / e.mhp * .5 + .5);
      tug[0].style.transform = 'scaleX(' + p[me] / S.pts0[me] + ')'; tug[1].style.transform = 'scaleX(' + p[1 - me] / S.pts0[1 - me] + ')'; clock.textContent = Math.floor(S.t) + '초';
      if (sel) { const l = S.sq[sel[0]][sel[1]]; info.hidden = false; info.textContent = (sel[0] === me ? '내 ' : '상대 ') + nameOf(l.q) + ' · ' + (l.n - l.lost) + '/' + l.n + ' 생존 · 준 피해 ' + Math.round(l.dealt) + ' · 잡은 적 ' + Math.round(l.kill) + '점'; } else info.hidden = true;
    // 지금 싸움을 끌고 가는 부대를 양쪽에서 하나씩 보여준다 (최근 6초 동안 잡은 점수)
    while (snaps.length > 1 && S.t - snaps[0].t > 6) snaps.shift();
    if (!snaps.length || S.t - snaps[snaps.length - 1].t > .5) snaps.push({ t: S.t, k: S.sq.map(l => l.map(q => q.kill)) });
    [me, 1 - me].forEach((s, z) => { let b = null, bs = 12; S.sq[s].forEach((l, i) => { const v = l.kill - snaps[0].k[s][i]; if (v > bs) { bs = v; b = l; } }); now[z].textContent = b ? nameOf(b.q) + ' +' + Math.round(bs) : ''; });
    }
    cv.onclick = ev => { const r = cv.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top; let b = null, bs = 34; for (const e of S.m) if (!e.dead && !e.off) { const d = Math.hypot(VX(e.x) - x, VY(e.y) - 3 * k - y); if (d < bs) { bs = d; b = e; } } sel = b ? [b.side, b.si] : null; hud(); };
    let hudT = 0, endT = 0;
    function loop(now) {
      if (dead) return; raf = requestAnimationFrame(loop); const el = Math.min(.1, (now - last) / 1000 || 0); last = now;
      if (!paused) { const d = el * speed; acc += d; while (acc >= DT) { acc -= DT; S.step(); } events(); for (const f of fx) f.l -= d; fx = fx.filter(f => f.l > 0); if (S.over) { endT += el; if (endT > 1.3) return finish(); } }
      if (!paused || !still || selT !== sel) { draw(S.over ? 1 : acc / DT); still = paused; selT = sel; } if (now - hudT > 120) { hudT = now; hud(); }
    }
    const stop = () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); };
    const finish = () => { if (dead && !S.over) return; while (!S.over) S.step(); stop(); done(S); };
    hud(); raf = requestAnimationFrame(loop);
    return { speed: v => { speed = v; }, pause: v => { paused = v; }, skip: finish, stop, S };
  }
  return { start, lookOf, nameOf };
})();
