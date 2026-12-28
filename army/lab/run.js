/* 원정: 종을 만들고, 그 종의 개체로 아미를 채워 싸우고, 살아남은 개체를 키우기를 되풀이한다. 화면과 무관하다(Node 에서도 돈다).
   종은 설계이고, 개체는 살고 죽는 하나하나다. 계급, 인핸스먼트, 이름, 기록은 개체에게 붙는다.
   규칙 수치는 RUNCFG, 사건의 조건은 EVENTS, 글은 story.js 에 있다. */
const RUNCFG = {
  steps: [300, 500, 1000, 1500, 2000], // 싸움마다의 점수. 이길 때마다 한 칸씩 오르고, 마지막 점수는 전멸할 때까지 이어진다
  k: 3,               // 부품 값의 배율. 개체 하나가 보통 50~100점이 되게
  first: 6, young: 6, // 첫 종의 부품 수, 나중에 새로 만드는 종의 부품 수
  grow: 4, growMax: 8, newCost: 2, bodyCost: 2, // 싸움마다 얻는 성장 기회와 쌓이는 한도, 새 종과 몸 바꾸기에 드는 기회. 부품 하나를 새로 붙이면 1
  species: 6, slots: 3, // 데리고 다니는 종의 수, 살아남아 얻는 칸의 한도(전쟁영웅 칸은 따로 하나 더)
  group: 6, men: 80,  // 한 부대로 함께 놓이는 개체 수, 아미의 개체 수 한도
  foe: [.6, .65, .72, .75, .77, .8, .83, .86, .9, .94, .97, 1], // 이긴 횟수에 따라 상대가 쓰는 점수의 비율
  back: .1,           // 퇴각하면 같은 상대가 처음 점수의 이만큼씩 더 준비해서 다시 온다
  retreatGrow: 2,     // 퇴각한 뒤에 얻는 성장 기회
  foeEnh: 4,          // 이만큼 이긴 뒤부터 상대 개체에도 인핸스먼트가 붙는다
};
/* 처음부터 쓸 수 있는 몸과 부품 */
const STARTER = {
  hum: { bodies: ['soldier', 'trooper'], parts: ['pistol', 'rifle', 'blade', 'shield', 'boots', 'wheels', 'twinarm', 'boom'] },
  bug: { bodies: ['larva', 'mantis'], parts: ['claw', 'jaw', 'sting', 'spines', 'shell', 'scuttle', 'forkneck', 'litter'] },
  pla: { bodies: ['bud', 'stalk'], parts: ['vine', 'thorn', 'sap', 'seedbomb', 'bark', 'roots', 'branch', 'tumble'] },
};
/* 사건. 조건이 맞는 것 가운데 무거운(w) 것, 아직 덜 나온 것을 고른다. give: 후보의 종류(part, mix, tech, body)
   if 의 칸: leftMax/leftMin(남은 내 전력), hero(방금 전쟁영웅이 나왔다), master(방금 마스터가 나왔다), fallen(시니어 이상이 죽었다), wiped(전멸한 종이 있다),
   tech(상대가 다른 종족이고 기술 자리가 남았다), foeFly/foeMany/foeHard(상대의 나는 몫, 개체 수, 평균 장갑), share(부품 하나가 낸 피해의 몫) */
