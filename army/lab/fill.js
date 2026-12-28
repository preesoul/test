/* 아미 규칙과 채우기. 화면과 시험이 같은 것을 쓴다 */
const ARMY = (() => {
  const N = typeof module !== 'undefined', G = N ? Object.assign({}, require('./data.js'), require('./parts.js'), require('./build.js')) : { LIMIT, MAXU, RULE, IMPORT, BUILD, squadCost, armyCost }, B = G.BUILD;
  const kin = u => u[0] + u[1] + u.slice(3); // 모델 수만 다른 것은 같은 설계로 본다
  const ordOf = u => { const x = B.def(u); return x.rg >= 80 || !x.sp && !x.dig ? 'hold' : 'adv'; };
  /* 규칙에 어긋난 점. 없으면 빈 목록 */
  function errors(a) {
    const o = [], c = G.armyCost(a), k = {}; if (!a.sq.length) o.push('부대가 없어요.'); if (c > G.LIMIT) o.push(c - G.LIMIT + '점 넘었어요.'); if (a.sq.length > G.MAXU) o.push('부대는 ' + G.MAXU + '개까지예요.');
    let g = 0, m = 0; for (const q of a.sq) { const u = B.def(q.u); k[kin(q.u)] = (k[kin(q.u)] || 0) + 1; if (u.boss) g++; m += u.n; } if (Object.values(k).some(v => v > G.RULE.same)) o.push('같은 설계는 ' + G.RULE.same + '개 부대까지예요.'); if (g > G.RULE.giants) o.push('초대형은 ' + G.RULE.giants + '기까지예요.'); if (m > G.RULE.models) o.push('모델은 모두 ' + G.RULE.models + '기까지예요.');
    if (Object.keys(a.tech || {}).length > G.IMPORT.max) o.push('들여온 기술은 ' + G.IMPORT.max + '가지까지예요.'); return o;
  }
  /* 설계 목록 pool([{u, nm, look}])로 점수를 채우고, 모델 수를 조절해 한도에 바짝 붙인다. 있던 부대는 건드리지 않는다 */
  function fill(a, pool, R) {
    const keep = a.sq.length, full = () => errors(a).length > 0; let miss = 0; const put = q => { a.sq.push({ ord: ordOf(q.u), ...q }); if (full()) { a.sq.pop(); return false; } return true; };
    while (miss < 14 && a.sq.length < G.MAXU) { const p = pool[(R() * pool.length) | 0]; if (!put({ ...p })) miss++; }
    const setN = (u, n) => u.slice(0, 2) + n.toString(36) + u.slice(3);
    for (let i = 0; i < 1600 && G.armyCost(a) < G.LIMIT - 4; i++) { const c = G.armyCost(a);
      if (R() < .3 && a.sq.length < G.MAXU) { const p = pool[(R() * pool.length) | 0], n = 1 + (R() * 3 | 0); if (n <= B.size(B.parse(p.u)).max) put({ ...p, u: setN(p.u, n) }); continue; }
      if (a.sq.length <= keep) continue; if (R() < .15) { const j = keep + (R() * (a.sq.length - keep) | 0), old = a.sq[j], p = pool[(R() * pool.length) | 0], mx = B.size(B.parse(p.u)).max; a.sq[j] = { ...p, ord: ordOf(p.u), u: setN(p.u, 1 + (R() * mx | 0)) }; if (full() || G.armyCost(a) < c - 30 * R()) a.sq[j] = old; continue; }
      const j = keep + (R() * (a.sq.length - keep) | 0), old = a.sq[j].u, mx = B.size(B.parse(old)).max, n = 1 + (R() * mx | 0); a.sq[j].u = setN(old, n); if (full() || G.armyCost(a) < c - (i < 900 ? 40 * R() * R() : 0)) a.sq[j].u = old; }
    return a;
  }
  return { errors, fill, kin, ordOf };
})();
if (typeof module !== 'undefined') module.exports = { ARMY };
