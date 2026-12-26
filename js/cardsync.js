// Character cards kept in step between the user's devices, in the same private
// repository as the chats and sealed with the same key (js/sync.js).
//
// A card has hundreds of pictures. They are laid end to end and sent in parts of
// PART bytes, so that a card is a dozen or so files there and one that breaks off
// goes on from the part it had come to:
//
//   cards/<card id>/<base>-000.bin …   the pictures, in parts
//   cards/<card id>/<base>.bin         what the card says, and where each picture lies in the parts
//
// The last is sent once every part is there, so a card that has it is whole. <base>
// names the passphrase in force (the version of key.bin) and how the pictures are laid
// out: parts made otherwise have other names, and are never taken for these.

import * as charx from "./charx.js?v=b9b7e35f5c";
import { SyncError, sealBytes, unsealBytes } from "./sync.js?v=b9b7e35f5c";

const PART = 2 * 1024 * 1024;
const enc = new TextEncoder();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
const partName = (base, i) => `${base}-${String(i).padStart(3, "0")}.bin`;
/** The whole card's file under this passphrase, among the files of its folder. */
const wholeIn = (files, epoch) => [...files.keys()].find((name) => new RegExp(`^${epoch}-[0-9a-f]{12}\\.bin$`).test(name)) || "";

/** A transfer over the network, given up on when it stands still for minutes. */
async function patient(work) {
  const signal = typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(240000) : undefined;
  try {
    return await work(signal);
  } catch (err) {
    if (signal?.aborted) throw new SyncError("GitHub에 연결하지 못했습니다. 네트워크를 확인해 주세요.", "net");
    throw err;
  }
}

/** Writes a file that is not there yet. Another device may be writing at the same moment, or have just written this very file. */
async function put(hub, dir, name, bytes) {
  for (let tries = 0; ; tries++) {
    try {
      return await patient((signal) => hub.write(`${dir}/${name}`, bytes, undefined, signal));
    } catch (err) {
      if (err?.kind !== "conflict" || tries >= 5) throw err;
      if ((await hub.list(dir)).has(name)) return "";
      await wait(400 * (tries + 1) * (0.5 + Math.random()));
    }
  }
}

/**
 * Sends a card that is on this device, where it is not in the repository whole already.
 * `go` is awaited before each part and throws to stop. Answers whether anything was sent.
 */
export async function sendCard({ hub, key, epoch, id, go, step }) {
  const card = await charx.getCard(id);
  if (!card) return false;
  const dir = `cards/${id}`;
  const there = await hub.list(dir);
  if (wholeIn(there, epoch)) return false;
  // Where each picture lies: [number, kind, length], in the order they are laid.
  const files = [];
  for (const n of [...(await charx.rowsHere(id))].sort((a, b) => a - b)) {
    const row = await charx.pictureRow(id, n);
    if (!row) throw new SyncError("카드가 이 기기에서 지워졌습니다.", "gone");
    files.push([n, row.type, row.bytes.byteLength]);
  }
  const base = `${epoch}-${hex(await crypto.subtle.digest("SHA-256", enc.encode(JSON.stringify([PART, files])))).slice(0, 12)}`;
  const all = files.reduce((sum, f) => sum + f[2], 0);
  const parts = Math.ceil(all / PART);
  for (let i = 0; i < parts; i++) {
    step(i, parts);
    if (there.has(partName(base, i))) continue;
    await go();
    const from = i * PART;
    const part = new Uint8Array(Math.min(PART, all - from));
    let at = 0;
    for (const [n, , size] of files) {
      const a = Math.max(at, from);
      const b = Math.min(at + size, from + part.length);
      if (a < b) {
        const row = await charx.pictureRow(id, n);
        if (row?.bytes.byteLength !== size) throw new SyncError("카드가 이 기기에서 지워졌습니다.", "gone");
        part.set(new Uint8Array(row.bytes, a - at, b - a), a - from);
      }
      at += size;
      if (at >= from + part.length) break;
    }
    const name = partName(base, i);
    await put(hub, dir, name, await sealBytes(key, part, `${dir}/${name}`));
  }
  await go();
  const name = `${base}.bin`;
  await put(hub, dir, name, await sealBytes(key, enc.encode(JSON.stringify({ card, part: PART, files })), `${dir}/${name}`));
  return true;
}

