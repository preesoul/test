/* 부품 자료. 부품은 모두 '효과 블록'(fx)의 묶음일 뿐이고, 전투 계산(sim.js)은 부품 이름을 모른다. 새 부품은 여기에 한 줄 적으면 된다.
   이름과 설명은 text.js, 값(코스트)은 costs.js 에 있다. costs.js 는 test/price.js 가 가상 전투로 재서 만든다. 손으로 고치지 않는다.
   순서를 바꾸지 말 것: 설계 글자가 부품을 순서 번호로 적는다. 새 것은 맨 끝에 붙인다.
   관절: S 어깨, H 골반, B 등, N 목, C 속.  자리: hi 위, mid 가운데, lo 아래, re 뒤, in 속
   need: 붙는 데 필요한 관절, give: 새로 내주는 관절 [종류, 자리('=' 이면 붙은 자리 그대로), 끝에서 x, y, 뻗는 방향], w: 무게, tech: 다른 종족이 들여올 수 있는 기술, x: 들여온 기술 */
// sc: 부품 세기의 배수, pr: 값의 배수 (큰 몸은 한데 모인 힘이라 조금 더 비싸다)
// ev: 회피의 바탕. 작을수록 잘 피한다
const SIZE = {
  s: { ev: .2, sc: 1,   pr: 1,   load: 5,  max: 12, cc: 1,   sz: 1.8, sp: 1.08, pk: .8,  body: 2 },
  m: { ev: .14, sc: 2.2, pr: 2.2, load: 8,  max: 8,  cc: .9,  sz: 2.5, sp: 1,    pk: 1,   body: 3 },
  l: { ev: .05, sc: 4.7, pr: 5.9, load: 12, max: 3,  cc: .7,  sz: 4,   sp: .94,  pk: 1.3, body: 5, big: 1 },
  g: { ev: 0, sc: 9.6, pr: 16, load: 18, max: 1,  cc: .45, sz: 5.6, sp: .88,  pk: 1.7, body: 8, big: 1, boss: 1 },
};
const RULE = { k: 1, parts: 16, giants: 2, models: 110, same: 3 }; // k: 값 전체의 배율(원정은 run.js 가 올린다), 유닛 하나의 부품 수, 아미의 초대형 수, 모델 수, 같은 설계의 부대 수
/* 다른 종족의 기술 들여오기: 기술마다 show 개의 후보가 나오고 keep 개만 고른다. 아미에 max 가지까지 */
const IMPORT = { show: 3, keep: 1, max: 2 };
/* 인핸스먼트. 개체 하나에만 붙는다. 설계 글자 앞에 ^글자들 로 적는다. 배수이고, ar 와 regen, suck 은 더하기, flip 은 한 번 되살아남, haste 는 곁의 아군.
   값은 그 개체 값의 pct 배. 값(pct)은 ltest/enh.js 가 가상 전투로 잰 것이다. w 는 워로드 표시: 깃발만 달고 힘은 그대로다 */
const ENH = {
  w: { flag: 1, pct: 0 },
  p: { acc: .1, pen: .12, pct: .1 }, d: { ev: .12, pct: .1 },
  t: { hp: 1.35, pct: 0.2 }, f: { dm: 1.3, pct: 0.18 }, s: { sp: 1.3, pct: 0.05 }, a: { ar: 1.5, pct: 0.14 }, r: { regen: .015, pct: 0.05 }, g: { rg: 1.2, pct: 0.1 }, v: { suck: .2, pct: 0.07 }, l: { flip: 1, pct: 0.09 }, c: { haste: .12, pct: 0.07 },
};
const JOINTS = ['S', 'H', 'B', 'N', 'C'];

