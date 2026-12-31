// The words of a card (js/charx.js) made this page's own: the pictures a reply names are found among the card's
// and shown in it, and everything else a card adds for RisuAI's screen (status windows, made-up web pages) is
// taken out, so that a chat from a card reads, sounds and looks as any other chat here does, with pictures.

import { plainName, setupOf } from "./charx.js?v=10a7bc3c2c";
import { peopleOf, askedOf } from "./cardpick.js?v=10a7bc3c2c";
import { scrub, plainWords, cleanText, cleanLore, hiddenWords, everyWord, peopleIn, sameName, isStatusLabel } from "./cardclean.js?v=10a7bc3c2c";

// --- finding a picture by the name a reply gives it ---------------------------------

// The way RisuAI compares names: case, dots, dashes, blanks and underscores do not count.
const squash = (name) => plainName(name).toLowerCase().replace(/[_ -.]/g, "");
const NUMBERED = /^(.*?)([.\-_ ]?)(\d{1,5})$/;
/** Words cards use for the plain face, any of which stands for the others. */
const PLAIN = ["neutral", "normal", "default", "base", "basic", "calm", "idle"];

/** How many letters apart two words are. */
export function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), row[j] + 1, next[j - 1] + 1);
    row = next;
  }
  return row[b.length];
}

/** "A.B.Smile" as what comes before the last part, and the last part. */
function halves(stem) {
  const at = stem.lastIndexOf(".");
  return at > 0 ? { head: squash(stem.slice(0, at)), last: squash(stem.slice(at + 1)) } : { head: "", last: squash(stem) };
}

const indexes = new WeakMap();
/** A card's pictures arranged for finding: by name, and in families that differ only by the number at the end. */
function indexOf(card) {
  if (indexes.has(card)) return indexes.get(card);
  const add = (map, key, n) => (map.has(key) ? map.get(key).push(n) : map.set(key, [n]));
  const names = new Map();
  const families = new Map();
  card.pictures.forEach((raw, n) => {
    const name = plainName(raw);
    add(names, squash(raw), n);
    const m = NUMBERED.exec(name);
    const stem = m && m[1] ? m[1] : name;
    const key = squash(stem);
    if (!families.has(key)) families.set(key, { stem, sep: m && m[1] ? m[2] : "", ...halves(stem), numbers: new Map() });
    add(families.get(key).numbers, m && m[1] ? Number(m[3]) : 0, n);
  });
  const index = { names, families: [...families.values()], byStem: families, found: new Map() };
  indexes.set(card, index);
  return index;
}

/** One of a family's pictures: the number asked for, else one that number leads to, so that the same reply always shows the same. */
function member(family, number, seed) {
  const numbers = [...family.numbers.keys()].sort((a, b) => a - b);
  const at = family.numbers.has(number) ? number : numbers[Math.abs((number || seed + 1) - 1) % numbers.length];
  const same = family.numbers.get(at);
  return same[seed % same.length];
}

/**
 * The picture a name stands for: {n, exact}, or null when the card has none like it.
 * A number past the last, a slip of the pen, or an expression the card does not have still finds a picture;
 * other clothes or another person do not.
 */
