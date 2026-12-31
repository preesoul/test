// Whose picture each of a card's pictures is, and which of them goes with a moment. The model is asked for pictures
// (js/prompt.js); this is for when it names none, names a place alone, or writes a name of its own making. It goes by
// the feeling a picture's name says and the reply tells of, and where there is none to go by, by the one everyday
// picture of whoever speaks. What is a place and not a person is told by its name, or by being wider than it is high.

import { plainName } from "./charx.js?v=10a7bc3c2c";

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
  ["neutral", /^(?:(?:neutral|normal|default|base|basic|calm|idle|standard|plain)(?![a-z])|기본|평상|평소|무표정|보통|일반|평온)/, null],
];
/** What stands in for a feeling the card has no picture of. */
const KIN = { kiss: ["love", "shy", "smile"], hug: ["love", "smile", "shy"], love: ["smile", "shy"], smug: ["smile"], scared: ["surprised", "sad"], cold: ["angry"], tired: ["sad"], shy: ["love", "surprised"], surprised: ["scared", "shy"], think: [], sad: ["scared"], angry: ["cold"], smile: ["love"] };

/** The words of a picture's name, without its numbers. */
const words = (name) =>
  plainName(name)
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .normalize("NFC")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .map((x) => x.replace(/^\d+|\d+$/g, ""))
    .filter(Boolean);
const moodOf = (word) => MOODS.find(([, name]) => name.test(word))?.[0] || "";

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

// --- what a picture is of -------------------------------------------------------------

/** Words of places, and of things that are nobody. */
const PLACE =
  /^(?:bgs?|backgrounds?|backdrop|scener(?:y|ies)|places?|locations?|landscape|maps?|rooms?|streets?|alley|city|town|village|school|class(?:room)?|cafe|coffee|restaurant|bar|shop|store|market|park|beach|sea|ocean|forest|woods|mountain|river|lake|house|home|mansion|apartment|kitchen|bath(?:room)?|bed(?:room)?|living(?:room)?|basement|office|hospital|library|hallway|corridor|hall|roof(?:top)?|station|subway|train|bus|car|hotel|church|temple|castle|dungeon|tavern|inn|gym|garden|yard|sky|night|day|morning|evening|sunset|sunrise|rain|snow|exterior|interior|outside|inside|logo|icon|cover|title|banner|ui|frame|button|item|배경|장소|풍경|지도|거리|길거리|골목|도시|시내|마을|학교|교실|교무실|카페|식당|술집|가게|상점|시장|공원|해변|바다|바닷가|숲|산속|강가|호수|집|집안|저택|아파트|현관|주방|부엌|욕실|화장실|침실|거실|사무실|회사|병원|도서관|복도|옥상|역|지하철|버스|호텔|교회|신전|성문|던전|여관|체육관|정원|마당|밤|낮|아침|저녁|노을|로고|아이콘|표지|아이템)$/;
/** The same at the end of a longer word: 학교옥상, 카페내부. */
const PLACE_END = /[가-힣](?:배경|풍경|장소|지도|거리|골목|마을|학교|교실|카페|식당|가게|상점|시장|공원|해변|바다|저택|현관|주방|부엌|욕실|침실|거실|사무실|병원|도서관|복도|옥상|지하철|호텔|교회|신전|던전|여관|체육관|정원|내부|외부|입구|방)$|^(?:배경|background|bg)/;
const isPlace = (word) => PLACE.test(word) || PLACE_END.test(word);
/** Clothes and the like: what somebody is in, and not who they are. */
const WORN =
  /^(?:dress|suit|uniform|school ?uniform|casual|swim(?:suit|wear)?|bikini|pajamas?|coat|hoodie|shirt|sweater|apron|maid|armou?r|underwear|lingerie|panty|panties|nude|naked|clothed|outfit|clothes|img|image|picture|pic|asset|emotion|face|standing|portrait|profile|main|full|half|upper|body|cg|교복|사복|정장|제복|수영복|비키니|잠옷|코트|평상복|속옷|알몸|나체|누드|옷|의상|이미지|그림|표정|감정|얼굴|스탠딩|전신|상반신|프로필|메인)$/;
/** Pictures of somebody undressed or in the act: for a scene that is like that, and there before the others. */
const BARE_NAME =
  /nudity|(?<![a-z])nude|naked|nsfw|orgasm|creampie|penis|pussy|vagina|breast|boob|nipple|paizuri|fellatio|blowjob|handjob|cunnilingus|missionary|doggy|cowgirl|masturbat|ahegao|lingerie|underwear|undress|clotheslift|lustful|알몸|나체|누드|섹스|야짤|삽입|사정|절정|자위|가슴(?! ?(?:아|앓|벅))|엉덩이|팬티|속옷|탈의|발정/i;
