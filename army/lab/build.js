/* 조립. 관절 나무로 된 설계를 검사하고, 효과 블록을 모아 전투가 쓰는 유닛으로 바꾸고, 값을 매긴다. 부품 이름을 따로 다루는 줄은 없다.
   설계 d: { body, n 모델 수, parts: [{ p 부품, at: [[마디, 관절], ...] }] }. 마디 0 은 몸통, i+1 은 parts[i]. 부품은 자기보다 앞 마디의 관절에만 붙는다 */
const BUILD = (() => {
  const N = typeof module !== 'undefined', T = (N ? require('./text.js').TEXT : TEXT), D0 = N ? require('./data.js') : { UNITS, FACTIONS, DICE }, P0 = N ? require('./parts.js') : { SIZE, RULE, IMPORT, JOINTS, BODIES, HITS, BLOCKS, TOKENS, PARTS, TECHS, ENH }, C0 = N ? require('./costs.js').COSTS : COSTS;
  const { SIZE: SZ, BODIES: BD, PARTS: PT, TOKENS: TK, BLOCKS: BL, RULE: RU, IMPORT: IM, TECHS: TC } = P0;
  const BK = Object.keys(BD), PK = Object.keys(PT), C36 = '0123456789abcdefghijklmnopqrstuvwxyz', p36 = i => C36[(i / 36) | 0] + C36[i % 36], ix = c => C36.indexOf(c);
  for (const k of BK) { const t = T.bodies[k] || [k, '']; Object.assign(BD[k], { name: t[0], desc: t[1] }); }
  for (const k of PK) { const t = T.parts[k] || [k, '', '']; Object.assign(PT[k], { name: t[0], desc: t[1], tag: t[2] || '' }); }

  /* 부품 자료가 정해진 블록과 범위 안에 있는지 본다. 잘못이 있으면 글로 돌려준다 */
  function checkPart(p) {
    const bad = [], one = (v, r, at) => { if (r === 'tok') { if (!Object.prototype.hasOwnProperty.call(TK, v)) bad.push(at); } else if (Array.isArray(r) && typeof r[0] === 'string') { if (!r.includes(v)) bad.push(at); } else if (Array.isArray(r)) { if (typeof v !== 'number' || !(v >= r[0] && v <= r[1])) bad.push(at); } else for (const k in v) if (Object.prototype.hasOwnProperty.call(r, k)) one(v[k], r[k], at + '.' + k); else bad.push(at + '.' + k); };
    if (!/^[SHBNC]{1,2}$/.test(p.need) || (p.need[1] && p.need[1] !== p.need[0])) bad.push('need'); for (const g of p.give || []) if (!P0.JOINTS.includes(g[0])) bad.push('give'); if (!(p.w >= 0 && p.w <= 4)) bad.push('w'); one(p.fx, BL, 'fx'); return bad;
  }

  /* ── 설계 글자 ── */
  const keyOf = d => '@' + C36[BK.indexOf(d.body)] + C36[d.n] + d.parts.map(q => p36(PK.indexOf(q.p)) + q.at.map(a => C36[a[0]] + C36[a[1]]).join('')).join('');
  function parse(key) {
    if (typeof key === 'string' && key[0] === '^') key = key.replace(/^\^[a-z]{1,8}/, ''); // 형질은 떼고 설계만 읽는다
    if (typeof key !== 'string' || !/^@[0-9a-z]{2,150}$/.test(key)) return null; const body = BK[ix(key[1])], n = ix(key[2]); if (!body || n < 1 || n > SZ[BD[body].s].max) return null; const d = { body, n, parts: [] }; let i = 3;
    while (i < key.length) { const p = PK[ix(key[i]) * 36 + ix(key[i + 1])]; if (!p) return null; i += 2; const at = []; for (let k = 0; k < PT[p].need.length; k++) { if (i + 1 >= key.length) return null; at.push([ix(key[i]), ix(key[i + 1])]); i += 2; } d.parts.push({ p, at }); if (d.parts.length > RU.parts) return null; }
    return broken(d) ? null : d;
  }
  const fac = d => BD[d.body].f, size = d => SZ[BD[d.body].s], cl = d => ({ body: d.body, n: d.n, parts: d.parts.map(q => ({ p: q.p, at: q.at.map(a => a.slice()) })) });

  /* ── 관절 나무 ── 마디마다 관절의 자리와 방향을 셈한다. 그림과 전투가 같은 것을 읽는다 */
  const rad = Math.PI / 180;
  function tree(d) {
    const pk = size(d).pk, V = [{ p: null, x: 0, y: 0, J: BD[d.body].j.map(([t, z, x, y, a, L]) => ({ t, z, x, y, a, L: L || 0, dep: 0, by: -1 })) }];
    d.parts.forEach((q, i) => { const P = PT[q.p], m = V[q.at[0][0]].J[q.at[0][1]], art = P.art.split(':'), len = art[0] === 'limb' ? +art[2] * pk : art[0] === 'seg' ? 13 * pk : 0, bk = m.z === 're' || (m.a > 100 && m.a < 260), x = m.x + Math.cos(m.a * rad) * len, y = m.y + Math.sin(m.a * rad) * len;
      const v = { p: q.p, x: m.x, y: m.y, ex: x, ey: y, a: m.a, z: m.z, L: m.L, dep: m.dep, bk, J: (P.give || []).map(([t, z, dx, dy, a]) => ({ t, z: z === '=' ? m.z : z, x: x + (bk ? -dx : dx) * pk, y: y + dy * pk, a: a === 'dn' ? 90 : a === 'in' ? (bk ? 160 : 20) : bk ? m.a - a : m.a + a, L: m.L, dep: m.dep + 1, by: -1 })) };
      q.at.forEach(([n, j]) => { V[n].J[j].by = i + 1; }); v.at = q.at.map(([n, j]) => V[n].J[j]); V.push(v); });
    return V;
  }
  /* 관절 이음이 말이 되는가 (하중과 규칙은 wrong 이 본다) */
  function broken(d) { const J = [BD[d.body].j.map(j => [j[0], 0])]; for (let i = 0; i < d.parts.length; i++) { const { p, at } = d.parts[i], P = PT[p]; if (at.length !== P.need.length) return true; for (let k = 0; k < at.length; k++) { const [n, j] = at[k], q = n <= i && n >= 0 && J[n] && J[n][j]; if (!q || q[1] || q[0] !== P.need[k]) return true; q[1] = 1; } J.push((P.give || []).map(g => [g[0], 0])); } return false; }

  const weight = d => d.parts.reduce((s, q) => s + PT[q.p].w, 0);
  const limit = d => { const V = tree(d); let c = 0; d.parts.forEach((q, i) => { const l = PT[q.p].fx.legs; if (l && V[i + 1].z === 'lo') c += l.carry || 0; }); return size(d).load + Math.floor(c); };
  const half = x => Math.round(x * 2) / 2, cost0 = id => C0[id] == null ? 3 : C0[id];
  const priceOf = (id, d) => RU.k === 1 ? Math.max(.5, half(cost0(id) * size(d).pr)) : Math.max(1, Math.round(cost0(id) * size(d).pr * RU.k)), each = d => priceOf(d.body, d) + d.parts.reduce((s, q) => s + priceOf(q.p, d), 0), costOf = d => Math.ceil(each(d) * d.n);
  /* 이 아미가 이 부품을 쓸 수 있는가. tech: { 기술: 고른 부품 } */
  const allowed = (id, f, tech) => PT[id].f === f && (!PT[id].x || (tech && tech[PT[id].x] === id));
  function wrong(d, tech) {
    const W = weight(d), Lm = limit(d); if (W > Lm) return '하중을 ' + (W - Lm) + ' 넘었어요.'; if (!d.parts.some(q => PT[q.p].fx.shoot || PT[q.p].fx.spawn)) return '무기가 하나는 있어야 해요.'; const seen = {}; for (const q of d.parts) { if (PT[q.p].f !== fac(d)) return '다른 종족 부품이 있어요.'; if (PT[q.p].one && seen[q.p]) return PT[q.p].name + ' 부품은 하나만 달 수 있어요.'; seen[q.p] = 1; if (tech && !allowed(q.p, fac(d), tech)) return PT[q.p].name + ' 기술을 들여오지 않았어요.'; } return '';
  }
  /* 관절 [n, j] 에 이 부품을 붙일 수 있나. 되면 { at }, 안 되면 { why } */
  function fits(d, n, j, id) {
    const V = tree(d), P = PT[id], m = V[n].J[j]; if (m.t !== P.need[0]) return { why: T.joints[P.need[0]][0] + ' 관절에 붙어요.' }; const at = [[n, j]];
    if (P.need.length > 1) { const c = []; V.forEach((v, a) => v.J.forEach((q, b) => { if (q.t === P.need[1] && q.by < 0 && !(a === n && b === j)) c.push([a === n ? 0 : 1, (q.z === m.z ? 0 : 1), Math.abs(q.x - m.x) + Math.abs(q.y - m.y), a, b]); })); c.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]); if (!c.length) return { why: '빈 ' + T.joints[P.need[1]][0] + ' 관절이 하나 더 필요해요.' }; at.push([c[0][3], c[0][4]]); }
    if (P.one && d.parts.some(q => q.p === id)) return { why: '한 유닛에 하나만 달 수 있어요.' }; if (d.parts.length >= RU.parts) return { why: '부품은 ' + RU.parts + '개까지예요.' };
    const e = cl(d); e.parts.push({ p: id, at }); const o = weight(e) - limit(e); if (o > 0) return { why: '하중이 ' + o + ' 모자라요.', at }; return { at };
  }
  const add = (d, id, at) => { const e = cl(d); e.parts.push({ p: id, at }); return e; };
  /* 마디 하나와 거기 달린 것을 모두 뗀다 */
  function remove(d, node) { const dead = new Set([node]), map = { 0: 0 }, parts = []; d.parts.forEach((q, i) => { if (dead.has(i + 1) || q.at.some(a => dead.has(a[0]))) { dead.add(i + 1); return; } parts.push({ p: q.p, at: q.at.map(a => [map[a[0]], a[1]]) }); map[i + 1] = parts.length; }); return { body: d.body, n: d.n, parts }; }

  /* ── 블록을 모아 유닛으로 ── */
  const EFF = ['burn', 'stun', 'root', 'slow', 'shred'], mergeHit = (a, b) => { const o = Object.assign({}, a); for (const k in b) o[k] = typeof b[k] === 'string' ? b[k] : k === 'suck' ? (o[k] || 0) + b[k] : Math.max(o[k] || 0, b[k]); return o; };
  /* 쏘기 블록 하나를 몸 크기와 자리에 맞춘다 */
  function gun(s, sc, o) {
    const h = s.hit || {}, fix = h.stun || h.root || h.pull || h.infest || h.lay, l2 = Math.log2(sc), w = { lab: o.lab, z: o.z || 'mid', cnt: 1, cone: s.cone || 0, line: s.line ? s.line * (1 + .15 * l2) : 0, chain: s.chain ? s.chain + Math.round(l2 * .5) : 0, ramp: s.ramp || 0, pure: s.pure || 0, lob: s.lob || 0, min: s.min || 0, pref: s.pref || '', splash: s.splash ? s.splash * (1 + .13 * l2) : 0 };
    w.acc = s.acc ?? (s.rg < 12 ? .97 : s.lob ? .84 : .9); w.pen = (s.pen ?? (s.pure ? 1.2 : .66 + .016 * Math.min(20, s.dm))) + .04 * l2; w.dm = s.dm * Math.pow(sc, fix ? 1 : .64); w.cd = Math.max(.15, s.cd * Math.pow(sc, fix ? 0 : -.36)); w.rg = s.rg < 12 ? s.rg + (o.reach || 0) + 2.5 * (o.dep || 0) : s.rg * (o.rgk || 1) * (w.z === 'hi' ? 1.15 : 1); if (s.rg >= 12) w.dm *= 1 - .07 * (o.dep || 0);
    const hit = Object.assign({}, h); if (hit.burn) hit.burn *= Math.pow(sc, .8); if (hit.shred) hit.shred *= Math.pow(sc, .3); w.low = w.z === 'lo' && !o.fly ? 1 : 0; if (w.low) hit.slow = Math.max(hit.slow || 0, 1.2); if (w.z === 'lo' && o.fly) w.dm *= 1.2; w.hit = hit; return w;
  }
  /* 인핸스먼트가 붙은 개체: 같은 설계를 짓고 그 위에 얹는다 */
  const enhPrice = (c, d) => Math.max(P0.ENH[c].pct ? 1 : 0, Math.round(P0.ENH[c].pct * each(d)));
  function marked(key) {
    const m = /^\^([a-z]{1,8})(@.+)$/.exec(key), u = m && make(m[2]); if (!u) return null; u.key = key; u.marks = m[1]; const l2 = Math.log2(size(u.design).sc);
    for (const c of m[1]) { const t = P0.ENH[c]; if (!t) return null; if (t.flag) u.elite = 1; if (t.hp) { u.hp *= t.hp; u.sh *= t.hp; } if (t.dm) { for (const w of u.ws) { w.dm *= t.dm; if (w.hit.burn) w.hit.burn *= t.dm; } u.dps *= t.dm; if (u.blast) u.blast.dm *= t.dm; } if (t.sp) u.sp *= t.sp; if (t.ev) u.ev += t.ev; if (t.acc) for (const w of u.ws) { w.acc += t.acc; w.pen += t.pen; } if (t.ar) u.ar += t.ar * (1 + .25 * l2); if (t.regen) u.regen += t.regen; if (t.rg) { for (const w of u.ws) if (w.rg >= 12) w.rg *= t.rg; if (u.rg >= 12) u.rg *= t.rg; } if (t.suck) for (const w of u.ws) w.hit.suck = Math.min(.8, (w.hit.suck || 0) + t.suck); if (t.flip) u.flip = 1; if (t.haste) { u.au.push({ haste: t.haste, link: 0, slow: 0, burn: 0, cover: 0, r: 16 + 2 * l2, lab: '' }); } u.cost += enhPrice(c, u.design) * u.n; }
    return u;
  }
  function base(f, cc) { return { f, tok: 0, big: 0, boss: 0, cc, n: 1, cost: 0, ev: .1, ws: [], au: [], act: [], sh: 0, ar: 0, fly: 0, kite: 0, dig: 0, leap: 0, blink: 0, ram: 0, rough: 0, even: 0, rest: 0, regen: 0, thorns: 0, stim: 0, phase: 0, hide: 0, echo: 0, feast: 0, feastM: 0, dugK: 0, dugR: 0, split: null, blast: null, guardF: 0, guardR: 0, rear: 0, flip: 0, contact: 0, life: 0, taunt: 0, labs: {} }; }
  function make(key) {
    if (key[0] === '^') return marked(key); if (key[0] === '%') return token(key); const kind = key[0] === '!' ? 'child' : key[0] === '#' ? 'turret' : '', d = parse(kind ? key.slice(1) : key); if (!d) return null; if (kind) return young(key, kind, d);
    const B = BD[d.body], Z = size(d), sc = Z.sc, l2 = Math.log2(sc), pw = x => Math.pow(sc, x), V = tree(d), u = Object.assign(base(B.f, Z.cc), { key, design: d, n: d.n, cost: costOf(d), size: B.s, big: Z.big || 0, boss: Z.boss || 0 });
    let ev = Z.ev, acc = 0, pen = 0, hpk = 1, ar = B.ar, shk = 0, up = 0, vs = 0, fly = 0, stake = 0, rgk = 1, rider = null, even = 0, rough = 0; const F = d.parts.map((q, i) => [PT[q.p].fx, V[i + 1], q.p]), lab = (k, id) => { u.labs[k] = u.labs[k] || id; };
    for (const [x, v, id] of F) {
      if (x.hp) hpk += x.hp.k; if (x.armor) { ar += x.armor.v * (1 + .25 * l2); lab('armor', id); } if (x.shield) { shk += x.shield.k; lab('shield', id); } if (x.scope) rgk += x.scope.rg; if (x.evade) { ev += x.evade.k; lab('evade', id); } if (x.aim) { acc += x.aim.acc || 0; pen += x.aim.pen || 0; } if (x.rider) { rider = mergeHit(rider || {}, x.rider.hit); for (const k in x.rider.hit) lab('hit.' + k, id); }
      if (x.stake) { stake = 1; hpk += x.stake.hp; rgk += x.stake.rg; } if (x.fly) { fly = Math.max(fly, x.fly.v); u.kite = Math.max(u.kite, x.fly.kite || 0); }
      if (x.legs) { const e = v.z === 'lo' ? 1 : v.z === 'mid' ? .6 : 0, a = (x.legs.up || 0) * e; if (!e) { u.flip = 1; lab('flip', id); } up += a; vs += a * x.legs.v; if (x.legs.even) even += a; if (x.legs.rough) rough += a * (1 - x.legs.rough); if (e && x.legs.ram) { u.ram += x.legs.ram * pw(.8); lab('ram', id); } if (e && x.legs.rest) { u.rest += x.legs.rest; lab('rest', id); } }
      if (x.dig) { u.dig = u.dig ? Math.min(u.dig, x.dig.t) : x.dig.t; lab('dig', id); } if (x.leap) { u.leap = Math.max(u.leap, x.leap.r); lab('leap', id); } if (x.blink) { u.blink = Math.max(u.blink, x.blink.r); lab('blink', id); }
      if (x.guard) { const k = v.z === 're' ? 'guardR' : 'guardF'; u[k] = Math.min(.6, u[k] + x.guard.k); lab('guard', id); } if (x.regen) { u.regen += x.regen.k; lab('regen', id); } if (x.thorns) { u.thorns = Math.min(1, u.thorns + x.thorns.k); lab('thorns', id); } if (x.stim) { u.stim = Math.min(.8, u.stim + x.stim.k); }
      if (x.phase) { u.phase = Math.max(u.phase, x.phase.t); lab('phase', id); } if (x.hide) u.hide = Math.max(u.hide, x.hide.k); if (x.echo) { u.echo = Math.max(u.echo, x.echo.k); lab('echo', id); } if (x.feast) { u.feast += x.feast.k; u.feastM = Math.max(u.feastM, x.feast.max); } if (x.entrench) { u.dugK = Math.min(.5, u.dugK + x.entrench.k); u.dugR += x.entrench.rg || 0; lab('dug', id); }
      if (x.blast) { const b = { dm: x.blast.dm * pw(.8), r: x.blast.r * (1 + .15 * l2), zone: x.blast.zone || 0, lab: id }; if (!u.blast) u.blast = b; else { u.blast.dm += b.dm * .7; u.blast.r = Math.max(u.blast.r, b.r); u.blast.zone = Math.max(u.blast.zone, b.zone); } }
      if (x.split) u.split = { tok: tokKey(x.split.tok, key, B), n: x.split.n + (sc > 4 ? 1 : 0) + (sc > 9 ? 2 : 0), lab: id };
      if (x.aura) { const a = Object.assign({ haste: 0, link: 0, slow: 0, burn: 0, cover: 0 }, x.aura); a.r = x.aura.r * (1 + .1 * l2); a.burn *= pw(.45); if (a.haste) a.haste += .02 * l2; if (a.link) a.link += .03 * l2; a.lab = id; u.au.push(a); }
      for (const k of ['spawn', 'raise', 'grab', 'roar', 'quake', 'seize', 'erupt', 'heal', 'trail']) if (x[k]) { const a = Object.assign({ b: k, lab: id }, x[k]); a.every = x[k].every / pw(k === 'heal' ? .15 : k === 'raise' ? .45 : .28); if (a.r && k !== 'grab' && k !== 'seize') a.r *= 1 + .12 * l2; if (k === 'spawn') { a.tok = tokKey(a.tok, key, B); a.max = a.max + (sc > 4 ? 1 : 0); } if (k === 'heal') a.v *= pw(.6); if (k === 'erupt') { a.dm *= pw(.65); a.hit = a.hit || {}; } u.act.push(a); }
    }
    // 이동: 다리들이 받치는 힘이 짐에 견줘 모자라면 느려진다. 다리가 없으면 배로 긴다
    const need = { s: 2, m: 2, l: 3.2, g: 3 }[B.s] * (.5 + .5 * weight(d) / Z.load); u.legK = up ? Math.max(.3, Math.min(1.15, Math.pow(up / need, .7))) : 0;
    if (stake) u.sp = 0; else if (fly) { u.fly = 1; u.sp = fly * Z.sp * (1 - .22 * Math.min(1, weight(d) / Z.load)) * (Z.boss ? .65 : Z.big ? .8 : 1); } else u.sp = up ? vs / up * u.legK * Z.sp : 2.6; if (up && !u.fly) { u.even = even > up * .5 ? 1 : 0; u.rough = rough ? 1 - rough / up : 0; } if (u.fly) u.ram = 0;
    u.hp = B.hp * hpk; u.sh = u.hp * shk; u.ar = ar; u.ev = Math.min(.6, ev + (u.fly ? .06 : 0)); u.sz = Z.sz; const reach = Z.sz * .5;
    for (const [x, v, id] of F) if (x.shoot) { const w = gun(x.shoot, sc, { lab: id, z: v.z, dep: v.dep, rgk, reach, fly: u.fly }); if (rider) w.hit = mergeHit(w.hit, rider); if (v.z === 're') u.rear = 1; const s = u.ws.find(o => o.lab === id && o.z === w.z && Math.abs(o.rg - w.rg) < 2); if (s) { s.cnt++; s.cd *= (s.cnt - 1) / s.cnt; } else u.ws.push(w); }
    if (!u.ws.length) u.ws.push(gun({ dm: 4, cd: .9, rg: 3 }, sc, { lab: 'bite', reach })); // 빈손이면 몸으로 문다
    for (const w of u.ws) { w.acc += acc; w.pen += pen; }
    finish(u); return u;
  }
  /* 무기들 가운데 무엇에 맞춰 다가설지 정하고, 폭발과 착지에 실릴 효과를 모은다 */
  function finish(u) {
    const dps = w => w.dm / w.cd * (w.splash ? 2.2 : 1) * (w.cone ? 1.8 : 1) * (w.chain ? 1.6 : 1) * (w.line ? 2 : 1) + (w.hit.burn || 0) * .8; let b = null, bs = -1; for (const r of u.ws) { let s = 0; for (const w of u.ws) if (w.rg >= r.rg - .01) s += dps(w); s *= 1 + Math.min(60, r.rg) / 60 * .8; if (s > bs) { bs = s; b = r; } } if (b) u.ws = [b, ...u.ws.filter(w => w !== b)];
    u.rg = b ? b.rg : 14; u.lob = b ? b.lob : 0; if (u.rg < 12) u.kite = 0; u.ew = {}; for (const w of u.ws) for (const k of EFF) if (w.hit[k]) u.ew[k] = Math.max(u.ew[k] || 0, w.hit[k]); for (const w of u.ws) if (w.hit.infest) u.ew.infest = w.hit.infest; u.dps = u.ws.reduce((s, w) => s + w.dm / w.cd, 0);
    const aid = u.act.some(a => a.b !== 'grab' && a.b !== 'roar') || u.au.some(a => a.haste || a.link || a.cover); u.row = u.rg >= 60 ? 3 : u.rg >= 12 && (aid || u.rg >= 42) ? 2 : u.rg >= 12 && !u.big ? 1 : 0; u.aid = aid ? 1 : 0; if (u.design) u.name = autoName(u.design);
  }
  const SI = 'smlg', tokKey = (t, key, B) => t === 'child' ? '!' + key : t === 'turret' ? '#' + key : '%' + t + '.' + B.s + '.' + B.f;
  function young(key, kind, d) {
    const m = def(key.slice(1)), Z = size(d), q = Math.pow(Z.sc, .4), u = base(m.f, 1), F = d.parts.map(q => [PT[q.p].fx, q.p]); Object.assign(u, { key, tok: 1, design: d, cost: 3 }); const g = m.ws.length ? (kind === 'turret' ? m.ws.slice().sort((a, b) => b.rg - a.rg)[0] : m.ws[0]) : null, src = g && g.lab !== 'bite' && F.find(f => f[1] === g.lab)[0].shoot;
    if (src) u.ws.push(gun(src, kind === 'turret' ? q * 1.1 : q * .62, { lab: g.lab, reach: .5, rgk: kind === 'turret' ? 1.1 : 1, fly: kind === 'child' && m.fly })); else u.ws.push(gun({ dm: 4, cd: .8, rg: 3 }, q, { lab: 'bite', reach: .5 })); for (const [x] of F) if (x.rider) u.ws[0].hit = mergeHit(u.ws[0].hit, x.rider.hit);
    if (kind === 'turret') Object.assign(u, { hp: 72 * q, ar: 2, sp: 0, sz: 2.1 }); else { Object.assign(u, { hp: 27 * q, sp: m.sp ? Math.max(5, m.sp) : 0, sz: 1.35, fly: m.fly, dig: m.dig ? 2 : 0, leap: m.leap ? 24 : 0, ram: m.ram ? 5 * q : 0 }); if (m.blast) u.blast = { dm: m.blast.dm / Math.pow(Z.sc, .8) * .5 * q, r: 5, zone: m.blast.zone ? 3 : 0, lab: m.blast.lab }; }
    finish(u); u.name = kind === 'turret' ? T.tokens.turret : T.tokens.child; return u;
  }
  function token(key) {
    const m = /^%(\w+)\.([smlg])\.(hum|bug|pla)$/.exec(key); if (!m || !Object.prototype.hasOwnProperty.call(TK, m[1]) || m[1] === 'child' || m[1] === 'turret') return null; const t = TK[m[1]], q = Math.pow(SZ[m[2]].sc, .4), u = base(m[3], 1);
    Object.assign(u, { key, tok: t.dummy ? 0 : 1, art: t.art, tk: m[1], cost: 3, hp: t.hp * q, sp: t.v, sz: t.dummy ? 2.4 : t.taunt ? 2 : 1.4, fly: t.fly || 0, life: t.life || 0, taunt: t.taunt || 0, hide: t.hide || 0, contact: t.contact || 0 }); if (t.shoot) u.ws.push(gun(t.shoot, q, { lab: 'tok', fly: t.fly })); if (t.blast) u.blast = { dm: t.blast.dm * q, r: t.blast.r, zone: 0, lab: 'tok' }; if (t.aura) u.au.push(Object.assign({ haste: 0, link: 0, slow: 0, burn: 0, cover: 0, lab: 'tok' }, t.aura, { burn: (t.aura.burn || 0) * q })); finish(u); u.name = T.tokens[m[1]] || m[1]; return u;
  }
  const UN = D0.UNITS; let cnt = 0;
  const def = key => { if (UN[key]) return UN[key]; const u = make(key); if (!u) return null; if (++cnt > 6000) { cnt = 0; for (const k in UN) delete UN[k]; } return UN[key] = u; };
  const forget = () => { for (const k in UN) delete UN[k]; };
  function autoName(d) { const o = d.parts.filter(q => PT[q.p].k === 'organ' && PT[q.p].tag), m = d.parts.find(q => PT[q.p].k === 'leg' && PT[q.p].tag), a = d.parts.find(q => PT[q.p].k === 'arm'); const L = [o[0] && PT[o[0].p].tag, m && PT[m.p].tag, a && PT[a.p].tag].filter(Boolean); return (L.length > 2 ? [L[0], L[2]] : L).concat(BD[d.body].name).join(' '); }

  /* 부품이 하는 일을 글로. 수치는 이 몸 크기에서 전투가 쓰는 값이다 */
  const num = v => v >= 10 ? Math.round(v) : Math.round(v * 10) / 10, pct = v => Math.round(v * 100), jw = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
  function sayHit(h, o) { const K = T.blocks; for (const k in h) { const v = k === 'shred' ? h[k] * D0.DICE.def * 100 : h[k]; if (k === 'infest' || k === 'lay') { const t = T.tokens[v] || v; o.push(K[k].replace('{tok}이(가)', jw(t, '이', '가'))); } else o.push(K[k].replace('{v}', num(v)).replace('{p}', pct(v))); } }
  function say(id, sz) {
    const p = PT[id], x = p.fx, Z = SZ[sz || 's'], sc = Z.sc, l2 = Math.log2(sc), pw = e => Math.pow(sc, e), K = T.blocks, o = [], put = (k, v) => o.push(K[k].replace(/\{(\w+)\}/g, (m, q) => typeof v[q] === 'number' ? num(v[q]) : v[q]));
    if (x.shoot) { const w = gun(x.shoot, sc, { lab: id, reach: Z.sz * .5 }); put('shoot', { dm: w.dm, cd: Math.round(w.cd * 100) / 100, rg: (w.rg < 12 ? '근접 거리 ' : '사거리 ') + num(w.rg), acc: pct(w.acc), pen: pct(w.pen) }); for (const k of ['cone', 'line', 'chain', 'splash', 'lob', 'min', 'pure', 'ramp']) if (w[k]) put(k, { v: w[k] }); if (w.pref) o.push(K[w.pref]); sayHit(w.hit, o); }
    if (x.rider) { sayHit(x.rider.hit, o); o.push(K.rider); }
    if (x.legs) { if (x.legs.v) put('legs', { v: x.legs.v, up: x.legs.up || 0 }); if (x.legs.carry) put('carry', { v: x.legs.carry }); if (x.legs.rough) o.push(K.rough); if (x.legs.even) o.push(K.even); if (x.legs.ram) put('ram', { v: x.legs.ram * pw(.8) }); if (x.legs.rest) put('rest', { v: x.legs.rest }); }
    if (x.fly) { put('fly', { v: x.fly.v }); if (x.fly.kite) put('kite', { v: x.fly.kite }); } for (const k of ['dig', 'leap', 'blink', 'phase']) if (x[k]) put(k, x[k]); if (x.stake) put('stake', { rg: pct(x.stake.rg), hp: pct(x.stake.hp) });
    for (const k of ['hp', 'shield', 'guard', 'thorns', 'stim', 'echo']) if (x[k]) put(k, { k: pct(x[k].k) }); if (x.armor) put('armor', { v: pct(x.armor.v * (1 + .25 * l2) * D0.DICE.def) }); if (x.regen) put('regen', { k: Math.round(x.regen.k * 1000) / 10 }); if (x.hide) put('hide', x.hide); if (x.scope) put('scope', { rg: pct(x.scope.rg) }); if (x.evade) put('evade', { k: pct(x.evade.k) }); if (x.aim) { if (x.aim.acc) put('aimAcc', { v: pct(x.aim.acc) }); if (x.aim.pen) put('aimPen', { v: pct(x.aim.pen) }); } if (x.feast) put('feast', { k: pct(x.feast.k), max: pct(x.feast.max) }); if (x.entrench) { put('entrench', { k: pct(x.entrench.k) }); if (x.entrench.rg) put('entrenchRg', { rg: pct(x.entrench.rg) }); }
    if (x.spawn) o.push(K.spawn.replace('{every}', num(x.spawn.every / pw(.28))).replace('{tok}을(를)', jw(T.tokens[x.spawn.tok], '을', '를')).replace('{max}', x.spawn.max + (sc > 4 ? 1 : 0))); if (x.split) o.push(K.split.replace('{tok}', T.tokens[x.split.tok]).replace('{n}', x.split.n + (sc > 4 ? 1 : 0) + (sc > 9 ? 2 : 0)));
    if (x.raise) put('raise', { every: x.raise.every / pw(.45) }); if (x.grab) put('grab', { every: x.grab.every / pw(.28), r: x.grab.r }); for (const k of ['roar', 'quake']) if (x[k]) put(k, { every: x[k].every / pw(.28), r: x[k].r * (1 + .12 * l2), t: x[k].t }); if (x.seize) put('seize', { every: x.seize.every / pw(.28), r: x.seize.r, t: x.seize.t }); if (x.erupt) { put('erupt', { every: x.erupt.every / pw(.28), rg: x.erupt.rg, dm: x.erupt.dm * pw(.65) }); sayHit(x.erupt.hit || {}, o); } if (x.heal) put('heal', { every: x.heal.every / pw(.15), r: x.heal.r * (1 + .12 * l2), n: x.heal.n, v: x.heal.v * pw(.6) }); if (x.trail) put('trail', { every: x.trail.every / pw(.28), t: x.trail.t });
    if (x.aura) { const a = x.aura, r = a.r * (1 + .1 * l2); if (a.haste) o.push(K.haste.replace('{r}', num(r)).replace('{p}', pct(a.haste + .02 * l2))); if (a.link) o.push(K.link.replace('{r}', num(r)).replace('{p}', pct(a.link + .03 * l2))); if (a.slow) o.push(K.slowA.replace('{r}', num(r))); if (a.burn) o.push(K.burnA.replace('{r}', num(r)).replace('{v}', num(a.burn * pw(.45)))); if (a.cover) o.push(K.cover.replace('{r}', num(r)).replace('{p}', pct(a.cover))); }
    if (x.blast) { put('blast', { dm: x.blast.dm * pw(.8), r: x.blast.r * (1 + .15 * l2) }); if (x.blast.zone) o.push(K.blastZone.replace('{v}', x.blast.zone)); }
    if (p.give) { const c = {}; for (const g of p.give) c[g[0]] = (c[g[0]] || 0) + 1; o.push(Object.keys(c).map(k => T.joints[k][0] + ' 관절 ' + c[k] + '개').join(', ') + '를 새로 내줘요.'); }
    return o;
  }
  /* 몸통만 바꾼다: 붙을 수 있는 부품은 비슷한 자리에 다시 붙이고, 못 붙는 것은 떨어진다 */
  function refit(d, body) {
    let e = { body, n: Math.min(d.n, SZ[BD[body].s].max), parts: [] }, lost = 0; const V = tree(d), map = { 0: 0 };
    d.parts.forEach((q, i) => { const m = V[q.at[0][0]].J[q.at[0][1]], to = map[q.at[0][0]]; const c = [], W = tree(e); W.forEach((v, n) => v.J.forEach((j, k) => { if (j.by < 0 && j.t === PT[q.p].need[0]) c.push([(q.at[0][0] ? n === to ? 0 : 2 : n ? 1 : 0) + (j.z === m.z ? 0 : 1), n, k]); })); c.sort((a, b) => a[0] - b[0]); for (const [, n, k] of c) { const r = fits(e, n, k, q.p); if (!r.why) { e = add(e, q.p, r.at); map[i + 1] = e.parts.length; return; } } lost++; });
    return { d: e, lost };
  }

  /* 부품끼리 만나서 생기는 일. 블록에서 저절로 나온다 */
  function combos(d) {
    const u = def(keyOf(d)); if (!u) return []; const o = [], land = u.dig || u.leap || u.blink || u.ram, eff = Object.keys(u.ew).length, A = k => u.act.find(a => a.b === k), any = f => u.ws.some(f), wide = any(w => w.cone || w.splash || w.chain || w.line), melee = u.ws.length && u.rg < 12, sp = A('spawn');
    if (u.blast) { if (u.dig) o.push('digboom'); else if (u.leap || u.blink) o.push('leapboom'); else if (u.ram) o.push('ramboom'); if (u.fly) o.push('flyboom'); if (eff) o.push('payload'); if (sp && sp.tok[0] === '!') o.push('broodboom'); if (u.split) o.push('splitboom'); }
    if (sp && sp.tok[0] === '!') o.push(u.dig ? 'brooddig' : u.fly ? 'broodfly' : !u.sp ? 'nest' : 'broodarm'); if (sp && sp.tok[0] === '#') o.push('turretarm'); if (u.hide) o.push(land ? 'ambushland' : wide ? 'ambushwide' : 'ambush'); if (A('roar') && land) o.push('roarland'); if (A('grab') && (any(w => w.cone) || melee)) o.push('hookcut'); if (A('grab') && u.au.some(a => a.burn)) o.push('hookaura');
    if (u.thorns && eff) o.push('barbeff'); if (u.echo && wide) o.push('echowide'); if (any(w => w.hit.suck) && wide) o.push('leechwide'); if (u.phase && land) o.push('phaseland'); if (land && eff && !u.blast) o.push('landhit'); if (u.fly && any(w => w.z === 'lo')) o.push('dive'); if (!u.fly && any(w => w.low)) o.push('low'); if (any(w => w.z === 'hi' && w.rg >= 12)) o.push('high'); if (u.rear) o.push('rear'); if (u.guardR) o.push('backguard'); if (u.flip) o.push('flip'); if (d.parts.some((q, i) => PT[q.p].fx.shoot && PT[q.p].fx.shoot.rg < 12 && tree(d)[i + 1].dep)) o.push('longarm');
    if (any(w => w.hit.infest) && wide) o.push('infestwide'); if (u.au.some(a => a.link) && (u.regen || u.rest || any(w => w.hit.suck))) o.push('linktank'); if (u.stim && (u.regen || any(w => w.hit.suck))) o.push('rage'); if (!u.sp && u.blink) o.push('blinkstake'); if (!u.sp && u.dig) o.push('digstake'); if (!u.sp && !u.dig && !u.blink && u.rg < 12 && !A('grab')) o.push('stuck');
    return [...new Set(o)];
  }

  /* 무작위 설계 */
  function random(f, R, sz, tech) {
    const pick = l => l[(R() * l.length) | 0], pool = PK.filter(p => allowed(p, f, tech)), bs = BK.filter(b => BD[b].f === f && (!sz || BD[b].s === sz));
    for (let g = 0; g < 60; g++) {
      let d = { body: pick(bs), n: 1, parts: [] }; const goal = { s: 3 + R() * 3, m: 4 + R() * 4, l: 5 + R() * 6, g: 7 + R() * 7 }[BD[d.body].s];
      const put = k => { const V = tree(d), c = []; V.forEach((v, n) => v.J.forEach((q, j) => { if (q.by < 0) for (const p of pool) if (PT[p].k === k && PT[p].need[0] === q.t) c.push([n, j, p]); })); for (let i = 0; i < 7 && c.length; i++) { const [n, j, p] = pick(c), r = fits(d, n, j, p); if (!r.why) { d = add(d, p, r.at); return true; } } return false; };
      if (!put('arm') && !(put('link') && put('arm')) && !put('organ')) continue; const legs = BD[d.body].j.filter(j => j[0] === 'H').length; if (R() < .93) { const V = tree(d), c = []; V[0].J.forEach((q, j) => { if (q.by < 0 && q.t === 'H') c.push(j); }); const L = pick(pool.filter(p => PT[p].k === 'leg' && PT[p].need[0] === 'H')); for (const j of c) { if (R() < .12) continue; const p = R() < .8 ? L : pick(pool.filter(p => PT[p].k === 'leg' && PT[p].need[0] === 'H')); if (tree(d)[0].J[j].by >= 0) continue; const r = fits(d, 0, j, p); if (!r.why) d = add(d, p, r.at); } }
      for (let i = 0; d.parts.length < goal && i < 14; i++) put(R() < .36 ? 'arm' : R() < .75 ? 'organ' : R() < .6 ? 'link' : 'leg');
      // 아무것도 안 달린 이음 부품은 떼어 낸다
      for (let z = 0; z < 3; z++) { const V = tree(d); for (let i = V.length - 1; i > 0; i--) if (PT[V[i].p].k === 'link' && V[i].J.every(q => q.by < 0)) d = remove(d, i); }
      if (wrong(d)) continue; const Z = size(d); d.n = Math.max(1, Math.min(Z.max, Math.round((70 + R() * 110) / each(d)))); const u = def(keyOf(d)); if (!u) continue; if (!u.sp && !u.dig && !u.blink && u.rg < 40 && !u.act.length) continue; return d;
    } return null;
  }
  return { keyOf, parse, tree, broken, enhPrice, weight, limit, priceOf, each, costOf, allowed, wrong, fits, add, remove, clone: cl, def, forget, prices: C0, combos, random, autoName, say, refit, checkPart, fac, size, BK, PK };
})();
/* 부대의 값. ks 가 있으면 개체마다 다른 유닛이다(인핸스먼트) */
const squadCost = q => q.ks ? q.ks.reduce((s, k) => s + BUILD.def(k).cost, 0) : BUILD.def(q.u).cost, armyCost = a => a.sq.reduce((s, q) => s + squadCost(q), 0);
if (typeof module !== 'undefined') module.exports = { BUILD, squadCost, armyCost };
