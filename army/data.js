/* 게임 수치. 종족, 유닛, 개량 규칙이 전부 여기 있다. 화면과 전투 계산이 같은 파일을 읽는다. */
const LIMIT = 2000, COLS = 5, ROWS = 4;
/* 개량에 쓸 수 있는 점수 한도. 이 한도가 없으면 보스와 엘리트에 다 몰아준 아미가 다른 방식을 앞선다. */
const UPCAP = { v: 600 }, SAME = 3; // SAME: 같은 유닛은 셋까지

const FACTIONS = {
  mil: { main: '#7d8a55', accent: '#e8b04a' },
  psy: { main: '#6a63c9', accent: '#7ee3e0' },
  mon: { main: '#a83f55', accent: '#f0d9a8' },
  pla: { main: '#4f9a4e', accent: '#f286a5' },
};

/* n 모델 수, hp 체력, ar 장갑(한 발마다 깎는 피해), dm 한 발 피해, cd 공격 간격(초), rg 사거리, sp 속도, sz 크기
   splash 폭발 반경, lob 늦게 떨어지는 포격, pref 노리는 대상, row 기본 줄(0 앞, 3 뒤)
   fly 비행(근접 공격을 35%만 받고 속박과 장판을 무시), pure 장갑 무시, tok 상점에 없는 소환물
   순서를 바꾸지 말 것: 아미 코드가 유닛을 순서 번호로 적는다. 새 유닛은 맨 끝에 붙인다. */
