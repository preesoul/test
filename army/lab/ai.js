/* 컴퓨터가 배치를 생각하는 일꾼. 화면이 멈추지 않게 따로 돌린다. 받은 판을 보고 한 수를 돌려준다 */
importScripts(...['text.js', 'data.js', 'parts.js', 'costs.js', 'build.js', 'sim.js', 'place.js'].map(f => f + self.location.search));
onmessage = ({ data: d }) => { const t0 = performance.now(), R = SIM.rng(d.seed); postMessage({ id: d.id, move: PLACE.think(d.me, d.foe, d.field, d.first, R, g => performance.now() - t0 < d.ms && g < 60) }); };