const EVENTS = [
  { id: 'hero', if: { hero: 1 }, give: 'mix', w: 7 },
  { id: 'master', if: { master: 1 }, give: 'mix', w: 6 },
  { id: 'fallen', if: { fallen: 1 }, give: 'mix', w: 5 },
  { id: 'spoils', if: { tech: 1 }, give: 'tech', w: 6 },
  { id: 'narrow', if: { leftMax: .35 }, give: 'part', w: 5 },
  { id: 'sky', if: { foeFly: .35 }, give: 'part', want: 'sky', w: 4 },
  { id: 'wall', if: { foeHard: 3 }, give: 'part', want: 'wall', w: 4 },
  { id: 'swarm', if: { foeMany: 12 }, give: 'part', want: 'swarm', w: 4 },
  { id: 'scar', if: { wiped: 1 }, give: 'part', w: 3 },
  { id: 'bloom', if: { share: .5 }, give: 'part', want: 'like', w: 3 },
  { id: 'crush', if: { leftMin: .65 }, give: 'mix', w: 3 },
  { id: 'calm', if: {}, give: 'part', w: 1 },
];
const RUN = (() => {
  const N = typeof module !== 'undefined', G = N ? Object.assign({}, require('./data.js'), require('./parts.js'), require('./build.js'), { ...require('./fill.js'), SIM: require('./sim.js'), ...require('./designs.js'), ...require('./story.js') }) : { PARTS, BODIES, TECHS, ENH, IMPORT, RULE, FACTIONS, FIELDS, detsOf, BUILD, ARMY, SIM, DUMMIES, STORY, squadCost };
  const { PARTS: PT, BODIES: BD, BUILD: B, STORY: ST } = G, FK = Object.keys(G.FACTIONS), PK = Object.keys(PT), EK = Object.keys(ST.enh), C = RUNCFG; G.RULE.k = C.k;
  const rng = (r, k) => G.SIM.rng(G.SIM.hash(r.seed + '/' + k)), pick = (l, R) => l[(R() * l.length) | 0], mix = (l, R) => l.map(x => [R(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]), sum = (l, f) => l.reduce((t, x) => t + f(x), 0);
  const josa = (w, p) => { const [a, b] = p.split('/'), c = w.charCodeAt(w.length - 1) - 0xAC00, t = c % 28; return w + (c >= 0 && c < 11172 ? (t && !(a === '으로' && t === 8) ? a : b) : b); };
  /* 글의 칸을 채운다 */
  const fmt = (t, v) => t.replace(/\{([^|{}]+)(?:\|([^{}]+))?\}/g, (m, k, p) => { const x = v[k] == null ? '' : String(v[k]); return p ? josa(x, p) : x; });
  const nameP = p => PT[p].name, won_ = n => n.toLocaleString('ko');

  /* ── 종과 개체 ── */
  const one = u => { const d = B.parse(u); d.n = 1; return B.keyOf(d); }, limitAt = at => C.steps[Math.min(at, C.steps.length - 1)], stage = r => limitAt(r.at), limitOf = stage, sp = (r, id) => r.sp.find(s => s.id === id), menOf = (r, id) => r.men.filter(m => m.sp === id);
  const rank = m => Math.min(3, m.s), slots = m => Math.min(C.slots, m.s) + (m.hero ? 1 : 0), title = m => (m.s || !m.hero ? ST.ranks[rank(m)] : '') + (m.hero ? (m.s ? ' ' : '') + ST.hero : ''), manName = (r, m) => m.nm || (sp(r, m.sp) || { nm: '' }).nm + ' ' + m.no + '호';
  const keyOf = (r, m, bare) => { const e = (bare || r.wl !== m.id ? '' : 'w') + m.en; return (e ? '^' + e : '') + sp(r, m.sp).u; }, cost = (r, m) => B.def(keyOf(r, m)).cost, each = s => B.def(s.u).cost, enhCost = (r, m, c) => B.enhPrice(c, B.parse(sp(r, m.sp).u));
  const total = r => sum(r.men, m => cost(r, m)), left = r => limitOf(r) - total(r);
  /* 아미를 부대로 묶는다: 워로드는 혼자, 나머지는 종끼리 group 기까지 */
  function squads(r) { const o = []; const put = (s, l) => { const d = B.parse(s.u); d.n = l.length; const tags = {}, lk = {}, rk = {}, own = {}; for (const m of l) { if (m.s || m.hero || m.nm) tags[m.id] = manName(r, m); if (m.look) lk[m.id] = m.look; if (m.s || m.hero) rk[m.id] = [rank(m), m.hero ? 1 : 0]; if (m.nm) own[m.id] = m.nm; } // lk, rk, own 은 그림에만 쓴다: 꾸민 모습, 계급, 지어 준 이름
      o.push({ u: B.keyOf(d), ks: l.map(m => keyOf(r, m)), ids: l.map(m => m.id), nm: l.length === 1 ? manName(r, l[0]) : s.nm, sp: s.id, ord: s.ord || G.ARMY.ordOf(s.u), tags, ...(s.look ? { look: s.look } : {}), ...(Object.keys(lk).length ? { lk } : {}), ...(Object.keys(rk).length ? { rk } : {}), ...(Object.keys(own).length ? { own } : {}) }); };
    for (const s of r.sp) { const l = menOf(r, s.id), w = l.filter(m => m.id === r.wl), z = l.filter(m => m.id !== r.wl).sort((a, b) => b.s - a.s || a.id - b.id), mx = Math.min(C.group, B.size(B.parse(s.u)).max); if (w.length) put(s, w); const k = Math.ceil(z.length / mx); for (let i = 0; i < k; i++) put(s, z.filter((_, j) => j % k === i)); } return o; }
  const army = r => ({ f: r.f, d: r.d, name: r.nm, pm: r.pm, pa: r.pa, tech: r.tech, sq: squads(r) });
  const ready = r => !r.men.length ? '아미에 아무도 없어요.' : left(r) < 0 ? -left(r) + '점 넘었어요. 누군가를 내보내거나 종을 고쳐야 해요.' : '';
  /* 한 기 들이기, 내보내기 */
  function recruit(r, id) { const s = sp(r, id); if (each(s) > left(r) || r.men.length >= C.men) return null; const m = { id: (r.mid = (r.mid || 0) + 1), sp: id, no: (s.no = (s.no || 0) + 1), nm: '', s: 0, hero: 0, en: '', kn: 0, kp: 0, b: 0, at: r.n, log: [] }; note(r, m, 'join', { 점수: won_(stage(r)) }); r.men.push(m); crown(r); return m; }
  function dismiss(r, id) { r.men = r.men.filter(m => m.id !== id); crown(r); }
  /* 워로드가 없으면 계급이 높고 비싼 개체가 맡는다 */
  function crown(r) { if (r.men.some(m => m.id === r.wl)) return; const l = r.men.slice().sort((a, b) => slots(b) - slots(a) || cost(r, b) - cost(r, a)); r.wl = l.length ? l[0].id : 0; }
  function fill(r) { for (let g = 0; g < C.men; g++) { const l = r.sp.filter(s => each(s) <= left(r)).sort((a, b) => menOf(r, a.id).length * each(a) - menOf(r, b.id).length * each(b)); if (!l.length || !recruit(r, l[0].id)) break; } }
  function enhance(r, m, c) { if (m.en.includes(c) || m.en.length >= slots(m) || enhCost(r, m, c) > left(r)) return false; m.en += c; note(r, m, 'enh', { 부품: ST.enh[c][0] }); return true; }
  const strip = (m, c) => { m.en = m.en.replace(c, ''); };
  /* 고친 설계가 성장 기회를 얼마나 쓰는가: 새로 붙은 부품 하나에 1, 몸이 바뀌면 bodyCost */
  function growth(a, b) { const c = {}; for (const q of a.parts) c[q.p] = (c[q.p] || 0) + 1; const add = [], lost = []; for (const q of b.parts) if (c[q.p]) c[q.p]--; else add.push(q.p); for (const p in c) for (let i = 0; i < c[p]; i++) lost.push(p); return { use: add.length + (a.body !== b.body ? C.bodyCost : 0), add, lost, body: a.body !== b.body }; }
  const allowed = r => PK.filter(p => PT[p].f === r.f && (PT[p].x ? r.tech[PT[p].x] === p : r.pool.includes(p)));
  /* 이 설계를 굳힐 수 있는가. id: 고치는 종(0 이면 새 종) */
  function check(r, d, id) {
    const w = B.wrong(d, r.tech); if (w) return w; const ok = allowed(r); if (d.parts.some(q => !ok.includes(q.p))) return '아직 얻지 못한 부품이 있어요.'; if (!r.bodies.includes(d.body)) return '아직 얻지 못한 몸이에요.'; if (B.each(d) > limitOf(r)) return '한 기가 ' + won_(limitOf(r)) + '점을 넘어요.';
    if (!id) { const f = !r.sp.length && !r.n, m = f ? C.first : C.young; if (d.parts.length > m) return (f ? '첫 종은' : '새 종은') + ' 부품 ' + m + '개까지예요.'; if (r.sp.length >= C.species) return '종은 ' + C.species + '가지까지예요. 하나를 떠나보내야 해요.'; if (!f && r.grow < C.newCost) return '새 종에는 성장 기회가 ' + C.newCost + '번 필요해요.'; }
    else { const g = growth(B.parse(sp(r, id).u), d); if (g.use > r.grow) return '성장 기회가 ' + (g.use - r.grow) + '번 모자라요.'; } return '';
  }
  const note = (r, x, k, v) => x.log.push({ at: r.n, t: fmt(ST.notes[k], v || {}) });
  /* 설계를 굳힌다: 새 종이거나 있던 종의 진화. 진화하면 살아 있는 개체도 함께 바뀐다 */
  function settle(r, d, id, nm, look) {
    const e = B.clone(d); e.n = 1; const u = B.keyOf(e); let s;
    if (!id) { s = { id: (r.nid = (r.nid || 0) + 1), nm: nm || B.autoName(e).slice(0, 14), u, ord: '', from: r.n, looks: [{ at: r.n, u }], log: [], rec: { b: 0, kn: 0, lost: 0, by: {} } }; note(r, s, 'born', { 점수: won_(stage(r)) }); if (r.sp.length || r.n) r.grow -= C.newCost; else if (r.heir) note(r, s, 'heir', { 종: r.heir.nm, 부품: nameP(r.heir.p) }); r.sp.push(s); }
    else { s = sp(r, id); const g = growth(B.parse(s.u), e); r.grow -= g.use; if (nm) s.nm = nm; if (u !== s.u) { s.u = u; if (g.body) note(r, s, 'body', { 부품: BD[e.body].name }); if (g.add.length) note(r, s, 'grow', { 부품: [...new Set(g.add)].map(nameP).join(', ') }); if (g.lost.length) note(r, s, 'shed', { 부품: [...new Set(g.lost)].map(nameP).join(', ') }); const l = s.looks[s.looks.length - 1]; if (l.at === r.n) l.u = u; else s.looks.push({ at: r.n, u }); } }
    if (look) s.look = look; else delete s.look; crown(r); return s;
  }
  function release(r, id) { r.men = r.men.filter(m => m.sp !== id); const s = sp(r, id); r.sp = r.sp.filter(x => x !== s); r.gone.push(slim(r, s)); crown(r); }
  const slim = (r, s) => ({ nm: s.nm, f: r.f, u: s.u, look: s.look, pm: r.pm, pa: r.pa, looks: s.looks, log: s.log, rec: s.rec, from: s.from }), slimMan = (r, m) => ({ nm: manName(r, m), f: r.f, u: sp(r, m.sp).u, look: m.look ? { ...sp(r, m.sp).look, ...m.look } : sp(r, m.sp).look, pm: r.pm, pa: r.pa, s: m.s, hero: m.hero, en: m.en, kn: m.kn, kp: Math.round(m.kp), log: m.log, dead: m.dead || 0, ...(m.look || m.nm ? { my: 1 } : {}) });

  /* ── 상대 ── */
  function lineup(f, u, pts) { const D = B.parse(u), e = B.each(D), mx = Math.min(C.group, B.size(D).max); let m = Math.max(1, Math.min(40, Math.round(pts / e))); const sq = []; while (m > 0 && sq.length < 8) { const n = Math.min(mx, m); m -= n; D.n = n; const k = B.keyOf(D); sq.push({ u: k, ord: G.ARMY.ordOf(k), x: 80 + (sq.length % 5 - 2) * 27, y: 182 + ((sq.length / 5) | 0) * 26 }); } return { f, d: G.detsOf(f)[0], sq }; }
  /* 설계가 얼마나 쓸 만한가: 정해진 네 상대와 짧게 붙인다. 상대를 고를 때만 쓰고, 사람에게는 보여 주지 않는다 */
  function rate(u, pts) { const f = B.fac(B.parse(u)); return sum(G.DUMMIES.slice(0, 4), (q, ) => { const S = G.SIM.run([lineup(f, u, pts), lineup(B.fac(B.parse(q.u)), q.u, pts)], 7, 0, -1, 60); return S.left[0] / S.pts0[0] - S.left[1] / S.pts0[1]; }) / 4; }
  function foe(r) {
    const at = r.at, R = rng(r, 'foe' + r.n), L = limitAt(at), K = C.foe[Math.min(at, C.foe.length - 1)], prev = r.prev, f = pick(FK.filter(x => x !== prev), R), tech = {}; if (L >= 500) { const t = pick(Object.keys(G.TECHS).filter(t => G.TECHS[t] !== f), R); tech[t] = pick(PK.filter(p => PT[p].f === f && PT[p].x === t), R); }
    const k = L >= 1500 ? 4 : L >= 1000 ? 3 : L >= 500 ? 2 : 1 + (R() < .5 ? 1 : 0), sizes = L < 500 ? ['s', 'm'] : L < 1500 ? ['s', 'm', 'm', 'l'] : ['s', 'm', 'l', 'g'], pool = []; for (let i = 0; pool.length < 12 && i < 80; i++) { const d = B.random(f, R, pick(sizes, R), tech); if (d && B.each(d) <= L * K * .55 && d.parts.length <= (L < 1000 ? 6 : 12)) { d.n = 1; pool.push(B.keyOf(d)); } }
    const s = pool.map(u => [rate(u, Math.min(1000, L * .7)), u]).sort((a, b) => b[0] - a[0]), lo = Math.max(0, 4 - at), use = []; for (const [, u] of s.slice(lo)) if (use.length < k && !use.some(x => B.parse(x).body === B.parse(u).body && R() < .8)) use.push(u); if (!use.length) use.push(s[0][1]);
    const nm = ST.rivals[f], seen = r.fights.filter(z => z.f === f && z.end === 'win').length, x = { f, nm: nm[Math.min(seen, nm.length - 1)], d: pick(G.detsOf(f), R), pm: (R() * 14) | 0, pa: -1, tech, at, sp: use.map((u, i) => ({ id: i + 1, u, nm: B.autoName(B.parse(u)).slice(0, 14), ord: '' })), men: [], wl: 0, field: (R() * G.FIELDS.length) | 0 };
    x.want = x.sp.map(() => .6 + R());
    raise(x, L * K);
    x.lim = total(x); if (at >= C.foeEnh) for (const m of mix(x.men, R).slice(0, 2 + at)) { m.s = 1 + (R() * 3 | 0); const c = pick(EK, R); m.en = c; if (total(x) > L) m.en = ''; } x.men.sort((a, b) => a.id - b.id); crown(x); const w = x.men.find(m => m.id === x.wl); if (w) w.nm = x.nm + ' ' + ST.warlord; return x;
  }
  /* 상대를 lim 점까지 채운다. 종의 비율(want)은 지킨다 */
  function raise(x, lim) { for (let g = 0; g < 80; g++) { const c = x.sp.map((s, i) => [menOf(x, s.id).length * each(s) / x.want[i], s]).filter(([, s]) => total(x) + each(s) <= lim).sort((a, b) => a[0] - b[0]); if (!c.length) break; const s = c[0][1]; x.men.push({ id: (x.mid = (x.mid || 0) + 1), sp: s.id, no: (s.no = (s.no || 0) + 1), nm: '', s: 0, hero: 0, en: '' }); } return x; }
  /* 퇴각한 뒤: 같은 상대가 back 만큼 더 준비해서 온다. 처음 구성의 비율대로 늘고, 워로드도 다시 온다 */
  function harden(r) { const x = r.foe, tot = total(x); x.up = (x.up || 0) + 1; x.was = x.sp.map(s => menOf(x, s.id).length); if (x.up === 1) { x.base = tot; x.want = x.sp.map(s => sum(menOf(x, s.id), m => cost(x, m)) || each(s)); } const lim = x.base * (1 + C.back * x.up), R = rng(r, 'up' + r.n); raise(x, lim); let g = 60; while (g-- > 0 && total(x) < lim - 3) { const m = pick(x.men, R), c = pick(EK, R); if (m.en.includes(c) || m.en.length >= C.slots || total(x) + enhCost(x, m, c) > lim) continue; m.en += c; m.s = Math.max(m.s, m.en.length); } } // 개체를 더 들일 점수가 안 되면 남은 점수로 인핸스먼트를 산다

  /* ── 원정의 흐름 ── phase: first(첫 종 만들기) home, event, over */
  function create(f, seed, heir) { const S = STARTER[f], r = { v: 2, f, seed, nm: G.FACTIONS[f].name + ' 원정대', pm: -1, pa: -1, d: G.detsOf(f)[0], at: 0, phase: 'first', grow: 0, pool: S.parts.slice(), bodies: S.bodies.slice(), tech: {}, sp: [], men: [], wl: 0, gone: [], fallen: [], foe: null, prev: null, n: 0, win: 0, fights: [], seen: {}, heir: heir && heir.p && !S.parts.includes(heir.p) ? heir : null }; if (r.heir) r.pool.push(r.heir.p); r.foe = foe(r); return r; }
  /* 싸움이 끝났다. S: 전투 기록(내 쪽이 0). 죽은 개체는 사라진다. 이기면 산 개체가 한 계급 오르고 점수 한도가 커진다.
     퇴각하거나 시간이 다 되어 밀리면 산 개체만 데리고 돌아온다. 한 기도 못 돌아오면 원정이 끝난다 */
  function after(r, S) {
    const x = r.foe, won = S.win === 0, F = { won, left: S.left[0] / S.pts0[0], foe: x, sp: {}, up: [], dead: [], n: r.men.length }, E = {}; for (const e of S.m) if (e.man != null && e.side === 0) E[e.man] = e;
    const live = r.men.filter(m => E[m.id] && !E[m.id].dead).length; F.end = won ? 'win' : live ? 'back' : 'wipe';
    for (const s of r.sp) { const L = S.sq[0].filter(l => l.q.sp === s.id), M = menOf(r, s.id), by = {}; if (!M.length) continue; let dealt = 0; for (const l of L) { dealt += l.dealt; for (const k in l.by) if (PT[k]) { by[k] = (by[k] || 0) + l.by[k].d; s.rec.by[k] = Math.round((s.rec.by[k] || 0) + l.by[k].d); } } const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0], alive = M.filter(m => E[m.id] && !E[m.id].dead).length;
      F.sp[s.id] = { n: M.length, alive, kill: sum(L, l => l.kill), cost: sum(M, m => cost(r, m)), top: top && top[1] > 0 ? top[0] : null, share: top && dealt ? top[1] / dealt : 0 }; s.rec.b++; s.rec.lost += M.length - alive; s.rec.kn += sum(M, m => E[m.id] ? E[m.id].kn : 0); note(r, s, F.end, { 상대: x.nm, 전체: M.length, 수: alive }); if (F.sp[s.id].top) note(r, s, 'best', { 부품: nameP(F.sp[s.id].top) }); }
    for (const m of r.men) { const e = E[m.id], v = { 상대: x.nm, 수: e ? e.kn : 0 }; m.b++; if (e) { m.kn += e.kn; m.kp += e.kp; } if (e && !e.dead) { const r0 = rank(m), h0 = m.hero; note(r, m, won ? 'home' : 'fled', v); if (e.kn) note(r, m, 'kills', v); if (won) m.s++; if (won && e.slew) { note(r, m, 'slew', v); m.hero = 1; } if (rank(m) !== r0 || m.hero !== h0) { note(r, m, 'rank', { 계급: title(m) }); F.up.push({ id: m.id, rank: rank(m) !== r0, hero: m.hero !== h0 }); } } else { if (e && e.kn) note(r, m, 'kills', v); note(r, m, 'died', v); m.dead = 1; F.dead.push(m.id); } }
    const fell = r.men.filter(m => m.dead); F.fell = fell; F.names = {}; for (const m of r.men) F.names[m.id] = manName(r, m); r.fights.push({ n: r.n, lim: stage(r), foe: x.nm, f: x.f, end: F.end, out: r.men.length, back: live }); r.n++;
    if (F.end === 'wipe') { r.phase = 'over'; r.last = x.nm; return F; }
    for (const m of fell) if (m.s || m.hero || m.nm || m.look) r.fallen.push({ ...slimMan(r, m), n: r.n - 1 }); r.men = r.men.filter(m => !m.dead); crown(r);
    if (won) { const p0 = stage(r); r.win++; r.at++; r.grow = Math.min(C.growMax, r.grow + C.grow); r.todo = [event(r, F), stage(r) > p0 ? offer(r, { id: 'size', give: 'body' }, F, null, null) : offer(r, { id: 'calm', give: 'part' }, F, null, null)].filter(Boolean); }
    else { r.grow = Math.min(C.growMax, r.grow + C.retreatGrow); r.todo = []; }
    r.phase = r.todo.length ? 'event' : 'home'; if (won) { r.prev = x.f; r.foe = foe(r); } else harden(r); return F;
  }
  /* 어떤 사건이 일어나는가 */
  function event(r, F) {
    const x = F.foe, U = x.men.map(m => [B.def(sp(x, m.sp).u), cost(x, m)]), all = sum(U, u => u[1]) || 1, fly = sum(U, ([u, c]) => u.fly ? c : 0) / all, hard = sum(U, ([u, c]) => u.ar * c) / all, by = r.sp.filter(s => F.sp[s.id]), hero = by.slice().sort((a, b) => F.sp[b.id].kill / F.sp[b.id].cost - F.sp[a.id].kill / F.sp[a.id].cost)[0], wiped = by.find(s => !F.sp[s.id].alive), man = f => { const u = F.up.find(f); return u && r.men.find(m => m.id === u.id); }, H = man(u => u.hero), M = man(u => u.rank && r.men.find(m => m.id === u.id).s === 3), D = F.fell.filter(m => m.s).sort((a, b) => b.s - a.s)[0];
    const ok = e => { const c = e.if; return (c.leftMax == null || F.left <= c.leftMax) && (c.leftMin == null || F.left >= c.leftMin) && (!c.hero || H) && (!c.master || M) && (!c.fallen || D) && (!c.wiped || wiped) && (!c.tech || (x.f !== r.f && Object.keys(r.tech).length < G.IMPORT.max && Object.keys(G.TECHS).some(t => G.TECHS[t] === x.f && !r.tech[t]))) && (!c.foeFly || fly >= c.foeFly) && (!c.foeMany || x.men.length >= c.foeMany) && (!c.foeHard || hard >= c.foeHard) && (!c.share || (F.sp[hero.id].share >= c.share && F.sp[hero.id].top)); };
    const l = EVENTS.filter(ok).sort((a, b) => b.w / (1 + 2 * (r.seen[b.id] || 0)) - a.w / (1 + 2 * (r.seen[a.id] || 0))); for (const e of l) { const m = e.id === 'hero' ? H : e.id === 'master' ? M : e.id === 'fallen' ? D : null, o = offer(r, e, F, m ? sp(r, m.sp) : e.id === 'scar' ? wiped : hero, m); if (o) { r.seen[e.id] = (r.seen[e.id] || 0) + 1; return o; } } return null;
  }
  const WANT = { sky: p => PT[p].fx.shoot && PT[p].fx.shoot.rg > 12, wall: p => { const s = PT[p].fx.shoot; return s && (s.pure || s.dm >= 14 || (s.hit && (s.hit.shred || s.hit.burn))) || PT[p].fx.rider; }, swarm: p => { const s = PT[p].fx.shoot; return s && (s.splash || s.cone || s.chain || s.line) || PT[p].fx.blast || PT[p].fx.aura && PT[p].fx.aura.burn; } };
  /* 후보 셋을 만든다. 낼 것이 없으면 null */
  function offer(r, e, F, s, m) {
    const R = rng(r, e.id + r.n), x = F.foe, f = s && F.sp[s.id], have = new Set(r.pool), native = PK.filter(p => PT[p].f === r.f && !PT[p].x && !have.has(p)), SH = G.IMPORT.show, one = l => mix(l, R).map(p => ({ k: 'part', p })); let c = [];
    if (e.give === 'tech') { const t = pick(Object.keys(G.TECHS).filter(t => G.TECHS[t] === x.f && !r.tech[t]), R); c = PK.filter(p => PT[p].f === r.f && PT[p].x === t).map(p => ({ k: 'tech', p })); }
    else if (e.give === 'body') c = mix(Object.keys(BD).filter(b => BD[b].f === r.f && !r.bodies.includes(b)), R).map(b => ({ k: 'body', b }));
    else if (e.want === 'like') { const q = f && PT[f.top]; c = one(native.filter(p => q && PT[p].k === q.k && PT[p].need[0] === q.need[0])); if (c.length < 2) return null; }
    else if (e.want) { const w = one(native.filter(WANT[e.want])); if (!w.length) return null; c = w.slice(0, 2).concat(one(native.filter(p => !w.some(z => z.p === p)))); }
    else { for (const k of mix(['arm', 'organ', 'organ', 'leg', 'link'], R)) { const p = pick(native.filter(p => PT[p].k === k && !c.some(z => z.p === p)), R); if (p) c.push({ k: 'part', p }); } if (e.give === 'mix') c = c.slice(0, SH - 1).concat([{ k: 'grow', n: 2 }]); }
    c = c.slice(0, SH); if (!c.length) return null; return { id: e.id, sp: s ? s.id : 0, u: s ? s.u : '', v: { 종: s ? s.nm : '', 개체: m ? F.names[m.id] : '', 계급: m ? title(m) : '', 수: r.men.length, 전체: F.n, 부품: f && f.top ? nameP(f.top) : '', 상대: x.nm, 점수: won_(stage(r)) }, c };
  }
  function take(r, i) { const e = r.todo.shift(), c = e.c[i]; if (c.k === 'part') r.pool.push(c.p); else if (c.k === 'tech') r.tech[PT[c.p].x] = c.p; else if (c.k === 'body') r.bodies.push(c.b); else r.grow = Math.min(C.growMax + 2, r.grow + c.n); if (r.todo.length && c.k === 'part') { const n = r.todo[0]; n.c = n.c.filter(z => z.p !== c.p); if (!n.c.length) r.todo.shift(); } if (!r.todo.length) r.phase = 'home'; return c; }
  return { create, stage, harden, army, squads, cost, each, enhCost, total, left, limitOf, limitAt, fill, recruit, dismiss, crown, enhance, strip, ready, growth, check, settle, allowed, release, after, take, slim, slimMan, fmt, josa, rate, one, sp, menOf, rank, slots, title, manName, keyOf, CFG: C };
})();
if (typeof module !== 'undefined') module.exports = { RUN, RUNCFG, STARTER, EVENTS };
