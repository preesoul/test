/* 게임 수치. 종족, 유닛, 개량 규칙이 전부 여기 있다. 화면과 전투 계산이 같은 파일을 읽는다. */
const LIMIT = 2000, MAXU = 20; // MAXU: 부대는 스무 개까지
/* 판의 크기와 배치구역. 배치구역은 자기 쪽 끝의 띠이고, 자리는 늘 자기 쪽에서 본 좌표(x 0~W, y 는 뒤로 갈수록 큼)로 적는다 */
const MAP = { W: 160, H: 240, y0: 168, y1: 236 };
const PACE = 1.3; // 넓은 판에 맞춘 이동 속도 배율
const MARCH = { sp: 10, see: 48, turn: 1.5 }; // 적이 see 안에 들 때까지는 이 속도로 대형을 지켜 나아간다. 우리 편 누군가 적을 만나면 turn 초 뒤 모두 그쪽으로 돈다
const PINCER = 0.25; // 협공: 앞뒤나 양옆에서 함께 때린 적이 더 받는 피해
const FIRST = { t: 20, rate: 0.08 }; // 선공: 먼저 배치하는 대신 처음 t초 동안 공격이 rate 만큼 빠르다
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
  rifle:  { f: 'mil', cost: 80, n: 8, hp: 44, ar: 1, dm: 5.2, cd: 1.0, rg: 40, sp: 8, sz: 2, row: 1 },
  shield: { f: 'mil', cost: 90, n: 5, hp: 109, ar: 4, dm: 11.6, cd: 1.0, rg: 9, sp: 9, sz: 2.2, row: 0 },
  mortar: { f: 'mil', cost: 110, n: 3, hp: 35, ar: 0, dm: 13.7, cd: 2.8, rg: 95, min: 18, sp: 5, sz: 2.2, row: 3, splash: 8, lob: 1.0, pref: 'cluster' },
  at:     { f: 'mil', cost: 100, n: 3, hp: 33, ar: 1, dm: 37, cd: 3.0, rg: 56, sp: 6, sz: 2.1, row: 2, pref: 'big' },
  scout:  { f: 'mil', cost: 95, n: 2, hp: 230, ar: 4, dm: 6.9, cd: 0.4, rg: 32, sp: 17, sz: 3.2, row: 1, big: 1 },
  tank:   { f: 'mil', cost: 200, n: 1, hp: 570, ar: 9, dm: 35, cd: 2.2, rg: 58, sp: 6, sz: 5, row: 0, splash: 5, big: 1 },
  // 초능력자
  adept:  { f: 'psy', cost: 95, n: 6, hp: 34, sh: 26.5, ar: 0, dm: 8.1, cd: 1.15, rg: 38, sp: 8, sz: 2, row: 1 },
  blade:  { f: 'psy', cost: 110, n: 3, hp: 125, sh: 81, ar: 1, dm: 30.5, cd: 0.8, rg: 4, sp: 12, sz: 2, row: 0, pref: 'back', blink: 48 },
  warder: { f: 'psy', cost: 100, n: 2, hp: 115, sh: 94, ar: 1, dm: 10.6, cd: 1.2, rg: 30, sp: 8, sz: 2.1, row: 1, guard: 20 },
  pyro:   { f: 'psy', cost: 110, n: 2, hp: 65, sh: 38.5, ar: 0, dm: 14, cd: 1.7, rg: 34, sp: 8, sz: 2.1, row: 1, splash: 7, dot: 4.7, pref: 'cluster' },
  mind:   { f: 'psy', cost: 120, n: 1, hp: 186, sh: 164, ar: 0, dm: 70.5, cd: 2.4, rg: 52, sp: 7, sz: 2.2, row: 2, pref: 'big', stun: 1.8 },
  colos:  { f: 'psy', cost: 210, n: 1, hp: 510, sh: 310, ar: 5, dm: 32, cd: 1.5, rg: 36, sp: 7, sz: 4.8, row: 0, big: 1, splash: 4 },
  // 괴물
  swarm:  { f: 'mon', cost: 70, n: 12, hp: 39, ar: 0, dm: 6.7, cd: 0.6, rg: 3, sp: 14, sz: 1.5, row: 0 },
  leaper: { f: 'mon', cost: 95, n: 4, hp: 122, ar: 1, dm: 22, cd: 0.8, rg: 4, sp: 15, sz: 2.3, row: 0, pref: 'back', leap: 30 },
  spiner: { f: 'mon', cost: 90, n: 5, hp: 45.5, ar: 1, dm: 7.6, cd: 1.1, rg: 36, sp: 9, sz: 2.1, row: 1 },
  acid:   { f: 'mon', cost: 110, n: 2, hp: 155, ar: 2, dm: 27, cd: 2.4, rg: 62, sp: 6, sz: 2.8, row: 3, splash: 6, lob: 0.7, shred: 2, pref: 'big' },
  hive:   { f: 'mon', cost: 110, n: 1, hp: 610, ar: 3, dm: 21.5, cd: 1.5, rg: 20, sp: 5, sz: 3.6, row: 2, spawn: 2.6 },
  beast:  { f: 'mon', cost: 210, n: 1, hp: 1030, ar: 5, dm: 47.5, cd: 1.2, rg: 6, sp: 10, sz: 5.2, row: 0, splash: 5, big: 1 },
  // 지성식물
  vine:   { f: 'pla', cost: 80, n: 6, hp: 118, ar: 1, dm: 13.5, cd: 1.0, rg: 6, sp: 8, sz: 2.1, row: 0 },
  thorn:  { f: 'pla', cost: 90, n: 5, hp: 55, ar: 0, dm: 11.2, cd: 1.3, rg: 44, sp: 7, sz: 2.1, row: 2 },
  spore:  { f: 'pla', cost: 105, n: 3, hp: 102, ar: 0, dm: 8.6, cd: 2.6, rg: 66, sp: 5, sz: 2.4, row: 3, splash: 9, lob: 0.9, dot: 8.1, pref: 'cluster' },
  root:   { f: 'pla', cost: 100, n: 2, hp: 137, ar: 1, dm: 18.2, cd: 2.4, rg: 42, sp: 6, sz: 2.2, row: 1, splash: 7, rootT: 1.6, pref: 'fast' },
  bloom:  { f: 'pla', cost: 95, n: 2, hp: 93, ar: 0, heal: 26.5, cd: 1.0, rg: 30, sp: 7, sz: 2.2, row: 2 },
  treant: { f: 'pla', cost: 210, n: 1, hp: 1000, ar: 5, dm: 44.5, cd: 1.7, rg: 7, sp: 6, sz: 5.4, row: 0, splash: 5, big: 1 },
  // 2판에서 늘린 유닛. 하나마다 다른 유닛에는 없는 재주가 있다
  flamer: { f: 'mil', cost: 95, n: 3, hp: 118, ar: 2, dm: 8.4, cd: 0.5, rg: 15, sp: 9, sz: 2.2, row: 0, cone: 1, pure: 1, dot: 3.7 },
  sniper: { f: 'mil', cost: 105, n: 2, hp: 29.5, ar: 0, dm: 60, cd: 5, rg: 80, sp: 6, sz: 2, row: 3, pref: 'value', pen: 0.3 },
  engi:   { f: 'mil', cost: 110, n: 2, hp: 85, ar: 1, dm: 8.9, cd: 1.0, rg: 30, sp: 7, sz: 2.1, row: 1, build: 11 },
  drone:  { f: 'mil', cost: 90, n: 6, hp: 32, ar: 0, dm: 67.5, cd: 1.0, rg: 3, sp: 19, sz: 1.6, row: 2, fly: 1, boom: 1, splash: 7, pref: 'cluster' },
  spotter:{ f: 'mil', cost: 90, n: 2, hp: 75, ar: 1, dm: 10, cd: 1.4, rg: 58, sp: 8, sz: 2, row: 2, mark: 0.3, pref: 'big' },
  heli:   { f: 'mil', cost: 200, n: 1, hp: 610, ar: 3, dm: 33, cd: 0.75, rg: 38, sp: 13, sz: 4.4, row: 2, fly: 1, big: 1, kite: 18, splash: 3 },
  mirage: { f: 'psy', cost: 105, n: 2, hp: 68, sh: 48, ar: 0, dm: 10.6, cd: 1.3, rg: 34, sp: 8, sz: 2.1, row: 2, decoy: 9 },
  grav:   { f: 'psy', cost: 120, n: 1, hp: 270, sh: 188, ar: 0, dm: 30.5, cd: 3.4, rg: 52, sp: 7, sz: 2.2, row: 2, splash: 13, pull: 0.6, pref: 'cluster' },
  chrono: { f: 'psy', cost: 110, n: 2, hp: 131, sh: 92, ar: 0, dm: 14.5, cd: 1.2, rg: 32, sp: 8, sz: 2.1, row: 1, haste: 0.22 },
  storm:  { f: 'psy', cost: 115, n: 3, hp: 45.5, sh: 34, ar: 0, dm: 12.6, cd: 1.6, rg: 34, sp: 10, sz: 2.1, row: 1, fly: 1, chain: 4 },
  beam:   { f: 'psy', cost: 110, n: 2, hp: 94, sh: 66, ar: 0, dm: 4.7, cd: 0.35, rg: 38, sp: 7, sz: 2.1, row: 2, ramp: 5, pure: 1, pref: 'big' },
  puppet: { f: 'psy', cost: 125, n: 1, hp: 210, sh: 173, ar: 0, dm: 21.5, cd: 3.2, rg: 50, sp: 7, sz: 2.2, row: 3, charm: 4.4, pref: 'value' },
  burrow: { f: 'mon', cost: 120, n: 2, hp: 200, ar: 3, dm: 24, cd: 0.9, rg: 4, sp: 11, sz: 3, row: 0, dig: 6 },
  gulper: { f: 'mon', cost: 135, n: 1, hp: 620, ar: 3, dm: 28, cd: 1.1, rg: 5, sp: 9, sz: 4.2, row: 0, big: 1, gulp: 5 },
  wing:   { f: 'mon', cost: 100, n: 4, hp: 70, ar: 1, dm: 45.5, cd: 2.4, rg: 4, sp: 19, sz: 2.3, row: 1, fly: 1, swoop: 1, pref: 'back' },
  hook:   { f: 'mon', cost: 120, n: 1, hp: 590, ar: 2, dm: 34, cd: 1.1, rg: 8, sp: 6, sz: 3.6, row: 1, hook: 5 },
  para:   { f: 'mon', cost: 100, n: 4, hp: 53, ar: 1, dm: 7.6, cd: 1.3, rg: 38, sp: 8, sz: 2.1, row: 1, infect: 6 },
  howler: { f: 'mon', cost: 110, n: 1, hp: 630, ar: 2, dm: 28, cd: 1.0, rg: 5, sp: 9, sz: 3.6, row: 0, fear: 5 },
  bramble:{ f: 'pla', cost: 100, n: 2, hp: 187, ar: 1, dm: 10.6, cd: 2.6, rg: 50, sp: 5, sz: 2.4, row: 2, lob: 0.7, splash: 4, zone: 6 },
  sun:    { f: 'pla', cost: 130, n: 1, hp: 230, ar: 0, dm: 67, cd: 5, rg: 120, sp: 4, sz: 2.8, row: 3, line: 3 },
  trap:   { f: 'pla', cost: 100, n: 3, hp: 191, ar: 1, dm: 37, cd: 1.6, rg: 5, sp: 7, sz: 2.8, row: 0, hide: 1, rootB: 1.2 },
  mycel:  { f: 'pla', cost: 105, n: 2, hp: 260, ar: 0, dm: 14, cd: 1.6, rg: 28, sp: 6, sz: 2.4, row: 1, link: 0.3 },
  puff:   { f: 'pla', cost: 95, n: 4, hp: 87, ar: 0, dm: 34, cd: 1.9, rg: 4, sp: 14, sz: 2.2, row: 1, fly: 1, splash: 6, pref: 'cluster' },
  sprout: { f: 'pla', cost: 115, n: 1, hp: 320, ar: 0, dm: 22, cd: 1.4, rg: 34, sp: 6, sz: 2.6, row: 3, raise: 2.3 },
  // 소환물
  gun:    { f: 'mil', tok: 1, cost: 26, n: 1, hp: 158, ar: 3, dm: 7.9, cd: 0.4, rg: 40, sp: 0, sz: 2.2, row: 1 },
  ghost:  { f: 'psy', tok: 1, cost: 8, n: 1, hp: 43, ar: 0, dm: 0, cd: 1, rg: 20, sp: 8, sz: 2, row: 0, taunt: 1 },
};
/* 상점에 나오는 유닛만, 종족별로 */
const SHOP = f => Object.keys(UNITS).filter(u => UNITS[u].f === f && !UNITS[u].tok);

