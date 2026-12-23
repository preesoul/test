// Pictures: a character's portrait, and images made for a chat. They are kept
// in this browser apart from the chats (IndexedDB "barp-free-pics"), each under
// the hash of its bytes, and a chat names the ones it uses by that id.

const DB = "barp-free-pics";
const ID = /^[0-9a-f]{64}$/;
/** A portrait as it is kept: three wide to four high. */
export const PORTRAIT = { w: 768, h: 1024 };
export const isPictureId = (x) => typeof x === "string" && ID.test(x);

const db = new Promise((resolve, reject) => {
  const open = indexedDB.open(DB, 1);
  open.onupgradeneeded = () => open.result.createObjectStore("pictures", { keyPath: "id" });
  open.onsuccess = () => resolve(open.result);
  open.onerror = () => reject(open.error);
});
const tx = async (mode, run) => {
  const store = (await db).transaction("pictures", mode).objectStore("pictures");
  return new Promise((resolve, reject) => {
    const req = run(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
};

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
/** Only pictures a browser draws without running anything: no SVG. */
const KINDS = ["image/jpeg", "image/png", "image/webp"];
export const kindOf = (type) => (KINDS.includes(type) ? type : "");

/** Keeps a picture and answers its id. The same bytes are kept once. */
export async function keepPicture(blob) {
  const type = kindOf(blob.type);
  if (!type) throw new Error("JPEG, PNG, WebP 그림만 쓸 수 있습니다.");
  const bytes = await blob.arrayBuffer();
  const id = hex(await crypto.subtle.digest("SHA-256", bytes));
  recent.set(id, Date.now());
  await tx("readwrite", (store) => store.put({ id, type, bytes, made: Date.now() }));
  return id;
}
// Pictures kept a moment ago: a chat may be about to name them.
const recent = new Map();
export const isRecent = (id) => Date.now() - (recent.get(id) || 0) < 120000;
/** When a picture was kept, whichever tab kept it; 0 when it is not here. */
export async function keptAt(id) {
  if (!isPictureId(id)) return 0;
  const row = await tx("readonly", (store) => store.get(id));
  return Number(row?.made) || 0;
}
/** A kept picture as {type, bytes: ArrayBuffer}, or null. */
export async function pictureBytes(id) {
  if (!isPictureId(id)) return null;
  const row = await tx("readonly", (store) => store.get(id));
  return row && kindOf(row.type) ? { type: row.type, bytes: row.bytes } : null;
}
export const hasPicture = async (id) => isPictureId(id) && (await tx("readonly", (store) => store.count(id))) > 0;
export const pictureIds = () => tx("readonly", (store) => store.getAllKeys());

const urls = new Map();
/** An address the page can show a kept picture at, or "" when it is not here. */
export async function pictureUrl(id) {
  if (urls.has(id)) return urls.get(id);
  const row = await pictureBytes(id);
  if (!row) return "";
  const url = URL.createObjectURL(new Blob([row.bytes], { type: row.type }));
  urls.set(id, url);
  return url;
}
export async function dropPictures(ids) {
  for (const id of ids) {
    if (!isPictureId(id)) continue;
    await tx("readwrite", (store) => store.delete(id));
    if (urls.has(id)) URL.revokeObjectURL(urls.get(id));
    urls.delete(id);
  }
}

// --- reading and cutting --------------------------------------------------------

/** A picture file as something that can be drawn: {image, w, h}. */
export async function load(blob) {
  if (!kindOf(blob.type)) throw new Error("JPEG, PNG, WebP 그림만 쓸 수 있습니다.");
  if (blob.size > 30 * 1024 * 1024) throw new Error("그림이 너무 큽니다 (30MB까지).");
  try {
    const image = await createImageBitmap(blob);
    return { image, w: image.width, h: image.height };
  } catch {
    throw new Error("그림을 읽지 못했습니다. 다른 파일로 해 보세요.");
  }
}

/**
 * How a picture sits behind a frame. `zoom` 1 is the smallest size that still
 * covers the frame; `x` and `y` (0…1) say where in the room left over the frame
 * looks: 0.5 is the middle. Answers the part of the picture that shows, in its
 * own pixels: {sx, sy, sw, sh}.
 */
export function shown({ w, h }, frame, { zoom = 1, x = 0.5, y = 0.5 } = {}) {
  const cover = Math.max(frame.w / w, frame.h / h) * Math.min(Math.max(zoom, 1), 8);
  const sw = frame.w / cover;
  const sh = frame.h / cover;
  const clamp = (v) => Math.min(Math.max(Number(v) || 0, 0), 1);
  return { sx: (w - sw) * clamp(x), sy: (h - sh) * clamp(y), sw, sh };
}

/** The framed part of a picture, as a JPEG of the frame's size. */
export async function cut(loaded, frame, place) {
  const { sx, sy, sw, sh } = shown(loaded, frame, place);
  const canvas = document.createElement("canvas");
  canvas.width = frame.w;
  canvas.height = frame.h;
  const pen = canvas.getContext("2d");
  // A picture with see-through parts gets a plain ground, as JPEG has none.
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, frame.w, frame.h);
  pen.imageSmoothingQuality = "high";
  pen.drawImage(loaded.image, sx, sy, sw, sh, 0, 0, frame.w, frame.h);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  if (!blob) throw new Error("그림을 자르지 못했습니다.");
  return blob;
}

/** A picture made smaller for keeping in a chat: a JPEG, its longer side at most `max`. */
export async function shrink(blob, max = 1536) {
  const loaded = await load(blob);
  const scale = Math.min(1, max / Math.max(loaded.w, loaded.h));
  return cut(loaded, { w: Math.max(1, Math.round(loaded.w * scale)), h: Math.max(1, Math.round(loaded.h * scale)) });
}

const b64 = (bytes) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
/** A kept picture as base64, for sending or for a file: {type, data}, or null. */
export async function pictureBase64(id) {
  const row = await pictureBytes(id);
  return row ? { type: row.type, data: b64(new Uint8Array(row.bytes)) } : null;
}
/** A picture out of base64, kept. Answers its id, or "" when it is no picture this page takes. */
export async function keepBase64(type, data) {
  if (!kindOf(type) || typeof data !== "string" || !data) return "";
  let raw;
  try {
    raw = atob(data.replace(/\s+/g, ""));
  } catch {
    return "";
  }
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return keepPicture(new Blob([bytes], { type }));
}
