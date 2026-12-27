/* 편성, 상대 고르기, 결과 화면 */
{
  const app = document.getElementById('app'), sheet = document.getElementById('sheet'), veil = document.getElementById('veil');
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), cl = o => JSON.parse(JSON.stringify(o));
  const FK = Object.keys(FACTIONS), UK = Object.keys(UNITS), OK_ = Object.keys(ORDERS), TK = Object.keys(TIERS), RK = Object.keys(TRAITS), AK = Object.keys(AURAS), DK = Object.keys(DETS);
  const ofF = SHOP;
  const IC = { adv: '<path d="M9 16V3M4 8l5-5 5 5"/>', hold: '<path d="M9 2l6 2v5c0 4-3 6-6 7-3-1-6-3-6-7V4z"/>', flank: '<path d="M4 16V9a5 5 0 0 1 10 0v5M10.500 11L14 14.500 17 11"/>' };
  const ic = k => '<svg class="ic" viewBox="0 0 18 18" aria-hidden="true">' + IC[k] + '</svg>';
  const toast = t => { const e = document.getElementById('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2200); };
  const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };

  const jq = (n, a, b) => '‘' + n + '’' + josa(n, a, b).slice(n.length);

  /* 저장. 이 주소를 함께 쓰는 다른 페이지가 있으므로 이 게임 이름표(myarmy.)가 붙은 칸만 읽고 쓴다.
     myarmy.draft: 지금 만지는 아미(자동 저장)   myarmy.saves: 저장함 */
  const K_DRAFT = 'myarmy.draft', K_SAVES = 'myarmy.saves', K_OLD = 'ownarmy.v1', MAXSAVE = 60;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const blank = f => ({ f, name: FACTIONS[f].name + ' 아미', pm: -1, pa: -1, d: detsOf(f)[0], sq: [] }); // 목록만 담는다. 자리는 판마다 새로 정한다
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const str = v => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').slice(0, 14);
  /* 밖에서 온 아미(저장, 코드)는 모두 여기를 지난다. 아는 칸만 옮겨 담고, 모르는 값이면 던진다. */
  function tidy(x) {
    const int = (v, lo, hi) => { if (!Number.isInteger(v) || v < lo || v > hi) throw 0; return v; }, nc = LOOK.colors.length - 1;
    if (!x || !own(FACTIONS, x.f) || !Array.isArray(x.sq) || x.sq.length > MAXU) throw 0;
    const a = blank(x.f), pool = SHOP(x.f); a.name = str(x.name).trim() || a.name; a.pm = int(x.pm, -1, nc); a.pa = int(x.pa, -1, nc);
    if (x.d != null) { if (!own(DETS, x.d) || DETS[x.d].f !== x.f) throw 0; a.d = x.d; } // 옛 저장과 옛 코드에는 없다. 옛 것에 있던 자리(cell)는 읽지 않는다
    a.sq = x.sq.map(r => {
      if (!pool.includes(r.u) || !own(ORDERS, r.ord)) throw 0;
      const q = { u: r.u, ord: r.ord };
      const l = r.look; if (l) q.look = { m: int(l.m ?? -1, -1, nc), a: int(l.a ?? -1, -1, nc), h: int(l.h ?? 0, 0, LOOK.head.length - 1), b: int(l.b ?? 0, 0, LOOK.back.length - 1), f: int(l.f ?? 0, 0, LOOK.face.length - 1), s: int(l.s ?? 1, 0, LOOK.size.length - 1) };
      if (r.nm) q.nm = str(r.nm);
      if (r.tier) { if (!own(TIERS, r.tier)) throw 0; q.tier = r.tier; q.nm = q.nm || ''; q.tr = [...new Set(Array.isArray(r.tr) ? r.tr : [])]; if (q.tr.length > TIERS[q.tier].slots || !q.tr.every(t => own(TRAITS, t))) throw 0; if (r.aura && r.tier === 'boss') { if (!own(AURAS, r.aura)) throw 0; q.aura = r.aura; } if (!q.look) q.look = { m: -1, a: -1, h: 0, b: 0, f: 0, s: 1 }; }
      return q;
    });
    return a;
  }
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const write = (k, v) => { try { const t = JSON.stringify(v); localStorage.setItem(k, t); return localStorage.getItem(k) === t; } catch (e) { return false; } };
  function saves() { // 다른 탭에서 바뀌었을 수 있으니 늘 새로 읽는다
    const x = read(K_SAVES), out = []; if (x && Array.isArray(x.list)) for (const s of x.list.slice(0, MAXSAVE)) try { out.push({ id: String(s.id).slice(0, 24), at: Number(s.at) || 0, a: tidy(s.a) }); } catch (e) { }
    return out;
  }
  const putSaves = l => write(K_SAVES, { v: 2, list: l });
  let D = null, hist = [], draftOk = true;
  const cur = () => D.a;
  const drafts = {}; // 종족마다 만지던 아미를 따로 둔다
  const keepDraft = () => { drafts[D.a.f] = D; const by = {}; for (const f of FK) if (drafts[f]) by[f] = { a: drafts[f].a, from: drafts[f].from, sample: drafts[f].sample }; draftOk = write(K_DRAFT, { v: 3, cur: D.a.f, by }); };
  const edit = fn => { hist.push(JSON.stringify(D.a)); if (hist.length > 60) hist.shift(); fn(D.a); D.sample = false; keepDraft(); };
  const same = (a, b) => JSON.stringify(tidy(a)) === JSON.stringify(tidy(b));
  const slot = () => D.from ? saves().find(s => s.id === D.from) : null;
  const dirty = () => { const s = slot(); return s ? !same(s.a, D.a) : D.a.sq.length > 0 && !D.sample; };
  const sampleOf = f => tidy(SAMPLES.find(s => s.f === f));
  /* 손대지 않은 견본인가: 전에는 견본이 깔린 채로 열렸다. 그때 깔린 견본 여덟 벌의 지문과 똑같을 때만 빈 아미로 바꾼다. 하나라도 고쳤으면 지문이 달라져서 그대로 남는다 */
  const OLDS = [2139317676, 2390349008, 302310298, 2724777815, 167556646, 261434484, 3859437990, 90240110];
  const sig = a => SIM.hash(JSON.stringify([a.f, a.name, a.pm, a.pa, a.sq.map(q => [q.u, q.ord, q.tier || 0, q.tier ? (q.tr || []) : 0, q.aura || 0, q.tier && q.look ? [q.look.m, q.look.a, q.look.h, q.look.b, q.look.f, q.look.s] : 0, q.nm || 0].join()).sort()]));
  const untouched = d => !d.from && d.a.d === detsOf(d.a.f)[0] && OLDS.includes(sig(d.a));
  /* 종족 바꾸기: 지금 아미는 그 종족 자리에 그대로 남고, 고른 종족에서 만지던 아미(없으면 빈 아미)가 열린다 */
  function toFaction(f) { if (drafts[f]) { D = drafts[f]; hist = []; keepDraft(); } else open_(blank(f)); view = 'list'; }
  const open_ = (a, from, sample) => { D = { a: cl(a), from: from || null, sample: !!sample }; delete D.a.memo; hist = []; keepDraft(); };
  /* 저장: 저장함에서 연 아미면 그 자리에 덮어쓰고, 아니면 새 칸에 넣는다 */
  function store(asNew) {
    const l = saves(), a = tidy(D.a); let s = !asNew && D.from ? l.find(x => x.id === D.from) : null;
    if (!s && l.length >= MAXSAVE) { toast('저장함이 가득 찼어요. ' + MAXSAVE + '개까지 넣을 수 있어요.'); return false; }
    if (s) { s.a = a; s.at = Date.now(); } else { s = { id: uid(), at: Date.now(), a }; l.unshift(s); }
    if (!putSaves(l)) { codeBox(encode(a), '이 브라우저에 저장하지 못했어요. 저장 공간이 찼거나 막혀 있어요. 아래 아미 코드를 복사해 두면 나중에 불러올 수 있어요.'); return false; }
    D.from = s.id; D.sample = false; keepDraft(); toast(jq(a.name, '을', '를') + ' 저장했어요.'); return true;
  }

  /* 아미 코드: 이름과 겉모습까지 담는다 */
  const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const un64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
  const pack = a => [FK.indexOf(a.f), a.name, a.pm, a.pa, a.sq.map(q => { const r = [UK.indexOf(q.u), OK_.indexOf(q.ord)]; if (q.tier) { const l = q.look || {}; r.push(TK.indexOf(q.tier), (q.tr || []).map(t => RK.indexOf(t)), AK.indexOf(q.aura), q.nm || '', [l.m ?? -1, l.a ?? -1, l.h | 0, l.b | 0, l.f | 0, l.s ?? 1]); } return r; }), DK.indexOf(a.d)];
  const encode = a => { const p = b64(JSON.stringify(pack(a))); return 'ARMY4.' + p + '.' + (SIM.hash(p) % 46656).toString(36); };
  function decode(t) {
    const m = /ARMY([1234])\.([\w-]{1,4000})\.([0-9a-z]+)/.exec(String(t).slice(0, 9000).replace(/\s+/g, '')); if (!m) throw '아미 코드가 아니에요. ARMY 로 시작하는 글을 통째로 붙여 주세요.';
    if ((SIM.hash(m[2]) % 46656).toString(36) !== m[3]) throw '코드가 중간에 잘렸거나 바뀌었어요. 다시 복사해 주세요.';
    try {
      const at = (l, i) => { if (!Number.isInteger(i) || i < 0 || i >= l.length) throw 0; return l[i]; }, v = +m[1];
      const [f, name, pm, pa, sq, d] = JSON.parse(un64(m[2])); if (!Array.isArray(sq) || sq.length > MAXU) throw 0;
      const x = { f: at(FK, f), name, pm, pa, ...(v >= 3 ? { d: at(DK, d) } : {}), sq: sq.map(r => { if (!Array.isArray(r)) throw 0; if (v < 4) r = [r[0], ...r.slice(2)]; const q = { u: at(UK, r[0]), ord: at(OK_, r[1]) }; if (r.length > 2) { q.tier = at(TK, r[2]); q.tr = r[3].map(i => at(RK, i)); if (r[4] !== -1) q.aura = at(AK, r[4]); q.nm = r[5]; const l = r[6]; q.look = { m: l[0], a: l[1], h: l[2], b: l[3], f: l[4], s: l[5] }; } return q; }) };
      const a = tidy(x), e = armyErrors(a); if (e.length) throw '규칙에 안 맞는 아미예요: ' + e[0]; return a;
    } catch (e) { throw typeof e === 'string' ? e : '이 코드는 읽을 수 없어요.'; }
  }
  const core = a => a.f + '|' + a.d + '|' + a.sq.map(q => [q.u, q.ord, q.tier || '', (q.tr || []).slice().sort().join('+'), q.aura || ''].join()).sort().join('|');
  let fsel = null; // 고른 전장. null 이면 판마다 무작위

  /* 그림 조각 */
  function mini(u, look, px, cls) { const d = Math.min(3, devicePixelRatio || 1), s = ART.sprite(u, look, Math.round(px * d)), W_ = s.w * .46, H_ = s.h * .92, c = document.createElement('canvas'); c.width = s.w; c.height = s.h; c.getContext('2d').drawImage(s.cut, W_ - s.cx, H_ - s.cy); c.style.width = s.w / d + 'px'; c.style.height = s.h / d + 'px'; if (cls) c.className = cls; return c; }
  const fit = u => ['treant', 'beast', 'colos', 'heli', 'sun'].includes(u) ? .72 : ['hook', 'gulper', 'howler', 'puff'].includes(u) ? .8 : UNITS[u].big ? .82 : 1;
  const lk = (a, q) => BATTLE.lookOf(a, q, !!q.tier);
  const put = (el, u, look, px) => { el.replaceChildren(mini(u, look, px * fit(u))); };

  let scr = 'build', foe = null, M = null, view = 'list', foeTab = 'pre', lastRes = null, live = null;
  const go = s => { document.getElementById('toast').classList.remove('on'); if (scr === 'build' && s !== 'build') view = 'list'; scr = s; closeSheet(); render(); scrollTo(0, 0); };
  function render() { if (live) { live.stop(); live = null; } document.body.classList.toggle('lock', scr === 'match' || scr === 'fight'); ({ start, build, foes, match, fight, result })[scr](); }

  /* ───────── 처음: 종족 고르기 ───────── */
  const TOP = { mil: 'tank', psy: 'colos', mon: 'beast', pla: 'treant' }, face = (f, px) => mini(TOP[f], {}, px * fit(TOP[f]));
  function start() {
    app.innerHTML = `<div class="wrap"><h1 class="tt">${esc(TEXT.title)}</h1><p class="mut" style="margin:4px 0 14px">종족을 고르세요. 언제든 바꿀 수 있어요.</p><div class="races"></div></div>`;
    for (const f of FK) { const b = document.createElement('button'); b.innerHTML = `<span class="stand"></span><span><b>${FACTIONS[f].name}</b><small>${FACTIONS[f].trait}: ${FACTIONS[f].desc}</small></span>`; b.firstChild.append(...SHOP(f).filter(u => u !== TOP[f]).slice(0, 2).map(u => mini(u, {}, 42 * fit(u)))); b.firstChild.insertBefore(face(f, 58), b.firstChild.lastChild); b.onclick = () => { toFaction(f); go('build'); }; app.querySelector('.races').append(b); }
  }

  /* ───────── 편성 ───────── */
  /* 가로로 긴 유닛 그림: 모델 수에 따라 한 기에서 세 기까지 */
  function pic(u, look, tier) { const el = document.createElement('span'); el.className = 'pic'; const n = tier ? 1 : UNITS[u].n > 5 ? 3 : UNITS[u].n > 1 ? 2 : 1, x0 = 50 - (n - 1) * 11; for (let i = 0; i < n; i++) { const c = mini(u, look, 40 * fit(u)); c.style.left = x0 + i * 22 + '%'; el.append(c); } return el; }
  /* 단추 옆에 뜨는 작은 차림표. L: [[글, 값, 할 일, 나쁜 일인가, 막힘]] */
  function menu(btn, L) {
    closeMenu(); const m = document.createElement('div'); m.className = 'pop'; m.setAttribute('role', 'menu'); for (const [t, v, f, bad, off] of L) { const b = document.createElement('button'); b.setAttribute('role', 'menuitem'); b.disabled = !!off; b.className = bad ? 'bad' : ''; b.innerHTML = '<span>' + esc(t) + '</span>' + (v ? '<b>' + esc(v) + '</b>' : ''); b.onclick = () => { closeMenu(); f(); }; m.append(b); }
    m._y = scrollY; document.body.append(m); const r = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight; m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px'; m.style.top = (r.bottom + h + 84 > innerHeight && r.top > h + 8 ? r.top - h - 4 : r.bottom + 4) + 'px'; m.querySelector('button').focus({ preventScroll: true });
  }
  const closeMenu = () => document.querySelectorAll('.pop').forEach(m => m.remove());
  addEventListener('pointerdown', e => { if (!e.target.closest('.pop')) closeMenu(); }, true); addEventListener('scroll', () => { const m = document.querySelector('.pop'); if (m && Math.abs(scrollY - m._y) > 30) closeMenu(); }, { passive: true }); addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  /* 역할 화면은 한 겹 들어간 화면이라, 폰의 뒤로 단추로도 목록에 돌아온다 */
  const enter = r => { view = r; history.pushState({ r }, ''); build(); scrollTo(0, 0); }, leave = () => { if (history.state && history.state.r) history.back(); else { view = 'list'; build(); } };
  addEventListener('popstate', () => { if (!sheet.hidden) { if (ROLEK.includes(view)) history.pushState({ r: view }, ''); return closeSheet(); } if (scr === 'build' && ROLEK.includes(view)) { view = 'list'; build(); scrollTo(0, 0); } });
  const ROLEK = ['hero', ...Object.keys(ROLES)], redo = () => { const y = scrollY; build(); scrollTo(0, y); };
  const canAdd = u => { const a = cur(); return a.sq.length >= MAXU ? '부대는 ' + MAXU + '개까지예요.' : a.sq.filter(q => q.u === u).length >= SAME ? '같은 유닛은 ' + SAME + '개까지예요.' : ''; };
  function add(u, tier) {
    const why = canAdd(u), a = cur(), left = LIMIT - armyCost(a), c = UNITS[u].cost + (tier ? TIERS[tier].cost : 0); if (why) return toast(why); if (c > left) return toast('점수가 ' + (c - left) + '점 모자라요.');
    if (tier && a.sq.filter(q => q.tier === tier).length >= TIERS[tier].max) return toast(josa(TIERS[tier].name, '은', '는') + ' ' + TIERS[tier].max + '명까지예요.'); if (tier && upCost(a) + TIERS[tier].cost > UPCAP.v) return toast('개량 한도 ' + UPCAP.v + '점을 넘어요.');
    edit(a => { const q = { u, ord: UNITS[u].rg >= 80 ? 'hold' : 'adv' }; if (tier) Object.assign(q, { tier, tr: [], nm: '', look: { m: -1, a: -1, h: tier === 'boss' ? 2 : 5, b: 1, f: 0, s: 1 } }); a.sq.push(q); }); redo(); if (tier) { tab = 'up'; squad(cur().sq.length - 1); }
  }
  const inRole = (r, q) => r === 'hero' ? !!q.tier : !q.tier && roleOf(q.u) === r;
  function build() { closeMenu(); ROLEK.includes(view) ? rolePage(view) : listPage(); }

  /* 역할 하나의 유닛 고르기 */
  function rolePage(r) {
    const a = cur(), hero = r === 'hero', T = TEXT.roles[r], c = armyCost(a), left = LIMIT - c;
    app.innerHTML = `<div class="wrap"><div class="top sticky"><button class="quiet arrow" id="bk" aria-label="목록으로">←</button><span class="total ${c > LIMIT ? 'over' : ''}"><b>${c}</b> / ${LIMIT}점${hero ? '<br><small>개량 ' + upCost(a) + ' / ' + UPCAP.v + '</small>' : ''}</span></div>
    <h2 style="margin:10px 0 4px">${T.name}</h2><p class="mut" style="margin-bottom:10px">${hero ? '엘리트나 보스로 키운 나만의 캐릭터를 넣어요.' : T.desc} 유닛을 누르면 정보가 나와요.</p><div class="rows" id="ul"></div></div>
    <div class="dock"><div><button class="quiet" id="undo" ${hist.length ? '' : 'disabled'}>되돌리기</button><button class="go grow" id="ok">목록으로</button></div></div>`;
    const L = app.querySelector('#ul');
    for (const k of hero ? ofF(a.f) : ofF(a.f).filter(u => roleOf(u) === r)) {
      const u = UNITS[k], mine = a.sq.filter(q => q.u === k && (hero ? q.tier : !q.tier)), n = mine.length, full = !!canAdd(k), d = document.createElement('div'); d.className = 'rowx' + (n ? ' has' : ''); d.dataset.u = k; const nf = document.createElement('button'); nf.className = 'in'; nf.append(pic(k, BATTLE.lookOf(a, {}, false))); nf.onclick = () => info(k, hero ? 'elite' : '');
      const t = document.createElement('span'); t.className = 'tx'; t.innerHTML = `<b>${u.name}</b> ${u.n > 1 ? '(' + u.n + ')' : ''}${u.fly ? ' <i class="tag">비행</i>' : ''}<em>${u.cost}점${n ? ' / ×' + n : ''}</em><small>${u.desc}</small>`; nf.append(t); d.append(nf);
      const m = document.createElement('button'), pl = document.createElement('button'); m.className = 'rnd'; m.textContent = '−'; m.setAttribute('aria-label', u.name + ' 하나 빼기'); m.hidden = !n; pl.className = 'rnd pl'; pl.textContent = '+'; pl.setAttribute('aria-label', u.name + ' 넣기'); pl.disabled = full;
      m.onclick = () => { edit(a => { for (let i = a.sq.length - 1; i >= 0; i--) if (a.sq[i].u === k && (hero ? a.sq[i].tier : !a.sq[i].tier)) { a.sq.splice(i, 1); break; } }); redo(); };
      pl.onclick = () => hero ? menu(pl, TK.map(t => { const no = a.sq.filter(q => q.tier === t).length >= TIERS[t].max; return [TIERS[t].name, no ? '자리 없음' : u.cost + TIERS[t].cost + '점', () => add(k, t), 0, no]; })) : add(k); d.append(m, pl); L.append(d);
    }
    app.querySelector('#bk').onclick = app.querySelector('#ok').onclick = leave; app.querySelector('#undo').onclick = () => { D.a = JSON.parse(hist.pop()); keepDraft(); redo(); };
  }

  /* 목록 */
  function listPage() {
    const a = cur(), c = armyCost(a), up = upCost(a), er = armyErrors(a), used = a.sq.length, det = view === 'det';
    app.innerHTML = `<div class="wrap"><div class="race" role="group" aria-label="종족">${FK.map(f => `<button data-race="${f}" class="${a.f === f ? 'on' : ''}" aria-pressed="${a.f === f}"><span></span>${FACTIONS[f].name}</button>`).join('')}</div>
    <div class="top"><div class="seg tabs"><button id="v0" class="${det ? '' : 'on'}">목록</button><button id="v1" class="${det ? 'on' : ''}">디태치먼트</button></div><button id="sv" class="${dirty() ? 'go' : 'quiet'}">저장</button><button class="quiet" id="box">저장함</button></div>
    <div class="card"><span class="em"></span><div><input id="nm" maxlength="14" aria-label="아미 이름" value="${esc(a.name)}"><small>${DETS[a.d].name}</small><p class="${c > LIMIT ? 'bad' : ''}"><b>${c}</b> / ${LIMIT}점 <span class="${up > UPCAP.v ? 'bad' : ''}">개량 ${up} / ${UPCAP.v}</span></p></div><button class="dots" id="mo" aria-label="더 보기">⋮</button><div class="bar"><i style="width:${Math.min(100, c / LIMIT * 100)}%;${c > LIMIT ? 'background:var(--foe)' : ''}"></i></div></div>
    <p class="mut" id="st8">${!draftOk ? '이 브라우저는 저장이 막혀 있어요. 아미 코드로 보관해 주세요.' : dirty() ? (D.from ? '저장 안 한 변경이 있어요.' : '아직 저장함에 없는 아미예요.') : D.from ? '저장된 아미예요.' : '빈 아미예요. 역할 옆의 + 를 눌러 담으세요.'}</p>
    ${er.length && used ? `<p class="bad" style="margin-bottom:8px">${er.map(esc).join(', ')}</p>` : ''}
    ${det ? '<div class="opts" id="dl"></div>' : `<div class="row" style="margin:2px 0 4px"><button class="quiet" id="undo" ${hist.length ? '' : 'disabled'}>되돌리기</button><button class="quiet" id="clr" ${used ? '' : 'disabled'}>유닛 전부 지우기</button></div><div id="ul"></div>`}
    <p class="mut" style="margin-top:16px"><b style="color:var(--ink)">${FACTIONS[a.f].name}의 특성, ${FACTIONS[a.f].trait}.</b> ${FACTIONS[a.f].desc}</p></div>
    <div class="dock"><div><button class="quiet" id="toF">상대 바꾸기</button><button class="go grow" id="again" ${er.length ? 'disabled' : ''}>${esc(josa(foe.name, '과', '와'))} 게임 시작</button></div></div>`;
    const $ = i => app.querySelector('#' + i); app.querySelectorAll('[data-race]').forEach(b => { b.firstChild.append(face(b.dataset.race, 37)); b.onclick = () => { if (b.dataset.race !== D.a.f) { toFaction(b.dataset.race); build(); } }; }); app.querySelector('.em').append(mini(TOP[a.f], BATTLE.lookOf(a, {}, false), 50 * fit(TOP[a.f])));
    if (det) for (const d of detsOf(a.f)) { const b = document.createElement('button'); b.dataset.d = d; b.className = a.d === d ? 'on' : ''; b.setAttribute('aria-pressed', a.d === d); b.innerHTML = `<b>${DETS[d].name}</b><small>${DETS[d].desc}</small>`; b.onclick = () => { if (a.d !== d) edit(a => { a.d = d; }); redo(); }; $('dl').append(b); }
    else for (const r of ROLEK) {
      const l = a.sq.map((q, i) => [q, i]).filter(([q]) => inRole(r, q)).sort((x, y) => (y[0].tier === 'boss') - (x[0].tier === 'boss') || UK.indexOf(x[0].u) - UK.indexOf(y[0].u)), h = document.createElement('button'); h.className = 'role'; h.dataset.r = r; h.innerHTML = `<b>${TEXT.roles[r].name}</b><small>${l.length ? l.length + '개, ' + l.reduce((s, [q]) => s + squadCost(q), 0) + '점' : ''}</small><i>+</i>`; h.setAttribute('aria-label', TEXT.roles[r].name + ' 넣기'); h.onclick = () => enter(r); $('ul').append(h);
      for (const [q, i] of l) { const u = UNITS[q.u], d = document.createElement('div'); d.className = 'rowx has ' + (q.tier || ''); d.dataset.i = i; const b = document.createElement('button'); b.className = 'in'; b.append(pic(q.u, lk(a, q), q.tier));
        const t = document.createElement('span'); t.className = 'tx'; t.innerHTML = `<b>${esc(q.tier && q.nm ? q.nm : BATTLE.nameOf(q))}</b> ${u.n > 1 ? '(' + u.n + ')' : ''}<em>${squadCost(q)}점 <span>${ic(q.ord)} ${ORDERS[q.ord].name}</span></em>${q.tier ? '<small>' + (q.nm ? esc(u.name) + ' ' + TIERS[q.tier].name + '. ' : '') + ((q.tr || []).map(t => TRAITS[t].name).join(', ') || '특성 없음') + (q.aura ? ', 오라 ' + AURAS[q.aura].name : '') + '</small>' : ''}`; b.append(t); b.onclick = () => squad(i);
        const m = document.createElement('button'); m.className = 'dots'; m.textContent = '⋮'; m.setAttribute('aria-label', BATTLE.nameOf(q) + ' 더 보기'); m.onclick = () => menu(m, [['고치기', '', () => squad(i)], ['하나 더 넣기', u.cost + '점', () => add(q.u), 0, !!canAdd(q.u)], ['빼기', '', () => { edit(a => { a.sq.splice(i, 1); }); redo(); }, 1]]); d.append(b, m); $('ul').append(d); }
    }
    $('v0').onclick = () => { view = 'list'; redo(); }; $('v1').onclick = () => { view = 'det'; redo(); }; $('nm').onchange = e => { edit(a => { a.name = str(e.target.value).trim() || FACTIONS[a.f].name + ' 아미'; }); build(); };
    $('sv').onclick = () => { if (store() && scr === 'build') build(); }; $('box').onclick = armies; $('toF').onclick = () => go('foes'); $('again').onclick = () => begin();
    const clear = () => { edit(a => { a.sq = []; }); redo(); toast('모두 지웠어요. 되돌리기를 누르면 되살아나요.'); }; if ($('undo')) { $('undo').onclick = () => { D.a = JSON.parse(hist.pop()); keepDraft(); redo(); }; $('clr').onclick = clear; }
    $('mo').onclick = () => menu($('mo'), [['아미 코드 복사', '', () => copyCode(cur()), 0, !used], ['아미 색칠', '', paint], ['무작위로 채우기', '', () => { edit(fill); view = 'list'; redo(); }], ['견본 아미 열기', '', () => { const x = sampleOf(a.f); edit(a => { a.sq = x.sq; a.d = x.d; }); view = 'list'; build(); }], ['유닛 전부 지우기', '', clear, 1, !used]]);
  }
  /* 전장 보기와 고르기 */
  function fields() {
    openSheet(hd('전장') + '<p class="mut" style="margin:2px 0 10px">노란 쪽이 내 배치구역이에요. 두 진영의 지형은 언제나 똑같아요.</p><div class="opts maps"></div><h3>지형</h3>' + Object.values(TEXT.ground).map(g => `<p class="mut" style="margin-bottom:4px"><b style="color:var(--ink)">${g.name}</b> ${g.desc}</p>`).join('') + '<p class="mut">비행 유닛은 지형의 영향을 받지 않아요.</p>');
    const L = sheet.querySelector('.maps'), row = (i, t, d) => { const b = document.createElement('button'); b.className = fsel === i ? 'on' : ''; if (i === null) { const q = document.createElement('span'); q.className = 'q'; q.textContent = '?'; b.append(q); } else b.append(FIELD.thumb(i, 58)); const s = document.createElement('span'); s.innerHTML = '<b>' + t + '</b><small>' + d + '</small>'; b.append(s); b.onclick = () => { fsel = i; closeSheet(); render(); }; L.append(b); };
    row(null, '무작위', '게임을 시작할 때마다 여섯 가운데 하나가 나와요.'); FIELDS.forEach((m, i) => row(i, m.name, m.desc));
  }
  function openSheet(html) { if (sheet.hidden && !history.state) history.pushState({ s: 1 }, ''); sheet.innerHTML = html; sheet.hidden = veil.hidden = false; const x = sheet.querySelector('.x'); if (x) x.onclick = closeSheet; }
  function closeSheet() { if (sheet.hidden) return; sheet.hidden = veil.hidden = true; if (scr === 'build') build(); }
  veil.onclick = closeSheet; addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
  const hd = t => `<div class="hd"><h2>${t}</h2><button class="x quiet" aria-label="닫기">×</button></div>`;

  let tab = 'up';
  /* 유닛 정보란. 수치는 모두 전투가 쓰는 SIM.stats 와 data.js 에서 읽는다 */
  const num = v => v >= 10 ? Math.round(v) : Math.round(v * 10) / 10;
  function skills(q) {
    const u = UNITS[q.u], s = SIM.stats(q, !!q.tier), pw = s.pw, o = [], K = TEXT.skills, A = (k, v, w) => o.push(K[k].replace('{v}', typeof v === 'number' ? num(v) : v).replace('{w}', w));
    for (const k of ['pull', 'swoop', 'hide', 'cone', 'line']) if (u[k]) A(k);
    if (u.boom) A(q.tier ? 'bomber' : 'boom'); if (u.build) A('build', u.build / pw); if (u.decoy) A('decoy', u.decoy / pw); if (u.spawn) A('spawn', s.spawn); for (const k of ['gulp', 'hook', 'fear', 'raise']) if (u[k]) A(k, u[k] / pw);
    if (u.guard) A('guard', s.guard, u.guard); if (u.haste) A('haste', Math.min(.4, u.haste * pw) * 100); if (u.link) A('link', Math.min(.45, u.link * pw) * 100);
    if (u.stun) A('stun', s.stun); if (u.rootT || u.rootB) A('root', u.rootT || u.rootB); if (u.charm) A('charm', u.charm * Math.sqrt(pw)); if (u.mark) A('mark', Math.min(.5, u.mark * pw) * 100); if (u.infect) A('infect', u.infect); if (u.zone) A('zone', u.zone);
    if (u.shred) A('shred', u.shred * (q.tier ? 1.5 : 1)); if (u.ramp) A('ramp', u.ramp); if (u.chain) A('chain', u.chain + (pw > 1.25 ? 2 : 0));
    if (s.splash) A('splash', s.splash); if (s.dot) A('dot', s.dot); if (u.pure) A('pure'); if (u.pen) A('pen', (1 - u.pen) * 100);
    for (const k of ['blink', 'leap', 'kite', 'dig', 'lob', 'min']) if (u[k]) A(k, u[k]); if (u.pref) A(u.pref === 'big' ? 'bigs' : u.pref);
    if (u.fly) A('fly'); else if (u.big) A('big'); return o.filter(x => x !== u.desc);
  }
  function infoBox(q) {
    const u = UNITS[q.u], b = SIM.stats(q, false), l = q.tier ? SIM.stats(q, true) : null, s = l || b, many = u.n > 1, dps = s => u.heal ? s.heal / s.cd : s.dm / s.cd, once = u.boom && !l;
    const cell = (t, f, sum, unit = '') => { const v = num(f(s)); return `<div><small>${t}</small><b>${v}${unit}</b>${l && many && num(f(b)) !== v ? '<i>부하 ' + num(f(b)) + unit + '</i>' : !l && many && sum ? '<i>모두 ' + num(f(b) * u.n) + '</i>' : ''}</div>`; };
    return `<div class="facts"><p>${u.desc}</p><div class="cells">${cell('체력', s => s.hp, 1)}${b.sh ? cell('보호막', s => s.sh, 1) : ''}${cell('장갑', s => s.ar)}${u.heal ? cell('한 번 치료', s => s.heal) + cell('초당 치료', dps, 1) : cell('한 발 피해', s => s.dm) + (once ? '' : cell('초당 피해', dps, 1))}${once ? '' : cell('공격 간격', s => s.cd, 0, '초')}${cell(s.rg < 12 ? '근접 거리' : '사거리', s => s.rg)}${cell('이동', s => s.sp)}</div><ul>${skills(q).map(x => '<li>' + x + '</li>').join('')}</ul><p class="mut">${many ? (l ? '큰 숫자는 캐릭터, 작은 숫자는 부하 하나의 값이에요. ' : '한 기의 값이에요. ') : ''}장갑은 한 발마다 그만큼 피해를 깎아요. 디태치먼트와 지형 효과는 뺀 값이에요.</p></div>`;
  }
  /* 고르는 화면에서 유닛을 눌렀을 때: 등급마다 값을 미리 보고 그대로 담을 수 있다 */
  function info(k, tier) {
    const a = cur(), u = UNITS[k], q = { u: k, tier: tier || undefined, tr: [], look: { m: -1, a: -1, h: tier === 'boss' ? 2 : 5, b: 1, f: 0, s: 1 } }; if (!tier) { delete q.tier; delete q.look; }
    const n = a.sq.filter(x => x.u === k).length, why = canAdd(k) || (tier && a.sq.filter(x => x.tier === tier).length >= TIERS[tier].max ? TIERS[tier].name + ' 자리가 없어요.' : ''), c = squadCost(q);
    openSheet(`<div class="hd"><span class="stand" id="big"></span><div class="grow"><h2>${u.name}</h2><p class="mut" style="margin-top:4px">${TEXT.roles[roleOf(k)].name}, ${u.n}기, <b style="color:var(--me)">${c}점</b>${n ? '<br>목록에 ' + n + '개 있어요' : ''}</p></div><button class="x quiet" aria-label="닫기">×</button></div>
    <div class="seg" style="margin:8px 0 10px">${['', ...TK].map(t => `<button data-t="${t}" class="${(tier || '') === t ? 'on' : ''}">${t ? TIERS[t].name : '기본'}<small>${u.cost + (t ? TIERS[t].cost : 0)}점</small></button>`).join('')}</div>
    ${infoBox(q)}${why ? '<p class="bad" style="margin-top:10px">' + why + '</p>' : ''}<button class="go" id="put" style="width:100%;margin-top:14px" ${why ? 'disabled' : ''}>${tier ? TIERS[tier].name + '로 넣기' : '넣기'}, ${c}점</button>`);
    put(sheet.querySelector('#big'), k, lk(a, q), 74); sheet.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { const y = sheet.scrollTop; info(k, b.dataset.t); sheet.scrollTop = y; });
    sheet.querySelector('#put').onclick = () => { const n = cur().sq.length; add(k, tier); if (cur().sq.length > n && !tier) { closeSheet(); toast(josa(u.name, '을', '를') + ' 넣었어요.'); } else sheet.scrollTop = 0; };
  }
  function squad(at) { // at: 목록에서 몇 번째인가
    const a = cur(), q = a.sq[at]; if (!q) return closeSheet();
    const u = UNITS[q.u], keep = sheet.hidden ? 0 : sheet.scrollTop, T = q.tier && TIERS[q.tier];
    const ch = fn => { edit(a => fn(a.sq[at], a)); squad(at); };
    const cnt = t => a.sq.filter(x => x.tier === t && x !== q).length;
    const tierBtn = t => { const lim = t && cnt(t) >= TIERS[t].max; return `<button data-t="${t || ''}" class="${(q.tier || '') === (t || '') ? 'on' : ''}" ${lim ? 'disabled' : ''}>${t ? TIERS[t].name : '기본'}<small>${t ? lim ? '자리 없음' : '+' + TIERS[t].cost + '점' : '공용'}</small></button>`; };
    const sw = (key, v) => `<div class="sw">${LOOK.colors.map((c, i) => `<button data-${key}="${i}" class="${v === i ? 'on' : ''}" style="background:${c}" aria-label="색 ${i + 1}"></button>`).join('')}</div>`;
    const lo = q.look || {}, chips = (key, arr, v) => `<div class="chips">${arr.map((x, i) => `<button data-${key}="${i}" class="${v === i ? 'on' : ''}">${x}</button>`).join('')}</div>`;
    openSheet(`<div class="hd"><span class="stand" id="big"></span><div class="grow">${q.tier ? `<input class="txt" id="cn" maxlength="14" placeholder="이름 짓기" aria-label="캐릭터 이름" value="${esc(q.nm || '')}">` : `<h2>${u.name}</h2>`}<p class="mut" style="margin-top:4px">${q.tier ? u.name + ' ' + T.name + ', ' : ''}${squadCost(q)}점${u.n > 1 && q.tier ? ', 부하 ' + (u.n - 1) + '기' : u.n > 1 ? ', ' + u.n + '기' : ''}<br>아미 <span class="${armyCost(a) > LIMIT ? 'bad' : ''}">${armyCost(a)}/${LIMIT}</span>, 개량 <span class="${upCost(a) > UPCAP.v ? 'bad' : ''}">${upCost(a)}/${UPCAP.v}</span></p></div><button class="x quiet" aria-label="닫기">×</button></div>
    ${q.tier ? `<div class="seg" style="margin:8px 0 4px"><button id="t1" class="${tab === 'up' ? 'on' : ''}">정보와 개량</button><button id="t2" class="${tab === 'look' ? 'on' : ''}">꾸미기</button></div>` : ''}
    ${q.tier && tab === 'look' ? `<h3>몸 색</h3>${sw('m', lo.m)}<h3>장식 색</h3>${sw('a', lo.a)}<h3>머리</h3>${chips('h', LOOK.head, lo.h | 0)}<h3>등</h3>${chips('b', LOOK.back, lo.b | 0)}<h3>얼굴</h3>${chips('f', LOOK.face, lo.f | 0)}<h3>체격</h3>${chips('s', LOOK.size, lo.s ?? 1)}<p class="mut" style="margin:10px 0">겉모습은 능력치에 영향을 주지 않아요.</p><button id="dice" class="quiet">무작위로 꾸미기</button>` : `${infoBox(q)}
    <h3>지침</h3><div class="seg">${OK_.map(o => `<button data-o="${o}" class="${q.ord === o ? 'on' : ''}">${ic(o)} ${ORDERS[o].name}</button>`).join('')}</div><p class="mut" style="margin-top:6px">${ORDERS[q.ord].desc}</p>
    <h3>등급</h3><div class="seg">${tierBtn()}${tierBtn('elite')}${tierBtn('boss')}</div><p class="mut" style="margin-top:6px">${q.tier ? '' : u.n > 1 ? '올리면 ' + u.n + '기 중 하나가 나만의 캐릭터가 돼요. ' : '올리면 이 유닛이 나만의 캐릭터가 돼요. '}${q.tier === 'boss' ? '보스가 쓰러지면 8초 동안 아군 전체의 공격이 20% 느려져요.' : ''}</p>
    ${T ? `<h3>특성 ${(q.tr || []).length}/${T.slots}</h3><div class="traits">${RK.map(t => { const on = (q.tr || []).includes(t); return `<button data-r="${t}" class="${on ? 'on' : ''}" ${!on && (q.tr || []).length >= T.slots ? 'disabled' : ''}><em>${traitCost(q.u, q.tier, t, on ? q.tr.indexOf(t) : (q.tr || []).length)}</em>${TRAITS[t].name}<small>${TRAITS[t].desc}</small></button>`; }).join('')}</div><p class="mut" style="margin-top:6px">겹칠수록 세져서 둘째는 25%, 셋째는 50% 비싸요.</p>` : ''}
    ${q.tier === 'boss' ? `<h3>오라 하나</h3><div class="traits">${AK.map(t => `<button data-u="${t}" class="${q.aura === t ? 'on' : ''}"><em>${AURAS[t].cost}</em>${AURAS[t].name}<small>${AURAS[t].desc}</small></button>`).join('')}</div>` : ''}`}
    <div class="row" style="margin-top:18px"><button class="quiet grow" id="cp">복제</button><button class="quiet grow bad" id="rm">빼기</button></div>`);
    sheet.scrollTop = keep; put(sheet.querySelector('#big'), q.u, lk(a, q), 74);
    const on = (s, f) => sheet.querySelectorAll(s).forEach(b => b.onclick = () => f(b.dataset)); const id = (i, f) => { const b = sheet.querySelector('#' + i); if (b) b.onclick = f; };
    on('[data-o]', d => ch(q => { q.ord = d.o; }));
    on('[data-t]', d => ch(q => { if (d.t) { q.tier = d.t; q.tr = (q.tr || []).slice(0, TIERS[d.t].slots); if (d.t !== 'boss') delete q.aura; if (!q.look) q.look = { m: -1, a: -1, h: d.t === 'boss' ? 2 : 5, b: 1, f: 0, s: 1 }; } else { delete q.tier; delete q.tr; delete q.aura; } }));
    on('[data-r]', d => ch(q => { const i = (q.tr ||= []).indexOf(d.r); i < 0 ? q.tr.push(d.r) : q.tr.splice(i, 1); }));
    on('[data-u]', d => ch(q => { if (q.aura === d.u) delete q.aura; else q.aura = d.u; }));
    for (const k of ['m', 'a', 'h', 'b', 'f', 's']) on('[data-' + k + ']', d => ch(q => { q.look = q.look || {}; const v = +d[k]; q.look[k] = (k === 'm' || k === 'a') && q.look[k] === v ? -1 : v; }));
    id('t1', () => { tab = 'up'; squad(at); sheet.scrollTop = 0; }); id('t2', () => { tab = 'look'; squad(at); sheet.scrollTop = 0; });
    id('dice', () => ch(q => { const R = n => Math.floor(Math.random() * n), m = R(LOOK.colors.length); q.look = { m, a: (m + 1 + R(LOOK.colors.length - 1)) % LOOK.colors.length, h: R(LOOK.head.length), b: R(LOOK.back.length), f: R(LOOK.face.length), s: R(3) }; }));
    id('cp', () => { const a = cur(); if (a.sq.length >= MAXU) return toast('부대는 ' + MAXU + '개까지예요.'); if (a.sq.filter(x => x.u === q.u).length >= SAME) return toast('같은 유닛은 ' + SAME + '개까지예요.'); edit(a => a.sq.push({ u: q.u, ord: q.ord })); closeSheet(); toast(josa(u.name, '을', '를') + ' 기본 등급으로 하나 더 넣었어요.'); });
    id('rm', () => { edit(a => { a.sq.splice(at, 1); }); closeSheet(); });
    const cn = sheet.querySelector('#cn'); if (cn) cn.onchange = () => edit(a => { a.sq[at].nm = cn.value.trim(); });
  }
  function paint() {
    const a = cur(), sw = (k, v) => `<div class="sw">${LOOK.colors.map((c, i) => `<button data-${k}="${i}" class="${v === i ? 'on' : ''}" style="background:${c}" aria-label="색 ${i + 1}"></button>`).join('')}</div>`;
    openSheet(hd('아미 색칠') + `<div class="stand" style="width:100%;height:110px;display:flex;justify-content:center;align-items:flex-end" id="line"></div><h3>몸 색</h3>${sw('pm', a.pm)}<h3>장식 색</h3>${sw('pa', a.pa)}<p class="mut" style="margin-top:10px">고른 색을 한 번 더 누르면 종족 기본색으로 돌아가요. 따로 칠한 캐릭터는 그대로예요.</p>`);
    const L = sheet.querySelector('#line'); ofF(a.f).slice(0, 6).forEach(k => { const c = mini(k, BATTLE.lookOf(a, {}, false), 56 * fit(k)); c.style.margin = '0 -26px 4px'; L.append(c); });
    for (const k of ['pm', 'pa']) sheet.querySelectorAll('[data-' + k + ']').forEach(b => b.onclick = () => { edit(a => { const v = +b.dataset[k]; a[k] = a[k] === v ? -1 : v; }); paint(); });
  }
  let sure = null, inText = '', inErr = '';
  const when = t => { if (!t) return ''; const d = new Date(t), p = n => String(n).padStart(2, '0'); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + p(d.getHours()) + ':' + p(d.getMinutes()); };
  /* 저장 안 한 변경이 있으면 먼저 묻는다 */
  function guard(next, f) {
    const here = D, back = () => { D = here; keepDraft(); }; if (f && f !== D.a.f) { if (!drafts[f]) return next(); D = drafts[f]; } // 다른 종족 아미를 열면 그 종족 자리의 아미가 바뀐다
    if (!dirty()) { D = here; return next(); } const it = D; D = here;
    openSheet(hd('저장 안 한 변경이 있어요') + `<p style="margin:6px 0 16px">이 아미를 열면 만지던 ${esc(jq(it.a.name, '의', '의'))} 변경이 사라져요.</p><div style="display:grid;gap:8px"><button class="go" id="g1">저장하고 열기</button><button class="quiet" id="g2">저장하지 않고 열기</button><button class="quiet" id="g3">그대로 두기</button></div>`);
    sheet.querySelector('#g1').onclick = () => { D = it; const ok = store(); back(); if (ok) next(); }; sheet.querySelector('#g2').onclick = next; sheet.querySelector('#g3').onclick = closeSheet;
  }
  function armies() {
    const l = saves();
    openSheet(hd('저장함') + `<p class="mut" style="margin:2px 0 10px">이 기기의 이 브라우저에 저장돼요. 다른 기기로는 아미 코드로 옮겨요.</p>
    <div class="row"><button class="go grow" id="now">${D.from && slot() ? '지금 아미 덮어쓰기' : '지금 아미 저장'}</button>${D.from && slot() ? '<button class="quiet grow" id="asnew">새 칸에 저장</button>' : ''}</div>
    <h3>저장한 아미 ${l.length}</h3><div class="foes" id="sl">${l.length ? '' : '<p class="mut">아직 저장한 아미가 없어요.</p>'}</div>
    <h3>코드로 가져오기</h3><div class="code" style="background:var(--pan2)"><textarea class="txt" id="ic" placeholder="ARMY 로 시작하는 글" aria-label="아미 코드" spellcheck="false">${esc(inText)}</textarea><p class="bad" role="alert">${esc(inErr)}</p><button id="ig" class="quiet">저장함에 넣기</button></div>
    <h3>빈 아미로 시작하기</h3><div class="chips">${FK.map(f => `<button data-f="${f}">${FACTIONS[f].name}</button>`).join('')}</div>
    <h3>견본으로 시작하기</h3><div class="foes" id="sm"></div>`);
    const L = sheet.querySelector('#sl'), keep = () => { const y = sheet.scrollTop; armies(); sheet.scrollTop = y; };
    sheet.querySelector('#now').onclick = () => { if (store()) keep(); }; const an = sheet.querySelector('#asnew'); if (an) an.onclick = () => { if (store(true)) keep(); };
    l.forEach(s => {
      const d = document.createElement('div'); d.style.cssText = 'display:grid;gap:6px'; const a = cl(s.a); a.memo = when(s.at) + (s.id === D.from ? ', 지금 연 아미' : ''); const b = card(a, s.id === D.from); b.style.background = 'var(--pan2)'; b.setAttribute('aria-label', a.name + ' 불러오기');
      b.onclick = () => guard(() => { open_(s.a, s.id); closeSheet(); if (scr !== 'build') go('build'); toast(jq(s.a.name, '을', '를') + ' 불러왔어요.'); }, s.a.f);
      const r = document.createElement('div'); r.className = 'row'; r.innerHTML = `<button class="quiet">불러오기</button><button class="quiet">코드 복사</button><button class="quiet bad">${sure === s.id ? '정말 지우기' : '지우기'}</button>`;
      r.children[0].onclick = b.onclick; r.children[1].onclick = () => copyCode(s.a);
      r.children[2].onclick = () => { if (sure !== s.id) { sure = s.id; return keep(); } sure = null; if (!putSaves(saves().filter(x => x.id !== s.id))) toast('지우지 못했어요.'); if (D.from === s.id) { D.from = null; keepDraft(); } keep(); };
      d.append(b, r); L.append(d);
    });
    sheet.querySelector('#ic').oninput = e => { inText = e.target.value; };
    sheet.querySelector('#ig').onclick = () => { inErr = ''; try { const a = decode(inText), l = saves(); if (l.length >= MAXSAVE) throw '저장함이 가득 찼어요.'; l.unshift({ id: uid(), at: Date.now(), a }); if (!putSaves(l)) throw '이 브라우저에 저장하지 못했어요.'; inText = ''; toast(jq(a.name, '을', '를') + ' 저장함에 넣었어요.'); } catch (e) { inErr = typeof e === 'string' ? e : '이 코드는 읽을 수 없어요.'; } keep(); };
    sheet.querySelectorAll('[data-f]').forEach(b => b.onclick = () => guard(() => { open_(blank(b.dataset.f)); closeSheet(); if (scr !== 'build') go('build'); }, b.dataset.f));
    SAMPLES.forEach(p => { const b = card(p); b.style.background = 'var(--pan2)'; b.onclick = () => guard(() => { open_(tidy(p), null, true); closeSheet(); }, p.f); sheet.querySelector('#sm').append(b); });
  }
  function card(a, on, hide) {
    const b = document.createElement('button'); b.className = 'foe' + (on ? ' on' : ''); const up = a.sq.filter(q => q.tier);
    b.innerHTML = `<span class="stand"></span><span><b>${esc(a.name)}</b><small>${FACTIONS[a.f].name}, ${armyCost(a)}점, ${DETS[a.d || detsOf(a.f)[0]].name}${hide ? '' : up.length ? ', ' + TK.slice().reverse().map(t => [TIERS[t].name, up.filter(q => q.tier === t).length]).filter(x => x[1]).map(x => x.join(' ')).join(' ') : ', 개량 없음'}</small>${a.memo ? `<small>${esc(a.memo)}</small>` : ''}</span>`;
    const st = b.firstChild; if (hide) { st.textContent = '?'; st.style.cssText = 'font-size:40px;color:var(--dark);align-items:center'; } else { const seen = new Set(), top = a.sq.slice().sort((x, y) => squadCost(y) - squadCost(x)).filter(q => !seen.has(q.u) && seen.add(q.u)).slice(0, 3); for (const q of [top[1], top[0], top[2]]) if (q) st.append(mini(q.u, lk(a, q), 39 * fit(q.u))); }
    return b;
  }

  /* 무작위 편성 */
  function fill(a) {
    const R = n => Math.floor(Math.random() * n), pool = ofF(a.f), keep0 = a.sq.length; let miss = 0;
    const put_ = (u, tier) => { if (a.sq.length >= MAXU || a.sq.filter(q => q.u === u).length >= SAME) return false; const q = { u, ord: UNITS[u].rg >= 80 ? 'hold' : u === 'scout' && R(2) || a.d === 'tunnel' && !UNITS[u].fly && !UNITS[u].dig && UNITS[u].rg < 12 && R(3) === 0 ? 'flank' : 'adv' }; if (tier) { q.tier = tier; q.tr = []; q.look = { m: R(14), a: R(14), h: R(8), b: R(6), f: R(5), s: 1 }; for (const t of RK.slice().sort(() => Math.random() - .5).slice(0, 1 + R(TIERS[tier].slots))) q.tr.push(t); if (tier === 'boss') q.aura = AK[R(4)]; } a.sq.push(q); if (armyErrors(a).length) { a.sq.pop(); return false; } return true; };
    if (!a.sq.some(q => q.tier)) { const k = R(4); if (k === 1 || k === 3) put_(pool[R(12)], 'boss'); if (k > 1) for (let i = 0; i < 1 + R(3); i++) put_(pool[R(12)], 'elite'); }
    while (miss < 5) if (!put_(pool[R(12)])) miss++;
    complete(a, Math.random, u => put_(u), keep0); // 2,000점에 10점 안쪽으로 맞춘다
  }

  /* ───────── 상대 ───────── */
  let codeText = '', codeErr = ''; const pre = i => Object.assign(tidy(PRESETS[i]), { src: 'p' + i, memo: PRESETS[i].memo });
  function foes() {
    const a = cur(), others = saves().filter(s => s.id !== D.from && !armyErrors(s.a).length); app.innerHTML = `<div class="wrap"><div class="top"><h1 style="font-size:30px">상대와 전장</h1><button class="quiet" id="bk">편성으로</button></div>
    <button class="fbar" id="fld"><span id="th"></span><span><small>전장</small><b>${fsel === null ? '무작위' : FIELDS[fsel].name}</b><small>${fsel === null ? '시작할 때 여섯 가운데 하나가 나와요.' : FIELDS[fsel].desc}</small></span></button>
    <h2>연습 상대</h2><div class="foes" id="pre"></div>${others.length ? '<h2>내 저장함</h2><div class="foes" id="own"></div>' : ''}
    <h2>다른 사람의 아미</h2><div class="code"><p>아미 코드를 받으면 그 사람의 목록과 겨뤄 볼 수 있어요. 상대 쪽 배치는 컴퓨터가 해요.</p><button id="cpc">내 아미 코드 복사</button><label for="cd" class="mut">상대에게 받은 코드</label><textarea class="txt" id="cd" placeholder="ARMY 로 시작하는 글" spellcheck="false">${esc(codeText)}</textarea><p class="bad" id="ce" role="alert">${esc(codeErr)}</p><button id="rd" class="go">상대 불러오기</button><div id="got"></div></div></div>
    <div class="dock"><div><button class="quiet" id="bk2">편성 고치기</button><button class="go grow" id="st" ${armyErrors(a).length ? 'disabled' : ''}>${esc(josa(foe.name, '과', '와'))} 게임 시작</button></div></div>`;
    const $ = i => app.querySelector('#' + i), keep = () => { const y = scrollY; codeText = $('cd').value; foes(); scrollTo(0, y); };
    if (fsel === null) $('th').innerHTML = '<span class="q">?</span>'; else $('th').append(FIELD.thumb(fsel, 44)); $('fld').onclick = fields; $('bk2').onclick = () => go('build'); $('bk').onclick = () => go('build'); $('cd').oninput = e => { codeText = e.target.value; };
    $('cpc').onclick = () => copyCode(a);
    $('rd').onclick = () => { codeErr = ''; try { foe = decode($('cd').value); foe.src = 'code'; } catch (e) { codeErr = e; } keep(); };
    if (foe.src === 'code') { $('got').append(card(foe, true), peek(foe)); if (armyCost(foe) < LIMIT * .7) { const p = document.createElement('p'); p.className = 'bad'; p.style.marginTop = '8px'; p.textContent = armyCost(foe) + '점짜리 아미예요. 1,000점 때 만든 코드라면 상대가 많이 불리해요.'; $('got').append(p); } }
    PRESETS.forEach((p, i) => { const on = foe && foe.src === 'p' + i, b = card(p, on); b.onclick = () => { foe = pre(i); keep(); }; $('pre').append(b); if (on) $('pre').append(peek(p)); });
    const rb = document.createElement('button'); rb.className = 'quiet'; rb.textContent = '무작위 상대 뽑기'; rb.onclick = () => { const f = blank(FK[Math.floor(Math.random() * 4)]); f.name = '무작위 ' + FACTIONS[f.f].name; f.pm = Math.floor(Math.random() * 14); f.d = detsOf(f.f)[Math.floor(Math.random() * 3)]; fill(f); foe = f; f.src = 'rnd'; keep(); }; $('pre').append(rb); if (foe && foe.src === 'rnd') $('pre').append(card(foe, true), peek(foe));
    if ($('own')) others.forEach(s => { const on = foe && foe.src === 'o' + s.id, b = card(s.a, on); b.onclick = () => { foe = cl(s.a); foe.src = 'o' + s.id; keep(); }; $('own').append(b); if (on) $('own').append(peek(s.a)); });
    $('st').onclick = () => begin();
  }
  function copyCode(a) { const c = encode(a), ok = () => toast('‘' + a.name + '’ 코드를 복사했어요.'), no = () => codeBox(c); try { navigator.clipboard.writeText(c).then(ok, no); } catch (e) { no(); } }
  function codeBox(c, why) { openSheet(hd('내 아미 코드') + `<p class="mut" style="margin:4px 0 8px">${esc(why || '자동 복사가 막혀 있어요. 아래 글을 길게 눌러 복사해 주세요.')}</p><textarea class="txt" id="cx" readonly style="min-height:140px">${esc(c)}</textarea>`); const t = sheet.querySelector('#cx'); t.focus(); t.select(); }
  /* 상대 목록 */
  function peek(a) {
    const d = document.createElement('div'); d.className = 'peek'; for (const q of a.sq.slice().sort((x, y) => squadCost(y) - squadCost(x))) { const s = document.createElement('span'); s.className = q.tier || ''; s.append(mini(q.u, lk(a, q), 30 * fit(q.u))); const t = document.createElement('small'); t.textContent = q.tier ? BATTLE.nameOf(q) : UNITS[q.u].name; s.append(t); d.append(s); }
    return d;
  }

  /* ───────── 한 판: 동전, 배치 ───────── */
  const forGame = a => { const c = cl(a); return { f: c.f, d: c.d, name: c.name, pm: c.pm, pa: c.pa, sq: c.sq.map(q => { delete q.x; delete q.y; return q; }) }; };
  /* 새 판. field 를 주면 그 전장, 아니면 고른 전장이나 무작위 */
  function begin(field) { if (armyErrors(cur()).length) return go('build'); M = { arms: [forGame(cur()), forGame(foe)], field: field ?? fsel ?? Math.floor(Math.random() * FIELDS.length), first: 0 }; go('match'); }
  function match() {
    app.innerHTML = `<div class="fight dep"><div class="hud"><div class="names"><span style="color:var(--me)">${esc(M.arms[0].name)}</span><button class="quiet out" id="out">나가기</button><span style="color:var(--foe)">${esc(M.arms[1].name)}</span></div><div class="now"><span class="cnt0"></span><span class="cnt1"></span></div></div><div class="stage"></div><p class="dmsg" role="status">${FIELDS[M.field].name}. ${FIELDS[M.field].desc}</p><div class="tray"></div><div class="dinfo"></div><div class="ctl dbar"></div></div>`;
    const root = app.querySelector('.fight'), stage = root.querySelector('.stage'); app.querySelector('#out').onclick = () => go('build');
    const bg = BATTLE.ground(M.field, 3); bg.className = 'bg'; stage.append(bg);
    DEPLOY.toss(stage, M.arms[1].name, esc, f => { M.first = f; bg.remove(); live = DEPLOY.start(root, M, { esc, mini, fit, icon: ic, name: BATTLE.nameOf, josa }, () => { live = null; M.seed = SIM.hash(Math.random() + ''); go('fight'); }); });
  }

  /* ───────── 전투 ───────── */
  let speed = 1;
  function fight() {
    const [a, f] = M.arms, SP = [.5, 1, 2, 4];
    app.innerHTML = `<div class="fight"><div class="hud"><div class="names"><span style="color:var(--me)">${esc(a.name)}</span><b class="clock">0초</b><span style="color:var(--foe)">${esc(f.name)}</span></div><div class="tug"><div><i></i></div><div><i></i></div></div><div class="now" aria-hidden="true"><span></span><span></span></div></div><div class="stage"><div class="call"></div><div class="info" hidden></div><canvas class="mini" aria-hidden="true"></canvas><button class="follow" hidden>싸움 따라가기</button></div><div class="ctl"><button id="ps">멈춤</button><div class="seg">${SP.map(s => `<button data-s="${s}" class="${speed === s ? 'on' : ''}">×${s}</button>`).join('')}</div><button id="sk">결과</button></div></div>`;
    let ps = false; live = BATTLE.start(app.querySelector('.fight'), M.arms, 0, M.seed, M.field, M.first, R => { live = null; lastRes = { S: R, me: 0, arms: M.arms, field: M.field, first: M.first }; go('result'); }); live.speed(speed);
    app.querySelector('#ps').onclick = e => { ps = !ps; live.pause(ps); e.target.textContent = ps ? '계속' : '멈춤'; }; app.querySelector('#sk').onclick = () => live && live.skip();
    app.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { speed = +b.dataset.s; live.speed(speed); app.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b)); });
  }

  /* ───────── 결과 ───────── */
  const pc = x => Math.round(x * 100) + '%';
  const helper = l => { const u = UNITS[l.u]; return !!(u.heal || u.guard || u.haste || u.link || u.mark || u.decoy || u.raise); };
  /* 승부처: 두 쪽의 남은 전력 차가 이긴 쪽으로 가장 크게 벌어진 6초(뒤집힌 적이 있으면 그 뒤에서) */
  function turning(R, me) {
    const s = R.win === me ? 1 : -1, d = R.tl.map(p => p[1 + me] / R.pts0[me] - p[2 - me] / R.pts0[1 - me]), N = 12; if (R.win < 0 || d.length < N + 2) return null;
    let from = 0; d.forEach((v, i) => { if (v * s <= .01) from = i; }); // 마지막으로 앞선 쪽이 바뀐 뒤만 본다
    let b = 0, bi = -1; for (let i = Math.min(Math.max(0, from - N), d.length - N - 1); i + N < d.length; i++) { const v = (d[i + N] - d[i]) * s; if (v > b) { b = v; bi = i; } } if (bi < 0) return null;
    const t0 = R.tl[bi][0], t1 = R.tl[bi + N][0], W = R.win, lost = R.sq[1 - W].filter(l => l.dead !== null && l.dead >= t0 - .5 && l.dead <= t1 + .5).sort((x, y) => y.cost - x.cost), g = R.sq[W].map((l, i) => [l, R.ks[bi + N][W][i] - R.ks[bi][W][i]]).sort((x, y) => y[1] - x[1])[0];
    return { t0, t1, gap: b, lost, top: g && g[1] > 20 ? g : null };
  }
  function turnText(R, me) {
    const t = turning(R, me); if (!t) return ''; const won = R.win === me, nm = l => '‘' + BATTLE.nameOf(l.q) + '’'; const L = t.lost.slice(0, 2).map(nm).join(', ');
    return `<li class="${won ? 'up' : 'dn'}"><b>승부처는 ${Math.round(t.t0)}초에서 ${Math.round(t.t1)}초</b>${esc('이 6초에 전력 차가 ' + Math.round(t.gap * 100) + '%p 벌어졌어요.' + (t.top ? ' ' + (won ? '내 ' : '상대 ') + jq(BATTLE.nameOf(t.top[0].q), '이', '가') + ' ' + Math.round(t.top[1]) + '점어치를 잡았' + (L ? '고, ' : '어요.') : L ? ' ' : '') + (L ? (won ? '상대 ' : '내 ') + L + (t.lost.length > 2 ? ' 등 ' + t.lost.length + '개 부대가' : ' 부대가') + ' 전멸했어요.' : ''))}</li>`;
  }
  function explain(R, me) {
    const M = R.sq[me], F = R.sq[1 - me], won = R.win === me, sum = (l, k) => l.reduce((s, x) => s + x[k], 0), out = [], nm = l => BATTLE.nameOf(l.q), T = R.t;
    const push = (w, good, t, d) => out.push({ w, good, t, d });
    const eff = L => { const d = sum(L, 'dealt'), b = sum(L, 'blocked'), o = sum(L, 'over'), all = d + b + o || 1; return { d, b: b / all, o: o / all }; }, em = eff(M), ef = eff(F);
    if (em.b > .28 && em.b > ef.b + .06) push(1.2 + (em.b - ef.b) * 5, false, '공격의 ' + pc(em.b) + '가 장갑에 막혔어요', '상대 공격은 ' + pc(ef.b) + '만 막혔어요. 한 발이 큰 유닛, 관통, 장갑을 무시하는 불이나 독이 부족했어요.');
    if (ef.b > .28 && ef.b > em.b + .06) push(1.2 + (ef.b - em.b) * 5, true, '우리 장갑이 상대 공격의 ' + pc(ef.b) + '를 막았어요', '우리 공격은 ' + pc(em.b) + '만 막혔어요.');
    if (em.o > .24 && em.o > ef.o + .06) push(1 + (em.o - ef.o) * 5, false, '피해의 ' + pc(em.o) + '가 남아돌았어요', '이미 쓰러질 적에게 너무 큰 한 발을 썼어요. 작은 적이 많을 땐 폭발이나 연사가 나아요.');
    if (ef.o > .24 && ef.o > em.o + .06) push(1 + (ef.o - em.o) * 5, true, '상대 피해의 ' + pc(ef.o) + '가 남아돌았어요', '상대의 큰 한 발을 작은 유닛이 대신 받아 줬어요.');
    const boss = (L, mine) => { for (const b of L) if (b.q.tier === 'boss') { const dt = b.bdead, who = (mine ? '내 보스 ‘' : '상대 보스 ‘') + nm(b) + '’', k = b.kill / b.cost; if (dt !== null && dt < T * .5) push(1.7 - dt / T, !mine, who + josa(nm(b), '이', '가').slice(nm(b).length) + ' ' + Math.round(dt) + '초에 쓰러졌어요', b.cost + '점을 쓴 부대가 ' + Math.round(b.kill) + '점어치를 잡았고, 그 뒤 8초 동안 전군의 공격이 느려졌어요.'); else if (k > 1.4) push(.7 + k * .45, mine, who + ' 부대가 값의 ' + k.toFixed(1) + '배를 잡았어요', b.cost + '점으로 ' + (mine ? '적 ' : '우리 ') + Math.round(b.kill) + '점어치를 쓰러뜨렸어요.'); else if (k < .4 && dt === null && !helper(b)) push(1, !mine, who + ' 부대가 값을 못 했어요', b.cost + '점을 쓰고 ' + Math.round(b.kill) + '점어치만 잡았어요.'); } };
    boss(M, true); boss(F, false);
    const best = L => L.filter(l => l.q.tier !== 'boss' && l.kill > 60).sort((x, y) => y.kill / y.cost - x.kill / x.cost)[0], bm = best(M), bf = best(F);
    if (bm && bm.kill / bm.cost > 1.1) push(.55 + bm.kill / bm.cost * .4, true, '‘' + nm(bm) + '’의 활약이 컸어요', bm.cost + '점으로 적 ' + Math.round(bm.kill) + '점어치를 잡았어요.');
    if (bf && bf.kill / bf.cost > 1.1) push(.55 + bf.kill / bf.cost * .4, false, '상대 ' + jq(nm(bf), '을', '를') + ' 못 막았어요', bf.cost + '점짜리가 우리 ' + Math.round(bf.kill) + '점어치를 잡았어요.' + (bf.dead === null ? ' 끝까지 살아 있었어요.' : ''));
    const idle = M.filter(l => !helper(l) && !UNITS[l.u].hide && (l.first === null || l.first > Math.max(9, T * .45))); if (idle.length) { const c = sum(idle, 'cost'); push(.6 + c / 260, false, c + '점어치가 늦게 싸웠어요', (idle.length > 1 ? '‘' + nm(idle[0]) + '’ 등 ' + idle.length + '개 부대는 ' : jq(nm(idle[0]), '은 ', '는 ')) + (idle[0].first === null ? '피해를 한 번도 못 줬어요.' : Math.round(idle[0].first) + '초가 되어서야 첫 피해를 줬어요.') + ' 더 앞에 두거나 지침을 바꿔 보세요.'); }
    const early = M.filter(l => l.dead !== null && l.dead < T * .4 && l.kill < l.cost * .35); if (early.length) push(.7 + sum(early, 'cost') / 300, false, early.length > 1 ? early.length + '개 부대가 초반에 값없이 전멸했어요' : '‘' + nm(early[0]) + '’ 부대가 ' + Math.round(early[0].dead) + '초 만에 전멸했어요', '합쳐서 ' + sum(early, 'cost') + '점을 잃고 ' + Math.round(sum(early, 'kill')) + '점어치만 잡았어요. 앞줄이 먼저 맞도록 자리를 바꿔 보세요.');
    const hm = sum(M, 'heal') + R.regen[me], hf = sum(F, 'heal') + R.regen[1 - me]; if (hf > em.d * .22) push(.7 + hf / em.d, false, '상대가 피해의 ' + pc(hf / em.d) + '를 되돌렸어요', '재생, 치료, 보호막 때문이에요. 피해를 한 곳에 몰아 빨리 끝내야 해요.'); if (hm > ef.d * .22) push(.7 + hm / ef.d, true, '받은 피해의 ' + pc(hm / ef.d) + '를 되돌렸어요', '재생, 치료, 보호막이 버텨 줬어요.');
    const cc = R.ccIn[me] / R.pts0[me], cf = R.ccIn[1 - me] / R.pts0[1 - me]; if (cc > 1.2 && cc > cf) push(.6 + cc * .25, false, '기절과 속박에 오래 묶였어요', '아미 전체로 평균 ' + cc.toFixed(1) + '초를 못 움직였어요. 비싼 유닛 하나에 몰수록 더 아파요.'); if (cf > 1.2 && cf > cc) push(.6 + cf * .25, true, '기절과 속박이 잘 먹혔어요', '상대 아미가 평균 ' + cf.toFixed(1) + '초 동안 못 움직였어요.');
    out.sort((a, b) => b.w - a.w); const main = out.filter(o => o.good === won), sub = out.filter(o => o.good !== won); const pick = [...main.slice(0, 2), ...sub.slice(0, 1)]; if (pick.length < 3) for (const o of out) if (!pick.includes(o) && pick.length < 3) pick.push(o); return pick;
  }
  function result() {
    const { S: R, me } = lastRes, foe = lastRes.arms[1], won = R.win === me, draw = R.win < 0, left = R.left.map((p, i) => p / R.pts0[i]), why = explain(R, me);
    app.innerHTML = `<div class="wrap"><div class="res ${draw ? 'd' : won ? 'w' : 'l'}"><h1>${draw ? '무승부' : won ? '승리' : '패배'}</h1><p>${FIELDS[lastRes.field].name}에서 ${esc(foe.name)} 상대로 ${Math.round(R.t)}초, ${lastRes.first ? TEXT.match.second : TEXT.match.first}. 내 전력 ${pc(left[me])}, 상대 ${pc(left[1 - me])} 남음</p></div>
    <h2>${draw ? '무엇이 갈랐나' : won ? '이긴 까닭' : '진 까닭'}</h2><ul class="why">${turnText(R, me)}${why.map(w => `<li class="${w.good ? 'up' : 'dn'}"><b>${esc(w.t)}</b>${esc(w.d)}</li>`).join('') || '<li>전력이 비슷하게 닳다가 끝에서 갈렸어요.</li>'}</ul>
    <h2>전력이 줄어든 흐름</h2><p class="mut">밝은 띠가 승부처예요.</p><svg class="chart" role="img" aria-label="시간에 따른 양쪽 전력"></svg>
    <div class="trial"><div id="tr"><p>이번 결과가 운이었는지 실력이었는지, 같은 배치로 100판을 돌려 볼 수 있어요.</p><button id="hun" style="margin-top:10px">100판 돌려보기</button></div></div>
    <h2>부대별 성과</h2><div class="seg" style="margin-bottom:12px"><button class="on" id="s0">내 아미</button><button id="s1">${esc(foe.name)}</button></div><p class="mut" style="margin-bottom:10px">막대는 부대가 잡은 적의 점수예요. 흰 선이 그 부대의 값이라, 선을 넘으면 제값을 한 거예요.</p><div class="con"></div></div>
    <div class="dock"><div><button class="quiet" id="fx">편성 고치기</button><button class="go grow" id="nx">새로 배치해서 다시</button></div></div>`;
    const $ = i => app.querySelector('#' + i), sv = app.querySelector('.chart');
    const chart = () => { const w = sv.clientWidth, h = 150, X = t => 8 + t / R.t * (w - 16), Y = v => 14 + (1 - v) * (h - 36), ln = s => R.tl.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1 + s] / R.pts0[s]).toFixed(1)).join(''); const st = 'M' + X(0) + ' ' + Y(1); const mk = [me, 1 - me].map(s => { const t = R.bossDead[s]; if (t === null) return ''; const p = R.tl.reduce((b, q) => Math.abs(q[0] - t) < Math.abs(b[0] - t) ? q : b), x = X(t), y = Y(p[1 + s] / R.pts0[s]); return `<circle cx="${x}" cy="${y}" r="5" fill="${s === me ? '#ffd054' : '#ff7d66'}" stroke="#13444a" stroke-width="2"/><text x="${x > w / 2 ? x - 9 : x + 9}" y="${s === me ? Math.min(h - 28, y + 5) : Math.max(12, y - 8)}" text-anchor="${x > w / 2 ? 'end' : 'start'}">${s === me ? '내' : '상대'} 보스 전사</text>`; }).join(''); const tp = turning(R, me); sv.innerHTML = `${tp ? `<rect x="${X(tp.t0)}" y="8" width="${X(tp.t1) - X(tp.t0)}" height="${h - 30}" fill="#fff6e4" opacity=".16"/>` : ''}<path d="M8 ${h - 22}H${w - 8}" stroke="#3a8580"/><path d="${st}${ln(1 - me).replace('M', 'L')}" fill="none" stroke="#ff7d66" stroke-width="3" stroke-linejoin="round"/><path d="${st}${ln(me).replace('M', 'L')}" fill="none" stroke="#ffd054" stroke-width="3" stroke-linejoin="round"/>${mk}<text x="8" y="${h - 5}">0초</text><text x="${w - 8}" y="${h - 5}" text-anchor="end">${Math.round(R.t)}초</text><text x="${w / 2}" y="${h - 5}" text-anchor="middle">노랑 나, 주황 상대</text>`; }; chart();
    const con = s => { const el = app.querySelector('.con'), L = R.sq[s].slice().sort((x, y) => y.kill / y.cost - x.kill / x.cost), mx = Math.max(...R.sq[0].concat(R.sq[1]).map(l => Math.max(l.kill, l.cost))); el.className = 'con' + (s === me ? '' : ' foeS'); el.innerHTML = L.map(l => `<div><span class="m"></span><div><div class="t"><b>${esc(BATTLE.nameOf(l.q))}</b><span>${UNITS[l.u].heal || UNITS[l.u].guard ? '치료·보호 ' + Math.round(l.heal) + ', ' : l.back ? l.back + '기 되살림, ' : l.made ? l.made + '기 불러냄, ' : helper(l) ? '지원, ' : ''}${Math.round(l.kill)}점 잡음${l.dead === null ? '' : ', ' + Math.round(l.dead) + '초 전멸'}</span></div><div class="bar" style="position:relative;overflow:visible"><i style="width:${l.kill / mx * 100}%"></i><span style="position:absolute;top:-3px;bottom:-3px;width:3px;background:#fff;left:${l.cost / mx * 100}%"></span></div></div></div>`).join(''); [...el.querySelectorAll('.m')].forEach((m, i) => m.append(mini(L[i].u, BATTLE.lookOf(lastRes.arms[s], L[i].q, !!L[i].q.tier), 34 * fit(L[i].u)))); };
    con(me); $('s0').onclick = () => { con(me); $('s0').className = 'on'; $('s1').className = ''; }; $('s1').onclick = () => { con(1 - me); $('s1').className = 'on'; $('s0').className = ''; };
    $('fx').onclick = () => go('build'); $('nx').onclick = () => begin(lastRes.field);
    $('hun').onclick = () => { const N = 100, box = $('tr'); let i = 0, w = 0, d = 0; const arms = lastRes.arms, tick = () => { if (!box.isConnected) return; const t0 = performance.now(); while (i < N && performance.now() - t0 < 40) { const r = SIM.run(arms, SIM.hash('hun' + i), lastRes.field, lastRes.first); if (r.win === me) w++; else if (r.win < 0) d++; i++; } if (i < N) { box.innerHTML = `<p>${i}판째 계산 중</p><div class="bar" style="height:8px;background:#0d3236;border-radius:4px;margin-top:8px"><i style="width:${i}%"></i></div>`; setTimeout(tick); } else box.innerHTML = `<p><span class="big">${w}%</span> 100판 중 ${w}승 ${N - w - d}패${d ? ' ' + d + '무' : ''}</p><p style="margin-top:6px">${w >= 80 ? '이 배치면 크게 앞서요.' : w >= 60 ? '유리하지만 질 때도 꽤 있어요.' : w > 40 ? '거의 반반이에요. 이번 판은 운이 갈랐다고 봐도 돼요.' : w > 20 ? '불리해요. 배치나 부대 한둘만 바꿔도 뒤집힐 수 있어요.' : '크게 밀려요. 편성과 배치를 함께 바꿔 보세요.'}</p>`; }; tick(); };
  }

  /* 시작 */
  /* 시작: 만지던 아미가 있으면 그대로 잇고, 없으면 견본으로 연다. 1판 저장이 있으면 저장함으로 옮긴다(원래 것은 그대로 둔다). */
  (() => {
    if (!read(K_SAVES)) { const o = read(K_OLD); if (o && Array.isArray(o.list)) { const l = []; for (const a of o.list.slice(0, MAXSAVE)) try { l.push({ id: uid(), at: 0, a: tidy(cl(a)) }); } catch (e) { } if (l.length) putSaves(l); } }
    const d = read(K_DRAFT), old = d && d.a ? { [d.a.f]: d } : d && d.by || {}; // 2판까지는 만지던 아미가 하나뿐이었다
    for (const f of FK) if (own(old, f)) try { const a = tidy(old[f].a); if (a.f === f) drafts[f] = { a, from: typeof old[f].from === 'string' ? old[f].from : null, sample: !!old[f].sample }; if (drafts[f] && untouched(drafts[f])) drafts[f] = { a: blank(f), from: null, sample: false }; } catch (e) { }
    const f0 = d && own(drafts, d.a ? d.a.f : d.cur) ? drafts[d.a ? d.a.f : d.cur] : Object.values(drafts)[0]; if (f0) { D = f0; keepDraft(); } else scr = 'start';
    foe = pre(Math.floor(Math.random() * PRESETS.length));
    render();
  })();
  window.__t = { pre, encode, decode, core, explain, cur, fill, blank, begin, live: () => live, game: () => M, setFoe: f => { foe = f; } };
}