export function findPicture(card, name, seed = 0) {
  if (!card?.pictures?.length) return null;
  const index = indexOf(card);
  const asked = squash(name);
  if (!asked) return null;
  const same = index.names.get(asked);
  if (same) return { n: same[seed % same.length], exact: true, sure: true };
  const key = `${name}\n${seed}`;
  if (!index.found.has(key)) {
    const who = askedOf(card, name);
    // Called by a part of the name, or one whose pictures carry none: looked for under the name the card has.
    const own = who && who.rest ? near(index, `${who.head}${who.head ? /[_.]/.exec(name)?.[0] || "_" : ""}${who.rest}`, squash(who.head + who.rest), seed, true) : null;
    const hit = own || near(index, plainName(name).trim(), asked, seed);
    const P = peopleOf(card);
    // Nobody stands in for somebody else.
    index.found.set(key, hit && P.list.length && (who ? P.of(hit.n) !== who.i : !hit.sure) ? null : hit);
  }
  return index.found.get(key);
}
function near(index, name, asked, seed, whole = false) {
  const same = whole && index.names.get(asked);
  if (same) return { n: same[seed % same.length], exact: true, sure: true };
  const m = NUMBERED.exec(name);
  const stem = m && m[1] ? m[1] : name;
  const number = m && m[1] ? Number(m[3]) : 0;
  const pick = (family) => ({ n: member(family, number, seed), exact: false });
  const own = index.byStem.get(squash(stem));
  if (own) return { ...pick(own), sure: true };
  const { head, last } = halves(stem);
  const kin = head ? index.families.filter((f) => f.head === head) : [];
  if (kin.length) {
    const plain = kin.find((f) => PLAIN.includes(f.last));
    if (plain && PLAIN.includes(last)) return pick(plain);
    // A slip of the pen: one letter in four at most.
    const slip = Math.floor(last.length / 4);
    const close = kin.map((f) => ({ f, d: distance(f.last, last) })).sort((a, b) => a.d - b.d)[0];
    if (close.d <= slip) return { ...pick(close.f), sure: true };
    if (plain) return pick(plain);
  }
  // RisuAI's own rule: the nearest of all names, up to four letters apart. Not for short names, where four letters are everything.
  if (asked.length >= 8) {
    let best = null;
    for (const [other, list] of index.names) {
      if (Math.abs(other.length - asked.length) > 4) continue;
      const d = distance(other, asked);
      if (d <= 4 && (!best || d < best.d)) best = { d, n: list[seed % list.length] };
    }
    if (best) return { n: best.n, exact: false };
  }
  return null;
}

/**
 * The list of a card with many people: "{Ellen Joe|Lighter}_Clothed_{smile|angry}", one line for those who have the same
 * pictures, so that everybody is in it. Where even that is too long, each line gives up some, and nobody is left out.
 */
function groupedList(card, max) {
  const P = peopleOf(card);
  const sets = new Map();
  const others = [];
  card.pictures.forEach((raw, n) => {
    const i = P.of(n);
    const name = P.nameOf(n);
    if (i < 0) return others.push(name);
    const rest = name.slice((P.list[i].head || P.list[i].name).length);
    const m = /^(.*?)([.\-_ ]?)(\d{1,5})$/.exec(rest);
    const stem = m && m[1] ? m[1] : rest;
    const cut = Math.max(stem.lastIndexOf("_"), stem.lastIndexOf("."), stem.lastIndexOf(")")) + 1;
    const key = `${i}\n${stem.slice(0, cut)}`;
    if (!sets.has(key)) sets.set(key, { who: [P.list[i].head || P.list[i].name], mid: stem.slice(0, cut), last: new Map() });
    const last = sets.get(key).last;
    const word = stem.slice(cut);
    if (!last.has(word)) last.set(word, { sep: "", numbers: new Set() });
    if (m && m[1]) (last.get(word).sep = m[2]), last.get(word).numbers.add(Number(m[3]));
  });
  const lines = [];
  for (const s of sets.values()) {
    const like = lines.find((l) => {
      if (l.mid !== s.mid) return false;
      const both = [...s.last.keys()].filter((w) => l.last.has(w)).length;
      return both >= Math.max(l.last.size, s.last.size) * 0.85;
    });
    if (!like) lines.push(s);
    else {
      like.who.push(...s.who);
      for (const [w, x] of s.last) {
        const had = like.last.get(w);
        if (!had) like.last.set(w, x);
        else x.numbers.forEach((n) => had.numbers.add(n));
      }
    }
  }
  const one = ([word, { sep, numbers }]) => {
    const n = [...numbers].sort((a, b) => a - b);
    return n.length ? `${word}${sep}${n.length > 1 ? `{${n[0]}-${n.at(-1)}}` : n[0]}` : word;
  };
  const draw = (l, keep) => {
    const all = [...l.last].map(one);
    // Every so many-th, so that what is kept is of all kinds.
    const some = keep >= 1 ? all : all.filter((_, i) => Math.floor((i + 1) * keep) > Math.floor(i * keep) || !i);
    return `${l.who.length > 1 ? `{${l.who.join("|")}}` : l.who[0]}${l.mid}${some.length > 1 ? `{${some.join("|")}}` : some[0]}`;
  };
  let keep = 1;
  let out = lines.map((l) => draw(l, keep));
  const size = () => out.reduce((n, x) => n + x.length + 1, 0);
  while (size() > max && keep > 0.02) {
    keep *= 0.8;
    out = lines.map((l) => draw(l, keep));
  }
  if (size() > max) {
    // Too many lines whatever is in them: each person's first ones.
    const had = new Map();
    const turn = lines.map((l) => { const n = Math.min(...l.who.map((w) => had.get(w) || 0)); l.who.forEach((w) => had.set(w, (had.get(w) || 0) + 1)); return n; });
    const order = out.map((x, i) => i).sort((a, b) => turn[a] - turn[b] || a - b);
    let room = max;
    const stay = new Set(order.filter((i) => (room -= out[i].length + 1) >= 0));
    out = out.filter((x, i) => stay.has(i));
  }
  let left = max - size();
  for (const name of others) if ((left -= name.length + 1) > 0) out.push(name);
  return out.join("\n");
}