/* 편성 화면에서 묶는 역할. 이름은 text.js 의 roles. 싸움에는 영향이 없다 */
const ROLES = {
  line: ['rifle', 'shield', 'adept', 'swarm', 'spiner', 'vine', 'thorn'],
  rush: ['flamer', 'drone', 'blade', 'storm', 'leaper', 'burrow', 'wing', 'trap', 'puff'],
  fire: ['mortar', 'at', 'sniper', 'pyro', 'mind', 'beam', 'acid', 'para', 'spore', 'sun', 'bramble'],
  aid: ['engi', 'spotter', 'warder', 'mirage', 'grav', 'chrono', 'puppet', 'hive', 'howler', 'hook', 'root', 'bloom', 'mycel', 'sprout'],
  big: ['scout', 'tank', 'heli', 'colos', 'beast', 'gulper', 'treant'],
};
const roleOf = u => Object.keys(ROLES).find(r => ROLES[r].includes(u));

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
/* 디태치먼트: 종족마다 셋. 아미에 하나를 골라 싸우는 방식을 바꾼다. 효과는 sim.js 가 이 수치를 읽어 계산한다.
   아미 코드가 순서 번호로 적으므로 새 것은 맨 끝에 붙인다. 종족의 첫 줄이 기본값이고, 옛 저장과 옛 코드는 기본값을 쓴다. */
