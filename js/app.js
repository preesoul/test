// The page: sessions, the chat log, the dialogs.

import { buildSystem, directorNote } from "./prompt.js?v=34084fd313";
import { makeClient, listModels, runTurn, explain, DEFAULT_MODEL } from "./api.js?v=34084fd313";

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
const saveSession = (s) => tx("readwrite", (store) => store.put(s));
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

/** Paragraphs, line breaks, and *actions* in italics. Nothing else is markup. */
function format(text) {
  return escapeHtml(text.trim())
    .split(/\n{2,}/)
    .map((p) => {
      // The model's own report that it held something back.
      const held = /^\[가림[:：]/.test(p) ? ' class="held"' : "";
      return `<p${held}>${p.replace(/\*([^*\n]+)\*/g, "<em>$1</em>").replace(/\n/g, "<br>")}</p>`;
    })
    .join("");
}

function thoughtHtml(thoughts) {
  const text = thoughts.join("\n\n").trim();
  if (!text) return "";
  return `<details class="trace think"><summary>생각 요약</summary><div>${escapeHtml(text).replace(/\n/g, "<br>")}</div></details>`;
}

/** The first letter of a name, in a circle. */
const faceHtml = (name) => `<span class="face none">${escapeHtml([...(name || "?")].find((ch) => ch.trim()) || "?")}</span>`;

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
  const note = directorNote(appliedOpts(s), now);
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
  return name ? { key: `name:${name}`, name } : null;
}

/**
 * Splits a reply into stretches by speaker: [{who: {key, name}, text}].
 * Narration goes with the speech that follows it, as the replies put an
 * action before the line it belongs to.
 */
function speakerParts(s, text) {
  const lead = { key: `name:${s.leadName}`, name: s.leadName || s.name };
  const solo = !(s.names?.length > 1);
  const parts = [];
  let waiting = [];
  for (const para of text.trim().split(/\n{2,}/)) {
    if (!para.trim()) continue;
    const m = SPEAKER.exec(para);
    const named = m && speakerOf(s, m[1].trim());
    if (!named && (/^\*[^*]+\*$/.test(para.trim()) || /^\[가림[:：]/.test(para))) {
      waiting.push(para);
      continue;
    }
    // Speech with no name: the first name's when one name is listed, otherwise whoever was speaking.
    const who = named || (solo ? lead : parts.at(-1)?.who || lead);
    const said = named ? para.slice(m[0].length) : para;
    if (parts.at(-1)?.who.key === who.key) parts.at(-1).paras.push(...waiting, said);
    else parts.push({ who, paras: [...waiting, said] });
    waiting = [];
  }
  if (waiting.length) {
    if (parts.length) parts.at(-1).paras.push(...waiting);
    else parts.push({ who: lead, paras: waiting });
  }
  if (!parts.length) parts.push({ who: lead, paras: [] });
  return parts.map((p) => ({ who: p.who, text: p.paras.join("\n\n") }));
}

function botHtml(s, texts, extra = "", thoughts = []) {
  const parts = speakerParts(s, texts.join("\n\n"));
  return parts
    .map(
      (p, i) =>
        `<div class="part">${faceHtml(p.who.name)}<div class="col"><div class="who">${escapeHtml(p.who.name)}</div>` +
        `${i ? "" : thoughtHtml(thoughts)}<div class="body">${p.text ? format(p.text) : ""}</div>` +
        `${i === parts.length - 1 ? extra : ""}</div></div>`,
    )
    .join("");
}

function usageLine(u) {
  if (!u) return "";
  const total = u.input + u.cacheRead + u.cacheWrite;
  return `<div class="meta">입력 ${total.toLocaleString()} 토큰 (캐시에서 ${u.cacheRead.toLocaleString()}) · 출력 ${u.output.toLocaleString()} 토큰${u.model ? ` · ${escapeHtml(u.model)}` : ""}</div>`;
}

function renderChat() {
  const s = state.current;
  $("app").classList.toggle("has-chat", !!s);
  $("composer").hidden = !s;
  $("btn-setup").hidden = !s;
  $("empty-key").hidden = !!state.settings.apiKey;
  if (!s) {
    $("chat-title").textContent = "";
    $("chat-sub").textContent = "";
    $("chat-face").innerHTML = "";
    return;
  }
  $("chat-title").textContent = s.name;
  $("chat-face").innerHTML = faceHtml(s.leadName || s.name);
  $("chat-sub").textContent = (s.scenario || "").replace(/\s+/g, " ");
  $("chat-sub").title = s.scenario || "";
  const log = $("log");
  log.innerHTML = "";
  for (const t of turns(s)) {
    const el = document.createElement("div");
    el.className = `msg ${t.kind}`;
    if (t.kind === "bot") {
      const u = s.usage?.[t.end];
      const warn = u?.note ? `<div class="warn">${escapeHtml(u.note)}</div>` : "";
      el.innerHTML = botHtml(s, t.texts, warn + usageLine(u), t.thoughts);
    } else {
      el.innerHTML = format(t.text);
    }
    log.append(el);
  }
  log.scrollTop = log.scrollHeight;
  updateButtons();
}

function updateButtons() {
  const s = state.current;
  const hasTurn = !!s && s.messages.some((m) => m.role === "assistant");
  const last = s?.messages.at(-1);
  $("btn-setup").disabled = !s;
  $("btn-regen").disabled = state.busy || !s || !s.messages.length;
  $("btn-regen").textContent = last && last.role === "user" ? "다시 보내기" : "다시 생성";
  $("btn-undo").disabled = state.busy || !s || !s.messages.length || (!hasTurn && !last);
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
    li.innerHTML = `${faceHtml(s.leadName || s.name)}<div class="name"><b>${escapeHtml(s.name)}</b><span>${when}</span></div><button class="del" title="대화 지우기">✕</button>`;
    li.querySelector(".name").onclick = () => openSession(s);
    li.querySelector(".del").onclick = async (e) => {
      e.stopPropagation();
      if (state.busy || !confirm(`'${s.name}' 대화를 지울까요? 되돌릴 수 없습니다.`)) return;
      await removeSession(s.id);
      state.sessions = state.sessions.filter((x) => x !== s);
      if (state.current === s) state.current = null;
      renderSessions();
      renderChat();
    };
    list.append(li);
  }
}