/* 몸통. j: 관절 [종류, 자리, x, y, 뻗는 방향(도, 0 앞 90 아래 180 뒤 270 위), 뒤쪽이면 1] */
const BODIES = {
  soldier: { f: 'hum', s: 's', hp: 60, ar: 1, art: 'man', j: [['S', 'mid', 5, -6, 25], ['S', 'mid', -4, -6, 25, 1], ['H', 'lo', 4, 9, 90], ['H', 'lo', -4, 9, 90, 1], ['B', 're', -9, -4, 200], ['C', 'in', 0, 2, 0]] },
  trooper: { f: 'hum', s: 'm', hp: 100, ar: 2.5, art: 'suit', j: [['S', 'mid', 8, -9, 20], ['S', 'mid', -6, -9, 20, 1], ['H', 'lo', 6, 13, 90], ['H', 'lo', -6, 13, 90, 1], ['N', 'hi', 1, -31, 270], ['B', 're', -12, -7, 215], ['C', 'in', 0, 3, 0]] },
  flipper: { f: 'hum', s: 'm', hp: 96, ar: 1.5, art: 'flip', j: [['H', 'hi', 6, -14, 285], ['H', 'hi', -6, -14, 255, 1], ['S', 'lo', 8, 10, 70], ['S', 'lo', -7, 10, 100, 1], ['N', 'lo', 9, 14, 40], ['B', 're', -12, 0, 190], ['C', 'in', 0, 0, 0], ['C', 'in', -3, -7, 0]] },
  hull:    { f: 'hum', s: 'l', hp: 205, ar: 4, art: 'hull', j: [['H', 'lo', 20, 10, 90], ['H', 'lo', 7, 10, 90], ['H', 'lo', -7, 10, 90], ['H', 'lo', -20, 10, 90], ['S', 'mid', 27, -3, 0], ['B', 'hi', 8, -14, 270], ['B', 'hi', -14, -14, 250], ['N', 'mid', 20, -13, 300], ['C', 'in', -5, 0, 0], ['C', 'in', 9, 0, 0]] },
  titan:   { f: 'hum', s: 'g', hp: 370, ar: 5, art: 'titan', j: [['S', 'mid', 19, -12, 15], ['S', 'mid', -17, -12, 15, 1], ['S', 'hi', 16, -30, 330], ['S', 'hi', -14, -30, 320, 1], ['H', 'lo', 12, 25, 90], ['H', 'lo', -12, 25, 90, 1], ['N', 'hi', 2, -56, 270], ['B', 're', -25, -20, 205], ['B', 're', -25, 2, 180], ['C', 'in', 0, -12, 0], ['C', 'in', 0, 4, 0], ['C', 'in', 7, 14, 0]] },
  larva:   { f: 'bug', s: 's', hp: 60, ar: 0, art: 'larva', j: [['H', 'lo', 8, 6, 80], ['H', 'lo', 0, 6, 90], ['H', 'lo', -8, 6, 100], ['N', 'mid', 15, -5, 330], ['B', 're', -15, -5, 215], ['C', 'in', -3, -1, 0]] },
  mantis:  { f: 'bug', s: 'm', hp: 96, ar: 1, art: 'mantis', j: [['S', 'mid', 8, -13, 330], ['S', 'mid', 3, -13, 330, 1], ['H', 'lo', 5, 6, 70], ['H', 'lo', -10, 5, 110], ['N', 'hi', 14, -28, 320], ['C', 'in', -12, 0, 0]] },
  spider:  { f: 'bug', s: 'm', hp: 104, ar: 1, art: 'spider', j: [['S', 'lo', 13, 4, 45], ['S', 'lo', 6, 7, 70], ['S', 'lo', -6, 7, 110, 1], ['S', 'lo', -13, 4, 135, 1], ['N', 'mid', 18, -4, 0], ['C', 'in', -6, -4, 0], ['C', 'in', 4, 0, 0]] },
  beetle:  { f: 'bug', s: 'l', hp: 225, ar: 3, art: 'beetle', j: [['H', 'lo', 14, 12, 75], ['H', 'lo', 4, 13, 85], ['H', 'lo', -7, 13, 95], ['H', 'lo', -18, 12, 105], ['S', 'lo', 24, 8, 35], ['S', 'lo', 21, 9, 45, 1], ['N', 'mid', 31, -5, 345], ['B', 'hi', 2, -21, 270], ['B', 'hi', -16, -18, 245], ['C', 'in', -10, -4, 0], ['C', 'in', 6, -2, 0]] },
  queen:   { f: 'bug', s: 'g', hp: 410, ar: 3, art: 'queen', j: [['H', 'lo', 16, 20, 70], ['H', 'lo', 4, 22, 85], ['H', 'lo', -10, 22, 95], ['H', 'lo', -26, 20, 110], ['S', 'mid', 24, -10, 340], ['S', 'mid', 18, -12, 330, 1], ['N', 'hi', 24, -42, 315], ['N', 'hi', 8, -44, 280], ['B', 'hi', -14, -24, 260], ['B', 're', -44, -6, 195], ['C', 'in', -24, 0, 0], ['C', 'in', -8, 0, 0], ['C', 'in', 6, -4, 0]] },
  bud:     { f: 'pla', s: 's', hp: 70, ar: 0, art: 'bud', j: [['S', 'hi', 6, -9, 320], ['S', 'hi', -6, -9, 220, 1], ['H', 'lo', 0, 9, 90], ['B', 'hi', 0, -13, 270], ['C', 'in', 0, 1, 0]] },
  stalk:   { f: 'pla', s: 'm', hp: 120, ar: 0, art: 'stalk', j: [['S', 'mid', 6, -4, 350], ['S', 'hi', 5, -20, 320], ['N', 'hi', 1, -36, 285], ['H', 'lo', 0, 14, 90], ['B', 're', -7, -12, 210], ['C', 'in', 0, 4, 0]] },
  gourd:   { f: 'pla', s: 'm', hp: 136, ar: 1, art: 'gourd', j: [['B', 'hi', 0, -17, 270], ['B', 'mid', 15, -6, 330], ['B', 're', -15, -6, 210], ['H', 'lo', 7, 13, 85], ['H', 'lo', -7, 13, 95], ['C', 'in', -5, 0, 0], ['C', 'in', 5, 1, 0]] },
  trunk:   { f: 'pla', s: 'l', hp: 250, ar: 2.5, art: 'trunk', j: [['S', 'mid', 13, -8, 350], ['S', 'mid', -12, -8, 200, 1], ['S', 'hi', 12, -28, 315], ['S', 'hi', -11, -28, 225, 1], ['H', 'lo', 8, 18, 85], ['H', 'lo', -8, 18, 95], ['B', 'hi', 0, -36, 270], ['B', 're', -14, 3, 185], ['C', 'in', 0, 4, 0], ['C', 'in', 2, -14, 0]] },
  elder:   { f: 'pla', s: 'g', hp: 410, ar: 3, art: 'elder', j: [['S', 'mid', 21, -8, 350], ['S', 'mid', -20, -8, 195, 1], ['S', 'hi', 19, -36, 320], ['S', 'hi', -18, -36, 220, 1], ['N', 'hi', 13, -54, 300], ['N', 'hi', -12, -54, 240], ['H', 'lo', 15, 27, 80], ['H', 'lo', 0, 28, 90], ['H', 'lo', -15, 27, 100], ['B', 'hi', 0, -58, 270], ['B', 're', -24, 6, 185], ['B', 're', -23, -20, 200], ['C', 'in', 0, 6, 0], ['C', 'in', 0, -14, 0], ['C', 'in', 3, -30, 0]] },
};