const DETS = {
  base:   { f: 'mil', rg: .2, def: .18 },             // 멈춰 쏘는 동안 사거리와 방어
  armor:  { f: 'mil', sp: .3, r: 18, cov: .5 },       // 차량은 움직여도 거치 사격, 곁의 보병을 가려 줌
  focus:  { f: 'mil', per: .06, max: 5 },              // 여러 부대가 한 적을 쏠수록 세짐
  veil:   { f: 'psy', rate: .15 },                     // 보호막이 남아 있는 동안 공격 속도
  slip:   { f: 'psy', at: .3, back: 16, sh: 0, rest: 1.5 },      // 위험하면 한 번 뒤로 순간이동
  choir:  { f: 'psy', time: .35, dmg: .22 },            // 묶는 시간과 묶인 적이 받는 피해
  tide:   { f: 'mon', wait: 6, part: .6 },             // 전멸한 떼가 절반으로 다시 옴
  tunnel: { f: 'mon', at: 5, arm: 4 },                         // 우회 부대가 땅굴로 감
  apex:   { f: 'mon', heal: .06, up: .05, max: .4 },   // 큰 괴물이 잡을수록 강해짐
  spread: { f: 'pla', t: 6, r: 6, dps: 6 },            // 쓰러진 자리에 가시밭
  deep:   { f: 'pla', regen: 3, def: .15 },             // 제자리에서 버티면 재생과 방어
  walk:   { f: 'pla', sp: .65, hold: 2.4 },             // 빨리 걷고 처음 때린 적을 묶음
};
const detsOf = f => Object.keys(DETS).filter(d => DETS[d].f === f);

