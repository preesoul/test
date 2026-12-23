// Characters' lines heard aloud, through ElevenLabs with the user's own key.
// Each character of a chat speaks in a voice of ElevenLabs' Voice Library that
// was picked for them (js/cast.js, or the user's own pick), a line may be
// translated before it is spoken, and a short cue in square brackets opens it
// to say how they speak. Only the words they say are read, never actions or
// narration. Nobody's recorded voice is cloned.

import { makeClient, NO_EFFORT } from "./api.js?v=4d3dc04fee";

const API = "https://api.elevenlabs.io";
export const DEFAULT_VOICE_MODEL = "eleven_v4";
export const VOICE_MODELS = [
  { id: "eleven_v4", name: "Eleven v4" },
  { id: "eleven_v3", name: "Eleven v3" },
];
// The languages a line can be translated into before it is spoken. "" is as written.
export const LANGUAGES = { ja: "Japanese", ko: "Korean", en: "English", zh: "Chinese" };
// Clips kept in this browser, so a line heard once is not paid for twice.
const KEEP = 200;
const TRIM = 50;

/**
 * A character's voice: {id, name, style}, from settings.voices[name]
 * ({id, name, style, off}). Nobody speaks without one.
 */
export function voiceFor(settings, charId) {
  if (!charId) return null;
  const own = Object.hasOwn(settings.voices || {}, charId) ? settings.voices[charId] : null;
  if (!own?.id || own.off) return null;
  return { id: own.id, name: own.name || own.id, style: typeof own.style === "string" ? own.style : "" };
}

function unbracket(text) {
  for (let i = 0; i < 6; i++) {
    const less = text.replace(/\([^()]*\)|（[^（）]*）/g, " ");
    if (less === text) break;
    text = less;
  }
  return text;
}