const UNITS = {
  // 밀리터리
  rifle:  { f: 'mil', cost: 80, n: 8, hp: 42.5, ar: 1, dm: 5, cd: 1.0, rg: 40, sp: 8, sz: 2, row: 1 },
  shield: { f: 'mil', cost: 90, n: 5, hp: 104, ar: 4, dm: 11.1, cd: 1.0, rg: 9, sp: 9, sz: 2.2, row: 0 },
  mortar: { f: 'mil', cost: 110, n: 3, hp: 33.5, ar: 0, dm: 13.2, cd: 2.8, rg: 95, min: 18, sp: 5, sz: 2.2, row: 3, splash: 8, lob: 1.0, pref: 'cluster' },
  at:     { f: 'mil', cost: 100, n: 3, hp: 31.5, ar: 1, dm: 35.5, cd: 3.0, rg: 56, sp: 6, sz: 2.1, row: 2, pref: 'big' },
  scout:  { f: 'mil', cost: 95, n: 2, hp: 220, ar: 4, dm: 6.6, cd: 0.4, rg: 32, sp: 17, sz: 3.2, row: 1, big: 1 },
  tank:   { f: 'mil', cost: 200, n: 1, hp: 550, ar: 9, dm: 33.5, cd: 2.2, rg: 58, sp: 6, sz: 5, row: 0, splash: 5, big: 1 },
  // 초능력자
  adept:  { f: 'psy', cost: 95, n: 6, hp: 35.5, sh: 28, ar: 0, dm: 8.4, cd: 1.15, rg: 38, sp: 8, sz: 2, row: 1 },
  blade:  { f: 'psy', cost: 110, n: 3, hp: 131, sh: 84, ar: 1, dm: 32, cd: 0.8, rg: 4, sp: 12, sz: 2, row: 0, pref: 'back', blink: 48 },
  warder: { f: 'psy', cost: 100, n: 2, hp: 119, sh: 98, ar: 1, dm: 11, cd: 1.2, rg: 30, sp: 8, sz: 2.1, row: 1, guard: 20 },
  pyro:   { f: 'psy', cost: 110, n: 2, hp: 68, sh: 40, ar: 0, dm: 14.6, cd: 1.7, rg: 34, sp: 8, sz: 2.1, row: 1, splash: 7, dot: 5, pref: 'cluster' },
  mind:   { f: 'psy', cost: 120, n: 1, hp: 194, sh: 172, ar: 0, dm: 73.5, cd: 2.4, rg: 52, sp: 7, sz: 2.2, row: 2, pref: 'big', stun: 1.8 },
  colos:  { f: 'psy', cost: 210, n: 1, hp: 540, sh: 310, ar: 5, dm: 33.5, cd: 1.5, rg: 36, sp: 7, sz: 4.8, row: 0, big: 1, splash: 4 },
  // 괴물
  swarm:  { f: 'mon', cost: 70, n: 12, hp: 38.5, ar: 0, dm: 6.6, cd: 0.6, rg: 3, sp: 14, sz: 1.5, row: 0 },
  leaper: { f: 'mon', cost: 95, n: 4, hp: 119, ar: 1, dm: 21.5, cd: 0.8, rg: 4, sp: 15, sz: 2.3, row: 0, pref: 'back', leap: 30 },
  spiner: { f: 'mon', cost: 90, n: 5, hp: 44.5, ar: 1, dm: 7.5, cd: 1.1, rg: 36, sp: 9, sz: 2.1, row: 1 },
  acid:   { f: 'mon', cost: 110, n: 2, hp: 152, ar: 2, dm: 26.5, cd: 2.4, rg: 62, sp: 6, sz: 2.8, row: 3, splash: 6, lob: 0.7, shred: 2, pref: 'big' },
  hive:   { f: 'mon', cost: 110, n: 1, hp: 600, ar: 3, dm: 21, cd: 1.5, rg: 20, sp: 5, sz: 3.6, row: 2, spawn: 2.6 },
  beast:  { f: 'mon', cost: 210, n: 1, hp: 1010, ar: 5, dm: 46.5, cd: 1.2, rg: 6, sp: 10, sz: 5.2, row: 0, splash: 5, big: 1 },
  // 지성식물
  vine:   { f: 'pla', cost: 80, n: 6, hp: 118, ar: 1, dm: 13.7, cd: 1.0, rg: 6, sp: 8, sz: 2.1, row: 0 },
  thorn:  { f: 'pla', cost: 90, n: 5, hp: 55, ar: 0, dm: 11.2, cd: 1.3, rg: 44, sp: 7, sz: 2.1, row: 2 },
  spore:  { f: 'pla', cost: 105, n: 3, hp: 102, ar: 0, dm: 8.6, cd: 2.6, rg: 66, sp: 5, sz: 2.4, row: 3, splash: 9, lob: 0.9, dot: 8.1, pref: 'cluster' },
  root:   { f: 'pla', cost: 100, n: 2, hp: 139, ar: 1, dm: 18.4, cd: 2.4, rg: 42, sp: 6, sz: 2.2, row: 1, splash: 7, rootT: 1.6, pref: 'fast' },
  bloom:  { f: 'pla', cost: 95, n: 2, hp: 93, ar: 0, heal: 26.5, cd: 1.0, rg: 30, sp: 7, sz: 2.2, row: 2 },
  treant: { f: 'pla', cost: 210, n: 1, hp: 1000, ar: 5, dm: 44.5, cd: 1.7, rg: 7, sp: 6, sz: 5.4, row: 0, splash: 5, big: 1 },
  // 2판에서 늘린 유닛. 하나마다 다른 유닛에는 없는 재주가 있다
  flamer: { f: 'mil', cost: 95, n: 3, hp: 113, ar: 2, dm: 8.1, cd: 0.5, rg: 15, sp: 9, sz: 2.2, row: 0, cone: 1, pure: 1, dot: 3.5 },
  sniper: { f: 'mil', cost: 105, n: 2, hp: 28.5, ar: 0, dm: 57.5, cd: 5, rg: 80, sp: 6, sz: 2, row: 3, pref: 'value', pen: 0.3 },
  engi:   { f: 'mil', cost: 110, n: 2, hp: 82, ar: 1, dm: 8.6, cd: 1.0, rg: 30, sp: 7, sz: 2.1, row: 1, build: 11 },
  drone:  { f: 'mil', cost: 90, n: 6, hp: 30.5, ar: 0, dm: 65, cd: 1.0, rg: 3, sp: 19, sz: 1.6, row: 2, fly: 1, boom: 1, splash: 7, pref: 'cluster' },
  spotter:{ f: 'mil', cost: 90, n: 2, hp: 72, ar: 1, dm: 9.6, cd: 1.4, rg: 58, sp: 8, sz: 2, row: 2, mark: 0.3, pref: 'big' },
  heli:   { f: 'mil', cost: 200, n: 1, hp: 590, ar: 3, dm: 31.5, cd: 0.75, rg: 38, sp: 13, sz: 4.4, row: 2, fly: 1, big: 1, kite: 18, splash: 3 },
  mirage: { f: 'psy', cost: 105, n: 2, hp: 71, sh: 50, ar: 0, dm: 11, cd: 1.3, rg: 34, sp: 8, sz: 2.1, row: 2, decoy: 9 },
  grav:   { f: 'psy', cost: 120, n: 1, hp: 270, sh: 196, ar: 0, dm: 32, cd: 3.4, rg: 52, sp: 7, sz: 2.2, row: 2, splash: 13, pull: 0.6, pref: 'cluster' },
  chrono: { f: 'psy', cost: 110, n: 2, hp: 137, sh: 95, ar: 0, dm: 15.1, cd: 1.2, rg: 32, sp: 8, sz: 2.1, row: 1, haste: 0.22 },
  storm:  { f: 'psy', cost: 115, n: 3, hp: 47, sh: 35.5, ar: 0, dm: 13.2, cd: 1.6, rg: 34, sp: 10, sz: 2.1, row: 1, fly: 1, chain: 4 },
  beam:   { f: 'psy', cost: 110, n: 2, hp: 98, sh: 69, ar: 0, dm: 5, cd: 0.35, rg: 38, sp: 7, sz: 2.1, row: 2, ramp: 5, pure: 1, pref: 'big' },
  puppet: { f: 'psy', cost: 125, n: 1, hp: 210, sh: 181, ar: 0, dm: 23, cd: 3.2, rg: 50, sp: 7, sz: 2.2, row: 3, charm: 4.4, pref: 'value' },
  burrow: { f: 'mon', cost: 120, n: 2, hp: 199, ar: 3, dm: 23.5, cd: 0.9, rg: 4, sp: 11, sz: 3, row: 0, dig: 6 },
  gulper: { f: 'mon', cost: 135, n: 1, hp: 610, ar: 3, dm: 27.5, cd: 1.1, rg: 5, sp: 9, sz: 4.2, row: 0, big: 1, gulp: 5 },
  wing:   { f: 'mon', cost: 100, n: 4, hp: 69, ar: 1, dm: 44.5, cd: 2.4, rg: 4, sp: 19, sz: 2.3, row: 1, fly: 1, swoop: 1, pref: 'back' },
  hook:   { f: 'mon', cost: 120, n: 1, hp: 580, ar: 2, dm: 33.5, cd: 1.1, rg: 8, sp: 6, sz: 3.6, row: 1, hook: 5 },
  para:   { f: 'mon', cost: 100, n: 4, hp: 52, ar: 1, dm: 7.5, cd: 1.3, rg: 38, sp: 8, sz: 2.1, row: 1, infect: 6 },
  howler: { f: 'mon', cost: 110, n: 1, hp: 620, ar: 2, dm: 27.5, cd: 1.0, rg: 5, sp: 9, sz: 3.6, row: 0, fear: 5 },
  bramble:{ f: 'pla', cost: 100, n: 2, hp: 188, ar: 1, dm: 10.6, cd: 2.6, rg: 50, sp: 5, sz: 2.4, row: 2, lob: 0.7, splash: 4, zone: 6 },
  sun:    { f: 'pla', cost: 130, n: 1, hp: 230, ar: 0, dm: 68, cd: 5, rg: 120, sp: 4, sz: 2.8, row: 3, line: 3 },
  trap:   { f: 'pla', cost: 100, n: 3, hp: 192, ar: 1, dm: 36.5, cd: 1.6, rg: 5, sp: 7, sz: 2.8, row: 0, hide: 1, rootB: 1.2 },
  mycel:  { f: 'pla', cost: 105, n: 2, hp: 270, ar: 0, dm: 14.2, cd: 1.6, rg: 28, sp: 6, sz: 2.4, row: 1, link: 0.3 },
  puff:   { f: 'pla', cost: 95, n: 4, hp: 87, ar: 0, dm: 33.5, cd: 1.9, rg: 4, sp: 14, sz: 2.2, row: 1, fly: 1, splash: 6, pref: 'cluster' },
  sprout: { f: 'pla', cost: 115, n: 1, hp: 330, ar: 0, dm: 22.5, cd: 1.4, rg: 34, sp: 6, sz: 2.6, row: 3, raise: 2.3 },
  // 소환물
  gun:    { f: 'mil', tok: 1, cost: 26, n: 1, hp: 152, ar: 3, dm: 7.6, cd: 0.4, rg: 40, sp: 0, sz: 2.2, row: 1 },
  ghost:  { f: 'psy', tok: 1, cost: 8, n: 1, hp: 44.5, ar: 0, dm: 0, cd: 1, rg: 20, sp: 8, sz: 2, row: 0, taunt: 1 },
};
/* 상점에 나오는 유닛만, 종족별로 */
const SHOP = f => Object.keys(UNITS).filter(u => UNITS[u].f === f && !UNITS[u].tok);