/* 전장. 한쪽 절반만 적으면 판을 반 바퀴 돌린 자리에 똑같은 것이 놓여서 두 쪽이 언제나 같은 조건이다.
   ruin(폐허: 가운데 x, y, 너비, 높이), rock(바위: x, y, 반지름), mire(늪: x, y, 가로 반지름, 세로 반지름). 비행 유닛은 셋 다 무시한다.
   아래쪽 배치구역은 y 168~236, 가운데 싸움터는 y 72~168. 새 전장은 맨 끝에 붙인다. */
const GROUND = { cover: .3, big: .7, mire: .6 };
const FIELDS = [
  { id: 'open', half: [['ruin', 40, 186, 26, 15], ['ruin', 122, 204, 26, 15], ['ruin', 80, 120, 26, 16], ['ruin', 24, 138, 18, 12]] },
  { id: 'twin', half: [['rock', 42, 120, 11], ['ruin', 80, 180, 28, 15], ['ruin', 22, 204, 24, 15], ['ruin', 138, 190, 24, 15], ['mire', 80, 142, 15, 7]] },
  { id: 'town', half: [['ruin', 28, 182, 28, 16], ['ruin', 92, 178, 28, 16], ['ruin', 132, 206, 26, 16], ['ruin', 58, 212, 24, 14], ['ruin', 34, 130, 26, 17], ['ruin', 80, 120, 22, 16], ['ruin', 112, 146, 20, 13]] },
  { id: 'marsh', half: [['mire', 80, 120, 44, 13], ['mire', 28, 156, 17, 8], ['ruin', 44, 182, 26, 15], ['ruin', 128, 188, 26, 15]] },
  { id: 'pass', half: [['rock', 80, 120, 12], ['rock', 28, 112, 9], ['rock', 116, 150, 7], ['ruin', 40, 188, 26, 15], ['ruin', 104, 180, 26, 15]] },
  { id: 'ford', half: [['mire', 34, 130, 25, 11], ['rock', 64, 106, 8], ['rock', 120, 158, 7], ['ruin', 78, 190, 28, 16], ['ruin', 20, 214, 24, 15], ['ruin', 140, 180, 22, 14]] },
];
for (const m of FIELDS) { m.p = []; for (const [k, x, y, a, b] of m.half) for (const s of x * 2 === MAP.W && y * 2 === MAP.H ? [0] : [0, 1]) m.p.push({ k, x: s ? MAP.W - x : x, y: s ? MAP.H - y : y, a, b: b || a }); }