/** What of a reply is said aloud: the speech, without *actions*, narration or the page's own lines. */
export function spoken(text) {
  return String(text ?? "")
    // The page's own line about what was held back, however many lines it runs to.
    .replace(/\[가림\s*[:：][^\]]*\]/g, " ")
    .split(/\n{2,}/)
    .map((p) =>
      // What stands in round brackets is an aside, not something said: from the innermost pair outwards.
      unbracket(
        p
          // An action can run over a line break inside its asterisks.
          .replace(/\*[^*]*\*/g, " "),
      )
        .split("\n")
        .filter((line) => !/^\s*\[가림\s*[:：]/.test(line))
        // An asterisk left with no partner: what follows it on the line is an action too.
        .map((line) => line.replace(/\*.*$/, " "))
        .join(" ")
        .replace(/[`#]/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((p) => /[\p{L}\p{N}]/u.test(p))
    .join("\n");
}

// One request carries a few sentences at most: a long speech is said in pieces.
const PIECE = 600;
function pieces(text) {
  const out = [];
  let now = "";
  if (text.length <= PIECE) return [text];
  // Every character lands in a sentence: words up to their closing marks, or the words left at the end.
  for (const sentence of text.match(/[^.!?。！？…\n]*[.!?。！？…\n]+\s*|[^.!?。！？…\n]+$/g) || [text]) {
    if (now && now.length + sentence.length > PIECE) {
      out.push(now.trim());
      now = "";
    }
    now += sentence;
  }
  if (now.trim()) out.push(now.trim());
  return out;
}

// Expressive models read a short cue in square brackets and do not say it;
// older ones would read it aloud, so they are not offered.
export const takesCue = (model) => Number(/^eleven_v(\d+)/.exec(model)?.[1] ?? 0) >= 3;

/** The cue a line of this voice opens with: how they speak. `[soft, teasing]`, or "" when settings.voiceCue is "none". */
export function cueFor(settings, voice) {
  if (settings.voiceCue === "none" || !takesCue(settings.voiceModel || DEFAULT_VOICE_MODEL)) return "";
  const words = String(voice.style ?? "").replace(/[[\]<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
  return words ? `[${words}]` : "";
}

// What this browser has sent to be spoken this month, in characters.
const USED = "barp.voice.used";
const month = () => new Date().toISOString().slice(0, 7);
export function sentThisMonth() {
  try {
    const kept = JSON.parse(localStorage.getItem(USED) || "null");
    return kept?.month === month() && Number.isFinite(kept.chars) ? kept.chars : 0;
  } catch {
    return 0;
  }
}
const count = (chars) => {
  try {
    localStorage.setItem(USED, JSON.stringify({ month: month(), chars: sentThisMonth() + chars }));
  } catch {
    // No storage: nothing is counted.
  }
};

const base = (settings) => (settings.xiBase || API).replace(/\/+$/, "");

async function problem(response) {
  const body = await response.text().catch(() => "");
  let said = body.slice(0, 200);
  try {
    const detail = JSON.parse(body).detail;
    // A refused field comes as a list: [{loc, msg, type}].
    said = typeof detail === "string" ? detail : Array.isArray(detail) ? detail.map((one) => one?.msg).filter(Boolean).join("; ") || said : detail?.message || said;
  } catch {
    // Not JSON: the text as it came.
  }
  if (response.status === 401) {
    // A key can be valid and still not be allowed this one thing: ElevenLabs keys carry their own permissions.
    if (/missing_permissions/.test(body)) {
      const lacking = /permission\s+([a-z_]+)/i.exec(said)?.[1];
      return `ElevenLabs 키는 맞지만 이 일에 필요한 권한이 꺼져 있습니다${lacking ? ` (${lacking})` : ""}. ElevenLabs 사이트의 API Keys에서 이 키를 고쳐 Voices 읽기 권한을 켜 주세요.`;
    }
    return `ElevenLabs 키가 거부됐습니다. 설정에서 키를 확인해 주세요.${said ? ` (ElevenLabs의 답: ${said})` : ""}`;
  }
  if (response.status === 402)
    return /library/i.test(said)
      ? "ElevenLabs 무료 플랜에서는 라이브러리 음성을 API로 쓸 수 없습니다. 플랜을 올려야 배정된 음성이 나옵니다."
      : `지금 ElevenLabs 플랜으로는 쓸 수 없습니다: ${said}`;
  if (response.status === 429) return "ElevenLabs 요청 한도에 걸렸습니다. 잠시 뒤에 다시 눌러 주세요.";
  return `ElevenLabs 오류 ${response.status}: ${said}`;
}

async function get(settings, path, signal) {
  const response = await fetch(`${base(settings)}${path}`, { headers: { "xi-api-key": settings.xiKey }, signal });
  if (!response.ok) throw Object.assign(new Error(await problem(response)), { status: response.status });
  return await response.json();
}

/** What the account has used and may use this period, in credits: {used, limit, tier}, or null when it does not say. */
export async function subscription(settings) {
  const got = await get(settings, "/v1/user/subscription").catch(() => null);
  return Number.isFinite(got?.character_count) && Number.isFinite(got?.character_limit)
    ? { used: got.character_count, limit: got.character_limit, tier: typeof got.tier === "string" ? got.tier : "" }
    : null;
}

/** The models that speak and take a cue, as ElevenLabs lists them now. */
export async function listVoiceModels(settings) {
  const listed = await get(settings, "/v1/models");
  return (Array.isArray(listed) ? listed : [])
    .filter((m) => m && m.can_do_text_to_speech === true && typeof m.model_id === "string" && takesCue(m.model_id))
    .map((m) => ({ id: m.model_id, name: typeof m.name === "string" && m.name ? m.name : m.model_id }));
}

const word = (x) => (typeof x === "string" && x.trim() ? x.trim() : "");
const asVoice = (one) => ({
  id: one.voice_id,
  name: word(one.name) || one.voice_id,
  gender: word(one.gender).toLowerCase(),
  age: word(one.age).toLowerCase(),
  about: [one.gender, one.age, one.accent, one.descriptive, one.use_case].map(word).filter(Boolean).join(", ").replace(/_/g, " "),
  description: word(one.description).replace(/\s+/g, " ").slice(0, 200),
  // The description at length, for judging what the voice is for.
  all: word(one.description).replace(/\s+/g, " ").slice(0, 1500),
  preview: /^https?:\/\//.test(word(one.preview_url)) ? one.preview_url : "",
});

/**
 * The Voice Library's most used voices that fit: one page of them,
 * [{id, name, gender, age, about, description, preview}]. `search` is words of a
 * name or description; `language`, `gender` and `age` narrow it. `preview` is the
 * sample ElevenLabs keeps of the voice, which costs nothing to hear.
 */
export async function findVoices(settings, { search = "", language = "", gender = "", age = "", use_cases = "", size = 15 } = {}, signal) {
  const params = new URLSearchParams({ page_size: String(size), sort: "cloned_by_count" });
  for (const [key, value] of Object.entries({ search: search.trim(), language, gender, age, use_cases })) if (value) params.set(key, value);
  const found = await get(settings, `/v1/shared-voices?${params}`, signal);
  return (Array.isArray(found?.voices) ? found.voices : []).filter((one) => typeof one?.voice_id === "string" && /^[A-Za-z0-9]{20}$/.test(one.voice_id)).map(asVoice);
}

/** The voice id in what someone pasted: the id itself, or a Voice Library link with one. */
export function voiceIdIn(pasted) {
  const trimmed = String(pasted ?? "").trim();
  const fromLink = /[?&]voiceId=([A-Za-z0-9]{20})\b/.exec(trimmed)?.[1] ?? /\/voices?\/([A-Za-z0-9]{20})\b/.exec(trimmed)?.[1];
  if (fromLink) return fromLink;
  return /^[A-Za-z0-9]{20}$/.test(trimmed) ? trimmed : undefined;
}

/** A voice by id, as much as ElevenLabs tells of it: the account's, else the library's. */
export async function voiceById(settings, id) {
  const own = await get(settings, `/v1/voices/${encodeURIComponent(id)}`).catch((err) => {
    if (err.status === 401) throw err;
    return null;
  });
  if (typeof own?.name === "string" && own.name) {
    const labels = own.labels && typeof own.labels === "object" ? own.labels : {};
    return asVoice({ voice_id: id, name: own.name, gender: labels.gender, age: labels.age, accent: labels.accent, description: own.description, preview_url: own.preview_url });
  }
  const found = await get(settings, `/v1/shared-voices?page_size=5&search=${encodeURIComponent(id)}`).catch(() => null);
  const voice = (Array.isArray(found?.voices) ? found.voices : []).find((one) => one?.voice_id === id);
  return voice ? asVoice(voice) : { id, name: id, gender: "", age: "", about: "", description: "", preview: "" };
}

// --- translation ---------------------------------------------------------------

const translationPrompt = (language, speaker) =>
  `Translate the line you are given into ${language}, the way the character would say it aloud in a scene: natural spoken ${language} ` +
  "that keeps their tone, their level of politeness, their habits of speech and every name. Laughter and sound effects stay as sounds a voice can make. " +
  `A line that is already in ${language} comes back unchanged.` +
  (speaker ? `\n\nThe speaker is ${speaker}.` : "") +
  "\n\nAnswer with the translated line alone: no quotation marks, notes, romanisation or explanation.";

/** `line` in `into`, by the translation model, else the chat model. */
async function translate(settings, line, into, speaker, signal) {
  const model = settings.translationModel || settings.model;
  const message = await makeClient(settings).messages.create(
    {
      model,
      max_tokens: 4000,
      system: translationPrompt(LANGUAGES[into] ?? into, speaker),
      messages: [{ role: "user", content: line }],
      ...(NO_EFFORT.test(model) ? {} : { output_config: { effort: "low" } }),
    },
    { signal },
  );
  if (message.stop_reason === "refusal") throw new Error("번역 모델이 이 대사를 옮기지 않았습니다.");
  const text = (Array.isArray(message.content) ? message.content : [])
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
  return text || line;
}

// --- acting ------------------------------------------------------------------
// Read as plain words, a line comes out read aloud. The expressive models act a
// line that carries audio tags in square brackets, so before a line is spoken it
// is marked with the few tags the scene calls for, taken from its stage directions.

const actingPrompt = (language) =>
  [
    "You prepare one character's line for an expressive text-to-speech model, so that it is acted and not read aloud. " +
      "You are given the character's part of a scene, with stage directions between *asterisks* or in (parentheses), and then the words to prepare.",
    "Return the words with audio tags in square brackets placed where they belong. Tags are of two kinds. " +
      "Delivery: [happy], [sad], [angry], [annoyed], [excited], [curious], [sarcastic], [thoughtful], [surprised], [mischievously], [whispers] and the like, in plain English. " +
      "Sounds a voice makes: [laughs], [chuckles], [sighs], [exhales], [clears throat], [short pause]. " +
      "Take them from the stage directions and from what the words themselves carry. Use few: one for most lines, two or three for a longer one, none where the line is plain. " +
      "Only what a voice can perform: never a movement, a look or a sound of the room.",
    language
      ? `Translate the words into natural spoken ${language} as you go, the way the character would say them aloud: their tone, their level of politeness, their habits of speech and every name are kept.`
      : "Keep the words themselves exactly as written, in their language: nothing added, dropped or rephrased. Punctuation may be eased where it helps the rhythm, such as an ellipsis for a pause.",
    "Answer with the prepared line alone: no quotation marks, notes or explanation.",
  ].join("\n\n");

/** `item.text` marked for acting (and put into `into` when one is given), by the translation model, else the chat model. */
async function direct(settings, item, into, signal) {
  const model = settings.translationModel || settings.model;
  const scene = String(item.scene ?? "").trim().slice(0, 2000);
  const message = await makeClient(settings).messages.create(
    {
      model,
      max_tokens: 4000,
      system: actingPrompt(into ? (LANGUAGES[into] ?? into) : ""),
      messages: [{ role: "user", content: `${item.speaker ? `The character: ${item.speaker}\n\n` : ""}${scene ? `Their part of the scene:\n${scene}\n\n` : ""}The words to prepare:\n${item.text}` }],
      ...(NO_EFFORT.test(model) ? {} : { output_config: { effort: "low" } }),
    },
    // Asked once: when it fails the line is said plainly, which beats waiting.
    { signal, maxRetries: 0 },
  );
  if (message.stop_reason === "refusal") throw new Error("refusal");
  const text = (Array.isArray(message.content) ? message.content : [])
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  // An answer that is no line at all is not spoken. Untranslated, the words must be the ones given, tags aside;
  // translated, it must not run far past them.
  const tags = text.match(/\[[^\]]*\]/g) || [];
  const bare = (t) => t.replace(/\[[^\]]*\]/g, "").replace(/[^\p{L}\p{N}]/gu, "");
  const fits = into ? bare(text).length <= bare(item.text).length * 3 + 40 : bare(text) === bare(item.text);
  if (!bare(text) || !fits || tags.length > 8 || tags.some((tag) => tag.length > 40)) throw new Error("unusable");
  return text;
}

// --- kept clips ---------------------------------------------------------------

const urls = new Map();
const making = new Map();
const db = new Promise((resolve) => {
  try {
    const open = indexedDB.open("barp-voice", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("clips", { keyPath: "key" });
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => resolve(null);
  } catch {
    resolve(null);
  }
});
const store = async (mode, run) => {
  const opened = await db;
  if (!opened) return undefined;
  return new Promise((resolve) => {
    try {
      const req = run(opened.transaction("clips", mode).objectStore("clips"));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
};

async function keyOf(parts) {
  const bytes = new TextEncoder().encode(JSON.stringify(parts));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function keep(key, blob, said) {
  await store("readwrite", (clips) => clips.put({ key, blob, said, at: Date.now() }));
  const keys = (await store("readonly", (clips) => clips.getAllKeys())) || [];
  if (keys.length <= KEEP) return;
  const all = (await store("readonly", (clips) => clips.getAll())) || [];
  all.sort((a, b) => a.at - b.at);
  for (const old of all.slice(0, all.length - KEEP + TRIM)) await store("readwrite", (clips) => clips.delete(old.key));
}

/** How many clips this browser keeps. */
export const keptClips = async () => (await store("readonly", (clips) => clips.count())) ?? 0;
/** A clip that would not play is not kept: the next press makes it again. */
async function drop(url) {
  for (const [key, kept] of urls) {
    if (kept !== url) continue;
    urls.delete(key);
    URL.revokeObjectURL(url);
    await store("readwrite", (clips) => clips.delete(key));
  }
}
export async function forgetClips() {
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
  await store("readwrite", (clips) => clips.clear());
}

/**
 * A URL that plays `item` ({charId, text, speaker?}): the kept clip, or one made
 * now. A clip is kept by model, voice, line, cue and the language it was
 * translated into, so a line is translated and spoken once.
 */
async function clipUrl(settings, item, signal) {
  const voice = voiceFor(settings, item.charId);
  if (!voice) throw new Error("이 인물에는 배정된 음성이 없습니다.");
  const model = settings.voiceModel || DEFAULT_VOICE_MODEL;
  const cue = cueFor(settings, voice);
  const into = Object.hasOwn(LANGUAGES, settings.voiceLanguage) ? settings.voiceLanguage : "";
  const acted = settings.voiceActing === true && takesCue(model);
  const wide = settings.voiceWide === true;
  const plain = [model, voice.id, item.text, cue, into, ...(wide ? ["wide"] : [])];
  // An acted line belongs to its scene: the same words are said another way elsewhere.
  const key = await keyOf(acted ? [...plain, "acted", String(item.scene ?? "")] : plain);
  let at = key;
  if (urls.has(key)) return urls.get(key);
  if (making.has(key)) {
    try {
      return await making.get(key);
    } catch (err) {
      // Whoever asked first stopped: the clip is made for this asking instead.
      if (signal?.aborted) throw err;
    }
  }
  const work = (async () => {
    let blob = (await store("readonly", (clips) => clips.get(key)))?.blob;
    if (!blob) {
      // Marked for acting when that is on. If the marking fails, the line is still said, plainly.
      const marked = acted
        ? await direct(settings, item, into, signal).catch((err) => {
            if (signal?.aborted) throw err;
            if (err?.status === 401) throw new Error("연기 지시: Anthropic 키가 거부됐습니다.");
            return "";
          })
        : "";
      // Said plainly after all: kept as the plain clip, so the acting is tried again next time.
      if (acted && !marked) at = await keyOf(plain);
      const words = marked
        ? marked
        : into
        ? await translate(settings, item.text, into, item.speaker, signal).catch((err) => {
            if (signal?.aborted) throw err;
            throw new Error(
              err?.status === 401
                ? "대사 번역: Anthropic 키가 거부됐습니다."
                : err?.status
                  ? `대사 번역에 실패했습니다 (Anthropic 오류 ${err.status}).`
                  : /번역 모델/.test(err?.message || "")
                    ? err.message
                    : "대사 번역 요청이 연결되지 않았습니다. 네트워크를 확인해 주세요.",
            );
          })
        : item.text;
      const said = cue ? `${cue} ${words}` : words;
      const speak = (more) =>
        fetch(`${base(settings)}/v1/text-to-speech/${encodeURIComponent(voice.id)}?output_format=mp3_44100_128`, {
          method: "POST",
          headers: { "xi-api-key": settings.xiKey, "content-type": "application/json", accept: "audio/mpeg" },
          // A language the model does not take is ignored there, not refused.
          body: JSON.stringify({ text: said, model_id: model, ...(into ? { language_code: into } : {}), ...more }),
          signal,
        });
      // Lower stability is a wider emotional range. A model that does not take the setting says the line without it.
      let response = await speak(wide ? { voice_settings: { stability: takesCue(model) ? 0 : 0.3 } } : {});
      if (wide && (response.status === 400 || response.status === 422)) response = await speak({});
      if (!response.ok) throw new Error(await problem(response));
      blob = await response.blob();
      if (!blob.size) throw new Error("ElevenLabs가 빈 음성을 보냈습니다.");
      count(said.length);
      keep(at, blob, said);
    }
    const url = URL.createObjectURL(blob);
    urls.set(at, url);
    return url;
  })();
  making.set(key, work);
  try {
    return await work;
  } finally {
    if (making.get(key) === work) making.delete(key);
  }
}

// --- playing: one voice at a time ---------------------------------------------

const audio = typeof Audio === "function" ? new Audio() : null;
let run = 0;
let abort = null;
let current = null;
let onChange = () => {};
let onError = () => {};

/** `change(item | null)` when what is being said changes; `error(message)` when a line cannot be said. */
export function watchVoice(change, error) {
  onChange = change;
  onError = error;
}
export const speaking = () => current;

export function stopVoice() {
  run++;
  abort?.abort();
  abort = null;
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
  }
  if (current) {
    current = null;
    onChange(null);
  }
}

/** Plays a voice's sample, in place of whatever was being said. What is "being said" is then {preview: url}. */
export async function hear(url) {
  stopVoice();
  if (!audio || !url) return;
  const mine = ++run;
  current = { preview: url };
  onChange(current);
  try {
    audio.src = url;
    const done = ended();
    done.catch(() => {});
    await audio.play();
    await done;
  } catch (err) {
    if (mine === run) onError(err?.name === "NotAllowedError" ? "브라우저가 재생을 막았습니다. 한 번 더 눌러 주세요." : "이 미리 듣기를 재생하지 못했습니다.");
  } finally {
    if (mine === run) {
      current = null;
      onChange(null);
    }
  }
}

const ended = () =>
  new Promise((resolve, reject) => {
    audio.onended = () => resolve();
    audio.onerror = () => reject(new Error("이 브라우저가 음성 파일을 재생하지 못했습니다."));
    audio.onpause = () => resolve();
  });

/**
 * Says `items` one after another, in place of whatever was being said. While
 * one line is heard the next is being made, and no further ahead than that.
 */
export async function say(settings, items) {
  stopVoice();
  // Each piece knows the line it is part of, which is what is shown as being said.
  const lines = items
    .filter((item) => item.text && voiceFor(settings, item.charId))
    .flatMap((item) => pieces(item.text).map((text) => ({ ...item, text, whole: item })));
  if (!audio || !settings.xiKey || !lines.length) return;
  const mine = ++run;
  abort = new AbortController();
  const { signal } = abort;
  const ready = lines.map(() => null);
  const make = (i) => (ready[i] ??= clipUrl(settings, lines[i], signal));
  try {
    for (let i = 0; i < lines.length; i++) {
      if (current !== lines[i].whole) {
        current = lines[i].whole;
        onChange(current);
      }
      const url = await make(i);
      if (mine !== run) return;
      if (i + 1 < lines.length) make(i + 1).catch(() => {});
      audio.src = url;
      const done = ended();
      done.catch(() => drop(url));
      // Heard below; a clip that cannot be decoded must not also be an unhandled rejection.
      done.catch(() => {});
      await audio.play();
      await done;
      if (mine !== run) return;
    }
  } catch (err) {
    if (mine !== run || signal.aborted) return;
    onError(
      err?.name === "NotAllowedError"
        ? "브라우저가 자동 재생을 막았습니다. 답 옆의 🔊 버튼을 눌러 주세요."
        : err?.name === "NotSupportedError"
          ? "이 브라우저가 음성 파일을 재생하지 못했습니다."
          : err instanceof TypeError
            ? "음성 서버에 연결하지 못했습니다. 네트워크를 확인해 주세요."
            : err?.message || String(err),
    );
  } finally {
    if (mine === run) {
      current = null;
      abort = null;
      onChange(null);
    }
  }
}
