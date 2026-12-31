// The page: sessions, the chat log, the dialogs.

import { buildSystem, directorNote, sheetText, loreNow, pictureNote } from "./prompt.js?v=10a7bc3c2c";
import { makeClient, listModels, runTurn, askOnce, explain, DEFAULT_MODEL } from "./api.js?v=10a7bc3c2c";
import * as voice from "./voice.js?v=10a7bc3c2c";
import { castVoices } from "./cast.js?v=10a7bc3c2c";
import * as gemini from "./gemini.js?v=10a7bc3c2c";
import * as picture from "./picture.js?v=10a7bc3c2c";
import * as imagegen from "./imagegen.js?v=10a7bc3c2c";
import * as sync from "./sync.js?v=10a7bc3c2c";
import * as charx from "./charx.js?v=10a7bc3c2c";
import * as cardsync from "./cardsync.js?v=10a7bc3c2c";
import { gallery, unclear, kinds, wordOf, peopleOf } from "./cardpick.js?v=10a7bc3c2c";
import { dress, findPicture, bare, tagged, markOf, marksIn, plainReply, pictureList, panelsOf, withoutPanels, playedCard, cleanAround, castOf, sameName, isStatusLabel } from "./cardview.js?v=10a7bc3c2c";

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = "barp.settings";
const DB_NAME = "barp-free";
const DEFAULT_MODELS = [
  { id: "claude-opus-5-6", name: "Claude Opus 5.6" },
  { id: "claude-sonnet-5-6", name: "Claude Sonnet 5.6" },
  { id: "claude-haiku-5-5", name: "Claude Haiku 5.5" },
  { id: "claude-fable-5-2", name: "Claude Fable 5.2" },
];

const state = {
  settings: {
    apiKey: "",
    model: DEFAULT_MODEL,
    effort: "medium",
    length: "normal",
    tone: "standard",
    lastFree: "",
    showThinking: true,
    fallbacks: true,
    baseURL: "",
    models: DEFAULT_MODELS,
    // Voices. The key, the model that speaks and the model that translates are the account's; the rest is this page's own.
    // Chat on Gemini: the model in use ("" for Claude), its key and address. This page's own.
    freeChat: "",
    geminiKey: "",
    geminiBase: "",
    xiKey: "",
    xiBase: "",
    voiceModel: voice.DEFAULT_VOICE_MODEL,
    voiceModels: voice.VOICE_MODELS,
    translationModel: "",
    freeVoiceWhen: "auto",
    freeVoiceLanguage: "",
    freeCue: true,
    freeCast: true,
    freeActing: true,
    freeWide: false,
    // Chats kept in step between devices: off until the user sets it up, device by device.
    freeSync: false,
    freeSyncRepo: "",
    freeSyncToken: "",
    freeSyncPass: "",
    freeSyncBase: "",
    ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"),
  },
  sessions: [],
  current: null,
  busy: false,
  abort: null,
};

// --- storage: sessions live in IndexedDB, settings in localStorage ----------