const LOOK = {
  colors: ['#c8443c', '#e8873a', '#edc84b', '#7d8a55', '#4f9a4e', '#2f8f8a', '#4c8fd0', '#6a63c9', '#9a4fb0', '#e27aa6', '#8a5a3c', '#3b3a45', '#8f949e', '#f1ece0'],
};

/* 이름과 설명은 text.js 에서 가져온다 */
const TX = typeof module !== 'undefined' ? require('./text.js').TEXT : TEXT;
for (const [o, t] of [[FACTIONS, TX.factions], [UNITS, TX.units], [ORDERS, TX.orders], [TIERS, TX.tiers], [TRAITS, TX.traits], [AURAS, TX.auras], [DETS, TX.dets]]) for (const k in o) Object.assign(o[k], { name: k, desc: '' }, t[k]);
Object.assign(LOOK, TX.look); for (const m of FIELDS) Object.assign(m, { name: m.id, desc: '' }, TX.fields[m.id]);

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
  const e = [];
  if (!FACTIONS[a.f]) return ['모르는 종족'];
  if (a.d && (!DETS[a.d] || DETS[a.d].f !== a.f)) return ['종족에 없는 디태치먼트'];
  for (const q of a.sq) {
    if (!UNITS[q.u] || UNITS[q.u].tok || UNITS[q.u].f !== a.f) return ['종족에 없는 유닛'];
    if (a.sq.filter(o => o.u === q.u).length > SAME && !e.some(x => x.includes(UNITS[q.u].name))) e.push('같은 유닛은 ' + SAME + '개까지 (' + UNITS[q.u].name + ')');
    if (q.tier && (q.tr || []).length > TIERS[q.tier].slots) e.push('특성 초과');
  }
  for (const t in TIERS) if (a.sq.filter(q => q.tier === t).length > TIERS[t].max) e.push(TIERS[t].name + '는 ' + TIERS[t].max + '명까지');
  if (upCost(a) > UPCAP.v) e.push('개량 한도 ' + (upCost(a) - UPCAP.v) + '점 초과');
  if (armyCost(a) > LIMIT) e.push((armyCost(a) - LIMIT) + '점 초과');
  if (a.sq.length > MAXU) e.push('부대는 ' + MAXU + '개까지');
  if (!a.sq.length) e.push('유닛이 없음');
  return e;
}
/* 남은 점수를 딱 맞게 채운다: 남은 부대 수와 '같은 유닛 셋' 규칙 안에서 합이 남은 점수에 가장 가까운 유닛 묶음을 찾는다. R: 0과 1 사이 난수 */
function topUp(a, R, pool = SHOP(a.f)) {
  const left = LIMIT - armyCost(a), free = MAXU - a.sq.length, cap = {}; for (const u of pool) cap[u] = SAME - a.sq.filter(q => q.u === u).length;
  const ord = pool.map(u => [R(), u]).sort((x, y) => x[0] - y[0]).map(x => x[1]); let best = null, bs = -1, n = 0;
  const go = (i, sum, set) => { if (sum > bs) { bs = sum; best = set.slice(); } if (bs === left || n++ > 4000) return; if (set.length >= free) return; for (let j = i; j < ord.length; j++) { const u = ord[j], c = UNITS[u].cost; if (sum + c > left || set.filter(x => x === u).length >= cap[u]) continue; set.push(u); go(j, sum + c, set); set.pop(); if (bs === left) return; } };
  go(0, 0, []); return { add: best || [], left: left - Math.max(0, bs) };
}
/* 아미를 LIMIT 에 가깝게(10점 이내) 채운다. add(u): 유닛 하나를 놓는 함수, keep: 앞에서부터 건드리지 않을 부대 수. 안 맞으면 뒤에 놓은 기본 유닛을 하나씩 빼고 다시 맞춘다 */
function complete(a, R, add, keep = 0) {
  for (let i = 0; i < 16; i++) {
    const t = topUp(a, R); if (t.left <= 10 || i === 15) { t.add.forEach(add); return; }
    const c = a.sq.map((q, j) => j).filter(j => j >= keep && !a.sq[j].tier); if (!c.length) { t.add.forEach(add); return; } a.sq.splice(c[(R() * c.length) | 0], 1);
  }
}
if (typeof module !== 'undefined') module.exports = { ROLES, roleOf, complete, DETS, detsOf, GROUND, FIELDS, topUp, SHOP, STACK, LIMIT, SAME, UPCAP, upCost, MAXU, MAP, PACE, FIRST, MARCH, PINCER, FACTIONS, UNITS, ORDERS, TIERS, TRAITS, AURAS, LOOK, r5, traitCost, squadCost, armyCost, armyErrors };
