/* 배치 규칙과 컴퓨터의 배치. 화면과 무관하다.
   자리는 자기 쪽에서 본 좌표다. 상대 자리는 mirror 로 뒤집어 본다. */
const PLACE = (() => {
  const G = typeof module !== 'undefined' ? Object.assign({}, require('./data.js'), require('./build.js'), { SIM: require('./sim.js') }) : { FIELDS, MAP, DICE, clampP, squadCost, detsOf, SIM, BUILD };
  const { MAP: Z, SIM: S } = G, U = k => G.BUILD.def(k);
  const mirror = q => ({ x: Z.W - q.x, y: Z.H - q.y });
  /* 이 자리에 놓을 수 있는가: 배치구역 안이고, 바위에 안 걸리고, 먼저 놓은 우리 부대와 겹치지 않아야 한다 */
  function ok(u, x, y, mine, field) {
    const f = S.form(u); if (x - f.hw < 2 || x + f.hw > Z.W - 2 || y - f.hh < Z.y0 || y + f.hh > Z.y1) return false;
    for (const p of G.FIELDS[field].p) if (p.k === 'rock' && Math.abs(p.x - x) < p.a + f.hw && Math.abs(p.y - y) < p.a + f.hh) return false;
    for (const q of mine) if (q.x != null) { const g = S.form(q.u); if (Math.abs(q.x - x) < f.hw + g.hw && Math.abs(q.y - y) < f.hh + g.hh) return false; }
    return true;
  }
  /* 누른 곳에서 가장 가까운 놓을 수 있는 자리. 없으면 null */
  function snap(u, x, y, mine, field) {
    const f = S.form(u), cx = Math.round(Math.min(Z.W - 2 - f.hw, Math.max(2 + f.hw, x))), cy = Math.round(Math.min(Z.y1 - f.hh, Math.max(Z.y0 + f.hh, y))); let b = null, bs = 1e9;
    if (ok(u, cx, cy, mine, field)) return { x: cx, y: cy };
    for (let dx = -Z.W; dx <= Z.W; dx += 2) for (let dy = -70; dy <= 70; dy += 2) { const d = dx * dx + dy * dy; if (d < bs && ok(u, cx + dx, cy + dy, mine, field)) { bs = d; b = { x: cx + dx, y: cy + dy }; } }
    return b;
  }

  /* ── 컴퓨터 ── */
  /* -1~1: a 가 같은 점수의 b 를 얼마나 잘 잡는가. 설계는 끝없이 많으니 표 대신 능력치로 어림한다 */
  const VS = new Map(), nk = u => u.key[0] + u.key[1] + u.key.slice(3); // 모델 수는 빼고 본다
  function hits(a, b) { let d = 0; const many = b.n >= 5 ? 2.1 : b.n >= 3 ? 1.5 : 1; for (const w of a.ws) { if (w.low && b.fly) continue; let v = w.dm * G.clampP(w.acc - b.ev) * G.clampP(w.pen - Math.max(0, b.ar) * G.DICE.def) / w.cd * 2; if (w.splash || w.cone || w.line) v *= many; else if (w.chain) v *= Math.min(many, 1.7); else if (b.n >= 5) v *= Math.min(1, b.hp / w.dm / 1.5 + .35); v += (w.hit.burn || 0) * .7; if (w.rg < 12 && b.fly && !a.fly) v *= .35; d += v; } for (const x of a.act) d += x.b === 'spawn' ? 3 : 1; return Math.max(.3, d); }
  function vs(a, b) { const x = U(a), y = U(b), k = nk(x) + '|' + nk(y); let v = VS.get(k); if (v !== undefined) return v; const e = u => u.cost / u.n, tough = u => (u.hp + u.sh * 1.2) * (1 + (u.guardF || 0)); const s = Math.log(hits(x, y) / e(x) * tough(x) / e(x) / (hits(y, x) / e(y) * tough(y) / e(y))) + Math.max(-.5, Math.min(.5, (x.rg - y.rg) / 90)) + (x.blast ? .1 : 0); v = Math.tanh(s * .45); if (VS.size > 20000) VS.clear(); VS.set(k, v); return v; }
  /* 자리 점수에 쓰는 무게. test/weights.js 로 맞춘 값 */
  const W0 = { z0: 27, z1: 50, z2: 37, z3: 33, deep: 1, lane: 0, mass: 2.5, screen: .5, aid: 2, spread: -1, ruin: 1.15, block: .75, mid: -.5, side: .5, fear: .1 };
  const W1 = { ...W0, z0: 12, z1: 30, z2: 38, z3: 44, lane: .8, mass: 1.2, spread: 0, mid: .2 }; // 넓게 펴는 방식. 생각할 때 후보로 함께 견준다
  const depth = (q, d, w) => { const u = U(q.u); return d === 'tunnel' && q.ord === 'flank' ? 46 : w['z' + u.row]; };
  function scoreAt(q, x, y, me, foe, field, w, ctx) {
    const u = U(q.u), melee = u.rg < 12, small = !u.big && !u.fly, back = u.row >= 2; let s = 0;
    s -= w.deep * Math.abs(y - Z.y0 - depth(q, ctx.d, w)) / 20;
    // 상대와 마주 서는 줄: 잘 잡는 부대 앞으로, 못 이기는 부대 앞은 피한다
    let l = 0; for (const e of foe) { const k = 1 - Math.abs(Z.W - e.x - x) / 60; if (k > 0) { const c = ctx.cost(e) / 130; l += k * c * vs(q.u, e.u); if (back && (e.ord === 'flank' || U(e.u).pref === 'back')) s -= w.fear * k * c * .5; } } s += w.lane * l;
    // 우리 편과의 어울림
    let mass = 0, scr = 0, aid = 0, near = 0; const sup = u.aid;
    for (const a of me) if (a.x != null) { const v = U(a.u), dx = Math.abs(a.x - x), dy = a.y - y, d = Math.sqrt(dx * dx + dy * dy), c = ctx.cost(a) / 130; mass += Math.max(0, 1 - dx / 55) * c; if (back && v.row <= 1 && dy < -6 && dx < 22) scr += c; if (!back && v.row >= 2 && dy > 6 && dx < 22) scr += c * .6; if (d < 24 && (sup || v.aid)) aid += (sup ? 1 : 0) + (v.aid ? 1 : 0); if (d < 17) near++; }
    s += w.mass * Math.min(1.5, mass * .4) + w.screen * Math.min(1.4, scr) + w.aid * Math.min(2, aid * .5) - w.spread * near * ctx.splash;
    if (q.ord === 'flank' && !u.fly && ctx.d !== 'tunnel') s += w.side * Math.abs(x - Z.W / 2) / 50; else s -= w.mid * Math.pow(Math.abs(x - Z.W / 2) / 60, 2);
    if (!u.fly) for (const p of G.FIELDS[field].p) {
      const dx = Math.abs(p.x - x), dy = y - p.y;
      if (p.k === 'ruin') { if (dx < p.a * .5 && Math.abs(dy) < p.b * .5) s += u.big ? -w.ruin * .5 : small && !melee ? w.ruin * (q.ord === 'hold' ? 1.6 : 1) : w.ruin * .3; }
      else if (dy > 0 && dy < 80 && dx < p.a + 4) s -= w.block * (p.k === 'rock' ? (melee ? .5 : u.lob ? 0 : 1) : melee ? .9 : .35) * (1 - dy / 110);
    }
    return s;
  }
  const mkCtx = (a, foe) => { let sp = 0, t = 0; for (const e of foe.sq) { const c = G.squadCost(e); t += c; if (U(e.u).ws.some(w => w.splash)) sp += c; } return { d: a.d, cost: q => q.c_ || G.squadCost(q), splash: t ? sp / t * 2 : .6 }; };
  /* 부대 하나의 가장 좋은 자리. mine: 놓은 우리 부대, foe: 보이는 상대 부대(상대 쪽 좌표) */
  function best(q, mine, foe, field, ctx, w, R, noise = .15) {
    let b = null, bs = -1e9; const ox = R() * 7 | 0, oy = R() * 6 | 0, f = S.form(q.u);
    for (let x = Math.ceil(2 + f.hw) + ox * .5 | 0; x <= Z.W - 2 - f.hw; x += 7) for (let y = Math.ceil(Z.y0 + f.hh) + oy * .5 | 0; y <= Z.y1 - f.hh; y += 6) { if (!ok(q.u, x, y, mine, field)) continue; const s = scoreAt(q, x, y, mine, foe, field, w, ctx) + R() * noise; if (s > bs) { bs = s; b = { x, y, s }; } }
    if (!b) { const p = snap(q.u, 80, 200, mine, field); if (p) b = { ...p, s: -9 }; } return b;
  }
  /* 다음에 무엇을 놓을까: 상대에 따라 값어치가 크게 갈리는 부대일수록 나중에 보여준다 */
  function order(a, foeList) { return a.sq.map((q, i) => { const v = foeList.map(e => vs(q.u, e.u)), m = v.reduce((x, y) => x + y, 0) / (v.length || 1), sd = Math.sqrt(v.reduce((x, y) => x + (y - m) * (y - m), 0) / (v.length || 1)); return [sd + (U(q.u).row >= 2 ? .12 : 0) + (U(q.u).boss ? .1 : 0), i]; }).sort((x, y) => x[0] - y[0]).map(x => x[1]); }
  /* 놓지 않은 부대를 모두 번갈아 놓는다(계산용). A, B 의 sq 를 직접 바꾼다 */
  function finish(A, B, turn, field, R, wA = W0, wB = W0) {
    const cA = mkCtx(A, B), cB = mkCtx(B, A), on = l => l.sq.filter(q => q.x != null), oA = order(A, B.sq), oB = order(B, A.sq);
    for (let g = 0; g < 80; g++) { const me = turn ? B : A, op = turn ? A : B, o = turn ? oB : oA, i = o.find(i => me.sq[i].x == null); if (i === undefined) { if (!op.sq.some(q => q.x == null)) return; turn = 1 - turn; continue; }
      const w = turn ? wB : wA, q = me.sq[i], p = w ? best(q, on(me), on(op), field, turn ? cB : cA, w, R) : any(q, on(me), field, R); if (p) { q.x = p.x; q.y = p.y; } else { me.sq.splice(i, 1); return finish(A, B, 1 - turn, field, R, wA, wB); } turn = 1 - turn; }
  }
  function any(q, mine, field, R) { for (let i = 0; i < 200; i++) { const x = Math.round(R() * Z.W), y = Math.round(Z.y0 + R() * (Z.y1 - Z.y0)); if (ok(q.u, x, y, mine, field)) return { x, y }; } return snap(q.u, 80, 200, mine, field); }
  const copy = a => ({ f: a.f, d: a.d, sq: a.sq.map(q => ({ ...q })) });
  /* 컴퓨터의 한 수. 후보 몇 개를 골라, 남은 배치를 끝까지 대신 놓아 보고 실제로 싸움을 돌려 가장 나은 것을 둔다.
     me, foe: {f, d, sq}. 놓은 부대에는 x, y 가 있다. first: 선공이 상대면 1, 컴퓨터면 0. more(): 더 생각해도 되는가 */
  function think(me, foe, field, first, R, more, opt = {}) {
    const ctx = mkCtx(me, foe), on = me.sq.filter(q => q.x != null), seen = foe.sq.filter(q => q.x != null), o = order(me, foe.sq).filter(i => me.sq[i].x == null); if (!o.length) return null;
    const seenU = new Set(), C = []; for (const i of o) { const q = me.sq[i], k = q.u; if (seenU.has(k)) continue; seenU.add(k); if (seenU.size > (opt.units || 3)) break; for (let j = 0; j < (opt.spots || 2); j++) { const p = best(q, on, seen, field, ctx, j ? W1 : W0, R, j ? 1 : .2); if (p) C.push({ i, x: p.x, y: p.y, v: 0, n: 0 }); } }
    if (!C.length) return null; if (C.length === 1) return C[0];
    const leftMe = o.length, turnAfter = foe.sq.some(q => q.x == null) ? 1 : 0; let g = 0;
    while (more(g)) { const c = C[g % C.length]; g++; const A = copy(me), B = copy(foe); A.sq[c.i].x = c.x; A.sq[c.i].y = c.y; finish(A, B, turnAfter, field, R); const r = S.run([A, B], (R() * 1e9) | 0, field, first, opt.until || 38); const pl = r.left[0] / r.pts0[0] - r.left[1] / r.pts0[1]; c.v += pl; c.n++; }
    let b = C[0]; for (const c of C) if (c.n && (!b.n || c.v / c.n > b.v / b.n)) b = c; return { ...b, tried: g, leftMe };
  }
  return { ok, snap, best, finish, think, any, mirror, order, vs, mkCtx, copy, W0 };
})();
if (typeof module !== 'undefined') module.exports = PLACE;
