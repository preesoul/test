// Which of a card's pictures goes with a moment, where the reply names none the card has. The model is asked for a
// picture each time (js/prompt.js); this is for when it forgets, or writes a name of its own making. It goes by words
// alone: the feeling a picture's name says, and the feeling the reply tells of.

import { plainName } from "./charx.js?v=7be20d94f1";

// [feeling, how pictures of it are named, how a reply tells of it]. The more particular come first.
const MOODS = [
  ["kiss", /^(?:kiss\w*|키스|입맞춤|뽀뽀)/, /입(?:을|술을)? ?맞(?:추|춤|춘|췄|대)|키스|뽀뽀|\bkiss/gi],
  ["hug", /^(?:hug\w*|embrac\w*|cuddl\w*|포옹|안기|안김|껴안)/, /껴안|끌어안|부둥켜|꼭 안|안긴|안겨|안겼|안아 ?(?:주|준|줬)|안는다|포옹|품에|\bhug|\bembrac/gi],
  ["shy", /^(?:shy\w*|blush\w*|embarrass\w*|bashful\w*|fluster\w*|부끄|수줍|홍조|쑥스)/, /부끄|수줍|쑥스|얼굴[^.\n]{0,8}(?:붉|빨개|달아)|(?:볼|뺨|귀)[^.\n]{0,10}(?:붉|빨개|달아)|\bblush|\bembarrass|\bshy|\bfluster/gi],
  ["sad", /^(?:sad\w*|cry\w*|tears?|tearful|sob\w*|sorrow\w*|depress\w*|lonely|melanchol\w*|hurt|슬픔|슬픈|슬퍼|울음|우는|울기|눈물|우울|외로)/, /눈물|울먹|울었|울고|울며|운다|우는|울음|훌쩍|흐느|슬프|슬픈|슬픔|서글|서러|쓸쓸|우울|시무룩|\bcry|\bcried|\btears?\b|\bsad|\bsob/gi],
  ["angry", /^(?:angr\w*|anger|mad|rage\w*|fur(?:y|ious)|annoy\w*|irritat\w*|upset|pout\w*|sulk\w*|frown\w*|화남|화난|화냄|분노|짜증|삐짐|삐침|토라)/, /화를? ?(?:내|낸|냈)|화가? ?(?:나|난|났)|성을 (?:내|낸|냈)|(?:노려|쏘아|째려|흘겨) ?(?:보|본|봤)|짜증|버럭|발끈|찌푸|찡그|삐죽|삐진|삐쳐|토라|언성|\bangr|\bglar|\bscowl|\bfurious|\bannoy|\bpout|\bfrown/gi],
  ["scared", /^(?:scar\w*|fear\w*|afraid|terrif\w*|worr\w*|nervous\w*|anxi\w*|공포|겁|무서|불안|걱정|초조|긴장)/, /겁(?:에|을|이)|두려|무서|벌벌|부들|(?:몸|손|목소리|입술)[^.\n]{0,8}(?:떨|떤다)|불안|걱정|초조|긴장|\bfear|\bafraid|\btrembl|\bnervous|\bworr|\banxious/gi],
  ["surprised", /^(?:surpris\w*|shock\w*|startl\w*|panic\w*|confus\w*|astonish\w*|놀람|놀란|놀라|당황|충격|혼란)/, /놀라|놀란|놀랐|깜짝|당황|눈(?:을|이) (?:크게|동그)|휘둥|움찔|흠칫|헉|\bsurpris|\bstartl|\bgasp|\bshock|\bwide-eyed/gi],
  ["smug", /^(?:smug\w*|teas\w*|mischie\w*|smirk\w*|proud\w*|confident\w*|wink\w*|playful\w*|장난|우쭐|의기양양|자신|능글|윙크)/, /장난스|짓궂|놀리듯|히죽|능글|우쭐|의기양양|윙크|\bsmirk|\bteas|\bsmug|\bwink/gi],
  ["love", /^(?:love\w*|loving|affection\w*|romantic\w*|사랑|애정|다정|설렘)/, /사랑|좋아해|애정|다정|설레|두근|\blov(?:e|ing)|\baffection/gi],
  ["cold", /^(?:cold\w*|disgust\w*|contempt\w*|disdain\w*|bored\w*|차가|냉정|경멸|한심|혐오|지루)/, /차갑|차가운 (?:눈|목소리|말)|싸늘|냉랭|냉정|경멸|한심|지루|\bcold(?:ly)?\b|\bdisgust|\bcontempt|\bbored/gi],
  ["tired", /^(?:tired\w*|sleep\w*|exhaust\w*|drows\w*|졸림|졸린|피곤|잠|지침|지친)/, /하품|졸린|졸려|졸음|피곤|지친|지쳐|잠들|잠에|\byawn|\btired|\bsleep|\bexhaust/gi],
  ["think", /^(?:think\w*|serious\w*|ponder\w*|curious\w*|wonder\w*|생각|진지|고민|궁금|의문)/, /생각에 잠|곰곰|고민|진지|갸웃|궁금|턱을 (?:괴|짚)|\bthink|\bthought|\bserious|\bponder|\bcurious/gi],
  ["smile", /^(?:smil\w*|happ\w*|joy\w*|laugh\w*|grin\w*|cheer\w*|glad|delight\w*|excit\w*|미소|웃음|웃는|웃기|기쁨|기쁜|행복|즐거|신남|신난)/, /웃|미소|기뻐|기뻤|기쁜|기쁘|기쁨|반갑|반가|즐거|신나|신이 나|행복|환하게|\bsmil|\blaugh|\bgrin|\bhapp|\bcheer/gi],
  ["neutral", /^(?:neutral|normal|default|base|basic|calm|idle|standard|plain|기본|평상|평소|무표정|보통|일반|평온)/, null],
];
/** What stands in for a feeling the card has no picture of. */
const KIN = { kiss: ["love", "shy", "smile"], hug: ["love", "smile", "shy"], love: ["smile", "shy"], smug: ["smile"], scared: ["surprised", "sad"], cold: ["angry"], tired: ["sad"], shy: ["love", "surprised"], surprised: ["scared", "shy"], think: [], sad: ["scared"], angry: ["cold"], smile: ["love"] };

