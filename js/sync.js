// Chats kept in step between the user's devices, through a private GitHub
// repository of their own. Nothing readable leaves the browser: each chat is
// encrypted here with a key made from the user's passphrase, and the repository
// holds only those sealed files.
//
//   key.bin            a sealed note, by which a wrong passphrase is told at once
//   chats/<id>.bin     one sealed chat
//   gone/<id>          a chat that was deleted on some device (an empty marker)
//   gone/card-<id>     a character card taken out of the repository, not to be sent again (an empty marker)
//   pics/<id>.bin      one sealed picture of a chat: a portrait, an illustration
//   cards/<id>/…       a character card a chat was started from, sealed in parts (js/cardsync.js)
//
// The token is the user's own, for that one repository, and is sent to GitHub alone.

const enc = new TextEncoder();
const dec = new TextDecoder();
const MAGIC = [0x54, 0x43, 0x31]; // "TC1"
const IV = 12;

export const DEFAULT_BASE = "https://api.github.com";
/** "owner/name", as GitHub writes a repository. A pasted address is taken too. */
export function repoIn(text) {
  const t = String(text ?? "")
    .trim()
    .replace(/^https?:\/\/github\.com\//i, "")
    .replace(/\.git$/i, "")
    .replace(/\/+$/, "");
  return /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9._-]{1,100}$/.test(t) ? t : "";
}

/** What went wrong, in words for the user. `kind`: "pass" | "token" | "repo" | "conflict" | "net" | "other". */
export class SyncError extends Error {
  constructor(message, kind = "other", status = 0) {
    super(message);
    this.kind = kind;
    this.status = status;
  }
}

// --- sealing -------------------------------------------------------------------

/** The key of a passphrase, for one repository. Slow on purpose; made once and kept by the caller. */
export async function keyFor(pass, repo) {
  const material = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: enc.encode(`test-chat-sync:${repo.toLowerCase()}`), iterations: 310000, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Other spellings a passphrase may have been typed in: without the blanks around it, and in the other Unicode form. */
export function passForms(pass) {
  const out = [];
  const bare = pass.normalize("NFC").trim();
  for (const p of [pass, pass.trim(), pass.normalize("NFC"), bare, pass.normalize("NFD").trim(), `${bare} `]) {
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}

/** A value as sealed bytes: a mark, a fresh nonce, then the ciphertext. */
export async function seal(key, value) {
  const iv = crypto.getRandomValues(new Uint8Array(IV));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(value))));
  const out = new Uint8Array(MAGIC.length + IV + body.length);
  out.set(MAGIC);
  out.set(iv, MAGIC.length);
  out.set(body, MAGIC.length + IV);
  return out;
}

/** The value in sealed bytes. Bytes that this key did not seal are refused: a wrong passphrase, or a file from elsewhere. */
export async function unseal(key, bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < MAGIC.length + IV + 16 || MAGIC.some((b, i) => bytes[i] !== b)) {
    throw new SyncError("저장소의 파일이 이 페이지가 올린 형식이 아닙니다.", "pass");
  }
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(MAGIC.length, MAGIC.length + IV) }, key, bytes.subarray(MAGIC.length + IV));
  } catch {
    throw new SyncError("암호가 저장소에 있는 대화와 맞지 않습니다. 저장소의 암호는 맨 처음 맞춘 기기에서 정해졌습니다. 그 기기의 설정에서 \"암호 보기\"로 글자를 확인해 똑같이 넣어 주세요. 처음 암호를 잘못 정했다면, 대화가 들어 있는 기기에서 새 암호를 넣고 \"이 암호로 다시 정하기\"를 누르면 됩니다.", "pass");
  }
  return JSON.parse(dec.decode(plain));
}

const MAGIC_BYTES = [0x54, 0x43, 0x32]; // "TC2"
/** Bytes sealed as they are, for what is large. `place` is where they are to lie: moved elsewhere, they do not open. */
export async function sealBytes(key, bytes, place) {
  const iv = crypto.getRandomValues(new Uint8Array(IV));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(place) }, key, bytes));
  const out = new Uint8Array(MAGIC_BYTES.length + IV + body.length);
  out.set(MAGIC_BYTES);
  out.set(iv, MAGIC_BYTES.length);
  out.set(body, MAGIC_BYTES.length + IV);
  return out;
}
export async function unsealBytes(key, bytes, place) {
  const from = MAGIC_BYTES.length + IV;
  if (bytes.length < from + 16 || MAGIC_BYTES.some((b, i) => bytes[i] !== b)) throw new SyncError("저장소에 있는 카드 파일을 읽을 수 없습니다.", "bad");
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(MAGIC_BYTES.length, from), additionalData: enc.encode(place) }, key, bytes.subarray(from)));
  } catch {
    throw new SyncError("저장소에 있는 카드 파일을 읽을 수 없습니다.", "bad");
  }
}

// --- the repository ------------------------------------------------------------

// GitHub refuses two changes made to a repository at once, so those of this page go one after another:
// a chat sent while a card is on its way waits for the part being sent, not for the card.
let changes = Promise.resolve();
const inTurn = (work) => {
  const done = changes.then(work);
  changes = done.catch(() => {});
  return done;
};

const b64 = (bytes) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const segments = (path) => path.split("/").map(encodeURIComponent).join("/");

