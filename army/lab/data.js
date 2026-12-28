/* 게임 수치. 종족, 유닛, 개량 규칙이 전부 여기 있다. 화면과 전투 계산이 같은 파일을 읽는다. */
const LIMIT = 2000, MAXU = 20; // MAXU: 부대는 스무 개까지
/* 판의 크기와 배치구역. 배치구역은 자기 쪽 끝의 띠이고, 자리는 늘 자기 쪽에서 본 좌표(x 0~W, y 는 뒤로 갈수록 큼)로 적는다 */
const MAP = { W: 160, H: 240, y0: 168, y1: 236 };
const PACE = 1.3; // 넓은 판에 맞춘 이동 속도 배율
const MARCH = { sp: 10, see: 48, turn: 1.5, side: .9 }; // 적이 see 안에 들 때까지는 이 속도로 대형을 지켜 나아간다. 우리 편 누군가 적을 만나면 turn 초 뒤 모두 그쪽으로 돈다. 적이 앞보다 옆에 있으면(옆 거리의 side 배 안) 지나치지 않게 바로 돈다
const PINCER = 0.25; // 협공: 앞뒤나 양옆에서 함께 때린 적이 더 받는 피해
/* 확률. 공격마다 두 번 굴린다: 명중(acc) 에서 회피(ev) 를 뺀 확률로 맞고, 관통(pen) 에서 방어(장갑 ar × def) 를 뺀 확률로 뚫는다. 둘 다 넘어야 피해가 된다.
   lo, hi: 확률의 아래위 한도, dm: 반쯤은 빗나가는 만큼 한 발의 피해를 키우는 배율 */
const DICE = { lo: .05, hi: .95, def: .07, dm: 1.5 };
const clampP = v => Math.max(DICE.lo, Math.min(DICE.hi, v));
/* 퇴각: 등을 보이고 자기 쪽 끝으로 달린다. sp 달아날 때의 빠르기, crawl 스스로 못 움직이는 유닛이 기는 속도, guard 사수 지침을 받은 후위가 버티는 가장 긴 시간(초) */
const FLEE = { sp: 1.1, crawl: 3, guard: 14 };
const FIRST = { t: 20, rate: 0.08 }; // 선공: 먼저 배치하는 대신 처음 t초 동안 공격이 rate 만큼 빠르다
const FACTIONS = {
  hum: { main: '#7d8a55', accent: '#e8b04a' },
  bug: { main: '#a83f55', accent: '#f0d9a8' },
  pla: { main: '#4f9a4e', accent: '#f286a5' },
};

/* 유닛은 build.js 의 BUILD.def(설계 글자)가 필요할 때마다 여기에 채워 넣는다 */
const UNITS = {};

const ORDERS = {
  adv:   { },
  hold:  { },
  flank: { },
};

/* 디태치먼트: 종족마다 셋. 아미에 하나를 골라 싸우는 방식을 바꾼다. 효과는 sim.js 가 이 수치를 읽어 계산한다.
   아미 코드가 순서 번호로 적으므로 새 것은 맨 끝에 붙인다. 종족의 첫 줄이 기본값이고, 옛 저장과 옛 코드는 기본값을 쓴다. */
const DETS = {
  base:   { f: 'hum', rg: .2, def: .18 },             // 멈춰 쏘는 동안 사거리와 방어
  armor:  { f: 'hum', sp: .3, r: 18, cov: .5 },       // 차량은 움직여도 거치 사격, 곁의 보병을 가려 줌
  choir:  { f: 'hum', time: .35, dmg: .27 },            // 묶는 시간과 묶인 적이 받는 피해
  tide:   { f: 'bug', wait: 6, part: .7 },             // 전멸한 떼가 절반으로 다시 옴
  tunnel: { f: 'bug', at: 5, arm: 4 },                         // 우회 부대가 땅굴로 감
  apex:   { f: 'bug', heal: .05, up: .04, max: .3 },   // 큰 괴물이 잡을수록 강해짐
  spread: { f: 'pla', t: 6, r: 4.5, dps: 4 },          // 쓰러진 자리에 가시밭
  deep:   { f: 'pla', regen: 3, def: .1 },             // 제자리에서 버티면 재생과 방어
  walk:   { f: 'pla', sp: .8, hold: 3.5 },             // 빨리 걷고 처음 때린 적을 묶음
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
for (const [o, t] of [[FACTIONS, TX.factions], [ORDERS, TX.orders], [DETS, TX.dets]]) for (const k in o) Object.assign(o[k], { name: k, desc: '' }, t[k]);
Object.assign(LOOK, TX.look); for (const m of FIELDS) Object.assign(m, { name: m.id, desc: '' }, TX.fields[m.id]);

if (typeof module !== 'undefined') module.exports = { DETS, detsOf, GROUND, DICE, FLEE, clampP, FIELDS, LIMIT, MAXU, MAP, PACE, FIRST, MARCH, PINCER, FACTIONS, UNITS, ORDERS, LOOK };
