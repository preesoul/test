/* 지형 그리기. 전투 화면과 편성판이 같은 그림을 쓴다. X, Y 는 판 좌표를 화면 좌표로 바꾸는 함수, k 는 판 1칸의 화면 크기(가로, 세로) */
const FIELD = (() => {
  const seed = (x, y) => SIM.rng(((x * 7919) ^ (y * 104729)) | 0);
  function paint(g, m, X, Y, kx, ky) {
    const E = (x, y, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, Math.max(.1, a), Math.max(.1, b), 0, 0, 7); g.fill(); };
    for (const p of m.p.filter(p => p.k === 'mire')) {
      const x = X(p.x), y = Y(p.y), a = p.a * kx, b = p.b * ky, R = seed(p.x, p.y), k = Math.min(kx, ky);
      E(x, y, a * 1.06, b * 1.1, '#a98f5c'); E(x, y, a, b, '#5f8579'); E(x - a * .08, y - b * .1, a * .82, b * .74, '#6f9a8c');
      for (let i = 0; i < 6; i++) { const t = R() * 6.28, r = Math.sqrt(R()) * .7; g.strokeStyle = 'rgba(225,244,232,.5)'; g.lineWidth = Math.max(1, k * .35); g.beginPath(); const u = x + Math.cos(t) * a * r, v = y + Math.sin(t) * b * r; g.moveTo(u - k * 2, v); g.lineTo(u + k * 2, v); g.stroke(); }
      g.strokeStyle = '#4c6b3b'; g.lineWidth = Math.max(1.2, k * .5); g.lineCap = 'round';
      for (let i = 0; i < 12; i++) { const t = R() * 6.28, u = x + Math.cos(t) * a * .95, v = y + Math.sin(t) * b * .95; for (const d of [-1, 0, 1]) { g.beginPath(); g.moveTo(u + d * k * .5, v); g.lineTo(u + d * k * 1.1, v - k * (2.2 + R())); g.stroke(); } }
    }
    for (const p of m.p.filter(p => p.k === 'ruin')) {
      const w = p.a * kx, h = p.b * ky, x = X(p.x) - w / 2, y = Y(p.y) - h / 2, R = seed(p.x, p.y), k = Math.min(kx, ky), T = k * 1.5;
      g.fillStyle = 'rgba(60,40,28,.2)'; g.fillRect(x + k, y + k * 1.4, w, h); g.fillStyle = '#b3a68c'; g.fillRect(x, y, w, h); g.fillStyle = '#c3b79c'; g.fillRect(x + T, y + T, w - T * 2, h - T * 2);
      g.strokeStyle = 'rgba(90,74,58,.35)'; g.lineWidth = Math.max(.8, k * .18); g.beginPath(); for (let i = 1; i < 4; i++) { g.moveTo(x + w * i / 4, y + T); g.lineTo(x + w * i / 4, y + h - T); } for (let i = 1; i < 3; i++) { g.moveTo(x + T, y + h * i / 3); g.lineTo(x + w - T, y + h * i / 3); } g.stroke();
      const wall = (a, b, c, d) => { g.fillStyle = '#5e4c46'; g.fillRect(a, b + k * .5, c, d + k * .8); g.fillStyle = '#8c7a6c'; g.fillRect(a, b - k * .5, c, d); g.fillStyle = '#ab9886'; g.fillRect(a, b - k * .5, c, d * .35); };
      const cut = .22 + R() * .2, cut2 = .55 + R() * .15; // 군데군데 무너진 벽
      wall(x, y, w * cut, T); wall(x + w * cut2, y, w * (1 - cut2), T); wall(x, y, T, h * .62); wall(x + w - T, y, T, h * .34); wall(x + w - T, y + h * .7, T, h * .3); wall(x, y + h - T, w * .3, T); wall(x + w * .72, y + h - T, w * .28, T);
      for (let i = 0; i < 7; i++) E(x + w * R(), y + h * (.2 + R() * .7), k * (.4 + R() * .6), k * (.3 + R() * .4), i % 2 ? '#8c7a6c' : '#6f5d54');
    }
    for (const p of m.p.filter(p => p.k === 'rock')) {
      const x = X(p.x), y = Y(p.y), a = p.a * kx, b = p.a * ky, R = seed(p.x, p.y), N = 11, r = [...Array(N)].map(() => .86 + R() * .2);
      const poly = (s, dx, dy, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < N; i++) { const t = i / N * 6.283, u = x + dx + Math.cos(t) * a * r[i] * s, v = y + dy + Math.sin(t) * b * r[i] * s; i ? g.lineTo(u, v) : g.moveTo(u, v); } g.closePath(); g.fill(); };
      E(x + a * .16, y + b * .2, a * 1.06, b * 1.02, 'rgba(50,30,25,.32)'); poly(1.02, 0, 0, '#4d403f'); poly(.94, -a * .02, -b * .07, '#7a6860'); poly(.7, -a * .06, -b * .17, '#9a8778'); poly(.4, -a * .1, -b * .27, '#b9a691');
      g.strokeStyle = 'rgba(50,34,32,.5)'; g.lineWidth = Math.max(1, Math.min(kx, ky) * .3); g.beginPath(); g.moveTo(x + a * .1, y - b * .3); g.lineTo(x + a * .3, y + b * .1); g.lineTo(x + a * .18, y + b * .5); g.stroke();
    }
  }
  /* 전장 전체를 작게: 아래가 우리 쪽 */
  function thumb(i, w) {
    const h = Math.round(w * 180 / 110), d = Math.min(3, devicePixelRatio || 1), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w * d; c.height = h * d; c.style.width = w + 'px'; c.style.height = h + 'px'; g.scale(d, d);
    const k = w / 110; g.fillStyle = '#d9c190'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(232,80,60,.2)'; g.fillRect(0, 9 * k, w, 60 * k); g.fillStyle = 'rgba(255,208,84,.42)'; g.fillRect(0, 111 * k, w, 60 * k);
    paint(g, FIELDS[i], x => x * k, y => y * k, k, k); return c;
  }
  /* 배치판 뒤에 까는 그림: 배치하는 네 줄(판의 세로 110.5에서 170.5)만. */
  function deck(i, el, y0 = 110.5, len = 60) { // y0 부터 len 만큼
    const r = el.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.round(r.width * d); c.height = Math.round(r.height * d); c.className = 'deck'; g.scale(d, d);
    const kx = r.width / 110, ky = r.height / len; paint(g, FIELDS[i], x => x * kx, y => (y - y0) * ky, kx, ky); el.prepend(c);
  }
  const at = (i, cell) => { const x = 11 + cell % COLS * 22, y = 118 + ((cell / COLS) | 0) * 15; const p = FIELDS[i].p.find(p => p.k === 'ruin' && Math.abs(p.x - x) < 3 && Math.abs(p.y - y) < 3); return !!p; };
  return { paint, thumb, deck, at };
})();