/* 효과 블록과 각 칸이 가질 수 있는 범위. 여기에 없는 블록이나 칸은 받지 않는다. (나중에 AI 가 부품을 지어내도 이 문을 지나야 한다) */
const HITS = { burn: [0, 12], stun: [0, 2], root: [0, 3], slow: [0, 4], shred: [0, 3], pull: [0, .8], suck: [0, .8], infest: 'tok', lay: 'tok', zone: [0, 8], devour: [0, .4], mark: [0, .5], push: [0, 14] };
const BLOCKS = {
  shoot: { acc: [.3, 1.3], pen: [.1, 1.3], dm: [0, 40], cd: [.2, 8], rg: [2, 120], min: [0, 30], cone: [0, 1], line: [0, 5], chain: [0, 5], splash: [0, 14], lob: [0, 2], ramp: [0, 6], pure: [0, 1], pref: ['big', 'cluster', 'value', 'back'], hit: HITS },
  rider: { hit: HITS },                                             // 이 유닛의 모든 무기에 덧붙는 효과
  legs: { v: [0, 22], up: [0, 4], carry: [0, 5], rough: [.4, 1], even: [0, 1], ram: [0, 40], rest: [0, 4] }, // v 빠르기, up 받치는 힘, ram 들이받기, rest 멈추면 재생
  fly: { v: [4, 22], kite: [0, 20] }, dig: { t: [2, 12] }, leap: { r: [10, 60] }, blink: { r: [10, 70] }, stake: { rg: [0, .5], hp: [0, .5] },
  evade: { k: [0, .4] }, aim: { acc: [0, .3], pen: [0, .3] },       // 회피, 이 유닛의 모든 무기의 명중과 관통
  hp: { k: [0, .6] }, armor: { v: [0, 5] }, shield: { k: [0, 1.2] }, guard: { k: [0, .6] }, regen: { k: [0, .05] }, thorns: { k: [0, 1] }, stim: { k: [0, .8] }, phase: { t: [0, 4] }, hide: { k: [1, 4] }, scope: { rg: [0, .5] }, echo: { k: [0, .6] }, feast: { k: [0, .15], max: [0, 1] }, entrench: { k: [0, .5], rg: [0, .4] },
  spawn: { tok: 'tok', every: [3, 30], max: [1, 6] }, split: { tok: 'tok', n: [1, 4] }, raise: { every: [6, 30] }, grab: { every: [6, 30], r: [20, 80] }, roar: { every: [6, 30], r: [6, 20], t: [.5, 3] }, quake: { every: [5, 30], r: [6, 20], t: [.3, 2] }, seize: { every: [8, 30], t: [1, 8], r: [6, 50] }, erupt: { every: [5, 30], dm: [0, 60], r: [4, 14], rg: [10, 80], hit: HITS }, heal: { every: [.5, 6], v: [1, 30], r: [6, 40], n: [1, 5] }, trail: { every: [2, 12], t: [2, 10] },
  aura: { r: [6, 30], haste: [0, .4], link: [0, .45], slow: [0, 1], burn: [0, 10], cover: [0, .4] },
  blast: { dm: [0, 90], r: [3, 16], zone: [0, 10] },                // 쓰러질 때, 그리고 부딪치거나 솟거나 내려앉을 때 터진다
};
/* 불러내는 것들. child 새끼(제 이동과 첫 무기를 물려받음), turret 포탑(첫 무기), 나머지는 정해진 모습 */
const TOKENS = {
  child: {}, turret: {},
  ghost:    { hp: 26, v: 9, life: 13, taunt: 1, art: 'ghost' },
  gunner:   { hp: 40, v: 8, shoot: { dm: 5.5, cd: 1, rg: 34 }, art: 'gunner' },
  beetle:   { hp: 15, v: 13, life: 14, shoot: { dm: 4, cd: .8, rg: 3 }, art: 'mite' },
  larva:    { hp: 24, v: 11, shoot: { dm: 5, cd: .8, rg: 3 }, art: 'mite' },
  drone:    { hp: 18, v: 13, fly: 1, shoot: { dm: 3.6, cd: .8, rg: 22 }, art: 'drone' },
  bee:      { hp: 12, v: 15, fly: 1, shoot: { dm: 3, cd: .8, rg: 4, hit: { burn: 1.2 } }, art: 'bee' },
  mine:     { hp: 14, v: 0, hide: 1, contact: 1, life: 40, blast: { dm: 34, r: 7 }, art: 'mine' },
  shroom:   { hp: 34, v: 0, life: 18, aura: { r: 8, burn: 3.5 }, art: 'shroom' },
  podgun:   { hp: 60, v: 0, shoot: { dm: 5, cd: .9, rg: 38 }, art: 'podgun' },
  straw:    { hp: 90, v: 0, dummy: 1, art: 'straw' }, // 구경방 과녁 셋. 때려도 아프지 않다
  strawgo:  { hp: 90, v: 7, dummy: 1, shoot: { dm: .01, cd: 1, rg: 4 }, art: 'strawgo' },
  strawfly: { hp: 60, v: 5, dummy: 1, fly: 1, shoot: { dm: .01, cd: 1, rg: 4 }, art: 'strawfly' },
  seedling: { hp: 34, v: 7, shoot: { dm: 5, cd: 1, rg: 4, hit: { root: .4 } }, art: 'seedling' },
};

