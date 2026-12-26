// Character cards: a .charx file (a zip with card.json, its pictures, and the
// module.risum RisuAI adds) read in the browser and kept here, so that a chat can
// be started from it and show its pictures. Nothing of a card is sent anywhere by
// this file (js/cardsync.js does that, sealed, where the user keeps devices in step),
// and nothing in a card is run: it is read as text, numbers and pictures.
//
// Kept in IndexedDB "barp-free-cards", apart from the chats: "cards" holds what a
// card says, "files" its pictures under [card, number]. A chat names its card by
// id, which is made from the file's own table of contents, so the same file opened
// on another device is the same card there.

const DB = "barp-free-cards";
const ID = /^[0-9a-f]{64}$/;
export const isCardId = (x) => typeof x === "string" && ID.test(x);

export const LIMIT = { files: 100000, text: 20 * 1024 * 1024, picture: 30 * 1024 * 1024, all: 1024 * 1024 * 1024 };

/** The number the card's own icon is kept under, beside its pictures. */
export const ICON = 999999;

/** What is wrong with a file, in words for the user. */
export class CardError extends Error {}

// --- the store -----------------------------------------------------------------

let opened = null;
const db = () =>
  (opened ??= new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => {
      open.result.createObjectStore("cards", { keyPath: "id" });
      open.result.createObjectStore("files");
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => {
      opened = null;
      reject(open.error);
    };
  }));
/** Runs `work` on a store and resolves once the whole transaction is on disk. */
const tx = async (name, mode, work) => {
  const t = (await db()).transaction(name, mode);
  return new Promise((resolve, reject) => {
    const req = work(t.objectStore(name));
    t.oncomplete = () => resolve(req?.result);
    t.onabort = t.onerror = () => reject(t.error || new Error("저장하지 못했습니다."));
  });
};
const filesOf = (id) => IDBKeyRange.bound([id, 0], [id, Infinity]);

/** The cards kept here, the latest first: {id, name, count, size, made}. */
export async function listCards() {
  const all = await tx("cards", "readonly", (store) => store.getAll());
  return all.map((c) => ({ id: c.id, name: c.name, count: c.pictures.length, size: c.size, made: c.made })).sort((a, b) => b.made - a.made);
}
const known = new Map();
/** A kept card, or null. */
export async function getCard(id) {
  if (!isCardId(id)) return null;
  if (!known.has(id)) {
    const card = await tx("cards", "readonly", (store) => store.get(id));
    if (!card) return null;
    known.set(id, card);
  }
  return known.get(id);
}
/** The card if it has been read already: what is drawn at once asks here. */
export const cardNow = (id) => known.get(id) || null;

const urls = new Map();
const urlKey = (id, n) => `${id}/${n}`;
export const pictureUrlNow = (id, n) => urls.get(urlKey(id, n)) || "";
/** An address the page can show picture `n` of a card at, or "" when it is not here. */
export async function pictureUrl(id, n) {
  const key = urlKey(id, n);
  if (urls.has(key)) return urls.get(key);
  const row = await tx("files", "readonly", (store) => store.get([id, n]));
  if (!row) return "";
  // Asked for twice at once: the first address stands.
  if (!urls.has(key)) urls.set(key, URL.createObjectURL(new Blob([row.bytes], { type: row.type })));
  return urls.get(key);
}