/** The names of a card's pictures as the model is told them, families in one line each: "A.Smile.{1-10}". */
export function pictureList(card, max = 24000) {
  const grouped = peopleOf(card).list.length ? groupedList(card, max) : "";
  if (grouped) return grouped;
  const lines = [];
  let size = 0;
  for (const f of indexOf(card).families) {
    const numbers = [...f.numbers.keys()].filter((n) => n > 0).sort((a, b) => a - b);
    const runs = [];
    for (const n of numbers) {
      const run = runs.at(-1);
      if (run && n === run[1] + 1) run[1] = n;
      else runs.push([n, n]);
    }
    const out = [];
    if (f.numbers.has(0)) out.push(f.stem);
    if (runs.length) out.push(runs.length === 1 && runs[0][0] === runs[0][1] ? `${f.stem}${f.sep}${runs[0][0]}` : `${f.stem}${f.sep}{${runs.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(",")}}`);
    for (const line of out) {
      size += line.length + 1;
      if (size > max) return lines.join("\n");
      lines.push(line);
    }
  }
  return lines.join("\n");
}

// --- what a card draws for itself -------------------------------------------------------

const MACRO_IMG = /\{\{\s*(?:img|image|asset|emotion|raw|path)::([^{}]+)\}\}/gi;
/** Whether a display script only puts a picture where a tag of the card's own stands. */
const drawsPicture = (script) => {
  MACRO_IMG.lastIndex = 0;
  if (!MACRO_IMG.test(script.out)) return false;
  // What stands around it, conditions included, is RisuAI's.
  const rest = script.out.replace(/<style\b[\s\S]*?<\/style>/gi, "").replace(MACRO_IMG, "").replace(/<[^>]*>/g, "").replace(CONTROL, "");
  return !/[\p{L}\p{N}$]/u.test(rest);
};
const CONTROL = /\{\{\s*[#/:](?:[^{}]|\{\{(?:[^{}]|\{\{(?:[^{}]|\{\{[^{}]*\}\})*\}\})*\}\})*\}\}/g;
/** A pattern as plain letters where it stands for itself: what is left of it without its classes, counts and groups. */
const literal = (pattern) => pattern.replace(/\\[a-zA-Z](?:\{[^}]*\})?/g, "").replace(/\(\?(?:<[a-zA-Z]\w*>|[:=!]|<[=!])/g, "(").replace(/(?<!\\)\[(?:\\.|[^\]\\])*\]/g, "");
const groupsIn = (pattern) => (pattern.match(/(?<!\\)\((?!\?(?:[:=!]|<[=!]))/g) || []).length;
/**
 * Whether a display script draws a panel of its own out of a block the model is told to write. One that only colours
 * what is said, or sets a name beside it, is none: what it matches is the story itself.
 */
const drawsPanel = (script) => {
  if (drawsPicture(script) || !/<[a-z!]/i.test(script.out)) return false;
  const plain = literal(script.in);
  const parts = groupsIn(script.in);
  const lettered = /\p{L}/u.test(plain);
  // "…", *…*, 'name: …'
  if (parts <= 2 && !lettered) return false;
  if (parts <= 2 && !/^[\s^]*(?:\\?[[<{(|#@`【〔《〈]|\p{Extended_Pictographic})/u.test(script.in)) return false;
  return true;
};
/** The patterns of the blocks a card draws panels from: [{in, flags}]. Kept with the chat, as every device needs them. */
export function panelsOf(card) {
  let size = 0;
  return (card?.scripts || [])
    .filter(drawsPanel)
    .map((s) => ({ in: s.in, flags: s.flags }))
    .filter((s) => (size += s.in.length) <= 20000)
    .slice(0, 40);
}
/** How such a block begins, as plain letters: "[Date:" of the pattern "\[\s*Date:\s*(.*?)…". "" when that says too little. */
export function opening(pattern) {
  const plain = pattern
    .replace(/^\^/, "")
    .replace(/\\[sS][*+?]?/g, "")
    .replace(/\\([[\](){}|.*+?^$/\\<>-])/g, "\u0001$1")
    .split(/(?<!\u0001)[([{.*+?^$|\\]/)[0]
    .replace(/\u0001/g, "")
    .replace(/\s+/g, "");
  return (plain.match(/\p{L}/gu) || []).length >= 4 ? plain : "";
}
/**
 * A card's text without the parts that tell the model to write such blocks: the section the block stands in, from its
 * heading or rule to the next, or the one paragraph where the text has no sections.
 */
export function withoutPanels(text, panels) {
  const heads = panels.map((p) => opening(p.in)).filter(Boolean);
  const told = (x) => heads.some((h) => x.replace(/\s+/g, "").includes(h));
  if (!heads.length || !told(text)) return text;
  const parts = [];
  let fenced = false;
  for (const line of text.split("\n")) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    if (!parts.length || (!fenced && /^\s*(#{1,6}\s|-{3,}\s*$|={3,}\s*$)/.test(line))) parts.push([]);
    parts.at(-1).push(line);
  }
  const drop = (part) => {
    if (!told(part)) return part;
    if (parts.length > 1 && part.length < text.length * 0.6) return "";
    // Not a section of its own: the paragraph, with the fence around it.
    return part
      .replace(/```[^\n]*\n[\s\S]*?```/g, (m) => (told(m) ? "" : m))
      .split(/\n{2,}/)
      .filter((para) => !told(para))
      .join("\n\n");
  };
  return parts
    .map((p) => drop(p.join("\n")))
    .filter((p) => p.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const slow = new Set();
/** A reply without the blocks its card would draw panels from. Where nothing else was said it is left as it is. */
function withoutBlocks(text, panels, live) {
  let t = text;
  for (const p of panels) {
    if (slow.has(p.in)) continue;
    const began = Date.now();
    try {
      t = t.replace(new RegExp(p.in, p.flags), "");
    } catch {
      // A pattern that cannot run here takes nothing out.
    }
    // One that takes this long would hold the page up at every line.
    if (Date.now() - began > 400) slow.add(p.in);
  }
  // The same kind of block written a little off its pattern, or by a card that is not on this device: [a | b | c] on lines of its own.
  t = t.replace(/^[ \t]*\[(?!가림)[^[\]]*\|[^[\]]*\|[^[\]]*\][ \t]*$/gm, "");
  // While a reply is being written, a block that has only begun.
  if (live) t = t.replace(/(^|\n)[ \t]*(?:```[^\n]*\n\s*)?\[(?!가림)[^\]]*$/, "$1");
  if (t === text) return text;
  t = t.replace(/```[^\n`]*\s*```/g, "").replace(/\n{3,}/g, "\n\n").trim();
  return t || live ? t : text;
}

// --- a card as this page plays it -------------------------------------------------------

/**
 * A card's words without its orders and screens (js/cardclean.js), with the names filled in: {setup, lore, greetings,
 * panels, cut: {parts, lore, list}}, `list` being the words left out. `firsts` are the greetings in the card's own order, those with no words among them. `lore` has a place for every entry of the card, null for one that is left out.
 * `whole` gives them as the card has them, only filled in, with what stands under any condition.
 */
export function playedCard(card, who, whole = false) {
  const env = { ...who, vars: card.vars };
  const panels = panelsOf(card);
  const fill = (x) => plainWords(x, env);
  const asked = { heads: panels.map((p) => opening(p.in)).filter(Boolean), names: indexOf(card).families.map((f) => f.stem).filter((n) => n.length > 3), who, user: who.user };
  const cut = { parts: 0, lore: 0, list: [] };
  const clean = (x, orders) => {
    if (whole) return everyWord(x, env);
    cut.list.push(...hiddenWords(x, env));
    const { text, cut: n } = cleanText(fill(x), { ...asked, orders, gone: cut.list });
    cut.parts += n;
    return text;
  };
  const words = {};
  for (const k of ["description", "personality", "scenario", "examples"]) words[k] = clean(card[k], false);
  for (const k of ["system", "depth", "after"]) words[k] = clean(card[k], true);
  const lore = card.lore.map((e) => {
    const gone = [];
    const kept = whole ? { ...e, title: fill(e.title), text: everyWord(e.text, env), ...(fill(e.text) ? {} : { off: true }) } : cleanLore(e, { ...asked, vars: card.vars, gone });
    if (!kept) cut.lore++;
    else cut.parts += gone.length;
    const lines = kept ? [...gone, ...(kept.off ? [`(빼지 않고 꺼 둔 채로 넣음: 조건이 맞을 때만 쓰는 항목) ${kept.text}`] : hiddenWords(e.text, env))] : [e.text];
    cut.list.push(...lines.filter((x) => x?.trim()).map((x) => `[로어북${e.title ? `: ${e.title}` : ""}] ${x.trim()}`));
    return kept;
  });
  const firsts = card.greetings.map((g) => plainReply(fill(g), panels));
  return { setup: setupOf(words) || card.name, lore, firsts, greetings: firsts.filter((g) => /\p{L}/u.test(g)), panels, cut };
}

/**
 * The characters of a card as a chat lists them. A card about one person is that person's; one about several, or about
 * a place with people in it, has each of them by name, the one the card is named after first.
 */
export function castOf(card, played, who) {
  const people = peopleIn([{ text: played.setup }, ...played.lore.filter((e) => e && !e.off)], who.user);
  if (people.length < 2) {
    // Nobody has a profile of their own, but the pictures are of several whom the text names.
    const { list, match, loose } = peopleOf(card);
    return list.length > 1 && list.length <= 12 && !loose && match(who.char) < 0 ? list.map((p) => p.ko || p.name) : [who.char];
  }
  const own = people.find((n) => sameName(n, who.char));
  if (own) return [own, ...people.filter((n) => n !== own)];
  // Named in its own text over and over: somebody the card describes without a profile, not the title of a world.
  const told = [played.setup, ...played.greetings].join("\n").split(who.char).length - 1;
  return told > 2 ? [who.char, ...people] : people;
}
export { sameName, isStatusLabel };

/** A setup the user has rewritten, without the orders and screens in the parts `own` knows for the card's. */
export function cleanAround(card, text, who, own) {
  const heads = panelsOf(card).map((p) => opening(p.in)).filter(Boolean);
  const names = indexOf(card).families.map((f) => f.stem).filter((n) => n.length > 3);
  return cleanText(plainWords(text, { ...who, vars: card.vars }), { heads, names, user: who.user, only: own }).text;
}

// --- the form this page writes in -------------------------------------------------------
// Here spoken words are plain and everything else stands between *asterisks*: the voices go by that. A card written
// like a novel has it the other way round, plain narration and speech in quotation marks, or narration alone.

const QUOTED = /"([^"\n]+)"|“([^”\n]+)”|「([^」\n]+)」|『([^』\n]+)』/g;
/** Whether a line with no quotation marks tells rather than speaks. */
function tells(line) {
  const ends = line.split(/(?<=[.!?…。！？])\s+/).filter((x) => /\p{L}/u.test(x));
  if (/[가-힣]/.test(line)) {
    const plain = ends.filter((x) => /(?:^|[^니])다[.…!?]*["'’”)]*$/.test(x.trim())).length;
    return plain > 0 && plain >= ends.length * 0.5 && (ends.length > 1 || line.length > 30);
  }
  return line.length > 60 && /\b(?:she|he|her|his|they|their)\b/i.test(line) && !/\b(?:I|I'm|my|you|your)\b/.test(line);
}
/** Whether a text with asterisks in it is a novel's page all the same: most of what stands outside them is told, not said. */
function mostlyTold(t) {
  const lines = t.replace(/\*[^*\n]+\*/g, "").replace(IMG, "").split("\n").filter((x) => /\p{L}/u.test(x));
  const told = lines.filter((x) => tells(x.replace(QUOTED, "")));
  const size = (list) => list.reduce((n, x) => n + x.length, 0);
  return told.length > 1 && size(told) > size(lines) * 0.6;
}
/** Prose turned into this page's form. A text whose narration stands between asterisks already is in it. */
export function pageForm(text) {
  const t = text.replace(/\*\*([^*\n]+)\*\*/g, "$1");
  if (t.includes("*") && !mostlyTold(t)) return t;
  const act = (x) => {
    const words = x.trim();
    return !words ? "" : /[\p{L}\p{N}]/u.test(words) ? `*${words}*` : "";
  };
  return t
    .split("\n")
    .map((line) => {
      if (!line.trim() || line.includes("*") || IMG_LINE.test(line) || /^\s*\[가림/.test(line)) return line;
      // Pictures stand outside the asterisks.
      const spoken = [...line.matchAll(QUOTED)];
      const inTag = (at) => [...line.matchAll(IMG)].some((m) => at >= m.index && at < m.index + m[0].length);
      const said = spoken.filter((m) => !inTag(m.index));
      const wrap = (x) => x.split(IMG_WHOLE).map((bit) => (IMG_LINE.test(bit) ? bit : act(bit))).filter(Boolean).join(" ");
      if (!said.length) return tells(line.replace(IMG, "")) ? wrap(line) : line;
      const out = [];
      let from = 0;
      for (const m of said) {
        const before = line.slice(from, m.index);
        from = m.index + m[0].length;
        // "이름: " before the words is who says them, not something told.
        const who = !out.length && /^\s*[^\s:：][^:：\n]{0,25}[:：]\s*$/.test(before);
        const words = m[1] ?? m[2] ?? m[3] ?? m[4];
        out.push(who ? `${before.trim()} ${words}` : wrap(before), who ? "" : words);
      }
      out.push(wrap(line.slice(from)));
      return out.filter(Boolean).join(" ");
    })
    .join("\n");
}

// --- a reply, with its pictures ----------------------------------------------------------

const OPEN = "\uE000";
const SHUT = "\uE001";
const MARK = /\uE000(\d+)\uE001/g;
const IMG = /<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|[“”]([^“”]*)[“”]|([^\s"'“”>]+))[^>]*>/gi;
const IMG_LINE = /^\s*<img\b[^>]*>\s*$/i;
const IMG_WHOLE = /(<img\b[^>]*>)/i;

/** What stands in a dressed text for its picture `i`. */
export const markOf = (i) => `${OPEN}${i}${SHUT}`;
/** Which pictures stand in a stretch of dressed text. */
export const marksIn = (text) => [...text.matchAll(MARK)].map((m) => Number(m[1]));
/** A dressed text with its pictures as tags again, by the names they are shown under. */
export const tagged = (text, frags) => text.replace(MARK, (m, i) => (frags[i]?.name ? `<img src="${frags[i].name}">` : "")).replace(/\n{3,}/g, "\n\n").trim();

/** The words of a dressed text alone, as they are said or read by something other than the page. */
export const bare = (text) =>
  String(text)
    .replace(MARK, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** What a script puts in place of what it matched: $1, $&, $<name> are the match's own. */
function fillMatch(out, whole, groups, named) {
  return out.replace(/\$(?:(\$)|(&)|<([^>]+)>|(\d{1,2}))/g, (m, dollar, all, name, digits) => {
    if (dollar) return "$";
    if (all) return whole;
    if (name) return named?.[name] ?? m;
    const n = Number(digits);
    if (n >= 1 && n <= groups.length) return groups[n - 1] ?? "";
    const one = Number(digits[0]);
    return one >= 1 && one <= groups.length ? (groups[one - 1] ?? "") + digits.slice(1) : m;
  });
}

/** What a card's reply says, in this page's form and without the card's own blocks. Picture tags are left as written. */
export const plainReply = (text, panels, live = false) => pageForm(scrub(withoutBlocks(String(text ?? "").replace(/<!--[\s\S]*?-->/g, ""), panels || [], live), live).replace(/\n[ \t]*(?:-{3,}|_{3,}|\*{3,})[ \t]*(?=\n|$)/g, "\n").replace(/\n{3,}/g, "\n\n").trimEnd());

/** Pictures named in some other way than by the page's tag, put into it: ![](NAME), <image src=NAME>, [NAME], or a line that is a name. */
function retag(card, text) {
  const tag = (name) => `<img src="${name.trim()}">`;
  // Whether the card has a picture of this very name, its number aside.
  const has = (name) => {
    const m = NUMBERED.exec(plainName(name).trim());
    const { names, byStem } = indexOf(card);
    return names.has(squash(name)) || (!!m?.[1] && squash(name).length > 3 && byStem.has(squash(m[1])));
  };
  let t = text
    .replace(/<img\b[^<>]*>/gi, (m) => m.replace(/\\(["'])/g, "$1"))
    .replace(/<(?:image|picture)\b[^<>]*?\b(?:src|name)\s*=\s*["']?([^"'<>]+)["']?[^<>]*>(?:\s*<\/(?:image|picture)>)?/gi, (m, name) => tag(name))
    .replace(/<img\b(?![^<>]*\bsrc\s*=)[^<>]*?\b(?:alt|name|title)\s*=\s*["']([^"'<>]+)["'][^<>]*>/gi, (m, name) => tag(name))
    .replace(/!\[([^\]\n]*)\]\(([^)\n]*)\)/g, (m, alt, name) => tag(name.trim() || alt));
  if (card?.pictures?.length) {
    t = t
      .replace(/(?<!["=\w])[[(<{]{1,2}\s*(?:(?:이미지|그림|삽화|에셋|image|img|picture|asset|emotion)\s*[:=：|]\s*)?["']?([^\]()<>{}"'\n|]{2,120}?)["']?\s*[\])>}]{1,2}/gi, (m, name) => (has(name) ? tag(name) : m))
      .replace(/^[ \t*`"']*([^\s<>*`"'][^<>*`"'\n]{1,119}?)[ \t*`"']*$/gm, (m, name) => (/[._\-\d]/.test(name) && has(name) ? tag(name) : m));
  }
  // Wrapped in marks of its own.
  return t.replace(/[`*_]{1,3}\s*(<img\b[^<>]*>)\s*[`*_]{1,3}/gi, "$1");
}

/**
 * A reply as it is drawn: {text, frags}. In the text each picture is one mark, on a paragraph of its own; `frags` says
 * which: {n, name, asked, exact}, or null for one that is not to be had. `card` is null where the card is not on this device.
 * `choose(asked, words)` answers the number of a picture in place of one the card has nothing like, or -1.
 */
export function dress(card, text, { panels = [], live = false, seed = 0, choose = null } = {}) {
  const frags = [];
  const mark = (frag) => markOf(frags.push(frag) - 1);
  let t = String(text ?? "").replace(/[\uE000\uE001]/g, "");
  // A tag that names its picture through a macro, or straight after the "img".
  t = t.replace(/<img\b[^<>]*\{\{\s*(?:img|image|asset|emotion|raw|path)::([^{}]+)\}\}[^<>]*>/gi, (m, name) => `<img src="${name.trim().replace(/["<>]/g, "")}">`);
  // The end of a reply still being written can be half a tag.
  if (live) t = t.replace(/<(?:i(?:m(?:g[^>]*)?)?)?$/i, "").replace(/\{(?:\{[^{}]*\}?)?$/, "");
  // A card with picture tags of another form has a script that says which picture each stands for.
  for (const s of (card?.scripts || []).filter(drawsPicture)) {
    try {
      t = t.replace(new RegExp(s.in, s.flags), (whole, ...rest) => {
        if (/^<img\b[^>]*\bsrc\s*=/i.test(whole)) return whole;
        const named = rest.at(-1) && typeof rest.at(-1) === "object" ? rest.pop() : null;
        return [...fillMatch(s.out, whole, rest.slice(0, -2), named).matchAll(MACRO_IMG)].map((m) => `<img src="${m[1].trim().replace(/["<>]/g, "")}">`).join("");
      });
    } catch {
      // A script that cannot run here changes nothing.
    }
  }
  t = t.replace(/<img\s*[=:]\s*["'“]?([^"'“”<>]+)["'”]?\s*\/?>/gi, (m, name) => `<img src="${name.trim()}">`);
  t = retag(card, t);
  t = plainReply(t.replace(MACRO_IMG, (m, name) => `<img src="${name.trim().replace(/["<>]/g, "")}">`), panels, live);
  const words = t.replace(IMG, " ");
  t = t.replace(IMG, (m, a, b, c, d) => {
    const asked = (a ?? b ?? c ?? d ?? "").trim();
    let hit = findPicture(card, asked, seed);
    // A name the card has nothing like, or an expression it lacks: the nearest feeling.
    if (card && choose && !hit?.sure) {
      const n = choose(asked, words);
      if (n >= 0) hit = { n, exact: false };
    }
    return mark(hit ? { n: hit.n, name: peopleOf(card).nameOf(hit.n), asked, exact: hit.exact } : null);
  });
  return { text: settle(t), frags };
}

/** Every mark on a paragraph of its own, before the words it stood in the middle of when they cannot be parted. */
function settle(text) {
  if (!text.includes(OPEN)) return text;
  return text
    .split(/\n{2,}/)
    .flatMap((para) => {
      if (!para.includes(OPEN)) return [para];
      const out = [];
      let now = "";
      for (const piece of para.split(/(\uE000\d+\uE001)/)) {
        if (!piece.startsWith(OPEN)) {
          now += piece;
          continue;
        }
        // In the middle of an *action*, or between a name and what they say.
        const whole = (now.match(/\*/g) || []).length % 2 === 1 || /^\s*[^\n]{1,30}[:：]\s*$/.test(now);
        if (!whole) {
          out.push(now);
          now = "";
        }
        out.push(piece);
      }
      out.push(now);
      return out;
    })
    .map((p) => p.trim())
    .filter((p) => p.trim())
    .join("\n\n");
}