const PARTS = {
  /* ── 인간 ── */
  pistol:  { f: 'hum', k: 'arm', need: 'S', w: 1, tech: 'gun', art: 'gun', fx: { shoot: { dm: 5.4, cd: 1, rg: 30 } } },
  rifle:   { f: 'hum', k: 'arm', need: 'SS', w: 2, tech: 'gun', art: 'rifle', fx: { shoot: { dm: 7.6, cd: 1, rg: 42 } } },
  gatling: { f: 'hum', k: 'arm', need: 'SS', w: 3, tech: 'gun', art: 'gatling', fx: { shoot: { acc: .76, dm: 4.6, cd: .34, rg: 30 } } },
  cannon:  { f: 'hum', k: 'arm', need: 'B', w: 3, tech: 'gun', art: 'cannon', fx: { shoot: { acc: .85, pen: 1.1, dm: 16, cd: 3, rg: 54, pref: 'big' } } },
  mortar:  { f: 'hum', k: 'arm', need: 'B', w: 3, art: 'mortar', fx: { shoot: { acc: .8, dm: 8, cd: 3, rg: 92, min: 18, splash: 7, lob: 1, pref: 'cluster' } } },
  flamer:  { f: 'hum', k: 'arm', need: 'S', w: 2, art: 'flamer', fx: { shoot: { dm: 3.2, cd: .5, rg: 14, cone: 1, pure: 1, hit: { burn: 1.8 } } } },
  blade:   { f: 'hum', k: 'arm', need: 'S', w: 1, art: 'blade', fx: { shoot: { dm: 18, cd: .85, rg: 4 } } },
  shield:  { f: 'hum', k: 'organ', one: 1, need: 'S', w: 2, art: 'shield', fx: { guard: { k: .38 } } },
  boots:   { f: 'hum', k: 'leg', need: 'H', w: 0, art: 'boot', fx: { legs: { v: 9, up: 1, carry: 1 } } },
  wheels:  { f: 'hum', k: 'leg', need: 'H', w: 0, art: 'wheel', fx: { evade: { k: .03 }, legs: { v: 16, up: 1, carry: 0, rough: .55, ram: 7 } } },
  tracks:  { f: 'hum', k: 'leg', need: 'HH', w: 0, art: 'track', fx: { legs: { v: 7, up: 3, carry: 4, even: 1 }, armor: { v: 1 } } },
  rotor:   { f: 'hum', k: 'leg', one: 1, need: 'B', w: 2, art: 'rotor', fx: { evade: { k: .04 }, fly: { v: 13, kite: 14 } } },
  tele:    { f: 'hum', k: 'leg', one: 1, need: 'C', w: 1, tech: 'psi', art: 'core:#8d78ff:blink', fx: { evade: { k: .06 }, blink: { r: 45 } } },
  mind:    { f: 'hum', k: 'arm', need: 'N', w: 2, tech: 'psi', art: 'mind', fx: { shoot: { acc: 1.1, pen: .95, dm: 6, cd: 3.8, rg: 44, pref: 'big', hit: { stun: .8 } } } },
  spark:   { f: 'hum', k: 'arm', need: 'S', w: 2, tech: 'psi', art: 'spark', fx: { shoot: { pen: .85, dm: 5.6, cd: 1.6, rg: 30, chain: 3 } } },
  ward:    { f: 'hum', k: 'organ', one: 1, need: 'C', w: 1, tech: 'psi', art: 'core:#7ee3e0:ring', fx: { shield: { k: .5 } } },
  boom:    { f: 'hum', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#ff5a3c:fuse', fx: { blast: { dm: 40, r: 7 } } },
  radio:   { f: 'hum', k: 'organ', one: 1, need: 'B', w: 1, art: 'radio', fx: { aura: { r: 20, haste: .2 } } },
  turret:  { f: 'hum', k: 'organ', one: 1, need: 'B', w: 2, art: 'crate', fx: { spawn: { tok: 'turret', every: 13, max: 2 } } },
  stim:    { f: 'hum', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#ffd054:bolt', fx: { stim: { k: .45 } } },
  scope:   { f: 'hum', k: 'organ', one: 1, need: 'N', w: 1, art: 'scope', fx: { aim: { acc: .1, pen: .06 }, scope: { rg: .25 } } },
  twinarm: { f: 'hum', k: 'link', need: 'S', w: 1, art: 'limb:#6f7681:12', give: [['S', '=', 2, -6, -30], ['S', '=', 2, 6, 30]], fx: {} },
  gunrack: { f: 'hum', k: 'link', need: 'B', w: 1, art: 'limb:#6f7681:14', give: [['S', '=', 3, -3, 0], ['S', '=', -3, 3, 0]], fx: {} },
  hipmount:{ f: 'hum', k: 'link', need: 'H', w: 0, art: 'limb:#6f7681:8', give: [['S', '=', 0, 2, 'in']], fx: {} },
  /* ── 벌레 ── */
  claw:    { f: 'bug', k: 'arm', need: 'S', w: 1, art: 'claw', fx: { shoot: { dm: 12.5, cd: .6, rg: 3 } } },
  feeler:  { f: 'bug', k: 'arm', need: 'N', w: 1, art: 'feeler', fx: { shoot: { dm: 7.5, cd: 1.1, rg: 10, cone: 1 } } },
  jaw:     { f: 'bug', k: 'arm', need: 'N', w: 2, art: 'jaw', fx: { shoot: { dm: 22, cd: 1.5, rg: 3.5, hit: { suck: .25 } } } },
  spit:    { f: 'bug', k: 'arm', need: 'N', w: 2, art: 'spit', fx: { shoot: { pen: .95, dm: 7.5, cd: 2.4, rg: 52, splash: 5.5, lob: .7, pref: 'big', hit: { shred: 1 } } } },
  sting:   { f: 'bug', k: 'arm', need: 'B', w: 1, art: 'sting', fx: { shoot: { pen: .9, dm: 3, cd: 1.3, rg: 28, hit: { burn: 3.4 } } } },
  spines:  { f: 'bug', k: 'arm', need: 'B', w: 2, art: 'spines', fx: { shoot: { dm: 4.4, cd: .75, rg: 36 } } },
  scuttle: { f: 'bug', k: 'leg', need: 'H', w: 0, art: 'bugleg', fx: { evade: { k: .015 }, legs: { v: 13.5, up: .8, carry: .5 } } },
  hopper:  { f: 'bug', k: 'leg', need: 'HH', w: 0, art: 'hopleg', fx: { evade: { k: .08 }, legs: { v: 10, up: 1.8, carry: 1 }, leap: { r: 34 } } },
  digger:  { f: 'bug', k: 'leg', need: 'HH', w: 1, tech: 'burrow', art: 'digleg', fx: { legs: { v: 8, up: 2, carry: 1 }, dig: { t: 6 } } },
  wings:   { f: 'bug', k: 'leg', one: 1, need: 'SS', w: 1, art: 'wing', fx: { evade: { k: .08 }, fly: { v: 15 } } },
  brood:   { f: 'bug', k: 'organ', one: 1, need: 'C', w: 2, tech: 'egg', art: 'core:#f0d9a8:egg', fx: { spawn: { tok: 'child', every: 11, max: 4 } } },
  litter:  { f: 'bug', k: 'organ', one: 1, need: 'C', w: 1, tech: 'egg', art: 'core:#e8a0a0:egg', fx: { split: { tok: 'child', n: 2 } } },
  leech:   { f: 'bug', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#d8433b:drop', fx: { rider: { hit: { suck: .28 } } } },
  roar:    { f: 'bug', k: 'organ', one: 1, need: 'N', w: 1, art: 'horn', fx: { roar: { every: 11, r: 14, t: 2.2 } } },
  hook:    { f: 'bug', k: 'organ', one: 1, need: 'S', w: 1, art: 'hook', fx: { grab: { every: 13, r: 60 } } },
  shell:   { f: 'bug', k: 'organ', one: 1, need: 'B', w: 1, art: 'shell', fx: { hp: { k: .14 }, armor: { v: 1.6 } } },
  camo:    { f: 'bug', k: 'organ', one: 1, need: 'B', w: 1, art: 'scales', fx: { evade: { k: .1 }, hide: { k: 3.4 } } },
  barbs:   { f: 'bug', k: 'organ', one: 1, need: 'B', w: 1, art: 'barbs', fx: { thorns: { k: .45 } } },
  musk:    { f: 'bug', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#a5e07c:cloud', fx: { aura: { r: 7.5, burn: 6.5 } } },
  molt:    { f: 'bug', k: 'organ', one: 1, need: 'C', w: 1, tech: 'burrow', art: 'core:#fff1c4:ring', fx: { phase: { t: 2 } } },
  forkneck:{ f: 'bug', k: 'link', need: 'N', w: 1, art: 'limb:M:11', give: [['N', '=', 2, -5, -35], ['N', '=', 3, 5, 25]], fx: {} },
  segment: { f: 'bug', k: 'link', need: 'B', w: 2, art: 'seg', give: [['H', 'lo', -6, 9, 'dn'], ['H', 'lo', 4, 9, 'dn'], ['C', 'in', 0, 0, 0]], fx: { hp: { k: .1 } } },
  palp:    { f: 'bug', k: 'link', need: 'H', w: 0, art: 'limb:M:9', give: [['S', '=', 0, 2, 'in']], fx: {} },
  prolegs: { f: 'bug', k: 'link', need: 'S', w: 0, art: 'limb:M:7', give: [['H', '=', 0, 2, 'dn']], fx: {} },
  /* ── 식물 ── */
  vine:    { f: 'pla', k: 'arm', need: 'S', w: 1, art: 'vine', fx: { shoot: { dm: 12.5, cd: 1.1, rg: 7, hit: { root: .45 } } } },
  thorn:   { f: 'pla', k: 'arm', need: 'S', w: 1, art: 'thorngun', fx: { shoot: { acc: .97, dm: 6, cd: 1.3, rg: 38 } } },
  flytrap: { f: 'pla', k: 'arm', need: 'S', w: 2, art: 'flytrap', fx: { shoot: { dm: 21, cd: 1.6, rg: 4.5, hit: { devour: .12 } } } },
  sap:     { f: 'pla', k: 'arm', need: 'N', w: 1, art: 'bell', fx: { shoot: { pen: .95, dm: 4.2, cd: 1.5, rg: 34, splash: 5, hit: { slow: 2 } } } },
  sunray:  { f: 'pla', k: 'arm', need: 'N', w: 3, art: 'sunflower', fx: { shoot: { acc: 1, pen: 1, dm: 10, cd: 5, rg: 96, line: 2.6 } } },
  spore:   { f: 'pla', k: 'arm', need: 'B', w: 2, tech: 'spore', art: 'sporegun', fx: { shoot: { dm: 3.4, cd: 2.6, rg: 62, splash: 8, lob: .9, pref: 'cluster', hit: { burn: 3.2 } } } },
  pod:     { f: 'pla', k: 'arm', need: 'B', w: 2, art: 'pod', fx: { shoot: { dm: 6, cd: 2.6, rg: 28, splash: 4.5, lob: .5, hit: { zone: 4 } } } },
  roots:   { f: 'pla', k: 'leg', need: 'H', w: 0, tech: 'root', art: 'rootleg', fx: { legs: { v: 7.5, up: 1.4, carry: 2, rest: .8 } } },
  anchor:  { f: 'pla', k: 'leg', one: 1, need: 'H', w: 0, tech: 'root', art: 'stake', fx: { stake: { rg: .22, hp: .3 }, legs: { v: 0, up: 0, carry: 4 } } },
  tumble:  { f: 'pla', k: 'leg', need: 'HH', w: 0, art: 'tumble', fx: { legs: { v: 12, up: 2, carry: 1, ram: 20 } } },
  drift:   { f: 'pla', k: 'leg', one: 1, need: 'B', w: 1, art: 'fluff', fx: { evade: { k: .1 }, fly: { v: 7.5 } } },
  bloom:   { f: 'pla', k: 'organ', one: 1, need: 'B', w: 1, art: 'bloom', fx: { heal: { every: 1.2, v: 5, r: 22, n: 2 } } },
  netroot: { f: 'pla', k: 'organ', one: 1, need: 'H', w: 0, tech: 'root', art: 'netroot', fx: { aura: { r: 18, link: .26 }, legs: { v: 5, up: .7, carry: 1 } } },
  juice:   { f: 'pla', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#8be06a:drop', fx: { regen: { k: .018 } } },
  sprout:  { f: 'pla', k: 'organ', one: 1, need: 'C', w: 2, art: 'core:#8be06a:leaf', fx: { raise: { every: 13 } } },
  bark:    { f: 'pla', k: 'organ', one: 1, need: 'B', w: 1, art: 'bark', fx: { hp: { k: .22 }, armor: { v: .8 } } },
  seedbomb:{ f: 'pla', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#f286a5:fuse', fx: { blast: { dm: 20, r: 7, zone: 6 } } },
  puff:    { f: 'pla', k: 'organ', one: 1, need: 'C', w: 1, tech: 'spore', art: 'core:#d7c65a:cloud', fx: { aura: { r: 9, burn: 5 } } },
  branch:  { f: 'pla', k: 'link', need: 'S', w: 0, art: 'limb:#7a5536:13', give: [['S', '=', 3, -5, -30], ['S', '=', 3, 5, 25]], fx: {} },
  crown:   { f: 'pla', k: 'link', need: 'B', w: 1, art: 'limb:#7a5536:14', give: [['S', '=', 4, 0, 0], ['N', '=', -3, -3, -20]], fx: {} },
  taproot: { f: 'pla', k: 'link', need: 'H', w: 0, art: 'limb:#7a5536:7', give: [['H', 'lo', 5, 1, 'dn'], ['H', 'lo', -5, 1, 'dn']], fx: {} },
  sidebud: { f: 'pla', k: 'link', need: 'S', w: 0, art: 'limb:#7a5536:8', give: [['B', '=', 1, 0, 0]], fx: {} },

  /* ── 들여온 기술. 종족마다 다른 종족 기술 하나에 후보 셋 ── */
  // 벌레 ← 총, 초능력, 포자, 뿌리
  xAcidTube: { f: 'bug', x: 'gun', k: 'arm', need: 'B', w: 2, art: 'tube:#c3e04f', fx: { shoot: { dm: 4, cd: .9, rg: 36, hit: { burn: 1.6, shred: .2 } } } },
  xPuppeteer:{ f: 'bug', x: 'gun', k: 'organ', one: 1, need: 'N', w: 1, art: 'puppet', fx: { spawn: { tok: 'gunner', every: 18, max: 1 }, rider: { hit: { infest: 'gunner' } } } },
  xBeetleGun:{ f: 'bug', x: 'gun', k: 'arm', need: 'B', w: 2, art: 'hive:#a83f55', fx: { shoot: { dm: 5, cd: 2.2, rg: 40, hit: { lay: 'beetle' } } } },
  xHiveMind: { f: 'bug', x: 'psi', k: 'organ', one: 1, need: 'N', w: 1, art: 'antenna:#7ee3e0', fx: { aura: { r: 20, haste: .12, link: .15 } } },
  xDominate: { f: 'bug', x: 'psi', k: 'organ', one: 1, need: 'N', w: 2, art: 'antenna:#ff7ac8', fx: { seize: { every: 17, t: 4, r: 34 } } },
  xShriek:   { f: 'bug', x: 'psi', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#7ee3e0:ring', fx: { quake: { every: 11, r: 12, t: .9 } } },
  xMold:     { f: 'bug', x: 'spore', k: 'organ', one: 1, need: 'B', w: 1, art: 'shrooms', fx: { aura: { r: 9, burn: 3 }, blast: { dm: 6, r: 6, zone: 7 } } },
  xSporeMite:{ f: 'bug', x: 'spore', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#d7c65a:egg', fx: { rider: { hit: { infest: 'shroom' } } } },
  xFungalMail:{ f: 'bug', x: 'spore', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#d7c65a:ring', fx: { armor: { v: 1.4 }, thorns: { k: .3 }, regen: { k: .006 } } },
  xSpinneret:{ f: 'bug', x: 'root', k: 'arm', need: 'B', w: 1, art: 'tube:#f5f0e0', fx: { shoot: { pen: 1, dm: 3, cd: 2.2, rg: 32, pref: 'value', hit: { root: 1.3, slow: 1.5 } } } },
  xGraft:    { f: 'bug', x: 'root', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#7a5536:leaf', fx: { regen: { k: .009 }, aura: { r: 16, link: .16 } } },
  xWebTrail: { f: 'bug', x: 'root', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#f5f0e0:cloud', fx: { trail: { every: 5, t: 6 } } },
  // 인간 ← 알, 땅굴, 포자, 뿌리
  xDroneBay: { f: 'hum', x: 'egg', k: 'organ', one: 1, need: 'B', w: 2, art: 'crate', fx: { spawn: { tok: 'drone', every: 9, max: 3 } } },
  xCloneVat: { f: 'hum', x: 'egg', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#8be06a:egg', fx: { split: { tok: 'child', n: 2 } } },
  xEggShell: { f: 'hum', x: 'egg', k: 'arm', need: 'S', w: 2, art: 'tube:#f0d9a8', fx: { shoot: { dm: 6, cd: 3, rg: 44, splash: 4, lob: .8, hit: { lay: 'larva' } } } },
  xDrill:    { f: 'hum', x: 'burrow', k: 'leg', need: 'HH', w: 1, art: 'drill', fx: { legs: { v: 7, up: 2.4, carry: 2 }, dig: { t: 7 } } },
  xSpade:    { f: 'hum', x: 'burrow', k: 'organ', one: 1, need: 'C', w: 0, art: 'core:#a98f62:ring', fx: { entrench: { k: .24, rg: 0 } } },
  xMiner:    { f: 'hum', x: 'burrow', k: 'organ', one: 1, need: 'B', w: 1, art: 'crate', fx: { spawn: { tok: 'mine', every: 6, max: 4 } } },
  xGas:      { f: 'hum', x: 'spore', k: 'arm', need: 'S', w: 1, art: 'flamer:#c3e04f', fx: { shoot: { dm: 1.6, cd: .6, rg: 18, cone: 1, pure: 1, hit: { burn: 3.4 } } } },
  xSmoke:    { f: 'hum', x: 'spore', k: 'organ', one: 1, need: 'B', w: 1, art: 'smoke', fx: { aura: { r: 17, cover: .26 } } },
  xAntidote: { f: 'hum', x: 'spore', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#8be06a:bolt', fx: { regen: { k: .012 }, stim: { k: .2 } } },
  xWire:     { f: 'hum', x: 'root', k: 'arm', need: 'S', w: 1, art: 'tube:#8f949e', fx: { shoot: { dm: 3.5, cd: 3, rg: 34, splash: 4, lob: .6, hit: { zone: 5, root: .7 } } } },
  xBrace:    { f: 'hum', x: 'root', k: 'leg', one: 1, need: 'H', w: 0, art: 'stake:#6f7681', fx: { legs: { v: 7, up: 1, carry: 2 }, entrench: { k: .1, rg: .22 } } },
  xCable:    { f: 'hum', x: 'root', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#ffd054:ring', fx: { aura: { r: 18, link: .16 }, shield: { k: .2 } } },
  // 식물 ← 총, 초능력, 알, 땅굴
  xSeedGun:  { f: 'pla', x: 'gun', k: 'arm', need: 'SS', w: 2, art: 'gatling:#4f9a4e', fx: { shoot: { dm: 2.6, cd: .3, rg: 32, hit: { slow: .4 } } } },
  xGunVine:  { f: 'pla', x: 'gun', k: 'arm', need: 'S', w: 1, art: 'gunvine', fx: { shoot: { dm: 4.4, cd: 1.1, rg: 32 }, feast: { k: .06, max: .6 } } },
  xPodTower: { f: 'pla', x: 'gun', k: 'organ', one: 1, need: 'C', w: 2, art: 'core:#8f949e:leaf', fx: { spawn: { tok: 'podgun', every: 14, max: 2 } } },
  xDrowse:   { f: 'pla', x: 'psi', k: 'organ', one: 1, need: 'N', w: 1, art: 'dreamflower', fx: { aura: { r: 13, slow: 1 } } },
  xRings:    { f: 'pla', x: 'psi', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#7ee3e0:leaf', fx: { shield: { k: .22 }, echo: { k: .3 } } },
  xMirage:   { f: 'pla', x: 'psi', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#c9c2ff:cloud', fx: { spawn: { tok: 'ghost', every: 9, max: 2 } } },
  xFruit:    { f: 'pla', x: 'egg', k: 'organ', one: 1, need: 'B', w: 2, art: 'fruit', fx: { spawn: { tok: 'seedling', every: 9, max: 3 } } },
  xPitcher:  { f: 'pla', x: 'egg', k: 'organ', one: 1, need: 'C', w: 1, art: 'core:#a83f55:egg', fx: { rider: { hit: { infest: 'seedling', suck: .1 } } } },
  xBeehive:  { f: 'pla', x: 'egg', k: 'organ', one: 1, need: 'B', w: 1, art: 'hive:#e8b04a', fx: { spawn: { tok: 'bee', every: 6, max: 4 } } },
  xRunner:   { f: 'pla', x: 'burrow', k: 'leg', need: 'H', w: 2, art: 'digleg:#7a5536', fx: { legs: { v: 6, up: 1, carry: 1 }, dig: { t: 10 } } },
  xErupt:    { f: 'pla', x: 'burrow', k: 'organ', one: 1, need: 'H', w: 1, art: 'netroot:#5d4030', fx: { erupt: { every: 9, dm: 12, r: 8, rg: 55, hit: { root: .8 } }, legs: { v: 5, up: .7, carry: 0 } } },
  xCellar:   { f: 'pla', x: 'burrow', k: 'organ', one: 1, need: 'C', w: 0, art: 'core:#a98f62:drop', fx: { hp: { k: .14 }, entrench: { k: .12, rg: 0 } } },
};
const TECHS = { gun: 'hum', psi: 'hum', egg: 'bug', burrow: 'bug', spore: 'pla', root: 'pla' };
if (typeof module !== 'undefined') module.exports = { SIZE, RULE, IMPORT, JOINTS, BODIES, HITS, BLOCKS, TOKENS, PARTS, TECHS, ENH };