/** The width over the height of a picture, from the head of its file. 0 where that does not say. */
export function shapeOf(b, type) {
  const v = new DataView(b.buffer || b, b.byteOffset || 0, b.byteLength);
  const u = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  const over = (w, h) => (w > 0 && h > 0 ? w / h : 0);
  try {
    if (type === "image/png") return over(v.getUint32(16), v.getUint32(20));
    if (type === "image/gif") return over(v.getUint16(6, true), v.getUint16(8, true));
    if (type === "image/webp") {
      const kind = String.fromCharCode(...u.subarray(12, 16));
      if (kind === "VP8X") return over(1 + (v.getUint32(24, true) & 0xffffff), 1 + (v.getUint32(26, true) >>> 8));
      if (kind === "VP8L") return over(1 + (v.getUint32(21, true) & 0x3fff), 1 + ((v.getUint32(21, true) >>> 14) & 0x3fff));
      if (kind === "VP8 ") return over(v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff);
    }
    if (type === "image/jpeg")
      for (let p = 2; p + 9 < u.length; ) {
        if (u[p] !== 0xff) return 0;
        const kind = u[p + 1];
        if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) return over(v.getUint16(p + 7), v.getUint16(p + 5));
        p += kind === 0xff ? 1 : 2 + v.getUint16(p + 2);
      }
    if (type === "image/avif")
      for (let p = 0; p + 16 < Math.min(u.length, 4096); p++) if (u[p] === 0x69 && u[p + 1] === 0x73 && u[p + 2] === 0x70 && u[p + 3] === 0x65) return over(v.getUint32(p + 8), v.getUint32(p + 12));
  } catch {
    // A file cut short says nothing.
  }
  return 0;
}
/** Measures those of a card's pictures in `list` that have not been, and notes it with the card. Answers whether anything is new. */
export async function measure(card, list) {
  const shapes = { ...card.shapes };
  const left = list.filter((n) => !(n in shapes)).slice(0, 1500);
  const icon = card.icon === undefined;
  if (!left.length && !icon) return false;
  for (const n of left) {
    const row = await pictureRow(card.id, n);
    shapes[n] = row ? Math.round(shapeOf(row.bytes, row.type) * 100) / 100 : 0;
  }
  if (known.get(card.id) !== card) return false;
  card.shapes = shapes;
  card.icon = !!(await pictureRow(card.id, ICON));
  await tx("cards", "readwrite", (store) => store.put(card)).catch(() => {});
  return true;
}

/** The card's own icon as a picture file, or null when it has none. */
export async function cardIcon(id) {
  const row = await tx("files", "readonly", (store) => store.get([id, ICON]));
  return row ? new Blob([row.bytes], { type: row.type }) : null;
}

export async function dropCard(id) {
  if (!isCardId(id)) return;
  await tx("files", "readwrite", (store) => store.delete(filesOf(id)));
  await tx("cards", "readwrite", (store) => store.delete(id));
  known.delete(id);
  for (const [key, url] of urls) {
    if (!key.startsWith(`${id}/`)) continue;
    URL.revokeObjectURL(url);
    urls.delete(key);
  }
}

// --- a card that comes from another device ---------------------------------------
// Its pictures are put down as they come, and the card itself last, as with a file.

