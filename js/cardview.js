// How a reply reads in a chat that was started from a card (js/charx.js): the
// pictures it names are found among the card's, and what the card's own display
// scripts dress up (a status window, a made-up web page) is drawn as they say.
//
// Nothing of it runs. What a script draws is stripped to plain markup and shown in
// a frame that may not run scripts, send forms, open pages or load anything from
// outside; it can only be looked at.

import { plainName, ICON } from "./charx.js?v=e50403d105";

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
  if (same) return { n: same[seed % same.length], exact: true };
  const key = `${name}\n${seed}`;
  if (!index.found.has(key)) index.found.set(key, near(index, plainName(name).trim(), asked, seed));
  return index.found.get(key);
}
function near(index, name, asked, seed) {
  const m = NUMBERED.exec(name);
  const stem = m && m[1] ? m[1] : name;
  const number = m && m[1] ? Number(m[3]) : 0;
  const pick = (family) => ({ n: member(family, number, seed), exact: false });
  const own = index.byStem.get(squash(stem));
  if (own) return pick(own);
  const { head, last } = halves(stem);
  const kin = head ? index.families.filter((f) => f.head === head) : [];
  if (kin.length) {
    const plain = kin.find((f) => PLAIN.includes(f.last));
    if (plain && PLAIN.includes(last)) return pick(plain);
    // A slip of the pen: one letter in four at most.
    const slip = Math.floor(last.length / 4);
    const close = kin.map((f) => ({ f, d: distance(f.last, last) })).sort((a, b) => a.d - b.d)[0];
    if (close.d <= slip) return pick(close.f);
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

/** The names of a card's pictures as the model is told them, families in one line each: "A.Smile.{1-10}". */
export function pictureList(card, max = 24000) {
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

// --- a reply, dressed ----------------------------------------------------------------

const OPEN = "\uE000";
const SHUT = "\uE001";
const MARK = /\uE000(\d+)\uE001/g;
const IMG = /<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|[“”]([^“”]*)[“”]|([^\s"'“”>]+))[^>]*>/gi;
const MACRO_IMG = /\{\{\s*(?:img|image|asset|emotion|raw|path)::([^{}]+)\}\}/gi;
const slow = new WeakSet();

/** The words of a dressed text alone, as they are said or read by something other than the page. */
export const bare = (text) =>
  String(text)
    .replace(MARK, " ")
    // A status line left as it came, where the card that would have drawn it is not here.
    .replace(/\[[^[\]]*\|[^[\]]*\]/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** What a script puts in place of what it matched: $1, $&, $<name> are the match's own. */
function fillMatch(out, whole, groups, named, asHtml) {
  const said = (x) => (asHtml ? String(x ?? "").replace(/\n/g, "<br>") : String(x ?? ""));
  return out.replace(/\$(?:(\$)|(&)|<([^>]+)>|(\d{1,2}))/g, (m, dollar, all, name, digits) => {
    if (dollar) return "$";
    if (all) return said(whole);
    if (name) return named ? said(named[name]) : m;
    let n = Number(digits);
    if (n >= 1 && n <= groups.length) return said(groups[n - 1]);
    n = Number(digits[0]);
    return n >= 1 && n <= groups.length ? said(groups[n - 1]) + digits.slice(1) : m;
  });
}

/**
 * A reply as it is drawn: {text, frags}. In the text each picture and each thing a script drew is one mark,
 * on a paragraph of its own; `frags` says what each mark is: {kind: "pic", n, name, exact}, {kind: "lost", name}
 * or {kind: "html", html}. `card` is null where the card is not on this device: then the tags are only taken out.
 */
export function dress(card, text, { char = "", user = "", live = false, seed = 0 } = {}) {
  const frags = [];
  const mark = (frag) => `${OPEN}${frags.push(frag) - 1}${SHUT}`;
  let t = String(text ?? "").replace(/[\uE000\uE001]/g, "");
  if (live) {
    // The end of a reply still being written can be half a tag.
    t = t.replace(/<(?:i(?:m(?:g[^>]*)?)?)?$/i, "").replace(/\{(?:\{[^{}]*\}?)?$/, "");
  }
  t = t.replace(/<!--[\s\S]*?-->/g, "");
  const picture = (raw) => {
    const name = String(raw).trim();
    const hit = findPicture(card, name, seed);
    if (hit) return mark({ kind: "pic", n: hit.n, name: plainName(card.pictures[hit.n]), asked: name, exact: hit.exact });
    return mark(card ? { kind: "lost", name: name.slice(0, 80) } : { kind: "gone" });
  };
  t = t.replace(IMG, (m, a, b, c, d) => picture(a ?? b ?? c ?? d ?? "")).replace(MACRO_IMG, (m, name) => picture(name));

  // Inside what a script draws, a picture is written as its number: the address goes in when it is shown.
  const inFrame = (frag) => (frag?.kind === "pic" ? `<img src="cardpic:${frag.n}:">` : frag?.kind === "html" ? frag.html : "");
  const src = (name) => {
    const hit = findPicture(card, name, seed);
    return hit ? `cardpic:${hit.n}:` : "";
  };
  const macros = (out) => {
    let now = out
      .replace(/\{\{\s*char\s*\}\}/gi, () => escapeText(char))
      .replace(/\{\{\s*user\s*\}\}/gi, () => escapeText(user))
      .replace(/\{\{\s*source::char\s*\}\}/gi, `cardpic:${ICON}:`)
      .replace(/\{\{\s*(?:raw|path)::([^{}]+)\}\}/gi, (m, name) => src(name.trim()))
      .replace(/\{\{\s*(?:img|image|asset|emotion)::([^{}]+)\}\}/gi, (m, name) => `<img src="${src(name.trim())}">`);
    // What this page has no meaning for is left out, from the innermost outwards.
    for (let i = 0; i < 8 && /\{\{[^{}]*\}\}/.test(now); i++) now = now.replace(/\{\{[^{}]*\}\}/g, "");
    return now;
  };
  const drawn = (html) => {
    if (live) return mark({ kind: "soon" });
    const { html: clean, only } = cleanHtml(macros(html.replace(MARK, (m, i) => inFrame(frags[i]))), src, card.id);
    if (only >= 0 && only !== ICON) return mark({ kind: "pic", n: only, name: plainName(card.pictures[only]), exact: true });
    return clean ? mark({ kind: "html", html: clean }) : "";
  };
  for (const s of card?.scripts || []) {
    if (slow.has(s)) continue;
    const began = Date.now();
    try {
      const asHtml = /<[a-z!/]/i.test(s.out);
      t = t.replace(new RegExp(s.in, s.flags), (whole, ...rest) => {
        const named = rest.at(-1) && typeof rest.at(-1) === "object" ? rest.pop() : null;
        const groups = rest.slice(0, -2);
        const out = fillMatch(s.out.replaceAll("$n", "\n"), whole, groups, named, asHtml);
        return asHtml ? drawn(out) : macros(out);
      });
    } catch {
      // A script that cannot run here changes nothing.
    }
    // A pattern that takes this long would hold the page up at every line.
    if (Date.now() - began > 400) slow.add(s);
  }
  // Markup written straight into the reply, as some cards have the model do.
  if (card) t = t.replace(/<(style|div|table|details|section|center)\b[\s\S]*<\/(?:style|div|table|details|section|center)>/i, (html) => drawn(html));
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

const escapeText = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// --- what a script draws ---------------------------------------------------------------

const TAGS = new Set(
  ("a,abbr,article,aside,b,big,blockquote,br,button,caption,center,cite,code,col,colgroup,dd,del,details,dfn,div,dl,dt,em,figcaption,figure,font,footer,h1,h2,h3,h4,h5,h6," +
    "header,hr,i,img,input,ins,kbd,label,li,main,mark,meter,nav,ol,p,pre,progress,q,rp,rt,ruby,s,samp,section,small,span,strike,strong,style,sub,summary,sup,table,tbody,td," +
    "tfoot,th,thead,time,tr,tt,u,ul,var,wbr").split(","),
);
const ATTRS = new Set("align,alt,bgcolor,border,cellpadding,cellspacing,checked,class,color,cols,colspan,dir,face,for,height,high,id,lang,low,max,min,name,open,optimum,role,rowspan,size,span,start,style,title,type,valign,value,width".split(","));
const cleaned = new Map();

/** Markup with nothing but looks left in it: {html, only}; `only` is a picture's number when that one picture is all it shows, else -1. */
export function cleanHtml(html, src = () => "", of = "") {
  const key = `${of}\n${html}`;
  if (cleaned.has(key)) return cleaned.get(key);
  // Parsed apart from the page: nothing in it loads or runs.
  const body = new DOMParser().parseFromString(`<!doctype html><body>${html}`, "text/html").body;
  for (const el of [...body.querySelectorAll("*")]) {
    const tag = el.localName;
    if (!TAGS.has(tag) || el.namespaceURI !== "http://www.w3.org/1999/xhtml") {
      // What a tag this page does not know holds is kept where it is words; what a program or a form would read is not.
      if (/^(script|iframe|object|embed|template|noscript|svg|math|select|textarea|title|audio|video|source|link|meta|base)$/.test(tag) || el.namespaceURI !== "http://www.w3.org/1999/xhtml") el.remove();
      else el.replaceWith(...el.childNodes);
      continue;
    }
    const from = tag === "img" ? el.getAttribute("src") || "" : "";
    for (const { name } of [...el.attributes]) if (!ATTRS.has(name)) el.removeAttribute(name);
    if (tag === "input" && !/^(checkbox|radio|range)$/.test(el.getAttribute("type") || "")) el.remove();
    if (tag === "img") {
      const to = /^cardpic:\d+:$/.test(from) ? from : /^data:image\/(png|jpeg|webp|gif);base64,[\w+/=\s]+$/i.test(from) ? from : from ? src(from) : "";
      if (to) el.setAttribute("src", to);
      else el.remove();
    }
  }
  const walk = document.createTreeWalker(body, NodeFilter.SHOW_COMMENT);
  const notes = [];
  while (walk.nextNode()) notes.push(walk.currentNode);
  for (const note of notes) note.remove();
  const pics = body.querySelectorAll("img");
  const words = [...body.childNodes].map((n) => (n.nodeType === 1 ? [n, ...n.querySelectorAll("*")].filter((e) => e.localName !== "style").flatMap((e) => [...e.childNodes]) : [n])).flat().some((n) => n.nodeType === 3 && n.data.trim());
  const only = pics.length === 1 && !words && !body.querySelector("input,button,table,hr") ? Number(/^cardpic:(\d+):$/.exec(pics[0].getAttribute("src"))?.[1] ?? -1) : -1;
  const done = { html: words || pics.length || body.querySelector("input,button,table,hr") ? body.innerHTML.trim() : "", only };
  if (cleaned.size > 300) cleaned.clear();
  cleaned.set(key, done);
  return done;
}

const POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src blob: data:";
const LOOK =
  ":root{color-scheme:dark}html,body{margin:0;padding:0;background:transparent}" +
  'body{display:flow-root;color:#e6e9ee;font:15px/1.6 "Pretendard","Noto Sans KR","Malgun Gothic",system-ui,sans-serif;overflow-x:auto;overflow-y:hidden;overflow-wrap:anywhere}img{max-width:100%}';
/** The page a frame shows. `address` gives the address of a picture by its number. */
export async function framePage(html, address) {
  const urls = new Map();
  for (const [, n] of html.matchAll(/cardpic:(\d+):/g)) if (!urls.has(n)) urls.set(n, (await address(Number(n)).catch(() => "")) || "data:,");
  return (
    `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><style>${LOOK}</style></head><body>` +
    html.replace(/cardpic:(\d+):/g, (m, n) => urls.get(n)) +
    "</body></html>"
  );
}

// How tall each thing drawn came out, so that a chat opened again does not jump.
const heights = new Map();
const TALLEST = 4000;
/** Puts the frame into the place drawn for it, once that place is near the view. `grew` is told when its height changes. */
export function placeFrame(place, html, address, grew = () => {}) {
  place.style.height = `${heights.get(html) || 160}px`;
  const fill = async () => {
    const page = await framePage(html, address);
    if (!place.isConnected || place.firstChild) return;
    const frame = document.createElement("iframe");
    // No word that lets anything run, submit, open or leave: only that this page may measure it.
    frame.setAttribute("sandbox", "allow-same-origin");
    frame.setAttribute("referrerpolicy", "no-referrer");
    frame.title = "카드 화면";
    let changes = 0;
    const measure = () => {
      const doc = frame.contentDocument;
      if (!doc?.body) return;
      const h = Math.min(Math.ceil(doc.body.getBoundingClientRect().height), TALLEST);
      // Something sized by the frame itself would grow with it for ever.
      if (!h || h === heights.get(html) || ++changes > 20) return;
      heights.set(html, h);
      place.style.height = `${h}px`;
      grew();
    };
    frame.addEventListener("load", () => {
      const doc = frame.contentDocument;
      if (!doc?.body) return;
      place.style.height = `${heights.get(html) || 160}px`;
      measure();
      if (typeof ResizeObserver === "function") new ResizeObserver(measure).observe(doc.body);
    });
    frame.srcdoc = page;
    place.append(frame);
  };
  if (typeof IntersectionObserver !== "function") return void fill();
  const watch = new IntersectionObserver(
    (seen) => {
      if (!seen.some((one) => one.isIntersecting)) return;
      watch.disconnect();
      fill();
    },
    { rootMargin: "800px" },
  );
  watch.observe(place);
}
