/* 전투 계산. 화면과 무관하게 돌아가고, 같은 두 아미와 같은 판 번호면 언제나 같은 결과가 나온다.
   기기마다 값이 달라질 수 있는 삼각함수는 쓰지 않는다. */
const SIM = (() => {
  const D = Object.assign({}, typeof module !== 'undefined' ? require('./data.js') : { UNITS, FACTIONS, TIERS, TRAITS, AURAS, MAP, PACE, FIRST, MARCH, PINCER, squadCost, DETS, FIELDS, GROUND, detsOf });
  D.squadCostOf = q => D.squadCost(q);
  const { W, H } = D.MAP, DT = 0.1, TMAX = 130, HEAT = 75;
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const root = (a, n) => { for (let i = 0; i < n; i++) a = Math.sqrt(a); return a; }; // 2^n 제곱근
  const dist = (a, b) => { const x = a.x - b.x, y = a.y - b.y; return Math.sqrt(x * x + y * y); };

  // 유닛마다 가진 칸이 달라서 그대로 읽으면 느리다. 모든 칸을 채운 사본으로 계산한다
  const NUM = ['tok', 'cost', 'n', 'hp', 'sh', 'ar', 'dm', 'cd', 'rg', 'min', 'sp', 'sz', 'row', 'splash', 'lob', 'dot', 'heal', 'guard', 'stun', 'rootT', 'rootB', 'shred', 'spawn', 'big', 'blink', 'leap', 'fly', 'pure', 'pen', 'cone', 'line', 'chain', 'ramp', 'boom', 'mark', 'build', 'kite', 'decoy', 'pull', 'haste', 'charm', 'dig', 'gulp', 'swoop', 'hook', 'infect', 'fear', 'zone', 'hide', 'link', 'raise', 'taunt'];
  const full = u => { const o = { f: u.f, name: u.name, pref: u.pref || '' }; for (const k of NUM) o[k] = u[k] || 0; return o; };
  const TK = Object.keys(D.TRAITS);

  /* 모델 하나의 실제 능력치. 화면의 능력치 표도 이 함수를 쓴다. */
  function stats(q, lead) {
    const u = D.UNITS[q.u], s = { hp: u.hp, sh: u.sh || 0, ar: u.ar, dm: u.dm || 0, cd: u.cd, rg: u.rg, sp: u.sp * D.PACE, sz: u.sz, heal: u.heal || 0, guard: u.guard ? 13 : 0, splash: u.splash || 0, splashK: 1, dot: u.dot || 0, spawn: u.spawn || 0, stun: u.stun || 0, cc: u.big ? .8 : 1, pw: 1, kh: 1, tr: {} };
    for (const t of TK) s.tr[t] = 0;
    if (!lead || !q.tier) return s;
    const T = D.TIERS[q.tier], c = u.cost / u.n, inv = T.cost / c;
    const kh = 1 + inv * T.hpE, kd = 1 + inv * T.dpE, r = Math.sqrt(kd);
    s.pw = r; s.kh = kh; if (u.boom) s.cd *= 3; s.hp *= kh; s.sh *= kh; s.dm *= r; s.heal *= r; s.guard *= r; s.dot *= r; s.cd = Math.max(.18, s.cd / r); if (s.spawn) s.spawn /= r;
    s.dm *= Math.max(1, (u.cd / r) / s.cd < 1 ? s.cd / (u.cd / r) : 1);
    s.stun *= root(kd, 2); s.ar += T.ar; s.cc = Math.min(s.cc, T.cc); s.sz *= T.scale;
    if (s.rg < 12) s.rg += q.tier === 'boss' ? 2 : 1;
    for (const t of q.tr || []) s.tr[t] = 1;
    if (s.tr.plate) s.ar += 4;
    if (s.tr.tough) { s.hp *= 1.35; s.sh *= 1.35; }
    if (s.tr.fury) { s.cd /= 1.35; if (s.spawn) s.spawn /= 1.35; }
    if (s.tr.reach) s.rg = Math.max(s.rg * 1.35, s.rg + 4);
    if (s.tr.swift) s.sp *= 1.5;
    if (s.tr.blast && !s.splash) { s.splash = 6; s.splashK = .6; }
    else if (s.tr.blast) s.splash *= 1.45;
    return s;
  }

  /* 부대의 대형: 모델마다 가운데에서 얼마나 떨어져 서는가. 배치 화면도 이 함수로 자리를 잰다 */
  const FORM = {};
  function form(k) {
    if (FORM[k]) return FORM[k]; const u = D.UNITS[k], n = u.n, per = n > 8 ? 6 : n > 4 ? 4 : n, gap = Math.max(3.4, u.sz * 1.7) * .9, rows = Math.ceil(n / per), at = [];
    for (let i = 0; i < n; i++) { const row = (i / per) | 0, c = Math.min(per, n - row * per); at.push([((i % per) - (c - 1) / 2) * gap, (row - (rows - 1) / 2) * gap]); }
    return FORM[k] = { at, hw: (Math.min(n, per) - 1) / 2 * gap + u.sz * 1.1, hh: Math.max(4.6, (rows - 1) / 2 * gap + u.sz * 1.1) };
  }

  /* a: [아래 아미, 위 아미]. 부대마다 자기 쪽에서 본 자리 x, y 가 있어야 한다. first: 선공인 쪽(0, 1), 없으면 -1. rec 가 있으면 화면용 사건을 rec.ev 에 쌓는다. */
  function create(a, seed, rec, field = 0, first = -1) {
    const F = (D.FIELDS[field] || D.FIELDS[0]).p, RKS = F.filter(p => p.k === 'rock'), SOFT = F.filter(p => p.k !== 'rock'), G = D.GROUND;
    const dn = a.map(x => x.d || D.detsOf(x.f)[0]), dv = dn.map(d => D.DETS[d]), is = (s, d) => dn[s] === d;
    const U = {}; for (const k in D.UNITS) U[k] = full(D.UNITS[k]);
    const R = rng(seed), S = { t: 0, over: false, win: -1, m: [], sq: [[], []], tl: [], ks: [], ev: [], lob: [], pts0: [0, 0], first: null, bossDead: [null, null], zones: [], fallen: [[], []], spawned: [0, 0], met: [99, 99], back: [], tun: {}, field, regen: [0, 0], ccIn: [0, 0] };
    const rank = (s, y) => s === 0 ? y : H - y;
    let k_ = 0;
    const mk = (side, si, q, lead, x, y, sum) => {
      const u = U[q.u], st = stats(q, lead);
      const e = { id: S.m.length, side, si, q, u, lead, sum, tier: lead ? q.tier : null, x, y, px: x, py: y, hx: x, hy: y, hp: st.hp, mhp: st.hp, sh: st.sh, msh: st.sh, st, ar: st.ar, cool: R() * st.cd, tg: null, re: R() * .5, still: 0, hurt: 9, fr: 0, stun: 0, rootT: 0, slow: 0, dot: 0, dotT: 0, dotS: null, dead: false, wp: null, fx: side === 0 ? 1 : -1, act: 0, pts: 0, bl: 2, off: 0, cf: 0, cfS: null, fear: 0, fearS: null, mk: 0, mkA: 0, inf: 0, infS: null, rk: 0, life: 0, fl: 0, hid: !!u.hide, sk: 0, sm: 0, spw: 0, gd: 0, rv: 0, rt: null, lp: 0, guard: 0, arm: 0, rz: 0, at: 0, cv: 0, mi: 1, av: 0, fm: 0, fmt: -9, sl: 0, gr: 0, wk: 0, vh: 0, ct: 0, pt: -9, pdx: 0, pdy: 0 };
      if (u.line) e.cool = st.cd;
      if (u.dig) { e.off = u.dig + k_ * .15; }
      if (u.build) e.sk = u.build - 2; if (u.decoy) e.sk = u.decoy - 1; if (u.gulp || u.hook || u.fear) e.sk = 2;
      if (q.ord === 'flank' && u.sp && !u.dig) e.wp = { x: x < W / 2 ? 8 : W - 8, k: 0 };
      if (u.sp && !sum && q.ord === 'flank' && is(side, 'tunnel') && !u.fly && !u.dig) { e.off = dv[side].at + (k_ % 6) * .1; e.wp = null; e.at = 1; }
      if (u.sp && is(side, 'walk')) st.sp *= 1 + dv[side].sp;
      if (is(side, 'armor') && u.big) st.sp *= 1 + dv[side].sp;
      if (is(side, 'choir')) st.stun *= 1 + dv[side].time;
      if (lead && st.tr.drop) { e.off = 5; e.wp = null; }
      S.m.push(e); return e;
    };
    for (let s = 0; s < 2; s++) a[s].sq.forEach((q, i) => {
      const u = U[q.u], f = form(q.u), n = u.n;
      const log = { u: q.u, q, side: s, i, cost: D.squadCostOf(q), dealt: 0, blocked: 0, over: 0, taken: 0, kill: 0, heal: 0, first: null, dead: null, n, lost: 0, cc: 0, miss: 0, bdead: null, back: 0, made: 0 };
      S.sq[s].push(log); S.pts0[s] += log.cost;
      for (let k = 0; k < n; k++) {
        const lead = k === 0 && !!q.tier, x = q.x + f.at[k][0] + (R() - .5), y = q.y + f.at[k][1] + (R() - .5);
        k_ = k; const e = mk(s, i, q, lead, s === 0 ? x : W - x, rank(s, y), false);
        e.pts = lead ? log.cost - u.cost + u.cost / n : u.cost / n;
      }
    });
    k_ = 0;
    const M = S.m; let A = M; const log = e => S.sq[e.side][e.si];
    const cred = e => log(e.cf > 0 && e.cfS ? e.cfS : e); // 홀린 유닛이 낸 피해는 홀린 쪽의 공이다
    const foe = (a, b) => a.cf > 0 ? b.side === a.side && b !== a : b.side !== a.side;
    const fields = { haste: [[], []], link: [[], []] };
    for (const e of M) { if (e.u.haste) fields.haste[e.side].push(e); if (e.u.link) fields.link[e.side].push(e); }
    const nearF = (l, e, r) => { for (const b of l) if (!b.dead && !b.off && b !== e && dist(b, e) < r) return b; return null; };
    // 어디에 얼마나 뭉쳐 있는지: 8칸 눈금마다 점수를 더해 둔다
    let dens = null, densT = -9;
    const DW = ((W / 8) | 0) + 3, DH = ((H / 8) | 0) + 3, dk = o => ((o.x / 8) | 0) + 1 + (((o.y / 8) | 0) + 1) * DW;
    const crowd = o => { if (S.t - densT > .45) { densT = S.t; dens = [new Float64Array(DW * DH), new Float64Array(DW * DH)]; for (const p of A) if (!p.dead && !p.off) dens[p.side][dk(p)] += Math.min(p.pts, 25); } const d = dens[o.side], k = dk(o); return d[k] + .6 * (d[k - 1] + d[k + 1] + d[k - DW] + d[k + DW]); };
    const summon = (e, u, x, y, n) => { if (S.spawned[e.side] >= 60) return null; S.spawned[e.side]++; const z = mk(e.side, e.si, { u, x: e.q.x, y: e.q.y, ord: 'adv' }, false, Math.min(W - 3, Math.max(3, x)), Math.min(H - 3, Math.max(3, y)), true); log(e).made++; ev('add', { id: z.id }); return z; };
    const ev = rec ? (k, o) => S.ev.push(Object.assign({ k, t: S.t }, o)) : () => {};
    let heat = 1;
    // 두 점 사이를 바위가 막고 있는가
    const blk = (p, o) => { for (const c of RKS) { const dx = o.x - p.x, dy = o.y - p.y, l2 = dx * dx + dy * dy || 1; let k = ((c.x - p.x) * dx + (c.y - p.y) * dy) / l2; if (k <= 0 || k >= 1) continue; const x = p.x + dx * k - c.x, y = p.y + dy * k - c.y, r = c.a * .9; if (x * x + y * y < r * r) return true; } return false; };
    const direct = e => RKS.length > 0 && !e.u.fly && !e.u.lob && e.st.rg >= 12;
    // 묶인 시간은 이미 묶여 있던 만큼을 빼고 센다
    const held = (src, e, k, cur) => { const v = Math.max(0, k - Math.max(0, cur)); cred(src).cc += v; S.ccIn[e.side] += v * e.pts; };
    const bits = m => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
    const range = e => is(e.side, 'base') && e.still > 1.5 && e.st.rg > 12 ? e.st.rg * (1 + dv[e.side].rg) : e.st.rg;
    const stuckNow = e => e.stun > 0 || e.rootT > 0 || e.cf > 0 || e.fear > 0;
    const auras = [[], []];
    for (const e of M) if (e.tier === 'boss' && e.q.aura) auras[e.side].push(e);
    const near = (list, e, k, r) => { for (const b of list) if (!b.dead && !b.off && b.q.aura === k && dist(b, e) < r) return true; return false; };

    function kill(e, src) {
      if (e.st.tr.revive && !e.rv) { e.rv = 1; e.hp = e.mhp * .4; e.dotT = 0; e.stun = 0; ev('revive', { id: e.id }); return; }
      e.dead = true; e.hp = 0; const l = log(e);
      if (!e.sum) l.lost++;
      if (src) { cred(src).kill += e.pts; if (is(src.side, 'apex') && !src.dead && (src.u.big || src.tier) && e.side !== src.side) { const v = dv[src.side], w = Math.min(2, .4 + e.pts / 25); src.gr = Math.min(v.max, src.gr + v.up * w); const h = Math.min(src.mhp - src.hp, src.mhp * v.heal * w); src.hp += h; cred(src).heal += h; } }
      if (is(e.side, 'spread') && !e.u.tok && S.zones.length < 90) { const v = dv[e.side], r = v.r + (e.u.big ? 3 : 0); S.zones.push({ x: e.x, y: e.y, r, t0: S.t, end: S.t + v.t, side: e.side, src: e, dps: v.dps }); ev('zone', { x: e.x, y: e.y, r, d: v.t, side: e.side }); }
      if (e.inf > 0 && e.infS && e.side !== e.infS.side && !e.u.tok) for (let i = 0; i < (e.pts > 60 ? 4 : 2); i++) summon(e.infS, 'swarm', e.x + (R() - .5) * 5, e.y + (R() - .5) * 5);
      if (e.u.f === 'pla' && !e.sum && !e.lead && !e.u.big && !e.rz) { e.at = S.t; S.fallen[e.side].push(e); }
      ev('die', { id: e.id, by: src ? src.id : -1 });
      if (!e.sum && !M.some(o => !o.dead && !o.sum && o.side === e.side && o.si === e.si)) { l.dead = S.t; ev('wipe', { side: e.side, si: e.si }); if (is(e.side, 'tide') && l.n >= 4 && !l.re) { l.re = 1; S.back.push({ at: S.t + dv[e.side].wait, side: e.side, si: e.si, q: e.q, n: Math.max(2, Math.round(l.n * dv[e.side].part)) }); } }
      if (e.tier === 'boss') { S.bossDead[e.side] = S.t; l.bdead = S.t; ev('boss', { side: e.side, id: e.id }); }
      if (e.u.f === 'mon') for (const o of A) if (!o.dead && o.side === e.side && o.u.f === 'mon' && dist(o, e) < 13) o.fr = 3;
    }
    function hurt(src, e, dm, o) {
      if (e.dead || e.off) return;
      const l = src ? cred(src) : null, le = log(e);
      let d = dm * heat;
      if (e.mk > 0) d *= 1 + e.mkA;
      if (src && !o.dot) {
        // 협공: 1.5초 안에 서로 반대쪽에서 맞으면 더 아프다
        { const x = src.x - e.x, y = src.y - e.y; if (S.t - e.pt < 1.5 && x * e.pdx + y * e.pdy < 0) d *= 1 + D.PINCER; else { e.pt = S.t; e.pdx = x; e.pdy = y; } }
        const s = src.side; if (dn[s] === 'choir' && stuckNow(e)) d *= 1 + dv[s].dmg;
        else if (dn[s] === 'focus' && e.side !== s) { if (S.t - e.fmt > 1.5) e.fm = 0; e.fm |= 1 << src.si; e.fmt = S.t; d *= 1 + dv[s].per * Math.min(dv[s].max, bits(e.fm) - 1); }
        if (!o.melee) { if (e.cv && !src.u.cone) { const b = d * G.cover; d -= b; } if (e.vh) d *= 1 - dv[e.side].cov; }
      }
      if (e.still > 1.5 && (dn[e.side] === 'base' && e.st.rg > 12 || dn[e.side] === 'deep')) d *= 1 - dv[e.side].def;
      if (o.melee && e.u.fly && src && !src.u.fly) d *= .35;
      if (!o.dot) {
        const ar = Math.max(0, e.ar) * (src ? (src.u.pure ? 0 : 1) * (src.u.pen || 1) * (src.st.tr.pierce ? .3 : 1) : 1), d2 = Math.max(d - ar, d * .12);
        if (l) l.blocked += d - d2; d = d2;
      }
      if (auras[e.side].length && near(auras[e.side], e, 'ward', 26)) d *= .85;
      if (e.arm > 0) d *= .4;
      if (!o.lk && !e.u.link && fields.link[e.side].length) { const c = nearF(fields.link[e.side], e, 18); if (c) { const p = d * Math.min(.45, c.u.link * c.st.pw); d -= p; hurt(src, c, p * .55 / heat, { dot: 1, lk: 1 }); if (e.dead) return; } }
      e.hurt = 0; if (e.hid) e.hid = false;
      let real = 0;
      if (e.sh > 0) { const a = Math.min(e.sh, d); e.sh -= a; d -= a; real += a; }
      const b = Math.min(e.hp, d); e.hp -= b; real += b; if (l) { l.over += d - b; l.dealt += real; if (l.first === null) l.first = S.t; }
      le.taken += real;
      if (src && !src.dead) {
        if (src.st.tr.drain && !o.dot) { const h = Math.min(real * .25, src.mhp - src.hp); src.hp += h; l.heal += h; }
        if (e.st.tr.barbs && o.melee && !o.ref) hurt(e, src, real * .5, { ref: 1, dot: 1 });
      }
      if (e.hp <= 0 && !e.dead) kill(e, src);
      else if (dn[e.side] === 'slip' && !e.sl && !e.sum && e.hp < e.mhp * dv[e.side].at && e.stun <= 0) { const v = dv[e.side]; e.sl = 1; ev('blink', { x: e.x, y: e.y }); e.y += (e.side ? -1 : 1) * v.back; e.y = Math.min(H - 4, Math.max(4, e.y)); e.px = e.x; e.py = e.y; e.sh = Math.max(e.sh, e.msh * v.sh); e.stun = v.rest; e.rootT = 0; e.lp = 0; e.re = 0; ev('blink', { x: e.x, y: e.y }); }
    }
    function onHit(src, e, dm, o) {
      const u = src.u, st = src.st;
      if (dn[src.side] === 'walk' && !src.wk && !e.u.fly && !src.sum) { src.wk = 1; const k = dv[src.side].hold * e.st.cc; held(src, e, k, e.rootT); e.rootT = Math.max(e.rootT, k); }
      if (u.infect) { e.inf = u.infect; e.infS = src; }
      hurt(src, e, dm, o); if (e.dead) return;
      if (u.mark) { e.mk = 4; e.mkA = Math.min(.5, u.mark * st.pw); }
      if (u.charm && !e.u.tok) { const k = u.charm * Math.sqrt(st.pw) * e.st.cc * (dn[src.side] === 'choir' ? 1 + dv[src.side].time : 1); held(src, e, k, e.cf); e.cf = k; e.cfS = src; e.tg = null; e.re = 0; e.wp = null; ev('charm', { id: e.id }); }
      if (u.rootB && !e.u.fly) { const k = u.rootB * e.st.cc; held(src, e, k, e.rootT); e.rootT = Math.max(e.rootT, k); }
      if (u.shred) e.ar = Math.max(-2, e.ar - u.shred * (src.tier ? 1.5 : 1) * (o.k || 1));
      if (st.dot) { if (st.dot >= e.dot || e.dotT <= 0) { e.dot = st.dot; e.dotS = src; } e.dotT = 4; }
      if (st.stun) { const k = st.stun * e.st.cc; held(src, e, k, e.stun); e.stun = Math.max(e.stun, k); ev('stun', { id: e.id }); }
      if (u.rootT && !e.u.fly) { const k = u.rootT * e.st.cc; held(src, e, k, e.rootT); e.rootT = Math.max(e.rootT, k); }
      if (st.tr.chill) e.slow = 2;
    }
    function strike(src, e, x, y) {
      const st = src.st, u = src.u, melee = st.rg < 12 && !u.fly;
      let dm = st.dm * (.85 + R() * .3);
      if (src.hid) { src.hid = false; dm *= 3; ev('snap', { id: src.id }); }
      if (u.ramp) { if (src.rt === e) src.rk++; else { src.rt = e; src.rk = 0; } dm *= Math.min(u.ramp, 1 + src.rk * .25); }
      if (u.cone || u.line) {
        const dx = x - src.x, dy = y - src.y, l = Math.sqrt(dx * dx + dy * dy) || 1, nx = dx / l, ny = dy / l;
        if (u.line) ev('beam', { a: src.id, x: src.x + nx * st.rg, y: src.y + ny * st.rg });
        for (const o of A) if (!o.dead && !o.off && foe(src, o)) {
          const ox = o.x - src.x, oy = o.y - src.y, f = ox * nx + oy * ny, s = Math.abs(ox * ny - oy * nx);
          if (f < -1 || f > st.rg + 1 + o.st.sz) continue;
          if (u.line && RKS.length && !o.u.fly && blk(src, o)) continue;
          if (u.line ? s < u.line + o.st.sz * .5 : s < 1.5 + f * .55 + o.st.sz * .3) onHit(src, o, o === e || u.cone ? dm : dm * .8, {});
        }
        return;
      }
      if (u.chain) {
        const hit = [e], pts = [src.x, src.y]; let c = e, n = u.chain + (st.pw > 1.25 ? 2 : 0);
        while (c && n-- > 0) { pts.push(c.x, c.y); const at = c; onHit(src, c, dm, {}); dm *= .8; c = null; let bs = 15; for (const o of A) if (!o.dead && !o.off && foe(src, o) && !hit.includes(o)) { const d = dist(o, at); if (d < bs) { bs = d; c = o; } } if (c) hit.push(c); }
        ev('bolt', { p: pts, side: src.side }); return;
      }
      if (st.splash) {
        if (e && !e.dead && dist(e, { x, y }) < st.splash + e.st.sz) onHit(src, e, dm, { melee }); else cred(src).miss++;
        for (const o of M) if (o !== e && !o.dead && !o.off && foe(src, o)) { const d = dist(o, { x, y }) - o.st.sz * .5; if (d < st.splash) onHit(src, o, dm * st.splashK * (d < st.splash * .5 ? .85 : .55), { melee, k: .5 }); }
        if (u.pull) for (const o of A) if (!o.dead && !o.off && !o.u.tok && foe(src, o)) { const d = dist(o, { x, y }); if (d < st.splash * 1.3) { const k = u.pull * (o.tier ? o.st.cc * .7 : o.u.big ? .35 : 1); o.x += (x - o.x) * k; o.y += (y - o.y) * k; o.still = 0; } }
      } else if (e && !e.dead) onHit(src, e, dm, { melee });
      if (u.zone) { S.zones.push({ x, y, r: 9, t0: S.t, end: S.t + u.zone, side: src.side, src, dps: 7 * st.pw }); ev('zone', { x, y, r: 9, d: u.zone, side: src.side }); }
      if (u.boom && !src.tier && !src.dead) kill(src, null);
      if (u.swoop) src.fl = 1;
    }
    const fast = e => e.u.sp;
    function pick(e) {
      const dir = direct(e), foc = is(e.side, 'focus'); const pf = e.u.pref, rg = range(e), melee = rg < 12, back = e.q.ord === 'flank' || (e.lead && e.st.tr.drop);
      let best = null, bs = 1e9;
      for (const o of A) {
        if (o.dead || o.off || o.hid || !foe(e, o)) continue;
        const d = dist(e, o); if (e.u.min && d < e.u.min) continue;
        let s = d;
        let inR = d - o.st.sz < rg; if (inR && dir && !o.u.fly && blk(e, o)) { inR = false; s += 10; }
        if (o.cv && !melee) s += 5; if (foc && S.t - o.fmt < 1.5 && inR) s -= 12;
        if (!inR) s += melee ? 0 : 25;
        if (pf === 'big') s -= inR ? Math.min(45, o.hp / 9) : Math.min(18, o.hp / 25);
        else if (pf === 'fast' && inR) s -= fast(o) * 2;
        else if (pf === 'cluster') s -= Math.min(60, crowd(o) * .35) * (inR ? 1 : .4);
        else if (pf === 'value') s -= (inR ? 1 : .45) * (o.cf > 0 && e.u.charm ? -60 : (o.tier ? 35 : 0) + Math.min(35, o.pts * .4));
        else if (!melee && inR) s -= (1 - o.hp / o.mhp) * 8;
        if (back || pf === 'back') { if (o.st.rg > 25 || o.u.heal || o.u.spawn) s -= 34; }
        if (o === e.tg) s -= 6;
        if (o.u.taunt) s -= 16; if (o.mk > 0 && !melee) s -= 14; if (melee && o.u.fly && !e.u.fly) s += 24;
        if (s < bs) { bs = s; best = o; }
      }
      return best;
    }
    function ally(e) { // 치료, 방벽 대상
      let best = null, bs = e.u.heal ? .995 : 1e9;
      for (const o of A) if (!o.dead && !o.off && o.side === e.side && o !== e) {
        const d = dist(e, o);
        if (e.u.heal) { const s = o.hp / o.mhp + d / 400; if (o.hp < o.mhp && s < bs) { bs = s; best = o; } }
        else { const s = d + (o.hurt < 2 ? -30 : 0) + (o.guard > 20 ? 40 : 0); if (d < e.u.guard && s < bs) { bs = s; best = o; } }
      }
      return best;
    }
    // 유닛마다 하나씩 있는 재주. e.sk 가 다 차면 쓴다
    function special(e, u, t) {
      const pw = e.st.pw, L = log(e);
      if (u.build && e.sk >= u.build / pw) { let n = 0; for (const o of A) if (!o.dead && o.side === e.side && o.si === e.si && o.q.u === 'gun') n++; if (n < 3) { e.sk = 0; const z = summon(e, 'gun', e.x + (R() - .5) * 6, e.y + (e.side ? 5 : -5)); if (z) { z.hp = z.mhp = z.mhp * pw; z.st.dm *= pw; } } }
      else if (u.decoy && e.sk >= u.decoy / pw) { let n = 0; for (const o of A) if (!o.dead && o.side === e.side && o.si === e.si && o.q.u === 'ghost') n++; if (n < 6) { e.sk = 0; for (let i = 0; i < 2; i++) { const z = summon(e, 'ghost', e.x + (i ? 5 : -5), e.y + (e.side ? 9 : -9)); if (z) z.hp = z.mhp = z.mhp * pw; } } }
      else if (u.gulp && e.sk >= u.gulp / pw) { let b = null, bs = 0; for (const o of A) if (!o.dead && !o.off && foe(e, o) && !o.tier && !o.u.big && !o.u.fly && !o.u.tok && o.hp + o.sh <= 170 * pw && dist(o, e) < e.st.rg + e.st.sz + 2) { const s = o.hp + o.sh + o.pts; if (s > bs) { bs = s; b = o; } } if (b) { e.sk = 0; const v = b.hp + b.sh; cred(e).dealt += v; log(b).taken += v; const h = Math.min(e.mhp - e.hp, v * .8); e.hp += h; L.heal += h; ev('gulp', { a: e.id, x: b.x, y: b.y }); kill(b, e); } }
      else if (u.hook && e.sk >= u.hook / pw) { let b = null, bs = -1; for (const o of A) if (!o.dead && !o.off && !o.hid && foe(e, o) && !o.u.fly && !o.u.tok) { const d = dist(o, e); if (d < 14 || d > 66) continue; const s = Math.min(90, o.pts) + (o.st.rg > 25 || o.u.heal ? 25 : 0) + (o.tier ? 30 : 0) + R() * 10; if (s > bs) { bs = s; b = o; } } if (b) { e.sk = 0; const d = dist(b, e), k = (d - 7) / d * b.st.cc; ev('hook', { a: e.id, x: b.x, y: b.y, b: b.id }); b.x += (e.x - b.x) * k; b.y += (e.y - b.y) * k; b.stun = Math.max(b.stun, 1 * b.st.cc); b.still = 0; b.wp = null; e.tg = b; e.re = 1.5; L.cc += b.st.cc; S.ccIn[b.side] += b.st.cc * b.pts; } }
      else if (u.fear && e.sk >= u.fear / pw) { let n = 0; for (const o of A) if (!o.dead && !o.off && foe(e, o) && !o.u.tok && dist(o, e) < 18) { n++; const k = 1.6 * o.st.cc; held(e, o, k, o.fear); o.fear = Math.max(o.fear, k); o.fearS = e; o.tg = null; } if (n) { e.sk = 0; ev('roar', { x: e.x, y: e.y }); } }
      else if (u.raise && e.sk >= u.raise / pw) { const l = S.fallen[e.side]; let b = null, bs = 45; for (const o of l) { const d = dist(o, e); if (t - o.at < 25 && d < bs) { bs = d; b = o; } } if (b) { e.sk = 0; l.splice(l.indexOf(b), 1); b.dead = false; b.rz = 1; b.hp = b.mhp * .7; b.sh = 0; b.pts *= .5; b.tg = null; b.re = 0; b.stun = .4; b.dotT = b.rootT = b.slow = b.fear = b.cf = b.mk = b.inf = 0; b.hid = false; const lb = log(b); lb.lost--; lb.dead = null; L.back++; ev('raise', { a: e.id, id: b.id }); } }
    }
    const grid = new Map();
    function step() {
      if (S.over) return;
      S.t += DT; const t = S.t; A = M.filter(e => !e.dead); heat = t > HEAT ? 1 + (t - HEAT) * .05 : 1;
      for (let i = S.lob.length - 1; i >= 0; i--) { const l = S.lob[i]; if (t >= l.at) { S.lob.splice(i, 1); ev('boom', { x: l.x, y: l.y, r: l.src.st.splash, u: l.src.q.u, side: l.src.side }); strike(l.src, l.e, l.x, l.y); } }
      if (S.zones.length && Math.round(t / DT) % 3 === 0) { S.zones = S.zones.filter(z => z.end > t); for (const o of A) if (!o.dead && !o.off && !o.u.fly) { let b = null; for (const z of S.zones) if (o.side !== z.side && (!b || z.dps > b.dps) && dist(o, z) < z.r) b = z; if (b) { o.slow = Math.max(o.slow, .5); hurt(b.src, o, b.dps * DT * 3, { dot: 1 }); } } }
      for (let i = S.back.length - 1; i >= 0; i--) if (t >= S.back[i].at) { const b = S.back[i]; S.back.splice(i, 1); const cx = b.q.x; for (let j = 0; j < b.n; j++) { const x = cx + (j % 6 - 2.5) * 3.2, y = H - 5 - ((j / 6) | 0) * 3.5, z = mk(b.side, b.si, { u: b.q.u, x: b.q.x, y: b.q.y, ord: 'adv' }, false, b.side === 0 ? x : W - x, rank(b.side, y), true); S.sq[b.side][b.si].back++; ev('add', { id: z.id }); } ev('tide', { side: b.side, si: b.si }); }
      const tick = Math.round(t / DT), flip = tick % 2, n = M.length;
      for (let ii = 0; ii < n; ii++) {
        const e = M[flip ? n - 1 - ii : ii];
        if (e.dead) continue;
        e.px = e.x; e.py = e.y;
        if (e.off) {
          if (t >= e.off) {
            const tn = e.at === 1 && !e.dead && is(e.side, 'tunnel') && e.q.ord === 'flank' && !(e.lead && e.st.tr.drop), key = e.side + '/' + e.si, dig = e.u.dig || tn; e.off = 0; let b = null, bs = -1; e.at = 0;
            if (tn && S.tun[key]) b = S.tun[key]; else
            for (const o of A) if (!o.dead && !o.off && o.side !== e.side) { const s = dig && !tn ? crowd(o) + R() * 12 : (e.side === 0 ? H - o.y : o.y) + (o.st.rg > 25 ? 40 : 0); if (s > bs) { bs = s; b = o; } }
            if (b) { e.x = Math.min(W - 5, Math.max(5, b.x + (R() - .5) * 8)); e.y = Math.min(H - 4, Math.max(4, b.y + (e.side === 0 ? 1 : -1) * (dig ? 2 : 6))); }
            if (tn && b && !S.tun[key]) S.tun[key] = { x: b.x, y: b.y + (e.side ? 1 : -1) * 6 };
            e.px = e.x; e.py = e.y; e.re = 0;
            for (const o of A) if (!o.dead && !o.off && o.side !== e.side && dist(o, e) < (dig ? 9 : 12)) { o.stun = Math.max(o.stun, (tn ? .4 : dig ? .9 : 1.8) * o.st.cc); if (dig && !tn) hurt(e, o, e.st.dm * .8, {}); }
            e.arm = tn ? dv[e.side].arm : dig ? 1.5 : 6; ev(dig ? 'dig' : 'drop', { id: e.id, x: e.x, y: e.y });
          }
          continue;
        }
        e.hurt += DT; if (e.arm > 0) e.arm -= DT; if (e.fr > 0) e.fr -= DT; if (e.slow > 0) e.slow -= DT; if (e.act > 0) e.act -= DT; if (e.mk > 0) e.mk -= DT; if (e.inf > 0) e.inf -= DT; if (e.cf > 0) { e.cf -= DT; if (e.cf <= 0) { e.tg = null; e.re = 0; } }
        if (e.u.taunt) { e.life += DT; if (e.life > 13) { e.dead = true; ev('die', { id: e.id, by: -1 }); continue; } }
        if (e.hid && t > 38) e.hid = false;
        if ((tick + e.id) % 3 === 0) {
          e.cv = 0; e.mi = 1; if (!e.u.fly) for (const p of SOFT) { const x = e.x - p.x, y = e.y - p.y; if (p.k === 'ruin') { if (Math.abs(x) < p.a * .5 && Math.abs(y) < p.b * .5) { if (e.u.big) e.mi = Math.min(e.mi, G.big); else e.cv = 1; } } else if (x * x / (p.a * p.a) + y * y / (p.b * p.b) < 1) e.mi = G.mire; }
          if (dn[e.side] === 'armor') { e.vh = 0; if (!e.u.big && !e.u.fly) for (const o of A) if (!o.dead && !o.off && o.u.big && !o.u.fly && o.side === e.side && dist(o, e) < dv[e.side].r) { e.vh = 1; break; } }
        }
        if (e.dotT > 0) { e.dotT -= DT; hurt(e.dotS, e, e.dot * DT, { dot: 1 }); if (e.dead) continue; }
        if (e.u.f === 'pla' && e.hp < e.mhp) { const h = Math.min(e.mhp - e.hp, e.mhp * .009 * DT * (dn[e.side] === 'deep' && e.still > 2 ? 1 + dv[e.side].regen : 1)); e.hp += h; S.regen[e.side] += h; }
        if (e.msh && e.hurt > 4 && e.sh < e.msh) { const h = Math.min(e.msh - e.sh, e.msh * .14 * DT); e.sh += h; S.regen[e.side] += h; }
        if (e.tier === 'boss' && e.q.aura === 'summon') { e.sm = (e.sm || 0) + DT; if (e.sm > 5) { e.sm = 0; if (S.spawned[e.side] < 60) { S.spawned[e.side]++; const z = mk(e.side, e.si, e.q, false, e.x + (R() - .5) * 8, e.y, true); z.u = U[e.q.u]; z.hp = z.mhp = z.mhp * Math.min(1, 14 / (z.u.cost / z.u.n)); z.st.dm *= Math.min(1, 14 / (z.u.cost / z.u.n)); ev('add', { id: z.id }); } } }
        if (e.stun > 0) { e.stun -= DT; e.still = 0; continue; }
        // 소환
        if (e.fear > 0) { e.fear -= DT; e.still = 0; if (e.rootT <= 0 && e.fearS) { const x = e.x - e.fearS.x, y = e.y - e.fearS.y, l = Math.sqrt(x * x + y * y) || 1; e.x += x / l * e.st.sp * DT; e.y += y / l * e.st.sp * DT; } else e.rootT -= DT; continue; }
        if (e.cf > 0 && e.u.heal) continue;
        const u = e.u;
        if (u.build || u.decoy || u.gulp || u.hook || u.fear || u.raise) { e.sk += DT * (e.fr > 0 ? 1.35 : 1); special(e, u, t); }
        if (e.u.spawn) { e.spw += DT; if (e.spw >= e.st.spawn) { e.spw = 0; if (S.spawned[e.side] < 60) { S.spawned[e.side]++; const z = mk(e.side, e.si, { u: 'swarm', x: e.q.x, y: e.q.y, ord: 'adv' }, false, e.x + (R() - .5) * 5, e.y + (e.side ? 4 : -4), true); ev('add', { id: z.id }); } } }
        // 방벽
        if (e.u.guard) { e.gd = (e.gd || 0) + DT; if (e.gd >= 1.2) { const o = ally(e); if (o) { e.gd = 0; o.sh = Math.min(o.sh + e.st.guard, o.msh + e.st.guard * 3); o.guard = o.sh; log(e).heal += e.st.guard; ev('heal', { a: e.id, b: o.id }); } } }
        let hx = 0, hy = 0, go = false, sp = e.st.sp * (e.fr > 0 ? 1.25 : 1) * (e.slow > 0 ? .6 : 1) * e.mi;
        let rate = 1 + e.gr; if (e.side === first && t < D.FIRST.t) rate *= 1 + D.FIRST.rate;
        if (dn[e.side] === 'veil' && e.sh > 1) rate *= 1 + dv[e.side].rate;
        if (e.fr > 0) rate *= 1.35; if (e.slow > 0) rate *= .8;
        if (e.u.f === 'mil' && e.st.rg > 12 && (e.still > 1.5 || dn[e.side] === 'armor' && e.u.big)) rate *= 1.25;
        const bd = S.bossDead[e.side]; if (bd !== null && t - bd < 8) rate *= .8;
        if (auras[e.side].length && near(auras[e.side], e, 'lead', 26)) rate *= 1.15;
        if (auras[1 - e.side].length && near(auras[1 - e.side], e, 'dread', 26)) rate *= .75;
        if (fields.haste[e.side].length && !u.haste) { const c = nearF(fields.haste[e.side], e, 20); if (c) rate *= 1 + Math.min(.4, u === c.u ? 0 : c.u.haste * c.st.pw); }
        e.cool -= DT * rate;
        if (e.u.heal) {
          e.re -= DT; if (e.re <= 0 || !e.tg || e.tg.dead) { e.tg = ally(e); e.re = .5; }
          const o = e.tg;
          if (o) { const d = dist(e, o); if (d > e.st.rg * .8) { hx = o.x - e.x; hy = o.y - e.y; go = true; } if (d <= e.st.rg && e.cool <= 0 && o.hp < o.mhp) { const h = Math.min(e.st.heal * (o.tier === 'boss' ? .5 : 1), o.mhp - o.hp); o.hp += h; log(e).heal += h; if (log(e).first === null) log(e).first = t; e.cool = e.st.cd; e.act = .25; ev('heal', { a: e.id, b: o.id }); } }
          else { let b = null, bs = 1e9; for (const p of A) if (!p.dead && p.side === e.side && !p.u.heal) { const d = dist(p, e); if (d < bs) { bs = d; b = p; } } if (b && bs > 14) { hx = b.x - e.x; hy = b.y - e.y; go = true; } if (!b) { hy = e.side ? 1 : -1; go = true; } }
        } else {
          // 우회 길잡이
          if (e.wp) {
            const ty = e.side === 0 ? (e.wp.k ? 34 : e.y) : (e.wp.k ? H - 34 : e.y);
            if (!e.wp.k && Math.abs(e.x - e.wp.x) < 3) e.wp.k = 1;
            else if (e.wp.k && Math.abs(e.y - ty) < 4) e.wp = null;
            if (e.wp && t > 32) e.wp = null;
            if (e.wp && (e.re -= DT) <= 0) { e.re = .4; for (const o of A) if (!o.dead && !o.off && o.side !== e.side && dist(o, e) < 9) { e.wp = null; break; } }
            if (e.wp) { hx = e.wp.x - e.x; hy = ty - e.y; go = true; if (!e.wp.k) hy = (e.side ? 1 : -1) * Math.abs(hx) * .4; }
          }
          // 적을 만나기 전까지는 놓은 대형 그대로 곧장 나아간다. 그래서 앞줄이 앞에, 놓은 줄이 그 줄에 남는다
          if (!e.ct) { if (e.q.ord !== 'adv' || e.sum || e.hurt < 2 || t > S.met[e.side] + D.MARCH.turn || t > 30) e.ct = 1; }
          if (!e.wp || e.st.rg > 12) {
            e.re -= DT; if (!e.tg || e.tg.dead || e.tg.off || e.re <= 0) { e.tg = pick(e); e.re = .45 + R() * .15; }
            const o = e.tg;
            if (o) {
              const d = dist(e, o) - o.st.sz * .5 - e.st.sz * .3;
              if (e.hid && d < 13 && d > e.st.rg) { e.lp = Math.max(e.lp || 0, .35); }
              if (d <= range(e) && !(direct(e) && !o.u.fly && blk(e, o))) {
                if (e.cool <= 0 && !e.u.taunt) {
                  e.cool = e.st.cd; e.act = .22; if (o.x !== e.x) e.fx = o.x > e.x ? 1 : -1;
                  if (log(e).first === null && !e.sum) log(e).first = t;
                  if (e.u.lob) { log(e).shot = (log(e).shot || 0) + 1; S.lob.push({ at: t + e.u.lob, src: e, e: o, x: o.x, y: o.y }); ev('lob', { a: e.id, x: o.x, y: o.y, d: e.u.lob }); }
                  else { ev('hit', { a: e.id, b: o.id }); if (e.st.splash && (e.st.rg > 12 || e.u.fly)) ev('boom', { x: o.x, y: o.y, r: e.st.splash, u: e.q.u, side: e.side }); strike(e, o, o.x, o.y); if (e.dead) continue; }
                }
                if (!e.wp) go = false;
                if (e.u.kite && d < e.u.kite && !e.wp) { hx = e.x - o.x; hy = e.y - o.y; go = true; }
              } else if (!e.wp) {
                const hold = (e.q.ord === 'hold' && t < 40 || !e.u.sp) && !(e.st.rg < 12 && d < 20);
                if (!e.ct && d < D.MARCH.see) { e.ct = 1; if (S.met[e.side] > t) S.met[e.side] = t; for (const m of A) if (m.side === e.side && m.si === e.si) m.ct = 1; }
                if (!hold) { hx = o.x - e.x; hy = o.y - e.y; go = true; if (!e.ct) { hx = 0; hy = e.side ? 1 : -1; sp = Math.min(sp, D.MARCH.sp * (dn[e.side] === 'walk' ? 1 + dv[e.side].sp : 1)); } }
                e.bl -= DT;
                if (!hold && e.u.blink && e.bl <= 0 && d < e.u.blink) { e.bl = 9; ev('blink', { id: e.id, x: e.x, y: e.y }); const k = (d - 1) / dist(e, o); e.x += hx * k; e.y += hy * k; e.px = e.x; e.py = e.y; go = false; ev('blink', { id: e.id, x: e.x, y: e.y }); }
                else if (e.u.leap && d < e.u.leap && d > 5 && e.bl <= 0) { e.lp = Math.min(1.2, d / 42); e.bl = 6; ev('leap', { id: e.id }); }
              }
            } else if (!e.wp && t > 2) { hy = e.side ? 1 : -1; go = true; }
          }
          if (e.fl > 0) { e.fl -= DT; if (e.tg) { hx = e.x - e.tg.x; hy = e.y - e.tg.y; go = true; } }
          if (e.hid) sp *= .6;
          if (e.lp > 0) { e.lp -= DT; sp = 42; }
        }
        if (go && e.rootT <= 0) { let l = Math.sqrt(hx * hx + hy * hy) || 1;
          // 바위를 만나면 한쪽을 정해 돌아간다. 도는 동안 방향을 바꾸지 않아서 제자리에서 떨지 않는다
          if (RKS.length && !e.u.fly && e.lp <= 0) { let c = null, cd = 1e9; for (const p of RKS) { const x = p.x - e.x, y = p.y - e.y, d = Math.sqrt(x * x + y * y), r = p.a + Math.min(3.5, e.st.sz * .7); if (d < r + 7 && d < cd && l > d - p.a && (x * hx + y * hy) > 0 && Math.abs(x * hy - y * hx) / l < r) { cd = d; c = p; } }
            if (c) { const x = c.x - e.x, y = c.y - e.y; if (!e.av) { const z = x * hy - y * hx; e.av = Math.abs(z) / l > .4 ? (z > 0 ? 1 : -1) : e.id % 2 ? 1 : -1; } hx = -y * e.av; hy = x * e.av; const r = c.a + Math.min(3.5, e.st.sz * .7); if (cd < r + .5) { hx -= x * .25; hy -= y * .25; } l = Math.sqrt(hx * hx + hy * hy) || 1; } else e.av = 0; }
          e.x += hx / l * sp * DT; e.y += hy / l * sp * DT; e.still = 0; if (Math.abs(hx) > 2) e.fx = hx > 0 ? 1 : -1; }
        else e.still += DT;
        if (e.rootT > 0) e.rootT -= DT;
      }
      // 서로 겹치지 않게 밀어내기
      grid.clear();
      for (const e of M) if (!e.dead && !e.off) { const k = ((e.x / 9) | 0) + ((e.y / 9) | 0) * 100; let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(e); }
      for (const [k, c] of grid) for (const dk of [0, 1, 99, 100, 101]) {
        const c2 = grid.get(k + dk); if (!c2) continue;
        for (let i = 0; i < c.length; i++) for (let j = dk ? 0 : i + 1; j < c2.length; j++) {
          const a1 = c[i], b1 = c2[j]; if (!a1.u.fly !== !b1.u.fly) continue; const m = (a1.st.sz + b1.st.sz) * (a1.side === b1.side ? .78 : .7), dx = b1.x - a1.x, dy = b1.y - a1.y, d2 = dx * dx + dy * dy;
          if (d2 < m * m) { const d = Math.sqrt(d2) || .01, p = (m - d) * .35 / d, wa = b1.st.sz / (a1.st.sz + b1.st.sz); a1.x -= (dx || .1) * p * wa * 2; a1.y -= dy * p * wa * 2; b1.x += (dx || .1) * p * (1 - wa) * 2; b1.y += dy * p * (1 - wa) * 2; }
        }
      }
      for (const e of M) { if (e.x < 3) e.x = 3; else if (e.x > W - 3) e.x = W - 3; if (e.y < 3) e.y = 3; else if (e.y > H - 3) e.y = H - 3; }
      if (RKS.length) for (const e of M) if (!e.dead && !e.off && !e.u.fly && e.lp <= 0) for (const c of RKS) { const x = e.x - c.x, y = e.y - c.y, r = c.a + Math.min(3.5, e.st.sz * .5), d2 = x * x + y * y; if (d2 < r * r) { const d = Math.sqrt(d2); if (d < .01) e.x += r; else { e.x = c.x + x / d * r; e.y = c.y + y / d * r; } } }
      const k = Math.round(t / DT);
      if (k % 5 === 0) {
        const p = [0, 0], al = [0, 0];
        for (const e of M) if (!e.dead && !e.u.tok) { al[e.side]++; p[e.side] += e.pts * (e.hp / e.mhp * .5 + .5); }
        S.tl.push([t, p[0], p[1]]); if (rec) S.ks.push(S.sq.map(l => l.map(q => q.kill)));
        const aliveReal = s => al[s] > 0 || S.back.some(b => b.side === s);
        if (!aliveReal(0) || !aliveReal(1) || t >= TMAX) {
          S.over = true; S.left = p;
          S.win = !al[0] && !al[1] ? -1 : !al[1] ? 0 : !al[0] ? 1 : p[0] === p[1] ? -1 : p[0] > p[1] ? 0 : 1; ev('end', {});
        }
      }
    }
    S.step = step; return S;
  }
  function run(a, seed, field = 0, first = -1, until = 999) { const S = create(a, seed, false, field, first); while (!S.over && S.t < until) S.step(); if (!S.over) { const l = S.tl[S.tl.length - 1]; S.left = [l[1], l[2]]; } return S; } // until: 컴퓨터가 배치를 어림할 때 중간까지만 본다
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  return { create, run, stats, form, hash, rng, W, H, DT, TMAX };
})();
if (typeof module !== 'undefined') module.exports = SIM;