const bad = () => new SyncError("저장소에 있는 카드 파일을 읽을 수 없습니다.", "bad");

/**
 * Takes a card that is not on this device. `begun` is the base an earlier try had come part of the way with, and
 * `begin` is told the base of this one. Answers whether the card is here now; false when it is not there whole yet.
 */
export async function takeCard({ hub, key, epoch, id, go, step, begun, begin }) {
  const dir = `cards/${id}`;
  const name = wholeIn(await hub.list(dir), epoch);
  if (!name) return false;
  const read = async (file) => unsealBytes(key, await patient((signal) => hub.read(`${dir}/${file}`, signal)), `${dir}/${file}`);
  const base = name.replace(/\.bin$/, "");
  let said;
  try {
    said = JSON.parse(new TextDecoder().decode(await read(name)));
  } catch (err) {
    throw err instanceof SyntaxError ? bad() : err;
  }
  const card = charx.cleanCard(said?.card, id);
  const { part: size, files } = said || {};
  const seen = new Set();
  const fits =
    card &&
    Number.isInteger(size) && size > 0 && size <= charx.LIMIT.picture &&
    Array.isArray(files) &&
    files.every((f) => Array.isArray(f) && Number.isInteger(f[0]) && (f[0] === charx.ICON || (f[0] >= 0 && f[0] < card.pictures.length)) && !seen.has(f[0]) && seen.add(f[0]) && typeof f[1] === "string" && Number.isInteger(f[2]) && f[2] > 0 && f[2] <= charx.LIMIT.picture) &&
    card.pictures.every((_, n) => seen.has(n));
  const all = fits ? files.reduce((sum, f) => sum + f[2], 0) : 0;
  if (!fits || all > charx.LIMIT.all) throw bad();

  // What an earlier try brought is kept, where it was a try at this very card in this very layout.
  if (begun !== base) await charx.dropRows(id);
  begin(base);
  const have = await charx.rowsHere(id);
  const open = new Map();
  const parts = Math.ceil(all / size);
  for (let i = 0; i < parts; i++) {
    step(i, parts);
    const from = i * size;
    const until = Math.min(from + size, all);
    const here = [];
    let at = 0;
    for (const [n, type, long] of files) {
      if (!have.has(n) && at < until && at + long > from) here.push({ n, type, long, at });
      at += long;
    }
    if (!here.length) continue;
    await go();
    // The file was opened here in the meantime: nothing more to bring.
    if (await charx.getCard(id)) return true;
    const bytes = await read(partName(base, i));
    if (bytes.length !== until - from) throw bad();
    const rows = [];
    for (const { n, type, long, at: start } of here) {
      const one = open.get(n) || { bytes: new Uint8Array(long), got: 0 };
      const a = Math.max(start, from);
      const b = Math.min(start + long, until);
      one.bytes.set(bytes.subarray(a - from, b - from), a - start);
      one.got += b - a;
      open.set(n, one);
      if (one.got < long) continue;
      open.delete(n);
      // By the bytes themselves, as with a file: only kinds of picture that hold no script.
      if (charx.pictureKind(one.bytes) !== type) throw bad();
      rows.push([n, { type, bytes: one.bytes.buffer }]);
      have.add(n);
    }
    if (rows.length) await charx.keepRows(id, rows);
  }
  await go();
  if (await charx.getCard(id)) return true;
  if (!(await charx.listCard(card, files.length))) {
    await charx.dropRows(id);
    throw new SyncError("받은 카드의 그림이 모자랍니다. 다음에 다시 받습니다.", "other");
  }
  return !!(await charx.getCard(id));
}