const ORDERS = {
  adv:   { },
  hold:  { },
  flank: { },
};

/* 개량. 투자한 점수만큼의 병력을 한 몸에 모으는 방식이라, 어떤 유닛을 올려도 투자 효율이 비슷하다. */
const TIERS = {
  elite: { cost: 60, slots: 2, max: 4, hpE: 0.82, dpE: 0.6, ar: 1, cc: 0.75, scale: 1.25 },
  boss:  { cost: 160, slots: 3, max: 2, hpE: 0.8, dpE: 0.62, ar: 2, cc: 0.5, scale: 1.6 },
};

/* pct: 그 모델의 가치(기본 점수 + 승급 비용)에 대한 비율로 값을 매긴다. */
const TRAITS = {
  plate:  { pct: .18 },
  tough:  { pct: .18 },
  fury:   { pct: .17 },
  pierce: { pct: .07 },
  reach:  { pct: .12 },
  swift:  { pct: .05 },
  drain:  { pct: .15 },
  blast:  { pct: .16 },
  revive: { pct: .21 },
  drop:   { pct: .10 },
  barbs:  { pct: .08 },
  chill:  { pct: .09 },
};
const AURAS = {
  lead:   { cost: 40 },
  ward:   { cost: 40 },
  dread:  { cost: 40 },
  summon: { cost: 45 },
};
const LOOK = {
  colors: ['#c8443c', '#e8873a', '#edc84b', '#7d8a55', '#4f9a4e', '#2f8f8a', '#4c8fd0', '#6a63c9', '#9a4fb0', '#e27aa6', '#8a5a3c', '#3b3a45', '#8f949e', '#f1ece0'],
};