function openSession(s) {
  if (state.busy) return;
  state.current = s;
  $("app").classList.remove("menu");
  renderSessions();
  renderChat();
  $("input").focus();
}

function showError(text) {
  const el = document.createElement("div");
  el.className = "msg error";
  el.textContent = text;
  $("log").append(el);
  $("log").scrollTop = $("log").scrollHeight;
}

// --- a turn ------------------------------------------------------------------

async function send(text) {
  const s = state.current;
  if (!s || state.busy) return;
  if (!state.settings.apiKey) return openSettings();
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
    live.innerHTML = botHtml(s, shown ? [shown] : [], `<div class="status">${status}</div>`, thought ? [thought] : []);
    $("log").scrollTop = $("log").scrollHeight;
  };
  draw();

  try {
    const result = await runTurn({
      client: makeClient(state.settings),
      model: state.settings.model,
      effort: state.settings.effort,
      fallbacks: state.settings.fallbacks,
      showThinking: state.settings.showThinking,
      system: s.system,
      messages: s.messages,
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
    (s.usage ??= {})[s.messages.length - 1] = { ...result.usage, note: result.note, model: result.model };
    s.updated = Date.now();
    await saveSession(s);
    state.busy = false;
    state.sessions.sort((a, b) => b.updated - a.updated);
    renderSessions();
    renderChat();
  } catch (err) {
    state.busy = false;
    await saveSession(s);
    renderChat();
    showError(state.abort.signal.aborted ? "중단했습니다. '다시 보내기'로 이어서 받을 수 있습니다." : explain(err));
  } finally {
    state.busy = false;
    updateButtons();
    $("input").focus();
  }
}

/** Index of the last message the user typed, or -1. */
const lastUserIndex = (s) => s.messages.findLastIndex((m) => m.role === "user" && typeof m.content === "string");

function dropUsageFrom(s, index) {
  for (const key of Object.keys(s.usage || {})) if (Number(key) >= index) delete s.usage[key];
}
function dropNotesFrom(s, index) {
  for (const key of Object.keys(s.notes || {})) if (Number(key) >= index) delete s.notes[key];
}

// --- dialogs -----------------------------------------------------------------

function fillModels() {
  const sel = $("set-model");
  const models = state.settings.models?.length ? state.settings.models : DEFAULT_MODELS;
  const ids = new Set(models.map((m) => m.id));
  const list = ids.has(state.settings.model) ? models : [{ id: state.settings.model, name: state.settings.model }, ...models];
  sel.innerHTML = list.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)} (${escapeHtml(m.id)})</option>`).join("");
  sel.value = state.settings.model;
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
  $("set-models-note").textContent = "Claude Opus 5.6은 계정의 데이터 보존 기간이 30일이어야 쓸 수 있습니다.";
  fillModels();
  $("dlg-settings").showModal();
}

function openNew() {
  $("new-title").value = "";
  $("new-names").value = "";
  // A setup written for one chat does not ride along into the next unasked.
  $("new-scene").value = "";
  $("new-create").disabled = true;
  $("new-scene-last").hidden = !state.settings.lastFree;
  $("dlg-new").showModal();
}

async function createSession() {
  const setup = $("new-scene").value.trim();
  if (!setup) return;
  // Names as the reply will carry them: no colon or asterisk, short enough to read as a name.
  const clean = (n) => n.normalize("NFC").replace(/[:：*()[\]]/g, "").trim().slice(0, 24);
  const names = [...new Set($("new-names").value.split(/[,，、]/).map(clean).filter(Boolean))].slice(0, 12);
  const opts = { length: state.settings.length, tone: state.settings.tone };
  state.settings.lastFree = setup;
  saveSettings();
  const s = {
    id: crypto.randomUUID(),
    mode: "free",
    // Speech with no name on it is shown under this name.
    leadName: names[0] || "상대",
    name: $("new-title").value.trim() || names.join(", ") || setup.replace(/\s+/g, " ").slice(0, 24),
    names,
    scenario: setup,
    opts,
    // Built once: the same text is sent on every turn of this session.
    system: buildSystem(setup, { names, ...opts }),
    messages: [],
    notes: {},
    usage: {},
    created: Date.now(),
    updated: Date.now(),
  };
  state.sessions.unshift(s);
  await saveSession(s);
  $("dlg-new").close();
  openSession(s);
  if ($("new-first").checked) send("(장면 시작. 설정에 적힌 상황에서 상대 쪽이 먼저 시작한다.)");
}

function openSetup() {
  const s = state.current;
  if (!s || $("dlg-setup").open) return;
  $("setup-text").textContent = s.scenario || "(적은 내용 없음)";
  $("setup-system").textContent = s.system || "";
  $("dlg-setup").showModal();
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
$("btn-setup").onclick = openSetup;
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
    model: $("set-model").value || DEFAULT_MODEL,
    effort: $("set-effort").value,
    length: $("set-length").value,
    tone: $("set-tone").value,
    showThinking: $("set-thinking").checked,
    fallbacks: $("set-fallback").checked,
    baseURL: $("set-base").value.trim(),
  });
  saveSettings();
  $("dlg-settings").close();
  renderChat();
};

$("set-models").onclick = async () => {
  const note = $("set-models-note");
  const apiKey = $("set-key").value.trim();
  if (!apiKey) return (note.textContent = "키를 먼저 넣어 주세요.");
  note.textContent = "불러오는 중…";
  try {
    const models = await listModels(makeClient({ apiKey, baseURL: $("set-base").value.trim() }));
    if (!models.length) throw new Error("목록이 비어 있습니다.");
    state.settings.models = models;
    fillModels();
    note.textContent = `모델 ${models.length}개를 불러왔습니다. 키가 정상입니다.`;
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
  if (!state.settings.apiKey) return openSettings();
  input.value = "";
  input.style.height = "";
  send(text);
};
$("input").onkeydown = (e) => {
  // isComposing: Enter that only confirms a Hangul syllable must not send.
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $("composer").requestSubmit();
  }
};
$("input").oninput = (e) => {
  e.target.style.height = "";
  e.target.style.height = `${Math.min(200, e.target.scrollHeight)}px`;
};

// Both buttons only ever cut the end of the history, never the middle.
$("btn-regen").onclick = () => {
  const s = state.current;
  if (!s || state.busy) return;
  const i = lastUserIndex(s);
  if (i < 0) return;
  if (!state.settings.apiKey) return openSettings();
  s.messages.length = i + 1;
  dropUsageFrom(s, i);
  dropNotesFrom(s, i + 1);
  // The last typed message is the end of the history again, so it can take a changed setting.
  s.messages[i].content = withNote(s, parts(s, i)[0], i);
  send(null);
};
$("btn-undo").onclick = async () => {
  const s = state.current;
  if (!s || state.busy) return;
  const i = lastUserIndex(s);
  if (i < 0) return;
  const text = parts(s, i)[0];
  s.messages.length = i;
  dropUsageFrom(s, i);
  dropNotesFrom(s, i);
  await saveSession(s);
  renderChat();
  if (!/^\(.*\)$/s.test(text)) $("input").value = text;
};

async function start() {
  state.sessions = (await tx("readonly", (store) => store.getAll())).sort((a, b) => b.updated - a.updated);
  renderSessions();
  renderChat();
  $("data-status").textContent = "직접 쓴 설정으로 대화합니다";
}
start();