const parts = (name) =>
  plainName(name)
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .normalize("NFC")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .map((x) => x.replace(/^\d+|\d+$/g, ""))
    .filter(Boolean);
const moodOf = (word) => MOODS.find(([, name]) => name.test(word))?.[0] || "";

const read = new WeakMap();
/** A card's pictures by what their names say: {mood, rest: the other words (who, in what clothes), words, numbers: [n]}. */
function shelf(card) {
  if (read.has(card)) return read.get(card);
  const by = new Map();
  card.pictures.forEach((name, n) => {
    const words = parts(name);
    const id = words.join(" ");
    if (!by.has(id)) {
      const at = words.findLastIndex((w) => moodOf(w));
      by.set(id, { mood: at < 0 ? "" : moodOf(words[at]), rest: words.filter((_, i) => i !== at), words, numbers: [] });
    }
    by.get(id).numbers.push(n);
  });
  const out = [...by.values()].filter((f) => f.words.length);
  read.set(card, out);
  return out;
}

/** The feelings a text tells of, the strongest first. What is told of outweighs what is said. */
export function moodsIn(text) {
  const told = (text.match(/\*[^*\n]+\*/g) || []).join(" ");
  const said = text.replace(/\*[^*\n]+\*/g, " ");
  const count = (x, re) => (x.match(re) || []).length;
  return MOODS.filter(([, , cue]) => cue)
    .map(([mood, , cue], i) => ({ mood, n: count(told, cue) * 2 + count(said, cue) - i / 100 }))
    .filter((m) => m.n > 0.5)
    .sort((a, b) => b.n - a.n)
    .map((m) => m.mood);
}

/** The word a card names somebody's pictures by ("seoyun" for 한서윤): one in their name, or one written beside it in the setup. */
function wordFor(name, words, setup) {
  const own = parts(name);
  const flat = own.join("");
  const direct = words.find((w) => own.includes(w) || (w.length > 1 && flat.includes(w)) || (/[가-힣]/.test(w) && w.length > 1 && w.includes(flat)));
  if (direct) return direct;
  const text = setup.normalize("NFC").toLowerCase();
  let best = null;
  for (const w of words) {
    if (w.length < 3) continue;
    for (let at = text.indexOf(w); at >= 0; at = text.indexOf(w, at + 1)) {
      const before = text.lastIndexOf(name.toLowerCase(), at);
      if (before >= 0 && at - before < 300 && (!best || at - before < best.d)) best = { w, d: at - before };
    }
  }
  return best?.w || "";
}

/**
 * The number of the picture that suits a moment best, or -1 where nothing says enough to choose by.
 * `asked` is the name the reply gave, if any; `text` the words it stands with; `last` the number of the picture before;
 * `who` the one it is of and `names` all in the chat; `setup` what the card says of them.
 */
export function pickPicture(card, { asked = "", text = "", last = -1, who = "", names = [], setup = "", seed = 0 }) {
  if (!card?.pictures?.length) return -1;
  let all = shelf(card);
  const want = parts(asked).filter((w) => !/^(?:img|image|src|number)$/.test(w));
  const before = last >= 0 ? all.find((f) => f.numbers.includes(last)) : null;
  // Whose picture: only one of theirs will do.
  if (names.length > 1) {
    const words = [...new Set(all.flatMap((f) => f.rest))];
    const word = words.find((w) => want.includes(w) && all.some((f) => f.rest[0] === w)) || (who && wordFor(who, words, setup));
    if (!word) return -1;
    all = all.filter((f) => f.rest.includes(word));
  }
  const asks = want.map(moodOf).filter(Boolean);
  const moods = [...new Set([...asks.reverse(), ...moodsIn(text)])];
  const near = moods.slice(0, 1).flatMap((m) => KIN[m] || []);
  const plenty = new Map();
  for (const f of all) plenty.set(f.rest.join(" "), (plenty.get(f.rest.join(" ")) || 0) + 1);
  let best = null;
  all.forEach((f, i) => {
    // One whose name says no feeling is taken only for the very word asked for.
    const named = want.filter((w) => f.words.includes(w)).length;
    const exact = !f.mood && named && f.words.at(-1) === want.at(-1);
    if (!f.mood && !exact) return;
    const at = moods.indexOf(f.mood);
    const feel = exact ? 40 : at >= 0 ? 40 - at * 6 : near.includes(f.mood) ? 14 - near.indexOf(f.mood) : f.mood === "neutral" ? 10 : -100;
    if (feel < 0) return;
    // The same clothes as before, or those the card has most feelings in.
    const same = before && f.rest.length ? f.rest.filter((w) => before.rest.includes(w)).length / Math.max(f.rest.length, before.rest.length) : 0;
    const score = feel + named * 8 + same * 80 + (before ? 0 : Math.min(plenty.get(f.rest.join(" ")), 20) / 2) - i / 10000;
    if (!best || score > best.score) best = { f, score };
  });
  if (!best) return -1;
  const own = best.f.numbers.filter((n) => n !== last);
  const from = own.length ? own : best.f.numbers;
  return from[Math.abs(seed) % from.length];
}