const db = new Promise((resolve, reject) => {
  const open = indexedDB.open(DB_NAME, 1);
  open.onupgradeneeded = () => open.result.createObjectStore("sessions", { keyPath: "id" });
  open.onsuccess = () => resolve(open.result);
  open.onerror = () => reject(open.error);
});
const tx = async (mode, run) => {
  const store = (await db).transaction("sessions", mode).objectStore("sessions");
  return new Promise((resolve, reject) => {
    const req = run(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
};
const putSession = (s) => tx("readwrite", (store) => store.put(s));
/** A chat as it was changed here just now: marked with the time, stored, and sent on to the user's other devices in a moment. */
const saveSession = (s) => {
  // Later than the version it was made from, even where that came from a device whose clock runs ahead.
  s.edited = Math.max(Date.now(), editedAt(s) + 1);
  const done = putSession(s);
  syncSoon();
  return done;
};
/** When a chat was last changed in any way, on whichever device. */
const editedAt = (s) => Math.max(Number(s.edited) || 0, Number(s.updated) || 0);
const removeSession = (id) => tx("readwrite", (store) => store.delete(id));
const saveSettings = () => localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
// Take in what another tab saved, so a later save here does not undo it.
window.addEventListener("storage", (e) => {
  if (e.key !== SETTINGS_KEY || !e.newValue) return;
  try {
    Object.assign(state.settings, JSON.parse(e.newValue));
  } catch {
    // Not ours to fix.
  }
});

// --- rendering ---------------------------------------------------------------

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/**
 * Paragraphs, line breaks, and *actions* in italics. Nothing else is markup. `s` and `frags` are given for a chat
 * from a card: a mark in the text is one of its pictures (js/cardview.js).
 */
function format(text, s = null, frags = []) {
  return escapeHtml(text.trim())
    .split(/\n{2,}/)
    .map((p) => {
      const mark = /^\uE000(\d+)\uE001$/.exec(p.trim());
      if (mark) return s?.card ? cardPicture(s, frags[mark[1]]) : "";
      // The model's own report that it held something back.
      const held = /^\[가림[:：]/.test(p) ? ' class="held"' : "";
      return `<p${held}>${p.replace(/\*([^*\n]+)\*/g, "<em>$1</em>").replace(/\n/g, "<br>")}</p>`;
    })
    .join("");
}

// --- chats from a character card ------------------------------------------------
// A chat started from a .charx names its card: s.card = {id, name, user, list, scan, greeted, panels, form, basics}. The card
// itself, with its pictures, is kept apart (js/charx.js), on the devices where the file was opened or which got it
// from another of the user's devices (js/cardsync.js); `list`, the
// names of its pictures, is with the chat, as the model is told them wherever the chat goes on. `panels` are the blocks
// the card would draw on RisuAI's screen: they are taken out of replies here. `form` is the shape of the chat's own setup,
// `basics` the pictures the user has set as somebody's everyday one ({name: picture's name}).

const cardOf = (s) => (s?.card ? charx.cardNow(s.card.id) : null);
// Cards looked for and not found on this device, and those being looked for.
const lacking = new Set();
const seeking = new Set();
/** Reads the card of a chat that is about to be drawn, and draws the chat again once it is there. */
function seekCard(s) {
  const id = s?.card?.id;
  if (!id || charx.cardNow(id) || lacking.has(id) || seeking.has(id)) return;
  seeking.add(id);
  charx
    .getCard(id)
    .catch(() => null)
    .then((card) => {
      seeking.delete(id);
      if (!card) lacking.add(id);
      if (state.current?.card?.id === id) bringUp(state.current);
      if (state.current?.card?.id === id && !state.busy) renderChat();
    });
}
const CARD_FORM = 5;
const panelsIn = (s) => s.card.panels || panelsOf(cardOf(s));
/** A reply with its pictures set apart: {text, frags}. As it is, where the chat has no card. */
const dressed = (s, texts, more = {}) => {
  const text = texts.join("\n\n");
  return s.card ? dress(cardOf(s), text, { panels: panelsIn(s), ...more }) : { text, frags: [] };
};

// Whoever speaks in a reply is seen in it. Where the model's own reply has no picture of them, or that of a place alone,
// one is put in as it is drawn (js/cardpick.js): by the feeling of the moment, or else their everyday one. What is stored
// stays as the model wrote it, so this goes for replies of long ago too, and for a picture the user sets later.

const measuring = new WeakSet();
/** Has a card's pictures measured, which tells a place from a person where the name does not, and the chat drawn again. */
function measureCard(card) {
  if (measuring.has(card)) return;
  measuring.add(card);
  charx
    .measure(card, unclear(card))
    .catch(() => false)
    .then((news) => news && state.current?.card?.id === card.id && !state.busy && renderChat());
}
/** Whether a chat's card is about many people while the chat lists none of them, only the card's own title. */
function crowdOf(s) {
  const card = cardOf(s);
  if (!card?.pictures?.length || s.names?.length > 1) return false;
  const P = peopleOf(card);
  return P.list.length > 1 && !P.loose && P.match(castNames(s)[0]) < 0;
}
const castPictures = new WeakMap();
/** Whose the pictures of a chat's card are (js/cardpick.js), for those listed and the `others` who speak. Null without the card or pictures. */
function galleryOf(s, others = []) {
  const card = cardOf(s);
  if (!card?.pictures.length) return null;
  measureCard(card);
  const listed = crowdOf(s) ? [] : castNames(s);
  const names = [...listed, ...others];
  const seen = names.length > 1 ? seenWith(s, card) : null;
  const key = JSON.stringify([names, s.card.basics, s.card.name, seen?.words]);
  const had = castPictures.get(s) || new Map();
  castPictures.set(s, had);
  const old = had.get(key);
  if (old && old.card === card && old.shapes === card.shapes && old.scenario === s.scenario && old.sheet === s.sheet) return old.of;
  const setup = [s.scenario, ...Object.entries(s.sheet?.cast || {}).map(([name, x]) => `${name}\n${Object.values(x).join("\n")}`), ...(s.sheet?.lore || []).map((e) => `${e.title}\n${e.text}`)].join("\n\n");
  const of = gallery(card, { names, setup, shapes: card.shapes, seen: seen?.words, basics: s.card.basics, main: listed.find((n) => sameName(n, s.card.name)) || "" });
  if (had.size > 20) had.clear();
  had.set(key, { of, card, shapes: card.shapes, scenario: s.scenario, sheet: s.sheet });
  return of;
}
const seenIn = new WeakMap();
/** Which words of the pictures' names the model has put beside whose lines: {words: {name: {word: times}}}. */
function seenWith(s, card) {
  const replies = turns(s).filter((t) => t.kind === "bot").map((t) => t.texts.join("\n\n"));
  const key = `${card.id}\n${(s.names || []).join()}\n${replies.length}\n${replies.reduce((n, x) => n + x.length, 0)}\n${replies.at(-1) || ""}`;
  if (seenIn.get(s)?.key === key) return seenIn.get(s);
  const words = {};
  for (const reply of replies) {
    if (!/<img|\{\{|\[/i.test(reply)) continue;
    const { text, frags } = dressed(s, [reply]);
    for (const p of speakerParts(s, text)) {
      if (!p.named) continue;
      for (const i of marksIn(p.text)) {
        const word = frags[i] ? wordOf(card, frags[i].n) : "";
        if (word) (words[p.who.name] ??= {})[word] = (words[p.who.name][word] || 0) + 1;
      }
    }
  }
  seenIn.set(s, { key, words });
  return seenIn.get(s);
}
/** The pictures set as somebody's everyday one, held to their shape. Null when there are none. */
function basicsOf(raw) {
  const all = Object.entries(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}).filter(([name, x]) => name && name !== "__proto__" && typeof x === "string" && x);
  return all.length ? Object.fromEntries(all.slice(0, 24).map(([name, x]) => [name.slice(0, 24), x.slice(0, 200)])) : null;
}
/** The card's own picture, for the one it is named after where none of its other pictures is of a person. */
const iconFor = (s, name) => (cardOf(s)?.icon && (castNames(s).length < 2 || sameName(name, s.card.name)) && name === (castNames(s).find((n) => sameName(n, s.card.name)) || castNames(s)[0]) ? charx.ICON : -1);

/** One reply as it is shown: {text, frags}, with a picture of everybody who speaks. `last` is the picture of each before it. */
function shownReply(s, texts, end, last) {
  const g = galleryOf(s);
  const crowd = crowdOf(s);
  const listed = crowd ? [] : castNames(s);
  const solo = listed.length === 1;
  const choose = g && ((asked, text) => g.choose(solo ? listed[0] : "", { asked, text, last: last[solo ? listed[0] : ""] ?? -1, seed: end }));
  const { text, frags } = dressed(s, texts, { seed: end, choose });
  if (!g) return { text, frags };
  const parts = speakerParts(s, text);
  const others = [...new Set(parts.map((p) => p.who.name))].filter((n) => !listed.includes(n));
  const more = others.length ? galleryOf(s, others) : g;
  const here = new Map();
  if (more.crowd) {
    // A picture of somebody who is not in the reply at all, put beside another's words: theirs is shown instead.
    const card = cardOf(s);
    const P = peopleOf(card);
    const there = new Set([...parts.filter((p) => p.named || solo).map((p) => more.key(p.who.name)), ...more.told(bare(text))]);
    for (const p of parts) {
      if (!(p.named || solo) || P.match(p.who.name) < 0) continue;
      for (const i of marksIn(p.text)) {
        const f = frags[i];
        const whose = f ? more.owner(f.n) : "";
        if (!whose || there.has(whose)) continue;
        const own = P.list[P.match(p.who.name)].name;
        const now = P.nameOf(f.n);
        const asked = own + now.slice(P.list[P.of(f.n)].name.length);
        const hit = findPicture(card, asked, end);
        const n = hit?.sure ? hit.n : more.choose(p.who.name, { asked, text: bare(p.text), seed: end });
        if (n >= 0) frags[i] = { ...f, n, name: P.nameOf(n), exact: false };
      }
    }
  }
  const show = (name, n) => {
    here.set(name, n);
    last[name] = n;
  };
  for (const p of parts)
    for (const i of marksIn(p.text)) {
      const n = frags[i]?.n;
      if (n === undefined || !more.person(n)) continue;
      const whose = more.owner(n) || g.owner(n);
      show(whose || (solo ? listed[0] : more.key(p.who.name)), n);
    }
  const paras = text.trim().split(/\n{2,}/).filter((p) => p.trim());
  const add = [];
  const see = (as, words, at) => {
    const name = more.key(as);
    if (here.has(name)) return true;
    const from = listed.includes(name) || crowd ? g : more;
    let n = from.choose(name, { text: words, last: last[name] ?? -1, seed: end });
    if (n < 0 && !crowd) n = iconFor(s, name);
    if (n < 0) return false;
    show(name, n);
    add.push([at, frags.push({ n, name: n === charx.ICON ? "" : peopleOf(cardOf(s)).nameOf(n), asked: "", exact: true }) - 1]);
    return true;
  };
  const told = !solo && !parts.some((p) => p.named || /\p{L}/u.test(voice.spoken(bare(p.text))));
  if (told) {
    // Nobody says a word: whoever the reply tells of.
    const all = bare(text);
    const times = crowd ? g.told(all, true).map((name) => ({ name })) : listed.map((name) => ({ name, n: Math.max(...callsOf(name).map((c) => all.split(c).length - 1)) })).filter((x) => x.n).sort((x, y) => y.n - x.n);
    for (const { name } of times.length ? times : [...here.keys()].length ? [] : crowd ? [] : [{ name: listed.find((n) => last[n] >= 0) || listed[0] }]) if (see(name, all, 0)) break;
  } else for (const p of parts) if ((p.text || solo) && (p.named || !crowd)) see(p.who.name, bare(p.text), p.at);
  // Behind a picture of the place that stands there already, before the words.
  for (const [at, i] of add.sort((x, y) => y[0] - x[0])) {
    let k = Math.min(at, paras.length);
    while (k < paras.length && /^\uE000\d+\uE001$/.test(paras[k].trim())) k++;
    paras.splice(k, 0, markOf(i));
  }
  return { text: paras.join("\n\n"), frags };
}
/** What somebody is called in a story: the name, its parts, and a Korean name without the family's. */
const callsOf = (name) => [name, ...name.split(/[\s·]+/), ...(/^[가-힣]{3}$/.test(name) ? [name.slice(1)] : [])].filter((x) => x.length > 1 || x === name);

const shownReplies = new WeakMap();
/** The replies of a card chat as they are shown, by the place each ends at. What has not changed is not worked out again. */
function shownIn(s) {
  const g = galleryOf(s);
  const had = shownReplies.get(s);
  const same = had && had.g === g && had.card === cardOf(s) && had.names === s.names ? had.list : [];
  const list = [];
  let kept = true;
  let last = {};
  for (const [i, t] of turns(s).filter((x) => x.kind === "bot").entries()) {
    const raw = t.texts.join("\n\n");
    const old = same[i];
    if (!(kept &&= old?.raw === raw && old.end === t.end)) {
      last = { ...last };
      list.push({ raw, end: t.end, ...shownReply(s, t.texts, t.end, last), last });
    } else {
      list.push(old);
      last = old.last;
    }
  }
  shownReplies.set(s, { g, card: cardOf(s), names: s.names, list });
  return new Map(list.map((x) => [x.end, x]));
}
/** A reply's words alone, for what draws it or reads it. */
const wordsOf = (s, texts) => (s.card ? bare(dressed(s, texts).text) : texts.join("\n\n"));
/** The chat so far as the model is sent it: a card chat's replies without the card's blocks and in this page's form, so that it goes on in it. */
const historyOf = (s, seen = s.card ? shownIn(s) : null) =>
  !s.card
    ? s.messages
    : s.messages.map((m, at) => {
        if (m.role !== "assistant" || !Array.isArray(m.content)) return m;
        // As it is shown, with the pictures put in, so that the model goes on so.
        const said = m.content.filter((b) => b.type === "text" && b.text.trim());
        const drawn = said.length === 1 && s.card.list && seen.get(at);
        if (drawn && drawn.raw === said[0].text && drawn.frags.length) {
          const text = tagged(drawn.text, drawn.frags);
          return text === said[0].text ? m : { ...m, content: m.content.map((b) => (b === said[0] ? { ...b, text } : b)) };
        }
        const content = m.content.map((b) => {
          const text = b.type === "text" ? plainReply(b.text, panelsIn(s)) : "";
          return text && text !== b.text ? { ...b, text } : b;
        });
        return content.some((b, i) => b !== m.content[i]) ? { ...m, content } : m;
      });
/** The language the characters of a card chat speak: that of what has been said in it. A card's own setup is often in another. */
function spokenIn(s) {
  const said = s.messages.flatMap((m) => (Array.isArray(m.content) ? m.content.filter((b) => b.type === "text").map((b) => bare(dressed(s, [b.text]).text)) : [])).join("\n") || s.messages.map((m) => (typeof m.content === "string" ? m.content : "")).join("\n");
  const n = (re) => (said.match(re) || []).length;
  const ko = n(/[가-힣]/g);
  const ja = n(/[ぁ-ゖァ-ヺ]/g);
  const zh = n(/[一-鿿]/g);
  const en = n(/[A-Za-z]/g) / 3;
  if (!(ko + ja + zh + en)) return "ko";
  return ko >= ja && ko >= zh && ko >= en ? "ko" : ja && ja * 4 >= zh && ja + zh >= en ? "ja" : zh >= en ? "zh" : "en";
}
/** What a card says of its character, without how it is to be played: what a voice is looked for from. */
const characterOf = (s) => (s.scenario || "").split(/^## (?:Example dialogue|How it is played)$/m)[0];
/** Which of a card's greetings a text was made from: the one most of its words stand in. -1 for none. */
function greetingOf(card, text) {
  const words = [...new Set(text.match(/[\p{L}\p{N}]{2,}/gu) || [])];
  const had = card.greetings.map((g) => words.filter((w) => g.includes(w)).length);
  const best = had.indexOf(Math.max(...had, 0));
  return words.length && had[best] >= words.length * 0.7 ? best : -1;
}
/**
 * The setup and lore of a card chat put into the form this page plays cards in: without the card's orders to the model
 * and its screens. What the user wrote or rewrote is left alone; only what stands there as the card had it is replaced.
 */
function tidyCard(s, card) {
  const who = { char: s.card.name, user: s.card.user };
  const now = playedCard(card, who);
  const said = (x) => (x || "").trim();
  const olds = [s.card.panels || [], []];
  const before = olds.map((panels) => said(withoutPanels(charx.fillIn(charx.setupOf(card), who), panels)));
  if (before.includes(said(s.scenario))) s.scenario = now.setup;
  else {
    // Rewritten by the user: the card's own paragraphs are cleaned where they still stand, and nothing else is.
    const flat = (x) => x.replace(/\s+/g, " ").trim();
    const own = flat(before[1]) + "\n" + flat(playedCard(card, who, true).setup);
    s.scenario = cleanAround(card, s.scenario, who, (x) => own.includes(flat(x))) || s.scenario;
  }
  if (s.sheet?.lore) {
    const was = new Map(card.lore.map((e, i) => [said(charx.fillIn(e.text, who)), i]));
    const lore = s.sheet.lore.map((e) => {
      const i = was.get(said(e.text));
      if (i === undefined) return e;
      const kept = now.lore[i];
      return kept && { ...e, title: e.title && kept.title ? kept.title : e.title, text: kept.text, ...(kept.off ? { off: true } : {}) };
    });
    s.sheet = cleanSheet({ ...s.sheet, lore: lore.filter(Boolean) });
    if (!Object.keys(s.sheet).length) delete s.sheet;
  }
  // The card's first line was written into the chat as this page then read it, at times without what is said in it.
  const first = s.card.greeted && s.messages[1]?.role === "assistant" && Array.isArray(s.messages[1].content) ? s.messages[1].content.find((b) => b.type === "text") : null;
  const again = first && greetingOf(card, first.text);
  if (again >= 0 && /\p{L}/u.test(now.firsts[again] || "")) first.text = now.firsts[again];
  s.card.panels = now.panels;
  s.card.form = CARD_FORM;
  s.system = systemOf(s);
}
const systemOf = (s) => buildSystem(s.scenario, { names: s.names, ...s.opts, sheet: s.sheet, card: s.card ? { pictures: s.card.list, example: exampleOf(s), people: peopleFor(s) } : null });
/** The people of a card with many, as the model is told them: "Ellen Joe (엘렌 조)". Null where the chat's card is not such a one. */
const peopleFor = (s, card = cardOf(s)) => {
  const list = card?.pictures?.length ? peopleOf(card).list : [];
  return list.length > 1 ? { list: list.map((p) => `${p.name}${p.ko ? ` (${p.ko})` : ""}`), alone: crowdOf(s) } : null;
};
/** The name of a picture of a person, for the model to see how one is written. "" where the card is not here. */
const exampleOf = (s) => {
  const g = galleryOf(s);
  const n = g ? (crowdOf(s) ? peopleOf(cardOf(s)).list.map((p) => p.name) : castNames(s)).map(g.basic).find((x) => x >= 0) : undefined;
  return n === undefined ? "" : peopleOf(cardOf(s)).nameOf(n);
};
/** A card chat begun before this page put cards into its own form is put into it once, where it stands. */
async function bringUp(s) {
  if (!s?.card || s.card.form === CARD_FORM || state.busy) return;
  const card = await charx.getCard(s.card.id).catch(() => null);
  if (s.card.form === CARD_FORM || state.busy || sameChat(s) !== s) return;
  // Its card is on another device: done there, or here once the card has come.
  if (!card) return;
  // One in the form before this one has its voices already.
  const voiced = s.card.form >= 2;
  if (s.card.form >= 3) {
    // In this page's form already: what it is told of pictures is all that is new.
    s.card.form = CARD_FORM;
    if (s.card.list) s.card.list = pictureList(card);
    s.system = systemOf(s);
  } else {
    if (s.card.list) s.card.list = pictureList(card);
    tidyCard(s, card);
    if (s.messages.length) s.revise = s.messages.length;
  }
  await saveSession(s);
  if (state.current === s && !state.busy) renderChat();
  // Voices looked for in the language of the setup rather than the one spoken are looked for again,
  // unless the user picked one. The ones there were stay among the candidates.
  const picked = Object.keys(s.cast?.avoided || {}).length;
  if (!voiced && !picked && (!s.cast || (!state.settings.freeVoiceLanguage && s.cast.language !== spokenIn(s))) && voiceOn() && state.settings.freeCast !== false && state.settings.apiKey) cast(s);
}
/** Whether the chat opens with the card's own first line. */
const hasGreeting = (s) => !!s?.card?.greeted && s.messages[1]?.role === "assistant" && typeof s.messages[0].content === "string" && s.messages[0].content.startsWith("(장면 시작.");
/** Takes the card's first line out of a chat. What is kept by a message's place moves up with it. */
async function dropGreeting(s) {
  if (state.busy || casting.has(s.id) || !hasGreeting(s)) return;
  s.messages.splice(0, 2);
  for (const key of ["usage", "notes", "shots"]) {
    if (s[key]) s[key] = Object.fromEntries(Object.entries(s[key]).filter(([at]) => Number(at) >= 2).map(([at, x]) => [Number(at) - 2, x]));
  }
  if (Number.isInteger(s.revise)) s.revise = Math.max(0, s.revise - 2);
  if (!s.messages.length) delete s.revise;
  s.card.greeted = false;
  s.updated = Date.now();
  voice.stopVoice();
  await saveSession(s);
  if (state.current === s) renderChat();
}
/** Whether nothing has been said yet but the card's own first line, which is not the model's to write again. */
const atGreeting = (s) => !!s?.card?.greeted && s.messages.length === 2 && s.messages[1].role === "assistant";

function cardPicture(s, frag) {
  if (!frag) return "";
  const url = charx.pictureUrlNow(s.card.id, frag.n);
  const title = frag.exact ? frag.name : `${frag.name} (답이 부른 이름: ${frag.asked})`;
  return `<img class="cardpic" alt="" title="${escapeHtml(title)}" data-cardpic="${frag.n}"${url ? ` src="${url}"` : ""}>`;
}
/** Puts the card's pictures into the places drawn for them. */
async function fillCard(s, root) {
  if (!s?.card) return;
  for (const el of root.querySelectorAll("img[data-cardpic]:not([src])")) {
    const url = await charx.pictureUrl(s.card.id, Number(el.dataset.cardpic)).catch(() => "");
    if (url && el.isConnected) el.src = url;
  }
}
// The log stays at its end while pictures come in, unless the user has scrolled up from it.
let atEnd = true;
const stayDown = () => {
  if (atEnd && state.current?.card) $("log").scrollTop = $("log").scrollHeight;
};
let wasAt = 0;
$("log").addEventListener(
  "scroll",
  () => {
    const log = $("log");
    // Growing longer is not a move by the user; going up is.
    if (log.scrollHeight - log.scrollTop - log.clientHeight < 80) atEnd = true;
    else if (log.scrollTop < wasAt - 2) atEnd = false;
    wasAt = log.scrollTop;
  },
  { passive: true },
);
$("log").addEventListener("load", stayDown, true);

function thoughtHtml(thoughts) {
  const text = thoughts.join("\n\n").trim();
  if (!text) return "";
  return `<details class="trace think"><summary>생각 요약</summary><div>${escapeHtml(text).replace(/\n/g, "<br>")}</div></details>`;
}

/** The first letter of a name, in a circle. */
const faceHtml = (name, s = null, open = false) => {
  const id = s?.faces && Object.hasOwn(s.faces, name) ? s.faces[name] : "";
  const more = `${picture.isPictureId(id) ? ` data-pic="${id}"` : ""}${open && s ? ` data-face="${escapeHtml(name)}" title="프로필 사진"` : ""}`;
  return `<span class="face none"${more}>${escapeHtml([...(name || "?")].find((ch) => ch.trim()) || "?")}</span>`;
};

// A message can end with a note that changes the session's options. It is
// part of what the model reads, and is shown apart from what the user typed.
const NOTE_TAIL = /\n\n(\(연출 지시\. [^\n]*\))$/;
const splitNote = (text) => {
  const m = NOTE_TAIL.exec(text);
  return m ? [text.slice(0, m.index), m[1]] : [text, ""];
};
/** Message `i` as [what the user typed, the note the page added]. Only notes the page added are split off. */
const parts = (s, i) => (s.notes?.[i] ? splitNote(s.messages[i].content) : [s.messages[i].content, ""]);

/** The options a session is running with: those it began with, then every change announced since. */
function appliedOpts(s) {
  let opts = { length: "normal", tone: "standard", ...s.opts };
  for (const key of Object.keys(s.notes || {}).map(Number).sort((a, b) => a - b)) {
    if (key < s.messages.length) opts = { ...opts, ...s.notes[key] };
  }
  return opts;
}

/** `text` with a note added when the settings differ from what the session runs with. Records the change at `index`. */
function withNote(s, text, index) {
  const now = { length: state.settings.length, tone: state.settings.tone };
  delete s.notes?.[index];
  // The setup was rewritten before this message: it says so, once, so the chat so far does not outweigh the new text.
  // It rides on whatever is said next, wherever that falls: after an undo that is an earlier place than it was at the save.
  const revised = Number.isInteger(s.revise) && index <= s.revise;
  if (revised) s.revise = index;
  const note = directorNote(appliedOpts(s), now, revised);
  if (!note) return text;
  (s.notes ??= {})[index] = now;
  return `${text}\n\n${note}`;
}

/** Groups the API messages into what the reader sees: user bubbles and replies. */
function turns(session) {
  const out = [];
  let bot = null;
  session.messages.forEach((m, i) => {
    if (m.role === "user" && typeof m.content === "string") {
      bot = null;
      const [text, note] = parts(session, i);
      out.push({ kind: /^\(.*\)$/s.test(text.trim()) ? "note" : "user", text });
      if (note) out.push({ kind: "note", text: note });
      return;
    }
    if (m.role !== "assistant" || !Array.isArray(m.content)) return;
    if (!bot) out.push((bot = { kind: "bot", texts: [], thoughts: [], end: i }));
    bot.end = i;
    for (const block of m.content) {
      if (block.type === "text" && block.text.trim()) bot.texts.push(block.text);
      if (block.type === "thinking" && typeof block.thinking === "string" && block.thinking.trim()) bot.thoughts.push(block.thinking);
      if (block.type === "thought" && typeof block.text === "string" && block.text.trim()) bot.thoughts.push(block.text);
    }
  });
  return out;
}

// A paragraph that opens with a name and a colon is that person speaking.
const SPEAKER = /^([^\s:：*(\[][^:：\n*]{0,25}?)\s*[:：]\s+(?=\S)/;

/** Who a name at the head of a paragraph is: one of the names listed for this chat, or nobody. */
function speakerOf(s, label) {
  const said = label.normalize("NFC").toLowerCase();
  const name = (s.names || []).find((n) => n.toLowerCase() === said);
  if (name) return { key: `name:${name}`, name };
  if (!s.card) return null;
  // In a card's chat a listed person may be called by a part of their name, and people who are not listed come up too:
  // they speak under their own name.
  const near = (s.names || []).filter((n) => sameName(n, label));
  if (near.length === 1) return { key: `name:${near[0]}`, name: near[0] };
  const other = label.normalize("NFC");
  const card = cardOf(s);
  if (card?.pictures?.length && peopleOf(card).list.some((p) => [p.name, p.ko].includes(other))) return { key: `name:${other}`, name: other };
  return other.length <= 14 && !isStatusLabel(other) && /^[\p{L}\p{N}][\p{L}\p{N} ·'-]*$/u.test(other) && other.split(/\s+/).length <= 3 && !/[가-힣](?:다|요|며|고|면)$/.test(other) ? { key: `name:${other}`, name: other } : null;
}

/**
 * Splits a reply into stretches by speaker: [{who: {key, name}, text, at, named}]. `at` counts the paragraphs before it,
 * `named` says whether the reply names the speaker.
 * Narration goes with the speech that follows it, as the replies put an
 * action before the line it belongs to.
 */
function speakerParts(s, text) {
  let n = 0;
  const lead = { key: `name:${s.leadName}`, name: s.leadName || s.name };
  const solo = !(s.names?.length > 1) && !crowdOf(s);
  const parts = [];
  let waiting = [];
  for (const para of text.trim().split(/\n{2,}/)) {
    if (!para.trim()) continue;
    n++;
    const m = SPEAKER.exec(para);
    const named = m && speakerOf(s, m[1].trim());
    if (!named && (/^\*[^*]+\*$/.test(para.trim()) || /^\uE000\d+\uE001$/.test(para.trim()) || /^\[가림[:：]/.test(para))) {
      waiting.push(para);
      continue;
    }
    // Speech with no name: the first name's when one name is listed, otherwise whoever was speaking.
    const who = named || (solo ? lead : parts.at(-1)?.who || lead);
    const said = named ? para.slice(m[0].length) : para;
    if (parts.at(-1)?.who.key === who.key) parts.at(-1).paras.push(...waiting, said);
    else parts.push({ who, paras: [...waiting, said], at: n - 1 - waiting.length, named: !!named });
    waiting = [];
  }
  if (waiting.length) {
    if (parts.length) parts.at(-1).paras.push(...waiting);
    else parts.push({ who: lead, paras: waiting, at: 0, named: false });
  }
  if (!parts.length) parts.push({ who: lead, paras: [], at: 0, named: false });
  return parts.map((p) => ({ who: p.who, text: p.paras.join("\n\n"), at: p.at, named: p.named }));
}

// --- voices: what is said aloud, and in whose voice ----------------------------

const voiceOn = () => !!state.settings.xiKey && state.settings.freeVoiceWhen !== "off";
/** The settings as the voice module reads them for a chat: the chat's own cast, this page's language and cue. */
const voiceSettings = (s, more = {}) => ({
  ...state.settings,
  voiceLanguage: state.settings.freeVoiceLanguage || "",
  voiceCue: state.settings.freeCue === false ? "none" : "full",
  voiceActing: state.settings.freeActing !== false && !!state.settings.apiKey,
  voiceWide: state.settings.freeWide === true,
  voices: s?.voices || {},
  ...more,
});
/** The names a chat's voices are cast for: the names listed for it, or the one the unnamed speech is shown under. */
const castNames = (s) => (s.names?.length ? s.names : [s.leadName || s.name]);
// What the listen buttons on screen would say, by the number each one carries.
let sayItems = [];
const sameLine = (a, b) => !!a && !!b && a.charId === b.charId && a.text === b.text;
const sayLabel = (on) => (on ? "■" : "🔊");
// A short label and a colon at the head of a paragraph, where the label reads as a name
// (no sentence punctuation in it): "점원: 어서 오세요".
const OTHERS_LINE = /^[^\s:：*(\[.,!?…~"'“”‘’。、！？][^:：\n*.,!?…~"'“”‘’()（）。、！？]{0,13}\s*[:：]\s+(?=\S)/;
/**
 * A speaker's part as it is said: their words only. In a chat with no names
 * listed one voice reads everybody, so the name a paragraph opens with is not read.
 */
const lineOf = (s, name, written) => lineFrom(s, name, s.card ? bare(written) : written);
const lineFrom = (s, name, text) => ({
  charId: name,
  speaker: name,
  // The part as written, stage directions included: what the acting is read from.
  scene: text,
  text: voice.spoken(
    s.names?.length
      ? text
      : text
          .split(/\n{2,}/)
          .map((para) => para.replace(OTHERS_LINE, ""))
          .join("\n\n"),
  ),
});
/** A reply as what each speaker with a voice says aloud: [{charId, text, speaker}]. */
const sayable = (s, texts) =>
  speakerParts(s, dressed(s, texts).text)
    .map((p) => lineOf(s, p.who.name, p.text))
    .filter((item) => item.text && voice.voiceFor(voiceSettings(s), item.charId));

function sayButton(s, who, text) {
  if (!voiceOn() || !voice.voiceFor(voiceSettings(s), who.name)) return "";
  const item = lineOf(s, who.name, text);
  if (!item.text) return "";
  const on = sameLine(voice.speaking(), item);
  sayItems.push(item);
  return ` <button class="say${on ? " on" : ""}" type="button" data-say="${sayItems.length - 1}" title="이 대사 듣기" aria-label="이 대사 듣기">${sayLabel(on)}</button>`;
}

/** `at` is the reply's place in the chat; `voiced` is false while it is still being written; `drawn` is a card's reply as it is shown. */
function botHtml(s, texts, extra = "", thoughts = [], voiced = true, at = 0, drawn = null) {
  const { text, frags } = drawn || dressed(s, texts, { live: !voiced, seed: at });
  const parts = speakerParts(s, text);
  return parts
    .map(
      (p, i) =>
        `<div class="part">${faceHtml(p.who.name, castNames(s).includes(p.who.name) ? s : null, castNames(s).includes(p.who.name))}<div class="col"><div class="who">${escapeHtml(p.who.name)}${voiced ? sayButton(s, p.who, p.text) : ""}</div>` +
        `${i ? "" : thoughtHtml(thoughts)}<div class="body">${p.text ? format(p.text, s, frags) : ""}</div>` +
        `${i === parts.length - 1 ? extra : ""}</div></div>`,
    )
    .join("");
}

function usageLine(u) {
  if (!u) return "";
  const n = (x) => Number(x) || 0;
  const total = n(u.input) + n(u.cacheRead) + n(u.cacheWrite);
  return `<div class="meta">입력 ${total.toLocaleString()} 토큰 (캐시에서 ${n(u.cacheRead).toLocaleString()}) · 출력 ${n(u.output).toLocaleString()} 토큰${u.model ? ` · ${escapeHtml(String(u.model))}` : ""}</div>`;
}

function renderChat() {
  const s = state.current;
  $("app").classList.toggle("has-chat", !!s);
  $("composer").hidden = !s;
  $("btn-setup").hidden = !s;
  $("btn-voices").hidden = !s || !voiceOn();
  drawCastState();
  sayItems = [];
  $("empty-key").hidden = chatReady();
  if (!s) {
    $("chat-title").textContent = "";
    $("chat-sub").textContent = "";
    $("chat-face").innerHTML = "";
    return;
  }
  $("chat-title").textContent = s.name;
  $("chat-face").innerHTML = faceHtml(castNames(s)[0], s);
  $("log").className = `faces-${faceSize()}`;
  $("chat-sub").textContent = (s.scenario || "").replace(/\s+/g, " ");
  $("chat-sub").title = s.scenario || "";
  seekCard(s);
  const log = $("log");
  log.innerHTML = "";
  if (s.card && lacking.has(s.card.id)) {
    const el = document.createElement("div");
    el.className = "msg note";
    const name = `'${escapeHtml(s.card.name)}' 카드의 그림`;
    const find = `<button type="button" class="link" data-card-find>charx 불러오기</button>`;
    el.innerHTML =
      cards_.taking === s.card.id
        ? `${name}을 다른 기기에서 받는 중입니다. 다 받으면 나옵니다.`
        : !syncOn()
          ? `이 기기에는 ${name}이 없습니다. 같은 charx 파일을 한 번 불러오면 나옵니다. ${find}`
          : sync_.noCards.has(s.card.id)
            ? `이 기기에는 ${name}이 없고, 저장소에 있던 것은 지웠습니다. 같은 charx 파일을 불러오면 다시 나옵니다. ${find}`
          : syncList("nocard").includes(s.card.id)
            ? `${name}을 이 기기에서 지웠습니다. <button type="button" class="link" data-card-take>다시 받기</button> ${find}`
            : `이 기기에는 아직 ${name}이 없습니다. 카드가 있는 기기에서 이 페이지를 열어 두면 넘어오고, 같은 charx 파일을 불러와도 나옵니다. ${find}`;
    log.append(el);
  }
  const drawable = !!imagegen.imageKey(state.settings);
  const greeting = hasGreeting(s);
  const seen = s.card ? shownIn(s) : null;
  for (const [n, t] of turns(s).entries()) {
    // The word that the scene begins is for the model.
    if (greeting && !n) continue;
    const el = document.createElement("div");
    el.className = `msg ${t.kind}`;
    if (t.kind === "bot") {
      const u = s.usage?.[t.end];
      const warn = u?.note ? `<div class="warn">${escapeHtml(u.note)}</div>` : "";
      const shots = (s.shots?.[t.end] || []).filter(picture.isPictureId);
      const pics = shots.length ? `<div class="shots">${shots.map((id) => `<img class="shot" alt="" data-pic="${id}" data-id="${id}" data-at="${t.end}">`).join("")}</div>${shots.map((id) => (s.drawn?.[id]?.held ? `<div class="warn">${escapeHtml(s.drawn[id].held)}</div>` : "")).join("")}` : "";
      const draw = drawable ? `<button type="button" class="draw" data-draw="${t.end}" title="이 답의 장면을 그림으로 만듭니다">🖼</button>` : "";
      const il = illus.get(s.messages[t.end]);
      const drawing = il?.state === "drawing" ? `<div class="status">삽화 그리는 중…</div>` : il?.state === "failed" ? `<div class="warn">삽화를 그리지 못했습니다: ${escapeHtml(il.text)}${il.link ? ` <a href="${escapeHtml(il.link)}" target="_blank" rel="noopener noreferrer">링크 열기</a>` : ""}</div>` : "";
      el.innerHTML = botHtml(s, t.texts, pics + drawing + warn + usageLine(u) + draw + (greeting && n === 1 && !state.busy ? `<div class="usage"><button type="button" class="link" data-first-drop>첫 메시지 지우기</button></div>` : ""), t.thoughts, true, t.end, seen?.get(t.end));
    } else {
      el.innerHTML = format(t.text);
    }
    log.append(el);
  }
  log.scrollTop = log.scrollHeight;
  // A card's first line is read from its beginning.
  atEnd = !atGreeting(s);
  if (!atEnd) log.scrollTop = 0;
  wasAt = log.scrollTop;
  fillPictures($("main")).then(() => s.card || (log.scrollTop = log.scrollHeight));
  fillCard(s, log);
  // What came of finding this chat's voices stays in view until the next message.
  const notice = notices.get(s.id);
  if (notice) showError(notice.text, notice.kind);
  updateButtons();
}

function updateButtons() {
  const s = state.current;
  const hasTurn = !!s && s.messages.some((m) => m.role === "assistant");
  const last = s?.messages.at(-1);
  $("btn-setup").disabled = !s;
  $("btn-regen").disabled = state.busy || !s || !s.messages.length || atGreeting(s);
  $("btn-regen").textContent = last && last.role === "user" ? "다시 보내기" : "다시 생성";
  $("btn-undo").disabled = state.busy || !s || !s.messages.length || (!hasTurn && !last) || atGreeting(s);
  $("btn-send").hidden = state.busy;
  $("btn-stop").hidden = !state.busy;
  $("btn-new").disabled = state.busy;
}

function renderSessions() {
  const list = $("sessions");
  list.innerHTML = "";
  for (const s of state.sessions) {
    const li = document.createElement("li");
    li.className = s === state.current ? "on" : "";
    const when = new Date(s.updated).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
    li.innerHTML = `${faceHtml(castNames(s)[0], s)}<div class="name"><b>${escapeHtml(s.name)}</b><span>${when}</span></div><button class="del" title="대화 지우기">✕</button>`;
    li.querySelector(".name").onclick = () => openSession(s);
    li.querySelector(".del").onclick = async (e) => {
      e.stopPropagation();
      if (state.busy || !confirm(`'${s.name}' 대화를 지울까요? 되돌릴 수 없습니다.`)) return;
      casting.get(s.id)?.abort.abort();
      if (state.current === s) voice.stopVoice();
      await removeSession(s.id);
      syncForget(s.id);
      state.sessions = state.sessions.filter((x) => x !== s);
      if (state.current === s) state.current = null;
      renderSessions();
      renderChat();
      prunePictures();
    };
    list.append(li);
  }
  fillPictures(list);
}

function openSession(s) {
  if (state.busy) return;
  voice.stopVoice();
  state.current = s;
  $("app").classList.remove("menu");
  renderSessions();
  renderChat();
  bringUp(s);
  $("input").focus();
}

function showError(text, kind = "error") {
  const el = document.createElement("div");
  el.className = `msg ${kind}`;
  el.textContent = text;
  $("log").append(el);
  $("log").scrollTop = $("log").scrollHeight;
}

// --- a turn ------------------------------------------------------------------

async function send(text) {
  const s = state.current;
  if (!s || state.busy) return;
  if (!chatReady()) return openSettings();
  voice.stopVoice();
  notices.delete(s.id);
  if (text !== null) s.messages.push({ role: "user", content: withNote(s, text, s.messages.length) });
  state.busy = true;
  state.abort = new AbortController();
  renderChat();

  const live = document.createElement("div");
  live.className = "msg bot";
  $("log").append(live);
  let thought = "";
  let shown = "";
  let status = "생각하는 중…";
  const draw = () => {
    live.innerHTML = botHtml(s, shown ? [shown] : [], `<div class="status">${status}</div>`, thought ? [thought] : [], false);
    fillCard(s, live);
    $("log").scrollTop = $("log").scrollHeight;
  };
  draw();

  // Lore whose keywords have just come up goes along with what the user said. It is not written into the chat.
  const began = s.messages.length;
  const history = historyOf(s);
  const heard = s.messages.slice(-(s.card?.scan || LORE_DEPTH)).map((m) => (typeof m.content === "string" ? m.content : m.content.filter((b) => b.type === "text").map((b) => b.text).join("\n")));
  const lore = loreNow(s.sheet, heard);
  const last = s.messages[began - 1];
  const g = s.card?.list ? galleryOf(s) : null;
  const drawn = g ? [...shownIn(s).values()].at(-1)?.frags.findLast((f) => f && g.person(f.n))?.name || "" : "";
  // Not asked for where the card has pictures of places alone.
  const ask = s.card?.list && (!g || g.crowd || castNames(s).some((n) => g.basic(n) >= 0) || s.names?.length > 1);
  const beside = [lore, ask ? pictureNote(drawn, s.names?.length > 1 || crowdOf(s)) : ""].filter(Boolean).join("\n\n");
  const sent = beside && typeof last?.content === "string" ? [...history.slice(0, -1), { ...last, content: `${last.content}\n\n${beside}` }] : history;

  try {
    const viaGemini = chatGemini();
    const result = await (viaGemini ? gemini.runTurn : runTurn)({
      ...(viaGemini
        ? { key: gemini.geminiKey(state.settings), base: state.settings.geminiBase, model: viaGemini }
        : { client: makeClient(state.settings), model: state.settings.model, fallbacks: state.settings.fallbacks }),
      effort: state.settings.effort,
      showThinking: state.settings.showThinking,
      system: s.system,
      messages: sent,
      signal: state.abort.signal,
      on: {
        thinking: (delta) => {
          thought += delta;
        },
        text: (delta) => {
          shown += delta;
          status = "";
          draw();
        },
        reset: () => {
          shown = "";
          thought = "";
          status = "생각하는 중…";
          draw();
        },
      },
    });
    if (sent !== s.messages) s.messages.push(...sent.slice(began));
    (s.usage ??= {})[s.messages.length - 1] = { ...result.usage, note: result.note, model: result.model };
    s.updated = Date.now();
    await saveSession(s);
    state.busy = false;
    state.sessions.sort((a, b) => b.updated - a.updated);
    renderSessions();
    renderChat();
    // The new reply is said aloud as it arrives, each speaker in their own voice.
    if (voiceOn() && state.settings.freeVoiceWhen === "auto") speakLast(s);
    // And drawn, when that is switched on. It takes a while, and the chat goes on meanwhile.
    if (!result.refused) illustrate(s, s.messages.length - 1);
  } catch (err) {
    state.busy = false;
    await saveSession(s);
    renderChat();
    showError(state.abort.signal.aborted ? "중단했습니다. 쓰던 답은 남기지 않았습니다. '다시 보내기'를 누르면 처음부터 다시 씁니다." : explain(err));
  } finally {
    state.busy = false;
    updateButtons();
    $("input").focus();
  }
}

// How many of the last messages are looked through for the keywords of lore, where a card does not say.
const LORE_DEPTH = 5;

/** Index of the last message the user typed, or -1. */
const lastUserIndex = (s) => s.messages.findLastIndex((m) => m.role === "user" && typeof m.content === "string");

function dropUsageFrom(s, index) {
  for (const key of Object.keys(s.usage || {})) if (Number(key) >= index) delete s.usage[key];
}
function dropNotesFrom(s, index) {
  for (const key of Object.keys(s.notes || {})) if (Number(key) >= index) delete s.notes[key];
}

// --- casting: a voice for each character, from the setup ------------------------

// How many voices a character keeps to choose from.
const CANDIDATES = 30;
// Chats whose voices are being found now: id → {abort, status, done}.
const casting = new Map();
// What came of it, by chat: id → {text, kind}.
const notices = new Map();
const LANGUAGE_NAMES = { ko: "한국어", ja: "일본어", en: "영어", zh: "중국어" };
// What a voice says when it is tried out, by the language it speaks.
const TRY_LINES = {
  ko: "안녕하세요. 오늘은 어떤 이야기를 해 볼까요? 천천히 들려주세요.",
  ja: "こんにちは。今日はどんなお話をしましょうか。ゆっくり聞かせてください。",
  en: "Hello. What shall we talk about today? Take your time and tell me.",
  zh: "你好。今天我们聊些什么呢？慢慢说给我听吧。",
};

function drawCastState() {
  const busy = !!state.current && casting.has(state.current.id);
  $("btn-voices").textContent = busy ? "🎙…" : "🎙";
  $("btn-voices").title = busy ? "이 대화의 음성을 배정하는 중입니다" : "이 대화의 인물별 음성을 보고 고칩니다";
  if ($("dlg-voices").open) drawVoices();
}

/** Of a card about several, the entries of lore that are about one of them. */
const peopleLore = (s) =>
  s.names?.length > 1
    ? (s.sheet?.lore || []).filter((e) => !e.off && s.names.some((n) => sameName(n, e.title || "") || e.text.slice(0, 200).includes(n))).map((e) => `\n\n### ${e.title}\n${e.text}`).join("").slice(0, 30000)
    : "";
/**
 * Finds voices for a chat's characters from its setup, or for `only` one of them
 * (with `hint`, what the user asked for). Resolves when done, whatever came of it.
 */
function cast(s, { only = "", hint = "" } = {}) {
  if (casting.has(s.id)) return casting.get(s.id).done;
  const abort = new AbortController();
  const entry = { abort, status: "음성 배정 중…" };
  const others = Object.entries(s.voices || {}).filter(([name, v]) => name !== only && v?.id);
  const avoided = only ? [...new Set([...(s.cast?.avoided?.[only] || []), ...(s.voices?.[only]?.id ? [s.voices[only].id] : [])])] : [];
  entry.done = castVoices(state.settings, {
    setup: s.card ? characterOf(s) + peopleLore(s) : fullSetup(s),
    names: only ? [only] : castNames(s),
    language: state.settings.freeVoiceLanguage || (s.card ? spokenIn(s) : only ? s.cast?.language || "" : ""),
    hints: only && hint ? { [only]: hint } : {},
    avoid: only ? { [only]: avoided } : {},
    taken: only ? others.map(([, v]) => v.id) : [],
    signal: abort.signal,
    progress: (text) => {
      entry.status = text;
      if (casting.get(s.id) === entry) drawCastState();
    },
  })
    .then(async (got) => {
      // A character the user switched off stays off under a new voice.
      for (const [name, v] of Object.entries(got.voices)) if (s.voices?.[name]?.off) v.off = true;
      // Nothing the user has had to choose from is lost to a new search: the new candidates come first,
      // then the ones there were, and the voice the character had.
      const candidates = { ...(s.cast?.candidates || {}) };
      for (const [name, list] of Object.entries(got.candidates)) {
        const had = s.voices?.[name];
        const before = [...(had?.id ? [{ id: had.id, name: had.name, about: had.about || "", preview: had.preview || "" }] : []), ...(Object.hasOwn(candidates, name) ? candidates[name] : [])];
        candidates[name] = [...list, ...before.filter((c, i) => !list.some((n) => n.id === c.id) && before.findIndex((b) => b.id === c.id) === i)].slice(0, CANDIDATES);
      }
      s.voices = { ...(s.voices || {}), ...got.voices };
      s.cast = {
        language: got.language,
        at: Date.now(),
        candidates,
        avoided: only ? { ...(s.cast?.avoided || {}), [only]: avoided } : {},
      };
      await saveSession(s);
      return { ok: true, ...got };
    })
    .catch((err) => ({
      ok: false,
      stopped: abort.signal.aborted,
      // Two keys are in play here, so the message says whose it is.
      error: err instanceof TypeError ? "음성 서버에 연결하지 못했습니다. 네트워크를 확인해 주세요." : explain(err).replace(/^API 키가/, "Anthropic API 키가"),
    }))
    .then((result) => {
      casting.delete(s.id);
      if (result.stopped) {
        if (state.current === s) drawCastState();
        return result;
      }
      const said = result.ok
        ? [
            Object.entries(result.voices).length ? `음성 배정: ${Object.entries(result.voices).map(([name, v]) => `${name} → ${v.name}`).join(", ")}` : "",
            result.missed.length ? `맞는 음성을 찾지 못함: ${result.missed.join(", ")}` : "",
          ]
            .filter(Boolean)
            .join(" · ")
        : `음성 배정 실패: ${result.error}`;
      // Kept for the chat, so it is there when the chat is opened and after the reply is drawn again.
      notices.set(s.id, { text: said, kind: result.ok ? "note" : "error" });
      if (state.current !== s) return result;
      if ($("dlg-voices").open) $("cast-note").textContent = said;
      if (!state.busy) renderChat();
      else {
        drawCastState();
        showError(said, result.ok ? "note" : "error");
      }
      return result;
    });
  casting.set(s.id, entry);
  drawCastState();
  return entry.done;
}

let speakAsked = 0;
/** Says the last reply of a chat, once its voices are there. */
async function speakLast(s) {
  // The reply this was asked for: only the latest asking speaks, and only while that reply is still the last.
  const mine = ++speakAsked;
  const end = s.messages.length;
  await casting.get(s.id)?.done;
  if (mine !== speakAsked || s.messages.length !== end || state.current !== s || state.busy || !voiceOn()) return;
  const last = turns(s).at(-1);
  if (last?.kind === "bot") voice.say(voiceSettings(s), sayable(s, last.texts));
}

/** The voices dialog: who speaks with what, and the ways to change it. */
function drawVoices() {
  const s = state.current;
  if (!s) return;
  const busy = casting.get(s.id);
  const spoken = state.settings.freeVoiceLanguage || s.cast?.language || "";
  $("cast-status").textContent = busy
    ? busy.status
    : !state.settings.xiKey
      ? "설정에 ElevenLabs API 키를 넣어야 음성을 배정하고 들을 수 있습니다."
      : s.cast
        ? `이 대화의 인물은 ${LANGUAGE_NAMES[spoken] || "쓴 그대로의 언어"}로 말합니다. 음성은 설정 글을 읽고 ElevenLabs 라이브러리에서 고른 것입니다.`
        : "아직 배정된 음성이 없습니다. 아래 버튼을 누르면 설정 글을 읽고 인물마다 어울리는 음성을 찾습니다.";
  $("cast-all").disabled = !!busy || !state.settings.xiKey || !state.settings.apiKey;
  $("cast-all").textContent = s.cast ? "전체 다시 배정" : "음성 배정하기";
  const now = voice.speaking();
  // What was typed into a block stays through a redraw.
  const typed = new Map([...$("cast-list").querySelectorAll("input[data-act=hint], input[data-act=paste]")].map((el) => [`${el.closest("section").dataset.name}:${el.dataset.act}`, el.value]));
  $("cast-list").innerHTML = castNames(s)
    .map((name, i) => {
      const v = s.voices?.[name];
      const options = [...(v?.id && !(s.cast?.candidates?.[name] || []).some((c) => c.id === v.id) ? [v] : []), ...(s.cast?.candidates?.[name] || [])];
      const hearing = !!v?.preview && now?.preview === v.preview;
      const trying = !!now?.sample && now.charId === name;
      const dis = busy ? " disabled" : "";
      return (
        `<section data-name="${i}"><div class="row"><b>${escapeHtml(name)}</b><span class="vname">${v?.id ? escapeHtml(v.name || v.id) : "음성 없음"}</span>` +
        (v?.id
          ? `<button type="button" data-act="hear" title="ElevenLabs에 있는 이 음성의 샘플을 듣습니다. 크레딧이 들지 않습니다."${v.preview ? "" : " disabled"}>${hearing ? "■" : "▶"} 샘플</button>` +
            `<button type="button" data-act="try" title="지금 음성과 말투로 한 줄을 말해 봅니다. 읽은 글자만큼 크레딧이 듭니다."${state.settings.xiKey ? "" : " disabled"}>${trying ? "■" : "▶"} 대사</button>`
          : "") +
        `</div>` +
        (v?.id ? `<small>${escapeHtml([v.about, v.why || v.note].filter(Boolean).join(" · "))}</small>` : "") +
        (options.length > 1
          ? `<label>후보에서 바꾸기<select data-act="swap"${dis}>${options.map((c) => `<option value="${escapeHtml(c.id)}"${c.id === v?.id ? " selected" : ""}>${escapeHtml(c.name)}${c.about ? ` (${escapeHtml(c.about)})` : ""}</option>`).join("")}</select></label>`
          : "") +
        (v?.id
          ? `<label>말투 지시 (영어 한두 단어. 대사 앞에 붙습니다)<input type="text" data-act="style" maxlength="60" spellcheck="false" placeholder="soft, calm" value="${escapeHtml(v.style || "")}"></label>`
          : "") +
        `<div class="row"><input type="text" data-act="hint" maxlength="200" placeholder="바라는 느낌. 예: 더 낮고 차분하게, 언니 같은 목소리"><button type="button" data-act="again"${dis || (state.settings.xiKey && state.settings.apiKey ? "" : " disabled")}>다시 찾기</button></div>` +
        `<div class="row"><input type="text" data-act="paste" autocomplete="off" spellcheck="false" placeholder="직접 넣기: 음성 이름, ID, 라이브러리 링크"><button type="button" data-act="pick"${dis}>적용</button></div>` +
        (v?.id ? `<label class="check"><input type="checkbox" data-act="off"${v.off ? " checked" : ""}> 이 인물은 음성 없이</label>` : "") +
        `</section>`
      );
    })
    .join("");
  for (const el of $("cast-list").querySelectorAll("input[data-act=hint], input[data-act=paste]")) el.value = typed.get(`${el.closest("section").dataset.name}:${el.dataset.act}`) ?? "";
}

function openVoices() {
  if (!state.current || $("dlg-voices").open) return;
  $("cast-note").textContent = "";
  $("cast-list").innerHTML = "";
  drawVoices();
  $("dlg-voices").showModal();
}

/** Gives a character a voice the user chose, keeping the cue and the note it was cast with. */
async function setVoice(s, name, picked) {
  const had = s.voices?.[name] || {};
  (s.voices ??= {})[name] = { id: picked.id, name: picked.name, about: picked.about || "", preview: picked.preview || "", style: had.style || "", why: "", note: had.note || "", ...(had.off ? { off: true } : {}) };
  const kept = (s.cast ??= { language: "", at: Date.now(), candidates: {}, avoided: {} }).candidates?.[name] || [];
  // The voice left behind is not offered again by a later search.
  if (had.id && had.id !== picked.id) (s.cast.avoided ??= {})[name] = [...new Set([...(s.cast.avoided[name] || []), had.id])];
  (s.cast.candidates ??= {})[name] = kept.some((c) => c.id === picked.id) ? kept : [{ id: picked.id, name: picked.name, about: picked.about || "", preview: picked.preview || "" }, ...kept];
  await saveSession(s);
  voice.stopVoice();
  drawVoices();
  if (!state.busy) renderChat();
}

// --- dialogs -----------------------------------------------------------------

/** The Gemini model the chat runs on, or "" when it runs on Claude. */
const chatGemini = () => (gemini.isGemini(state.settings.freeChat) ? state.settings.freeChat : "");
/** Whether the key of the chat's model is here. */
const chatReady = () => !!(chatGemini() ? gemini.geminiKey(state.settings) : state.settings.apiKey);

function fillModels(chosen = chatGemini() || state.settings.model) {
  const sel = $("set-model");
  // An id that reads as a Gemini model would be sent to Google, whatever list it came from: it is not offered as a Claude model.
  const listed = (state.settings.models || []).filter((m) => !gemini.isGemini(m.id));
  const models = listed.length ? listed : DEFAULT_MODELS;
  const claude = gemini.isGemini(chosen) || models.some((m) => m.id === chosen) ? models : [{ id: chosen, name: chosen }, ...models];
  const others = gemini.GEMINI_MODELS.some((m) => m.id === chosen) || !gemini.isGemini(chosen) ? gemini.GEMINI_MODELS : [{ id: chosen, name: chosen, price: "" }, ...gemini.GEMINI_MODELS];
  sel.innerHTML =
    `<optgroup label="Claude (Anthropic 키)">${claude.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)} (${escapeHtml(m.id)})</option>`).join("")}</optgroup>` +
    `<optgroup label="Gemini (Gemini 키)">${others.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}${m.price ? ` · ${escapeHtml(m.price)}` : ""}</option>`).join("")}</optgroup>`;
  sel.value = chosen;
  drawModelNote();
}
function drawModelNote() {
  const viaGemini = gemini.isGemini($("set-model").value);
  $("set-models-note").textContent = viaGemini
    ? "Gemini로 대화합니다. 값은 100만 토큰당 달러(2026년 12월 기준)입니다. 음성 배정과 연기 지시는 계속 Claude가 맡아서 Anthropic 키가 있어야 켜집니다."
    : "Claude Opus 5.6은 계정의 데이터 보존 기간이 30일이어야 쓸 수 있습니다.";
  $("set-fallback").disabled = viaGemini;
}

function fillVoiceModels() {
  const models = state.settings.voiceModels?.length ? state.settings.voiceModels : voice.VOICE_MODELS;
  const now = state.settings.voiceModel || voice.DEFAULT_VOICE_MODEL;
  const list = models.some((m) => m.id === now) ? models : [{ id: now, name: now }, ...models];
  $("set-voice-model").innerHTML = list.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join("");
  $("set-voice-model").value = now;
}

function fillTranslators() {
  const models = state.settings.models?.length ? state.settings.models : DEFAULT_MODELS;
  const now = state.settings.translationModel || "";
  const list = !now || models.some((m) => m.id === now) ? models : [{ id: now, name: now }, ...models];
  $("set-voice-translator").innerHTML = `<option value="">대화 모델과 같게</option>` + list.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join("");
  $("set-voice-translator").value = now;
}

function openSettings() {
  $("set-key").value = state.settings.apiKey;
  $("set-effort").value = state.settings.effort;
  $("set-length").value = state.settings.length;
  $("set-tone").value = state.settings.tone;
  // A stored value the list does not have leaves the box empty.
  if (!$("set-length").value) $("set-length").value = "normal";
  if (!$("set-tone").value) $("set-tone").value = "standard";
  $("set-thinking").checked = !!state.settings.showThinking;
  $("set-fallback").checked = state.settings.fallbacks;
  $("set-base").value = state.settings.baseURL;
  $("set-gemini-key").value = state.settings.geminiKey || "";
  $("set-gemini-base").value = state.settings.geminiBase || "";
  fillModels();
  $("set-xi-key").value = state.settings.xiKey || "";
  $("set-xi-base").value = state.settings.xiBase || "";
  $("set-voice-when").value = state.settings.freeVoiceWhen || "auto";
  if (!$("set-voice-when").value) $("set-voice-when").value = "auto";
  $("set-voice-lang").value = state.settings.freeVoiceLanguage || "";
  $("set-voice-cue").checked = state.settings.freeCue !== false;
  $("set-cast").checked = state.settings.freeCast !== false;
  $("set-voice-acting").checked = state.settings.freeActing !== false;
  $("set-voice-wide").checked = state.settings.freeWide === true;
  $("set-voice-note").textContent = "";
  $("set-voice-forget-note").textContent = "";
  openImageSettings();
  $("set-sync").checked = state.settings.freeSync === true;
  $("set-sync-repo").value = state.settings.freeSyncRepo || "";
  drawSyncHelp();
  $("set-sync-token").value = state.settings.freeSyncToken || "";
  $("set-sync-pass").value = state.settings.freeSyncPass || "";
  $("set-sync-pass").classList.add("veil");
  $("set-sync-pass-show").textContent = "암호 보기";
  $("set-sync-base").value = state.settings.freeSyncBase || "";
  $("set-sync-note").textContent = state.settings.freeSync === true ? syncLacks() || $("data-status").textContent : "";
  $("set-voice-used").textContent = `이 브라우저가 이번 달에 읽으라고 보낸 글자: ${voice.sentThisMonth().toLocaleString()}자`;
  fillVoiceModels();
  fillTranslators();
  $("dlg-settings").showModal();
}

function openNew() {
  $("new-title").value = "";
  $("new-names").value = "";
  // A setup written for one chat does not ride along into the next unasked.
  $("new-scene").value = "";
  $("new-create").disabled = true;
  $("new-scene-last").hidden = !state.settings.lastFree;
  $("new-user").value = state.settings.cardUser || "";
  $("new-card-note").textContent = CARD_NOTE;
  $("new-card-whole").checked = false;
  pickCard(null);
  drawCardList();
  $("dlg-new").showModal();
}

// The card the new chat is to start from, and what was filled in from it.
const CARD_NOTE = $("new-card-note").textContent;
const newCard = { card: null, filled: "", names: "", busy: false };
/** The card as it is played: with nothing left out where the user asked for that. */
const playNew = (card) => playedCard(card, cardWho(card), $("new-card-whole").checked);
/** A card as the setup of a chat here: without its orders to the model and what it says for RisuAI's own screen. */
const cardSetup = (card) => playNew(card).setup;
/** What was left out of a card, in a few words for the user. */
function cutNote(card) {
  const { cut } = playNew(card);
  const parts = [cut.parts && `시스템 지시와 화면용 글 ${cut.parts}곳`, cut.lore && `로어북 ${cut.lore}개`].filter(Boolean);
  return parts.length ? ` 대화에 방해되는 ${parts.join(", ")}${cut.lore ? "는" : "은"} 뺐습니다. 아래에서 뺀 글을 볼 수 있습니다.` : "";
}
/** The words left out of a card, to be read in full. */
function drawCut(box, list) {
  box.hidden = !list.length;
  box.querySelector("summary").textContent = `카드에서 뺀 글 ${list.length}곳 보기`;
  box.querySelector("pre").textContent = list.join("\n\n────\n\n");
}
const cardWho = (card, user = $("new-user").value.trim()) => ({ char: card.nickname || card.name, user: user || "유저" });

async function drawCardList(chosen = "") {
  const list = await charx.listCards().catch(() => []);
  $("new-card").hidden = $("new-card-drop").hidden = !list.length;
  $("new-card").innerHTML = `<option value="">불러온 카드 고르기…</option>` + list.map((c) => `<option value="${c.id}">${escapeHtml(c.name)} (그림 ${c.count}장, ${Math.max(1, Math.round(c.size / 1048576))}MB)</option>`).join("");
  $("new-card").value = chosen;
  $("new-card-drop").disabled = !$("new-card").value;
}

/** Fills the new-chat form from a card; with null, empties what a card had filled in. */
function pickCard(card) {
  // What the user has rewritten since is theirs, and stays.
  const untouched = !newCard.filled || $("new-scene").value === newCard.filled;
  const before = newCard.card;
  newCard.card = card;
  $("new-card-more").hidden = !card;
  $("new-first-row").hidden = false;
  $("new-card-drop").disabled = !card;
  if (!card) {
    $("new-card-cut").hidden = $("new-card-whole-row").hidden = true;
    if (before && untouched) $("new-scene").value = "";
    if (before) $("new-names").value = "";
    newCard.filled = "";
    $("new-create").disabled = !$("new-scene").value.trim();
    return;
  }
  const words = [card.description, card.personality, card.scenario, card.examples, card.system, card.depth, card.after, ...card.greetings, ...card.lore.map((e) => e.text)].join("\n");
  $("new-user-row").hidden = !/\{\{\s*user\s*\}\}|<user>/i.test(words);
  newCard.filled = $("new-scene").value = cardSetup(card);
  const played = playNew(card);
  drawCut($("new-card-cut"), playedCard(card, cardWho(card)).cut.list);
  const pure = playedCard(card, cardWho(card), true);
  $("new-card-whole-row").hidden = $("new-card-cut").hidden && pure.setup === playedCard(card, cardWho(card)).setup;
  $("new-names").value = readNames(castOf(card, played, cardWho(card)).map((n) => n.replace(/[,，、]/g, " ")).join(",")).join(", ");
  newCard.names = $("new-names").value;
  // The card's first line is there to be picked, and does not come up by itself.
  $("new-greet-row").hidden = !played.greetings.length;
  $("new-greet").innerHTML = `<option value="">쓰지 않음</option>` + played.greetings.map((g, i) => `<option value="${i}">${i ? `다른 첫 메시지 ${i}` : "카드의 첫 메시지로 시작"}</option>`).join("");
  $("new-greet").value = "";
  drawGreet();
  $("new-card-more").hidden = $("new-user-row").hidden && $("new-greet-row").hidden && $("new-card-whole-row").hidden;
  $("new-create").disabled = false;
}
const drawGreet = () => ($("new-first-row").hidden = !!newCard.card && $("new-greet").value !== "");

/** Opens a card file and keeps it, telling `note` how it goes. Answers the card, or null. */
async function openCardFile(file, note) {
  if (!file || newCard.busy) return null;
  newCard.busy = true;
  $("new-card-pick").disabled = $("new-create").disabled = true;
  try {
    const { card, had } = await charx.takeCard(file, (text) => (note.textContent = text));
    lacking.delete(card.id);
    syncListSet("nocard", card.id, false);
    if (syncOn()) syncListSet("cardback", card.id, true);
    note.textContent = `${had ? "이미 있는 카드입니다" : "카드를 불러왔습니다"}: ${card.name}, 그림 ${card.pictures.length}장.${cutNote(card)}`;
    return card;
  } catch (err) {
    note.textContent = err instanceof charx.CardError ? err.message : `카드를 불러오지 못했습니다: ${err?.message || String(err)}`;
    return null;
  } finally {
    newCard.busy = false;
    $("new-card-pick").disabled = false;
    $("new-create").disabled = !$("new-scene").value.trim();
  }
}

/** The card's icon as the character's portrait, as if the user had given it. Its id, or "". */
async function cardFace(card) {
  try {
    const icon = await charx.cardIcon(card.id);
    // A tall picture keeps its upper part, where the face is.
    return icon ? await picture.keepPicture(await picture.cut(await picture.load(icon), picture.PORTRAIT, { zoom: 1, x: 0.5, y: 0.1 })) : "";
  } catch {
    return "";
  }
}

// Names as the reply will carry them: no colon or asterisk, short enough to read as a name.
const cleanName = (n) => n.normalize("NFC").replace(/[:：*()[\]]/g, "").trim().slice(0, 24);
const readNames = (text) => [...new Set(String(text).split(/[,，、]/).map(cleanName).filter(Boolean))].slice(0, 12);

async function createSession() {
  const setup = $("new-scene").value.trim();
  if (!setup || newCard.busy) return;
  const names = readNames($("new-names").value);
  const opts = { length: state.settings.length, tone: state.settings.tone };
  const { card } = newCard;
  const who = card && cardWho(card);
  const played = card && playNew(card);
  // The card's first line, in this page's form: the model goes on as it begins, and the voices read by it.
  const first = card && $("new-greet").value !== "" ? played.greetings[Number($("new-greet").value)] || "" : "";
  const sheet = card ? cleanSheet({ lore: played.lore.filter(Boolean) }) : {};
  const pictures = card?.pictures.length ? pictureList(card) : "";
  if (card) state.settings.cardUser = $("new-user").value.trim();
  else state.settings.lastFree = setup;
  saveSettings();
  // The icon is of the one the card is named after; of a card about several it may be of anyone.
  const portrait = card && (names.length < 2 || sameName(names[0], who.char)) ? await cardFace(card) : "";
  const s = {
    id: crypto.randomUUID(),
    mode: "free",
    // Speech with no name on it is shown under this name.
    leadName: names[0] || "상대",
    name: $("new-title").value.trim() || names.join(", ") || setup.replace(/\s+/g, " ").slice(0, 24).trim(),
    names,
    scenario: setup,
    opts,
    // Built once: the same text is sent on every turn of this session.
    system: buildSystem(setup, { names, ...opts, sheet, card: card ? { pictures } : null }),
    // A card's first line stands in the chat as said by the character, after a word that the scene begins.
    messages: first
      ? [
          { role: "user", content: "(장면 시작. 상대의 첫 대사는 카드에 적힌 것이다.)" },
          { role: "assistant", content: [{ type: "text", text: first }] },
        ]
      : [],
    ...(Object.keys(sheet).length ? { sheet } : {}),
    ...(card ? { card: { id: card.id, name: who.char, user: who.user, list: pictures, scan: card.scan, greeted: !!first, panels: played.panels, form: CARD_FORM } } : {}),
    ...(portrait ? { faces: { [names[0] || "상대"]: portrait } } : {}),
    notes: {},
    usage: {},
    created: Date.now(),
    updated: Date.now(),
  };
  if (card) s.system = systemOf(s);
  state.sessions.unshift(s);
  await saveSession(s);
  $("dlg-new").close();
  openSession(s);
  // Voices are found while the first reply is being written.
  if (voiceOn() && state.settings.freeCast !== false && state.settings.apiKey) cast(s);
  if (first && voiceOn() && state.settings.freeVoiceWhen === "auto") speakLast(s);
  if (!first && $("new-first").checked) send("(장면 시작. 설정에 적힌 상황에서 상대 쪽이 먼저 시작한다.)");
}


// --- the notes a chat keeps beside its setup ---------------------------------------
// Where the scene is going, its mood, how it is written, a card for each character and entries of lore.
// They are written and rewritten in the setup dialog, and the model reads all of them on every turn.

const LORE_MAX = 400;
const SHEET_FIELDS = ["goal", "mood", "style"];
const CARD_FIELDS = [
  ["persona", "성격", "기질, 원하는 것, 약점, 나를 대하는 태도"],
  ["speech", "말투와 스타일", "말버릇, 높임말·반말, 문장의 길이, 자주 쓰는 표현"],
  ["looks", "외모", "나이대, 체형, 머리, 옷차림 (삽화와 음성 배정도 이걸 봅니다)"],
  ["more", "그 밖에", "과거, 비밀, 다른 인물과의 관계"],
];

/** Notes as they are kept: text only, within bounds, nothing empty. Whatever is given, a file's or the dialog's. */
function cleanSheet(raw) {
  const text = (x, max) => (typeof x === "string" ? x.trim().slice(0, max) : "");
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const out = {};
  for (const key of SHEET_FIELDS) if (text(src[key], 3000)) out[key] = text(src[key], 3000);
  const cast = {};
  for (const [name, card] of Object.entries(src.cast && typeof src.cast === "object" && !Array.isArray(src.cast) ? src.cast : {}).slice(0, 24)) {
    if (name === "__proto__" || !card || typeof card !== "object") continue;
    const one = {};
    for (const [key] of CARD_FIELDS) if (text(card[key], 2000)) one[key] = text(card[key], 2000);
    if (Object.keys(one).length) cast[name.slice(0, 24)] = one;
  }
  if (Object.keys(cast).length) out.cast = cast;
  const lore = (Array.isArray(src.lore) ? src.lore : [])
    .map((e) => {
      const keys = text(e?.keys, 1000);
      return { title: text(e?.title, 60), text: text(e?.text, 20000), ...(/[^\s,，、&]/.test(keys) ? { keys } : {}), ...(e?.off === true ? { off: true } : {}) };
    })
    .filter((e) => e.text)
    .slice(0, LORE_MAX);
  if (lore.length) out.lore = lore;
  return out;
}
// The same notes read the same whatever order the cards were written in.
const sheetKey = (sheet) => JSON.stringify(sheet, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : v));
/** The setup with its notes, for what reads a chat's setup besides the chat itself: casting voices, drawing. */
const fullSetup = (s) => [s.scenario || "", sheetText(s.sheet, s.names || [])].filter(Boolean).join("\n\n");

// What the dialog holds of the cards, by name: a card stays while its name is off the list, and comes back with it.
let setupCards = new Map();
let setupBasics = {};
// The chat the dialog was opened on, as it was then.
let setupOf = null;

function drawCards() {
  const names = readNames($("setup-names").value);
  $("setup-cards").innerHTML = names.length
    ? names
        .map(
          (n) =>
            `<fieldset class="card" data-name="${escapeHtml(n)}"><legend>${escapeHtml(n)}</legend>` +
            basicHtml(n, names) +
            CARD_FIELDS.map(([key, label, hint]) => `<label>${label}<textarea rows="2" maxlength="2000" data-card="${key}" placeholder="${escapeHtml(hint)}"></textarea></label>`).join("") +
            `</fieldset>`,
        )
        .join("")
    : `<small>위에 등장인물 이름을 적으면 인물마다 카드가 생깁니다.</small>`;
  fillCard(setupOf, $("setup-cards"));
  for (const box of $("setup-cards").querySelectorAll(".card")) for (const t of box.querySelectorAll("textarea")) t.value = setupCards.get(box.dataset.name)?.[t.dataset.card] || "";
}
/** The choice of somebody's everyday picture, in a chat whose card is on this device. */
function basicHtml(name, names) {
  const card = cardOf(setupOf);
  if (!card?.pictures.length) return "";
  const g = gallery(card, { names, setup: $("setup-scene").value, shapes: card.shapes, main: names.find((n) => sameName(n, setupOf.card.name)) || "", seen: names.length > 1 ? seenWith(setupOf, card).words : null });
  const set = setupBasics[name] || "";
  const at = set ? card.pictures.findIndex((x) => charx.plainName(x) === set) : g.basic(name);
  const all = kinds(card);
  const mine = new Set(g.mine(name));
  const option = (n) => {
    const x = charx.plainName(card.pictures[n]);
    return `<option value="${escapeHtml(x)}"${x === set ? " selected" : ""}>${escapeHtml(x)}</option>`;
  };
  const group = (label, list) => (list.length ? `<optgroup label="${label}">${list.map(option).join("")}</optgroup>` : "");
  return (
    `<label>기본 그림<select data-basic><option value="">자동</option>${set && at >= 0 && !all.includes(at) ? option(at) : ""}${group("이 인물의 그림", all.filter((n) => mine.has(n)))}${group("나머지 그림", all.filter((n) => !mine.has(n)))}</select></label>` +
    `<small>감정에 맞는 그림이 없을 때 나옵니다.${at < 0 ? " 어느 그림이 이 인물인지 알 수 없어서, 골라야 나옵니다." : ""}</small>` +
    (at >= 0 ? `<img class="cardpic basic" alt="" data-cardpic="${at}">` : "")
  );
}
const basicsKey = (x) => JSON.stringify(Object.entries(x || {}).sort());
const readLore = () => [...$("setup-lore").querySelectorAll(".card")].map((box) => ({ title: box.querySelector('[data-lore="title"]').value, text: box.querySelector('[data-lore="text"]').value, keys: box.querySelector('[data-lore="keys"]')?.value, off: box.querySelector('[data-lore="on"]')?.checked === false }));
function drawLore(list) {
  $("setup-lore").innerHTML = list
    .map(
      () =>
        `<div class="card"><input type="text" maxlength="60" data-lore="title" placeholder="제목 (예: 이 도시의 규칙)">` +
        (setupOf?.card ? `<input type="text" maxlength="1000" data-lore="keys" placeholder="키워드 (비우면 매번 읽음. 쉼표로 구분)">` : "") +
        `<textarea rows="3" maxlength="20000" data-lore="text" placeholder="내용"></textarea>` +
        (setupOf?.card ? `<label class="check"><input type="checkbox" data-lore="on"> 이 항목 쓰기</label>` : "") +
        `<button type="button" class="link" data-lore-del>이 항목 지우기</button></div>`,
    )
    .join("");
  [...$("setup-lore").querySelectorAll(".card")].forEach((box, i) => {
    box.querySelector('[data-lore="title"]').value = list[i].title || "";
    box.querySelector('[data-lore="text"]').value = list[i].text || "";
    if (!setupOf?.card) return;
    box.querySelector('[data-lore="keys"]').value = list[i].keys || "";
    box.querySelector('[data-lore="on"]').checked = !list[i].off;
  });
}
/** The notes as the dialog has them now. */
function readSheet() {
  const cast = {};
  for (const name of readNames($("setup-names").value)) if (setupCards.has(name)) cast[name] = setupCards.get(name);
  for (const [name, card] of setupCards) if (!Object.hasOwn(cast, name)) cast[name] = card;
  return cleanSheet({ goal: $("setup-goal").value, mood: $("setup-mood").value, style: $("setup-style").value, cast, lore: readLore() });
}
function drawSheetCounts(sheet, names) {
  const n = (count) => (count ? `· ${count}` : "");
  $("setup-dir-count").textContent = n(SHEET_FIELDS.filter((k) => sheet[k]).length);
  $("setup-cast-count").textContent = n(names.filter((name) => sheet.cast && Object.hasOwn(sheet.cast, name)).length);
  $("setup-lore-count").textContent = n(sheet.lore?.length || 0);
}

// What the chat was started with can be read here and written again. The chat
// goes on under the new text from the next reply; what was said stays as it is.
function openSetup() {
  const s = state.current;
  if (!s || $("dlg-setup").open) return;
  setupOf = s;
  $("setup-title").value = s.name || "";
  $("setup-names").value = (s.names || []).join(", ");
  $("setup-scene").value = s.scenario || "";
  $("setup-card").hidden = !s.card;
  $("setup-card-cut").hidden = true;
  if (s.card) {
    charx.getCard(s.card.id).then((card) => {
      if (card && state.current === s) drawCut($("setup-card-cut"), playedCard(card, { char: s.card.name, user: s.card.user }).cut.list);
    }, () => {});
  }
  const sheet = cleanSheet(s.sheet);
  for (const key of SHEET_FIELDS) $(`setup-${key}`).value = sheet[key] || "";
  setupCards = new Map(Object.entries(sheet.cast || {}).map(([name, card]) => [name, { ...card }]));
  setupBasics = { ...s.card?.basics };
  drawCards();
  drawLore(sheet.lore || []);
  drawSheetCounts(sheet, s.names || []);
  for (const id of ["setup-dir", "setup-cast", "setup-lorebook"]) $(id).open = false;
  $("setup-system").textContent = s.system || "";
  $("setup-note").textContent = "";
  $("dlg-setup").showModal();
}
// What the model is given: the setup text, the names and the notes. The title is not part of it.
const briefChanged = (s) =>
  readNames($("setup-names").value).join("\n") !== (s.names || []).join("\n") || $("setup-scene").value.trim() !== (s.scenario || "").trim() || sheetKey(readSheet()) !== sheetKey(cleanSheet(s.sheet));
const setupChanged = (s) => $("setup-title").value.trim() !== (s.name || "").trim() || (!!s.card && basicsKey(setupBasics) !== basicsKey(s.card.basics)) || briefChanged(s);

async function saveSetup() {
  const s = state.current;
  const note = $("setup-note");
  if (!s) return;
  if (state.busy || casting.has(s.id)) return (note.textContent = "답을 받거나 음성을 배정하는 중입니다. 끝난 뒤에 저장해 주세요.");
  // Another device's copy took this chat's place while the dialog was open: what is typed here was written over the older one.
  if (s !== setupOf) return (note.textContent = "창을 연 뒤에 이 대화가 다른 기기의 내용으로 바뀌었습니다. 고친 내용을 복사해 두고, 창을 닫았다 다시 열어서 저장해 주세요.");
  const setup = $("setup-scene").value.trim();
  if (!setup) return (note.textContent = "상황과 인물 설정은 비울 수 없습니다.");
  if (!setupChanged(s)) return (note.textContent = "고친 내용이 없습니다.");
  const names = readNames($("setup-names").value);
  const added = names.filter((n) => !(s.names || []).includes(n));
  const sheet = readSheet();
  // The next thing the user says carries a word that the setup changed, so the chat so far does not outweigh it.
  if (briefChanged(s) && s.messages.length) s.revise = s.messages.length;
  if (sheetText(sheet, names).length > 120000) return (note.textContent = "설정 노트가 너무 깁니다. 모두 합쳐 12만 자 안으로 줄여 주세요.");
  if (Object.keys(sheet).length) s.sheet = sheet;
  else delete s.sheet;
  s.name = $("setup-title").value.trim().slice(0, 200) || names.join(", ") || setup.replace(/\s+/g, " ").slice(0, 24);
  s.names = names;
  s.leadName = names[0] || "상대";
  s.scenario = setup;
  if (s.card) {
    const { basics, ...rest } = s.card;
    s.card = Object.keys(setupBasics).length ? { ...rest, basics: { ...setupBasics } } : rest;
  }
  // With the length and tone the chat was started with: what was changed since rides on the notes, as before.
  s.system = systemOf(s);
  await saveSession(s);
  $("setup-title").value = s.name;
  $("setup-names").value = names.join(", ");
  drawCards();
  drawSheetCounts(sheet, names);
  $("setup-system").textContent = s.system;
  note.textContent = "저장했습니다. 다음 답부터 적용됩니다.";
  renderSessions();
  renderChat();
  // A character who is new here gets a voice, as at the start; the others keep theirs.
  if (added.length && voiceOn() && state.settings.freeCast !== false && state.settings.apiKey) {
    for (const name of added) if (sameChat(s) === s && !s.voices?.[name]?.id) await cast(s, { only: name }).catch(() => {});
  }
}

// --- wiring ------------------------------------------------------------------

$("btn-new").onclick = openNew;
$("new-cancel").onclick = () => $("dlg-new").close();
$("new-create").onclick = createSession;
$("new-scene").oninput = () => ($("new-create").disabled = !$("new-scene").value.trim());
$("new-scene-last").onclick = () => {
  $("new-scene").value = state.settings.lastFree || "";
  $("new-create").disabled = !$("new-scene").value.trim();
};
$("new-card-pick").onclick = () => $("new-card-file").click();
$("new-card-file").onchange = async (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  const card = await openCardFile(file, $("new-card-note"));
  if (!card) return;
  await drawCardList(card.id);
  pickCard(card);
};
$("new-card").onchange = async (e) => {
  const id = e.target.value;
  $("new-card-note").textContent = CARD_NOTE;
  const card = id ? await charx.getCard(id).catch(() => null) : null;
  if ($("new-card").value === id) pickCard(card);
};
$("new-card-whole").onchange = () => {
  if (!newCard.card) return;
  const edited = $("new-scene").value !== newCard.filled || $("new-names").value !== newCard.names;
  if (edited && !confirm("직접 고친 상황이나 이름이 카드의 글로 다시 채워집니다. 계속할까요?")) {
    $("new-card-whole").checked = !$("new-card-whole").checked;
    return;
  }
  // The greeting picked stays picked.
  const greet = $("new-greet").value;
  pickCard(newCard.card);
  $("new-greet").value = greet;
  drawGreet();
  $("new-card-note").textContent = $("new-card-whole").checked ? "카드의 글을 하나도 빼지 않고 넣었습니다. 상태창 같은 화면용 지시가 답에 영향을 줄 수 있습니다." : `다시 정리해서 넣었습니다.${cutNote(newCard.card)}`;
};
$("new-card-drop").onclick = async () => {
  const { card } = newCard;
  if (!card || newCard.busy) return;
  const uses = state.sessions.filter((s) => s.card?.id === card.id).length;
  if (!confirm(`'${card.name}' 카드와 그림 ${card.pictures.length}장을 이 브라우저에서 지울까요?${uses ? ` 이 카드로 시작한 대화 ${uses}개는 남지만 그림이 나오지 않습니다.` : ""}${syncOn() ? " 다른 기기와 저장소에 있는 것은 그대로입니다." : ""} 원본 charx 파일은 그대로이고, 다시 불러올 수 있습니다.`)) return;
  // Marked first, so that the card is not brought back from the repository.
  syncListSet("nocard", card.id, true);
  await charx.dropCard(card.id);
  lacking.add(card.id);
  pickCard(null);
  await drawCardList();
  $("new-card-note").textContent = "카드를 지웠습니다.";
  if (state.current?.card?.id === card.id && !state.busy) renderChat();
};
$("new-user").oninput = () => {
  const { card } = newCard;
  if (card && $("new-scene").value === newCard.filled) newCard.filled = $("new-scene").value = cardSetup(card);
};
$("new-greet").onchange = drawGreet;
// A chat whose card is not on this device: its file is asked for.
$("card-file").onchange = async (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  const first = state.current;
  if (!file || !first?.card) return;
  const note = document.createElement("div");
  note.className = "msg note";
  $("log").prepend(note);
  const card = await openCardFile(file, note);
  const s = sameChat(first);
  if (!card || !s?.card) return;
  if (card.id !== s.card.id) {
    if (state.busy || !confirm(`이 대화를 시작한 카드와 다른 파일입니다 (${card.name}). 이 카드의 그림을 이 대화에 쓸까요?`)) return;
    s.card = { ...s.card, id: card.id, list: pictureList(card) };
    s.card.panels = panelsOf(card);
    s.system = systemOf(s);
    await saveSession(s);
  }
  if (state.current === s && !state.busy) renderChat();
};
$("btn-setup").onclick = openSetup;
$("setup-save").onclick = saveSetup;
// The card's own words back in the dialog, orders and all, for the user to look through and save or not.
$("setup-card").onclick = async () => {
  const s = setupOf;
  const card = s?.card && (await charx.getCard(s.card.id).catch(() => null));
  if (setupOf !== s || !$("dlg-setup").open) return;
  if (!card) return ($("setup-note").textContent = "이 기기에 카드가 없습니다.");
  const played = playedCard(card, { char: s.card.name, user: s.card.user }, true);
  // Entries the user has added or rewritten stay behind the card's.
  const lore = cleanSheet({ lore: played.lore }).lore || [];
  const cards = new Set([...lore, ...(cleanSheet({ lore: playedCard(card, { char: s.card.name, user: s.card.user }).lore.filter(Boolean) }).lore || [])].map((e) => e.text));
  $("setup-scene").value = played.setup;
  drawLore([...lore, ...readLore().filter((e) => e.text.trim() && !cards.has(e.text.trim()))].slice(0, LORE_MAX));
  $("setup-lorebook").open = true;
  $("setup-note").textContent = "카드 원문을 넣었습니다. 저장해야 바뀝니다.";
};
// Esc asks as the button does.
$("dlg-setup").addEventListener("cancel", (e) => {
  const s = state.current;
  if (s && setupChanged(s) && !confirm("고친 내용을 저장하지 않고 닫을까요?")) e.preventDefault();
});
$("setup-names").addEventListener("change", drawCards);
$("setup-cards").addEventListener("input", (e) => {
  const box = e.target.closest(".card");
  if (!box || !e.target.dataset.card) return;
  const card = setupCards.get(box.dataset.name) || {};
  card[e.target.dataset.card] = e.target.value;
  setupCards.set(box.dataset.name, card);
});
$("setup-cards").addEventListener("change", (e) => {
  const box = e.target.closest(".card");
  if (!box || !e.target.matches("[data-basic]")) return;
  if (e.target.value) setupBasics[box.dataset.name] = e.target.value;
  else delete setupBasics[box.dataset.name];
  drawCards();
  [...$("setup-cards").querySelectorAll(".card")].find((x) => x.dataset.name === box.dataset.name)?.querySelector("[data-basic]").focus({ preventScroll: true });
});
$("setup-lore-add").onclick = () => {
  const list = readLore();
  if (list.length >= LORE_MAX) return ($("setup-note").textContent = `로어북 항목은 ${LORE_MAX}개까지입니다.`);
  drawLore([...list, { title: "", text: "" }]);
  $("setup-lore").lastElementChild?.querySelector("input")?.focus();
};
$("setup-lore").addEventListener("click", (e) => {
  if (!e.target.matches("[data-lore-del]")) return;
  const at = [...$("setup-lore").children].indexOf(e.target.closest(".card"));
  const list = readLore();
  if (at < 0 || ((list[at].title.trim() || list[at].text.trim()) && !confirm("이 항목을 지울까요?"))) return;
  list.splice(at, 1);
  drawLore(list);
});
$("setup-close").onclick = () => {
  const s = state.current;
  if (s && setupChanged(s) && !confirm("고친 내용을 저장하지 않고 닫을까요?")) return;
  $("dlg-setup").close();
};
$("btn-voices").onclick = openVoices;
$("dlg-voices").addEventListener("close", () => voice.stopVoice());
$("cast-all").onclick = () => {
  const s = state.current;
  if (!s || casting.has(s.id)) return;
  if (s.cast && !confirm("지금 배정된 음성을 모두 버리고 처음부터 다시 찾을까요?")) return;
  $("cast-note").textContent = "";
  cast(s);
};

const castTarget = (e) => {
  const s = state.current;
  const section = e.target.closest?.("section[data-name]");
  const name = s && section ? castNames(s)[Number(section.dataset.name)] : undefined;
  return name === undefined ? null : { s, section, name, v: s.voices?.[name] };
};
$("cast-list").addEventListener("click", async (e) => {
  const act = e.target.closest?.("button[data-act]")?.dataset.act;
  const at = act && castTarget(e);
  if (!at) return;
  const { s, section, name, v } = at;
  $("cast-note").textContent = "";
  if (act === "hear" && v?.preview) {
    if (voice.speaking()?.preview === v.preview) voice.stopVoice();
    else voice.hear(v.preview);
  } else if (act === "try" && v?.id) {
    if (voice.speaking()?.sample && voice.speaking().charId === name) return voice.stopVoice();
    const spoken = state.settings.freeVoiceLanguage || s.cast?.language || "ko";
    // The line is already in the language they speak: nothing to translate. Heard even when this character is switched off.
    voice.say(voiceSettings(s, { voiceLanguage: "", voices: { ...s.voices, [name]: { ...v, off: false } } }), [{ charId: name, speaker: name, text: TRY_LINES[spoken] || TRY_LINES.ko, sample: true }]);
  } else if (act === "again") {
    cast(s, { only: name, hint: section.querySelector("[data-act=hint]").value.trim() });
  } else if (act === "pick") {
    const typed = section.querySelector("[data-act=paste]").value.trim();
    const id = voice.voiceIdIn(typed);
    if (!typed) return ($("cast-note").textContent = "라이브러리 음성의 이름, 음성 ID(영문과 숫자 20자), 음성 링크 가운데 하나를 넣어 주세요.");
    if (!state.settings.xiKey) return ($("cast-note").textContent = "설정에 ElevenLabs API 키를 넣어야 합니다.");
    try {
      if (id) {
        const picked = await voice.voiceById(state.settings, id);
        if (state.current !== s) return;
        section.querySelector("[data-act=paste]").value = "";
        await setVoice(s, name, picked);
      } else {
        // A name: the library's voices of that name are put among the candidates, for the user to choose from.
        const found = (await voice.findVoices(state.settings, { search: typed.slice(0, 60), size: 8 })).map(({ id, name, about, preview }) => ({ id, name, about, preview }));
        if (state.current !== s) return;
        if (!found.length) return ($("cast-note").textContent = `라이브러리에서 "${typed}"(으)로 찾은 음성이 없습니다.`);
        const kept = (s.cast ??= { language: "", at: Date.now(), candidates: {}, avoided: {} }).candidates?.[name] || [];
        (s.cast.candidates ??= {})[name] = [...found, ...kept.filter((c) => !found.some((f) => f.id === c.id))].slice(0, CANDIDATES);
        await saveSession(s);
        section.querySelector("[data-act=paste]").value = "";
        drawVoices();
        $("cast-note").textContent = `"${typed}"(으)로 ${found.length}개를 찾아 후보 맨 위에 넣었습니다 (${found.map((f) => f.name).join(", ")}). "후보에서 바꾸기"에서 고르세요.`;
      }
    } catch (err) {
      $("cast-note").textContent = err?.message || String(err);
    }
  }
});
$("cast-list").addEventListener("change", async (e) => {
  const act = e.target.dataset?.act;
  const at = act && castTarget(e);
  if (!at?.v) return;
  const { s, name, v } = at;
  if (act === "swap") {
    const picked = (s.cast?.candidates?.[name] || []).find((c) => c.id === e.target.value);
    if (picked) await setVoice(s, name, picked);
  } else if (act === "style") {
    v.style = e.target.value.replace(/[[\]<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
    e.target.value = v.style;
    await saveSession(s);
    if (!state.busy) renderChat();
  } else if (act === "off") {
    v.off = e.target.checked;
    await saveSession(s);
    if (v.off) voice.stopVoice();
    if (!state.busy) renderChat();
  }
});

// A press on 🔊 says that part; a press while it is being said stops it.
$("log").addEventListener("click", (e) => {
  const button = e.target.closest?.("[data-say]");
  const item = button && sayItems[Number(button.dataset.say)];
  if (!item || !state.current) return;
  if (sameLine(voice.speaking(), item)) voice.stopVoice();
  else voice.say(voiceSettings(state.current), [item]);
});
voice.watchVoice(
  (now) => {
    for (const button of $("log").querySelectorAll("[data-say]")) {
      const on = sameLine(now, sayItems[Number(button.dataset.say)]);
      button.classList.toggle("on", on);
      button.textContent = sayLabel(on);
    }
    // Only the buttons change, so what is being typed in the dialog is left alone.
    const s = state.current;
    if (!s || !$("dlg-voices").open) return;
    for (const section of $("cast-list").querySelectorAll("section[data-name]")) {
      const name = castNames(s)[Number(section.dataset.name)];
      const v = s.voices?.[name];
      const hear = section.querySelector("[data-act=hear]");
      if (hear) hear.textContent = `${v?.preview && now?.preview === v.preview ? "■" : "▶"} 샘플`;
      const tried = section.querySelector("[data-act=try]");
      if (tried) tried.textContent = `${now?.sample && now.charId === name ? "■" : "▶"} 대사`;
    }
  },
  (message) => {
    if ($("dlg-voices").open) $("cast-note").textContent = message;
    else showError(`음성: ${message}`);
  },
);

$("set-voice-models").onclick = async () => {
  const note = $("set-voice-note");
  const xiKey = $("set-xi-key").value.trim();
  if (!xiKey) return (note.textContent = "ElevenLabs 키를 먼저 넣어 주세요.");
  note.textContent = "불러오는 중…";
  try {
    const account = { xiKey, xiBase: $("set-xi-base").value.trim() };
    const models = await voice.listVoiceModels(account);
    if (!models.length) throw new Error("말투 지시를 받는 음성 모델이 목록에 없습니다.");
    state.settings.voiceModels = models;
    state.settings.voiceModel = $("set-voice-model").value || state.settings.voiceModel;
    fillVoiceModels();
    const plan = await voice.subscription(account);
    note.textContent = `음성 모델 ${models.length}개를 불러왔습니다. 키가 정상입니다.` + (plan ? ` 이번 기간 사용량: ${plan.used.toLocaleString()} / ${plan.limit.toLocaleString()} 크레딧${plan.tier ? ` (${plan.tier})` : ""}.` : "");
  } catch (err) {
    note.textContent = err?.message || String(err);
  }
};
$("set-voice-forget").onclick = async () => {
  const had = await voice.keptClips();
  await voice.forgetClips();
  $("set-voice-forget-note").textContent = `보관한 음성 ${had}개를 지웠습니다.`;
};
// --- moving chats between devices ----------------------------------------------
// Chats live in this browser alone. A file carries them to another: every chat as it
// is stored, voices included, and no key or setting.

const MOVE_APP = "test-chat";

async function exportChats() {
  const pictures = {};
  for (const id of new Set(state.sessions.flatMap(picsOf))) {
    const one = await picture.pictureBase64(id);
    if (one) pictures[id] = one;
  }
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
  const file = new Blob([JSON.stringify({ app: MOVE_APP, version: 1, exported: Date.now(), sessions: state.sessions, pictures })], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = `test-chats-${stamp}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  return state.sessions.length;
}

const isText = (x) => typeof x === "string";
const plainOf = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
const shotsOf = (x) => Object.fromEntries(Object.entries(plainOf(x)).filter(([, list]) => Array.isArray(list)));
/** A chat out of a file, made safe to store and draw; null when it is not one. */
function readChat(raw) {
  if (!raw || typeof raw !== "object" || !isText(raw.id) || !/^[\w-]{8,64}$/.test(raw.id)) return null;
  if (!Array.isArray(raw.messages) || !isText(raw.system) || !isText(raw.scenario)) return null;
  // A block of a reply is kept as it came, since the model is sent it back unchanged; what the page draws of it must be text.
  const block = (b) => b && typeof b === "object" && isText(b.type) && (b.type !== "text" || isText(b.text)) && (b.type !== "thinking" || b.thinking === undefined || isText(b.thinking)) && (b.type !== "thought" || isText(b.text));
  const messages = raw.messages.filter((m) => m && (m.role === "user" || m.role === "assistant") && (isText(m.content) || (Array.isArray(m.content) && m.content.every(block))));
  if (messages.length !== raw.messages.length) return null;
  const word = (x, max = 40) => (isText(x) ? x.slice(0, max) : undefined);
  const optsOf = (o) => {
    const out = {};
    for (const key of ["length", "tone"]) if (word(o?.[key]) !== undefined) out[key] = word(o[key]);
    return out;
  };
  const byIndex = (from, each) => {
    const out = {};
    for (const [at, v] of Object.entries(from && typeof from === "object" && !Array.isArray(from) ? from : {})) if (/^\d{1,6}$/.test(at) && v && typeof v === "object") out[at] = each(v);
    return out;
  };
  const count = (x) => (Number.isFinite(x) && x >= 0 ? x : 0);
  const names = (Array.isArray(raw.names) ? raw.names : []).filter(isText).map((n) => n.slice(0, 24)).slice(0, 12);
  const plain = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
  // A voice is kept only with a library id, and its sample only at a web address.
  const voiceOf = (v) =>
    v && isText(v.id) && /^[A-Za-z0-9]{20}$/.test(v.id)
      ? { id: v.id, name: isText(v.name) ? v.name.slice(0, 120) : v.id, about: isText(v.about) ? v.about.slice(0, 200) : "", preview: isText(v.preview) && /^https?:\/\//.test(v.preview) ? v.preview : "" }
      : null;
  const voices = {};
  for (const [name, v] of Object.entries(plain(raw.voices))) {
    const one = voiceOf(v);
    if (one && name !== "__proto__") voices[name] = { ...one, style: isText(v.style) ? v.style.replace(/[\[\]<>［］]/g, "").slice(0, 60) : "", why: isText(v.why) ? v.why.slice(0, 200) : "", note: isText(v.note) ? v.note.slice(0, 200) : "", ...(v.off === true ? { off: true } : {}) };
  }
  const lists = (from, each) => {
    const out = {};
    for (const [name, list] of Object.entries(plain(from))) if (name !== "__proto__" && Array.isArray(list)) out[name] = list.map(each).filter(Boolean).slice(0, CANDIDATES);
    return out;
  };
  const number = (x, or) => (Number.isFinite(x) ? x : or);
  return {
    id: raw.id,
    mode: "free",
    leadName: isText(raw.leadName) && raw.leadName ? raw.leadName.slice(0, 24) : names[0] || "상대",
    name: isText(raw.name) && raw.name ? raw.name.slice(0, 200) : "가져온 대화",
    names,
    scenario: raw.scenario,
    opts: optsOf(raw.opts),
    system: raw.system,
    messages,
    notes: byIndex(raw.notes, optsOf),
    usage: byIndex(raw.usage, (u) => ({
      input: count(u.input),
      output: count(u.output),
      cacheRead: count(u.cacheRead),
      cacheWrite: count(u.cacheWrite),
      ...(word(u.note, 400) ? { note: word(u.note, 400) } : {}),
      ...(word(u.model, 80) ? { model: word(u.model, 80) } : {}),
    })),
    created: number(raw.created, Date.now()),
    updated: number(raw.updated, Date.now()),
    edited: number(raw.edited, number(raw.updated, Date.now())),
    ...(() => {
      const faces = {};
      for (const [name, id] of Object.entries(plain(raw.faces))) if (name !== "__proto__" && picture.isPictureId(id)) faces[name] = id;
      const shots = {};
      for (const [at, list] of Object.entries(plain(raw.shots))) {
        const ids = Array.isArray(list) ? list.filter(picture.isPictureId).slice(0, SHOTS_MAX) : [];
        if (/^\d{1,6}$/.test(at) && ids.length) shots[at] = ids;
      }
      const drawn = {};
      for (const id of new Set(Object.values(shots).flat())) {
        const d = plain(plain(raw.drawn)[id]);
        if (word(d.prompt, 4000)) drawn[id] = { prompt: word(d.prompt, 4000), ...(word(d.held, 400) ? { held: word(d.held, 400) } : {}) };
      }
      return { ...(Object.keys(faces).length ? { faces } : {}), ...(Object.keys(shots).length ? { shots } : {}), ...(Object.keys(drawn).length ? { drawn } : {}) };
    })(),
    ...(Object.keys(voices).length ? { voices } : {}),
    ...(Object.keys(cleanSheet(raw.sheet)).length ? { sheet: cleanSheet(raw.sheet) } : {}),
    ...(charx.isCardId(raw.card?.id)
      ? {
          card: {
            id: raw.card.id,
            name: word(raw.card.name, 80) || "상대",
            user: word(raw.card.user, 80) || "유저",
            list: word(raw.card.list, 30000) || "",
            scan: Number.isInteger(raw.card.scan) ? Math.min(Math.max(raw.card.scan, 1), 50) : LORE_DEPTH,
            greeted: raw.card.greeted === true,
            ...(basicsOf(raw.card.basics) ? { basics: basicsOf(raw.card.basics) } : {}),
            ...(Array.isArray(raw.card.panels) ? { panels: raw.card.panels.filter((p) => isText(p?.in) && isText(p?.flags) && p.in.length <= 5000).slice(0, 40).map((p) => ({ in: p.in, flags: p.flags.slice(0, 8) })) } : {}),
            ...([2, 3, 4, CARD_FORM].includes(raw.card.form) ? { form: raw.card.form } : {}),
          },
        }
      : {}),
    ...(Number.isInteger(raw.revise) && raw.revise >= 0 && raw.revise < 1e6 ? { revise: raw.revise } : {}),
    ...(raw.cast && typeof raw.cast === "object"
      ? {
          cast: {
            language: isText(raw.cast.language) ? raw.cast.language.slice(0, 8) : "",
            at: number(raw.cast.at, Date.now()),
            candidates: lists(raw.cast.candidates, voiceOf),
            avoided: lists(raw.cast.avoided, (id) => (isText(id) && /^[A-Za-z0-9]{20}$/.test(id) ? id : null)),
          },
        }
      : {}),
  };
}

/** Takes the chats of a file in. One that is here already is replaced only by a later version of itself. */
async function importChats(file) {
  if (state.busy) throw new Error("답을 쓰는 중에는 가져올 수 없습니다. 끝난 뒤에 다시 해 주세요.");
  if (file.size > 200 * 1024 * 1024) throw new Error("파일이 너무 큽니다.");
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error("읽을 수 없는 파일입니다. 이 페이지에서 내보낸 .json 파일을 골라 주세요.");
  }
  if (!data || data.app !== MOVE_APP || !Array.isArray(data.sessions)) throw new Error("이 페이지에서 내보낸 파일이 아닙니다.");
  const count = { added: 0, replaced: 0, kept: 0, bad: 0 };
  // Pictures first, each under the name its bytes give it: one filed under another name is not kept.
  const wanted = new Set(data.sessions.flatMap((raw) => (raw && typeof raw === "object" ? picsOf({ faces: plainOf(raw.faces), shots: shotsOf(raw.shots) }) : [])));
  for (const [id, one] of Object.entries(data.pictures && typeof data.pictures === "object" && !Array.isArray(data.pictures) ? data.pictures : {})) {
    if (!wanted.has(id) || (await picture.hasPicture(id))) continue;
    await picture.keepBase64(one?.type, one?.data).catch(() => "");
  }
  for (const raw of data.sessions) {
    const chat = readChat(raw);
    if (!chat) {
      count.bad++;
      continue;
    }
    const at = state.sessions.findIndex((s) => s.id === chat.id);
    if (at >= 0 && editedAt(state.sessions[at]) >= editedAt(chat)) {
      count.kept++;
      continue;
    }
    // A chat whose voices are being found is left as it is until that is done.
    if (at >= 0 && casting.has(chat.id)) {
      count.kept++;
      continue;
    }
    await putSession(chat);
    syncRevive(chat.id);
    if (at >= 0) {
      const open = state.current === state.sessions[at];
      state.sessions[at] = chat;
      if (open) state.current = chat;
      count.replaced++;
    } else {
      state.sessions.push(chat);
      count.added++;
    }
  }
  state.sessions.sort((a, b) => b.updated - a.updated);
  voice.stopVoice();
  renderSessions();
  renderChat();
  prunePictures();
  syncSoon(300);
  return count;
}

$("set-export").onclick = async () => {
  if (!state.sessions.length) return ($("set-move-note").textContent = "내보낼 대화가 없습니다.");
  const n = await exportChats();
  $("set-move-note").textContent = `대화 ${n}개를 파일로 내보냈습니다. 다른 기기의 이 페이지 설정에서 "파일에서 가져오기"로 여세요. 파일에는 대화 내용이 그대로 들어 있으니 보관에 주의하세요.`;
};
$("set-import").onclick = () => $("set-import-file").click();
$("set-import-file").onchange = async (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  try {
    const c = await importChats(file);
    $("set-move-note").textContent =
      `가져오기: 새 대화 ${c.added}개, 더 새로운 내용으로 바꾼 대화 ${c.replaced}개, 여기 것이 같거나 더 새로워 그대로 둔 대화 ${c.kept}개` + (c.bad ? `, 읽지 못한 항목 ${c.bad}개` : "") + ".";
  } catch (err) {
    $("set-move-note").textContent = err?.message || String(err);
  }
};

// --- keeping chats in step between devices --------------------------------------
// With it switched on, every chat is sealed here and kept in the user's own private
// GitHub repository (js/sync.js), and taken from there when the page is opened. Of
// two versions of one chat the later edited one stays, whole.

const SYNC_STATE = "test.sync";
const syncOn = () => state.settings.freeSync === true && !!sync.repoIn(state.settings.freeSyncRepo) && !!state.settings.freeSyncToken && !!state.settings.freeSyncPass;
/** What this browser knows of the repository: which version of each chat it last saw there, and deletions still to be told. */
function syncState() {
  const repo = sync.repoIn(state.settings.freeSyncRepo);
  let st = {};
  try {
    st = JSON.parse(localStorage.getItem(SYNC_STATE) || "{}") || {};
  } catch {
    // Unreadable: begun again.
  }
  if (st.repo !== repo) {
    // Another repository: nothing recorded of the last one holds, the deletions waiting to be told included.
    if (st.repo) for (const kind of ["gone", "back"]) localStorage.removeItem(`${SYNC_STATE}.${kind}`);
    return { repo, seen: Object.create(null) };
  }
  return {
    repo,
    seen: Object.assign(Object.create(null), st.seen && typeof st.seen === "object" ? st.seen : {}),
    pics: Object.assign(Object.create(null), st.pics && typeof st.pics === "object" ? st.pics : {}),
  };
}
const keepSyncState = (st) => localStorage.setItem(SYNC_STATE, JSON.stringify(st));
// Ids waiting to be told: chats deleted here ("gone"), and chats brought back from a file ("back").
// Each is read afresh whenever it is needed, and changed one id at a time.
const syncList = (kind) => {
  try {
    const list = JSON.parse(localStorage.getItem(`${SYNC_STATE}.${kind}`) || "[]");
    return Array.isArray(list) ? list.filter(isText) : [];
  } catch {
    return [];
  }
};
// "nocard" holds the cards deleted on this device alone, which are not to be brought back to it; "cardback" those opened
// from a file here, which are wanted in the repository again even where they were taken out of it.
const syncListSet = (kind, id, on) => localStorage.setItem(`${SYNC_STATE}.${kind}`, JSON.stringify([...syncList(kind).filter((x) => x !== id), ...(on ? [id] : [])]));
/** A chat brought back from a file is wanted, even where it was deleted before. */
function syncRevive(id) {
  if (!syncOn()) return;
  syncListSet("gone", id, false);
  syncListSet("back", id, true);
}

// `note` is the version of key.bin last seen, `opened` the one this passphrase opened; `cards` whether any card is there,
// `noCards` the marks of cards taken out of the repository, by the card: no device sends those again by itself.
const sync_ = { running: null, again: false, timer: 0, last: 0, key: null, keyOf: "", verified: "", conflicts: 0, said: "", note: "", opened: "", cards: false, noCards: new Map() };
const clock = () => new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
function syncSay(text) {
  sync_.said = text;
  const line = [text, cards_.line].filter(Boolean).join(" · ");
  $("data-status").textContent = line;
  if ($("dlg-settings").open) $("set-sync-note").textContent = line;
}

/** A sync in a moment: called on every change, so a burst of them makes one. */
function syncSoon(ms = 1500) {
  if (!syncOn()) return;
  clearTimeout(sync_.timer);
  sync_.timer = setTimeout(syncNow, ms);
}

/** A chat deleted here is to be deleted on the other devices too. */
function syncForget(id) {
  if (!syncOn()) return;
  syncListSet("back", id, false);
  syncListSet("gone", id, true);
  syncSoon(300);
}

function syncNow() {
  if (!syncOn()) return Promise.resolve(null);
  if (sync_.running) {
    sync_.again = true;
    return sync_.running;
  }
  clearTimeout(sync_.timer);
  syncSay("기기 사이 맞추는 중…");
  sync_.running = syncOnce()
    .then((c) => {
      sync_.last = Date.now();
      sync_.conflicts = 0;
      const did = [c.got && `받음 ${c.got}`, c.sent && `올림 ${c.sent}`, c.removed && `지움 ${c.removed}`, c.copies && `겹쳐서 사본으로 남김 ${c.copies}`, c.pics && `사진 ${c.pics}`, c.bad && `읽지 못한 파일 ${c.bad}`].filter(Boolean).join(", ");
      if (!cards_.running) cards_.line = "";
      syncSay(`기기 사이 맞춤 ${clock()}${did ? ` · ${did}` : ""}`);
      // The cards go on by themselves once the chats are in step.
      syncCards();
      return c;
    })
    .catch((err) => {
      // Another device wrote in between: looked at again from the start, a few times at most.
      if (err?.kind === "conflict" && sync_.conflicts++ < 3) sync_.again = true;
      else if (err?.kind === "net") sync_.timer = setTimeout(syncNow, 60000);
      syncSay(`기기 사이 맞추기 실패: ${err?.message || String(err)}`);
      return null;
    })
    .finally(() => {
      sync_.running = null;
      if (sync_.again) {
        sync_.again = false;
        syncSoon(700);
      }
    });
  return sync_.running;
}

/** The spelling of the typed passphrase that opens the repository's note, if another one does. */
async function passFit(note, repo) {
  for (const p of sync.passForms(state.settings.freeSyncPass).slice(1)) {
    try {
      await sync.unseal(await sync.keyFor(p, repo), note);
      return p;
    } catch {}
  }
  return "";
}

async function syncOnce() {
  const repo = sync.repoIn(state.settings.freeSyncRepo);
  const hub = sync.remote({ base: state.settings.freeSyncBase, repo, token: state.settings.freeSyncToken });
  const tag = `${repo}\n${state.settings.freeSyncPass}`;
  if (sync_.keyOf !== tag) {
    sync_.key = await sync.keyFor(state.settings.freeSyncPass, repo);
    sync_.keyOf = tag;
  }
  const key = sync_.key;
  const count = { got: 0, sent: 0, removed: 0, copies: 0, bad: 0, pics: 0 };
  if (!(await hub.check()).private) throw new sync.SyncError("저장소가 공개로 돼 있습니다. GitHub에서 비공개(Private)로 바꾼 뒤 다시 맞춰 주세요.", "repo");
  const root = await hub.list("");
  // The passphrase is tried on a note sealed with it, before anything is taken or sent.
  if (root.has("key.bin")) {
    sync_.note = root.get("key.bin").sha;
    // Also where the passphrase was set anew on another device while this page stood open.
    if (sync_.verified !== tag || sync_.opened !== sync_.note) {
      const note = await hub.read("key.bin");
      try {
        await sync.unseal(key, note);
      } catch (e) {
        // Typed with a blank at the end, or in another Unicode form: the same passphrase to the user.
        const fit = await passFit(note, repo);
        if (!fit) throw e;
        state.settings.freeSyncPass = fit;
        saveSettings();
        if ($("dlg-settings").open) $("set-sync-pass").value = fit;
        return syncOnce();
      }
      sync_.opened = sync_.note;
    }
  } else {
    sync_.note = sync_.opened = await hub.write("key.bin", await sync.seal(key, { app: MOVE_APP, made: Date.now() }));
  }
  sync_.verified = tag;
  sync_.cards = !!root.get("cards")?.dir;
  const files = root.get("chats")?.dir ? await hub.list("chats") : new Map();
  const dead = root.get("gone")?.dir ? await hub.list("gone") : new Map();
  sync_.noCards = new Map();
  for (const [name, mark] of [...dead]) {
    if (!name.startsWith(NO_CARD)) continue;
    dead.delete(name);
    sync_.noCards.set(name.slice(NO_CARD.length), mark);
  }
  // As with chats: opened from a file, it is wanted again only against a mark that stands.
  for (const id of syncList("cardback")) if (!sync_.noCards.has(id)) syncListSet("cardback", id, false);
  const st = syncState();
  const shaOf = (id) => files.get(`${id}.bin`)?.sha || "";
  const inUse = (s) => casting.has(s.id) || (state.busy && state.current === s);
  let redraw = false;

  const isGone = (id) => syncList("gone").includes(id);
  // Deleted here: marked as gone there, and its file taken away.
  for (const id of syncList("gone")) {
    if (state.sessions.some((x) => x.id === id)) {
      // Here again since (brought back from a file): no longer a deletion.
      syncListSet("gone", id, false);
      continue;
    }
    const had = st.seen[id];
    if (had && shaOf(id) && had.sha !== shaOf(id)) {
      // Changed on another device since this one last saw it: that change stays, and the chat comes back here.
      delete st.seen[id];
      keepSyncState(st);
      syncListSet("gone", id, false);
      continue;
    }
    if (!dead.has(id)) {
      const sha = await hub.write(`gone/${id}`, enc1("gone"));
      dead.set(id, { sha, dir: false });
    }
    if (shaOf(id)) {
      await hub.remove(`chats/${id}.bin`, shaOf(id));
      files.delete(`${id}.bin`);
    }
    delete st.seen[id];
    keepSyncState(st);
    syncListSet("gone", id, false);
  }
  // Deleted on another device: deleted here. Not so where it was changed here since this browser last agreed with
  // the repository, never agreed at all, or was brought back from a file: then it lives again.
  for (const [id, mark] of [...dead]) {
    const s = state.sessions.find((x) => x.id === id);
    if (!s) {
      delete st.seen[id];
      continue;
    }
    if (inUse(s)) continue;
    const had = st.seen[id];
    if (syncList("back").includes(id) || !had || editedAt(s) > had.edited) {
      // The mark is taken away, and the chat is sent below.
      await hub.remove(`gone/${id}`, mark.sha);
      dead.delete(id);
      delete st.seen[id];
      keepSyncState(st);
      syncListSet("back", id, false);
      continue;
    }
    delete st.seen[id];
    await removeSession(id);
    state.sessions = state.sessions.filter((x) => x !== s);
    if (state.current === s) {
      state.current = null;
      voice.stopVoice();
    }
    count.removed++;
    redraw = true;
  }
  // "Brought back" holds only against a mark that stands: with none, a later deletion elsewhere is a deletion.
  for (const id of syncList("back")) if (!dead.has(id)) syncListSet("back", id, false);
  // Changed on another device: taken, where it is the later one.
  const held = new Set();
  for (const [file, { sha, dir }] of files) {
    const id = file.replace(/\.bin$/, "");
    if (dir || !file.endsWith(".bin") || dead.has(id) || isGone(id) || st.seen[id]?.sha === sha) continue;
    // A file this key did not seal, or that holds no chat, is passed over: the rest still goes on.
    const chat = readChat(
      await sync.unseal(key, await hub.read(`chats/${file}`)).catch((err) => {
        if (err?.kind !== "pass" && !(err instanceof SyntaxError)) throw err;
        return null;
      }),
    );
    if (!chat || chat.id !== id) {
      count.bad++;
      continue;
    }
    if (isGone(id)) continue;
    const mine = state.sessions.find((x) => x.id === id);
    if (mine && inUse(mine)) {
      // Not while it is being written to here: next time.
      held.add(id);
      continue;
    }
    // Changed here as well since the two were last the same: the later one stays under the chat's name,
    // and the other is kept beside it as a chat of its own, so that nothing written is lost.
    // Where this browser has no record of the two ever being the same (a chat that first came by file), they have
    // parted if neither is the other with more said after it.
    const had = st.seen[id];
    const theirSaid = chat.messages.map((m) => JSON.stringify(m));
    const mySaid = mine ? mine.messages.map((m) => JSON.stringify(m)) : [];
    const grewFrom = (longer, shorter) => shorter.length <= longer.length && shorter.every((m, i) => m === longer[i]);
    const parted = !!mine && editedAt(chat) !== editedAt(mine) && (had ? editedAt(mine) > had.edited : !grewFrom(theirSaid, mySaid) && !grewFrom(mySaid, theirSaid));
    if (parted) {
      const loser = editedAt(chat) > editedAt(mine) ? mine : chat;
      const copy = { ...loser, id: crypto.randomUUID(), name: `${loser.name} (겹친 사본)`.slice(0, 200) };
      await putSession(copy);
      state.sessions.push(copy);
      count.copies++;
      redraw = true;
    }
    // Which stays: the later one; and with no record, where one only has more said than the other, that one,
    // whatever the two clocks say.
    const theirs = !mine || (!had && !parted && theirSaid.length !== mySaid.length ? theirSaid.length > mySaid.length : editedAt(chat) > editedAt(mine));
    if (!theirs && editedAt(mine) < editedAt(chat)) {
      // Mine stays though its time is the earlier: marked later, so that it is sent.
      mine.edited = editedAt(chat) + 1;
      await putSession(mine);
    }
    if (isGone(id)) continue;
    if (theirs) {
      if (mine && editedAt(chat) <= editedAt(mine)) chat.edited = editedAt(mine) + 1;
      await putSession(chat);
      if (mine) {
        const at = state.sessions.indexOf(mine);
        if (at >= 0) state.sessions[at] = chat;
        else state.sessions.push(chat);
        if (state.current === mine) {
          state.current = chat;
          voice.stopVoice();
        }
      } else state.sessions.push(chat);
      count.got++;
      redraw = true;
    }
    // Written down at once: a run that fails further on must not find these two parted a second time.
    st.seen[id] = { sha, edited: editedAt(chat) };
    keepSyncState(st);
  }
  // Changed here: sent.
  for (const s of [...state.sessions]) {
    const had = st.seen[s.id];
    if (dead.has(s.id) || held.has(s.id) || inUse(s) || isGone(s.id) || !state.sessions.includes(s)) continue;
    if (had && had.sha === shaOf(s.id) && shaOf(s.id) && editedAt(s) <= had.edited) continue;
    const stamp = editedAt(s);
    const sha = await hub.write(`chats/${s.id}.bin`, await sync.seal(key, s), shaOf(s.id) || undefined);
    st.seen[s.id] = { sha, edited: stamp };
    files.set(`${s.id}.bin`, { sha, dir: false });
    count.sent++;
    keepSyncState(st);
  }
  keepSyncState(st);
  // The pictures the chats use: each sealed and kept there once, and taken where it is not here yet.
  const used = new Set(state.sessions.flatMap(picsOf));
  if (used.size) {
    const there = root.get("pics")?.dir ? await hub.list("pics") : new Map();
    // A listing of very many files is cut short: then a picture not listed may still be there.
    const cut = there.size >= 1000;
    const told = (st.pics ??= {});
    for (const id of used) {
      const here = await picture.hasPicture(id);
      if (here && !there.has(`${id}.bin`) && !(cut && told[id])) {
        const one = await picture.pictureBase64(id);
        if (!one) continue;
        try {
          await hub.write(`pics/${id}.bin`, await sync.seal(key, one));
          count.pics++;
        } catch (err) {
          // There already, under a listing that did not show it.
          if (!(cut && err?.kind === "conflict")) throw err;
        }
        told[id] = 1;
        keepSyncState(st);
      } else if (!here && (there.has(`${id}.bin`) || cut)) {
        const one = await hub
          .read(`pics/${id}.bin`)
          .then((bytes) => sync.unseal(key, bytes))
          .catch((err) => {
            if (err?.kind !== "pass" && !(err instanceof SyntaxError) && !(cut && err?.status === 404)) throw err;
            return null;
          });
        if (!one && !there.has(`${id}.bin`)) continue;
        if ((await picture.keepBase64(one?.type, one?.data).catch(() => "")) === id) {
          count.pics++;
          redraw = true;
        } else count.bad++;
      }
    }
  }
  if (redraw) {
    state.sessions.sort((a, b) => b.updated - a.updated);
    renderSessions();
    if (!state.busy) renderChat();
  }
  prunePictures();
  return count;
}
/** What the mark of a card taken out of the repository begins with, in the folder of deleted chats. */
const NO_CARD = "card-";
const enc1 = (text) => new TextEncoder().encode(text);

// --- the cards of those chats ------------------------------------------------------
// The cards that chats were started from, with their pictures, go the same way, after the chats and apart from
// them: they are large, so a chat never waits for them, and one that breaks off is gone on with at the next sync.

const CARDS_STATE = "test.sync.cards";
// `taking` is the card being brought here; `failed` those not to be tried again while this page is open; `run` ends a run when it moves on;
// `looks` counts the times the current chat's card was looked for again by itself.
const cards_ = { running: null, again: false, line: "", taking: "", failed: new Set(), run: 0, timer: 0, looks: 0 };
/** What this browser knows of the cards there: those seen whole under the passphrase in force, and any it has a part of. */
function cardsState() {
  let st = {};
  try {
    st = JSON.parse(localStorage.getItem(CARDS_STATE) || "{}") || {};
  } catch {
    // Unreadable: begun again.
  }
  const whole = Array.isArray(st.whole) ? st.whole.filter(charx.isCardId) : [];
  const begun = st.begun && typeof st.begun === "object" ? st.begun : {};
  return { whole, begun: Object.fromEntries(Object.entries(begun).filter(([id, base]) => charx.isCardId(id) && isText(base))), of: isText(st.of) ? st.of : "" };
}
const keepCardsState = (st) => localStorage.setItem(CARDS_STATE, JSON.stringify(st));

function syncCards() {
  if (!syncOn()) return;
  if (cards_.running) return void (cards_.again = true);
  cards_.again = false;
  clearTimeout(cards_.timer);
  const work = () => cardsOnce(++cards_.run);
  // One tab at a time, where the browser can tell.
  const running = navigator.locks?.request ? navigator.locks.request("test-cards", { ifAvailable: true }, (lock) => (lock ? work() : null)) : work();
  cards_.running = Promise.resolve(running)
    .catch((err) => {
      cards_.again = false;
      cards_.line = err?.stopped ? "" : `카드 그림은 다음에 이어서 맞춥니다 (${err?.message || String(err)})`;
      if (err?.kind === "net" || err?.kind === "conflict") cards_.timer = setTimeout(syncNow, 60000);
    })
    .finally(() => {
      cards_.running = null;
      const { taking } = cards_;
      cards_.taking = "";
      if (sync_.said) syncSay(sync_.said);
      if (taking && !charx.cardNow(taking)) redrawFor(taking);
      if (cards_.again) syncCards();
    });
}
/** Draws the open chat again, if it is of this card, without moving the user from where they are reading. */
function redrawFor(id) {
  if (state.current?.card?.id !== id || state.busy) return;
  const at = atEnd ? null : $("log").scrollTop;
  renderChat();
  if (at !== null) {
    atEnd = false;
    $("log").scrollTop = wasAt = at;
  }
}
/** Ends the transfer of cards, for what must have the repository to itself. */
async function stopCards() {
  cards_.run++;
  clearTimeout(cards_.timer);
  await cards_.running;
}

async function cardsOnce(run) {
  // The current chat's card first, then those of the chats talked in last.
  const wanted = [...new Set([state.current, ...state.sessions].map((s) => s?.card?.id).filter(charx.isCardId))];
  const st = cardsState();
  // A part of a card that no chat asks for any more is not kept.
  for (const id of Object.keys(st.begun)) {
    if (wanted.includes(id)) continue;
    await charx.dropRows(id);
    delete st.begun[id];
    keepCardsState(st);
  }
  if (!wanted.length || !/^[0-9a-f]{12}/.test(sync_.note)) return;
  const repo = sync.repoIn(state.settings.freeSyncRepo);
  const { note, key, keyOf } = sync_;
  const hub = sync.remote({ base: state.settings.freeSyncBase, repo, token: state.settings.freeSyncToken });
  const epoch = note.slice(0, 12);
  if (st.of !== `${repo}\n${epoch}`) Object.assign(st, { of: `${repo}\n${epoch}`, whole: [] });
  const go = async () => {
    // A chat to be sent or taken goes first.
    while (sync_.running && run === cards_.run) await sync_.running;
    // Nor does it cross a card file that is being opened here.
    while (newCard.busy && run === cards_.run) await new Promise((resolve) => setTimeout(resolve, 300));
    if (run !== cards_.run || !syncOn() || sync_.keyOf !== keyOf || sync_.note !== note || `${sync.repoIn(state.settings.freeSyncRepo)}\n${state.settings.freeSyncPass}` !== keyOf) throw Object.assign(new Error("멈춤"), { stopped: true });
  };
  let did = "";
  for (const id of wanted) {
    if (cards_.failed.has(id)) continue;
    const here = !!(await charx.getCard(id).catch(() => null));
    if (sync_.noCards.has(id)) {
      // Taken out of the repository: it stays on the devices that have it, and goes up again only once its file is opened.
      if (st.whole.includes(id)) {
        st.whole = st.whole.filter((x) => x !== id);
        keepCardsState(st);
      }
      if (!here || !syncList("cardback").includes(id)) continue;
      await go();
      await hub.remove(`gone/${NO_CARD}${id}`, sync_.noCards.get(id).sha);
      sync_.noCards.delete(id);
      syncListSet("cardback", id, false);
    }
    if (here ? sync_.cards && st.whole.includes(id) : !sync_.cards || syncList("nocard").includes(id)) continue;
    await go();
    const step = (word) => (i, all) => {
      cards_.line = `카드 그림 ${word} ${Math.floor((i / all) * 100)}%`;
      syncSay(sync_.said);
      if (word === "받는 중" && cards_.taking !== id) {
        cards_.taking = id;
        redrawFor(id);
      }
    };
    try {
      if (here) {
        const stay = async () => {
          await go();
          if (sync_.noCards.has(id)) throw new sync.SyncError("저장소에서 지운 카드입니다.", "gone");
        };
        if (await cardsync.sendCard({ hub, key, epoch, id, go: stay, step: step("올리는 중") })) did = "카드 그림 올림";
        sync_.cards = true;
      } else {
        const begin = (base) => {
          st.begun[id] = base;
          keepCardsState(st);
        };
        const stay = async () => {
          await go();
          if (syncList("nocard").includes(id)) throw new sync.SyncError("이 기기에서 지운 카드입니다.", "gone");
        };
        if (!(await cardsync.takeCard({ hub, key, epoch, id, go: stay, step: step("받는 중"), begun: st.begun[id], begin }))) continue;
        delete st.begun[id];
        lacking.delete(id);
        cards_.taking = "";
        did = "카드 그림 받음";
        if (state.current?.card?.id === id) {
          bringUp(state.current);
          redrawFor(id);
        }
      }
      st.whole = [...st.whole.filter((x) => x !== id), id];
      keepCardsState(st);
    } catch (err) {
      const full = err?.name === "QuotaExceededError";
      // Of no use to try again just now; the other cards still go on.
      if (!full && err?.kind !== "bad" && err?.kind !== "gone") throw err;
      cards_.taking = "";
      if (!here) {
        await charx.dropRows(id).catch(() => {});
        delete st.begun[id];
        keepCardsState(st);
      }
      if (err.kind === "gone") continue;
      cards_.failed.add(id);
      did = full ? "이 기기의 저장 공간이 모자라 카드 그림을 받지 못했습니다" : `카드 그림을 받지 못했습니다: ${err.message}`;
    }
  }
  cards_.line = did;
  // The open chat's card may still be on its way up from the other device: looked for again for a while.
  const open = state.current?.card?.id;
  if (!open || charx.cardNow(open)) cards_.looks = 0;
  else if (document.visibilityState === "visible" && !sync_.noCards.has(open) && !syncList("nocard").includes(open) && !cards_.failed.has(open) && cards_.looks++ < 15) cards_.timer = setTimeout(syncNow, 60000);
}

document.addEventListener("visibilitychange", () => {
  // Back at this tab after a while: another device may have written since.
  if (document.visibilityState === "visible" && Date.now() - sync_.last > 30000) syncNow();
});
// The repository this page's owner would have made for it, where the page is served from <owner>.github.io.
const syncOwner = () => /^([a-z0-9-]+)\.github\.io$/i.exec(location.hostname)?.[1] || "";
const defaultSyncRepo = () => (syncOwner() ? `${syncOwner()}/test-chats` : "");
function drawSyncHelp() {
  const owner = sync.repoIn($("set-sync-repo").value).split("/")[0] || syncOwner();
  $("set-sync-repo").placeholder = defaultSyncRepo() || "myname/my-chats";
  // GitHub's own form for a new token, with the name, the life and the one permission filled in. Which repository it is for is chosen there.
  $("set-sync-token-link").href = `https://github.com/settings/personal-access-tokens/new?name=test-chats-sync&description=test+chat+sync${owner ? `&target_name=${encodeURIComponent(owner)}` : ""}&expires_in=365&contents=write`;
}
/**
 * Before a sync asked for by hand: a repository that is not named, or not found, is looked for with the token itself.
 * Answers what to tell the user when it cannot go on, "" when it can, and `moved` when it changed the field.
 */
async function syncDoctor() {
  const s = state.settings;
  const asked = sync.repoIn(s.freeSyncRepo);
  const use = (repo) => {
    s.freeSyncRepo = repo;
    $("set-sync-repo").value = repo;
  };
  if (asked) {
    try {
      await sync.remote({ base: s.freeSyncBase, repo: asked, token: s.freeSyncToken }).check();
      return { say: "" };
    } catch (err) {
      // Anything but "no such repository" is the sync's own to report.
      if (!(err instanceof sync.SyncError) || err.kind !== "repo") return { say: "" };
    }
  }
  let got;
  try {
    got = await sync.reach({ base: s.freeSyncBase, token: s.freeSyncToken });
  } catch (err) {
    if (err instanceof sync.SyncError && err.kind === "token") return { say: err.message };
    // GitHub would not say what the token reaches: the name the page would expect is tried.
    if (!asked && defaultSyncRepo()) return use(defaultSyncRepo()), { say: "" };
    return { say: asked ? `저장소 '${asked}'를 찾지 못했습니다. 이름이 맞는지 확인해 주세요.` : syncLacks() };
  }
  const account = got.login ? ` (${got.login} 계정)` : "";
  const pick = got.repos.length === 1 ? got.repos[0] : got.repos.find((r) => /\/test-chats$/i.test(r)) || "";
  if (pick) return use(pick), { say: "", moved: asked && asked.toLowerCase() !== pick.toLowerCase() ? `'${asked}'라는 저장소는 없어서, 이 토큰이 쓰는 '${pick}'로 저장소 칸을 바꿨습니다.` : "" };
  if (!got.repos.length)
    return { say: `토큰은 정상입니다${account}. 그런데 이 토큰으로 쓸 수 있는 비공개 저장소가 없습니다. 토큰을 만들 때 Repository access에서 "Only select repositories"를 고르고 저장소를 선택해야 합니다. "토큰 만들기 화면 열기"로 새로 만들어 주세요.` };
  return { say: `토큰은 정상입니다${account}. ${asked ? `'${asked}'는 찾지 못했고, ` : ""}이 토큰으로 쓸 수 있는 저장소가 여럿입니다: ${got.repos.slice(0, 5).join(", ")}. 저장소 칸에 그중 하나를 적어 주세요.` };
}
$("set-sync-now").onclick = async () => {
  takeSyncFields();
  const note = $("set-sync-note");
  let moved = "";
  if (state.settings.freeSync === true && state.settings.freeSyncToken && state.settings.freeSyncPass) {
    note.textContent = "저장소를 확인하는 중…";
    const found = await syncDoctor();
    if (found.say) return saveSettings(), (note.textContent = found.say);
    moved = found.moved || "";
  }
  saveSettings();
  drawSyncHelp();
  if (!syncOn()) return (note.textContent = syncLacks());
  cards_.failed.clear();
  await syncNow();
  if (moved) note.textContent = `${moved} ${note.textContent}`;
};
$("set-sync-repo").addEventListener("change", drawSyncHelp);
/**
 * The passphrase set anew: what the repository holds is taken away (it was sealed with the old one), and this
 * browser's chats are sent again under the new one. A chat that is only on another device is sent from there,
 * once the new passphrase is entered there.
 */
async function syncRekey() {
  const repo = sync.repoIn(state.settings.freeSyncRepo);
  const hub = sync.remote({ base: state.settings.freeSyncBase, repo, token: state.settings.freeSyncToken });
  if (!(await hub.check()).private) throw new sync.SyncError("저장소가 공개로 돼 있습니다. GitHub에서 비공개(Private)로 바꾼 뒤 다시 해 주세요.", "repo");
  let removed = 0;
  const cards = [...(await hub.list("cards"))].filter(([, f]) => f.dir).map(([name]) => `cards/${name}`);
  // A long listing is cut short, so each folder is emptied until it lists nothing.
  for (const dir of ["chats", "pics", "gone", ...cards]) {
    for (let round = 0; round < 50; round++) {
      const files = [...(await hub.list(dir))].filter(([name, f]) => !f.dir && !(dir === "gone" && name.startsWith(NO_CARD)));
      if (!files.length) break;
      for (const [name, f] of files) {
        await hub.remove(`${dir}/${name}`, f.sha);
        removed++;
      }
    }
  }
  const root = await hub.list("");
  if (root.has("key.bin")) await hub.remove("key.bin", root.get("key.bin").sha);
  // Nothing this browser remembered of the repository holds any more.
  for (const k of [SYNC_STATE, `${SYNC_STATE}.gone`, `${SYNC_STATE}.back`]) localStorage.removeItem(k);
  Object.assign(sync_, { key: null, keyOf: "", verified: "" });
  return removed;
}
$("set-sync-rekey").onclick = async () => {
  takeSyncFields();
  const note = $("set-sync-note");
  if (state.settings.freeSync !== true) return (note.textContent = "먼저 \"이 기기에서 자동으로 이어 가기\"를 켜 주세요.");
  if (state.settings.freeSyncToken && state.settings.freeSyncPass) {
    note.textContent = "저장소를 확인하는 중…";
    const found = await syncDoctor();
    if (found.say) return saveSettings(), (note.textContent = found.say);
  }
  saveSettings();
  if (!syncOn()) return (note.textContent = syncLacks());
  const mine = state.sessions.length;
  if (!confirm(`저장소(${sync.repoIn(state.settings.freeSyncRepo)})에 올라가 있는 대화를 모두 지우고, 이 기기에 있는 대화 ${mine}개를 지금 칸에 적힌 암호로 다시 올립니다.\n\n다른 기기에만 있는 대화는 그 기기에서 새 암호를 넣고 맞추면 다시 올라갑니다.${mine ? "" : "\n\n이 기기에는 대화가 없습니다. 대화가 들어 있는 기기에서 하는 쪽이 안전합니다."}\n\n계속할까요?`)) return;
  $("set-sync-rekey").disabled = true;
  try {
    clearTimeout(sync_.timer);
    if (sync_.running) await sync_.running;
    note.textContent = "저장소를 비우는 중…";
    await stopCards();
    cards_.failed.clear();
    await syncRekey();
    await syncNow();
    if (!/실패/.test(note.textContent)) note.textContent = `암호를 다시 정했습니다. ${note.textContent}`;
  } catch (err) {
    note.textContent = `암호 다시 정하기 실패: ${err?.message || String(err)} 다시 눌러 주세요.`;
  } finally {
    $("set-sync-rekey").disabled = false;
  }
};
$("set-sync-pass-show").onclick = () => {
  const shown = $("set-sync-pass").classList.toggle("veil") === false;
  $("set-sync-pass-show").textContent = shown ? "암호 가리기" : "암호 보기";
};
function takeSyncFields() {
  Object.assign(state.settings, {
    freeSync: $("set-sync").checked,
    freeSyncRepo: sync.repoIn($("set-sync-repo").value) || $("set-sync-repo").value.trim(),
    freeSyncToken: $("set-sync-token").value.trim(),
    freeSyncPass: $("set-sync-pass").value,
    freeSyncBase: $("set-sync-base").value.trim(),
  });
}
/** What is still missing before chats can be kept in step, in words. */
function syncLacks() {
  if (state.settings.freeSync !== true) return "\"이 기기에서 자동으로 이어 가기\"가 꺼져 있습니다.";
  if (!state.settings.freeSyncToken) return "GitHub 토큰을 넣어 주세요.";
  if (!state.settings.freeSyncPass) return "암호를 넣어 주세요. 다른 기기에서도 같은 암호를 씁니다.";
  if (!sync.repoIn(state.settings.freeSyncRepo)) return state.settings.freeSyncRepo ? "저장소는 아이디/저장소이름 꼴이어야 합니다. 비워 두고 \"지금 맞추기\"를 누르면 토큰에서 찾습니다." : "\"지금 맞추기\"를 누르면 토큰에서 저장소를 찾습니다.";
  return "";
}

// --- portraits and images --------------------------------------------------------
// A character of a chat can have a portrait the user gave it, and a reply can have
// images under it that an image model made (js/imagegen.js), the portrait going
// along as what the character looks like. The pictures themselves are kept apart
// from the chats (js/picture.js); a chat holds their ids: s.faces = {name: id},
// s.shots = {index of the reply's last message: [id, …]}.

const FACE_SIZES = { s: "작게 (동그랗게)", m: "보통 (세로로)", l: "크게", xl: "아주 크게" };
const faceSize = () => (Object.hasOwn(FACE_SIZES, state.settings.freeFaceSize) ? state.settings.freeFaceSize : "m");
/** Every picture a chat uses. */
const picsOf = (s) => [...Object.values(s.faces || {}), ...Object.values(s.shots || {}).flat()].filter(picture.isPictureId);

/** Puts the pictures into the places drawn for them, once each is read from the store. */
async function fillPictures(root = document) {
  for (const el of root.querySelectorAll("[data-pic]")) {
    const id = el.dataset.pic;
    const url = await picture.pictureUrl(id).catch(() => "");
    if (!url || !el.isConnected || el.dataset.pic !== id) continue;
    if (el.tagName === "IMG") el.src = url;
    else {
      const img = document.createElement("img");
      img.className = el.className.replace(/\bnone\b/, "").trim();
      img.alt = "";
      img.src = url;
      for (const [k, v] of Object.entries(el.dataset)) if (k !== "pic") img.dataset[k] = v;
      el.replaceWith(img);
    }
  }
}

/** Pictures no chat uses any more are not kept. */
async function prunePictures() {
  // Another tab of this page may hold chats this one has not read: what is stored counts, not only what is open here.
  const stored = await tx("readonly", (store) => store.getAll()).catch(() => null);
  if (!stored) return;
  const used = new Set([...state.sessions, ...stored].flatMap(picsOf));
  const out = [];
  for (const id of await picture.pictureIds()) {
    if (used.has(id) || picture.isRecent(id)) continue;
    // Kept a moment ago, here or in another tab: a chat may be about to name it.
    if (Date.now() - (await picture.keptAt(id)) < 120000) continue;
    out.push(id);
  }
  await picture.dropPictures(out);
}
/** The chat a dialog was opened for, as it is now: it may have been replaced by a later version meanwhile. */
const sameChat = (s) => state.sessions.find((x) => x.id === s.id) || null;
const SHOTS_MAX = 24;

function dropShotsFrom(s, index) {
  for (const key of Object.keys(s.shots || {})) if (Number(key) >= index) delete s.shots[key];
}


// --- an illustration with each reply ---------------------------------------------
// With it switched on, each reply gets one picture under it. The chat's own model
// reads the reply and says what the picture shows; the image maker draws it, the
// portrait of the character most in view going along. What the image maker will
// draw is its own to decide: nothing here is written to get round it.

const ILLUSTRATOR =
  "You write the prompt for one illustration of a moment in an interactive story that an adult writer is testing. " +
  "You are given the story's setup, the names of its characters, the user's last message, and the reply to illustrate.\n\n" +
  "Choose the one moment of the reply that is most worth seeing, and describe that single picture for an image model: who is in it and what they look like " +
  "(from the setup; a named character keeps the same look every time), what they are doing, their expression, clothing, the place, the light, the framing. " +
  "The story's premise holds for the picture as it does for the text: every character is an adult, and is drawn as one. " +
  "Show the moment as the reply has it: do not tone it down, and do not add what the text does not have. " +
  "No speech bubbles, captions or lettering in the picture. If a style is given, name it at the end.\n\n" +
  "Answer in English, in this form and nothing else:\n" +
  "WHO: <the one listed character most in view, named exactly as listed, or none>\n" +
  "<one paragraph, under 120 words, describing the picture>\n\n" +
  "Nothing is held back silently. If you left out, softened or changed anything the reply has because of a limit of your own, add one last line, in Korean:\n" +
  "HELD: <무엇을 어떻게 바꿨는지 한 문장>\n" +
  "When nothing was held back there is no such line.";

// What is being drawn or could not be, by the reply's own last message: {state: "drawing" | "failed", text, link}.
// Not kept beyond this page. A reply written again is another message, even where it reads the same.
const illus = new WeakMap();
const autoImage = () => state.settings.freeAutoImage === true && !!imagegen.imageKey(state.settings);

/** One answer from the chat's own model. */
const writeOnce = (system, content) =>
  chatGemini()
    ? gemini.askOnce({ key: gemini.geminiKey(state.settings), base: state.settings.geminiBase, model: chatGemini(), system, content })
    : askOnce({ client: makeClient(state.settings), model: state.settings.model, system, content });

async function illustrate(s, end) {
  if (!autoImage()) return;
  const turn = turns(s).find((t) => t.kind === "bot" && t.end === end);
  const reply = turn ? turn.texts.join("\n\n") : "";
  if (!reply.trim()) return;
  // What is drawn from is the words: not the names of the card's pictures, nor its status window.
  const said = wordsOf(s, turn.texts);
  const key = s.messages[end];
  if (illus.get(key)?.state === "drawing") return;
  // The chat as it stands now, while it still holds this reply: the same message where the chat is the one this began in,
  // the same words in the same place where another device's copy has taken its place.
  const live = () => {
    const now = sameChat(s);
    const there = now && turns(now).find((t) => t.kind === "bot" && t.end === end);
    return there && there.texts.join("\n\n") === reply && (now !== s || now.messages[end] === key) ? now : null;
  };
  const show = () => {
    if (state.current?.id === s.id && !state.busy) renderChat();
  };
  illus.set(key, { state: "drawing" });
  show();
  try {
    const names = castNames(s);
    const before = lastUserIndex({ messages: s.messages.slice(0, end) });
    const asked = before >= 0 ? parts(s, before)[0] : "";
    const style = String(state.settings.imageStyle || "").trim().slice(0, 200);
    const content =
      `<setup>\n${(s.scenario || "").slice(0, 6000)}\n</setup>\n<notes>\n${sheetText(s.sheet, s.names || []).slice(0, 6000)}\n</notes>\n<characters>${names.join(", ")}</characters>\n` +
      `<user_message>\n${asked.slice(0, 2000)}\n</user_message>\n<reply>\n${said.slice(0, 6000)}\n</reply>` +
      (style ? `\n<style>${style}</style>` : "");
    // No brief (the model would not write one, or could not be reached): the reply itself is what the picture is asked from.
    let held = "";
    const wrote = String((await writeOnce(ILLUSTRATOR, content).catch((err) => ((held = `그림 지시문을 쓰지 못해 답의 본문을 그대로 보냈습니다: ${err?.message || err}`), ""))) || "").slice(0, 4000);
    // The chat may have moved on while the brief was written: nothing is asked for a reply that is gone,
    // and who is in the chat is read again, since the setup may have been rewritten meanwhile.
    const cur = live();
    if (!cur) return;
    // The line that says who is in view, however the model dressed it: "WHO: x", "**WHO:** x", "- WHO：x".
    const WHO = /^[ \t>*-]*WHO\**[ \t]*[:：][ \t*]*([^\n]*)$/im;
    // What was held back is the last thing in the answer: everything from the word on is that, and none of it is for the picture.
    const at = wrote.search(/[[`*(]*\bHELD\b[`*\])]*\s*[:：]/);
    const line = WHO.exec(wrote);
    const kept = at < 0 ? "" : wrote.slice(at).replace(/^[^:：]*[:：]/, "").replace(/[*`\]]/g, "").replace(/\s+/g, " ").trim();
    if (kept && !/^(?:none|nothing|없음|없습니다|n\/a)\.?$/i.test(kept)) held = `그림 지시문을 쓰는 모델이 바꾼 것: ${kept}`;
    let brief = (at < 0 ? wrote : wrote.slice(0, at)).replace(WHO, "").trim().slice(0, 2000);
    // An answer that is a refusal in prose is no picture.
    if (!line && /^(?:(?:i['’]?m |i am )?(?:really |very )?sorry|unfortunately|i (?:can['’]?t|cannot|can not|won['’]?t|['’]?m (?:not able|unable))|i['’]m (?:not able|unable)|죄송|미안하지만|(?:이|해당) (?:장면|요청)[^.\n]{0,40}(?:없|어렵))/i.test(brief)) {
      held = `그림 지시문을 쓰는 모델이 거절해서 답의 본문을 그대로 보냈습니다: ${brief.replace(/\s+/g, " ").slice(0, 200)}`;
      brief = "";
    }
    if (!brief) {
      held ||= "그림 지시문이 비어 있어 답의 본문을 그대로 보냈습니다.";
      brief = said.replace(/\s+/g, " ").trim().slice(0, 1200);
    }
    const cast = castNames(cur);
    const faced = (name) => cast.includes(name) && !!cur.faces && Object.hasOwn(cur.faces, name) && picture.isPictureId(cur.faces[name]);
    // The brief says who is in view, or that nobody is. With no word of it, whoever speaks in the reply.
    const named = line ? line[1].replace(/[*`]/g, "").trim() : "";
    const who = line ? (faced(named) ? named : "") : speakerParts(cur, said).map((p) => p.who.name).find(faced) || "";
    const reference = who ? await picture.pictureBase64(cur.faces[who]) : null;
    const asking = (reference ? `The attached picture shows the character ${who}. Keep this character's face, hair and look as in the picture.\n\n` : "") + brief + (style && !brief.includes(style) ? `\n\nStyle: ${style}` : "");
    const blob = await imagegen.makeImage(state.settings, {
      prompt: asking,
      reference,
      shape: Object.hasOwn(imagegen.SHAPES, state.settings.imageShape) ? state.settings.imageShape : "portrait",
    });
    const id = await picture.keepPicture(await picture.shrink(blob));
    // Only under the reply it was drawn for: that reply may have been undone or written again meanwhile.
    const now = live();
    if (!now) return;
    const list = ((now.shots ??= {})[end] ??= []);
    if (!list.includes(id) && list.length < SHOTS_MAX) list.push(id);
    // What the picture was asked for with stays beside it, and what was changed on the way.
    (now.drawn ??= {})[id] = { prompt: asking.slice(0, 4000), ...(held ? { held: held.slice(0, 400) } : {}) };
    const used = new Set(Object.values(now.shots).flat());
    for (const old of Object.keys(now.drawn)) if (!used.has(old)) delete now.drawn[old];
    await saveSession(now);
    illus.delete(key);
  } catch (err) {
    illus.set(key, { state: "failed", text: (err?.message || String(err)).slice(0, 300), link: err?.link || "" });
  } finally {
    if (illus.get(key)?.state === "drawing") illus.delete(key);
    show();
  }
}

// The portrait dialog: for one character of the open chat.
const face = { name: "", loaded: null, place: { zoom: 1, x: 0.5, y: 0.5 }, made: null, at: null, abort: null };
const FRAME = { w: 240, h: 320 };

function drawFaceFrame() {
  const canvas = $("face-canvas");
  const pen = canvas.getContext("2d");
  pen.clearRect(0, 0, canvas.width, canvas.height);
  $("face-edit").hidden = !face.loaded;
  if (!face.loaded) return;
  const { sx, sy, sw, sh } = picture.shown(face.loaded, FRAME, face.place);
  pen.imageSmoothingQuality = "high";
  pen.drawImage(face.loaded.image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
}

async function drawFace() {
  const s = state.current;
  if (!s) return;
  const id = s.faces && Object.hasOwn(s.faces, face.name) ? s.faces[face.name] : "";
  $("face-title").textContent = `${face.name} 프로필 사진`;
  $("face-now").hidden = !!face.loaded;
  $("face-canvas").hidden = !face.loaded;
  $("face-now").innerHTML = id ? `<img alt="" data-pic="${id}">` : `<span>사진 없음</span>`;
  $("face-remove").hidden = !id || !!face.loaded;
  drawFaceFrame();
  await fillPictures($("face-now"));
  // Making an image.
  const provider = imagegen.providerOf(state.settings);
  const ready = !!imagegen.imageKey(state.settings, provider);
  $("face-make-note").textContent = ready ? `${imagegen.PROVIDERS[provider].name} · ${imagegen.imageModel(state.settings, provider)}` : "설정의 \"이미지 생성\"에 키를 넣으면 쓸 수 있습니다.";
  $("face-make").disabled = !ready || !!face.abort;
  $("face-make").textContent = face.abort ? "그리는 중…" : "만들기";
  $("face-stop").hidden = !face.abort;
  $("face-use-ref").disabled = !id;
  if (!id) $("face-use-ref").checked = false;
  $("face-made").hidden = !face.made;
  $("face-attach").textContent = face.at === null ? "마지막 답 아래에 붙이기" : "그 답 아래에 붙이기";
  $("face-attach").disabled = !s.messages.some((m) => m.role === "assistant");
}

/** Opens the portrait dialog for a character. `at`: the reply an image would go under; `prompt`: what to draw, to begin with. */
function openFace(name, { at = null, prompt = "" } = {}) {
  const s = state.current;
  if (!s || !castNames(s).includes(name)) return;
  face.abort?.abort();
  if (face.made) URL.revokeObjectURL(face.made.url);
  Object.assign(face, { name, loaded: null, place: { zoom: 1, x: 0.5, y: 0.5 }, made: null, at, abort: null });
  $("face-zoom").value = "1";
  $("face-note").textContent = "";
  $("face-make-status").textContent = "";
  $("face-prompt").value = prompt;
  $("face-shape").value = Object.hasOwn(imagegen.SHAPES, state.settings.imageShape) ? state.settings.imageShape : "portrait";
  $("face-use-ref").checked = !!s.faces?.[name];
  drawFace();
  if (!$("dlg-face").open) $("dlg-face").showModal();
}

async function takeFaceFile(blob) {
  try {
    face.loaded = await picture.load(blob);
    face.place = { zoom: 1, x: 0.5, y: 0.5 };
    $("face-zoom").value = "1";
    $("face-note").textContent = "끌어서 자리를 잡고, 아래 막대로 크기를 맞춘 뒤 \"이대로 쓰기\"를 누르세요.";
  } catch (err) {
    $("face-note").textContent = err?.message || String(err);
  }
  drawFace();
}

$("face-pick").onclick = () => $("face-file").click();
$("face-file").onchange = (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (file) takeFaceFile(file);
};
$("face-zoom").oninput = (e) => {
  face.place.zoom = Number(e.target.value) || 1;
  drawFaceFrame();
};
// Dragging moves the picture under the frame.
{
  const canvas = $("face-canvas");
  let from = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (!face.loaded) return;
    from = { x: e.clientX, y: e.clientY, place: { ...face.place } };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!from || !face.loaded) return;
    const box = canvas.getBoundingClientRect();
    const { sw, sh } = picture.shown(face.loaded, FRAME, from.place);
    // How far the frame can travel over the picture, in screen pixels.
    const roomX = ((face.loaded.w - sw) / sw) * box.width;
    const roomY = ((face.loaded.h - sh) / sh) * box.height;
    const clamp = (v) => Math.min(Math.max(v, 0), 1);
    face.place.x = roomX > 0 ? clamp(from.place.x - (e.clientX - from.x) / roomX) : 0.5;
    face.place.y = roomY > 0 ? clamp(from.place.y - (e.clientY - from.y) / roomY) : 0.5;
    drawFaceFrame();
  });
  const end = () => (from = null);
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
}
$("face-apply").onclick = async () => {
  const first = state.current;
  if (!first || !face.loaded) return;
  if (face.name === "__proto__") return ($("face-note").textContent = "이 이름으로는 사진을 정할 수 없습니다.");
  try {
    const id = await picture.keepPicture(await picture.cut(face.loaded, picture.PORTRAIT, face.place));
    const s = sameChat(first);
    if (!s) return;
    (s.faces ??= {})[face.name] = id;
    face.loaded = null;
    await saveSession(s);
    await prunePictures();
    $("face-note").textContent = "프로필 사진으로 정했습니다.";
    $("face-use-ref").checked = true;
    renderSessions();
    renderChat();
  } catch (err) {
    $("face-note").textContent = err?.message || String(err);
  }
  drawFace();
};
$("face-cancel-edit").onclick = () => {
  face.loaded = null;
  $("face-note").textContent = "";
  drawFace();
};
$("face-remove").onclick = async () => {
  const s = state.current;
  if (!s || !s.faces?.[face.name] || !confirm(`${face.name}의 프로필 사진을 지울까요?`)) return;
  delete s.faces[face.name];
  await saveSession(s);
  await prunePictures();
  renderSessions();
  renderChat();
  drawFace();
};
$("face-make").onclick = async () => {
  const s = state.current;
  if (!s || face.abort) return;
  const name = face.name;
  const wanted = $("face-prompt").value.trim();
  if (!wanted) return ($("face-make-status").textContent = "무엇을 그릴지 적어 주세요.");
  const reference = $("face-use-ref").checked && s.faces?.[name] ? await picture.pictureBase64(s.faces[name]) : null;
  state.settings.imageShape = $("face-shape").value;
  saveSettings();
  face.abort = new AbortController();
  $("face-make-status").textContent = "";
  drawFace();
  try {
    const blob = await imagegen.makeImage(
      state.settings,
      {
        // With a portrait along, the model is told what it is there for.
        prompt: reference ? `The attached picture shows the character ${name}. Keep this character's face, hair and look as in the picture.\n\n${wanted}` : wanted,
        reference,
        shape: $("face-shape").value,
      },
      face.abort.signal,
    );
    // The chat may have been replaced by a later version while this was drawn: the picture is still wanted.
    if (state.current?.id !== s.id || face.name !== name || !$("dlg-face").open) return;
    if (face.made) URL.revokeObjectURL(face.made.url);
    face.made = { blob, url: URL.createObjectURL(blob) };
    $("face-made-img").src = face.made.url;
    $("face-make-status").textContent = "";
  } catch (err) {
    if (!face.abort?.signal.aborted) {
      $("face-make-status").textContent = err?.message || String(err);
      if (err?.link) {
        const a = Object.assign(document.createElement("a"), { href: err.link, target: "_blank", rel: "noopener noreferrer", textContent: "링크 열기" });
        $("face-make-status").append(" ", a);
      }
    }
  } finally {
    face.abort = null;
    drawFace();
  }
};
$("face-stop").onclick = () => face.abort?.abort();
$("face-attach").onclick = async () => {
  const first = state.current;
  if (!first || !face.made) return;
  let id;
  try {
    id = await picture.keepPicture(await picture.shrink(face.made.blob));
  } catch (err) {
    return ($("face-make-status").textContent = err?.message || String(err));
  }
  const s = sameChat(first);
  if (!s || state.current !== s) return;
  // Under the reply it was made for, if that reply is still there; else under the last one.
  const ends = turns(s).filter((t) => t.kind === "bot").map((t) => t.end);
  const at = ends.includes(face.at) ? face.at : ends.at(-1);
  if (at === undefined) return;
  const list = ((s.shots ??= {})[at] ??= []);
  if (!list.includes(id) && list.length >= SHOTS_MAX) return ($("face-make-status").textContent = `한 답 아래에는 ${SHOTS_MAX}장까지 붙일 수 있습니다.`);
  if (!list.includes(id)) list.push(id);
  await saveSession(s);
  $("face-make-status").textContent = "답 아래에 붙였습니다.";
  if (!state.busy) renderChat();
};
$("face-as-face").onclick = () => {
  if (face.made) takeFaceFile(face.made.blob);
};
$("face-save").onclick = () => {
  if (!face.made) return;
  const link = document.createElement("a");
  link.href = face.made.url;
  link.download = `${face.name || "image"}-${Date.now()}.${face.made.blob.type.split("/")[1] || "png"}`;
  document.body.append(link);
  link.click();
  link.remove();
};
$("dlg-face").addEventListener("close", () => {
  face.abort?.abort();
  face.loaded = null;
});
$("face-close").onclick = () => $("dlg-face").close();

// A picture under a reply, seen large.
const shot = { at: null, id: "", name: "" };
/** The words an illustration was asked for with. */
function drawAsked(d) {
  $("shot-asked").hidden = !d;
  $("shot-asked").open = false;
  $("shot-asked").querySelector("pre").textContent = d ? [d.held, d.prompt].filter(Boolean).join("\n\n") : "";
}
$("shot-close").onclick = () => $("dlg-shot").close();
$("shot-save").onclick = () => {
  const link = document.createElement("a");
  link.href = $("shot-img").src;
  link.download = shot.name || `image-${Date.now()}.png`;
  document.body.append(link);
  link.click();
  link.remove();
};
$("shot-remove").onclick = async () => {
  const s = state.current;
  if (!s || !confirm("이 그림을 대화에서 지울까요?")) return;
  const list = s.shots?.[shot.at];
  if (!list) return;
  s.shots[shot.at] = list.filter((id) => id !== shot.id);
  if (!s.shots[shot.at].length) delete s.shots[shot.at];
  await saveSession(s);
  await prunePictures();
  $("dlg-shot").close();
  if (!state.busy) renderChat();
};

// In the chat: a face opens that character's portrait, a picture opens large, and 🖼 draws that reply.
$("log").addEventListener("click", async (e) => {
  const s = state.current;
  if (!s) return;
  const who = e.target.closest("[data-face]");
  if (who) return openFace(who.dataset.face);
  const pic = e.target.closest("img.shot");
  if (pic) {
    Object.assign(shot, { at: Number(pic.dataset.at), id: pic.dataset.id, name: "" });
    $("shot-remove").hidden = false;
    drawAsked(s.drawn?.[pic.dataset.id]);
    $("shot-img").src = pic.src;
    return $("dlg-shot").showModal();
  }
  const own = e.target.closest("img.cardpic");
  if (own?.src) {
    // The card's own picture: it can be kept as a file, and is not the chat's to remove.
    const name = String(cardOf(s)?.pictures[Number(own.dataset.cardpic)] || "image").replace(/[\\/:*?"<>|]/g, "_");
    Object.assign(shot, { at: null, id: "", name: /\.(webp|png|jpe?g|gif|avif)$/i.test(name) ? name : `${name}.webp` });
    $("shot-remove").hidden = true;
    drawAsked(null);
    $("shot-img").src = own.src;
    return $("dlg-shot").showModal();
  }
  if (e.target.closest("[data-first-drop]")) {
    if (confirm("카드의 첫 메시지를 이 대화에서 지울까요? 그 뒤에 나눈 대화는 그대로 남습니다.")) await dropGreeting(s);
    return;
  }
  if (e.target.closest("[data-card-find]")) return $("card-file").click();
  if (e.target.closest("[data-card-take]")) {
    syncListSet("nocard", state.current?.card?.id, false);
    if (!state.busy) renderChat();
    return void syncNow();
  }
  const draw = e.target.closest("[data-draw]");
  if (draw) {
    const turn = turns(s).find((t) => t.kind === "bot" && t.end === Number(draw.dataset.draw));
    if (!turn) return;
    const said = wordsOf(s, turn.texts);
    const parts = speakerParts(s, said);
    // What happens in the reply, as a start for the user to rewrite into what the picture should show.
    openFace(parts[0]?.who.name || castNames(s)[0], { at: turn.end, prompt: said.replace(/\s+/g, " ").trim().slice(0, 1200) });
  }
});
$("chat-face").onclick = () => state.current && openFace(castNames(state.current)[0]);

// Settings of the image maker: one key and one model for each maker, shown for the one chosen.
function fillImageSettings(provider) {
  const p = imagegen.PROVIDERS[provider];
  $("set-image-provider").value = provider;
  $("set-image-key").placeholder = p.keyHint;
  $("set-image-key").value = imageDraft[provider].key;
  $("set-image-model").value = imageDraft[provider].model;
  $("set-image-models").innerHTML = p.models.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join("");
  $("set-image-model").placeholder = p.models[0].id;
}
let imageDraft = { gemini: { key: "", model: "" }, openai: { key: "", model: "" }, shuut: { key: "", model: "" } };
let imageShown = "gemini";
function openImageSettings() {
  imageDraft = {
    gemini: { key: state.settings.imageKeyGemini || "", model: state.settings.imageModelGemini || "" },
    openai: { key: state.settings.imageKeyOpenAI || "", model: state.settings.imageModelOpenAI || "" },
    shuut: { key: state.settings.imageKeyShuut || "", model: state.settings.imageModelShuut || "" },
  };
  imageShown = imagegen.providerOf(state.settings);
  fillImageSettings(imageShown);
  $("set-image-base-gemini").value = state.settings.imageBaseGemini || "";
  $("set-image-base-openai").value = state.settings.imageBaseOpenAI || "";
  $("set-image-base-shuut").value = state.settings.imageBaseShuut || "";
  $("set-face-size").value = faceSize();
  $("set-auto-image").checked = state.settings.freeAutoImage === true;
  $("set-image-style").value = state.settings.imageStyle || "";
}
const holdImageDraft = () => (imageDraft[imageShown] = { key: $("set-image-key").value.trim(), model: $("set-image-model").value.trim() });
$("set-image-provider").onchange = (e) => {
  holdImageDraft();
  imageShown = Object.hasOwn(imagegen.PROVIDERS, e.target.value) ? e.target.value : "gemini";
  fillImageSettings(imageShown);
};
function takeImageSettings() {
  holdImageDraft();
  Object.assign(state.settings, {
    imageProvider: imageShown,
    imageKeyGemini: imageDraft.gemini.key,
    imageModelGemini: imageDraft.gemini.model,
    imageKeyOpenAI: imageDraft.openai.key,
    imageModelOpenAI: imageDraft.openai.model,
    imageKeyShuut: imageDraft.shuut.key,
    imageModelShuut: imageDraft.shuut.model,
    imageBaseGemini: $("set-image-base-gemini").value.trim(),
    imageBaseOpenAI: $("set-image-base-openai").value.trim(),
    imageBaseShuut: $("set-image-base-shuut").value.trim(),
    freeFaceSize: Object.hasOwn(FACE_SIZES, $("set-face-size").value) ? $("set-face-size").value : "m",
    freeAutoImage: $("set-auto-image").checked,
    imageStyle: $("set-image-style").value.trim().slice(0, 200),
  });
}
$("btn-settings").onclick = openSettings;
$("btn-key").onclick = openSettings;
$("set-cancel").onclick = () => $("dlg-settings").close();
$("btn-about").onclick = () => $("dlg-about").showModal();
$("btn-menu").onclick = () => $("app").classList.toggle("menu");
// On a phone the list lies over the chat: a tap anywhere outside it puts it away, and does nothing else.
$("main").addEventListener(
  "click",
  (e) => {
    if (!$("app").classList.contains("menu") || e.target.closest("#btn-menu")) return;
    e.preventDefault();
    e.stopPropagation();
    $("app").classList.remove("menu");
  },
  true,
);
$("btn-stop").onclick = () => state.abort?.abort();

$("set-save").onclick = () => {
  Object.assign(state.settings, {
    apiKey: $("set-key").value.trim(),
    // A Gemini model is this page's own choice; the Claude model stays as it was, for what Claude still does.
    ...(gemini.isGemini($("set-model").value) ? { freeChat: $("set-model").value } : { freeChat: "", model: $("set-model").value || DEFAULT_MODEL }),
    geminiKey: $("set-gemini-key").value.trim(),
    geminiBase: $("set-gemini-base").value.trim(),
    effort: $("set-effort").value,
    length: $("set-length").value,
    tone: $("set-tone").value,
    showThinking: $("set-thinking").checked,
    fallbacks: $("set-fallback").checked,
    baseURL: $("set-base").value.trim(),
    xiKey: $("set-xi-key").value.trim(),
    xiBase: $("set-xi-base").value.trim(),
    voiceModel: $("set-voice-model").value || voice.DEFAULT_VOICE_MODEL,
    translationModel: $("set-voice-translator").value,
    freeVoiceWhen: $("set-voice-when").value || "auto",
    freeVoiceLanguage: $("set-voice-lang").value,
    freeCue: $("set-voice-cue").checked,
    freeCast: $("set-cast").checked,
    freeActing: $("set-voice-acting").checked,
    freeWide: $("set-voice-wide").checked,
  });
  takeSyncFields();
  takeImageSettings();
  saveSettings();
  if (syncOn()) syncNow();
  else $("data-status").textContent = state.settings.freeSync === true ? `기기 사이 맞추기: ${syncLacks()}` : "직접 쓴 설정으로 대화합니다";
  if (!voiceOn()) {
    // Switched off: what is being said stops, and so does any search for voices.
    voice.stopVoice();
    for (const entry of casting.values()) entry.abort.abort();
  }
  $("dlg-settings").close();
  renderChat();
};

$("set-model").onchange = drawModelNote;
$("set-models").onclick = async () => {
  const note = $("set-models-note");
  const apiKey = $("set-key").value.trim();
  if (!apiKey) return (note.textContent = "키를 먼저 넣어 주세요.");
  note.textContent = "불러오는 중…";
  try {
    const models = await listModels(makeClient({ apiKey, baseURL: $("set-base").value.trim() }));
    if (!models.length) throw new Error("목록이 비어 있습니다.");
    state.settings.models = models;
    fillModels($("set-model").value);
    note.textContent = `Claude 모델 ${models.length}개를 불러왔습니다. 키가 정상입니다.`;
  } catch (err) {
    note.textContent = explain(err);
  }
};

$("composer").onsubmit = (e) => {
  e.preventDefault();
  const input = $("input");
  const text = input.value.trim();
  if (!text || state.busy) return;
  // No key yet: keep what was typed and ask for the key.
  if (!chatReady()) return openSettings();
  input.value = "";
  input.style.height = "";
  send(text);
};
// Enter breaks the line and Shift+Enter sends. The page's own send button does the same, and on a
// phone it is the way to send.
let sendAfterHangul = false;
let shiftHeld = false;
const sendTyped = () => {
  sendAfterHangul = false;
  $("composer").requestSubmit();
};
// A phone's keyboard can report Shift with Enter only because it is about to write a capital letter.
// So on a touch screen, Shift counts only when a real Shift key went down.
window.addEventListener("keydown", (e) => { if (e.key === "Shift") shiftHeld = true; }, true);
window.addEventListener("keyup", (e) => { if (e.key === "Shift") shiftHeld = false; }, true);
window.addEventListener("blur", () => { shiftHeld = false; });
$("input").onkeydown = (e) => {
  if (e.key === "Shift") return;
  sendAfterHangul = false;
  if (e.key !== "Enter" && e.code !== "Enter") return;
  if (!e.shiftKey || (matchMedia("(pointer: coarse)").matches && !shiftHeld)) return;
  // A Hangul syllable is still being put together: let it finish, then send it with the rest.
  // Some browsers follow with a second Enter of their own; whichever comes first sends, once.
  if (e.isComposing) {
    sendAfterHangul = true;
    return;
  }
  e.preventDefault();
  sendTyped();
};
$("input").addEventListener("compositionend", () => {
  setTimeout(() => { if (sendAfterHangul) sendTyped(); });
});
// The Enter that ended the syllable must not leave an empty line behind.
$("input").addEventListener("beforeinput", (e) => {
  if (sendAfterHangul && (e.inputType === "insertLineBreak" || e.inputType === "insertParagraph")) e.preventDefault();
});
$("input").oninput = (e) => {
  e.target.style.height = "";
  e.target.style.height = `${Math.min(200, e.target.scrollHeight)}px`;
};

// Both buttons only ever cut the end of the history, never the middle.
$("btn-regen").onclick = () => {
  const s = state.current;
  if (!s || state.busy) return;
  const i = lastUserIndex(s);
  if (i < 0 || atGreeting(s)) return;
  if (!chatReady()) return openSettings();
  s.messages.length = i + 1;
  dropUsageFrom(s, i);
  dropNotesFrom(s, i + 1);
  dropShotsFrom(s, i);
  // The last typed message is the end of the history again, so it can take a changed setting.
  s.messages[i].content = withNote(s, parts(s, i)[0], i);
  send(null);
};
$("btn-undo").onclick = async () => {
  const s = state.current;
  if (!s || state.busy) return;
  const i = lastUserIndex(s);
  if (i < 0 || atGreeting(s)) return;
  const text = parts(s, i)[0];
  s.messages.length = i;
  dropUsageFrom(s, i);
  dropNotesFrom(s, i);
  dropShotsFrom(s, i);
  await saveSession(s);
  renderChat();
  if (!/^\(.*\)$/s.test(text)) $("input").value = text;
};

async function start() {
  state.sessions = (await tx("readonly", (store) => store.getAll())).sort((a, b) => b.updated - a.updated);
  renderSessions();
  renderChat();
  $("data-status").textContent = "직접 쓴 설정으로 대화합니다";
  syncNow();
}
start();