/* 이름과 설명은 text.js 에서 가져온다 */
const TX = typeof module !== 'undefined' ? require('./text.js').TEXT : TEXT;
for (const [o, t] of [[FACTIONS, TX.factions], [UNITS, TX.units], [ORDERS, TX.orders], [TIERS, TX.tiers], [TRAITS, TX.traits], [AURAS, TX.auras]]) for (const k in o) Object.assign(o[k], { name: k, desc: '' }, t[k]);
Object.assign(LOOK, TX.look);

const r5 = x => Math.max(5, Math.round(x / 5) * 5);
/* 특성은 겹칠수록 서로 곱해져서 세진다. 그래서 둘째는 25%, 셋째는 50% 비싸다. i: 몇 번째 특성인가 */
const STACK = [1, 1.25, 1.5];
function traitCost(uid, tier, t, i = 0) { const u = UNITS[uid]; return r5((u.cost / u.n + TIERS[tier].cost) * TRAITS[t].pct * STACK[Math.min(i, 2)]); }
function squadCost(q) {
  let c = UNITS[q.u].cost;
  if (q.tier) { c += TIERS[q.tier].cost; (q.tr || []).forEach((t, i) => { c += traitCost(q.u, q.tier, t, i); }); if (q.tier === 'boss' && q.aura) c += AURAS[q.aura].cost; }
  return c;
}
const upCost = a => a.sq.reduce((s, q) => s + squadCost(q) - UNITS[q.u].cost, 0);
const armyCost = a => a.sq.reduce((s, q) => s + squadCost(q), 0);
function armyErrors(a) {
  const e = [], cells = new Set();
  if (!FACTIONS[a.f]) return ['모르는 종족'];
  for (const q of a.sq) {
    if (!UNITS[q.u] || UNITS[q.u].tok || UNITS[q.u].f !== a.f) return ['종족에 없는 유닛'];
    if (a.sq.filter(o => o.u === q.u).length > SAME && !e.some(x => x.includes(UNITS[q.u].name))) e.push('같은 유닛은 ' + SAME + '개까지 (' + UNITS[q.u].name + ')');
    if (cells.has(q.cell) || !(q.cell >= 0 && q.cell < COLS * ROWS)) e.push('겹친 자리'); cells.add(q.cell);
    if (q.tier && (q.tr || []).length > TIERS[q.tier].slots) e.push('특성 초과');
  }
  for (const t in TIERS) if (a.sq.filter(q => q.tier === t).length > TIERS[t].max) e.push(TIERS[t].name + '는 ' + TIERS[t].max + '명까지');
  if (upCost(a) > UPCAP.v) e.push('개량 한도 ' + (upCost(a) - UPCAP.v) + '점 초과');
  if (armyCost(a) > LIMIT) e.push((armyCost(a) - LIMIT) + '점 초과');
  if (!a.sq.length) e.push('유닛이 없음');
  return e;
}
if (typeof module !== 'undefined') module.exports = { SHOP, STACK, LIMIT, SAME, UPCAP, upCost, COLS, ROWS, FACTIONS, UNITS, ORDERS, TIERS, TRAITS, AURAS, LOOK, r5, traitCost, squadCost, armyCost, armyErrors };