export const pictureRow = (id, n) => tx("files", "readonly", (store) => store.get([id, n]));
export const rowsHere = async (id) => new Set((await tx("files", "readonly", (store) => store.getAllKeys(filesOf(id)))).map(([, n]) => n));
export const keepRows = (id, rows) => tx("files", "readwrite", (store) => rows.map(([n, row]) => store.put(row, [id, n])).at(-1));
/** Takes away pictures whose card never came whole. A card that is here keeps its own. */
export async function dropRows(id) {
  const t = (await db()).transaction(["cards", "files"], "readwrite");
  return new Promise((resolve, reject) => {
    const has = t.objectStore("cards").getKey(id);
    has.onsuccess = () => has.result === undefined && t.objectStore("files").delete(filesOf(id));
    t.oncomplete = () => resolve();
    t.onabort = t.onerror = () => reject(t.error || new Error("지우지 못했습니다."));
  });
}
/** Lists a card, but only with exactly `count` files of it here: a listed card has all its pictures. Answers whether it did. */
export async function listCard(card, count) {
  const t = (await db()).transaction(["cards", "files"], "readwrite");
  return new Promise((resolve, reject) => {
    let whole = false;
    const n = t.objectStore("files").count(filesOf(card.id));
    n.onsuccess = () => {
      whole = n.result === count;
      if (whole) t.objectStore("cards").put(card);
    };
    t.oncomplete = () => resolve(whole);
    t.onabort = t.onerror = () => reject(t.error || new Error("저장하지 못했습니다."));
  });
}
/** A card as another device sent it, held to the shape this page gives one. Null when it is not that. */
export function cleanCard(raw, id) {
  if (!isObject(raw) || raw.id !== id || !Array.isArray(raw.pictures) || raw.pictures.length > LIMIT.files) return null;
  const words = (x, max) => (typeof x === "string" ? x.slice(0, max) : "");
  const number = (x) => (Number.isFinite(x) && x >= 0 ? x : 0);
  const card = { id, name: words(raw.name, 80) || "이름 없는 카드", nickname: words(raw.nickname, 80) };
  for (const k of ["description", "personality", "scenario", "examples", "system", "after", "depth"]) card[k] = words(raw[k], 200000);
  card.greetings = (Array.isArray(raw.greetings) ? raw.greetings : []).map((g) => words(g, 60000)).filter(Boolean).slice(0, 50);
  card.lore = (Array.isArray(raw.lore) ? raw.lore : [])
    .filter((e) => isObject(e) && typeof e.text === "string" && e.text)
    .slice(0, 400)
    .map((e) => ({ title: words(e.title, 60), text: words(e.text, 20000), ...(typeof e.keys === "string" ? { keys: words(e.keys, 1000) } : {}), ...(e.idle === true ? { idle: true } : {}), ...(e.off === true ? { off: true } : {}) }));
  card.scan = Math.min(Math.max(Math.round(Number(raw.scan)) || 5, 1), 50);
  card.scripts = (Array.isArray(raw.scripts) ? raw.scripts : []).slice(0, 100).filter((s) => {
    if (!isObject(s) || typeof s.in !== "string" || !s.in || s.in.length > 5000 || typeof s.out !== "string" || s.out.length > 200000 || typeof s.flags !== "string") return false;
    try {
      return !!new RegExp(s.in, s.flags);
    } catch {
      return false;
    }
  }).map((s) => ({ about: words(s.about, 60), in: s.in, out: s.out, flags: s.flags, order: Number(s.order) || 0 }));
  if (isObject(raw.vars)) card.vars = Object.fromEntries(Object.entries(raw.vars).filter(([k, v]) => k !== "__proto__" && typeof v === "string").slice(0, 1000).map(([k, v]) => [k.slice(0, 200), v.slice(0, 5000)]));
  card.unused = { scripts: number(raw.unused?.scripts), triggers: number(raw.unused?.triggers), assets: number(raw.unused?.assets) };
  card.pictures = raw.pictures.map((n) => words(n, 200).replace(/[\u0000-\u001f"<>\uE000-\uF8FF]/g, ""));
  card.size = number(raw.size);
  card.made = Date.now();
  return card;
}

// --- the zip -------------------------------------------------------------------

const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());
const viewOf = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
const NOT_A_CARD = "charx 파일이 아니거나 깨진 파일입니다.";

/**
 * The files in a zip, read from its table of contents at the end: a Map of name → where it is.
 * Only what is asked for is read later, so a large card is never in memory whole.
 */
export async function openZip(file) {
  const tail = await bytesOf(file.slice(Math.max(0, file.size - 65557)));
  const tv = viewOf(tail);
  let at = tail.length - 22;
  while (at >= 0 && tv.getUint32(at, true) !== 0x06054b50) at--;
  if (at < 0) throw new CardError(NOT_A_CARD);
  const count = tv.getUint16(at + 10, true);
  const size = tv.getUint32(at + 12, true);
  const offset = tv.getUint32(at + 16, true);
  if (count === 0xffff || size === 0xffffffff || offset === 0xffffffff) throw new CardError("너무 큰 형식(ZIP64)의 파일이라 읽지 못합니다.");
  if (count > LIMIT.files) throw new CardError("파일 안의 항목이 너무 많습니다.");
  // Something may stand before the zip (a card inside a picture): everything is that much further on.
  const lead = file.size - tail.length + at - size - offset;
  if (lead < 0) throw new CardError(NOT_A_CARD);
  const table = await bytesOf(file.slice(lead + offset, lead + offset + size));
  const v = viewOf(table);
  const names = new TextDecoder();
  const entries = new Map();
  for (let i = 0, p = 0; i < count; i++) {
    if (p + 46 > table.length || v.getUint32(p, true) !== 0x02014b50) throw new CardError(NOT_A_CARD);
    const long = v.getUint16(p + 28, true);
    const name = names.decode(table.subarray(p + 46, p + 46 + long));
    entries.set(name, {
      locked: (v.getUint16(p + 8, true) & 1) === 1,
      method: v.getUint16(p + 10, true),
      packed: v.getUint32(p + 20, true),
      size: v.getUint32(p + 24, true),
      at: lead + v.getUint32(p + 42, true),
    });
    p += 46 + long + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return { file, entries, id: hex(await crypto.subtle.digest("SHA-256", table)) };
}

/** One file out of a zip, opened. More than `max` bytes of it are refused, whatever the zip says of its size. */
export async function readEntry(zip, name, max) {
  const e = zip.entries.get(name);
  if (!e) return null;
  if (e.locked) throw new CardError("암호가 걸린 파일은 읽지 못합니다.");
  if (e.size > max || e.packed > max) throw new CardError(`파일 안의 항목이 너무 큽니다 (${name.slice(0, 80)}).`);
  const head = await bytesOf(zip.file.slice(e.at, e.at + 30));
  if (head.length < 30 || viewOf(head).getUint32(0, true) !== 0x04034b50) throw new CardError(NOT_A_CARD);
  const from = e.at + 30 + viewOf(head).getUint16(26, true) + viewOf(head).getUint16(28, true);
  const packed = zip.file.slice(from, from + e.packed);
  if (e.method === 0) return bytesOf(packed);
  if (e.method !== 8) throw new CardError("지원하지 않는 방식으로 압축된 파일입니다.");
  if (typeof DecompressionStream !== "function") throw new CardError("이 브라우저는 charx를 풀지 못합니다. 브라우저를 최신으로 올려 주세요.");
  const reader = new Blob([await packed.arrayBuffer()]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const out = new Uint8Array(e.size);
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (n + value.length > out.length) throw new CardError(NOT_A_CARD);
      out.set(value, n);
      n += value.length;
    }
  } catch (err) {
    reader.cancel().catch(() => {});
    throw err instanceof CardError ? err : new CardError(NOT_A_CARD);
  }
  if (n !== out.length) throw new CardError(NOT_A_CARD);
  return out;
}

/** What kind of picture these bytes are, by the bytes themselves. Only kinds that hold no script: no SVG. */
export function pictureKind(b) {
  const at = (i, text) => [...text].every((ch, k) => b[i + k] === ch.charCodeAt(0));
  if (b[0] === 0x89 && at(1, "PNG")) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (at(0, "RIFF") && at(8, "WEBP")) return "image/webp";
  if (at(0, "GIF8")) return "image/gif";
  if (at(4, "ftypavif") || at(4, "ftypavis")) return "image/avif";
  return "";
}

// --- what the card says ----------------------------------------------------------

const isObject = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const text = (x, max = 200000) => (typeof x === "string" ? x.replace(/\r\n?/g, "\n").trim().slice(0, max) : "");

// module.risum: 0x6f, a version, a length, then JSON with every byte swapped for another by one fixed
// table (RisuAI's "rpack"). This is the table that swaps them back.
const RPACK =
  "LPeEi8ll+7afrrMDLQFpdB/ko+zuXDQhk0oPauJiAp4inP08/HHHxq1ZZwVwbYpEEvokhl+v0XpHzv5QY91RBm8Y4FKoCZ1Wc0y4U2zDoA4Zzz4NfgcyaEbqSPmZLqukSSBeVTU4" +
  "DLzTsVgWeSgKGuHyzcQ526K6YHJ2fZXvf8jA3jeUv7UUgZIlRazn9WanKzZawRPjSzrojYMbfCewmkLrh6rcVI54JtJXKdS3+C+PiXXwQXfCHv/YFRHlBJcX8zHQmwDXyrRPKjvZ" +
  "smvaXaE/MGG9kT1O5t++TYKMHSMQmGT0hTN7kEO7qYjx1qUc9sxuuVsLlu3V6cXLCKaAQA==";
/** The module in a card's module.risum, or null when it is not one. */
export function readModule(bytes) {
  try {
    if (!bytes || bytes[0] !== 0x6f || bytes[1] !== 0) return null;
    const size = viewOf(bytes).getUint32(2, true);
    if (6 + size > bytes.length) return null;
    const back = Uint8Array.from(atob(RPACK), (ch) => ch.charCodeAt(0));
    const main = JSON.parse(new TextDecoder().decode(bytes.subarray(6, 6 + size).map((b) => back[b])));
    return main?.type === "risuModule" && isObject(main.module) ? main.module : null;
  } catch {
    return null;
  }
}

/**
 * The card's display scripts as this page can run them: a pattern, and what is shown in its place.
 * Those that rewrite what is sent or stored, and the forms made for RisuAI's own screen, are left out and counted.
 */
function readScripts(list) {
  const scripts = [];
  let skipped = 0;
  for (const one of (Array.isArray(list) ? list : []).slice(0, 100)) {
    if (!isObject(one) || typeof one.in !== "string" || !one.in || typeof one.out !== "string") continue;
    let flags = one.ableFlag ? String(one.flag || "g") : "g";
    let order = 0;
    let odd = false;
    flags = flags.replace(/<(.+?)>/g, (m, inside) => {
      for (const act of inside.split(",").map((a) => a.trim())) {
        if (act.startsWith("order ")) order = parseInt(act.slice(6), 10) || 0;
        else if (act !== "no_end_nl") odd = true;
      }
      return "";
    });
    flags = [...new Set(flags.replace(/[^gimsuv]/g, ""))].join("") || "u";
    // One that puts a picture in place of a tag is used whatever else it asks for, so that the tag does not stand bare.
    const pictures = /\{\{\s*(?:img|image|asset|emotion|raw|path)::/i.test(one.out) && !/\{\{/.test(one.in);
    let good = (one.type === "editdisplay" || (one.type === "editoutput" && pictures)) && (!odd || pictures) && !/^\s*@@/.test(one.out) && one.in.length <= 5000 && one.out.length <= 200000;
    try {
      if (good) new RegExp(one.in, flags);
    } catch {
      good = false;
    }
    if (good) scripts.push({ about: text(one.comment, 60), in: one.in, out: one.out, flags, order });
    else skipped++;
  }
  return { scripts: scripts.map((s, i) => [s, i]).sort(([a, i], [b, j]) => b.order - a.order || i - j).map(([s]) => s), skipped };
}

/**
 * The card's lorebook as this page keeps lore: {title, text, keys?, off?}. An entry that is always on carries no
 * keys, as here an entry without keys is always read. One that is neither always on nor has a key never comes up
 * in RisuAI: it is kept switched off, for the user to see.
 */
function readLore(book) {
  const list = (isObject(book) && Array.isArray(book.entries) ? book.entries : []).filter(isObject);
  const words = (x) => (Array.isArray(x) ? x : []).filter((k) => typeof k === "string").map((k) => k.replace(/[,\n]|&&/g, " ").trim()).filter(Boolean).join(", ");
  return list
    .map((e, i) => ({ e, order: Number.isFinite(e.insertion_order) ? e.insertion_order : 100, i }))
    .sort((a, b) => a.order - b.order || a.i - b.i)
    .map(({ e }) => {
      if (e.mode === "folder" || (Array.isArray(e.keys) && String(e.keys[0] ?? "").startsWith("\uf000folder:"))) return null;
      // Lines at the head that begin with @@ are orders to the program that places the entry.
      const orders = /^(?:\s*@@[^\n]*(?:\n|$))+/.exec(String(e.content ?? ""))?.[0] || "";
      const said = text(String(e.content ?? "").slice(orders.length), 20000);
      if (!said) return null;
      const always = e.constant === true || /@@activate\s*(\n|$)/.test(orders);
      const keys = words(e.keys);
      const also = e.selective === true ? words(e.secondary_keys) : "";
      const out = { title: text(e.name || e.comment, 60), text: said };
      // A pattern in place of a word cannot be matched here, so its entry is always read.
      if (!always && keys && e.use_regex !== true) out.keys = (also ? `${keys} && ${also}` : keys).slice(0, 1000);
      // Never read in RisuAI either, for want of a keyword: said so where it is offered.
      if (!always && !keys) out.idle = true;
      if (e.enabled === false || (!always && !keys) || /@@dont_activate\s*(\n|$)/.test(orders)) out.off = true;
      return out;
    })
    .filter(Boolean)
    .slice(0, 400);
}

/** "name=value" lines as an object. */
function varsOf(lines) {
  const vars = {};
  for (const line of text(lines, 50000).split("\n").slice(0, 1000)) {
    const at = line.indexOf("=");
    const name = line.slice(0, at).trim();
    if (at > 0 && name !== "__proto__") vars[name] = line.slice(at + 1).trim();
  }
  return vars;
}
const NAMED_KINDS = /\.(webp|png|jpe?g|gif|avif)$/i;
/** A picture's name as it is written in a chat: without the file ending some cards put on it. */
export const plainName = (name) => String(name).replace(NAMED_KINDS, "");

/** Everything of the card but the bytes of its pictures. */
function readCard(raw, module, zip) {
  const data = isObject(raw?.data) ? raw.data : null;
  if (!data || typeof data.name !== "string") throw new CardError("카드 내용(card.json)을 알아볼 수 없습니다.");
  const ext = isObject(data.extensions) ? data.extensions : {};
  const risu = isObject(ext.risuai) ? ext.risuai : {};
  const { scripts, skipped } = readScripts(module?.regex ?? risu.customScripts);
  const pictures = [];
  let icon = "";
  let other = 0;
  for (const a of Array.isArray(data.assets) ? data.assets : []) {
    const path = typeof a?.uri === "string" && /^embeded:\/\//.test(a.uri) ? a.uri.slice(10) : "";
    if (!path || !zip.entries.has(path)) {
      if (isObject(a) && a.uri !== "ccdefault:") other++;
      continue;
    }
    if (a.type === "icon") {
      if (!icon || a.name === "main") icon = path;
      continue;
    }
    const name = text(a.name, 200).replace(/[\u0000-\u001f"<>\uE000-\uF8FF]/g, "");
    if (name) pictures.push({ name, path });
  }
  // What the card's variables hold when a chat begins: its conditions go by them (js/cardclean.js).
  const vars = varsOf(risu.defaultVariables);
  const triggers = (Array.isArray(module?.trigger) ? module.trigger : []).filter((t) => (Array.isArray(t?.effect) ? t.effect : []).some((e) => e?.type !== "v2Header")).length;
  const greetings = [data.first_mes, ...(Array.isArray(data.alternate_greetings) ? data.alternate_greetings : [])].map((g) => text(g, 60000)).filter(Boolean).slice(0, 50);
  return {
    card: {
      id: zip.id,
      name: text(data.name, 80) || "이름 없는 카드",
      nickname: text(data.nickname, 80),
      description: text(data.description),
      personality: text(data.personality),
      scenario: text(data.scenario),
      examples: text(data.mes_example),
      system: text(data.system_prompt),
      after: text(data.post_history_instructions),
      depth: text(ext.depth_prompt?.prompt),
      greetings,
      lore: readLore(data.character_book),
      scan: Math.min(Math.max(Math.round(Number(data.character_book?.scan_depth)) || 5, 1), 50),
      scripts,
      vars,
      // What the card has that this page does not run.
      unused: { scripts: skipped, triggers, assets: other },
    },
    pictures,
    icon,
  };
}

/** What this page gave a chat before js/cardclean.js: the names alone filled in. A chat begun then is known by it. */
export function fillIn(words, { char, user }) {
  return String(words || "")
    .replace(/\{\{\s*char\s*\}\}|<char>|<bot>/gi, () => char)
    .replace(/\{\{\s*user\s*\}\}|<user>/gi, () => user)
    .replace(/\{\{\s*original\s*\}\}/gi, "")
    .replace(/\{\{\/\/[^{}]*\}\}|\{\{\s*comment\s*:[^{}]*\}\}/gi, "");
}

/** The card as the setup of a chat: the text the user sees in the setup box, and can rewrite there. */
export function setupOf(card) {
  const part = (title, words) => (words ? `## ${title}\n${words}` : "");
  return [
    card.description,
    part("Personality", card.personality),
    part("Scenario", card.scenario),
    part("Example dialogue", card.examples),
    part("How it is played", [card.system, card.depth, card.after].filter(Boolean).join("\n\n")),
  ]
    .filter(Boolean)
    .join("\n\n")
    .trim();
}

/**
 * Reads a card file and keeps it here. `progress` is told how far it is.
 * Answers {card, had: whether this very card was here already}.
 */
export async function takeCard(file, progress = () => {}) {
  if (!(file instanceof Blob) || file.size < 22) throw new CardError(NOT_A_CARD);
  progress("파일을 여는 중…");
  const zip = await openZip(file);
  if (!zip.entries.has("card.json")) throw new CardError("이 파일 안에는 카드(card.json)가 없습니다. charx 파일을 골라 주세요.");
  let raw;
  try {
    raw = JSON.parse(new TextDecoder().decode(await readEntry(zip, "card.json", LIMIT.text)));
  } catch (err) {
    if (err instanceof CardError) throw err;
    throw new CardError("카드 내용(card.json)을 알아볼 수 없습니다.");
  }
  const module = readModule(zip.entries.has("module.risum") ? await readEntry(zip, "module.risum", LIMIT.picture).catch(() => null) : null);
  const { card, pictures, icon } = readCard(raw, module, zip);
  const old = await getCard(card.id);
  const had = !!old;
  // The same file again: its pictures are here, and its words are read anew, as this page may read more of them now.
  if (had) {
    const now = { ...card, unused: { ...card.unused, assets: old.unused?.assets ?? card.unused.assets }, pictures: old.pictures, size: old.size, made: old.made };
    await tx("cards", "readwrite", (store) => store.put(now));
    known.set(card.id, now);
  }
  if (!had) await keepPictures(zip, card, pictures, icon, progress);
  return { card: await getCard(card.id), had };
}

async function keepPictures(zip, card, pictures, icon, progress) {
  const kept = [];
  let size = 0;
  let batch = [];
  const flush = async () => {
    const now = batch;
    batch = [];
    if (now.length) await tx("files", "readwrite", (store) => now.map(([n, row]) => store.put(row, [card.id, n])).at(-1));
  };
  try {
    // What an earlier try that broke off may have left.
    await tx("files", "readwrite", (store) => store.delete(filesOf(card.id)));
    let held = 0;
    for (const [i, { name, path }] of pictures.entries()) {
      if (i % 10 === 0) progress(`그림을 저장하는 중… ${i} / ${pictures.length}`);
      const bytes = await readEntry(zip, path, LIMIT.picture);
      const type = pictureKind(bytes);
      if (!type) {
        card.unused.assets++;
        continue;
      }
      size += bytes.length;
      if (size > LIMIT.all) throw new CardError("그림이 너무 많아 이 브라우저에 담을 수 없습니다.");
      batch.push([kept.length, { type, bytes: bytes.buffer }]);
      kept.push(name);
      held += bytes.length;
      if (batch.length >= 24 || held > 8 * 1024 * 1024) {
        await flush();
        held = 0;
      }
    }
    await flush();
    const face = icon ? await readEntry(zip, icon, LIMIT.picture).catch(() => null) : null;
    const faced = !!face && !!pictureKind(face);
    if (faced) await tx("files", "readwrite", (store) => store.put({ type: pictureKind(face), bytes: face.buffer }, [card.id, ICON]));
    // The card itself last: a card that is listed has all its pictures.
    if (!(await listCard({ ...card, pictures: kept, size, made: Date.now() }, kept.length + (faced ? 1 : 0)))) throw new CardError("카드의 그림을 다 담지 못했습니다. 한 번 더 불러와 주세요.");
  } catch (err) {
    await tx("files", "readwrite", (store) => store.delete(filesOf(card.id))).catch(() => {});
    if (err?.name === "QuotaExceededError") throw new CardError("이 기기의 브라우저에 남은 저장 공간이 모자라 카드를 담지 못했습니다.");
    throw err;
  }
}
