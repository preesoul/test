/* 아미 목록, 작업실, 구경방, 상대 고르기, 결과 화면 */
{
  const app = document.getElementById('app'), sheet = document.getElementById('sheet'), veil = document.getElementById('veil');
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), cl = o => JSON.parse(JSON.stringify(o));
  const FK = Object.keys(FACTIONS), OK_ = Object.keys(ORDERS), DK = Object.keys(DETS), TKS = Object.keys(TECHS), PKS = Object.keys(PARTS), T = TEXT.parts;
  const IC = { adv: '<path d="M9 16V3M4 8l5-5 5 5"/>', hold: '<path d="M9 2l6 2v5c0 4-3 6-6 7-3-1-6-3-6-7V4z"/>', flank: '<path d="M4 16V9a5 5 0 0 1 10 0v5M10.500 11L14 14.500 17 11"/>' };
  const ic = k => '<svg class="ic" viewBox="0 0 18 18" aria-hidden="true">' + IC[k] + '</svg>';
  const toast = (t, ms = 2600) => { const e = document.getElementById('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), ms); };
  const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); }, jq = (n, a, b) => '‘' + n + '’' + josa(n, a, b).slice(n.length);
  const num = v => v >= 10 ? Math.round(v) : Math.round(v * 10) / 10, def = u => BUILD.def(u);

  /* 저장. 이 주소를 함께 쓰는 다른 페이지(캐인 챗, 처음 만든 판)가 있으므로 이 판의 이름표(mylab.)가 붙은 칸만 읽고 쓴다.
     mylab.draft 만지는 아미, mylab.saves 저장한 아미, mylab.designs 내 설계, mylab.bench 작업대 */
  const K_DRAFT = 'mylab.draft', K_SAVES = 'mylab.saves', K_DES = 'mylab.designs', K_BENCH = 'mylab.bench', MAXSAVE = 60, MAXDES = 150;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const blank = f => ({ f, name: FACTIONS[f].name + ' 아미', pm: -1, pa: -1, d: detsOf(f)[0], tech: {}, sq: [] });
  const own = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const str = v => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').slice(0, 14);
  const int = (v, lo, hi) => { if (!Number.isInteger(v) || v < lo || v > hi) throw 0; return v; }, NC = LOOK.colors.length - 1;
  /* 개체의 꾸밈: 아는 색, 무늬, 장식만 남긴다 */
  const decoIn = l => { const o = {}; if (l && typeof l === 'object') { for (const k of ['m', 'a', 'c']) if (Number.isInteger(l[k]) && l[k] >= 0 && l[k] <= NC) o[k] = l[k]; for (const k of ['p', 'h', 'b']) if (ART.DECO[k].includes(l[k])) o[k] = l[k]; } return Object.keys(o).length ? o : undefined; };
  const lookIn = l => { const o = { m: int(l.m ?? -1, -1, NC), a: int(l.a ?? -1, -1, NC) }; return o.m < 0 && o.a < 0 ? undefined : o; };
  /* 설계 하나를 받는다: 말이 안 되면 던진다 */
  function tidyUnit(r, f, tech) { const d = typeof r.u === 'string' ? BUILD.parse(r.u) : null; if (!d || BUILD.fac(d) !== f || BUILD.wrong(d, tech)) throw 0; const q = { u: BUILD.keyOf(d) }; const n = str(r.nm).trim(); if (n) q.nm = n; if (r.look) { const l = lookIn(r.look); if (l) q.look = l; } return q; }
  /* 밖에서 온 아미(저장, 코드)는 모두 여기를 지난다. soft 면 못 읽는 부대만 버린다(규칙이 바뀐 뒤의 옛 저장) */
  function tidy(x, soft) {
    if (!x || !own(FACTIONS, x.f) || !Array.isArray(x.sq) || x.sq.length > MAXU) throw 0;
    const a = blank(x.f); a.name = str(x.name).trim() || a.name; a.pm = int(x.pm ?? -1, -1, NC); a.pa = int(x.pa ?? -1, -1, NC); if (!own(DETS, x.d) || DETS[x.d].f !== x.f) throw 0; a.d = x.d;
    for (const t in x.tech || {}) { if (!own(TECHS, t) || !own(PARTS, x.tech[t]) || PARTS[x.tech[t]].f !== x.f || PARTS[x.tech[t]].x !== t || TECHS[t] === x.f) throw 0; a.tech[t] = x.tech[t]; } if (Object.keys(a.tech).length > IMPORT.max) throw 0;
    for (const r of x.sq) try { if (!own(ORDERS, r.ord)) throw 0; a.sq.push({ ...tidyUnit(r, x.f, a.tech), ord: r.ord }); } catch (e) { if (!soft) throw 0; } return a;
  }
  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const write = (k, v) => { try { const t = JSON.stringify(v); localStorage.setItem(k, t); return localStorage.getItem(k) === t; } catch (e) { return false; } };
  const listOf = (k, max, f) => { const x = read(k), o = []; if (x && Array.isArray(x.list)) for (const s of x.list.slice(0, max)) try { o.push(f(s)); } catch (e) { } return o; }; // 다른 탭에서 바뀌었을 수 있으니 늘 새로 읽는다
  const saves = () => listOf(K_SAVES, MAXSAVE, s => ({ id: String(s.id).slice(0, 24), at: Number(s.at) || 0, a: tidy(s.a, true) })), putSaves = l => write(K_SAVES, { v: 1, list: l });
  const designs = () => listOf(K_DES, MAXDES, s => { if (!own(FACTIONS, s.f)) throw 0; return { id: String(s.id).slice(0, 24), at: Number(s.at) || 0, f: s.f, ...tidyUnit(s, s.f) }; }), putDesigns = l => write(K_DES, { v: 1, list: l });
  let D = null, hist = [], draftOk = true; const cur = () => D.a, drafts = {};
  const keepDraft = () => { drafts[D.a.f] = D; const by = {}; for (const f of FK) if (drafts[f]) by[f] = { a: drafts[f].a, from: drafts[f].from }; draftOk = write(K_DRAFT, { v: 1, cur: D.a.f, by }); };
  const edit = fn => { hist.push(JSON.stringify(D.a)); if (hist.length > 60) hist.shift(); fn(D.a); keepDraft(); };
  const slot = () => D.from ? saves().find(s => s.id === D.from) : null, dirty = () => { const s = slot(); return s ? JSON.stringify(s.a) !== JSON.stringify(tidy(D.a, true)) : D.a.sq.length > 0; };
  const open_ = (a, from) => { D = { a: cl(a), from: from || null }; hist = []; keepDraft(); };
  function toFaction(f) { if (drafts[f]) { D = drafts[f]; hist = []; keepDraft(); } else open_(blank(f)); view = 'list'; }
  function store(asNew) {
    const l = saves(), a = tidy(D.a, true); let s = !asNew && D.from ? l.find(x => x.id === D.from) : null;
    if (!s && l.length >= MAXSAVE) { toast('저장함이 가득 찼어요. ' + MAXSAVE + '개까지 넣을 수 있어요.'); return false; }
    if (s) { s.a = a; s.at = Date.now(); } else { s = { id: uid(), at: Date.now(), a }; l.unshift(s); }
    if (!putSaves(l)) { codeBox(encode(a), '이 브라우저에 저장하지 못했어요. 아래 아미 코드를 복사해 두면 나중에 불러올 수 있어요.'); return false; }
    D.from = s.id; keepDraft(); toast(jq(a.name, '을', '를') + ' 저장했어요.'); return true;
  }
  /* 아미 코드 */
  const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const un64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
  const encode = a => { const p = b64(JSON.stringify([FK.indexOf(a.f), a.name, a.pm, a.pa, DK.indexOf(a.d), Object.values(a.tech), a.sq.map(q => { const l = q.look || {}; return [q.u.slice(1), OK_.indexOf(q.ord), q.nm || '', l.m ?? -1, l.a ?? -1]; })])); return 'LAB1.' + p + '.' + (SIM.hash(p) % 46656).toString(36); };
  function decode(t) {
    const m = /LAB1\.([\w-]{1,9000})\.([0-9a-z]+)/.exec(String(t).slice(0, 12000).replace(/\s+/g, '')); if (!m) throw /ARMY\d\./.test(t) ? '처음 만든 판의 아미 코드예요. 조립판에서는 LAB1 로 시작하는 코드를 써요.' : '아미 코드가 아니에요. LAB1 로 시작하는 글을 통째로 붙여 주세요.';
    if ((SIM.hash(m[1]) % 46656).toString(36) !== m[2]) throw '코드가 중간에 잘렸거나 바뀌었어요. 다시 복사해 주세요.';
    try { const at = (l, i) => { if (!Number.isInteger(i) || i < 0 || i >= l.length) throw 0; return l[i]; }, [f, name, pm, pa, d, te, sq] = JSON.parse(un64(m[1])); if (!Array.isArray(sq) || sq.length > MAXU || !Array.isArray(te) || te.length > IMPORT.max) throw 0;
      const tech = {}; for (const p of te) { if (!own(PARTS, p) || !PARTS[p].x) throw 0; tech[PARTS[p].x] = p; } const a = tidy({ f: at(FK, f), name, pm, pa, d: at(DK, d), tech, sq: sq.map(r => ({ u: '@' + String(r[0]).slice(0, 160), ord: at(OK_, r[1]), nm: r[2], look: { m: r[3], a: r[4] } })) }), e = ARMY.errors(a); if (e.length) throw '규칙에 안 맞는 아미예요: ' + e[0]; return a;
    } catch (e) { throw typeof e === 'string' ? e : '이 코드는 읽을 수 없어요.'; }
  }
  const core = a => a.f + '|' + a.d + '|' + a.sq.map(q => q.u + q.ord).sort().join('|');
  const poolOf = f => BLUEPRINTS.filter(b => b.f === f).map(b => ({ u: b.u, nm: b.nm })), techOf = l => { const t = {}; for (const q of l) for (const p of BUILD.parse(q.u).parts) if (PARTS[p.p].x) t[PARTS[p.p].x] = p.p; return t; };

  /* 그림 조각: 상자 w×h 안에 꼭 맞게 */
  const lk = (a, q, id) => BATTLE.lookOf(a, q, id);
  function mini(u, look, w, h = w) { const b = ART.geo(u).box, d = Math.min(3, devicePixelRatio || 1), s = ART.sprite(u, look, Math.max(10, Math.round(Math.min(w / (b[2] - b[0]), h / (b[3] - b[1])) * 1.5 * 60 * d))), k = Math.min(w / s.w, h / s.h, 1.6 / d), c = document.createElement('canvas'); c.width = s.w; c.height = s.h; c.getContext('2d').drawImage(s.cut, 0, 0); c.style.width = s.w * k + 'px'; c.style.height = s.h * k + 'px'; return c; }
  function pic(u, look) { const el = document.createElement('span'), n = def(u).n > 5 ? 3 : def(u).n > 1 ? 2 : 1; el.className = 'pic'; const x0 = 50 - (n - 1) * 13; for (let i = 0; i < n; i++) { const c = mini(u, look, n > 1 ? 58 : 92, 56); c.style.left = x0 + i * 26 + '%'; el.append(c); } return el; }
  const brief = q => { const u = def(q.u), c = {}; for (const p of u.design.parts) c[p.p] = (c[p.p] || 0) + 1; return Object.keys(c).map(p => PARTS[p].name + (c[p] > 1 ? '×' + c[p] : '')).join(', '); };
  const nameOf = BATTLE.nameOf;

  let scr = 'build', foe = null, M = null, view = 'list', lastRes = null, live = null, fsel = null, W = null, R = null; // R: 지금 원정
  const go = s => { document.getElementById('toast').classList.remove('on'); scr = s; closeSheet(); render(); scrollTo(0, 0); };
  /* 원정 밖의 자유 편성(build, foes)은 화면에서 들어가는 길이 없다. 시험할 때 __t.free() 로만 연다 */
  function render() { if (live) { live.stop(); live = null; } document.body.classList.toggle('lock', scr === 'match' || scr === 'fight' || scr === 'trial'); ({ start, home, event, over, build, shop, foes, match, fight, result, trial })[scr](); }
  const face = (f, px) => mini(FACE[f], {}, px, px * .84);

  /* 단추 옆에 뜨는 작은 차림표 */
  function menu(btn, L) {
    closeMenu(); const m = document.createElement('div'); m.className = 'pop'; m.setAttribute('role', 'menu'); for (const [t, v, f, bad, off] of L) { const b = document.createElement('button'); b.setAttribute('role', 'menuitem'); b.disabled = !!off; b.className = bad ? 'bad' : ''; b.innerHTML = '<span>' + esc(t) + '</span>' + (v ? '<b>' + esc(v) + '</b>' : ''); b.onclick = () => { closeMenu(); f(); }; m.append(b); }
    m._y = scrollY; document.body.append(m); const r = btn.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight; m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px'; m.style.top = (r.bottom + h + 84 > innerHeight && r.top > h + 8 ? r.top - h - 4 : r.bottom + 4) + 'px'; m.querySelector('button').focus({ preventScroll: true });
  }
  const closeMenu = () => document.querySelectorAll('.pop').forEach(m => m.remove());
  addEventListener('pointerdown', e => { if (!e.target.closest('.pop')) closeMenu(); }, true); addEventListener('scroll', () => { const m = document.querySelector('.pop'); if (m && Math.abs(scrollY - m._y) > 30) closeMenu(); }, { passive: true }); addEventListener('keydown', e => { if (e.key === 'Escape') { closeMenu(); closeSheet(); } });
  /* 폰의 뒤로 단추: 정보란을 닫고, 구경방에서는 작업실로, 작업실에서는 목록으로 */
  const deep = () => scr === 'shop' || scr === 'trial'; let backing = false;
  const mark = () => { if (!history.state || !history.state.r) history.pushState({ r: 1 }, ''); };
  addEventListener('popstate', () => { if (backing) { backing = false; return; } if (!sheet.hidden) { closeSheet(); if (deep()) mark(); return; } if (scr === 'trial') { go('shop'); mark(); } else if (scr === 'shop') go(R ? 'home' : 'build'); });
  const unmark = () => { if (history.state && history.state.r) { backing = true; history.back(); setTimeout(() => { backing = false; }, 400); } };
  function openSheet(html) { if (sheet.hidden && !history.state) history.pushState({ s: 1 }, ''); sheet.innerHTML = html; sheet.hidden = veil.hidden = false; sheet.scrollTop = 0; const x = sheet.querySelector('.x'); if (x) x.onclick = closeSheet; }
  function closeSheet() { if (sheet.hidden) return; sheet.hidden = veil.hidden = true; } veil.onclick = closeSheet;
  const hd = t => `<div class="hd"><h2>${t}</h2><button class="x quiet" aria-label="닫기">×</button></div>`;
  const redo = () => { const y = scrollY; build(); scrollTo(0, y); };

  /* ───────── 아미 목록 ───────── */
  function build() {
    closeMenu(); const a = cur(), c = armyCost(a), er = ARMY.errors(a), used = a.sq.length, V = view, nt = Object.keys(a.tech).length;
    app.innerHTML = `<div class="wrap"><div class="race three" role="group" aria-label="종족">${FK.map(f => `<button data-race="${f}" class="${a.f === f ? 'on' : ''}" aria-pressed="${a.f === f}"><span></span>${FACTIONS[f].name}</button>`).join('')}</div>
    <div class="top"><div class="seg tabs">${[['list', '목록'], ['tech', '들여온 기술'], ['det', '디태치먼트']].map(([k, t]) => `<button data-v="${k}" class="${V === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
    <div class="card"><span class="em"></span><div><input id="nm" maxlength="14" aria-label="아미 이름" value="${esc(a.name)}"><small>${DETS[a.d].name}${nt ? ', ' + Object.values(a.tech).map(p => PARTS[p].name).join(', ') : ''}</small><p class="${c > LIMIT ? 'bad' : ''}"><b>${c}</b> / ${LIMIT}점</p></div><button class="dots" id="mo" aria-label="더 보기">⋮</button><div class="bar"><i style="width:${Math.min(100, c / LIMIT * 100)}%;${c > LIMIT ? 'background:var(--foe)' : ''}"></i></div></div>
    <p class="mut" id="st8">${!draftOk ? '이 브라우저는 저장이 막혀 있어요. 아미 코드로 보관해 주세요.' : dirty() ? (D.from ? '저장 안 한 변경이 있어요.' : '아직 저장함에 없는 아미예요.') : D.from ? '저장된 아미예요.' : '빈 아미예요. 유닛을 조립해서 담으세요.'}</p>${er.length && used ? `<p class="bad" style="margin-bottom:8px">${er.map(esc).join(' ')}</p>` : ''}
    ${V === 'det' ? '<div class="opts" id="dl"></div>' : V === 'tech' ? `<p class="mut" style="margin:4px 0 10px">다른 종족의 기술을 ${FACTIONS[a.f].name}의 방식으로 들여와요. 기술마다 후보 ${IMPORT.show}개 중 하나만 고를 수 있고, 아미에 ${IMPORT.max}가지까지예요.</p><div class="opts" id="tl"></div>`
    : `<div class="two2"><button class="go" id="new">＋ 새로 조립</button><button id="lib">내 설계와 견본</button></div>${W && W.f === a.f && W.touched ? '<button class="quiet bench" id="bench"></button>' : ''}<div class="rows" id="ul"></div><div class="row" style="margin:12px 0 0"><button class="quiet" id="undo" ${hist.length ? '' : 'disabled'}>되돌리기</button><button class="quiet" id="fil">나머지 채우기</button><button class="quiet" id="clr" ${used ? '' : 'disabled'}>전부 지우기</button></div>`}
    <p class="mut" style="margin-top:16px"><b style="color:var(--ink)">${FACTIONS[a.f].name}의 특성, ${FACTIONS[a.f].trait}.</b> ${FACTIONS[a.f].desc}</p></div>
    <div class="dock"><div><button class="${dirty() ? '' : 'quiet'}" id="sv">저장</button><button class="quiet" id="box">저장함</button><button class="go grow" id="again" ${er.length ? 'disabled' : ''}>상대 고르기</button></div></div>`;
    const $ = i => app.querySelector('#' + i); app.querySelectorAll('[data-race]').forEach(b => { b.firstChild.append(face(b.dataset.race, 50)); b.onclick = () => { if (b.dataset.race !== D.a.f) { toFaction(b.dataset.race); build(); } }; }); { const t = a.sq.slice().sort((x, y) => squadCost(y) - squadCost(x))[0]; $('mo').parentNode.querySelector('.em').append(t ? mini(t.u, lk(a, t), 70, 66) : face(a.f, 66)); }
    app.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { view = b.dataset.v; redo(); });
    if (V === 'det') for (const d of detsOf(a.f)) { const b = document.createElement('button'); b.dataset.d = d; b.className = a.d === d ? 'on' : ''; b.setAttribute('aria-pressed', a.d === d); b.innerHTML = `<b>${DETS[d].name}</b><small>${DETS[d].desc}</small>`; b.onclick = () => { if (a.d !== d) edit(a => { a.d = d; }); redo(); }; $('dl').append(b); }
    else if (V === 'tech') for (const t of TKS.filter(t => TECHS[t] !== a.f)) { const b = document.createElement('button'), p = a.tech[t]; b.dataset.tech = t; b.className = 'techb ' + (p ? 'on' : ''); b.innerHTML = `<span class="ico"></span><span><b>${FACTIONS[TECHS[t]].name}의 ${esc(TEXT.techs[t][0])}</b><small>${esc(TEXT.techs[t][1])}</small><small class="got">${p ? '→ ' + PARTS[p].name + ': ' + esc(PARTS[p].desc) : '후보 보기'}</small></span>`; b.firstChild.append(partPic(p || PKS.find(x => PARTS[x].tech === t), p ? a.f : TECHS[t], 48)); b.onclick = () => techSheet(t); $('tl').append(b); }
    else {
      a.sq.map((q, i) => [q, i]).sort((x, y) => 'glms'.indexOf(def(x[0].u).size) - 'glms'.indexOf(def(y[0].u).size) || squadCost(y[0]) - squadCost(x[0])).forEach(([q, i]) => { const u = def(q.u), d = document.createElement('div'); d.className = 'rowx has ' + (u.boss ? 'boss' : ''); d.dataset.i = i; const b = document.createElement('button'); b.className = 'in'; b.append(pic(q.u, lk(a, q)));
        const t = document.createElement('span'); t.className = 'tx'; t.innerHTML = `<b>${esc(nameOf(q))}</b> ${u.n > 1 ? '(' + u.n + ')' : ''}<em>${u.cost}점 <span>${TEXT.sizes[u.size]} ${ic(q.ord)} ${ORDERS[q.ord].name}</span></em><small>${esc(brief(q))}</small>`; b.append(t); b.onclick = () => squadSheet(i);
        const m = document.createElement('button'); m.className = 'dots'; m.textContent = '⋮'; m.setAttribute('aria-label', nameOf(q) + ' 더 보기'); m.onclick = () => menu(m, [['작업실에서 고치기', '', () => toShop(q, i)], ['하나 더 넣기', u.cost + '점', () => addSquad(q)], ['빼기', '', () => { edit(a => { a.sq.splice(i, 1); }); redo(); }, 1]]); d.append(b, m); $('ul').append(d); });
      if (!used) $('ul').innerHTML = '<p class="empty">아직 부대가 없어요. 몸통을 고르고 관절마다 부품을 붙여 첫 유닛을 만들어 보세요. 견본을 뜯어 고쳐도 돼요.</p>';
      $('new').onclick = () => bodySheet(); $('lib').onclick = libSheet; if ($('bench')) { $('bench').append(mini(BUILD.keyOf(W.d), lk(a, W), 44, 36), document.createTextNode('만들던 유닛 이어서 조립')); $('bench').onclick = () => { go('shop'); mark(); }; }
      $('undo').onclick = () => { D.a = JSON.parse(hist.pop()); keepDraft(); redo(); }; $('clr').onclick = () => { edit(a => { a.sq = []; }); redo(); toast('모두 지웠어요. 되돌리기를 누르면 되살아나요.'); };
      $('fil').onclick = () => { const mine = a.sq.map(q => ({ u: q.u, nm: q.nm, look: q.look })), P = poolOf(a.f).filter(p => !BUILD.wrong(BUILD.parse(p.u), a.tech)); edit(a => ARMY.fill(a, mine.length > 2 ? mine.concat(P.slice(0, 5)) : mine.concat(P), Math.random)); redo(); toast('견본 설계로 점수를 채웠어요.'); };
    }
    $('nm').onchange = e => { edit(a => { a.name = str(e.target.value).trim() || FACTIONS[a.f].name + ' 아미'; }); build(); };
    $('sv').onclick = () => { if (store() && scr === 'build') build(); }; $('box').onclick = armies; $('again').onclick = () => go('foes');
    $('mo').onclick = () => menu($('mo'), [['아미 코드 복사', '', () => copyCode(cur()), 0, !used], ['아미 색칠', '', paint], ['견본 아미 열기', '', () => { edit(a => { a.sq = []; const P = poolOf(a.f); let te = {}; const ok = P.filter(p => { const t = techOf([p]), m = { ...te, ...t }; if (Object.keys(m).length > IMPORT.max || Object.keys(t).some(k => te[k] && te[k] !== t[k])) return false; te = m; return true; }); a.tech = te; ARMY.fill(a, ok, Math.random); }); view = 'list'; build(); }], ['새 빈 아미', '', () => guard(() => { open_(blank(a.f)); view = 'list'; build(); })]]);
  }
  function partPic(id, f, px, look) { const c = ART.part(id, look, f, px), e = document.createElement('canvas'); e.width = c.width; e.height = c.height; e.getContext('2d').drawImage(c, 0, 0); e.style.width = e.style.height = px + 'px'; return e; }
  function addSquad(q) { const a = cur(), t = { ...cl(q), ord: q.ord || ARMY.ordOf(q.u) }; delete t.x; delete t.y; a.sq.push(t); const bad = ARMY.errors(a); a.sq.pop(); const c = squadCost(t); if (bad.length) { toast(armyCost(a) + c > LIMIT ? '점수가 ' + (armyCost(a) + c - LIMIT) + '점 모자라요.' : bad[0]); return false; } edit(a => a.sq.push(t)); if (scr === 'build') redo(); return true; }
  /* 기술 후보 고르기 */
  function techSheet(t) {
    const a = cur(), C = PKS.filter(p => PARTS[p].f === a.f && PARTS[p].x === t).slice(0, IMPORT.show), on = a.tech[t], full = !on && Object.keys(a.tech).length >= IMPORT.max;
    openSheet(hd(FACTIONS[TECHS[t]].name + '의 ' + esc(TEXT.techs[t][0])) + `<p class="mut" style="margin:2px 0 12px">${FACTIONS[a.f].name}에게 들어오면 이렇게 바뀌어요. 하나만 고를 수 있어요.${full ? ' <span class="bad">이미 ' + IMPORT.max + '가지를 들여왔어요. 하나를 빼야 고를 수 있어요.</span>' : ''}</p><div class="opts" id="cl"></div>${on ? '<button class="quiet bad" id="off" style="width:100%;margin-top:12px">이 기술 빼기</button>' : ''}`);
    const set = p => { const hit = a.sq.filter(q => on && BUILD.parse(q.u).parts.some(x => x.p === on)); const f = () => { edit(a => { if (p) a.tech[t] = p; else delete a.tech[t]; a.sq = a.sq.map(q => { let d = BUILD.parse(q.u); for (let i; on && on !== p && (i = d.parts.findIndex(x => x.p === on)) >= 0;) d = BUILD.remove(d, i + 1); while (BUILD.weight(d) > BUILD.limit(d)) d = BUILD.remove(d, d.parts.length); return BUILD.wrong(d, a.tech) ? null : { ...q, u: BUILD.keyOf(d) }; }).filter(Boolean); }); closeSheet(); redo(); toast(p ? PARTS[p].name + ' 부품을 쓸 수 있어요. 작업실의 부품 목록에 나와요.' : '기술을 뺐어요.'); };
      if (hit.length && on !== p) { openSheet(hd('부대 ' + hit.length + '개가 이 부품을 써요') + `<p style="margin:6px 0 16px">바꾸면 ${hit.length}개 부대에서 ${esc(PARTS[on].name)} 부품이 떨어져요. 그 부품이 유일한 무기인 부대는 빠져요.</p><div class="row"><button class="go grow" id="y">바꾸기</button><button class="quiet grow" id="n">그대로 두기</button></div>`); sheet.querySelector('#y').onclick = f; sheet.querySelector('#n').onclick = closeSheet; } else f(); };
    for (const p of C) { const b = document.createElement('button'); b.className = 'cand ' + (on === p ? 'on' : ''); b.dataset.p = p; b.disabled = full; b.innerHTML = `<span class="ico big"></span><span><b>${PARTS[p].name}</b><small class="lore">${esc(PARTS[p].desc)}</small><small>${need(p)}</small>${BUILD.say(p, 'm').map(x => '<small>· ' + esc(x) + '</small>').join('')}</span>`; b.firstChild.append(partPic(p, a.f, 72, lk(a, {}))); b.onclick = () => set(p); sheet.querySelector('#cl').append(b); }
    const o = sheet.querySelector('#off'); if (o) o.onclick = () => set(null);
  }
  const need = p => `<i class="jt j${PARTS[p].need[0]}">${TEXT.joints[PARTS[p].need[0]][0]}${PARTS[p].need.length > 1 ? ' 둘' : ''}</i> 무게 ${PARTS[p].w}`;
  /* 부대를 눌렀을 때 */
  function squadSheet(i) {
    const a = cur(), q = a.sq[i], u = def(q.u); openSheet(`<div class="hd"><span class="stand" id="big"></span><div class="grow"><h2>${esc(nameOf(q))}</h2><p class="mut" style="margin-top:4px">${TEXT.sizes[u.size]}, ${u.n}기, <b style="color:var(--me)">${u.cost}점</b></p></div><button class="x quiet" aria-label="닫기">×</button></div>
    <h3>지침</h3><div class="seg">${OK_.map(o => `<button data-o="${o}" class="${q.ord === o ? 'on' : ''}">${ic(o)} ${ORDERS[o].name}</button>`).join('')}</div><p class="mut" style="margin:6px 0 12px">${ORDERS[q.ord].desc}</p>${infoBox(q.u)}
    <div class="row" style="margin-top:14px"><button class="go grow" id="ed">작업실에서 고치기</button><button class="quiet grow" id="cp">하나 더</button><button class="quiet bad grow" id="rm">빼기</button></div>`);
    sheet.querySelector('#big').append(mini(q.u, lk(a, q), 88, 84)); sheet.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { edit(a => { a.sq[i].ord = b.dataset.o; }); const y = sheet.scrollTop; squadSheet(i); sheet.scrollTop = y; redo(); });
    sheet.querySelector('#ed').onclick = () => toShop(q, i); sheet.querySelector('#cp').onclick = () => { closeSheet(); if (addSquad(q)) toast('하나 더 넣었어요.'); }; sheet.querySelector('#rm').onclick = () => { closeSheet(); edit(a => { a.sq.splice(i, 1); }); redo(); };
  }
  /* 능력치. 전투가 쓰는 값을 그대로 읽는다 */
  function infoBox(k) {
    const u = def(k), s = SIM.stats({ u: k }), cell = (t, v, m) => `<div><small>${t}</small><b>${v}</b>${m ? '<i>' + m + '</i>' : ''}</div>`, many = u.n > 1, L = [], C = BUILD.combos(u.design);
    if (u.fly) L.push('날아다녀서 지형에 안 걸리고 근접 공격을 덜 받아요.'); else if (!u.sp && !u.dig) L.push('스스로 움직이지 못해요.'); else if (!u.design.parts.some(q => PARTS[q.p].fx.legs || PARTS[q.p].fx.stake)) L.push('다리가 없어 배로 기어요.'); else if (u.legK && u.legK < .75) L.push('다리가 짐을 다 받치지 못해 느려졌어요. 다리를 더 달거나 짐을 줄이면 빨라져요.');
    return `<div class="facts"><div class="cells">${cell('체력', num(s.hp), many ? '모두 ' + num(s.hp * u.n) : '')}${s.sh ? cell('보호막', num(s.sh)) : ''}${cell('회피', Math.round(s.ev * 100) + '%')}${cell('방어', Math.round(s.def * 100) + '%')}${cell('초당 피해', num(s.dps), many ? '모두 ' + num(s.dps * u.n) : '')}${cell('이동', num(s.sp))}</div>
    <table class="wt"><thead><tr><th>무기</th><th>한 발</th><th>명중</th><th>관통</th><th>간격</th><th>거리</th></tr></thead><tbody>${u.ws.map(w => `<tr><td>${w.lab === 'bite' ? '물기' : PARTS[w.lab].name}${w.cnt > 1 ? ' ×' + w.cnt : ''}</td><td>${num(w.dm)}</td><td>${Math.round(w.acc * 100)}</td><td>${Math.round(w.pen * 100)}</td><td>${Math.round(w.cd * 100) / 100}초</td><td>${num(w.rg)}</td></tr>`).join('')}</tbody></table>
    ${C.length ? '<h3>맞물린 효과</h3><ul class="cb">' + C.map(c => `<li><b>${TEXT.combos[c][0]}</b> ${TEXT.combos[c][1]}</li>`).join('') + '</ul>' : ''}${L.length ? '<ul>' + L.map(x => '<li>' + x + '</li>').join('') + '</ul>' : ''}<p class="mut">한 기의 값이에요. 명중에서 상대 회피를 뺀 확률로 맞고, 관통에서 상대 방어를 뺀 확률로 뚫어요. 둘 다 넘어야 피해를 줘요.</p></div>`;
  }

  /* ───────── 작업실 ───────── W: { f, d 설계, nm, look, at 고치는 부대 번호(-1 이면 새 유닛), sel [마디, 관절], tab, hist, touched } */
  const JC = { S: '#ff9a4d', H: '#59b7ff', B: '#c08bff', N: '#ffe066', C: '#7fe08a' };
  const keepBench = () => { if (R) { if (W) R.bench = { on: 1, u: BUILD.keyOf(W.d), nm: W.nm, look: W.look, id: W.id, touched: W.touched ? 1 : 0 }; return saveRun(); } if (W) write(K_BENCH, { v: 1, f: W.f, u: BUILD.keyOf(W.d), nm: W.nm, look: W.look, touched: W.touched ? 1 : 0 }); };
  const bench = (d, o = {}) => { W = { id: o.id || 0, base: BUILD.keyOf(d), f: BUILD.fac(d), d, nm: o.nm || '', look: o.look ? cl(o.look) : undefined, at: o.at ?? -1, sel: null, tab: 'part', hist: [], touched: !!o.touched }; W.sel = nextFree(d); keepBench(); go('shop'); mark(); };
  function toShop(q, at) { bench(BUILD.parse(q.u), { nm: q.nm, look: q.look, at }); }
  const nextFree = (d, from = 0) => { const V = BUILD.tree(d); for (let n = from; n < V.length; n++) for (let j = 0; j < V[n].J.length; j++) if (V[n].J[j].by < 0) return [n, j]; return from ? nextFree(d) : [0, 0]; };
  function bodySheet() {
    const f = cur().f; openSheet(hd('몸통 고르기') + `<p class="mut" style="margin:2px 0 12px">몸통마다 관절의 종류와 자리가 달라요. 큰 몸은 부품도 그만큼 커져서 값과 세기가 함께 올라요.</p><div class="opts bodies"></div>`);
    for (const k of BUILD.BK.filter(b => BODIES[b].f === f && (!R || R.bodies.includes(b)))) sheet.querySelector('.bodies').append(bodyCard(k, () => { closeSheet(); bench({ body: k, n: R ? 1 : { s: 8, m: 4, l: 1, g: 1 }[BODIES[k].s], parts: [] }, { touched: true }); }));
  }
  function bodyCard(k, f, on) {
    const B = BODIES[k], c = {}; for (const j of B.j) c[j[0]] = (c[j[0]] || 0) + 1; const low = B.j.filter(j => j[0] !== 'H' && j[1] === 'lo').length, b = document.createElement('button'); b.className = 'cand ' + (on ? 'on' : ''); b.dataset.body = k;
    b.innerHTML = `<span class="stand"></span><span><b>${B.name}</b> <em>${TEXT.sizes[B.s]}, ${BUILD.priceOf(k, { body: k })}점, 하중 ${SIZE[B.s].load}</em><small>${esc(B.desc)}</small><small class="js">${JOINTS.filter(t => c[t]).map(t => `<i class="jt j${t}">${TEXT.joints[t][0]} ${c[t]}</i>`).join('')}${low ? '<i class="jt odd">다리 자리에 ' + [...new Set(B.j.filter(j => j[0] !== 'H' && j[1] === 'lo').map(j => TEXT.joints[j[0]][0]))].join(', ') + '</i>' : ''}</small></span>`;
    b.firstChild.append(mini('@' + BUILD.BK.indexOf(k).toString(36) + '1', lk(cur(), {}), 84, 76)); b.onclick = f; return b;
  }
  const change = (fn, sel) => { W.hist.push(BUILD.keyOf(W.d)); if (W.hist.length > 80) W.hist.shift(); W.d = fn(W.d); W.touched = true; W.sel = sel === undefined ? W.sel : sel; const V = BUILD.tree(W.d); if (!W.sel || !V[W.sel[0]] || !V[W.sel[0]].J[W.sel[1]]) W.sel = nextFree(W.d); keepBench(); shopDraw(); };
  function shop() {
    if (!W) return go(R ? 'home' : 'build'); if (!R && W.f !== cur().f) toFaction(W.f);
    app.innerHTML = `<div class="wrap shop"><div class="top"><button class="quiet arrow" id="bk" aria-label="목록으로">←</button><input id="un" maxlength="14" aria-label="유닛 이름"><button class="quiet" id="ud" aria-label="되돌리기"><svg class="ic" viewBox="0 0 18 18" aria-hidden="true"><path d="M7 4L3 8l4 4M3 8h8a4 4 0 0 1 0 8H8"/></svg></button></div>
    <div class="bay"><canvas id="cv" aria-label="조립한 모습. 관절을 누르면 붙일 부품이 나와요"></canvas><div class="nums"><span class="pt"></span><div class="step" ${R ? 'hidden' : ''}><button id="n0" aria-label="한 기 줄이기">−</button><b id="nn"></b><button id="n1" aria-label="한 기 늘리기">+</button></div></div><div class="ld"><span></span><div class="bar"><i></i></div></div></div>
    <p id="warn" class="mut" role="status"></p><div class="seg tabs" id="tabs">${[['part', '부품'], ['stat', '능력'], ['body', '몸통과 색']].map(([k, t]) => `<button data-t="${k}">${t}</button>`).join('')}</div><div id="pane"></div></div>
    <div class="dock"><div><button class="quiet" id="tr">구경하기</button>${R ? '' : '<button class="quiet" id="ds">설계 저장</button>'}<button class="go grow" id="in"></button></div></div>`;
    const $ = i => app.querySelector('#' + i); $('bk').onclick = () => { unmark(); go(R ? 'home' : 'build'); }; $('un').onchange = e => { W.nm = str(e.target.value).trim(); W.touched = true; keepBench(); shopDraw(); };
    $('ud').onclick = () => { const k = W.hist.pop(); if (k) { W.d = BUILD.parse(k); W.sel = nextFree(W.d); keepBench(); shopDraw(); } }; $('n0').onclick = () => W.d.n > 1 && change(d => ({ ...BUILD.clone(d), n: d.n - 1 })); $('n1').onclick = () => W.d.n < BUILD.size(W.d).max && change(d => ({ ...BUILD.clone(d), n: d.n + 1 }));
    app.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { W.tab = b.dataset.t; shopDraw(); }); $('tr').onclick = showcase; if ($('ds')) $('ds').onclick = saveDesign; $('in').onclick = R ? commit : intoArmy;
    $('cv').onpointerdown = e => { const r = $('cv').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let b = null, bs = 44; for (const p of W.pts || []) { const d = Math.hypot(p.x - x, p.y - y) - (p.free ? 5 : 0); if (d < bs) { bs = d; b = p; } } if (b) { W.sel = [b.n, b.j]; W.tab = 'part'; shopDraw(); } };
    shopDraw();
  }
  const why = () => R ? RUN.check(R, W.d, W.id) : BUILD.wrong(W.d, cur().tech);
  function shopDraw() {
    if (scr !== 'shop') return; const $ = i => app.querySelector('#' + i), a = cur(), k = BUILD.keyOf(W.d), u = def(k), L = lk(a, W), w = why(), lim = BUILD.limit(W.d), wt = BUILD.weight(W.d), Z = BUILD.size(W.d);
    $('un').placeholder = u.name.slice(0, 20); if (document.activeElement !== $('un')) $('un').value = W.nm; $('ud').disabled = !W.hist.length; $('nn').textContent = W.d.n + '기'; $('n0').disabled = W.d.n <= 1; $('n1').disabled = W.d.n >= Z.max;
    app.querySelector('.pt').innerHTML = R ? `<b>${BUILD.each(W.d)}점</b><small>한 기의 코스트</small>` : `<b>${u.cost}점</b><small>한 기 ${BUILD.each(W.d)}점</small>`; app.querySelector('.ld span').textContent = '하중 ' + wt + ' / ' + lim; const bi = app.querySelector('.ld i'); bi.style.width = Math.min(100, wt / lim * 100) + '%'; bi.style.background = wt > lim ? 'var(--foe)' : '';
    const gw = R && (W.id ? RUN.growth(BUILD.parse(W.base), W.d) : null), wn = $('warn'); wn.textContent = R && W.d.parts.length && !w ? (W.id ? '성장 기회 ' + gw.use + ' / ' + R.grow + '번 씀' + (gw.add.length ? '. 새로 붙인 부품: ' + gw.add.map(p => PARTS[p].name).join(', ') : '. 있던 부품을 옮기거나 떼는 것은 공짜예요.') : '부품 ' + W.d.parts.length + ' / ' + (R.n ? RUNCFG.young : RUNCFG.first) + '. 관절을 누르면 붙일 수 있는 부품이 나와요.') : (W.d.parts.length && w) || (W.d.parts.length ? '부품 ' + W.d.parts.length + ' / ' + RULE.parts + '. 관절을 누르면 붙일 수 있는 부품이 나와요.' : '색이 있는 점이 관절이에요. 하나를 눌러 부품을 붙이세요.'); wn.className = w && W.d.parts.length ? 'bad' : 'mut';
    // 그림과 관절
    const cv = $('cv'), dpr = Math.min(3, devicePixelRatio || 1), cw = Math.max(200, cv.parentNode.clientWidth), ch = Math.min(320, Math.max(240, document.documentElement.clientHeight * .36)); cv.width = cw * dpr; cv.height = ch * dpr; cv.style.width = cw + 'px'; cv.style.height = ch + 'px'; const g = cv.getContext('2d'), G = ART.geo(k), V = BUILD.tree(W.d); g.scale(dpr, dpr);
    const xs = [], ys = []; V.forEach(v => v.J.forEach(q => { xs.push(q.x); ys.push(q.y - G.gy); })); const r0 = 30 * G.k, x0 = Math.min(...xs) - r0, x1 = Math.max(...xs) + r0, y0 = Math.min(...ys) - r0 * .9, s = Math.min((cw - 24) / (x1 - x0), (ch - 62) / (-y0 + 4), 4.2), ox = cw / 2 - (x0 + x1) / 2 * s, oy = ch - 26;
    g.fillStyle = 'rgba(80,52,30,.2)'; g.beginPath(); g.ellipse(cw / 2, oy + 2, Math.min(cw * .4, (x1 - x0) * s * .42), 9, 0, 0, 7); g.fill(); const S = ART.sprite(k, L, Math.round(s * 60 * dpr)); g.drawImage(S.cut, ox - S.cx / dpr, oy - S.cy / dpr, S.w / dpr, S.h / dpr);
    W.pts = []; V.forEach((v, n) => v.J.forEach((q, j) => W.pts.push({ n, j, x: ox + q.x * s, y: oy + (q.y - G.gy) * s, t: q.t, free: q.by < 0, by: q.by })));
    for (let z = 0; z < 14; z++) for (let i = 0; i < W.pts.length; i++) for (let j = 0; j < i; j++) { const p = W.pts[i], q = W.pts[j], m = p.free && q.free ? 25 : p.free || q.free ? 20 : 14, dx = p.x - q.x, dy = p.y - q.y, l = Math.hypot(dx, dy) || .1; if (l < m) { const k = (m - l) / l * .3; p.x += (dx || .1) * k; p.y += dy * k; q.x -= (dx || .1) * k; q.y -= dy * k; } } // 겹친 점은 누를 수 있게 벌린다
    const sel = W.sel, sq = V[sel[0]].J[sel[1]]; for (const p of W.pts.slice().sort((a, b) => (a.n === sel[0] && a.j === sel[1]) - (b.n === sel[0] && b.j === sel[1]) || a.free - b.free)) { const on = p.n === sel[0] && p.j === sel[1], mate = !on && !p.free && p.by === sq.by, r = p.free ? 11 : 6.5; g.beginPath(); g.arc(p.x, p.y, on ? r + 5 : r + 2, 0, 7); g.fillStyle = on ? '#fff' : mate ? '#fff' : '#231a24'; g.fill(); g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fillStyle = JC[p.t]; g.fill(); if (p.free) { g.fillStyle = '#231a24'; g.font = "700 12px 'IBM Plex Sans KR',sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(TEXT.joints[p.t][1], p.x, p.y + .5); } if (on) { g.strokeStyle = '#231a24'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, r + 6, 0, 7); g.stroke(); } }
    app.querySelectorAll('#tabs [data-t]').forEach(b => b.className = b.dataset.t === W.tab ? 'on' : ''); const P = $('pane'); P.innerHTML = '';
    if (W.tab === 'part') partPane(P, V); else if (W.tab === 'stat') { P.innerHTML = W.d.parts.length ? infoBox(k) : '<p class="empty">부품을 붙이면 능력치가 나와요.</p>'; } else bodyPane(P);
    if (R) { $('in').textContent = W.id ? '이 모습으로 진화, ' + BUILD.each(W.d) + '점' : '이 종으로 정하기, ' + BUILD.each(W.d) + '점'; $('in').disabled = $('tr').disabled = !!w; } else $('in').textContent = W.at >= 0 && a.sq[W.at] ? '부대 바꾸기, ' + u.cost + '점' : '아미에 넣기, ' + u.cost + '점'; if (!R) $('in').disabled = $('tr').disabled = $('ds').disabled = !!w;
  }
  function partPane(P, V) {
    const a = cur(), sz = BODIES[W.d.body].s, [n, j] = W.sel, q = V[n].J[j], T1 = TEXT.joints[q.t][0];
    const row = document.createElement('div'); row.className = 'jr'; V.forEach((v, vn) => v.J.forEach((x, vj) => { const b = document.createElement('button'), on = vn === n && vj === j; b.className = (on ? 'on ' : '') + (x.by < 0 ? 'free' : ''); b.innerHTML = `<i class="jt j${x.t}">${TEXT.joints[x.t][0]}</i><small>${x.by < 0 ? TEXT.zones[x.z] : PARTS[V[x.by].p].name}</small>`; b.setAttribute('aria-pressed', on); b.onclick = () => { W.sel = [vn, vj]; shopDraw(); }; row.append(b); })); P.append(row); const o = row.querySelector('.on'); if (o) { const l = W.jl || 0; row.scrollLeft = l; if (o.offsetLeft < l || o.offsetLeft + o.offsetWidth > l + row.clientWidth) row.scrollLeft = o.offsetLeft - 40; } row.onscroll = () => { W.jl = row.scrollLeft; };
    let base = W.d, bn = n; if (q.by >= 0) { const id = V[q.by].p, kids = W.d.parts.length - BUILD.remove(W.d, q.by).parts.length - 1, d = document.createElement('div'); d.className = 'cand on now2'; d.innerHTML = `<span class="ico big"></span><span><b>${PARTS[id].name}</b> <em>${BUILD.priceOf(id, W.d)}점</em><small class="lore">${esc(PARTS[id].desc)}</small>${BUILD.say(id, sz).map(x => '<small>· ' + esc(x) + '</small>').join('')}</span><button class="quiet bad" id="off">떼기${kids > 0 ? '<small>딸린 부품 ' + kids + '개도</small>' : ''}</button>`; d.firstChild.append(partPic(id, W.f, 64, lk(a, W))); d.querySelector('#off').onclick = () => change(x => BUILD.remove(x, q.by), W.d.parts.length ? [Math.min(n, q.by > n ? n : 0), j] : [0, 0]); P.append(d); base = BUILD.remove(W.d, q.by); if (q.by < n) bn = 0; }
    const z = document.createElement('p'); z.className = 'mut'; z.style.margin = '10px 0 6px'; z.innerHTML = `<b style="color:var(--ink)">${T1} 관절, ${TEXT.zones[q.z]}.</b> ${q.by >= 0 ? '다른 부품으로 바꿀 수도 있어요.' : hint(q)}`; P.append(z);
    const pool = R ? RUN.allowed(R) : PKS.filter(p => BUILD.allowed(p, W.f, a.tech)), RP = pool.map(p => [p, BUILD.fits(base, bn, j, p)]), ok = RP.filter(r => !r[1].why), no = RP.filter(r => r[1].why && PARTS[r[0]].need[0] === q.t), miss = RP.filter(r => r[1].why && PARTS[r[0]].need[0] !== q.t);
    const card = ([p, r]) => { const b = document.createElement('button'); b.className = 'cand' + (r.why ? ' no' : ''); b.dataset.p = p; b.disabled = !!r.why; b.innerHTML = `<span class="ico"></span><span><b>${PARTS[p].name}</b> <em>${BUILD.priceOf(p, base)}점</em> <i class="mut">무게 ${PARTS[p].w}${PARTS[p].need.length > 1 ? ', ' + TEXT.joints[PARTS[p].need[0]][0] + ' 둘' : ''}</i>${PARTS[p].x ? '<i class="tag">들여온 기술</i>' : ''}${r.why ? `<small class="bad">${esc(r.why)}</small>` : ''}${BUILD.say(p, sz).map(x => '<small>· ' + esc(x) + '</small>').join('')}</span>`; b.firstChild.append(partPic(p, W.f, 48, lk(a, W)));
      b.onclick = () => { const d2 = BUILD.add(base, p, r.at), me = d2.parts.length, before = new Set(BUILD.combos(base)); change(() => d2, PARTS[p].give ? [me, 0] : nextFree(d2, bn)); const nw = BUILD.combos(d2).find(c => !before.has(c) && c !== 'stuck'); if (nw) toast('맞물림: ' + TEXT.combos[nw][0] + '. ' + TEXT.combos[nw][1], 4200); }; return b; };
    for (const kd of ['arm', 'leg', 'organ', 'link']) { const l = ok.filter(r => PARTS[r[0]].k === kd && PARTS[r[0]] !== (q.by >= 0 && PARTS[V[q.by].p])); if (!l.length) continue; const h = document.createElement('h3'); h.textContent = TEXT.kinds[kd]; const g = document.createElement('div'); g.className = 'opts'; l.sort((x, y) => BUILD.priceOf(x[0], base) - BUILD.priceOf(y[0], base)).forEach(r => g.append(card(r))); P.append(h, g); }
    if (!ok.length) { const e = document.createElement('p'); e.className = 'empty'; e.textContent = '지금 이 관절에 붙일 수 있는 부품이 없어요.'; P.append(e); }
    if (no.length) { const h = document.createElement('h3'); h.textContent = '지금은 못 붙여요'; const g = document.createElement('div'); g.className = 'opts'; no.forEach(r => g.append(card(r))); P.append(h, g); }
    if (miss.length) { const d = document.createElement('details'); d.innerHTML = `<summary>${T1} 관절에는 안 맞는 부품 ${miss.length}개</summary>`; d.ontoggle = () => { if (d.open && !d.querySelector('.opts')) { const g = document.createElement('div'); g.className = 'opts'; miss.sort((x, y) => JOINTS.indexOf(PARTS[x[0]].need[0]) - JOINTS.indexOf(PARTS[y[0]].need[0])).forEach(r => g.append(card(r))); d.append(g); } }; P.append(d); }
    if (!R && Object.keys(a.tech).length < IMPORT.max) { const e = document.createElement('button'); e.className = 'quiet'; e.style.cssText = 'width:100%;margin-top:12px'; e.textContent = '다른 종족의 기술 들여오기'; e.onclick = () => { unmark(); view = 'tech'; go('build'); }; P.append(e); }
  }
  const hint = q => q.t === 'H' ? (q.z === 'lo' ? '다리를 달면 걸어요. 다른 것을 달면 그만큼 느려져요.' : '여기 단 다리는 땅에 덜 닿아요. 위나 뒤라면 쓰러졌을 때 한 번 뒤집혀 일어서요.') : q.t === 'C' ? '몸속에 드는 기관이 들어가요.' : { lo: '무기를 달면 낮게 나가요. 맞은 적이 느려지지만 나는 적은 못 맞혀요.', hi: '총을 달면 사거리가 15% 길어요.', re: '무기를 달면 등을 지켜서 협공에 더 아프지 않아요.', mid: '무난한 자리예요.', in: '' }[q.z];
  function bodyPane(P) {
    const a = cur(); P.innerHTML = `<h3>색</h3><p class="mut" style="margin-bottom:6px">이 유닛만 따로 칠해요. 고른 색을 한 번 더 누르면 아미 색으로 돌아가요.</p>${sw('m', W.look ? W.look.m : -1)}<div style="height:8px"></div>${sw('a', W.look ? W.look.a : -1)}<h3>몸통 바꾸기</h3><p class="mut" style="margin-bottom:8px">붙일 수 있는 부품은 새 몸으로 옮겨 달고, 맞는 관절이 없는 것은 떨어져요.</p>${R ? '<p class="mut" style="margin-bottom:8px">진화로 몸을 바꾸면 성장 기회 ' + RUNCFG.bodyCost + '번이 들어요.</p>' : '<button class="quiet" id="rnd" style="width:100%;margin-bottom:8px">무작위로 조립해 보기</button>'}<div class="opts bodies"></div>`;
    for (const k of ['m', 'a']) P.querySelectorAll('[data-' + k + ']').forEach(b => b.onclick = () => { const v = +b.dataset[k]; W.look = W.look || { m: -1, a: -1 }; W.look[k] = W.look[k] === v ? -1 : v; if (W.look.m < 0 && W.look.a < 0) W.look = undefined; W.touched = true; keepBench(); shopDraw(); });
    if (!R) P.querySelector('#rnd').onclick = () => { const d = BUILD.random(W.f, Math.random, null, a.tech); if (d) change(() => d, nextFree(d)); };
    for (const k of BUILD.BK.filter(b => BODIES[b].f === W.f && (!R || R.bodies.includes(b)))) P.querySelector('.bodies').append(bodyCard(k, () => { if (k === W.d.body) return; const r = BUILD.refit(W.d, k); change(() => r.d, nextFree(r.d)); toast(BODIES[k].name + (r.lost ? josa(BODIES[k].name, '으로', '로').slice(BODIES[k].name.length) + ' 바꿨어요. 부품 ' + r.lost + '개가 안 맞아 떨어졌어요.' : ' 몸에 모두 옮겨 달았어요.')); }, k === W.d.body));
  }
  const sw = (k, v) => `<div class="sw">${LOOK.colors.map((c, i) => `<button data-${k}="${i}" class="${v === i ? 'on' : ''}" style="background:${c}" aria-label="색 ${i + 1}"></button>`).join('')}</div>`;
  const unitOf = () => ({ u: BUILD.keyOf(W.d), ...(W.nm ? { nm: W.nm } : {}), ...(W.look ? { look: cl(W.look) } : {}) });
  function saveDesign() { const l = designs(), q = unitOf(), i = l.findIndex(x => ARMY.kin(x.u) === ARMY.kin(q.u)), e = { id: i >= 0 ? l[i].id : uid(), at: Date.now(), f: W.f, ...q }; if (i >= 0) l.splice(i, 1); else if (l.length >= MAXDES) return toast('설계는 ' + MAXDES + '개까지 저장돼요. 안 쓰는 것을 지워 주세요.'); l.unshift(e); if (putDesigns(l)) { W.touched = false; keepBench(); toast(jq(nameOf(q), '을', '를') + ' 내 설계에 저장했어요.'); } else toast('이 브라우저에 저장하지 못했어요.'); }
  function intoArmy() {
    if (why()) return; const q = unitOf(), a = cur();
    if (W.at >= 0 && a.sq[W.at]) { const old = a.sq[W.at], t = { ...q, ord: old.ord }; a.sq[W.at] = t; const bad = ARMY.errors(a).filter(e => !/점 넘었/.test(e)); a.sq[W.at] = old; if (bad.length) return toast(bad[0]); edit(a => { a.sq[W.at] = t; }); toast('부대를 바꿨어요.'); }
    else if (!addSquad(q)) return; else toast(jq(nameOf(q), '을', '를') + ' 아미에 넣었어요.'); W.touched = false; keepBench(); unmark(); view = 'list'; go('build');
  }
  /* 내 설계와 견본 */
  function adopt(q) { const a = cur(), need = techOf([q]), add = {}; for (const t in need) { if (a.tech[t] === need[t]) continue; if (a.tech[t]) { toast('이 설계는 ' + PARTS[need[t]].name + ' 기술을 써요. 지금은 같은 기술에서 ' + josa(PARTS[a.tech[t]].name, '을', '를') + ' 골라 두었어요.'); return false; } add[t] = need[t]; } if (Object.keys(add).length + Object.keys(a.tech).length > IMPORT.max) { toast('들여올 수 있는 기술 자리가 없어요. ' + Object.values(add).map(p => PARTS[p].name).join(', ') + ' 기술이 필요해요.'); return false; } if (Object.keys(add).length) edit(a => Object.assign(a.tech, add)); return true; }
  let delSure = null;
  function libSheet() {
    const a = cur(), mine = designs().filter(d => d.f === a.f), P = BLUEPRINTS.filter(b => b.f === a.f);
    openSheet(hd('설계') + `<p class="mut" style="margin:2px 0 8px">누르면 작업실에서 뜯어볼 수 있고, ＋를 누르면 바로 아미에 들어가요.</p><h3>내 설계 ${mine.length}</h3><div class="rows" id="mi">${mine.length ? '' : '<p class="mut">아직 저장한 설계가 없어요. 작업실에서 저장하면 여기에 모여요.</p>'}</div><h3>견본 설계</h3><div class="rows" id="bp"></div>`);
    const put = (el, q, id) => { const u = def(q.u), d = document.createElement('div'); d.className = 'rowx'; const b = document.createElement('button'); b.className = 'in'; b.append(pic(q.u, lk(a, q))); const t = document.createElement('span'), te = Object.values(techOf([q])); t.className = 'tx'; t.innerHTML = `<b>${esc(nameOf(q))}</b> ${u.n > 1 ? '(' + u.n + ')' : ''}<em>${u.cost}점 <span>${TEXT.sizes[u.size]}</span></em><small>${esc(q.memo || brief(q))}</small>${te.length ? '<small class="tn">들여온 기술: ' + te.map(p => PARTS[p].name).join(', ') + '</small>' : ''}`; b.append(t); b.onclick = () => { if (adopt(q)) { closeSheet(); toShop({ ...q }, -1); } }; const p = document.createElement('button'); p.className = 'rnd pl'; p.textContent = '+'; p.setAttribute('aria-label', nameOf(q) + ' 아미에 넣기'); p.onclick = () => { if (adopt(q) && addSquad({ u: q.u, nm: q.nm, look: q.look })) toast(jq(nameOf(q), '을', '를') + ' 넣었어요.'); }; d.append(b);
      if (id) { const x = document.createElement('button'); x.className = 'rnd'; x.textContent = delSure === id ? '정말?' : '×'; x.style.fontSize = delSure === id ? '14px' : ''; x.setAttribute('aria-label', nameOf(q) + ' 설계 지우기'); x.onclick = () => { if (delSure !== id) { delSure = id; const y = sheet.scrollTop; libSheet(); sheet.scrollTop = y; return; } delSure = null; putDesigns(designs().filter(s => s.id !== id)); const y = sheet.scrollTop; libSheet(); sheet.scrollTop = y; }; d.append(x); } d.append(p); el.append(d); };
    mine.forEach(q => put(sheet.querySelector('#mi'), q, q.id)); P.forEach(q => put(sheet.querySelector('#bp'), q));
  }

  let X = null; // 구경방 { t: 과녁 종류, seed }
  const FIELD0 = 0, muster = (f, q, pts, d) => { const dd = BUILD.parse(q.u), e = BUILD.each(dd), mx = BUILD.size(dd).max; let m = Math.max(1, Math.min(60, Math.round(pts / e))); const sq = []; const per = Math.max(dd.n, Math.min(mx, Math.ceil(m / 6))); while (m > 0 && sq.length < 10) { const n = Math.min(per, m); m -= n; sq.push({ ...q, u: BUILD.keyOf({ ...dd, n }), ord: ARMY.ordOf(q.u) }); }
    let x = 0; const F = sq.map(s => SIM.form(s.u)), rows = [[]]; for (let i = 0; i < sq.length; i++) { if (x + F[i].hw * 2 > 130) { rows.push([]); x = 0; } rows[rows.length - 1].push(i); x += F[i].hw * 2 + 3; } let y = 176; for (const r of rows) { const w = r.reduce((s, i) => s + F[i].hw * 2 + 3, -3); let cx = 80 - w / 2; for (const i of r) { sq[i].x = cx + F[i].hw; cx += F[i].hw * 2 + 3; sq[i].y = y; } y += Math.max(...r.map(i => F[i].hh)) * 2 + 2; } return { f, d, name: nameOf(q), pm: -1, pa: -1, sq }; };
  /* ───────── 구경방 ───────── 만든 유닛이 움직이고 쏘고 맞물리는 모습만 본다. 승패도 승률도 없다 */
  const STRAW = [['straw', '서 있는 과녁'], ['strawgo', '다가오는 과녁'], ['strawfly', '떠 있는 과녁']];
  function showArms(t) {
    const a = cur(), q = unitOf(), u = def(q.u), A = muster(W.f, q, u.cost * (u.aid && u.n < 4 ? 2 : 1), a.d); A.pm = a.pm; A.pa = a.pa; const far = !u.sp ? Math.max(16, Math.min(60, u.rg - 14)) : 44, y = MAP.H - (Math.min(...A.sq.map(s => s.y)) - far);
    const sq = [[80, 0], [68, 3], [92, 3], [56, 8], [104, 8], [74, 15], [86, 15]].map(([x, d]) => ({ u: '%' + t + '.s.hum', nm: TEXT.tokens[t], ord: 'adv', x, y: y + d })); return [A, { f: 'hum', d: detsOf('hum')[0], name: TEXT.tokens[t], pm: -1, pa: -1, sq }];
  }
  function showcase() { if (why()) return; X = { t: X ? X.t : 'straw', seed: (Math.random() * 1e9) | 0 }; go('trial'); mark(); }
  function fightView(arms, me, seed, field, first, done) {
    const SP = [.5, 1, 2, 4]; app.innerHTML = `<div class="fight"><div class="hud"><div class="names"><span style="color:var(--me)">${esc(arms[0].name)}</span><b class="clock">0초</b><span style="color:var(--foe)">${esc(arms[1].name)}</span></div><div class="tug"><div><i></i></div><div><i></i></div></div><div class="now" aria-hidden="true"><span></span><span></span></div></div><div class="stage"><div class="call"></div><div class="info" hidden></div><canvas class="mini" aria-hidden="true"></canvas><button class="follow" hidden>싸움 따라가기</button></div><div class="ctl"><button id="ps">멈춤</button><div class="seg">${SP.map(s => `<button data-s="${s}" class="${speed === s ? 'on' : ''}">×${s}</button>`).join('')}</div><button id="sk">결과</button></div></div>`;
    let ps = false; live = BATTLE.start(app.querySelector('.fight'), arms, me, seed, field, first, R => { live = null; done(R); }); live.speed(speed); app.querySelector('#ps').onclick = e => { ps = !ps; live.pause(ps); e.target.textContent = ps ? '계속' : '멈춤'; }; app.querySelector('#sk').onclick = () => live && live.skip(); app.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { speed = +b.dataset.s; live.speed(speed); app.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b)); });
  }
  let speed = 1;
  function trial() {
    if (!W || !X || why()) return go('build'); const $ = i => app.querySelector('#' + i), SP = [.5, 1, 2], arms = showArms(X.t), C = BUILD.combos(def(BUILD.keyOf(W.d)).design); let ps = false;
    app.innerHTML = `<div class="fight view"><div class="hud"><div class="names"><span style="color:var(--me)">${esc(arms[0].name)}</span><span class="mut">구경방</span></div><div hidden><div class="tug"><i></i><i></i></div><b class="clock"></b><div class="now"><span></span><span></span></div></div><div class="cbs">${C.length ? C.map(c => `<p><b>${TEXT.combos[c][0]}</b> ${TEXT.combos[c][1]}</p>`).join('') : '<p class="mut">맞물린 효과는 아직 없어요. 움직임과 무기를 구경해 보세요.</p>'}</div></div><div class="stage"><div class="call"></div><div class="info" hidden></div><canvas class="mini" aria-hidden="true" hidden></canvas><button class="follow" hidden>유닛 따라가기</button></div><div class="ctl"><div class="seg">${STRAW.map(([k, n]) => `<button data-w="${k}" class="${X.t === k ? 'on' : ''}">${n}</button>`).join('')}</div></div><div class="ctl"><button id="ps">멈춤</button><button id="sd">쓰러뜨려 보기</button><div class="seg">${SP.map(s => `<button data-s="${s}" class="${s === 1 ? 'on' : ''}">×${s}</button>`).join('')}</div></div><div class="ctl"><button id="ws" class="go grow">작업실로</button></div></div>`;
    live = BATTLE.start(app.querySelector('.fight'), arms, 0, X.seed, FIELD0, -1, () => { }, true);
    $('ps').onclick = e => { ps = !ps; live.pause(ps); e.target.textContent = ps ? '계속' : '멈춤'; }; $('sd').onclick = () => live.S.fell(0); $('ws').onclick = () => go('shop'); app.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { live.speed(+b.dataset.s); app.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b)); }); app.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { X.t = b.dataset.w; go('trial'); });
  }
  /* 부품마다 한 일. L: 부대 기록 여러 개를 합쳐서 보여 준다 */
  function byTable(L) {
    const S = {}, ids = new Set(); for (const l of L) { for (const p of def(l.u).design.parts) ids.add(p.p); for (const k in l.by) { const o = S[k] || (S[k] = { d: 0, k: 0, h: 0, x: 0, c: 0 }); for (const z in o) o[z] += l.by[k][z]; } } for (const p of ids) if (!S[p]) S[p] = null; const val = o => o ? o.d + o.h + o.x + o.c * 25 : -1, f = BUILD.fac(def(L[0].u).design), mx = Math.max(1, ...Object.values(S).map(val)), nm = k => PARTS[k] ? PARTS[k].name : TEXT.tokens[k] || k;
    return Object.keys(S).sort((a, b) => val(S[b]) - val(S[a])).map(k => { const o = S[k], t = []; if (o) { if (o.d >= 1) t.push('피해 ' + Math.round(o.d)); if (o.k >= 1) t.push(Math.round(o.k) + '점 잡음'); if (o.x >= 1) t.push('막음 ' + Math.round(o.x)); if (o.h >= 1) t.push('회복 ' + Math.round(o.h)); if (o.c >= .5) t.push('묶음 ' + num(o.c) + '초'); } const pas = PARTS[k] && (PARTS[k].k === 'link' || PARTS[k].k === 'leg' || ['aura', 'stim', 'scope', 'hp', 'hide'].some(b => PARTS[k].fx[b])); return `<div class="bl"><span class="ico" data-ic="${esc(k)}" data-f="${f}"></span><div><div class="t"><b>${esc(nm(k))}</b><span>${t.join(', ') || (pas ? '숫자로 안 잡히는 도움' : '한 일이 없음')}</span></div><div class="bar"><i style="width:${o ? Math.max(1, (o.d) / mx * 100) : 0}%"></i><i style="width:${o ? (o.x + o.h) / mx * 100 : 0}%;background:#7fe08a"></i><i style="width:${o ? o.c * 25 / mx * 100 : 0}%;background:#c9c2ff"></i></div></div></div>`; }).join('') + '<p class="mut lg"><i style="background:var(--me)"></i>피해 <i style="background:#7fe08a"></i>막음과 회복 <i style="background:#c9c2ff"></i>묶음</p>';
  }
  const icons = root => root.querySelectorAll('[data-ic]').forEach(e => { if (!e.firstChild && PARTS[e.dataset.ic]) e.append(partPic(e.dataset.ic, e.dataset.f, 36)); });

  function paint() {
    const a = cur();
    openSheet(hd('아미 색칠') + `<div class="stand" style="width:100%;height:110px;display:flex;justify-content:center;align-items:flex-end" id="line"></div><h3>몸 색</h3>${sw('pm', a.pm)}<h3>장식 색</h3>${sw('pa', a.pa)}<p class="mut" style="margin-top:10px">고른 색을 한 번 더 누르면 종족 기본색으로 돌아가요. 따로 칠한 유닛은 그대로예요.</p>`);
    const L = sheet.querySelector('#line'); { const l = a.sq.length ? a.sq.map(q => q.u) : poolOf(a.f).map(q => q.u); [...new Set(l)].slice(0, 4).forEach(k => { const c = mini(k, BATTLE.lookOf(a, {}), 80, 90); c.style.margin = '0 2px 6px'; L.append(c); }); }
    for (const k of ['pm', 'pa']) sheet.querySelectorAll('[data-' + k + ']').forEach(b => b.onclick = () => { edit(a => { const v = +b.dataset[k]; a[k] = a[k] === v ? -1 : v; }); paint(); if (scr === 'build') redo(); });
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
    <h3>코드로 가져오기</h3><div class="code" style="background:var(--pan2)"><textarea class="txt" id="ic" placeholder="LAB1 로 시작하는 글" aria-label="아미 코드" spellcheck="false">${esc(inText)}</textarea><p class="bad" role="alert">${esc(inErr)}</p><button id="ig" class="quiet">저장함에 넣기</button></div>
    <h3>빈 아미로 시작하기</h3><div class="chips">${FK.map(f => `<button data-f="${f}">${FACTIONS[f].name}</button>`).join('')}</div>`);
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
  }
  function card(a, on) {
    const b = document.createElement('button'); b.className = 'foe' + (on ? ' on' : ''); const te = Object.values(a.tech || {});
    b.innerHTML = `<span class="stand"></span><span><b>${esc(a.name)}</b><small>${FACTIONS[a.f].name}, ${armyCost(a)}점, ${DETS[a.d].name}${te.length ? ', ' + te.map(p => PARTS[p].name).join(', ') : ''}</small>${a.memo ? `<small>${esc(a.memo)}</small>` : ''}</span>`;
    const st = b.firstChild, seen = new Set(), top = a.sq.slice().sort((x, y) => squadCost(y) - squadCost(x)).filter(q => !seen.has(ARMY.kin(q.u)) && seen.add(ARMY.kin(q.u))).slice(0, 3); for (const q of [top[1], top[0], top[2]]) if (q) st.append(mini(q.u, lk(a, q), 46, 60)); return b;
  }

  /* 전장 보기와 고르기 */
  function fields() {
    openSheet(hd('전장') + '<p class="mut" style="margin:2px 0 10px">노란 쪽이 내 배치구역이에요. 두 진영의 지형은 언제나 똑같아요.</p><div class="opts maps"></div><h3>지형</h3>' + Object.values(TEXT.ground).map(g => `<p class="mut" style="margin-bottom:4px"><b style="color:var(--ink)">${g.name}</b> ${g.desc}</p>`).join('') + '<p class="mut">비행 유닛은 지형의 영향을 받지 않아요.</p>');
    const L = sheet.querySelector('.maps'), row = (i, t, d) => { const b = document.createElement('button'); b.className = fsel === i ? 'on' : ''; if (i === null) { const q = document.createElement('span'); q.className = 'q'; q.textContent = '?'; b.append(q); } else b.append(FIELD.thumb(i, 58)); const s = document.createElement('span'); s.innerHTML = '<b>' + t + '</b><small>' + d + '</small>'; b.append(s); b.onclick = () => { fsel = i; closeSheet(); render(); }; L.append(b); };
    row(null, '무작위', '게임을 시작할 때마다 여섯 가운데 하나가 나와요.'); FIELDS.forEach((m, i) => row(i, m.name, m.desc));
  }
  /* ───────── 상대 ───────── */
  let codeText = '', codeErr = ''; 
  /* 견본 상대: 견본 설계로 그때그때 채운다. 같은 번호면 늘 같은 목록이 나온다 */
  const PRE = PRESETS.map(() => null), pre = i => { if (!PRE[i]) { const p = PRESETS[i], a = blank(p.f); Object.assign(a, { name: p.name, d: p.d, pm: p.pm ?? -1, pa: p.pa ?? -1 }); const B_ = BLUEPRINTS.filter(b => p.use.includes(b.nm)).map(b => ({ u: b.u, nm: b.nm })); a.tech = techOf(B_); for (const b of B_) { a.sq.push({ ...b, ord: ARMY.ordOf(b.u) }); if (ARMY.errors(a).length) a.sq.pop(); } for (let z = 0; z < 6 && armyCost(a) < LIMIT - 10; z++) ARMY.fill(a, z < 3 ? B_ : B_.concat(BLUEPRINTS.filter(b => b.f === p.f && !BUILD.wrong(BUILD.parse(b.u), a.tech)).map(b => ({ u: b.u, nm: b.nm }))), SIM.rng(77 + i + z * 31)); if (p.ord) a.sq.forEach((q, j) => { if (p.ord[q.nm]) q.ord = p.ord[q.nm]; }); a.memo = p.memo; a.src = 'p' + i; PRE[i] = a; } return cl(PRE[i]); };
  /* 무작위 상대: 갓 조립한 설계와 견본을 섞는다 */
  function wild() { const f = FK[Math.floor(Math.random() * FK.length)], a = blank(f), R = Math.random, T_ = TKS.filter(t => TECHS[t] !== f).sort(() => R() - .5).slice(0, IMPORT.max); for (const t of T_) { const c = PKS.filter(p => PARTS[p].f === f && PARTS[p].x === t); a.tech[t] = c[Math.floor(R() * c.length)]; } a.name = '무작위 ' + FACTIONS[f].name; a.pm = Math.floor(R() * 14); a.d = detsOf(f)[Math.floor(R() * 3)];
    const A = PRESETS[0], P = poolOf(f).filter(p => !BUILD.wrong(BUILD.parse(p.u), a.tech)).sort(() => R() - .5).slice(0, 4); for (let i = 0; i < 26; i++) { const d = BUILD.random(f, R, null, a.tech); if (d) P.push({ u: BUILD.keyOf(d) }); } // 갓 조립한 것은 짧게 싸워 보고 쓸 만한 것만 남긴다
    const good = P.slice(0, 4), foeP = DUMMIES.slice(0, 4); const rate = P.slice(4).map(q => { let s = 0; for (let j = 0; j < foeP.length; j++) { const X_ = [muster(f, q, 240, a.d), muster(BUILD.fac(BUILD.parse(foeP[j].u)), foeP[j], 240, detsOf(BUILD.fac(BUILD.parse(foeP[j].u)))[0])], r = SIM.run(X_, 7 + j, 0, -1); s += r.left[0] / r.pts0[0] - r.left[1] / r.pts0[1]; } return [q, s]; }).sort((x, y) => y[1] - x[1]).slice(0, 6).map(x => x[0]); ARMY.fill(a, good.concat(rate, rate), R); a.src = 'rnd'; return a; }
  function foes() {
    const a = cur(), others = saves().filter(s => s.id !== D.from && !ARMY.errors(s.a).length); if (!foe) foe = pre(0); app.innerHTML = `<div class="wrap"><div class="top"><h1 style="font-size:30px">상대와 전장</h1><button class="quiet" id="bk">편성으로</button></div>
    <button class="fbar" id="fld"><span id="th"></span><span><small>전장</small><b>${fsel === null ? '무작위' : FIELDS[fsel].name}</b><small>${fsel === null ? '시작할 때 여섯 가운데 하나가 나와요.' : FIELDS[fsel].desc}</small></span></button>
    <h2>연습 상대</h2><div class="foes" id="pre"></div>${others.length ? '<h2>내 저장함</h2><div class="foes" id="own"></div>' : ''}
    <h2>다른 사람의 아미</h2><div class="code"><p>아미 코드를 받으면 그 사람의 목록과 겨뤄 볼 수 있어요. 상대 쪽 배치는 컴퓨터가 해요.</p><button id="cpc">내 아미 코드 복사</button><label for="cd" class="mut">상대에게 받은 코드</label><textarea class="txt" id="cd" placeholder="LAB1 로 시작하는 글" spellcheck="false">${esc(codeText)}</textarea><p class="bad" id="ce" role="alert">${esc(codeErr)}</p><button id="rd" class="go">상대 불러오기</button><div id="got"></div></div></div>
    <div class="dock"><div><button class="quiet" id="bk2">편성 고치기</button><button class="go grow" id="st" ${ARMY.errors(a).length ? 'disabled' : ''}>${esc(josa(foe.name, '과', '와'))} 게임 시작</button></div></div>`;
    const $ = i => app.querySelector('#' + i), keep = () => { const y = scrollY; codeText = $('cd').value; foes(); scrollTo(0, y); };
    if (fsel === null) $('th').innerHTML = '<span class="q">?</span>'; else $('th').append(FIELD.thumb(fsel, 44)); $('fld').onclick = fields; $('bk2').onclick = () => go('build'); $('bk').onclick = () => go('build'); $('cd').oninput = e => { codeText = e.target.value; };
    $('cpc').onclick = () => copyCode(a);
    $('rd').onclick = () => { codeErr = ''; try { foe = decode($('cd').value); foe.src = 'code'; } catch (e) { codeErr = e; } keep(); };
    if (foe.src === 'code') { $('got').append(card(foe, true), peek(foe)); }
    PRESETS.forEach((_, i) => { const p = pre(i), on = foe && foe.src === 'p' + i, b = card(p, on); b.onclick = () => { foe = pre(i); keep(); }; $('pre').append(b); if (on) $('pre').append(peek(p)); });
    const rb = document.createElement('button'); rb.className = 'quiet'; rb.textContent = '무작위 상대 뽑기'; rb.onclick = () => { foe = wild(); keep(); }; $('pre').append(rb); if (foe && foe.src === 'rnd') $('pre').append(card(foe, true), peek(foe));
    if ($('own')) others.forEach(s => { const on = foe && foe.src === 'o' + s.id, b = card(s.a, on); b.onclick = () => { foe = cl(s.a); foe.src = 'o' + s.id; keep(); }; $('own').append(b); if (on) $('own').append(peek(s.a)); });
    $('st').onclick = () => begin();
  }
  function copyCode(a) { const c = encode(a), ok = () => toast('‘' + a.name + '’ 코드를 복사했어요.'), no = () => codeBox(c); try { navigator.clipboard.writeText(c).then(ok, no); } catch (e) { no(); } }
  function codeBox(c, why) { openSheet(hd('내 아미 코드') + `<p class="mut" style="margin:4px 0 8px">${esc(why || '자동 복사가 막혀 있어요. 아래 글을 길게 눌러 복사해 주세요.')}</p><textarea class="txt" id="cx" readonly style="min-height:140px">${esc(c)}</textarea>`); const t = sheet.querySelector('#cx'); t.focus(); t.select(); }
  /* 상대 목록 */
  function peek(a) {
    const d = document.createElement('div'); d.className = 'peek'; a.sq.length; for (const q of a.sq.slice().sort((x, y) => squadCost(y) - squadCost(x))) { const s = document.createElement('span'); s.append(mini(q.u, lk(a, q), 64, 44)); const t = document.createElement('small'); t.textContent = nameOf(q); s.append(t); d.append(s); }
    return d;
  }

  /* ───────── 한 판: 동전, 배치 ───────── */
  const forGame = a => { const c = cl(a); return { f: c.f, d: c.d, name: c.name, pm: c.pm, pa: c.pa, tech: c.tech, sq: c.sq.map(q => { delete q.x; delete q.y; return q; }) }; };
  /* 새 판. field 를 주면 그 전장, 아니면 고른 전장이나 무작위 */
  function begin(field) { if (ARMY.errors(cur()).length) return go('build'); M = { arms: [forGame(cur()), forGame(foe)], field: field ?? fsel ?? Math.floor(Math.random() * FIELDS.length), first: 0 }; go('match'); }
  function match() {
    app.innerHTML = `<div class="fight dep"><div class="hud"><div class="names"><span style="color:var(--me)">${esc(M.arms[0].name)}</span><button class="quiet out" id="out">나가기</button><span style="color:var(--foe)">${esc(M.arms[1].name)}</span></div><div class="now"><span class="cnt0"></span><span class="cnt1"></span></div></div><div class="stage"></div><p class="dmsg" role="status">${FIELDS[M.field].name}. ${FIELDS[M.field].desc}</p><div class="tray"></div><div class="dinfo"></div><div class="ctl dbar"></div></div>`;
    const root = app.querySelector('.fight'), stage = root.querySelector('.stage'); app.querySelector('#out').onclick = () => go(R ? 'home' : 'build');
    const bg = BATTLE.ground(M.field, 3); bg.className = 'bg'; stage.append(bg);
    DEPLOY.toss(stage, M.arms[1].name, esc, f => { M.first = f; bg.remove(); live = DEPLOY.start(root, M, { esc, mini, icon: ic, name: nameOf, josa, brief }, () => { live = null; M.seed = SIM.hash(Math.random() + ''); go('fight'); }); });
  }

  function fight() { if (R) return runFight(); fightView(M.arms, 0, M.seed, M.field, M.first, R => { lastRes = { S: R, me: 0, arms: M.arms, field: M.field, first: M.first }; go('result'); }); }

  /* ───────── 결과 ───────── */
  const pc = x => Math.round(x * 100) + '%';
  const helper = l => { return !!def(l.u).aid; };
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
    if (em.b > .28 && em.b > ef.b + .06) push(1.2 + (em.b - ef.b) * 5, false, '공격의 ' + pc(em.b) + '가 튕겨 나갔어요', '상대 공격은 ' + pc(ef.b) + '만 튕겼어요. 관통이 높은 무기나 방어를 깎는 부품이 부족했어요.');
    if (ef.b > .28 && ef.b > em.b + .06) push(1.2 + (ef.b - em.b) * 5, true, '우리 방어가 상대 공격의 ' + pc(ef.b) + '를 막았어요', '우리 공격은 ' + pc(em.b) + '만 튕겼어요.');
    if (em.o > .24 && em.o > ef.o + .06) push(1 + (em.o - ef.o) * 5, false, '피해의 ' + pc(em.o) + '가 남아돌았어요', '이미 쓰러질 적에게 너무 큰 한 발을 썼어요. 작은 적이 많을 땐 폭발이나 연사가 나아요.');
    if (ef.o > .24 && ef.o > em.o + .06) push(1 + (ef.o - em.o) * 5, true, '상대 피해의 ' + pc(ef.o) + '가 남아돌았어요', '상대의 큰 한 발을 작은 유닛이 대신 받아 줬어요.');
    const best = L => L.filter(l => l.kill > 60).sort((x, y) => y.kill / y.cost - x.kill / x.cost)[0], bm = best(M), bf = best(F);
    if (bm && bm.kill / bm.cost > 1.1) push(.55 + bm.kill / bm.cost * .4, true, '‘' + nm(bm) + '’의 활약이 컸어요', bm.cost + '점으로 적 ' + Math.round(bm.kill) + '점어치를 잡았어요.');
    if (bf && bf.kill / bf.cost > 1.1) push(.55 + bf.kill / bf.cost * .4, false, '상대 ' + jq(nm(bf), '을', '를') + ' 못 막았어요', bf.cost + '점짜리가 우리 ' + Math.round(bf.kill) + '점어치를 잡았어요.' + (bf.dead === null ? ' 끝까지 살아 있었어요.' : ''));
    const idle = M.filter(l => !helper(l) && !def(l.u).hide && (l.first === null || l.first > Math.max(9, T * .45))); if (idle.length) { const c = sum(idle, 'cost'); push(.6 + c / 260, false, c + '점어치가 늦게 싸웠어요', (idle.length > 1 ? '‘' + nm(idle[0]) + '’ 등 ' + idle.length + '개 부대는 ' : jq(nm(idle[0]), '은 ', '는 ')) + (idle[0].first === null ? '피해를 한 번도 못 줬어요.' : Math.round(idle[0].first) + '초가 되어서야 첫 피해를 줬어요.') + ' 더 앞에 두거나 지침을 바꿔 보세요.'); }
    const early = M.filter(l => l.dead !== null && l.dead < T * .4 && l.kill < l.cost * .35); if (early.length) push(.7 + sum(early, 'cost') / 300, false, early.length > 1 ? early.length + '개 부대가 초반에 값없이 전멸했어요' : '‘' + nm(early[0]) + '’ 부대가 ' + Math.round(early[0].dead) + '초 만에 전멸했어요', '합쳐서 ' + sum(early, 'cost') + '점을 잃고 ' + Math.round(sum(early, 'kill')) + '점어치만 잡았어요. 앞줄이 먼저 맞도록 자리를 바꿔 보세요.');
    const hm = sum(M, 'heal') + R.regen[me], hf = sum(F, 'heal') + R.regen[1 - me]; if (hf > em.d * .22) push(.7 + hf / em.d, false, '상대가 피해의 ' + pc(hf / em.d) + '를 되돌렸어요', '재생, 치료, 보호막 때문이에요. 피해를 한 곳에 몰아 빨리 끝내야 해요.'); if (hm > ef.d * .22) push(.7 + hm / ef.d, true, '받은 피해의 ' + pc(hm / ef.d) + '를 되돌렸어요', '재생, 치료, 보호막이 버텨 줬어요.');
    const cc = R.ccIn[me] / R.pts0[me], cf = R.ccIn[1 - me] / R.pts0[1 - me]; if (cc > 1.2 && cc > cf) push(.6 + cc * .25, false, '기절과 속박에 오래 묶였어요', '아미 전체로 평균 ' + cc.toFixed(1) + '초를 못 움직였어요. 비싼 유닛 하나에 몰수록 더 아파요.'); if (cf > 1.2 && cf > cc) push(.6 + cf * .25, true, '기절과 속박이 잘 먹혔어요', '상대 아미가 평균 ' + cf.toFixed(1) + '초 동안 못 움직였어요.');
    out.sort((a, b) => b.w - a.w); const main = out.filter(o => o.good === won), sub = out.filter(o => o.good !== won); const pick = [...main.slice(0, 2), ...sub.slice(0, 1)]; if (pick.length < 3) for (const o of out) if (!pick.includes(o) && pick.length < 3) pick.push(o); return pick;
  }
  function result() {
    const { S: R_, me } = lastRes, foe = lastRes.arms[1], won = R_.win === me, draw = R_.win < 0, left = R_.left.map((p, i) => p / R_.pts0[i]), why = explain(R_, me);
    app.innerHTML = `<div class="wrap"><div class="res ${draw ? 'd' : won ? 'w' : 'l'}"><h1>${draw ? '무승부' : won ? '승리' : '패배'}</h1><p>${FIELDS[lastRes.field].name}에서 ${esc(foe.name)} 상대로 ${Math.round(R_.t)}초, ${lastRes.first ? TEXT.match.second : TEXT.match.first}. 내 전력 ${pc(left[me])}, 상대 ${pc(left[1 - me])} 남음</p></div>
    <h2 id="why2">${draw ? '무엇이 갈랐나' : won ? '이긴 까닭' : '진 까닭'}</h2><ul class="why">${turnText(R_, me)}${why.map(w => `<li class="${w.good ? 'up' : 'dn'}"><b>${esc(w.t)}</b>${esc(w.d)}</li>`).join('') || '<li>전력이 비슷하게 닳다가 끝에서 갈렸어요.</li>'}</ul>
    <h2>전력이 줄어든 흐름</h2><p class="mut">밝은 띠가 승부처예요.</p><svg class="chart" role="img" aria-label="시간에 따른 양쪽 전력"></svg>
    <h2>부대별 성과</h2><div class="seg" style="margin-bottom:12px"><button class="on" id="s0">내 아미</button><button id="s1">${esc(foe.name)}</button></div><p class="mut" style="margin-bottom:10px">막대는 부대가 잡은 적의 점수예요. 흰 선이 그 부대의 값이라, 선을 넘으면 제값을 한 거예요.</p><div class="con"></div></div>
    ${R ? '<div class="dock"><div><button class="go grow" id="nx">다음</button></div></div>' : '<div class="dock"><div><button class="quiet" id="fx">편성 고치기</button><button class="go grow" id="nx">새로 배치해서 다시</button></div></div>'}`; if (R) { const w = app.querySelector('.wrap'); w.firstElementChild.replaceWith(runHead(lastRes.F)); if (lastRes.F.end === 'back') w.querySelector('#why2').textContent = '무엇이 힘들었나'; if (R_.sq.flat().some(l => l.shot)) w.querySelector('#why2').insertAdjacentHTML('beforebegin', '<h2>운</h2>' + luck(R_)); }
    const $ = i => app.querySelector('#' + i), sv = app.querySelector('.chart');
    const chart = () => { const w = sv.clientWidth, h = 150, X = t => 8 + t / R_.t * (w - 16), Y = v => 14 + (1 - v) * (h - 36), ln = s => R_.tl.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1 + s] / R_.pts0[s]).toFixed(1)).join(''); const st = 'M' + X(0) + ' ' + Y(1); const mk = ''; const tp = turning(R_, me); sv.innerHTML = `${tp ? `<rect x="${X(tp.t0)}" y="8" width="${Math.max(0, X(tp.t1) - X(tp.t0))}" height="${h - 30}" fill="#fff6e4" opacity=".16"/>` : ''}<path d="M8 ${h - 22}H${w - 8}" stroke="#3a8580"/><path d="${st}${ln(1 - me).replace('M', 'L')}" fill="none" stroke="#ff7d66" stroke-width="3" stroke-linejoin="round"/><path d="${st}${ln(me).replace('M', 'L')}" fill="none" stroke="#ffd054" stroke-width="3" stroke-linejoin="round"/>${mk}<text x="8" y="${h - 5}">0초</text><text x="${w - 8}" y="${h - 5}" text-anchor="end">${Math.round(R_.t)}초</text><text x="${w / 2}" y="${h - 5}" text-anchor="middle">노랑 나, 주황 상대</text>`; }; reflow = chart; chart();
    const con = s => { const el = app.querySelector('.con'), L = R_.sq[s].slice().sort((x, y) => y.kill / y.cost - x.kill / x.cost), mx = Math.max(...R_.sq[0].concat(R_.sq[1]).map(l => Math.max(l.kill, l.cost))); el.className = 'con' + (s === me ? '' : ' foeS'); el.innerHTML = L.map((l, i) => `<div class="sqr"><span class="m"></span><div><div class="t"><b>${esc(nameOf(l.q))}</b><span>${l.heal > 20 ? '회복 ' + Math.round(l.heal) + ', ' : ''}${l.back ? l.back + '기 되살림, ' : ''}${l.made ? l.made + '기 불러냄, ' : ''}${Math.round(l.kill)}점 잡음${l.dead === null ? '' : ', ' + Math.round(l.dead) + '초 전멸'}</span></div><div class="bar" style="position:relative;overflow:visible"><i style="width:${l.kill / mx * 100}%"></i><span style="position:absolute;top:-3px;bottom:-3px;width:3px;background:#fff;left:${l.cost / mx * 100}%"></span></div></div><details data-l="${i}"><summary>부품별 활약</summary></details></div>`).join(''); [...el.querySelectorAll('.m')].forEach((m, i) => m.append(mini(L[i].u, lk(lastRes.arms[s], L[i].q, L[i].q.ids && L[i].q.ids.length === 1 ? L[i].q.ids[0] : null), 44, 46))); el.querySelectorAll('details').forEach(d => d.ontoggle = () => { if (d.open && !d.querySelector('.by')) { const b = document.createElement('div'); b.className = 'by'; b.innerHTML = byTable([L[+d.dataset.l]]) + (s === me ? '<button class="quiet fixit">작업실에서 고치기</button>' : ''); d.append(b); icons(b); const x = b.querySelector('.fixit'); if (x) x.onclick = () => { const q = L[+d.dataset.l].q, i = cur().sq.findIndex(z => z.u === q.u); toShop(q, i); }; } }); };
    con(me); $('s0').onclick = () => { con(me); $('s0').className = 'on'; $('s1').className = ''; }; $('s1').onclick = () => { con(1 - me); $('s1').className = 'on'; $('s0').className = ''; };
    if (R) $('nx').onclick = () => go(where()); else { $('fx').onclick = () => go('build'); $('nx').onclick = () => begin(lastRes.field); }
  }

  /* ═════════ 원정 ═════════ 규칙은 run.js, 글은 story.js. R 이 지금 원정이다. 저장: mylab.run 진행 중인 원정, mylab.hall 지난 원정 */
  const K_RUN = 'mylab.run', K_HALL = 'mylab.hall', won = n => n.toLocaleString('ko'); let runOk = true;
  const saveRun = () => { if (R) runOk = write(K_RUN, R); }, syncRun = () => { D = { a: { f: R.f, name: R.nm, pm: R.pm, pa: R.pa, d: R.d, tech: R.tech, sq: [] }, from: null }; };
  function loadRun() { try { const r = read(K_RUN); if (!r || r.v !== 2 || !own(FACTIONS, r.f) || !own(DETS, r.d) || !Array.isArray(r.sp) || !Array.isArray(r.men)) return null; for (const s of r.sp.concat(r.foe.sp)) if (!BUILD.def(s.u)) return null; for (const m of r.men.concat(r.foe.men)) if (!/^[a-z]*$/.test(m.en) || [...m.en].some(c => !own(STORY.enh, c))) return null; for (const m of r.men) if (!RUN.sp(r, m.sp)) return null; for (const s of r.sp) if (s.look) s.look = lookIn(s.look); for (const m of r.men) { if (m.look) { m.look = decoIn(m.look); if (!m.look) delete m.look; } m.nm = str(m.nm); } if (r.fight) for (const a of r.fight.arms) for (const q of a.sq) for (const k of [q.u, ...(q.ks || [])]) if (!BUILD.def(k)) return null; return r; } catch (e) { return null; } }
  const hall = () => { const x = read(K_HALL), o = []; if (x && Array.isArray(x.list)) for (const h of x.list.slice(0, 20)) try { if (!own(FACTIONS, h.f) || !Array.isArray(h.sp) || !Array.isArray(h.men)) throw 0; h.sp = h.sp.filter(s => BUILD.def(s.u)); h.men = h.men.filter(s => BUILD.def(s.u)); for (const m of h.men) m.look = decoIn(m.look); o.push(h); } catch (e) { } return o; };
  const mlk = (m, s) => rlk({ ...(s || RUN.sp(R, m.sp)).look && { look: (s || RUN.sp(R, m.sp)).look }, ...(m.look ? { lk: { 0: m.look } } : {}) }, 0);
  const rlk = (s, id) => lk({ pm: R.pm, pa: R.pa }, s || {}, id), flk = s => lk({ pm: R.foe.pm, pa: R.foe.pa }, s || {});
  const CH = n => { let s = ''; for (let i = 0; i < n; i++) s += `<path d="M2 ${12 - i * 4}l5-3.500 5 3.500"/>`; return s; };
  const badge = m => `<span class="rk" aria-label="${esc(RUN.title(m))}">${m.s ? `<svg viewBox="0 0 14 14">${CH(Math.min(3, m.s))}</svg>` : ''}${m.hero ? '<svg class="st" viewBox="0 0 14 14"><path d="M7 1l1.800 3.900 4.200.5-3.100 2.900.8 4.200L7 10.400 3.300 12.500l.8-4.200L1 5.400l4.200-.5z"/></svg>' : ''}</span>`;
  const flag = '<svg class="wl" viewBox="0 0 14 14" role="img" aria-label="워로드"><path d="M3 13V1M3 1.500h8L8.500 4.500 11 7.500H3"/></svg>';

  /* ── 처음 화면 ── */
  /* 폰 브라우저가 PC 버전으로 열면 화면이 통째로 줄어든다. 그때만 알려 준다 */
  const pcNote = () => matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 600 && innerWidth > screen.width * 1.4 ? `<p class="pcnote">${TEXT.pcNote}</p>` : '';
  let wide = innerWidth, reflow = null; addEventListener('resize', () => { if (innerWidth === wide || innerWidth < 120) return; wide = innerWidth; if (scr === 'shop') shopDraw(); else if (scr === 'result' && reflow) reflow(); });
  function start() {
    const H = hall(); app.innerHTML = `<div class="wrap">${pcNote()}<h1 class="tt">${esc(TEXT.title)}</h1><p class="mut" style="margin:4px 0 14px">종을 만들고, 그 종으로 아미를 채워 싸우고, 살아 돌아온 녀석을 키워요. 전멸하면 원정이 끝나요.</p>
    ${R ? `<button class="cont" id="cont"><span class="stand"></span><span><b>${esc(R.nm)}</b><small>${R.phase === 'over' ? '끝난 원정이에요. 기록을 볼 수 있어요.' : won(RUN.stage(R)) + '점 싸움, ' + R.win + '번 이김, ' + R.men.length + '기'}</small><em>${R.phase === 'over' ? '기록 보기' : '이어하기'}</em></span></button>` : ''}
    <h2>새 원정</h2><div class="races"></div>${H.length ? '<h2>지난 원정</h2><div class="opts" id="hl"></div>' : ''}<p class="mut" style="margin-top:18px">처음 만든 판은 <a href="../">나만의 아미</a>에 그대로 있어요. 저장도 따로예요.</p></div>`;
    if (R) { const s = R.sp[0], b = app.querySelector('#cont'); b.firstChild.append(s ? mini(s.u, rlk(s), 100, 80) : face(R.f, 90)); b.onclick = () => { syncRun(); go(where()); }; }
    for (const f of FK) { const b = document.createElement('button'); b.innerHTML = `<span class="stand"></span><span><b>${FACTIONS[f].name}</b><small>${FACTIONS[f].trait}: ${FACTIONS[f].desc}</small><small>${FACTIONS[f].joints}</small></span>`; b.firstChild.append(face(f, 104)); b.dataset.f = f; b.onclick = () => newRun(f); app.querySelector('.races').append(b); }
    H.forEach((h, i) => { const b = document.createElement('button'); b.innerHTML = `<b>${esc(h.nm)}</b><small>${FACTIONS[h.f].name}, ${h.win}번 이김, ${won(h.lim)}점까지</small>`; b.onclick = () => album(h); app.querySelector('#hl').append(b); });
  }
  const where = () => !R ? 'start' : R.fight ? 'fight' : { first: 'home', event: 'event', over: 'over' }[R.phase] || 'home';
  /* 새 원정: 지난 원정의 종에게서 부품 하나를 물려받을 수 있다 */
  function newRun(f) {
    const H = hall().filter(h => h.f === f).flatMap(h => h.sp).map(s => { const c = Object.entries(s.rec.by).sort((a, b) => b[1] - a[1]).map(x => x[0]).concat(BUILD.parse(s.u).parts.map(q => q.p)).filter(p => own(PARTS, p) && PARTS[p].f === f && !PARTS[p].x && !STARTER[f].parts.includes(p)); return c.length ? { nm: s.nm, p: c[0], u: s.u, look: s.look, pm: s.pm, pa: s.pa } : null; }).filter(Boolean).slice(0, 4), live = R && R.phase !== 'over';
    if (!live && !H.length) return begin_(f);
    openSheet(hd('새 원정') + (live ? `<p style="margin:4px 0 12px">지금 하던 원정(${esc(R.nm)}, ${R.win}번 이김)은 지난 원정으로 넘어가요.</p>` : '') + (H.length ? '<p class="mut" style="margin-bottom:10px">지난 원정의 종에게서 부품 하나를 물려받아 시작할 수 있어요.</p>' : '') + `<div class="opts" id="hr"></div><button class="go" id="no" style="width:100%;margin-top:12px">${H.length ? '빈손으로 시작' : '새로 시작'}</button>`);
    for (const h of H) { const b = document.createElement('button'); b.className = 'cand'; b.innerHTML = `<span class="stand"></span><span><b>${esc(PARTS[h.p].name)}</b><small>${esc(h.nm)}에게서 물려받아요. ${esc(PARTS[h.p].desc)}</small></span>`; b.firstChild.append(mini(h.u, lk({ pm: h.pm ?? -1, pa: h.pa ?? -1 }, h), 80, 64)); b.onclick = () => begin_(f, { nm: str(h.nm), p: h.p }); sheet.querySelector('#hr').append(b); } sheet.querySelector('#no').onclick = () => begin_(f);
  }
  function begin_(f, heir) { if (R && R.phase !== 'over' && R.n) bury(); R = RUN.create(f, uid(), heir); syncRun(); saveRun(); closeSheet(); go('home'); shapeNew(); }
  /* 끝난 원정을 지난 원정 목록에 넣는다 */
  const worth = m => m.s + m.hero * 2 + (m.my ? 2.5 : 0), best = () => R.fallen.concat(R.men.map(m => RUN.slimMan(R, m))).sort((a, b) => worth(b) - worth(a) || b.kn - a.kn).slice(0, 12);
  function bury() { const l = hall(); l.unshift({ at: Date.now(), f: R.f, nm: R.nm, win: R.win, lim: RUN.stage(R), sp: R.sp.map(s => RUN.slim(R, s)).concat(R.gone).slice(0, 8), men: best() }); write(K_HALL, { v: 1, list: l.slice(0, 20) }); }
  function album(h) {
    openSheet(hd(esc(h.nm)) + `<p class="mut" style="margin:2px 0 8px">${FACTIONS[h.f].name}, ${h.win}번 이김, ${won(h.lim)}점까지</p><h3>종</h3><div id="as"></div>${h.men.length ? '<h3>기억할 개체</h3><div class="opts" id="am"></div>' : ''}`);
    for (const s of h.sp) sheet.querySelector('#as').append(biog(s, lk({ pm: s.pm ?? -1, pa: s.pa ?? -1 }, s))); for (const m of h.men) { const d = document.createElement('div'); d.className = 'cand'; d.innerHTML = `<span class="stand"></span><span><b>${esc(m.nm)}</b><small>${esc(RUN.title(m))}, ${m.kn}기 잡음</small><small>${esc((m.log[m.log.length - 1] || {}).t || '')}</small></span>`; d.firstChild.append(mini(m.u, lk({ pm: m.pm ?? -1, pa: m.pa ?? -1 }, m), 74, 60)); sheet.querySelector('#am').append(d); }
  }
  /* 종 하나의 모습이 바뀌어 온 길과 기록 */
  function biog(s, look) {
    const d = document.createElement('div'); d.className = 'bio'; d.innerHTML = `<b class="nm">${esc(s.nm)}</b><div class="line"></div><ol class="log">${logOf(s.log)}</ol>`; const L = d.querySelector('.line'); s.looks.filter(l => BUILD.def(l.u)).slice(-6).forEach((l, i) => { const e = document.createElement('span'); if (i) e.className = 'nx'; e.append(mini(l.u, look, 84, 66)); const t = document.createElement('small'); t.textContent = l.at ? l.at + '번 싸운 뒤' : '처음'; e.append(t); L.append(e); }); return d;
  }
  const logOf = l => { const o = []; for (const e of l.slice(-24)) { const p = o[o.length - 1]; if (p && p[0] === e.at) p[1].push(e.t); else o.push([e.at, [e.t]]); } return o.reverse().map(([a, t]) => `<li><i>${a ? a + 1 + '번째' : '첫 싸움'}</i><span>${t.map(esc).join(' ')}</span></li>`).join(''); };

  /* ── 진영 ── 원정의 한가운데 */
  const act = fn => { fn(); saveRun(); syncRun(); if (scr === 'home') { const y = scrollY; home(); scrollTo(0, y); } };
  function home() {
    if (!R) return go('start'); if (R.phase !== 'home' && R.phase !== 'first') return go(where()); closeMenu(); if (R.bench && R.bench.on) { R.bench.on = 0; saveRun(); } if (W && W.id && !RUN.sp(R, W.id)) { W = null; R.bench = null; } const x = R.foe, lim = RUN.stage(R), tot = RUN.total(R), bad = RUN.ready(R), S = RUNCFG.steps, li = Math.min(R.at, S.length - 1), streak = Math.max(0, R.at - S.length + 1);
    app.innerHTML = `<div class="wrap">${pcNote()}<div class="top"><button class="quiet arrow" id="bk" aria-label="처음 화면으로">←</button><input id="rn" maxlength="14" aria-label="원정대 이름" value="${esc(R.nm)}"><button class="dots" id="mo" aria-label="더 보기">⋮</button></div>
    <ol class="track">${S.map((s, i) => `<li class="${i < li ? 'done' : i === li ? 'now' : ''}">${won(s)}</li>`).join('')}</ol>${streak ? `<p class="mut" style="text-align:center;margin-top:4px">${won(lim)}점에서 ${streak}번 이겼어요.</p>` : ''}
    <button class="vs" id="fo"><small>${x.up ? '다시 오는 상대' : '다음 상대'}</small><b>${esc(x.nm)}</b><span class="fp"></span><small>${FACTIONS[x.f].name}, ${won(RUN.total(x))}점, ${FIELDS[x.field].name}${x.up ? '. <em>' + x.up + '번 물러난 사이 ' + Math.round(x.up * RUNCFG.back * 100) + '% 더 준비했어요</em>' : ''}</small></button>
    <div class="purse"><p><b class="${tot > lim ? 'bad' : ''}">${won(tot)}</b> / ${won(lim)}점</p><div class="bar"><i style="width:${Math.min(100, tot / lim * 100)}%;${tot > lim ? 'background:var(--foe)' : ''}"></i></div><p class="gr">성장 기회 <b>${R.grow}</b></p></div>${runOk ? '' : '<p class="bad">이 브라우저는 저장이 막혀 있어요. 창을 닫으면 원정이 사라져요.</p>'}
    <div id="sl"></div>${W && W.touched ? '<button class="quiet bench" id="bench"></button>' : ''}<div class="two2" style="margin-top:12px"><button id="new" ${R.sp.length >= RUNCFG.species || R.sp.length && R.grow < RUNCFG.newCost ? 'disabled' : ''}>＋ 새 종 만들기${R.sp.length ? '<small>성장 기회 ' + RUNCFG.newCost + '번</small>' : ''}</button><button class="quiet" id="det">디태치먼트<small>${DETS[R.d].name}</small></button></div></div>
    <div class="dock"><div><button class="quiet" id="fil" ${R.sp.some(s => RUN.each(s) <= lim - tot) ? '' : 'disabled'}>남은 점수 채우기</button><button class="go grow" id="war" ${bad ? 'disabled' : ''}>${bad && R.men.length ? '점수 넘음' : '싸우러 가기'}</button></div></div>`;
    const $ = i => app.querySelector('#' + i); for (const s of x.sp) { const n = RUN.menOf(x, s.id).length; if (!n) continue; const e = document.createElement('i'), w = x.was ? n - x.was[x.sp.indexOf(s)] : 0; e.append(mini(s.u, flk(s), 60, 46)); const t = document.createElement('em'); t.textContent = '×' + n + (w > 0 ? ' (+' + w + ')' : ''); e.append(t); $('fo').querySelector('.fp').append(e); }
    if (!R.sp.length) $('sl').innerHTML = '<p class="empty">첫 종을 만들 차례예요. 몸을 고르고 관절마다 부품을 붙이면 코스트가 찍혀요.</p>';
    for (const s of R.sp) $('sl').append(spCard(s, lim - tot)); if ($('bench')) { $('bench').append(mini(BUILD.keyOf(W.d), rlk(W), 44, 36), document.createTextNode(W.id ? '고치던 ' + RUN.sp(R, W.id).nm + ' 이어서' : '만들던 종 이어서')); $('bench').onclick = () => { go('shop'); mark(); }; }
    $('bk').onclick = () => go('start'); $('rn').onchange = e => act(() => { R.nm = str(e.target.value).trim() || FACTIONS[R.f].name + ' 원정대'; }); $('fo').onclick = foeSheet; $('new').onclick = shapeNew; $('fil').onclick = () => act(() => RUN.fill(R)); $('war').onclick = runBegin;
    $('det').onclick = () => { openSheet(hd('디태치먼트') + '<p class="mut" style="margin:2px 0 10px">아미 전체가 싸우는 방식이에요. 싸움 전이면 언제든 바꿀 수 있어요.</p><div class="opts" id="dl"></div>'); for (const d of detsOf(R.f)) { const b = document.createElement('button'); b.className = R.d === d ? 'on' : ''; b.innerHTML = `<b>${DETS[d].name}</b><small>${DETS[d].desc}</small>`; b.onclick = () => { act(() => { R.d = d; }); closeSheet(); }; sheet.querySelector('#dl').append(b); } };
    $('mo').onclick = () => menu($('mo'), [['아미 색칠', '', runPaint], ['지나온 싸움', R.fights.length + '번', runLog], ['떠난 이들', R.fallen.length + '기', graves, 0, !R.fallen.length], ['원정 접기', '', () => { openSheet(hd('원정을 접을까요?') + `<p style="margin:4px 0 14px">여기까지의 기록과 종은 지난 원정에 남아요. 이어서 할 수는 없어요.</p><div class="row"><button class="quiet bad grow" id="y">접기</button><button class="go grow" id="n">계속하기</button></div>`); sheet.querySelector('#n').onclick = closeSheet; sheet.querySelector('#y').onclick = () => { R.phase = 'over'; R.quit = 1; saveRun(); go('over'); }; }, 1]]);
  }
  function spCard(s, left) {
    const e = RUN.each(s), M = RUN.menOf(R, s.id).sort((a, b) => (b.id === R.wl) - (a.id === R.wl) || b.s + b.hero - a.s - a.hero || a.id - b.id), d = document.createElement('section'); d.className = 'sp'; d.dataset.sp = s.id;
    d.innerHTML = `<div class="sh"><button class="in"><span class="stand"></span><span><b>${esc(s.nm)}</b><small>한 기 <em>${e}점</em>, ${TEXT.sizes[def(s.u).size]}</small><small>${esc(brief(s))}</small></span></button><div class="col"><button class="ev">진화</button><button class="ad go" ${e > left ? 'disabled' : ''} aria-label="${esc(s.nm)} 한 기 들이기">＋ ${e}점</button></div></div><div class="men"></div>`;
    d.querySelector('.stand').append(mini(s.u, rlk(s), 84, 70)); d.querySelector('.in').onclick = () => spSheet(s.id); d.querySelector('.ev').onclick = () => evolve(s.id); d.querySelector('.ad').onclick = () => act(() => { if (!RUN.recruit(R, s.id)) toast('점수가 모자라요.'); });
    const G = d.querySelector('.men'); if (!M.length) G.innerHTML = '<p class="mut">살아 있는 개체가 없어요. ＋를 눌러 들이세요.</p>'; for (const m of M) { const b = document.createElement('button'), open = RUN.slots(m) - m.en.length; b.className = 'man' + (m.id === R.wl ? ' lead' : '') + (m.s || m.hero ? ' vet' : ''); b.dataset.m = m.id; b.innerHTML = `<span class="stand"></span>${badge(m)}${m.id === R.wl ? flag : ''}${open > 0 ? '<i class="dot" aria-label="빈 인핸스먼트 칸">' + open + '</i>' : ''}<small>${esc(m.nm || m.no + '호')}</small><small class="c">${RUN.cost(R, m)}</small>`; b.firstChild.append(mini(s.u, mlk(m, s), 54, 42)); b.onclick = () => manSheet(m.id); G.append(b); } return d;
  }
  /* ── 개체 ── */
  function manSheet(id) {
    const m = R.men.find(m => m.id === id); if (!m) return closeSheet(); const s = RUN.sp(R, m.sp), n = RUN.slots(m), L = R && RUN.left(R), k = RUN.keyOf(R, m), y = sheet.hidden ? 0 : sheet.scrollTop;
    openSheet(`<div class="hd"><span class="stand" id="big"></span><div class="grow"><input id="mn" maxlength="14" aria-label="이름" placeholder="${esc(RUN.manName(R, { ...m, nm: '' }))}" value="${esc(m.nm)}"><p class="mut" style="margin-top:4px">${esc(s.nm)}, ${badge(m)} ${esc(RUN.title(m))}${m.id === R.wl ? ', 워로드' : ''}, <b style="color:var(--me)">${RUN.cost(R, m)}점</b></p></div><button class="x quiet" aria-label="닫기">×</button></div>
    <p class="mut">${m.b ? m.b + '번 싸워 ' + m.kn + '기, ' + Math.round(m.kp) + '점을 잡았어요.' : '아직 싸워 보지 않았어요. 이름을 지어 줄 수 있어요.'}</p><button id="dc" class="dcb">꾸미기<small>색, 무늬, 장식. 점수는 그대로예요.</small></button>
    <h3>인핸스먼트 ${m.en.length} / ${n}칸</h3><div class="slots">${n ? '' : '<p class="mut">이긴 싸움에서 살아 돌아오면 칸이 하나씩 열려요. 상대 워로드를 쓰러뜨리고 이기면 한 칸이 더 열려요.</p>'}</div><div class="opts" id="el"></div>
    ${infoBox(k)}<h3>기록</h3><ol class="log">${logOf(m.log)}</ol><div class="row" style="margin-top:14px"><button class="grow" id="wl" ${m.id === R.wl ? 'disabled' : ''}>${m.id === R.wl ? '지금 워로드예요' : '워로드로 세우기'}</button><button class="quiet bad grow" id="rm">내보내기, ${RUN.cost(R, m)}점 돌려받기</button></div>`); sheet.scrollTop = y;
    const $ = i => sheet.querySelector('#' + i), re = f => { act(f); manSheet(id); }; $('big').append(mini(k, mlk(m, s), 96, 88)); $('dc').onclick = () => decoSheet(id); $('mn').onchange = e => { act(() => { m.nm = str(e.target.value).trim(); }); };
    const S = sheet.querySelector('.slots'); for (let i = 0; i < n; i++) { const c = m.en[i], b = document.createElement('div'); b.className = 'slot' + (c ? ' on' : ''); b.innerHTML = c ? `<span><b>${STORY.enh[c][0]}</b><small>${STORY.enh[c][1]} ${RUN.enhCost(R, m, c)}점</small></span><button class="quiet">떼기</button>` : '<span class="mut">빈 칸</span>'; if (c) b.lastChild.onclick = () => re(() => RUN.strip(m, c)); S.append(b); }
    if (m.en.length < n) for (const c of Object.keys(STORY.enh).filter(c => !m.en.includes(c))) { const p = RUN.enhCost(R, m, c), b = document.createElement('button'); b.dataset.e = c; b.disabled = p > L || c === 'g' && def(k).rg < 12; b.innerHTML = `<b>${STORY.enh[c][0]} <em>${p}점</em></b><small>${STORY.enh[c][1]}${p > L ? ' <span class="bad">점수가 ' + (p - L) + '점 모자라요.</span>' : ''}</small>`; b.onclick = () => re(() => RUN.enhance(R, m, c)); $('el').append(b); }
    $('wl').onclick = () => re(() => { R.wl = m.id; m.log.push({ at: R.n, t: STORY.notes.lead }); }); $('rm').onclick = e => { if (!e.target.dataset.s && (m.s || m.hero || m.nm)) { e.target.dataset.s = 1; e.target.textContent = '정말 내보내기'; return; } act(() => RUN.dismiss(R, m.id)); closeSheet(); };
  }
  /* 개체 꾸미기: 겉모습만 바뀐다. 고르지 않은 것은 종의 모습을 따라간다 */
  function decoSheet(id, tab = 'm') {
    const m = R.men.find(m => m.id === id); if (!m) return closeSheet(); const s = RUN.sp(R, m.sp), k = RUN.keyOf(R, m), l = m.look || {}, TB = [['m', '몸 색'], ['a', '장식 색'], ['p', '무늬'], ['h', '머리'], ['b', '등']];
    const set = (key, v) => { act(() => { const o = { ...l }; if (v == null || o[key] === v) delete o[key]; else o[key] = v; if (!o.p) delete o.c; const c = decoIn(o); if (c) m.look = c; else delete m.look; }); decoSheet(id, tab); };
    const cols = (key, none) => `<div class="sw dsw"><button data-c="${key}" data-v="" class="auto${l[key] == null ? ' on' : ''}">${none}</button>${LOOK.colors.map((c, i) => `<button data-c="${key}" data-v="${i}" class="${l[key] === i ? 'on' : ''}" style="background:${c}" aria-label="색 ${i + 1}" aria-pressed="${l[key] === i}"></button>`).join('')}</div>`;
    openSheet(`<div class="deco"><div class="dtop"><button class="x quiet" aria-label="닫기">×</button><div class="dview" id="dv"></div><input id="dn" maxlength="14" aria-label="이름" placeholder="${esc(RUN.manName(R, { ...m, nm: '' }))}" value="${esc(m.nm)}"></div>
    <div class="seg dtab" role="tablist">${TB.map(([t, n]) => `<button role="tab" data-tb="${t}" aria-selected="${t === tab}" class="${t === tab ? 'on' : ''}">${n}</button>`).join('')}</div>
    <div id="dp">${tab === 'm' || tab === 'a' ? cols(tab, '종과 같게') : `<div class="dgrid"></div>${tab === 'p' && l.p ? '<h3>무늬 색</h3>' + cols('c', '장식 색') : ''}`}</div>
    <div class="row dact"><button class="quiet grow" id="d0" ${m.look ? '' : 'disabled'}>꾸밈 지우기</button><button class="quiet grow" id="dr">섞어 보기</button><button class="go grow" id="ok">다 됐어요</button></div></div>`);
    const $ = i => sheet.querySelector('#' + i), G = sheet.querySelector('.dgrid'); $('dv').append(mini(k, mlk(m, s), 220, 132));
    if (G) for (const v of [null, ...ART.DECO[tab]]) { const b = document.createElement('button'), on = (l[tab] || null) === v; b.className = on ? 'on' : ''; b.dataset.d = v || ''; b.setAttribute('aria-pressed', on); b.innerHTML = '<span class="stand"></span><small></small>'; b.lastChild.textContent = v ? TEXT.deco[tab][v] : '없음'; const o = { ...l }; if (v) o[tab] = v; else delete o[tab]; b.firstChild.append(mini(s.u, mlk({ ...m, look: o }, s), 88, 66)); b.onclick = () => set(tab, v); G.append(b); }
    sheet.querySelectorAll('[data-c]').forEach(b => b.onclick = () => set(b.dataset.c, b.dataset.v === '' ? null : +b.dataset.v)); sheet.querySelectorAll('[data-tb]').forEach(b => b.onclick = () => decoSheet(id, b.dataset.tb));
    const name = () => { const v = str($('dn').value).trim(); if (v !== m.nm) act(() => { m.nm = v; }); }; $('dn').onchange = name; $('ok').onclick = () => { name(); manSheet(id); }; $('d0').onclick = () => { act(() => { delete m.look; }); decoSheet(id, tab); };
    $('dr').onclick = () => { const any = a => a[Math.random() * a.length | 0], n = () => Math.random() * LOOK.colors.length | 0, o = { m: n(), a: n() }; if (Math.random() < .75) { o.p = any(ART.DECO.p); o.c = n(); } if (Math.random() < .7) o.h = any(ART.DECO.h); if (Math.random() < .6) o.b = any(ART.DECO.b); act(() => { m.look = o; }); decoSheet(id, tab); };
  }
  /* ── 종 ── */
  function spSheet(id) {
    const s = RUN.sp(R, id); if (!s) return closeSheet(); const y = sheet.hidden ? 0 : sheet.scrollTop, o = s.ord || ARMY.ordOf(s.u);
    openSheet(`<div class="hd"><span class="stand" id="big"></span><div class="grow"><input id="sn" maxlength="14" aria-label="종 이름" value="${esc(s.nm)}"><p class="mut" style="margin-top:4px">한 기 <b style="color:var(--me)">${RUN.each(s)}점</b>, ${s.rec.b}번 싸워 ${s.rec.kn}기 잡고 ${s.rec.lost}기 잃음</p></div><button class="x quiet" aria-label="닫기">×</button></div><div id="bi"></div>
    <h3>지침</h3><div class="seg">${OK_.map(k => `<button data-o="${k}" class="${o === k ? 'on' : ''}">${ic(k)} ${ORDERS[k].name}</button>`).join('')}</div><p class="mut" style="margin:6px 0 12px">${ORDERS[o].desc}</p><h3>코스트</h3>${bill(s.u)}${infoBox(s.u)}<div class="row" style="margin-top:14px"><button class="go grow" id="ed">진화시키기</button><button class="quiet bad grow" id="rl" ${R.sp.length < 2 ? 'disabled' : ''}>떠나보내기</button></div>`); sheet.scrollTop = y;
    const $ = i => sheet.querySelector('#' + i); $('big').append(mini(s.u, rlk(s), 96, 88)); const B = biog(s, rlk(s)); B.querySelector('.nm').remove(); $('bi').append(B); $('sn').onchange = e => act(() => { s.nm = str(e.target.value).trim() || s.nm; }); sheet.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { act(() => { s.ord = b.dataset.o; }); spSheet(id); }); $('ed').onclick = () => evolve(id);
    $('rl').onclick = e => { const n = RUN.menOf(R, id).length; if (!e.target.dataset.s) { e.target.dataset.s = 1; e.target.textContent = n ? '정말? ' + n + '기도 함께 떠나요' : '정말 떠나보내기'; return; } act(() => RUN.release(R, id)); closeSheet(); };
  }
  const bill = u => { const d = BUILD.parse(u), c = {}; for (const q of d.parts) c[q.p] = (c[q.p] || 0) + 1; return `<ul class="bill"><li><span>${BODIES[d.body].name}</span><b>${BUILD.priceOf(d.body, d)}</b></li>${Object.keys(c).map(p => `<li><span>${PARTS[p].name}${c[p] > 1 ? ' ×' + c[p] : ''}</span><b>${BUILD.priceOf(p, d) * c[p]}</b></li>`).join('')}<li class="sum"><span>한 기</span><b>${BUILD.each(d)}점</b></li></ul>`; };
  const shapeNew = () => { const w = R.sp.length >= RUNCFG.species ? '종은 ' + RUNCFG.species + '가지까지예요.' : ''; if (w) return toast(w); bodySheet(); };
  const evolve = id => { const s = RUN.sp(R, id); closeSheet(); if (!R.grow) toast('성장 기회가 없어요. 부품을 떼거나 색을 바꾸는 것만 할 수 있어요.'); bench(BUILD.parse(s.u), { nm: s.nm, look: s.look, id }); };
  /* 설계를 굳히고 코스트를 찍는다 */
  function commit() {
    if (why()) return; const id = W.id, fresh = !id, first = !R.sp.length, nm = W.nm, s = RUN.settle(R, W.d, id, nm, W.look ? cl(W.look) : undefined); if (first && !R.n) { R.phase = 'home'; RUN.fill(R); } W = null; R.bench = null; saveRun(); syncRun(); unmark(); go('home'); stamp(s, fresh);
  }
  function stamp(s, fresh) {
    const e = RUN.each(s), n = Math.floor(RUN.stage(R) / e); openSheet(hd(fresh ? '새로운 종' : '진화') + `<div class="stampbox"><span class="stand"></span><div class="stamp"><small>코스트</small><b>${e}</b></div></div>${fresh ? `<label class="mut" for="sn">이름을 지어 주세요</label><input id="sn" maxlength="14" value="${esc(s.nm)}">` : `<p style="margin:8px 0"><b>${esc(s.nm)}</b></p>`}${bill(s.u)}<p class="mut" style="margin:8px 0 14px">${won(RUN.stage(R))}점이면 ${n}기까지 들일 수 있어요.${!fresh && RUN.left(R) < 0 ? ' <span class="bad">살아 있는 개체도 함께 바뀌어 아미가 ' + -RUN.left(R) + '점 넘었어요.</span>' : ''}</p><button class="go" id="ok" style="width:100%">좋아요</button>`);
    sheet.querySelector('.stand').append(mini(s.u, rlk(s), 200, 150)); const i = sheet.querySelector('#sn'), keep = () => { if (i) act(() => { s.nm = str(i.value).trim() || s.nm; }); }; if (i) i.onchange = keep; sheet.querySelector('#ok').onclick = () => { keep(); closeSheet(); };
  }
  /* 상대를 미리 본다 */
  function foeSheet() {
    const x = R.foe; openSheet(hd(esc(x.nm)) + `<p class="mut" style="margin:2px 0 10px">${FACTIONS[x.f].name}, ${won(RUN.total(x))}점, ${x.men.length}기. ${DETS[x.d].name}: ${DETS[x.d].desc}</p><p class="mut" style="margin-bottom:10px"><b style="color:var(--ink)">${FIELDS[x.field].name}</b> ${FIELDS[x.field].desc}</p>${x.up ? '<p style="margin-bottom:10px">지난번과 같은 상대예요. 물러날 때마다 처음보다 ' + Math.round(RUNCFG.back * 100) + '%씩 더 데려와요.</p>' : ''}<div id="fl"></div>`);
    for (const s of x.sp) { const M = RUN.menOf(x, s.id), w = x.was ? M.length - x.was[x.sp.indexOf(s)] : 0; if (!M.length) continue; const lead = M.some(m => m.id === x.wl), en = [...new Set(M.flatMap(m => [...m.en]))], d = document.createElement('details'); d.className = 'fsp'; d.innerHTML = `<summary><span class="stand"></span><span><b>${esc(s.nm)}</b> ×${M.length}${w > 0 ? ' <em>+' + w + '</em>' : ''}<small>한 기 ${RUN.each(s)}점${lead ? ', 워로드가 있어요' : ''}${en.length ? ', 인핸스먼트 ' + en.map(c => STORY.enh[c][0]).join(', ') : ''}</small><small>${esc(brief(s))}</small></span></summary>${infoBox(s.u)}`; d.querySelector('.stand').append(mini(s.u, flk(s), 84, 66)); sheet.querySelector('#fl').append(d); }
  }
  function runPaint() { openSheet(hd('아미 색칠') + `<div class="stand" style="width:100%;height:110px;display:flex;justify-content:center;align-items:flex-end" id="line"></div><h3>몸 색</h3>${sw('pm', R.pm)}<h3>장식 색</h3>${sw('pa', R.pa)}<p class="mut" style="margin-top:10px">종마다 따로 칠하려면 진화 화면에서 몸과 색을 누르세요.</p>`); for (const s of R.sp.slice(0, 4)) { const c = mini(s.u, rlk(s), 80, 90); c.style.margin = '0 2px 6px'; sheet.querySelector('#line').append(c); } for (const k of ['pm', 'pa']) sheet.querySelectorAll('[data-' + k + ']').forEach(b => b.onclick = () => { act(() => { const v = +b.dataset[k]; R[k] = R[k] === v ? -1 : v; }); runPaint(); }); }
  /* 돌아오지 못한 개체의 모습. 꾸민 그대로 보여 준다 */
  const lost = l => { const d = document.createElement('div'); d.className = 'lost'; for (const m of l.slice().sort((a, b) => !!b.look - !!a.look || b.s + b.hero * 2 - a.s - a.hero * 2).slice(0, 12)) { const e = document.createElement('div'); e.innerHTML = `<span class="stand"></span>${badge(m)}<small>${esc(m.nm)}</small>`; e.firstChild.append(mini(m.u, lk({ pm: m.pm ?? -1, pa: m.pa ?? -1 }, m), 74, 58)); d.append(e); } return d; };
  const ENDS = { win: '이김', back: '물러남', wipe: '전멸' };
  function runLog() { openSheet(hd('지나온 싸움') + `<ol class="log">${R.fights.slice().reverse().map(f => `<li><i>${f.n + 1}번째</i><span><b>${ENDS[f.end]}</b> ${esc(f.foe)}, ${won(f.lim)}점. ${f.out}기가 나가 ${f.back}기가 돌아옴</span></li>`).join('') || '<li><span>아직 싸우지 않았어요.</span></li>'}</ol>`); }
  function graves() { openSheet(hd('떠난 이들') + '<div class="opts" id="gv"></div>'); for (const m of R.fallen.slice().reverse()) { const d = document.createElement('div'); d.className = 'cand'; d.innerHTML = `<span class="stand"></span><span><b>${esc(m.nm)}</b><small>${esc(RUN.title(m))}, ${m.kn}기 잡음</small><small>${esc((m.log[m.log.length - 1] || {}).t || '')}</small></span>`; d.firstChild.append(mini(m.u, rlk(m), 74, 60)); sheet.querySelector('#gv').append(d); } }

  /* ── 사건 ── */
  function event() {
    if (!R || R.phase !== 'event') return go(where()); const e = R.todo[0], T_ = STORY.events[e.id], s = RUN.sp(R, e.sp); let on = -1;
    app.innerHTML = `<div class="wrap evt"><p class="mut">${won(RUN.stage(R))}점 싸움을 앞두고</p><h1>${esc(T_[0])}</h1><div class="stage2"></div><p class="tale">${esc(RUN.fmt(T_[1], e.v))}</p><h3>하나를 고르세요</h3><div class="opts" id="cs"></div></div><div class="dock"><div><button class="go grow" id="ok" disabled>하나를 고르세요</button></div></div>`;
    const u = e.u || (R.sp[0] && R.sp[0].u); if (u && BUILD.def(u)) app.querySelector('.stage2').append(mini(u, rlk(s || R.sp[0]), 220, 130)); const ok = app.querySelector('#ok');
    e.c.forEach((c, i) => { let b; if (c.k === 'body') b = bodyCard(c.b, null); else { b = document.createElement('button'); b.className = 'cand'; b.innerHTML = c.k === 'grow' ? `<span class="ico big plus">+${c.n}</span><span><b>성장 기회 ${c.n}번</b><small>부품을 더 붙이거나 새 종을 만들 수 있어요.</small></span>` : `<span class="ico big"></span><span><b>${PARTS[c.p].name}</b> <em>${TEXT.kinds[PARTS[c.p].k]}</em>${c.k === 'tech' ? '<i class="tag">들여온 기술</i>' : ''}<small class="lore">${esc(PARTS[c.p].desc)}</small><small>${need(c.p)}</small>${BUILD.say(c.p, 'm').map(x => '<small>· ' + esc(x) + '</small>').join('')}</span>`; if (c.p) b.firstChild.append(partPic(c.p, R.f, 72, rlk())); }
      b.dataset.c = i; b.onclick = () => { on = i; app.querySelectorAll('#cs>*').forEach((x, j) => { x.classList.toggle('on', j === i); }); ok.disabled = false; ok.textContent = (c.k === 'body' ? BODIES[c.b].name : c.k === 'grow' ? '성장 기회 ' + c.n + '번' : PARTS[c.p].name) + ' 받기'; }; app.querySelector('#cs').append(b); });
    ok.onclick = () => { if (on < 0) return; const c = RUN.take(R, on); saveRun(); syncRun(); go(where()); if (scr === 'home' && (c.k === 'part' || c.k === 'tech')) toast('이제 ' + josa(PARTS[c.p].name, '을', '를') + ' 붙일 수 있어요. 종을 진화시켜 보세요.', 3200); };
  }

  /* ── 싸움 ── 씨앗은 시작하기 전에 정해 저장한다. 창을 다시 열어도 같은 싸움이 보던 곳부터 이어진다 */
  function runBegin() { if (RUN.ready(R)) return; M = { arms: [forGame(RUN.army(R)), forGame(RUN.army(R.foe))], field: R.foe.field, first: 0 }; go('match'); }
  function runFight() {
    if (!R.fight) { R.fight = { arms: M.arms, seed: SIM.hash(R.seed + '/fight' + R.n + '/' + uid()), field: M.field, first: M.first, t: 0, fl: -1 }; saveRun(); } const F = R.fight;
    app.innerHTML = `<div class="fight"><div class="hud"><div class="names"><span style="color:var(--me)">${esc(F.arms[0].name)}</span><b class="clock">0초</b><span style="color:var(--foe)">${esc(F.arms[1].name)}</span></div><div class="tug"><div><i></i></div><div><i></i></div></div><div class="now" aria-hidden="true"><span></span><span></span></div></div><div class="stage"><div class="call"></div><div class="info" hidden></div><canvas class="mini" aria-hidden="true"></canvas><button class="follow" hidden>싸움 따라가기</button></div><div class="ctl"><button id="ps">멈춤</button><div class="seg">${[.5, 1, 2, 4].map(s => `<button data-s="${s}" class="${speed === s ? 'on' : ''}">×${s}</button>`).join('')}</div></div><div class="ctl"><button id="rt" class="grow retreat">퇴각</button></div></div>`;
    let ps = false, tick = 0, arm = 0; const root = app.querySelector('.fight'), rt = app.querySelector('#rt'), end = S => { clearInterval(tick); live = null; const names = {}; const res = RUN.after(R, S); R.fight = null; R.last5 = null; saveRun(); syncRun(); lastRes = { S, me: 0, arms: F.arms, field: F.field, first: F.first, F: res }; go('result'); };
    live = BATTLE.start(root, F.arms, 0, F.seed, F.field, F.first, end); const S = live.S; while (!S.over && S.t < F.t - .01) { S.step(); if (F.fl >= 0 && S.t >= F.fl - .01) S.flee(0); } live.speed(speed); const fled = () => { rt.disabled = true; rt.textContent = '퇴각하는 중'; }; if (S.ret[0] >= 0) fled();
    tick = setInterval(() => { if (scr !== 'fight' || !R || R.fight !== F) return clearInterval(tick); F.t = S.t; if (S.over) return; saveRun(); if (S.ret[0] < 0) { const o = S.m.filter(e => e.side === 0 && !e.sum && !e.dead).length; if (!arm) rt.textContent = '퇴각, 남은 ' + o + '기'; } }, 900);
    app.querySelector('#ps').onclick = e => { ps = !ps; live.pause(ps); e.target.textContent = ps ? '계속' : '멈춤'; }; app.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { speed = +b.dataset.s; live.speed(speed); app.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b)); });
    rt.onclick = () => { if (S.over || S.ret[0] >= 0) return; if (!arm) { rt.classList.add('sure'); rt.textContent = '한 번 더 누르면 모두 물러나요'; live.pause(true); arm = setTimeout(() => { arm = 0; rt.classList.remove('sure'); rt.textContent = '퇴각'; if (live && !ps && R && R.fight === F) live.pause(false); }, 5000); return; } clearTimeout(arm); arm = 0; rt.classList.remove('sure'); S.flee(0); F.fl = F.t = S.t; saveRun(); fled(); if (ps) app.querySelector('#ps').click(); else live.pause(false); };
  }
  /* 운이 어땠나: 통할 만큼의 기대값과 실제를 견준다 */
  function luck(R_) { const one = s => { const l = R_.sq[s], n = l.reduce((t, x) => t + x.shot, 0), ex = l.reduce((t, x) => t + x.ex, 0), va = l.reduce((t, x) => t + x.va, 0), got = n - l.reduce((t, x) => t + x.dodge + x.bounce, 0); return { n, ex, got, z: va ? (got - ex) / Math.sqrt(va) : 0, dodge: l.reduce((t, x) => t + x.dodge, 0), bounce: l.reduce((t, x) => t + x.bounce, 0) }; }, a = one(0), b = one(1), w = z => z > 1.3 ? '운이 좋았어요' : z < -1.3 ? '운이 나빴어요' : '운은 보통이었어요', q = a.z - b.z, p = x => x.n ? Math.round(x.got / x.n * 100) : 0, e = x => x.n ? Math.round(x.ex / x.n * 100) : 0; return `<div class="luck"><p><b>${w(q / 1.41)}.</b></p><p>내 공격은 ${a.n}번 가운데 ${p(a)}%가 통했어요. 확률대로라면 ${e(a)}%예요. ${Math.round(a.dodge / Math.max(1, a.n) * 100)}%는 빗나가고 ${Math.round(a.bounce / Math.max(1, a.n) * 100)}%는 튕겼어요.</p><p>상대 공격은 ${p(b)}%가 통했어요. 확률대로라면 ${e(b)}%예요.</p></div>`; }
  function runHead(F) {
    const up = F.up.map(u => { const m = R.men.find(m => m.id === u.id); return m && [m, u]; }).filter(Boolean).sort((a, b) => b[0].s + b[0].hero * 2 - a[0].s - a[0].hero * 2), el = document.createElement('div'), T_ = { win: ['승리', 'w'], back: ['퇴각', 'd'], wipe: ['전멸', 'l'] }[F.end], b = F.n - F.fell.length;
    el.innerHTML = `<div class="res ${T_[1]}"><h1>${T_[0]}</h1><p>${esc(F.foe.nm)}, ${FIELDS[F.foe.field].name}. ${F.n}기가 나가 ${b}기가 돌아왔어요.</p></div>${F.end === 'back' ? `<p style="margin-top:12px">이긴 싸움이 아니라서 계급은 오르지 않아요. ${esc(josa(F.foe.nm, '은', '는'))} 처음보다 ${Math.round(R.foe.up * RUNCFG.back * 100)}% 더 준비해서 다시 와요.</p>` : ''}${up.length ? '<h2>승급</h2><div class="opts" id="up"></div>' : ''}${F.fell.length ? `<h2>돌아오지 못한 ${F.fell.length}기</h2><p class="mut">${F.fell.map(m => (m.s || m.hero ? '<b style="color:var(--ink)">' + esc(RUN.title(m)) + '</b> ' : '') + esc(F.names[m.id])).join(', ')}</p>` : ''}`; { const l = F.fell.filter(m => RUN.sp(R, m.sp) && (m.look || m.nm || m.s || m.hero)); if (l.length) el.querySelector('p.mut:last-of-type').before(lost(l.map(m => ({ ...RUN.slimMan(R, m), nm: F.names[m.id] })))); }
    up.slice(0, 12).forEach(([m, u]) => { const s = RUN.sp(R, m.sp), d = document.createElement('div'); d.className = 'cand prom'; d.innerHTML = `<span class="stand"></span><span><b>${esc(RUN.manName(R, m))}</b> ${badge(m)}<small>${esc(josa(RUN.title(m), '이', '가'))} 됐어요. ${u.hero ? '상대 워로드를 쓰러뜨렸어요. ' : ''}인핸스먼트 ${RUN.slots(m)}칸</small></span>`; d.firstChild.append(mini(s.u, mlk(m, s), 64, 50)); el.querySelector('#up').append(d); }); if (up.length > 12) { const p = document.createElement('p'); p.className = 'mut'; p.textContent = '그 밖에 ' + (up.length - 12) + '기도 올랐어요.'; el.querySelector('#up').append(p); } return el;
  }
  function over() {
    if (!R || R.phase !== 'over') return go(where()); if (!R.kept) { bury(); R.kept = 1; saveRun(); } app.innerHTML = `<div class="wrap"><div class="res l"><h1>${esc(STORY.over[0])}</h1><p>${R.quit ? '스스로 원정을 접었어요.' : esc(RUN.fmt(STORY.over[1], { 상대: R.last }))}</p></div><div class="facts" style="margin-top:14px"><div class="cells"><div><small>이긴 싸움</small><b>${R.win}</b></div><div><small>닿은 점수</small><b>${won(RUN.stage(R))}</b></div><div><small>물러난 횟수</small><b>${R.fights.filter(f => f.end === 'back').length}</b></div></div></div><div id="bm"></div><h2>이 원정의 종</h2><div id="as"></div><p class="mut" style="margin-top:12px">다음 원정을 시작할 때 이 종들에게서 부품 하나를 물려받을 수 있어요.</p></div><div class="dock"><div><button class="quiet" id="lg">지나온 싸움</button><button class="go grow" id="ag">새 원정</button></div></div>`;
    for (const s of R.sp.map(s => RUN.slim(R, s)).concat(R.gone)) app.querySelector('#as').append(biog(s, rlk(s))); { const l = best(); if (l.length) { const h = document.createElement('h2'); h.textContent = '기억할 개체'; app.querySelector('#bm').append(h, lost(l)); } } app.querySelector('#lg').onclick = runLog; app.querySelector('#ag').onclick = () => go('start');
  }

  /* 시작: 하던 원정이 있으면 그 자리로, 싸우던 중이면 싸움으로 돌아간다 */
  (() => {
    R = loadRun(); if (R) { syncRun(); const b = R.bench, d = b && typeof b.u === 'string' ? BUILD.parse(b.u) : null; if (d && BUILD.fac(d) === R.f && (!b.id || RUN.sp(R, b.id))) { let look; try { look = b.look ? lookIn(b.look) : undefined; } catch (e) { } W = { id: b.id || 0, base: b.id ? RUN.sp(R, b.id).u : BUILD.keyOf(d), f: R.f, d, nm: str(b.nm), look, at: -1, sel: nextFree(d), tab: 'part', hist: [], touched: !!b.touched }; } }
    scr = !R ? 'start' : R.fight ? 'fight' : (R.phase === 'first' || R.phase === 'home') && W && R.bench.on ? 'shop' : where(); if (history.state && history.state.r) history.replaceState(null, ''); render(); if (scr === 'shop') mark();
  })();
  window.__t = { run: () => R, setRun: r => { R = r; syncRun(); saveRun(); go(where()); }, free: f => { R = null; RULE.k = 1; BUILD.forget(); open_(blank(f || 'hum')); go('build'); }, pre, encode, decode, core, explain, cur, blank, begin, wild, tidy, designs, bench: () => W, live: () => live, game: () => M, setFoe: f => { foe = f; }, go };
}