/** The short ones, that stand inside other words as well (class, document, analysis): only as a word of the name. */
const BARE_WORD = /^(?:nudes?|sex(?:y|ual)?|cum(?:ming|shot)?|cock|anal|anus|ass(?:hole)?|tits?|pant(?:y|ies)|grabbed|spread|aroused)$/;
const BARE = {
  test: (name) =>
    BARE_NAME.test(name) || String(name).replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z]+/).some((w) => BARE_WORD.test(w)),
};
/** A scene of the kind, in the words of a reply: one plain word for it, or several that together leave little doubt. */
const BARE_SURE =
  /\b(?:nude|naked(?! eye)|undress\w*|topless|orgasm\w*|nipples?|penis|pussy|clit(?:oris)?|cumming|masturbat\w*|blowjob|lingerie|panties)\b|\b(?:have|having|had) sex\b|알몸|나체|벌거벗|발가벗|속옷|팬티|브래지어|브라를|(?<![가-힣])옷을 (?:모두 |전부 |다 |하나씩 )?(?:벗|끌어)|(?<![가-힣])옷이 (?:벗|흘러)|젖꼭지|유두|젖가슴|애무|섹스|(?<![가-힣])정사(?=[를는가 ])|(?<![가-힣])성기(?=[를가는은의에 ])|음부|클리토리스|(?:안에|안쪽에|속에|입에|정액을) ?사정/i;
const BARE_HINTS = [
  /\bmoan(?:s|ed|ing)?\b|신음/i, /허리를 (?:떨|흔들|움직|비틀)|\bhips\b/i, /\bthrust\w*\b|(?:안|속|깊숙이|깊이)(?:으로|에)? ?(?:밀고 들어|파고들|삽입)/i, /\bstrip(?:s|ped|ping)\b(?! of)|(?:치마|바지|셔츠|블라우스|단추|지퍼)[를을]? ?(?:벗|풀|내리)/i,
  /\bcock\b|\bcum\b|\bsex\b/i, /\b(?:gasp|pant|writh)\w*\b|헐떡|숨결이 (?:뜨|거칠)|거친 숨/i, /\bbare (?:skin|chest|breasts?|thighs?)\b|맨살|맨몸|허벅지 ?(?:안쪽|사이)|가슴을 (?:움켜|주무|만지|핥)/i, /\bclimax\w*\b|절정|쾌감|쾌락/i, /\b(?:kiss\w*|lick\w*)\b|입을 맞추|키스|핥/i, /\b(?:bed|sheets)\b|침대|이불/i,
];
const HURT = /\b(?:sword|blade|wound\w*|blood\w*|pain|enem(?:y|ies)|bacon|wind)\b|칼|검을|상처|피가|피를|적의|고통|통증|부상|붕대/i;
const BARE_SCENE = { test: (text) => BARE_SURE.test(text) || BARE_HINTS.filter((x) => x.test(text)).length >= (HURT.test(text) ? 4 : 3) };
const PLAIN_FACE = /^(?:main|face|standing|portrait|profile|full|front|메인|얼굴|스탠딩|전신|프로필)$/;

// Names are compared by how they sound, as a card writes 유즈키 and calls her pictures "yuzuki".
const HEAD = ["g", "kk", "n", "d", "tt", "r", "m", "b", "pp", "s", "ss", "", "j", "jj", "ch", "k", "t", "p", "h"];
const VOWEL = ["a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe", "yo", "u", "wo", "we", "wi", "yu", "eu", "ui", "i"];
const TAIL = ["", "k", "k", "k", "n", "n", "n", "t", "l", "k", "m", "l", "l", "l", "p", "l", "m", "p", "p", "t", "t", "ng", "t", "t", "k", "t", "p", "t"];
const latin = (x) =>
  [...x.normalize("NFC")]
    .map((ch) => {
      const c = ch.charCodeAt(0) - 0xac00;
      return c < 0 || c > 11171 ? ch : HEAD[Math.floor(c / 588)] + VOWEL[Math.floor((c % 588) / 28)] + TAIL[c % 28];
    })
    .join("")
    .toLowerCase();
/** The consonants alone, those that stand for one another as one. */
const bones = (x) =>
  latin(x)
    .replace(/c(?=[eiy])/g, "s").replace(/sh/g, "s").replace(/ch|ts|z/g, "j").replace(/ph|f|v/g, "p").replace(/ck|q|c|g/g, "k").replace(/nk(?![aeiouwyr])/g, "n")
    .replace(/x/g, "ks").replace(/th|d/g, "t").replace(/b/g, "p").replace(/l/g, "r").replace(/[^a-z]|[aeiouwy]/g, "").replace(/(.)\1+/g, "$1");
