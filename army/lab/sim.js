/* 전투 계산. 화면과 무관하게 돌아가고, 같은 두 아미와 같은 판 번호면 언제나 같은 결과가 나온다.
   기기마다 값이 달라질 수 있는 삼각함수는 쓰지 않는다. 유닛은 build.js 가 효과 블록으로 만들어 준 것이고, 여기에는 부품 이름이 나오지 않는다. */
const SIM = (() => {
  const D = Object.assign({}, typeof module !== 'undefined' ? require('./data.js') : { UNITS, FACTIONS, MAP, PACE, FIRST, MARCH, PINCER, DETS, FIELDS, GROUND, DICE, FLEE, clampP, detsOf });
  const B = typeof module !== 'undefined' ? require('./build.js').BUILD : BUILD;
  const { W, H } = D.MAP, DT = 0.1, TMAX = 130, HEAT = 75;
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const root = (a, n) => { for (let i = 0; i < n; i++) a = Math.sqrt(a); return a; }; // 2^n 제곱근
  const dist = (a, b) => { const x = a.x - b.x, y = a.y - b.y; return Math.sqrt(x * x + y * y); };

  // 디태치먼트가 종족별로 다르다. 없는 것은 견줄 때 늘 거짓이 된다
  /* 유닛 하나의 능력치. 화면의 능력치 표와 배치 화면도 이 함수를 쓴다 */
  const stats = q => { const u = B.def(q.u); return { hp: u.hp, sh: u.sh, ar: u.ar, ev: u.ev, def: Math.max(0, u.ar) * D.DICE.def, sp: u.sp * D.PACE, sz: u.sz, rg: u.rg, ws: u.ws, dps: u.dps }; };

  /* 부대의 대형: 모델마다 가운데에서 얼마나 떨어져 서는가. 배치 화면도 이 함수로 자리를 잰다 */
  const FORM = {};
  let forms = 0;
  function form(k) {
    if (FORM[k]) return FORM[k]; if (++forms > 4000) { forms = 0; for (const x in FORM) delete FORM[x]; } const u = B.def(k), n = u.n, per = n > 8 ? 6 : n > 4 ? 4 : n, gap = Math.max(3.4, u.sz * 1.7) * .9, rows = Math.ceil(n / per), at = [];
    for (let i = 0; i < n; i++) { const row = (i / per) | 0, c = Math.min(per, n - row * per); at.push([((i % per) - (c - 1) / 2) * gap, (row - (rows - 1) / 2) * gap]); }
    return FORM[k] = { at, hw: (Math.min(n, per) - 1) / 2 * gap + u.sz * 1.1, hh: Math.max(4.6, (rows - 1) / 2 * gap + u.sz * 1.1) };
  }

  /* a: [아래 아미, 위 아미]. 부대마다 자기 쪽에서 본 자리 x, y 가 있어야 한다. first: 선공인 쪽(0, 1), 없으면 -1. rec 가 있으면 화면용 사건을 rec.ev 에 쌓는다. */
  /* show: 구경방. 승패 없이 이어지고, 다 쓰러진 쪽은 잠시 뒤 처음 자리에 다시 선다 */
  function create(a, seed, rec, field = 0, first = -1, show = false) {
    const F = (D.FIELDS[field] || D.FIELDS[0]).p, RKS = F.filter(p => p.k === 'rock'), SOFT = F.filter(p => p.k !== 'rock'), G = D.GROUND;
    const dn = a.map(x => x.d || D.detsOf(x.f)[0]), dv = dn.map(d => D.DETS[d]), is = (s, d) => dn[s] === d;
    const R = rng(seed), S = { t: 0, over: false, win: -1, m: [], sq: [[], []], tl: [], ks: [], ev: [], lob: [], pts0: [0, 0], first: null, zones: [], fallen: [[], []], spawned: [0, 0], met: [99, 99], back: [], tun: {}, field, regen: [0, 0], ccIn: [0, 0], ret: [-1, -1], out: [0, 0] };
    const rank = (s, y) => s === 0 ? y : H - y;
    let k_ = 0; const AK = ['haste', 'link', 'slow', 'burn', 'cover'], fields = {}; for (const k of AK) fields[k] = [[], []];
    const mk = (side, si, q, x, y, lab) => {
      const u = B.def(q.u), sum = lab !== undefined;
      const e = { id: S.m.length, side, si, q, u, sum, lab: lab || '', x, y, px: x, py: y, hp: u.hp, mhp: u.hp, sh: u.sh, msh: u.sh, st: u, ar: u.ar, sp: u.sp * D.PACE, ws: u.ws.map((w, i) => ({ w, cool: R() * w.cd, tg: null, re: i * .13, rk: 0, rt: null })), tm: u.act.map(a => Math.min(a.every - 1, a.every * .6)), tg: null, re: R() * .5, still: 0, hurt: 9, fr: 0, stun: 0, rootT: 0, slow: 0, dot: 0, dotT: 0, dotS: null, dotL: '', dead: false, wp: null, fx: side === 0 ? 1 : -1, act: 0, pts: 0, bl: 2, off: 0, cf: 0, cfS: null, fear: 0, fearS: null, mk: 0, mkA: 0, inf: 0, infS: null, infT: '', life: 0, cfL: '', infL: '', hid: !!u.hide, amb: u.hide, lp: 0, ld: 0, arm: 0, rz: 0, at: 0, cv: 0, mi: 1, av: 0, fm: 0, fmt: -9, gr: 0, fe: 0, wk: 0, vh: 0, ct: 0, pt: -9, pdx: 0, pdy: 0, ph: 0, phu: 0, fv: 0, bm: 0, run: 0, rmT: 0, eg: 0, par: -1, chd: 0, ew: 0 };
      if (u.ws[0] && u.ws[0].line) e.ws[0].cool = u.ws[0].cd;
      if (u.dig) e.off = (sum ? S.t + u.dig : u.dig) + k_ * .15;
      if (q.ord === 'flank' && u.sp && !u.dig && !sum) e.wp = { x: x < W / 2 ? 8 : W - 8, k: 0 };
      if (u.sp && !sum && q.ord === 'flank' && is(side, 'tunnel') && !u.fly && !u.dig) { e.off = dv[side].at + (k_ % 6) * .1; e.wp = null; e.at = 1; }
      if (is(side, 'walk')) e.sp *= 1 + dv[side].sp;
      if (is(side, 'armor') && u.big) e.sp *= 1 + dv[side].sp;
      S.m.push(e); for (const x of u.au) for (const k of AK) if (x[k]) { fields[k][side].push([e, x]); } return e;
    };
    for (let s = 0; s < 2; s++) a[s].sq.forEach((q, i) => {
      const u = B.def(q.u), f = form(q.u), n = u.n;
      const log = { u: q.u, q, side: s, i, cost: q.ks ? q.ks.reduce((t, k) => t + B.def(k).cost, 0) : u.cost, dealt: 0, blocked: 0, over: 0, taken: 0, kill: 0, heal: 0, first: null, dead: null, n, lost: 0, cc: 0, miss: 0, shot: 0, dodge: 0, bounce: 0, ex: 0, va: 0, back: 0, made: 0, by: {} };
      S.sq[s].push(log); S.pts0[s] += log.cost;
      for (let k = 0; k < n; k++) { const x = q.x + f.at[k][0] + (R() - .5), y = q.y + f.at[k][1] + (R() - .5); k_ = k; if (q.ks) { const e = mk(s, i, { ...q, u: q.ks[k] }, s === 0 ? x : W - x, rank(s, y)); e.pts = e.u.cost; e.man = q.ids[k]; e.kp = 0; e.kn = 0; e.wl = e.u.elite ? 1 : 0; } else mk(s, i, q, s === 0 ? x : W - x, rank(s, y)).pts = u.cost / n; }
    });
    k_ = 0;
    const M = S.m, raisers = [0, 1].map(s => a[s].sq.some(q => B.def(q.u).act.some(x => x.b === 'raise'))); let A = M; const log = e => S.sq[e.side][e.si];
    const cred = e => log(e.cf > 0 && e.cfS ? e.cfS : e); // 홀린 유닛이 낸 피해는 홀린 쪽의 공이다
    const foe = (a, b) => a.cf > 0 ? b.side === a.side && b !== a : b.side !== a.side;
    // 부품마다 한 일을 적는다. d 준 피해, k 잡은 점수, h 회복, x 막은 피해, c 묶은 초
    const labOf = (e, lab) => e.cf > 0 && e.cfL ? e.cfL : e.lab || lab;
    const by = (l, id, k, v) => { if (!id) return; const o = l.by[id] || (l.by[id] = { d: 0, k: 0, h: 0, x: 0, c: 0 }); o[k] += v; };
    const nearF = (l, e, k) => { let b = null; for (const c of l) { const o = c[0]; if (!o.dead && !o.off && o !== e && (!b || c[1][k] > b[1][k]) && dist(o, e) < c[1].r) b = c; } return b; };
    // 어디에 얼마나 뭉쳐 있는지: 8칸 눈금마다 점수를 더해 둔다
    let dens = null, densT = -9;
    const DW = ((W / 8) | 0) + 3, DH = ((H / 8) | 0) + 3, dk = o => ((o.x / 8) | 0) + 1 + (((o.y / 8) | 0) + 1) * DW;
    const crowd = o => { if (S.t - densT > .45) { densT = S.t; dens = [new Float64Array(DW * DH), new Float64Array(DW * DH)]; for (const p of A) if (!p.dead && !p.off) dens[p.side][dk(p)] += Math.min(p.pts, 25); } const d = dens[o.side], k = dk(o); return d[k] + .6 * (d[k - 1] + d[k + 1] + d[k - DW] + d[k + DW]); };
    const summon = (e, u, x, y, lab, pts = 3) => { if (S.spawned[e.side] >= 90) return null; S.spawned[e.side]++; const z = mk(e.side, e.si, { u, x: e.q.x, y: e.q.y, ord: 'adv' }, Math.min(W - 3, Math.max(3, x)), Math.min(H - 3, Math.max(3, y)), lab); z.par = e.id; z.pts = pts; z.ct = 1; log(e).made++; ev('add', { id: z.id }); return z; };
    const ev = rec ? (k, o) => S.ev.push(Object.assign({ k, t: S.t }, o)) : () => {};
    let heat = 1;
    // 두 점 사이를 바위가 막고 있는가
    const blk = (p, o) => { for (const c of RKS) { const dx = o.x - p.x, dy = o.y - p.y, l2 = dx * dx + dy * dy || 1; let k = ((c.x - p.x) * dx + (c.y - p.y) * dy) / l2; if (k <= 0 || k >= 1) continue; const x = p.x + dx * k - c.x, y = p.y + dy * k - c.y, r = c.a * .9; if (x * x + y * y < r * r) return true; } return false; };
    const direct = (e, w) => RKS.length > 0 && !e.u.fly && !w.lob && w.rg >= 12;
    // 묶인 시간은 이미 묶여 있던 만큼을 빼고 센다
    const held = (src, e, k, cur, lab) => { const v = Math.max(0, k - Math.max(0, cur)), l = cred(src); l.cc += v; by(l, src.lab || lab, 'c', v); S.ccIn[e.side] += v * e.pts; };
    const longer = s => dn[s] === 'choir' ? 1 + dv[s].time : 1;
    const bits = m => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
    const range = (e, w) => { let r = w.rg; if (r > 12 && e.still > 1.5) { if (dn[e.side] === 'base') r *= 1 + dv[e.side].rg; if (e.u.dugR) r *= 1 + e.u.dugR; } return r; };
    const stuckNow = e => e.stun > 0 || e.rootT > 0 || e.cf > 0 || e.fear > 0;
    function kill(e, src, lab) {
      const u = e.u;
      if (u.flip && !e.fv) { e.fv = 1; e.hp = e.mhp * .2; e.dotT = 0; e.stun = .8; e.inf = 0; by(log(e), u.labs.flip, 'h', e.hp); ev('revive', { id: e.id }); return; }
      e.dead = true; e.hp = 0; const l = log(e);
      if (!e.sum) l.lost++;
      if (src && src.side !== e.side) { let o = src; while (o && o.man == null) o = M[o.par]; if (o) { o.kp += e.pts; if (!e.sum) o.kn++; if (e.wl) o.slew = 1; } } // 누가 잡았는지는 개체에게 남는다. 새끼나 포탑이 잡은 것은 어미의 공이다
      if (src && src !== e) { const c = cred(src); c.kill += e.pts; by(c, labOf(src, lab), 'k', e.pts); if (src.side !== e.side && !src.dead) { if (src.u.feast && src.fe < src.u.feastM) src.fe = Math.min(src.u.feastM, src.fe + src.u.feast); if (is(src.side, 'apex') && src.u.big) { const v = dv[src.side], w = Math.min(2, .4 + e.pts / 25); src.gr = Math.min(v.max, src.gr + v.up * w); const h = Math.min(src.mhp - src.hp, src.mhp * v.heal * w); src.hp += h; c.heal += h; } } }
      if (is(e.side, 'spread') && !u.tok && S.zones.length < 90) { const v = dv[e.side], r = v.r + (u.big ? 3 : 0); addZone(e, e.x, e.y, r, v.t, v.dps, ''); }
      if (e.inf > 0 && e.infS && e.side !== e.infS.side && !u.tok) { const s = e.infS; for (let i = 0; i < (e.pts > 70 ? 2 : 1); i++) summon(s, tokOf(e.infT, s), e.x + (R() - .5) * 3, e.y + (R() - .5) * 3, s.lab || s.u.labs['hit.infest'] || e.infL); }
      if (raisers[e.side] && !e.sum && !u.big && !e.rz) { e.at = S.t; S.fallen[e.side].push(e); }
      ev('die', { id: e.id, by: src ? src.id : -1 });
      if (u.blast && !e.bm) burst(e, 1);
      if (u.split) for (let i = 0; i < u.split.n; i++) summon(e, u.split.tok, e.x + (R() - .5) * 4, e.y + (R() - .5) * 4, e.lab || u.split.lab);
      if (!e.sum && !M.some(o => !o.dead && !o.sum && o.side === e.side && o.si === e.si)) { l.dead = S.t; ev('wipe', { side: e.side, si: e.si }); if (is(e.side, 'tide') && l.n >= 4 && !l.re) { l.re = 1; S.back.push({ at: S.t + dv[e.side].wait, side: e.side, si: e.si, q: e.q, n: Math.max(2, Math.round(l.n * dv[e.side].part)) }); } }
      if (u.f === 'bug') for (const o of A) if (!o.dead && o.side === e.side && o.u.f === 'bug' && dist(o, e) < 13) o.fr = 3;
    }
    const tokOf = (t, s) => t[0] === '%' || t[0] === '!' || t[0] === '#' ? t : '%' + t + '.' + (s.u.size || 's') + '.' + s.u.f;
    const addZone = (src, x, y, r, t, dps, lab) => { if (S.zones.length > 110) return; S.zones.push({ x, y, r, t0: S.t, end: S.t + t, side: src.side, src, dps, lab }); ev('zone', { x, y, r, d: t, side: src.side }); };
    /* 폭발. 무기의 효과가 함께 실린다 */
    function burst(e, k) {
      const b = e.u.blast; ev('boom', { x: e.x, y: e.y, r: b.r, c: 'blast', side: e.side }); if (b.zone) addZone(e, e.x, e.y, b.r, b.zone, 6, b.lab);
      for (const o of M) if (!o.dead && !o.off && foe(e, o)) { const d = dist(o, e) - o.st.sz * .5; if (d < b.r) { effs(e, o, e.u.ew, .8, b.lab); hurt(e, o, b.dm * k * (d < b.r * .5 ? 1 : .6), { lab: b.lab }); } }
    }
    /* 내려앉거나 솟거나 들이받은 순간: 폭발, 포효, 은신, 허물, 무기 효과가 여기서 터진다 */
    function impact(e, r, dm, st) {
      const u = e.u; for (const o of A) if (!o.dead && !o.off && foe(e, o) && dist(o, e) < r + o.st.sz * .5) { if (st) o.stun = Math.max(o.stun, st * o.st.cc); effs(e, o, u.ew, .7, u.ws[0] && u.ws[0].lab); if (dm) hurt(e, o, dm, { lab: u.labs.dig || u.labs.leap || u.labs.blink || u.labs.ram }); }
      if (e.dead) return; u.act.forEach((a, i) => { if (a.b === 'roar' || a.b === 'quake') act(e, a, i, true); }); if (u.phase) e.ph = Math.max(e.ph, u.phase); if (u.hide) { e.hid = true; e.amb = Math.max(1.6, u.hide * .7); }
      if (u.blast && !e.bm) { burst(e, 1); const c = e.mhp * .5; if (e.hp <= c) { e.bm = 1; kill(e, null); } else e.hp -= c; }
    }
    /* 맞은 적에게 묻는 효과 */
    function effs(src, e, h, k, lab) {
      if (e.dead) return; const cc = e.st.cc;
      if (h.root && !e.u.fly) { const t = h.root * cc * k; held(src, e, t, e.rootT, lab); e.rootT = Math.max(e.rootT, t); }
      if (h.shred) e.ar = Math.max(-2, e.ar - h.shred * k);
      if (h.burn) { const b = h.burn * (k < 1 ? .8 : 1); if (b >= e.dot || e.dotT <= 0) { e.dot = b; e.dotS = src; e.dotL = src.lab || lab; } e.dotT = 4; }
      if (h.stun) { const t = h.stun * cc * k * longer(src.side); held(src, e, t, e.stun, lab); e.stun = Math.max(e.stun, t); ev('stun', { id: e.id }); }
      if (h.slow) e.slow = Math.max(e.slow, h.slow * k); if (h.mark) { e.mk = 4; e.mkA = h.mark; }
      if (h.infest) { e.inf = 6; e.infS = src; e.infT = h.infest; e.infL = lab; }
    }
    /* 두 번 굴린다: 맞는가, 뚫는가. 못 움직이는 적은 피하지 못한다. 기대한 값(ex)도 적어 두어 운이 어땠는지 나중에 말해 준다 */
    function pass(src, e, acc, pen, dm, lab) {
      const l = cred(src), le = log(e), p = D.clampP(acc - (e.stun > 0 || e.rootT > 0 ? 0 : e.u.ev)), q = D.clampP(pen - Math.max(0, e.ar) * D.DICE.def); l.shot++; l.ex += p * q; l.va += p * q * (1 - p * q);
      if (R() >= p) { l.dodge++; if (e.u.labs.evade) by(le, e.u.labs.evade, 'x', dm * D.DICE.dm * .3); ev('miss', { id: e.id, a: src.id }); return false; }
      if (R() >= q) { l.bounce++; l.blocked += dm * D.DICE.dm; if (e.u.labs.armor) by(le, e.u.labs.armor, 'x', dm * D.DICE.dm * .4); ev('bounce', { id: e.id, a: src.id }); return false; } return true;
    }
    function hurt(src, e, dm, o) {
      if (e.dead || e.off) return;
      const l = src ? cred(src) : null, le = log(e), lab = src ? labOf(src, o.lab) : '', u = e.u;
      if (src && src !== e && !o.dot && !o.ok && !pass(src, e, 1.1, .95, dm, o.lab)) { if (o.melee) e.eg = 1.2; return; }
      let d = dm * heat * (o.dot ? 1 : D.DICE.dm);
      if (e.mk > 0) d *= 1 + e.mkA;
      if (src && !o.dot) {
        // 협공: 1.5초 안에 서로 반대쪽에서 맞으면 더 아프다. 뒤쪽에 무기가 있으면 등을 지킨다
        const x = src.x - e.x, y = src.y - e.y; if (S.t - e.pt < 1.5 && x * e.pdx + y * e.pdy < 0) { if (!u.rear) d *= 1 + D.PINCER; } else { if (e.rn && !u.rear) d *= 1 + D.PINCER; // 달아나는 등은 늘 뒤통수다
          e.pt = S.t; e.pdx = x; e.pdy = y; }
        const s = src.side; if (dn[s] === 'choir' && stuckNow(e)) d *= 1 + dv[s].dmg;
        if (!o.melee) { if (e.cv && !o.cone) d *= 1 - G.cover; if (e.vh) d *= 1 - dv[e.side].cov; if (fields.cover[e.side].length) { const c = nearF(fields.cover[e.side], e, 'cover') || (u.au.length && fields.cover[e.side].find(c => c[0] === e)); if (c) { const v = d * c[1].cover; d -= v; by(log(c[0]), c[1].lab, 'x', v); } } }
        if (u.guardF || u.guardR) { const g = e.tg, a = g ? (g.x - e.x) * x + (g.y - e.y) * y : (e.side ? 1 : -1) * y, k = a >= 0 ? u.guardF : u.guardR; if (k) { by(le, e.lab || u.labs.guard, 'x', d * k); d *= 1 - k; } }
      }
      if (e.still > 1.5) { if (dn[e.side] === 'base' && u.rg > 12 || dn[e.side] === 'deep') d *= 1 - dv[e.side].def; if (u.dugK) { by(le, u.labs.dug, 'x', d * u.dugK); d *= 1 - u.dugK; } }
      if (o.melee && u.fly && src && !src.u.fly) d *= u.big ? .7 : .35; // 큰 몸은 낮게 떠서 근접도 어지간히 닿는다
      if (e.arm > 0) d *= .4; if (e.ph > 0) { by(le, u.labs.phase, 'x', d * .75); d *= .25; }
      if (!o.lk && fields.link[e.side].length) { const c = nearF(fields.link[e.side], e, 'link'); if (c && !(u.au.length && u.au.some(a => a.link))) { const p = d * Math.min(.45, c[1].link); d -= p; by(log(c[0]), c[1].lab, 'x', p); hurt(src, c[0], p * .55 / heat, { dot: 1, lk: 1, lab }); if (e.dead) return; } }
      if (o.melee && !o.ref) e.eg = 1.2;
      e.hurt = 0; if (e.hid && !o.dot) e.hid = false;
      let real = 0;
      if (e.sh > 0) { const a = Math.min(e.sh, d); e.sh -= a; d -= a; real += a; if (u.labs.shield) by(le, u.labs.shield, 'x', a); }
      const b = Math.min(e.hp, d); e.hp -= b; real += b; if (l) { l.over += d - b; l.dealt += real; by(l, lab, 'd', real); if (l.first === null) l.first = S.t; }
      le.taken += real; if (u.taunt) by(le, e.lab, 'x', real);
      if (src && !src.dead) {
        if (o.suck) { const h = Math.min(real * o.suck, src.mhp - src.hp); src.hp += h; l.heal += h; by(l, src.u.labs['hit.suck'] || lab, 'h', h); }
        if (u.thorns && o.melee && !o.ref) { effs(e, src, u.ew, .5, u.labs.thorns); hurt(e, src, real * u.thorns, { ref: 1, dot: 1, lab: u.labs.thorns }); }
      }
      if (e.hp <= 0 && !e.dead) kill(e, src, o.lab);
      else if (u.phase && !e.phu && e.hp < e.mhp * .5) { e.phu = 1; e.ph = u.phase; ev('blink', { x: e.x, y: e.y }); }
    }
    function onHit(src, e, dm, o, w) {
      const h = w.hit; if (!pass(src, e, w.acc, w.pen, dm, w.lab)) { e.hurt = Math.min(e.hurt, .5); if (o.melee) e.eg = 1.2; return; }
      if (dn[src.side] === 'walk' && !src.wk && !e.u.fly && !src.sum) { src.wk = 1; const k = dv[src.side].hold * e.st.cc; held(src, e, k, e.rootT); e.rootT = Math.max(e.rootT, k); }
      if (h.infest) { e.inf = 6; e.infS = src; e.infT = h.infest; e.infL = w.lab; }
      if (h.devour && !e.u.big && e.hp - dm * D.DICE.dm < e.mhp * h.devour * 2 && e.hp < 260) { const v = e.hp + e.sh, hl = Math.min(src.mhp - src.hp, v * .5); cred(src).dealt += v; by(cred(src), src.lab || w.lab, 'd', v); by(cred(src), src.lab || w.lab, 'h', hl); log(e).taken += v; src.hp += hl; ev('gulp', { a: src.id, x: e.x, y: e.y }); e.fv = 1; kill(e, src, w.lab); return; }
      hurt(src, e, dm, { melee: o.melee, ok: 1, suck: h.suck, lab: w.lab, cone: w.cone }); if (e.dead) return;
      effs(src, e, h, o.k || 1, w.lab); if (h.push && !e.u.big) { const x = e.x - src.x, y = e.y - src.y, l = Math.sqrt(x * x + y * y) || 1; e.x += x / l * h.push; e.y += y / l * h.push; }
    }
    /* 무기 하나로 때린다. k: 메아리일 때의 세기 */
    function strike(src, e, x, y, g, k = 1) {
      const u = src.u, w = g.w, h = w.hit, melee = w.rg < 12 && !u.fly, rg = range(src, w);
      let dm = w.dm * k * (.85 + R() * .3);
      if (src.hid) { src.hid = false; dm *= src.amb; ev('snap', { id: src.id }); }
      if (w.ramp) { if (g.rt === e) g.rk++; else { g.rt = e; g.rk = 0; } dm *= Math.min(w.ramp, 1 + g.rk * .25); }
      if (u.echo && k === 1) S.lob.push({ at: S.t + .5, src, e, x, y, g, k: u.echo });
      if (w.cone || w.line) {
        const dx = x - src.x, dy = y - src.y, l = Math.sqrt(dx * dx + dy * dy) || 1, nx = dx / l, ny = dy / l;
        if (w.line) ev('beam', { a: src.id, x: src.x + nx * rg, y: src.y + ny * rg });
        for (const o of A) if (!o.dead && !o.off && foe(src, o)) {
          const ox = o.x - src.x, oy = o.y - src.y, f = ox * nx + oy * ny, s = Math.abs(ox * ny - oy * nx);
          if (f < -1 || f > rg + 1 + o.st.sz || w.low && o.u.fly) continue;
          if (w.line && RKS.length && !o.u.fly && blk(src, o)) continue;
          if (w.line ? s < w.line + o.st.sz * .5 : s < 1.5 + f * .55 + o.st.sz * .3) onHit(src, o, o === e || w.cone ? dm : dm * .8, { melee }, w);
        }
        return;
      }
      if (w.chain) {
        const hit = [e], pts = [src.x, src.y]; let c = e, n = w.chain;
        while (c && n-- > 0) { pts.push(c.x, c.y); const at = c; if (!c.dead) onHit(src, c, dm, {}, w); dm *= .8; c = null; let bs = 15; for (const o of A) if (!o.dead && !o.off && foe(src, o) && !hit.includes(o)) { const d = dist(o, at); if (d < bs) { bs = d; c = o; } } if (c) hit.push(c); }
        ev('bolt', { p: pts, side: src.side }); return;
      }
      if (w.splash) {
        if (e && !e.dead && dist(e, { x, y }) < w.splash + e.st.sz) onHit(src, e, dm, { melee }, w); else cred(src).miss++;
        for (const o of M) if (o !== e && !o.dead && !o.off && foe(src, o)) { const d = dist(o, { x, y }) - o.st.sz * .5; if (d < w.splash) onHit(src, o, dm * (d < w.splash * .5 ? .85 : .55), { melee, k: .5 }, w); }
        if (h.pull) for (const o of A) if (!o.dead && !o.off && !o.u.tok && foe(src, o)) { const d = dist(o, { x, y }); if (d < w.splash * 1.3) { const q = h.pull * (o.u.big ? .35 : 1); o.x += (x - o.x) * q; o.y += (y - o.y) * q; o.still = 0; } }
      } else if (e && !e.dead) onHit(src, e, dm, { melee }, w);
      if (h.zone && k === 1) addZone(src, x, y, w.splash ? w.splash * 1.6 : 6, h.zone, 4.5 * Math.pow(w.dm / 6, .7), w.lab);
      if (h.lay && k === 1) summon(src, tokOf(h.lay, src), x + (R() - .5) * 4, y + (R() - .5) * 4, src.lab || w.lab, 1);
    }
    const fast = e => e.u.sp;
    function pick(e, g) {
      const w = g.w, dir = direct(e, w), pf = w.pref, rg = range(e, w), melee = rg < 12, back = e.q.ord === 'flank';
      let best = null, bs = 1e9;
      for (const o of A) {
        if (o.dead || o.off || o.hid || !foe(e, o) || w.low && o.u.fly) continue;
        const d = dist(e, o); if (w.min && d < w.min) continue;
        let s = d;
        let inR = d - o.st.sz < rg; if (inR && dir && !o.u.fly && blk(e, o)) { inR = false; s += 10; }
        if (o.cv && !melee) s += 5;
        if (!inR) s += melee ? 0 : 25;
        if (pf === 'big') s -= inR ? Math.min(45, o.hp / 9) : Math.min(18, o.hp / 25);
        else if (pf === 'cluster') s -= Math.min(60, crowd(o) * .35) * (inR ? 1 : .4);
        else if (pf === 'value') s -= (inR ? 1 : .45) * Math.min(45, o.pts * .4);
        else if (!melee && inR) s -= (1 - o.hp / o.mhp) * 8;
        if (back || pf === 'back') { if (o.st.rg > 25 || o.u.aid) s -= 34; }
        if (o === g.tg) s -= 6;
        if (o.u.taunt) s -= 16; if (o.mk > 0 && !melee) s -= 14; if (melee && o.u.fly && !e.u.fly) s += 24;
        if (s < bs) { bs = s; best = o; }
      }
      return best;
    }
    const kids = (e, u) => { let n = 0; for (const o of A) if (!o.dead && o.par === e.id && o.q.u === u) n++; return n; };
    /* 때가 되면 하는 일. 효과 블록 하나가 하나씩이고, 한 유닛이 여럿을 함께 가질 수 있다. free: 내려앉으며 덤으로 터진 것 */
    function act(e, a, i, free) {
      const L = log(e), lab = e.lab || a.lab, cc = longer(e.side); let ok = false;
      if (a.b === 'spawn') { if (kids(e, a.tok) < a.max) { ok = true; summon(e, a.tok, e.x + (R() - .5) * 6, e.y + (e.side ? 4 : -4), lab); } }
      else if (a.b === 'grab') { let b = null, bs = -1; for (const o of A) if (!o.dead && !o.off && !o.hid && foe(e, o) && !o.u.fly && !o.u.tok) { const d = dist(o, e); if (d < 14 || d > a.r) continue; const s = Math.min(90, o.pts) + (o.st.rg > 25 || o.u.aid ? 25 : 0) + R() * 10; if (s > bs) { bs = s; b = o; } } if (b) { ok = true; const d = dist(b, e), k = (d - 7) / d * b.st.cc; ev('hook', { a: e.id, x: b.x, y: b.y, b: b.id }); b.x += (e.x - b.x) * k; b.y += (e.y - b.y) * k; const t = 1.1 * b.st.cc; held(e, b, t, b.stun, lab); b.stun = Math.max(b.stun, t); b.still = 0; b.wp = null; e.tg = b; e.re = 1.5; } }
      else if (a.b === 'roar') { for (const o of A) if (!o.dead && !o.off && foe(e, o) && !o.u.tok && dist(o, e) < a.r) { ok = true; const k = a.t * o.st.cc; held(e, o, k, o.fear, lab); o.fear = Math.max(o.fear, k); o.fearS = e; o.tg = null; } if (ok) ev('roar', { x: e.x, y: e.y, r: a.r }); }
      else if (a.b === 'quake') { for (const o of A) if (!o.dead && !o.off && foe(e, o) && dist(o, e) < a.r) { ok = true; const k = a.t * o.st.cc * cc; held(e, o, k, o.stun, lab); o.stun = Math.max(o.stun, k); ev('stun', { id: o.id }); } if (ok) ev('roar', { x: e.x, y: e.y, r: a.r }); }
      else if (a.b === 'seize') { let b = null, bs = -1; for (const o of A) if (!o.dead && !o.off && !o.hid && foe(e, o) && !o.u.tok && o.cf <= 0 && o.stun <= 0 && dist(o, e) < a.r) { const s = Math.min(90, o.pts) * o.st.cc + R() * 8; if (s > bs) { bs = s; b = o; } } if (b) { ok = true; const k = a.t * b.st.cc * cc; held(e, b, k, b.cf, lab); b.cf = k; b.cfS = e; b.cfL = lab; b.tg = null; b.re = 0; b.wp = null; ev('charm', { id: b.id, a: e.id }); } }
      else if (a.b === 'erupt') { let b = null, bs = 5; for (const o of A) if (!o.dead && !o.off && foe(e, o) && !o.u.fly && dist(o, e) < a.rg) { const s = crowd(o); if (s > bs) { bs = s; b = o; } } if (b) { ok = true; ev('boom', { x: b.x, y: b.y, r: a.r, c: 'root', side: e.side }); const x = b.x, y = b.y; for (const o of A) if (!o.dead && !o.off && foe(e, o) && !o.u.fly && dist(o, { x, y }) < a.r + o.st.sz * .5) { effs(e, o, a.hit, 1, lab); hurt(e, o, a.dm, { lab }); } } }
      else if (a.b === 'heal') { const l = []; for (const o of A) if (!o.dead && !o.off && o.side === e.side && o.hp < o.mhp * .98 && dist(o, e) < a.r) l.push(o); l.sort((x, y) => x.hp / x.mhp - y.hp / y.mhp || x.id - y.id); for (const o of l.slice(0, a.n)) { ok = true; const h = Math.min(a.v, o.mhp - o.hp); o.hp += h; L.heal += h; by(L, lab, 'h', h); if (o !== e) ev('heal', { a: e.id, b: o.id }); } }
      else if (a.b === 'trail') { if (e.hurt < 4 || e.act > 0 || e.ct && S.t > S.met[e.side]) { ok = true; addZone(e, e.x, e.y, 5 + e.st.sz * .5, a.t, 4 * Math.pow(e.mhp / 90, .4), lab); } }
      else if (a.b === 'raise') { const l = S.fallen[e.side]; let b = null, bs = 45; for (const o of l) { const d = dist(o, e); if (S.t - o.at < 25 && d < bs) { bs = d; b = o; } } if (b) { ok = true; l.splice(l.indexOf(b), 1); b.dead = false; b.rz = 1; b.hp = b.mhp * .7; b.sh = 0; b.pts *= .5; b.tg = null; b.re = 0; b.stun = .4; b.dotT = b.rootT = b.slow = b.fear = b.cf = b.mk = b.inf = b.off = 0; b.hid = false; const lb = log(b); lb.lost--; lb.dead = null; L.back++; by(L, lab, 'h', b.hp); ev('raise', { a: e.id, id: b.id }); } }
      if (ok && !free) e.tm[i] = 0;
    }
    const grid = new Map();
    function step() {
      if (S.over) return;
      S.t += DT; const t = S.t; A = M.filter(e => !e.dead); heat = !show && t > HEAT ? 1 + (t - HEAT) * .05 : 1;
      for (let i = S.lob.length - 1; i >= 0; i--) { const l = S.lob[i]; if (t >= l.at) { S.lob.splice(i, 1); const w = l.g.w; if (l.k && l.src.dead) continue; if (w.splash) ev('boom', { x: l.x, y: l.y, r: w.splash, c: w, side: l.src.side }); if (!l.k || w.splash || w.cone || w.line || w.chain || !l.e.dead) strike(l.src, l.e, l.x, l.y, l.g, l.k || 1); } }
      if (S.zones.length && Math.round(t / DT) % 3 === 0) { S.zones = S.zones.filter(z => z.end > t); for (const o of A) if (!o.dead && !o.off && !o.u.fly) { let b = null; for (const z of S.zones) if (o.side !== z.side && (!b || z.dps > b.dps) && dist(o, z) < z.r) b = z; if (b) { o.slow = Math.max(o.slow, .5); hurt(b.src, o, b.dps * DT * 3, { dot: 1, lab: b.lab }); } } }
      for (let i = S.back.length - 1; i >= 0; i--) if (t >= S.back[i].at) { const b = S.back[i]; S.back.splice(i, 1); const cx = b.q.x; for (let j = 0; j < b.n; j++) { const x = cx + (j % 6 - 2.5) * 3.2, y = H - 5 - ((j / 6) | 0) * 3.5, z = mk(b.side, b.si, { u: b.q.u, x: b.q.x, y: b.q.y, ord: 'adv' }, b.side === 0 ? x : W - x, rank(b.side, y), ''); z.pts = 3; z.off = 0; S.sq[b.side][b.si].back++; ev('add', { id: z.id }); } ev('tide', { side: b.side, si: b.si }); }
      const tick = Math.round(t / DT), flip = tick % 2, n = M.length;
      for (let ii = 0; ii < n; ii++) {
        const e = M[flip ? n - 1 - ii : ii];
        if (e.dead || e.out) continue;
        e.px = e.x; e.py = e.y;
        if (e.off) {
          if (t >= e.off) {
            const tn = e.at === 1, key = e.side + '/' + e.si; e.off = 0; let b = null, bs = -1; e.at = 0;
            if (tn && S.tun[key]) b = S.tun[key]; else
            for (const o of A) if (!o.dead && !o.off && o.side !== e.side) { let s = !tn ? crowd(o) + R() * 12 : (e.side === 0 ? H - o.y : o.y) + (o.st.rg > 25 ? 40 : 0); if (e.sum) s = 200 - dist(o, e); if (s > bs) { bs = s; b = o; } }
            if (b) { e.x = Math.min(W - 5, Math.max(5, b.x + (R() - .5) * 8)); e.y = Math.min(H - 4, Math.max(4, b.y + (e.side === 0 ? 1 : -1) * (tn ? 6 : 2))); }
            if (tn && b && !S.tun[key]) S.tun[key] = { x: b.x, y: b.y + (e.side ? 1 : -1) * 6 };
            e.px = e.x; e.py = e.y; e.re = 0; e.ct = 1; e.arm = tn ? dv[e.side].arm : .3; ev('dig', { id: e.id, x: e.x, y: e.y });
            if (tn) { for (const o of A) if (!o.dead && !o.off && o.side !== e.side && dist(o, e) < 9) o.stun = Math.max(o.stun, .4 * o.st.cc); } else { for (const g of e.ws) g.cool = Math.max(g.cool, 1.7); impact(e, e.sum ? 4 : 8, e.sum ? 0 : e.u.ws[0] ? Math.min(e.u.ws[0].dm, e.u.dps) * .4 : 0, e.sum ? 0 : .35); }
            if (e.dead) continue;
          }
          continue;
        }
        e.hurt += DT; if (e.arm > 0) e.arm -= DT; if (e.fr > 0) e.fr -= DT; if (e.slow > 0) e.slow -= DT; if (e.act > 0) e.act -= DT; if (e.mk > 0) e.mk -= DT; if (e.inf > 0) e.inf -= DT; if (e.ph > 0) e.ph -= DT; if (e.rmT > 0) e.rmT -= DT; if (e.eg > 0) e.eg -= DT; if (e.cf > 0) { e.cf -= DT; if (e.cf <= 0) { e.tg = null; e.re = 0; } }
        if (e.u.life) { e.life += DT; if (e.life > e.u.life) { e.dead = true; ev('die', { id: e.id, by: -1 }); continue; } }
        if (e.hid && t > 38) e.hid = false;
        if ((tick + e.id) % 3 === 0) {
          e.cv = 0; e.mi = 1; if (!e.u.fly) for (const p of SOFT) { const x = e.x - p.x, y = e.y - p.y; if (p.k === 'ruin') { if (Math.abs(x) < p.a * .5 && Math.abs(y) < p.b * .5) { if (!e.u.big) e.cv = 1; if (!e.u.even) { if (e.u.big) e.mi = Math.min(e.mi, G.big); if (e.u.rough) e.mi = Math.min(e.mi, e.u.rough); } } } else if (x * x / (p.a * p.a) + y * y / (p.b * p.b) < 1 && !e.u.even) e.mi = Math.min(G.mire, e.u.rough || 1); }
          // 적의 오라: 느려짐과 앓음
          const fo = 1 - e.side; if (fields.slow[fo].length) { const c = nearF(fields.slow[fo], e, 'slow'); if (c && e.cf <= 0) { if (e.slow <= 0) by(log(c[0]), c[1].lab, 'c', .1); e.slow = Math.max(e.slow, .45 * c[1].slow); } }
          if (fields.burn[fo].length) { const c = nearF(fields.burn[fo], e, 'burn'); if (c) { hurt(c[0], e, c[1].burn * DT * 3, { dot: 1, lab: c[1].lab }); if (e.dead) continue; } }
          if (dn[e.side] === 'armor') { e.vh = 0; if (!e.u.big && !e.u.fly) for (const o of A) if (!o.dead && !o.off && o.u.big && !o.u.fly && o.side === e.side && dist(o, e) < dv[e.side].r) { e.vh = 1; break; } }
        }
        if (e.dotT > 0) { e.dotT -= DT; hurt(e.dotS, e, e.dot * DT, { dot: 1, lab: e.dotL }); if (e.dead) continue; }
        if (e.hp < e.mhp) { if (e.u.f === 'pla') { const h = Math.min(e.mhp - e.hp, e.mhp * .009 * DT * (dn[e.side] === 'deep' && e.still > 2 ? 1 + dv[e.side].regen : 1)); e.hp += h; S.regen[e.side] += h; }
          if (e.u.regen) { const h = Math.min(e.mhp - e.hp, e.mhp * e.u.regen * DT); e.hp += h; log(e).heal += h; by(log(e), e.u.labs.regen, 'h', h); } if (e.u.rest && e.still > 2) { const h = Math.min(e.mhp - e.hp, e.mhp * e.u.rest / 100 * DT); e.hp += h; log(e).heal += h; by(log(e), e.u.labs.rest, 'h', h); } }
        if (e.msh && e.hurt > 4 && e.sh < e.msh) { const h = Math.min(e.msh - e.sh, e.msh * .14 * DT); e.sh += h; S.regen[e.side] += h; }
        if (e.stun > 0) { e.stun -= DT; e.still = 0; continue; }
        if (e.fear > 0) { e.fear -= DT; e.still = 0; if (e.rootT <= 0 && e.fearS) { const x = e.x - e.fearS.x, y = e.y - e.fearS.y, l = Math.sqrt(x * x + y * y) || 1; e.x += x / l * e.sp * DT; e.y += y / l * e.sp * DT; } else e.rootT -= DT; continue; }
        const u = e.u, rage = u.stim && e.hp < e.mhp * .5 ? 1 + u.stim : 1;
        for (let i = 0; i < u.act.length; i++) { e.tm[i] += DT * (e.fr > 0 ? 1.35 : 1) * rage; if (e.tm[i] >= u.act[i].every && e.cf <= 0) act(e, u.act[i], i); }
        if (u.contact) { for (const o of A) if (!o.dead && !o.off && foe(e, o) && !o.u.fly && dist(o, e) < 4 + o.st.sz * .5) { kill(e, null); break; } continue; }
        let hx = 0, hy = 0, go = false, sp = e.sp * rage * (e.fr > 0 ? 1.25 : 1) * (e.slow > 0 ? .6 : 1) * e.mi;
        let rate = (1 + e.gr + e.fe) * rage; if (e.side === first && t < D.FIRST.t) rate *= 1 + D.FIRST.rate;
        if (e.fr > 0) rate *= 1.35; if (e.slow > 0) rate *= .8;
        if (u.f === 'hum' && u.rg > 12 && (e.still > 1.5 || dn[e.side] === 'armor' && e.u.big)) rate *= 1.25;
        if (fields.haste[e.side].length) { const c = nearF(fields.haste[e.side], e, 'haste'); if (c) rate *= 1 + c[1].haste; }
        for (const g of e.ws) g.cool -= DT * rate * (e.eg > 0 && g.w.rg >= 12 ? .55 : 1); // 붙들려 있으면 총을 제대로 못 쏜다 if (e.off) continue;
        // 퇴각: 자기 쪽 끝으로 달린다. 뒤에 단 무기만 쏠 수 있다. 사수 지침을 받은 유닛은 다른 아군이 다 빠질 때까지 싸운다. 불러낸 것들은 남아서 막는다
        const T0 = S.ret[e.side]; e.rn = T0 >= 0 && !e.sum && e.cf <= 0 && (e.q.ord !== 'hold' || t > T0 + D.FLEE.guard || !M.some(o => o.side === e.side && !o.dead && !o.out && !o.sum && o.q.ord !== 'hold')) ? 1 : 0;
        if (e.rn) {
          hy = e.side ? -1 : 1; go = true; e.lp = 0; sp = Math.max(sp, D.FLEE.crawl * e.mi) * D.FLEE.sp; e.tg = null;
          for (const g of e.ws) if (g.w.z === 're' && g.cool <= 0) { let b = null, bs = range(e, g.w); for (const o of A) if (!o.dead && !o.off && !o.hid && foe(e, o) && !(g.w.low && o.u.fly)) { const d = dist(o, e); if (d < bs && !(g.w.min && d < g.w.min)) { bs = d; b = o; } } if (b) { g.cool = g.w.cd; e.act = .22; ev('hit', { a: e.id, b: b.id, w: g.w, g }); strike(e, b, b.x, b.y, g); } }
          if (e.dead) continue; if (e.side ? e.y < 5 : e.y > H - 5) { e.out = 1; e.off = 1e9; S.out[e.side]++; ev('out', { id: e.id }); continue; }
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
          const g0 = e.ws[0], w0 = g0 && g0.w;
          if (g0) {
            e.re -= DT; if (!e.tg || e.tg.dead || e.tg.off || e.re <= 0) { g0.tg = e.tg = pick(e, g0); e.re = .45 + R() * .15; }
            // 무기마다 따로 쏜다. 첫 무기의 표적이 닿으면 함께 쏘고, 아니면 제 표적을 찾는다
            for (let i = 0; i < e.ws.length; i++) { const g = e.ws[i], w = g.w; if (g.cool > 0 || e.u.taunt) continue; const can = o => { if (!o || o.dead || o.off || o.hid || !foe(e, o) || w.low && o.u.fly) return false; const c = dist(e, o); return c - o.st.sz * .5 - e.st.sz * .3 <= range(e, w) && !(w.min && c < w.min) && !(direct(e, w) && !o.u.fly && blk(e, o)); };
              let o = e.tg; if (!can(o)) { if (!i) continue; if (!can(g.tg)) { if (t < g.re) continue; g.re = t + .5; g.tg = pick(e, g); if (!can(g.tg)) continue; } o = g.tg; }
              g.cool = w.cd; e.act = .22; if (o.x !== e.x && !i) e.fx = o.x > e.x ? 1 : -1; if (log(e).first === null && !e.sum) log(e).first = t;
              if (w.lob) { S.lob.push({ at: t + w.lob, src: e, e: o, x: o.x, y: o.y, g }); ev('lob', { a: e.id, x: o.x, y: o.y, d: w.lob, w }); } else { ev('hit', { a: e.id, b: o.id, w, g }); if (w.splash && w.rg > 12) ev('boom', { x: o.x, y: o.y, r: w.splash, c: w, side: e.side }); strike(e, o, o.x, o.y, g); if (e.dead) break; }
            }
            if (e.dead) continue;
          }
          { const o = e.tg;
            if (o && !o.dead) {
              const d = dist(e, o) - o.st.sz * .5 - e.st.sz * .3;
              if (d <= range(e, w0) && !(direct(e, w0) && !o.u.fly && blk(e, o))) {
                if (!e.wp) go = false;
                if (e.u.kite && d < e.u.kite && !e.wp) { hx = e.x - o.x; hy = e.y - o.y; go = true; }
              } else if (!e.wp) {
                const hold = (e.q.ord === 'hold' && t < 40 || !e.u.sp) && !(w0.rg < 12 && d < 20 && e.u.sp);
                if (!e.ct && (d < D.MARCH.see || Math.abs(o.y - e.y) < Math.abs(o.x - e.x) * D.MARCH.side)) { e.ct = 1; if (S.met[e.side] > t) S.met[e.side] = t; for (const m of A) if (m.side === e.side && m.si === e.si) m.ct = 1; }
                if (!hold) { hx = o.x - e.x; hy = o.y - e.y; go = true; if (!e.ct) { hx = 0; hy = e.side ? 1 : -1; sp = Math.min(sp, D.MARCH.sp * (dn[e.side] === 'walk' ? 1 + dv[e.side].sp : 1)); } }
                e.bl -= DT; const reach = w0.rg < 12 ? 1 : w0.rg * .8;
                if ((!hold || !e.u.sp) && e.u.blink && e.bl <= 0 && d < e.u.blink + reach && d > reach + 2) { e.bl = 9; ev('blink', { id: e.id, x: e.x, y: e.y }); const D_ = dist(e, o), k = Math.min(e.u.blink, d - reach) / D_; e.x += (o.x - e.x) * k; e.y += (o.y - e.y) * k; e.px = e.x; e.py = e.y; go = false; ev('blink', { id: e.id, x: e.x, y: e.y }); impact(e, 5, 0, 0); if (e.dead) continue; }
                else if (!hold && e.u.leap && d < e.u.leap && d > 5 && e.bl <= 0 && w0.rg < 30) { e.lp = Math.min(1.2, d / 42); e.ld = 1; e.bl = 6; ev('leap', { id: e.id }); }
              }
            } else if (!e.wp && t > 2 && e.u.sp) { hy = e.side ? 1 : -1; go = true; }
          }
          if (e.hid) sp *= .6;
          if (e.lp > 0) { e.lp -= DT; sp = 42; if (e.lp <= 0 && e.ld) { e.ld = 0; impact(e, 5, e.sum ? 0 : w0.dm * .6, 0); if (e.dead) continue; } }
          if (u.ram) { if (go && e.rootT <= 0 && e.slow <= 0) e.run += DT; else e.run = 0; if (e.run > 1.5 && e.rmT <= 0 && e.tg && dist(e, e.tg) < e.st.sz + e.tg.st.sz + 1.6 && !e.tg.u.fly) { e.rmT = 5; e.run = 0; const o = e.tg; ev('boom', { x: o.x, y: o.y, r: 3 + e.st.sz * .6, c: 'ram', side: e.side }); impact(e, 2 + e.st.sz, u.ram, 0); if (e.dead) continue; } }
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
      if (show) { if (k % 5 === 0) for (let s = 0; s < 2; s++) { if (M.some(e => e.side === s && !e.sum && !e.dead)) { S.up[s] = 0; continue; } if (!S.up[s]) S.up[s] = t + 2.4; else if (t >= S.up[s]) { S.up[s] = 0; S.spawned[s] = 0; S.back = S.back.filter(b => b.side !== s); for (const o of S.org[s]) { const e = mk(s, o.si, o.q, o.x, o.y); e.pts = o.pts; ev('add', { id: e.id }); } } } return; }
      if (k % 5 === 0) {
        const p = [0, 0], al = [0, 0];
        for (const e of M) if (!e.dead && !e.sum) { if (!e.out) al[e.side]++; p[e.side] += e.pts * (e.hp / e.mhp * .5 + .5); }
        S.tl.push([t, p[0], p[1]]); if (rec) S.ks.push(S.sq.map(l => l.map(q => q.kill)));
        const aliveReal = s => al[s] > 0 || S.back.some(b => b.side === s);
        if (!aliveReal(0) || !aliveReal(1) || t >= TMAX) {
          S.over = true; S.left = p;
          S.timeup = t >= TMAX ? 1 : 0; S.win = !al[0] && !al[1] ? -1 : !al[1] ? 0 : !al[0] ? 1 : p[0] === p[1] ? -1 : p[0] > p[1] ? 0 : 1; ev('end', {});
        }
      }
    }
    if (show) { S.up = [0, 0]; S.org = [0, 1].map(s => M.filter(e => e.side === s).map(e => ({ si: e.si, q: e.q, x: e.x, y: e.y, pts: e.pts }))); S.fell = s => { for (const e of M.slice()) if (e.side === s && !e.sum && !e.dead) { e.off = 0; e.sh = 0; kill(e, null, ''); } }; }
    S.flee = s => { if (S.ret[s] >= 0 || S.over) return; S.ret[s] = S.t; S.back = S.back.filter(b => b.side !== s); for (const e of M) if (e.side === s && !e.dead && !e.sum && e.off) { e.out = 1; e.off = 1e9; S.out[s]++; } ev('flee', { side: s }); };
    S.step = step; return S;
  }
  function run(a, seed, field = 0, first = -1, until = 999) { const S = create(a, seed, false, field, first); while (!S.over && S.t < until) S.step(); if (!S.over) { const l = S.tl[S.tl.length - 1]; S.left = [l[1], l[2]]; } return S; } // until: 컴퓨터가 배치를 어림할 때 중간까지만 본다
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  return { create, run, stats, form, hash, rng, W, H, DT, TMAX, MARCH: D.MARCH };
})();
if (typeof module !== 'undefined') module.exports = SIM;
