/* 한 판의 앞부분: 동전 던지기와 번갈아 배치. 상대 쪽을 놓는 일은 opp(판, 끝나면 부를 함수) 하나로 떼어 두었다. 지금은 컴퓨터만 있다.
   판(M): { arms: [내 아미, 상대], field, first(0 내가 선공, 1 상대가 선공) }. 놓은 부대에는 x, y 가 생긴다 */
const DEPLOY = (() => {
  const { W, H, y0, y1 } = MAP, Q = (document.currentScript && new URL(document.currentScript.src).search) || '';
  /* 컴퓨터: 일꾼에게 맡기고, 일꾼을 못 쓰는 브라우저면 그 자리에서 짧게 생각한다 */
  const computer = (() => {
    let w = null, bad = false, n = 0; const wait = new Map();
    const local = (M, cb) => setTimeout(() => { const t0 = performance.now(); cb(PLACE.think(M.arms[1], M.arms[0], M.field, M.first === 1 ? 0 : 1, SIM.rng((Math.random() * 1e9) | 0), () => performance.now() - t0 < 260)); }, 30);
    return { quick(M) { const [a, b] = M.arms, on = b.sq.filter(q => q.x != null), i = PLACE.order(b, a.sq).find(i => b.sq[i].x == null); if (i === undefined) return null; const p = PLACE.best(b.sq[i], on, a.sq.filter(q => q.x != null), M.field, PLACE.mkCtx(b, a), PLACE.W0, Math.random); return p && { i, x: p.x, y: p.y }; },
      think(M, cb) {
        if (bad || typeof Worker === 'undefined') return local(M, cb);
        if (!w) try { w = new Worker('ai.js' + Q); w.onmessage = e => { const f = wait.get(e.data.id); wait.delete(e.data.id); if (f) f.cb(e.data.move); }; w.onerror = () => { bad = true; const l = [...wait.values()]; wait.clear(); l.forEach(f => local(f.M, f.cb)); }; } catch (e) { bad = true; return local(M, cb); }
        const id = ++n; wait.set(id, { cb, M }); const lite = a => ({ f: a.f, d: a.d, sq: a.sq.map(q => ({ u: q.u, ord: q.ord, tier: q.tier, tr: q.tr, aura: q.aura, x: q.x, y: q.y })) });
        w.postMessage({ id, me: lite(M.arms[1]), foe: lite(M.arms[0]), field: M.field, first: M.first === 1 ? 0 : 1, seed: (Math.random() * 1e9) | 0, ms: 850 });
      } };
  })();

  /* 동전 던지기: 앞뒤를 부르고, 맞히면 선공과 후공을 고른다. 못 맞히면 상대가 고른다 */
  function toss(root, foeName, esc, done) {
    const box = document.createElement('div'); box.className = 'toss'; root.append(box); const T = TEXT.match; let coin = '<div class="coin"><i class="h">앞</i><i class="t">뒤</i></div>';
    const show = h => { box.innerHTML = coin + h; }, on = (id, f) => { const b = box.querySelector('#' + id); if (b) b.onclick = f; };
    const rule = `<div class="rules"><p><b>${T.first}</b> ${T.firstDesc}</p><p><b>${T.second}</b> ${T.secondDesc}</p></div>`;
    show(`<h2>동전 던지기</h2><p>맞히면 선공과 후공을 고를 수 있어요.</p><div class="row two"><button class="go" id="h">앞면</button><button class="go" id="t">뒷면</button></div>`);
    const call = mine => { const face = Math.random() < .5 ? 'h' : 't', win = face === mine; box.innerHTML = coin; box.querySelector('.coin').classList.add('spin', face);
      setTimeout(() => { if (!box.isConnected) return; coin = `<div class="coin ${face}"><i class="h">앞</i><i class="t">뒤</i></div>`;
        if (win) { show(`<h2>${face === 'h' ? '앞면' : '뒷면'}, 맞혔어요</h2>${rule}<div class="row two"><button class="go" id="f">${T.first}</button><button class="go" id="s">${T.second}</button></div>`); on('f', () => end(0)); on('s', () => end(1)); }
        else { const f = Math.random() < .5 ? 1 : 0; show(`<h2>${face === 'h' ? '앞면' : '뒷면'}, 빗나갔어요</h2><p><b>${esc(foeName)}</b> 쪽이 ${f ? T.first : T.second}을 골라서 내가 ${f ? T.second : T.first}이에요.</p>${rule}<button class="go" id="ok">배치 시작</button>`); on('ok', () => end(f)); } }, 1150); };
    const end = f => { box.remove(); done(f); }; on('h', () => call('h')); on('t', () => call('t'));
  }

  /* 번갈아 배치. ui: { esc, mini, fit, icon, name } 은 app.js 가 준다 */
  function start(root, M, ui, done, quit) {
    const { esc } = ui, [me, foe] = M.arms, stage = root.querySelector('.stage'), tray = root.querySelector('.tray'), bar = root.querySelector('.dbar'), msg = root.querySelector('.dmsg'), info = root.querySelector('.dinfo');
    const cv = document.createElement('canvas'), g = cv.getContext('2d'); stage.prepend(cv); let k = 1, dpr = 1, land = null, raf = 0, dead = false, turn = M.first, sel = -1, pend = null, last = null, busy = false, auto = false, peek = null, drops = [], tick = 0, cancel = null, back = null; // back: 상대가 다 놓아서 더 답할 것이 없을 때도 방금 것은 무를 수 있다
    const left = a => a.sq.filter(q => q.x == null).length, look = (s, q) => ART.sprite(q.u, BATTLE.lookOf(M.arms[s], q, !!q.tier), 1);
    function size() { const r = stage.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); k = Math.min(r.width / W, r.height / H); cv.width = Math.round(W * k * dpr); cv.height = Math.round(H * k * dpr); cv.style.width = W * k + 'px'; cv.style.height = H * k + 'px'; land = BATTLE.ground(M.field, k * dpr); need(); }
    const need = () => { if (!raf && !dead) raf = requestAnimationFrame(draw); };
    const spr = (s, q, lead) => { const sc = (lead ? TIERS[q.tier].scale * [.88, 1, 1.15][(q.look && q.look.s) ?? 1] : 1) * 1.12, px = 38 * k / 3.9 * sc; return ART.sprite(q.u, BATTLE.lookOf(M.arms[s], q, lead), Math.max(8, Math.round(px * dpr / 2) * 2), s === 0 ? '#ffd95e' : '#ff5a43'); };
    function squad(s, q, al, dy) { // 부대 하나: 상대 것은 반 바퀴 돌린 자리에
      const f = SIM.form(q.u), u = UNITS[q.u], L = f.at.map(([a, b], i) => s ? [W - q.x - a, H - q.y - b, i] : [q.x + a, q.y + b, i]).sort((a, b) => a[1] - b[1]); g.globalAlpha = al;
      for (const [x, y, i] of L) { const r = Math.max(1.9, u.sz * .95) * k * dpr; g.fillStyle = s ? '#e8503c' : '#ffd054'; g.beginPath(); g.ellipse(x * k * dpr, y * k * dpr, r, r * .52, 0, 0, 7); g.fill(); g.fillStyle = '#4b3a3a'; g.beginPath(); g.ellipse(x * k * dpr, y * k * dpr, r * .72, r * .36, 0, 0, 7); g.fill(); }
      for (const [x, y, i] of L) { const lead = i === 0 && !!q.tier, c = spr(s, q, lead); g.setTransform(s ? -1 : 1, 0, 0, 1, x * k * dpr, (y - dy) * k * dpr - (u.fly ? 3.4 * k * dpr : 0)); g.drawImage(c.cut, -c.cx, -c.cy); g.setTransform(1, 0, 0, 1, 0, 0); }
      g.globalAlpha = 1;
    }
    const box = (s, q, col, w) => { const f = SIM.form(q.u), x = s ? W - q.x : q.x, y = s ? H - q.y : q.y; g.strokeStyle = col; g.lineWidth = w * dpr; g.beginPath(); g.roundRect ? g.roundRect((x - f.hw) * k * dpr, (y - f.hh) * k * dpr, f.hw * 2 * k * dpr, f.hh * 2 * k * dpr, 5 * dpr) : g.rect((x - f.hw) * k * dpr, (y - f.hh) * k * dpr, f.hw * 2 * k * dpr, f.hh * 2 * k * dpr); g.stroke(); };
    function draw() {
      raf = 0; if (dead) return; const z = k * dpr; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(land, 0, 0, cv.width, cv.height);
      const mine = turn === 0 && !busy; g.fillStyle = mine ? 'rgba(255,208,84,.26)' : 'rgba(255,208,84,.13)'; g.fillRect(0, y0 * z, W * z, (y1 - y0) * z); g.fillStyle = turn === 1 ? 'rgba(232,80,60,.2)' : 'rgba(232,80,60,.1)'; g.fillRect(0, (H - y1) * z, W * z, (y1 - y0) * z);
      g.strokeStyle = 'rgba(110,70,20,.6)'; g.lineWidth = 1.5 * dpr; g.setLineDash([6 * dpr, 5 * dpr]); g.beginPath(); g.moveTo(0, y0 * z); g.lineTo(W * z, y0 * z); g.moveTo(0, (H - y0) * z); g.lineTo(W * z, (H - y0) * z); g.stroke(); g.setLineDash([]);
      const now = performance.now(); let live = false; const lift = q => { const d = drops.find(d => d.q === q); if (!d) return 0; const p = Math.min(1, (now - d.t) / 260); if (p < 1) live = true; return (1 - p) * (1 - p) * 26; };
      foe.sq.filter(q => q.x != null).sort((a, b) => b.y - a.y).forEach(q => squad(1, q, 1, lift(q))); me.sq.filter(q => q.x != null).sort((a, b) => a.y - b.y).forEach(q => squad(0, q, 1, lift(q)));
      if (pend) { const q = { ...me.sq[pend.i], x: pend.x, y: pend.y }, u = UNITS[q.u]; if (u.rg >= 12) { const st = SIM.stats(q, !!q.tier); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.5 * dpr; g.setLineDash([4 * dpr, 5 * dpr]); g.beginPath(); g.arc(q.x * z, q.y * z, st.rg * z, 0, 7); g.stroke(); g.setLineDash([]); } squad(0, q, .95, 0); box(0, q, '#fff', 2.5); }
      if (last && turn === 0) box(1, last, '#fff', 2); if (peek) box(peek.s, peek.q, '#fff', 2.5);
      drops = drops.filter(d => now - d.t < 300); if (live) need();
    }
    const say = t => { msg.textContent = t; };
    function bars() {
      const l = [left(me), left(foe)], my = turn === 0 && !busy && l[0] > 0, over = !l[0] && !l[1];
      root.querySelector('.cnt0').textContent = '남은 부대 ' + l[0]; root.querySelector('.cnt1').textContent = '남은 부대 ' + l[1];
      bar.innerHTML = over ? (back ? '<button class="quiet" id="bk">무르기</button>' : '') + '<button class="go grow" id="go">싸움 시작</button>' : cancel ? '<button class="quiet grow" id="un">방금 놓은 부대 무르기</button>' : `${back && !pend ? '<button class="quiet" id="bk">무르기</button>' : ''}<button class="quiet" id="au" ${my ? '' : 'disabled'}>나머지 자동 배치</button><button class="go grow" id="ok" ${my && pend ? '' : 'disabled'}>${my ? pend ? '여기에 놓기' : '노란 구역을 누르세요' : '상대가 놓는 중'}</button>`;
      const b = i => bar.querySelector('#' + i); if (b('bk')) b('bk').onclick = () => back && back(); if (b('go')) b('go').onclick = finish; if (b('ok')) b('ok').onclick = commit; if (b('un')) b('un').onclick = () => cancel && cancel(); if (b('au')) b('au').onclick = rest;
    }
    function cards() {
      const y = tray.scrollLeft; tray.innerHTML = ''; me.sq.forEach((q, i) => { if (q.x != null) return; const b = document.createElement('button'), u = UNITS[q.u]; b.className = (i === sel ? 'on ' : '') + (q.tier || ''); b.append(ui.mini(q.u, BATTLE.lookOf(me, q, !!q.tier), 34 * ui.fit(q.u))); const s = document.createElement('span'); s.textContent = q.tier && q.nm ? q.nm : u.name; b.append(s); b.setAttribute('aria-pressed', i === sel); b.onclick = () => { pick(i); }; tray.append(b); }); tray.scrollLeft = y;
      const c = tray.querySelector('.on'); if (c && (c.offsetLeft < tray.scrollLeft || c.offsetLeft + c.offsetWidth > tray.scrollLeft + tray.clientWidth)) tray.scrollLeft = c.offsetLeft - 60;
    }
    function detail(q, s) {
      info.innerHTML = ''; if (!q) return; const u = UNITS[q.u], d = document.createElement('div'); d.innerHTML = `<b>${esc(ui.name(q))}</b> <span>${esc(u.desc)}</span>`; info.append(d);
      if (s === 0 && q.x == null && !u.fly) { const o = document.createElement('div'); o.className = 'seg'; for (const x of Object.keys(ORDERS)) { const b = document.createElement('button'); b.innerHTML = ui.icon(x) + ' ' + ORDERS[x].name; b.className = q.ord === x ? 'on' : ''; b.onclick = () => { q.ord = x; detail(q, 0); }; o.append(b); } info.append(o); }
    }
    function pick(i) { sel = i; peek = null; if (pend) { const p = PLACE.snap(me.sq[i].u, pend.x, pend.y, me.sq, M.field); pend = p ? { i, ...p } : null; } cards(); detail(me.sq[i], 0); bars(); need(); }
    const nextSel = u => { const f = me.sq.map((q, i) => [q, i]).filter(([q]) => q.x == null); const same = f.find(([q]) => q.u === u); return f.length ? (same || f[0])[1] : -1; };
    function commit() { if (!pend || busy || turn !== 0) return; const q = me.sq[pend.i], i = pend.i; q.x = pend.x; q.y = pend.y; pend = null; last = null; drops.push({ q, t: performance.now() - 200 }); sel = nextSel(q.u); pass(1, () => { delete q.x; delete q.y; sel = i; turn = 0; busy = false; cards(); detail(q, 0); bars(); say('무르고 다시 놓아요.'); need(); }); }
    /* 차례를 넘긴다. undo: 상대가 답하기 전까지 무를 수 있게 하는 함수 */
    function pass(to, undo) {
      const L = [left(me), left(foe)]; back = undo && !L[1] ? () => { back = null; undo(); } : null; cards(); if (!L[0] && !L[1]) { cancel = null; turn = -1; busy = false; say('배치가 끝났어요. 판을 둘러보고 시작하세요.'); info.innerHTML = '<div><span>' + TEXT.tips.map(esc).join('<br>') + '</span></div>'; bars(); return need(); }
      if (!L[to]) to = 1 - to; turn = to; if (to === 0) { busy = false; cancel = null; if (sel < 0 || me.sq[sel].x != null) sel = nextSel(); cards(); detail(me.sq[sel], 0); bars(); return need(); }
      busy = true; info.innerHTML = ''; const id = ++tick; if (undo) cancel = () => { tick++; cancel = null; undo(); }; say('상대가 배치를 고르고 있어요.'); bars(); need(); const t0 = performance.now();
      computer.think(M, mv => { const go = () => { if (dead || id !== tick) return; cancel = null; foePut(mv || computer.quick(M)); pass(0); }; setTimeout(go, Math.max(0, (left(me) ? 750 : 260) - (performance.now() - t0))); });
    }
    function foePut(mv) { if (!mv) { const i = foe.sq.findIndex(q => q.x == null); if (i >= 0) foe.sq.splice(i, 1); return; } const q = foe.sq[mv.i]; q.x = mv.x; q.y = mv.y; last = q; drops.push({ q, t: performance.now() }); say('상대가 ' + ui.josa(ui.name(q), '을', '를') + ' 놓았어요.'); }
    /* 나머지 자동 배치: 두 쪽이 빠르게 번갈아 놓는다. 내 쪽도 컴퓨터와 같은 판단으로 놓는다 */
    function rest() {
      busy = auto = true; pend = null; back = null; tick++; cancel = null; info.innerHTML = ''; say('나머지를 번갈아 놓고 있어요.'); const step = () => { if (dead) return; if (!left(me) && !left(foe)) { auto = false; return pass(0); } if (!left(turn ? foe : me)) turn = 1 - turn;
        if (turn) foePut(computer.quick(M)); else { const X = { arms: [foe, me], field: M.field }, mv = computer.quick(X); if (mv) { const q = me.sq[mv.i]; q.x = mv.x; q.y = mv.y; drops.push({ q, t: performance.now() }); } else me.sq.splice(me.sq.findIndex(q => q.x == null), 1); } turn = 1 - turn; cards(); bars(); need(); setTimeout(step, 110); }; step();
    }
    const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; }; let drag = null;
    const hit = (x, y) => { for (const s of [0, 1]) for (const q of M.arms[s].sq) if (q.x != null) { const f = SIM.form(q.u), a = s ? W - q.x : q.x, b = s ? H - q.y : q.y; if (Math.abs(a - x) < f.hw + 1 && y > b - f.hh - 6 && y < b + f.hh + 1) return { s, q }; } return null; };
    const aim = (x, y) => { const p = PLACE.snap(me.sq[sel].u, x, y, me.sq, M.field); if (p) { pend = { i: sel, ...p }; peek = null; } else say('이 부대를 놓을 자리가 없어요.'); need(); };
    cv.onpointerdown = e => { const [x, y] = at(e); if (turn === 0 && !busy && sel >= 0 && y > y0 - 12) { const h = hit(x, y); if (h) { peek = h; detail(h.q, h.s === 0 ? 2 : 1); need(); return; } if (peek) { peek = null; detail(me.sq[sel], 0); } drag = e.pointerId; try { cv.setPointerCapture(drag); } catch (z) { } aim(x, y); bars(); } else { const h = hit(x, y); peek = h; if (h) detail(h.q, 1); else detail(sel >= 0 && turn === 0 ? me.sq[sel] : null, 0); need(); } };
    cv.onpointermove = e => { if (drag !== e.pointerId) return; const [x, y] = at(e); aim(x, y); }; cv.onpointerup = cv.onpointercancel = () => { if (drag !== null) { drag = null; bars(); } };
    const ro = new ResizeObserver(size); ro.observe(stage); const stop = () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); }, finish = () => { stop(); done(M); }; size(); sel = nextSel();
    say(M.first === 0 ? '내가 먼저 놓아요.' : '상대가 먼저 놓아요.'); pass(M.first);
    return { stop, M, state: () => ({ turn, busy, sel, pend, left: [left(me), left(foe)] }) };
  }
  return { toss, start, computer };
})();