/**
 * Whose token it is and which private repositories of theirs it can write to: {login, repos: ["owner/name", …]}.
 * A token made for one repository names that repository here, so the user need not type it.
 */
export async function reach({ base, token, signal }) {
  const root = (base || DEFAULT_BASE).replace(/\/+$/, "");
  const ask = async (path) => {
    let response;
    try {
      response = await fetch(root + path, { cache: "no-store", signal, headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" } });
    } catch (err) {
      if (signal?.aborted) throw err;
      throw new SyncError("GitHub에 연결하지 못했습니다. 네트워크를 확인해 주세요.", "net");
    }
    if (response.status === 401) throw new SyncError("GitHub 토큰이 거부됐습니다. 토큰을 끝까지 복사했는지, 기한이 지나지 않았는지 확인해 주세요.", "token", 401);
    if (!response.ok) throw new SyncError(`GitHub에 물어보지 못했습니다 (오류 ${response.status}).`, "other", response.status);
    return response.json().catch(() => null);
  };
  const user = await ask("/user");
  const list = await ask("/user/repos?affiliation=owner&visibility=private&sort=updated&per_page=100");
  return {
    login: typeof user?.login === "string" ? user.login.slice(0, 40) : "",
    repos: (Array.isArray(list) ? list : []).filter((r) => r && r.private === true && r.permissions?.push !== false && repoIn(r.full_name)).map((r) => repoIn(r.full_name)),
  };
}

/** The user's repository, as a place to keep files: check, list, read, write, remove. */
export function remote({ base, repo, token }) {
  const root = `${(base || DEFAULT_BASE).replace(/\/+$/, "")}/repos/${repo}`;
  const call = async (path, { method = "GET", body, raw = false, signal } = {}) => {
    let response;
    try {
      response = await fetch(root + path, {
        method,
        // GitHub lets a browser keep an answer for a minute; a list a minute old is no use here.
        cache: "no-store",
        signal,
        headers: {
          authorization: `Bearer ${token}`,
          accept: raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
          "x-github-api-version": "2022-11-28",
          ...(body ? { "content-type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      if (signal?.aborted) throw err;
      throw new SyncError("GitHub에 연결하지 못했습니다. 네트워크를 확인해 주세요.", "net");
    }
    return response;
  };
  const fail = async (response, doing) => {
    const said = await response
      .json()
      .then((j) => (typeof j?.message === "string" ? j.message.slice(0, 160) : ""))
      .catch(() => "");
    if (response.status === 401) return new SyncError("GitHub 토큰이 거부됐습니다. 토큰이 맞는지, 기한이 지나지 않았는지 확인해 주세요.", "token", 401);
    if (response.status === 403 && /rate limit/i.test(said)) return new SyncError("GitHub 요청 한도에 걸렸습니다. 잠시 뒤에 다시 맞춰집니다.", "net", 403);
    if (response.status === 403) return new SyncError("토큰에 이 저장소의 파일을 읽고 쓸 권한이 없습니다. 토큰의 Contents 권한을 Read and write로 해 주세요.", "token", 403);
    if (response.status === 409 || response.status === 422) return new SyncError(`${doing}: 다른 기기가 방금 같은 파일을 바꿨습니다.`, "conflict", response.status);
    return new SyncError(`${doing}에 실패했습니다 (GitHub 오류 ${response.status}${said ? `: ${said}` : ""}).`, "other", response.status);
  };
  return {
    /** That the repository is there and the token reaches it. */
    async check(signal) {
      const response = await call("", { signal });
      if (response.status === 404) throw new SyncError("저장소를 찾지 못했습니다. 이름(아이디/저장소)이 맞는지, 토큰이 이 저장소를 쓰게 돼 있는지 확인해 주세요.", "repo", 404);
      if (!response.ok) throw await fail(response, "저장소 확인");
      const info = await response.json().catch(() => ({}));
      return { private: info?.private !== false };
    },
    /** The files and folders right under a folder: name → {sha, dir}. A folder that is not there is empty. */
    async list(dir, signal) {
      const response = await call(`/contents/${segments(dir)}`.replace(/\/$/, ""), { signal });
      if (response.status === 404) return new Map();
      if (!response.ok) throw await fail(response, "목록 읽기");
      const items = await response.json();
      return new Map((Array.isArray(items) ? items : []).filter((it) => it && typeof it.name === "string").map((it) => [it.name, { sha: String(it.sha ?? ""), dir: it.type === "dir" }]));
    },
    async read(path, signal) {
      const response = await call(`/contents/${segments(path)}`, { raw: true, signal });
      if (!response.ok) throw await fail(response, "대화 받기");
      return new Uint8Array(await response.arrayBuffer());
    },
    /** Writes a file; `sha` is the version being replaced, when there is one. Answers the new version. */
    async write(path, bytes, sha, signal) {
      const response = await inTurn(() => call(`/contents/${segments(path)}`, { method: "PUT", body: { message: "sync", content: b64(bytes), ...(sha ? { sha } : {}) }, signal }));
      if (!response.ok) throw await fail(response, "대화 올리기");
      const done = await response.json().catch(() => ({}));
      return String(done?.content?.sha ?? "");
    },
    async remove(path, sha, signal) {
      const response = await inTurn(() => call(`/contents/${segments(path)}`, { method: "DELETE", body: { message: "sync", sha }, signal }));
      if (!response.ok && response.status !== 404) throw await fail(response, "지운 대화 반영");
    },
  };
}