function apart(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), row[j] + 1, next[j - 1] + 1);
    row = next;
  }
  return row[b.length];
}
/** The ways somebody is called: the whole name, its parts, and a Korean name without the family's. */
function calls(name) {
  const t = name.normalize("NFC").toLowerCase().trim();
  const out = [t.replace(/[\s·.]+/g, ""), ...t.split(/[\s·.]+/)];
  for (const x of [...out]) if (/^[가-힣]{3}$/.test(x)) out.push(x.slice(1));
  return [...new Set(out)].filter((x) => x.length > 1 || /[가-힣一-鿿]/.test(x));
}
/** How surely a word is somebody's name: 0 to 100. */
function likeness(name, word) {
  let best = 0;
  for (const call of calls(name)) {
    if (call === word) return 100;
    if (call.length > 1 && word.length > 1 && (word.includes(call) || (call.includes(word) && word.length * 2 >= call.length))) best = Math.max(best, 85);
    const [a, b] = [latin(call), latin(word)];
    if (!/^[a-z]+$/.test(a) || !/^[a-z]+$/.test(b)) continue;
    if (a === b) best = Math.max(best, 95);
    else if (a.length > 3 && apart(a, b) <= Math.floor(Math.max(a.length, b.length) / 4)) best = Math.max(best, 75);
    else {
      const [x, y] = [bones(call), bones(word)];
      if (x === y && x.length > 1 && Math.abs(a.length - b.length) < 5) best = Math.max(best, x.length > 2 ? 72 : 60);
    }
  }
  return best;
}

// --- the people of a card with many ----------------------------------------------------

/** What a picture's name begins with, before the first mark that parts it: "Ellen Joe" of "Ellen Joe_Clothed_smile". */
const headOf = (name) => plainName(name).split(/[_.(|]/)[0].replace(/[\s\d-]+$/, "").trim();
/** Seasons, occasions and jobs that clothes are called by, which stand where a person's name would in a card about one. */
const OCCASION =
  /^(?:spring|summer|autumn|fall|winter|kimono|yukata|hanbok|qipao|halloween|christmas|xmas|santa|valentine|newyear|new|year|party|date|work|home|training|battle|combat|sports?|gym|idol|nurse|bunny|police|witch|wedding|festival|holiday|vacation|date|sleep|pregnant|default|normal|after|before|봄|여름|가을|겨울|기모노|유카타|한복|치파오|할로윈|크리스마스|산타|발렌타인|새해|파티|데이트|운동복|체육복|작업복|근무복|드레스|메이드|바니걸?|간호사|경찰|마녀|웨딩|축제|휴가|평소|원피스)$/;
/** A name as it sounds, written one way: 후부키 and Fubuki, 앤비 and 엔비 come out the same. Only what is the same then is the same name. */
function sounds(word) {
  const hangul = /[가-힣]/.test(word);
  let x = latin(word).replace(/['’-]/g, "");
  if (!hangul) {
    x = x.replace(/tsu/g, "chu").replace(/fu/g, "hu").replace(/sh(?=i)/g, "s").replace(/sh(?=[aeou])/g, "sy").replace(/j(?=[aou])/g, "jy").replace(/ch(?=[ao])/g, "chy");
    x = x.replace(/z/g, "j").replace(/th/g, "s").replace(/ph/g, "p").replace(/c(?=[eiy])/g, "s").replace(/ck|q|c(?!h)/g, "k").replace(/oo/g, "u").replace(/^kaesar$|^caesar$/, "sijo").replace(/([^aeiou])y$/, "$1i").replace(/([aeiou])h(?=[^aeiouy]|$)/g, "$1");
  }
  const flat = (y) => y.replace(/ae/g, hangul ? "e" : "ae").replace(/yeo|you/g, "yo").replace(/eo|ou/g, "o").replace(/uu/g, "u").replace(/oo/g, "o").replace(/([jc]h?)y/g, "$1").replace(/l/g, "r").replace(/([^aeiou])\1+/g, "$1");
  // The vowel Hangul puts after a consonant that stands alone.
  return [...new Set(hangul ? [flat(x.replace(/eu/g, "u")), flat(x.replace(/eu/g, "")), flat(x.replace(/eu$/, "").replace(/eu/g, "u"))] : [flat(x), flat(x.replace(/([aeiou][^aeiouwy]+)e$/, "$1"))])].filter(Boolean);
}
/** What may stand after a name in a Korean sentence. */
const JOSA = /(?:이?(?:는|가|의|를|도|와|랑|야|라고|에게|한테|만)|은|이|을|과|에게서|한테서|에|로|으로|아|처럼|보다|까지|부터|께서?|마저|조차|네|씨|님|양|군)$/;
const TITLE = /^(?:선배|후배|씨|님|양|군|선생님?|대장|단장|사장님?|점장님?|언니|누나|오빠|형|아가씨|miss|mr|mrs|ms|sir|san|chan|kun)\.?$/;
const rosters = new WeakMap();
/**
 * The people a card's pictures are of, where their names begin with who it is and the card's text speaks of them:
 * {list: [{name, head, ko, also}], of(n), match(label), told(text), nameOf(n), loose}. `list` is empty for a card about one person, or one whose pictures
 * are named in another way. A person the card lists with the others and whose pictures alone carry no name has those.
 */
export function peopleOf(card) {
  if (rosters.has(card)) return rosters.get(card);
  const lots = new Map();
  card.pictures.forEach((name, n) => {
    const head = headOf(name);
    const key = head.toLowerCase();
    if (!lots.has(key)) lots.set(key, { head, all: [], moods: new Set() });
    lots.get(key).all.push(n);
    const rest = words(plainName(name).slice(head.length));
    const mood = rest.map(moodOf).findLast(Boolean);
    if (mood) lots.get(key).moods.add(mood);
  });
  const text = [card.description, card.personality, card.scenario, card.examples, card.system, card.depth, card.after, ...(card.greetings || []), ...(card.lore || []).flatMap((e) => [e.title, e.text])].filter(Boolean).join("\n").normalize("NFC");
  const count = (word) => {
    let n = 0;
    for (let i = text.indexOf(word); i >= 0; i = text.indexOf(word, i + word.length)) if (!/[A-Za-z]/.test(text[i - 1] || "") && !/[A-Za-z]/.test(text[i + word.length] || "")) n++;
    return n;
  };
  const list = [];
  const at = new Map();
  // A card named after one person has that name in all its pictures at times, and the clothes after it.
  const title = words(`${card.name || ""} ${card.nickname || ""}`);
  const maybe = [...lots.values()].filter(({ head, moods }) => {
    const w = words(head);
    const what = w.filter((x) => !title.some((t) => t === x));
    return moods.size > 1 && what.length && !what.every((x) => WORN.test(x) || OCCASION.test(x) || isPlace(x) || moodOf(x)) && !BARE.test(head);
  });
  const bigOf = (head) => head.replace(/^[a-z]/, (x) => x.toUpperCase());
  // Named in the card's own words. One written small has to stand there as a name does.
  const sure = maybe.filter(({ head }) => (bigOf(head) === head ? count(head) : count(bigOf(head)) > 1 && count(bigOf(head)) >= count(head)));
  // Where there are such people, the others whose pictures are named the same way are people too, spoken of or not.
  for (const lot of sure.length > 1 ? maybe.filter((x) => sure.includes(x) || x.moods.size > 2) : []) {
    lot.all.forEach((n) => at.set(n, list.length));
    list.push({ name: bigOf(lot.head), head: lot.head, ko: "", also: [] });
  }
  const none = { list: [], of: () => -1, match: () => -1, told: () => [], nameOf: (n) => plainName(card.pictures[n]), loose: 0 };
  // One that speaks of {{char}} over and over is about that one, unless it lists the others with their names in Korean.
  const listedSo = list.filter((p) => new RegExp(`${p.name.replace(/[^\\w\\s가-힣]/g, "\\$&")} ?\\([가-힣]`).test(text)).length;
  if (list.length < 2 || ((text.match(/\{\{\s*char\s*\}\}|<char>/gi) || []).length > 4 && listedSo < 2 && !list.some((p) => words(p.name).some((w) => title.includes(w))))) return rosters.set(card, none), none;

  // "Ellen Joe (엘렌 조)", and in the same line somebody whose pictures have no name on them.
  const known = new Map(list.map((p, i) => [p.name.toLowerCase(), i]));
  const loose = [...lots.values()].filter(({ head, moods }) => moods.size > 1 && words(head).every((x) => WORN.test(x))).flatMap((x) => x.all);
  const extra = new Map();
  for (const line of text.split("\n")) {
    const pairs = [...line.matchAll(/([A-Z][\w'’.-]*(?: [\w'’.-]+){0,4}) ?\(([가-힣][가-힣 ·]{0,20})\)/g)].map((m) => ({ name: m[1], ko: m[2].trim() }));
    const mine = pairs.filter((x) => known.has(x.name.toLowerCase()));
    for (const x of mine) list[known.get(x.name.toLowerCase())].ko ||= x.ko;
    if (pairs.length > 2 && mine.length * 2 > pairs.length) for (const x of pairs) if (!known.has(x.name.toLowerCase())) extra.set(x.name, x.ko);
  }
  let bareOne = -1;
  if (loose.length > 2 && extra.size === 1) {
    const [[name, ko]] = extra;
    bareOne = list.length;
    loose.forEach((n) => at.set(n, bareOne));
    list.push({ name, head: "", ko, also: [] });
  }
  for (const m of text.matchAll(/["'‘“]([^"'’”\n]{2,40})["'’”] is (?:\w+ )?(?:called|nicknamed|known as) ["'‘“]([^"'’”\n]{2,24})["'’”]/g)) {
    const p = list.find((x) => x.name.toLowerCase() === m[1].toLowerCase());
    if (p) p.also.push(m[2]);
  }
  // Each word of each name by its sound. One that two of them share says nobody's by itself.
  const parts = (x) => x.normalize("NFC").toLowerCase().split(/[\s·.]+/).filter(Boolean);
  const small = /^(?:de|la|le|van|von|der|the|of|al|드|폰|반)$/;
  const by = new Map();
  const put = (x, i) => sounds(x).forEach((k) => by.set(k, (by.get(k) || new Set()).add(i)));
  const wholes = new Map();
  list.forEach((p, i) => {
    for (const name of [p.name, p.ko, ...p.also].filter(Boolean)) {
      for (const k of sounds(parts(name).join(""))) wholes.set(k, (wholes.get(k) || new Set()).add(i));
      parts(name).forEach((x) => small.test(x) || put(x, i));
      // A Korean name without the family's.
      if (!p.ko && /^[가-힣]{3}$/.test(name)) put(name.slice(1), i);
    }
  });
  // An English name is written in Hangul in more ways than one (Lycaon: 리카온, 라이칸): a long one goes by its consonants.
  const frames = new Map();
  list.forEach((p, i) => parts(p.name).forEach((x) => {
    if (/^[a-z]{6,}$/.test(x) && !/^(?:(?:[kstnhmyrgzdbpjfw]|sh|ch|ts|[kgnhbpmr]y)?[aeiou]n?)+$/.test(x) && bones(x).length > 2) frames.set(bones(x), (frames.get(bones(x)) || new Set()).add(i));
  }));
  const frame = (x) => {
    const i = /^[가-힣]{2,}$/.test(x) ? only(frames.get(bones(x)) || new Set()) : -1;
    // And begins as it does.
    const start = (y) => bones(`${/^[^aeiouwy]*/.exec(latin(y))[0]}a`)[0] || "";
    return i >= 0 && parts(list[i].name).some((y) => bones(y) === bones(x) && start(y) === start(x)) && Math.abs(latin(x).length - parts(list[i].name).find((y) => bones(y) === bones(x)).length) < 3 ? i : -1;
  };
  const whose = (map, x) => new Set(sounds(x).flatMap((k) => [...(map.get(k) || [])]));
  const only = (set) => (set.size === 1 ? [...set][0] : -1);
  const met = new Map();
  /** Which of them a name in a reply is, or -1. Every word of it has to be one of theirs: "앨리스 화이트" is not Burnice White. */
  const match = (label) => {
    const key = parts(String(label || "")).join(" ");
    if (!key) return -1;
    if (!met.has(key)) {
      const said = key.split(" ").filter((x, i) => !i || !TITLE.test(x));
      let i = only(whose(wholes, said.join("")));
      if (i < 0) i = only(said.map((x) => whose(by, x)).reduce((a, b) => new Set([...a].filter((x) => b.has(x)))));
      if (i < 0 && said.length === 1) i = frame(said[0]);
      met.set(key, i);
    }
    return met.get(key);
  };
  /** Those a text speaks of: [{i, n, sure}], the most often first. A name of one letter (벨, 벤) may be the common word, and is not `sure`. */
  const told = (text) => {
    const times = new Map();
    for (const [word] of text.normalize("NFC").toLowerCase().matchAll(/[\p{L}\p{N}'’]+/gu)) {
      const stem = word.replace(/['’]s$/, "");
      const bare = stem.replace(JOSA, "");
      const count = (i, sure) => times.set(i, { n: (times.get(i)?.n || 0) + 1, sure: times.get(i)?.sure || sure });
      let i = -1;
      for (const x of /[가-힣]/.test(stem) ? [stem, bare, bare.replace(JOSA, ""), stem.replace(/[은는이가을를의도와과야아]$/, "")] : [stem]) if (x && i < 0 && !small.test(x) && (i = only(whose(by, x))) >= 0) count(i, x.length > 1);
      if (i < 0 && (i = frame(bare)) >= 0) count(i, false);
    }
    return [...times].map(([i, x]) => ({ i, ...x })).sort((a, b) => b.n - a.n);
  };
  const sep = /[_.]/.exec(plainName(card.pictures[loose[0]] || ""))?.[0] || "_";
  const out = {
    list,
    of: (n) => at.get(n) ?? -1,
    match,
    told,
    /** A picture's name as the model is told it: with whose it is, where the card has left that out. */
    nameOf: (n) => (at.get(n) === bareOne && bareOne >= 0 ? `${list[bareOne].name}${sep}` : "") + plainName(card.pictures[n]),
    loose: bareOne >= 0 ? 0 : loose.length,
  };
  rosters.set(card, out);
  return out;
}
/** Whom a picture's name asks for: {i, rest} with the place among the card's people and the name without theirs. Null where it names none of them. */
export function askedOf(card, name) {
  const P = peopleOf(card);
  const head = headOf(name);
  const i = P.list.length ? P.match(head) : -1;
  return i < 0 ? null : { i, rest: plainName(name).slice(plainName(name).indexOf(head) + head.length).replace(/^[\s_.-]+/, ""), head: P.list[i].head };
}

const shelves = new WeakMap();
/** A card's pictures in families that differ by their number alone. Where the name says no feeling, each is by itself: 1.png can be her and 2.png her street. */
function shelf(card) {
  if (shelves.has(card)) return shelves.get(card);
  const by = new Map();
  card.pictures.forEach((name, n) => {
    const w = words(name);
    const at = w.findLastIndex((x) => moodOf(x));
    const place = w.some(isPlace);
    const id = w.join(" ") + (at < 0 && !place ? `\n${n}` : "");
    if (!by.has(id)) {
      const rest = w.filter((_, i) => i !== at);
      by.set(id, { mood: at < 0 ? "" : moodOf(w[at]), words: w, rest, ids: rest.filter((x) => !WORN.test(x) && !isPlace(x)), place, bare: BARE.test(plainName(name)), plain: w.some((x) => PLAIN_FACE.test(x)), numbers: [], owner: "" });
    }
    by.get(id).numbers.push(n);
  });
  const list = [...by.values()];
  const of = new Map(list.flatMap((f) => f.numbers.map((n) => [n, f])));
  shelves.set(card, { list, of });
  return { list, of };
}
/** The pictures whose shape has to be looked at to tell what they are: those whose name says no feeling. */
export const unclear = (card) => shelf(card).list.filter((f) => !f.mood).map((f) => f.numbers[0]);
/** One picture for each name in a card, its number aside: what is offered to pick from. */
export const kinds = (card) => shelf(card).list.map((f) => f.numbers[0]);
/** The word of a picture's name that may say whose it is, or "". */
export const wordOf = (card, n) => (peopleOf(card).list.length ? "" : shelf(card).of.get(n)?.ids[0] || "");

/**
 * A card's pictures sorted by whose they are, for a chat with `names` in it. `setup` is what the card says of them;
 * `shapes` the width over the height of pictures, by number, as far as it is known; `seen` how often a word of a
 * picture's name stood with whose lines ({name: {word: times}}); `basics` the picture the user has set for somebody
 * ({name: picture's name}); `main` the one the card is named after.
 */
export function gallery(card, { names = [], setup = "", shapes = {}, seen = {}, basics = {}, main = "" }) {
  const { list: all } = shelf(card);
  const list = all.map((f) => ({ ...f, owner: "" }));
  const at = new Map(list.flatMap((f) => f.numbers.map((n) => [n, f])));
  // In a card with a roster of people each picture is of whom its name says, listed in the chat or not.
  const P = peopleOf(card);
  const crowd = P.list.length > 1;
  const several = crowd || names.length > 1;
  const listed = new Map();
  if (crowd) for (const name of names) if (P.match(name) >= 0 && !listed.has(P.match(name))) listed.set(P.match(name), name);
  const called = (i) => listed.get(i) || P.list[i].ko || P.list[i].name;
  /** The name somebody's pictures are kept under. */
  const key = (name) => (crowd && P.match(name) >= 0 ? called(P.match(name)) : name);
  const set = (name) => card.pictures.findIndex((p) => plainName(p) === plainName(basics[name] || "\n"));

  // Whose a word is. What the user has set is surest, then the name itself, then what stood with their lines, then the setup.
  const whose = new Map();
  const ids = [...new Set(list.filter((f) => !crowd || P.of(f.numbers[0]) < 0).flatMap((f) => f.ids))];
  for (const name of names) {
    const n = several ? set(name) : -1;
    if (n >= 0 && at.get(n).ids[0]) whose.set(at.get(n).ids[0], name);
  }
  if (several && !crowd) {
    for (const word of ids) {
      if (whose.has(word)) continue;
      const by = names.map((name) => ({ name, v: likeness(name, word) })).sort((a, b) => b.v - a.v);
      if (by[0].v >= 60 && by[0].v > (by[1]?.v || 0)) whose.set(word, by[0].name);
    }
    const told = new Set(whose.values());
    // A word that is no name goes by where it stands only if a person can be told in its pictures: a lighthouse shown
    // beside somebody's line is not theirs.
    const human = new Set(list.filter((f) => f.mood || (shapes[f.numbers[0]] || 9) <= 1.15).flatMap((f) => f.ids));
    const text = setup.normalize("NFC").toLowerCase();
    for (const name of names) {
      if (told.has(name)) continue;
      const votes = Object.entries(seen[name] || {}).filter(([word]) => human.has(word) && !whose.has(word)).sort((a, b) => b[1] - a[1]);
      if (votes.length && votes[0][1] > (votes[1]?.[1] || 0) && names.every((o) => o === name || (seen[o]?.[votes[0][0]] || 0) < votes[0][1])) {
        whose.set(votes[0][0], name);
        told.add(name);
        continue;
      }
      // Written beside the name in the setup, with nobody else named between.
      let best = null;
      for (const word of ids) {
        if (whose.has(word) || word.length < 2 || !human.has(word)) continue;
        for (let i = text.indexOf(word); i >= 0; i = text.indexOf(word, i + 1)) {
          const from = text.lastIndexOf(name.toLowerCase(), i);
          if (from < 0 || i - from > 300 || names.some((o) => o !== name && text.slice(from + name.length, i).includes(o.toLowerCase()))) continue;
          if (!best || i - from < best.d) best = { word, d: i - from };
        }
      }
      if (best) whose.set(best.word, name), told.add(name);
    }
    // One left without pictures, and one lot of pictures left without a person.
    const left = names.filter((name) => !told.has(name));
    const lots = [...new Set(list.filter((f) => f.mood && f.ids.length && !f.ids.some((w) => whose.has(w))).map((f) => f.ids[0]))];
    if (left.length === 1 && lots.length === 1) whose.set(lots[0], left[0]);
  }
  // Somebody listed who is not on the roster still has the pictures that carry the very name.
  if (crowd)
    for (const word of ids) {
      const by = names.filter((name) => P.match(name) < 0).map((name) => ({ name, v: likeness(name, word) })).sort((a, b) => b.v - a.v);
      if (by[0]?.v >= 85 && by[0].v > (by[1]?.v || 0)) whose.set(word, by[0].name);
    }
  for (const f of list) f.owner = crowd && P.of(f.numbers[0]) >= 0 ? called(P.of(f.numbers[0])) : whose.get(f.ids.find((w) => whose.has(w))) || "";
  for (const name of names) {
    const n = set(name);
    if (n >= 0) at.get(n).owner = key(name);
  }

  // What is nobody's: a place by its name, or a wide picture whose name says neither a feeling nor a person.
  const shape = (f) => shapes[f.numbers[0]] || 0;
  const own = !several && names[0] ? list.filter((f) => f.ids.some((w) => likeness(names[0], w) >= 60)) : [];
  for (const f of list) f.back = !f.owner && !own.includes(f) && !f.mood && (f.place || shape(f) > 1.15);
  // Where every picture is wide, that tells nothing.
  const people = list.filter((f) => !f.back);
  if (!people.length) for (const f of list) f.back = f.place && !(shape(f) && shape(f) < 0.95);
  // The one a card is named after has the pictures that say no name. Without such a one, whoever comes first has them
  // where they are of one person.
  const lots = new Set(list.filter((f) => f.mood).map((f) => f.ids[0] || ""));
  const chief = crowd ? (P.loose && names.includes(main) && P.match(main) < 0 ? main : "") : names.includes(main) ? main : !list.some((f) => f.owner) && lots.size < 2 ? names[0] : "";

  /** Those of one person. A card about one has theirs alone, but for those of somebody else by name. */
  const theirs = (as) => {
    const name = key(as);
    const mine = list.filter((f) => f.owner === name && !f.back);
    if (several && (name !== chief || mine.some((f) => f.ids.some((w) => whose.get(w) === name)))) return mine;
    if (!several && own.some((f) => !f.back)) return own.filter((f) => !f.back);
    const rest = list.filter((f) => !f.back && (!f.owner || f.owner === name));
    const unnamed = rest.filter((f) => !f.ids.length);
    return several && unnamed.length ? unnamed : rest;
  };
  const like = (f, before) => (before && f.rest.length ? f.rest.filter((w) => before.rest.includes(w)).length / Math.max(f.rest.length, before.rest.length) : 0);
  const best = (from, score) => {
    let top = null;
    from.forEach((f, i) => {
      const v = score(f) - i / 100000;
      if (v > 0 && (!top || v > top.v)) top = { f, v };
    });
    return top?.f || null;
  };
  const wide = new Map();
  for (const f of list) wide.set(f.rest.join(" "), (wide.get(f.rest.join(" ")) || 0) + 1);

  /** The family of somebody's everyday picture. There is one wherever they have a picture at all. */
  const everyday = (name, before = null, hot = false, still = hot || !!before?.bare) =>
    best(theirs(name), (f) => 100 + (f.mood === "neutral" ? 60 : f.plain ? 45 : !f.mood && f.ids.length === f.words.length && f.ids.length < 3 ? 35 : f.mood === "smile" ? 30 : f.mood ? 5 : 10) + ((f.bare ? still : !hot) ? 0 : -90) + (shape(f) && shape(f) < 1 ? 4 : 0) + (f.ids.length || f.place ? 0 : 6) + (before ? like(f, before) * 80 : Math.min(wide.get(f.rest.join(" ")), 10)));

  return {
    /** Whether a picture shows a person, and not a place or a thing. */
    person: (n) => at.has(n) && !at.get(n).back,
    owner: (n) => at.get(n)?.owner || "",
    /** Whether the card has a roster of people, and the name one of them is kept under here. */
    crowd,
    key,
    /** Those of the roster a text speaks of, the most spoken of first; `sure` leaves out names that may be a common word. */
    told: (text, sure = false) => (crowd ? P.told(text).filter((x) => x.sure || !sure).map((x) => called(x.i)) : []),
    mine: (name) => theirs(name).flatMap((f) => f.numbers),
    /** The number of somebody's everyday picture, or -1. */
    basic: (name) => {
      const n = set(name);
      return n >= 0 ? n : (everyday(name)?.numbers[0] ?? -1);
    },
    /**
     * The number of the picture of `name` that suits a moment, or -1 where they have none. `asked` is a name the reply gave
     * that the card does not have, `text` the words it stands with, `last` the picture of them before.
     */
    choose(name, { asked = "", text = "", last = -1, seed = 0 } = {}) {
      let who = key(name);
      const want = words(asked).filter((w) => !WORN.test(w) || /^(?:dress|suit|uniform|nude|casual|swimsuit|교복|사복|정장|수영복|잠옷)$/.test(w));
      if (several) {
        const person = crowd ? askedOf(card, asked) : null;
        const said = crowd ? person && called(person.i) : want.map((w) => whose.get(w)).find(Boolean) || names.find((o) => want.some((w) => likeness(o, w) >= 85));
        who = said || who;
        if (!who) return -1;
      }
      const from = theirs(who);
      const before = last >= 0 && (at.get(last)?.owner || "") === (several ? who : at.get(last)?.owner || "") ? at.get(last) : null;
      const moods = [...new Set([...want.map(moodOf).filter(Boolean).reverse(), ...moodsIn(text)])];
      const near = moods.slice(0, 1).flatMap((m) => KIN[m] || []);
      // The scene says whether a picture is to be of the kind: the reply's own words, the name asked for, or the picture just before.
      const hot = BARE_SCENE.test(text) || BARE.test(asked);
      const still = hot || !!before?.bare;
      const found = moods.length || want.length || hot
        ? best(from, (f) => {
            const named = want.filter((w) => f.words.includes(w)).length;
            const exact = !f.mood && named && f.words.at(-1) === want.at(-1);
            const i = moods.indexOf(f.mood);
            const feel = exact ? 40 : f.mood && i >= 0 ? 40 - i * 6 : near.includes(f.mood) ? 14 - near.indexOf(f.mood) : 0;
            if (!(feel || (f.bare && hot)) || (f.bare && !still && !named)) return 0;
            return feel + (f.bare && hot ? 45 : 0) + named * 8 + like(f, before) * 80 + (before ? 0 : Math.min(wide.get(f.rest.join(" ")), 20) / 2);
          })
        : null;
      // No feeling to go by, or no picture of it: the everyday one, always the same.
      const n = set(who);
      const basic = found ? null : everyday(who, before, hot);
      if (!found) return n >= 0 && !(still && basic?.bare && !at.get(n).bare) ? n : (basic?.numbers[0] ?? -1);
      // In other clothes than those of a moment ago only where the feeling is worth it.
      const other = found.numbers.filter((x) => x !== last);
      const pool = other.length ? other : found.numbers;
      return pool[Math.abs(seed) % pool.length];
    },
  };
}
