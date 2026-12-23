// Talks to the Gemini API from the browser, for chat. Each request carries the
// whole chat (streamGenerateContent): nothing is kept at Google under an id for a
// later request to continue from.

export const DEFAULT_BASE = "https://generativelanguage.googleapis.com";
// What the settings offer. Prices are per million tokens, as listed in December 2026.
export const GEMINI_MODELS = [
  { id: "gemini-helium", name: "Gemini Helium", price: "입력 $1.5 · 출력 $7.5" },
  { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", price: "입력 $0.75 · 출력 $3.75, 2027년부터 두 배" },
  { id: "gemini-3.5-flash-lite", name: "Gemini 3.5 Flash-Lite", price: "입력 $0.3 · 출력 $2.5" },
  { id: "gemini-4-hydrogen", name: "Gemini 4 Hydrogen", price: "입력 $1.5 · 출력 $7.5" },
  { id: "gemini-3.1-pro-preview", name: "Gemini 3.1 Pro", price: "입력 $2 · 출력 $12" },
  { id: "gemini-4-neon", name: "Gemini 4 Neon", price: "입력 $3 · 출력 $15" },
  { id: "gemini-4-carbon", name: "Gemini 4 Carbon", price: "입력 $4 · 출력 $20" },
];
export const isGemini = (model) => typeof model === "string" && /^gemini-[\w.-]+$/.test(model);
/** Whether chat and pictures go to the same address, so that one key may serve both. */
export const sameGeminiHost = (settings) => String(settings.geminiBase || "").trim().replace(/\/+$/, "") === String(settings.imageBaseGemini || "").trim().replace(/\/+$/, "");
/** The key for chat: the one given for chat, else the one given for images when both go to the same address. */
export const geminiKey = (settings) => settings.geminiKey || (sameGeminiHost(settings) ? settings.imageKeyGemini : "") || "";

// Thinking and the answer share this.
const MAX_TOKENS = 32000;
// Every model offered takes these three.
const LEVELS = { low: "LOW", medium: "MEDIUM", high: "HIGH" };
// A finish that is not the model's own end of the answer.
const STOPPED = { SAFETY: "안전 필터", PROHIBITED_CONTENT: "금지된 내용", BLOCKLIST: "차단 목록", SPII: "개인 정보", RECITATION: "기존 글과 겹침", LANGUAGE: "지원하지 않는 언어", OTHER: "사유 미상" };

export class GeminiError extends Error {
  constructor(message, { status = 0, detail = "" } = {}) {
    super(message);
    this.name = "GeminiError";
    this.status = status;
    this.detail = detail;
  }
}

/** The page's messages as Gemini reads them: text only, the two sides taking turns, the user first. */
export function toContents(messages) {
  const out = [];
  for (const m of messages) {
    if (!m) continue;
    const role = m.role === "assistant" ? "model" : "user";
    const text =
      typeof m.content === "string"
        ? m.content
        : (Array.isArray(m.content) ? m.content : [])
            .filter((b) => b && b.type === "text" && typeof b.text === "string")
            .map((b) => b.text)
            .join("\n\n");
    if (!text.trim()) continue;
    const last = out.at(-1);
    if (last && last.role === role) last.parts[0].text += `\n\n${text}`;
    else out.push({ role, parts: [{ text }] });
  }
  if (out[0]?.role === "model") out.unshift({ role: "user", parts: [{ text: "(시작)" }] });
  return out;
}

async function failure(response) {
  let detail = "";
  let status = "";
  try {
    const raw = await response.json();
    const error = (Array.isArray(raw) ? raw[0] : raw)?.error;
    detail = typeof error?.message === "string" ? error.message.trim().slice(0, 300) : "";
    status = typeof error?.status === "string" ? error.status : "";
  } catch {
    // No readable body: the number alone.
  }
  const more = detail ? ` (${detail})` : "";
  const at = { status: response.status, detail };
  const code = response.status;
  if (code === 401 || (code === 400 && /api key|API_KEY/i.test(`${detail} ${status}`))) return new GeminiError("Gemini API 키가 거부됐습니다. 설정에서 키를 확인해 주세요.", at);
  if (code === 402 || /prepay|credits are depleted/i.test(detail)) return new GeminiError(`Gemini 선불 크레딧이 없습니다. AI Studio 결제 화면에서 잔액을 확인해 주세요. 충전 직후에는 반영이 늦을 수 있습니다.${more}`, at);
  if (code === 403) return new GeminiError(`이 키로는 이 Gemini 모델을 쓸 수 없습니다.${more}`, at);
  if (code === 404) return new GeminiError(`Gemini에 그런 모델이 없습니다. 설정에서 다른 모델을 골라 주세요.${more}`, at);
  if (code === 429) return new GeminiError(`Gemini 사용 한도에 걸렸습니다. 잠시 뒤에 다시 보내 주세요.${more}`, at);
  if (code === 503) return new GeminiError("Gemini가 지금 혼잡합니다. 잠시 뒤에 다시 보내 주세요.", at);
  return new GeminiError(`Gemini 오류 ${code}${detail ? `: ${detail}` : ""}`, at);
}

const pause = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => (clearTimeout(timer), reject(new DOMException("Aborted", "AbortError"))), { once: true });
  });

const count = (n) => (Number.isFinite(Number(n)) && Number(n) > 0 ? Number(n) : 0);

/**
 * Reads a stream of server-sent events, handing each event's data to `each` as parsed JSON.
 * Answers how many events could not be read: what they held is missing from the answer.
 */
async function readEvents(response, each) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let unread = 0;
  const take = (raw) => {
    const data = raw
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data || data === "[DONE]") return;
    let value;
    try {
      value = JSON.parse(data);
    } catch {
      unread++;
      return;
    }
    each(value);
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    for (let cut = buffer.search(/\r?\n\r?\n/); cut >= 0; cut = buffer.search(/\r?\n\r?\n/)) {
      take(buffer.slice(0, cut));
      buffer = buffer.slice(cut).replace(/^\r?\n\r?\n/, "");
    }
  }
  if (buffer.trim()) take(buffer);
  return unread;
}

/** One short answer to one question, not streamed. */
export async function askOnce({ key, base, model, system, content, signal }) {
  const url = `${(base || DEFAULT_BASE).replace(/\/+$/, "")}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  for (let thinking = true; ; thinking = false) {
    const body = {
      systemInstruction: { parts: [{ text: String(system || "") }] },
      contents: [{ role: "user", parts: [{ text: content }] }],
      generationConfig: { maxOutputTokens: 4000, ...(thinking ? { thinkingConfig: { thinkingLevel: "LOW" } } : {}) },
    };
    let response;
    try {
      response = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body), signal });
    } catch (err) {
      if (signal?.aborted) throw err;
      throw new GeminiError("Gemini에 연결하지 못했습니다.");
    }
    if (!response.ok) {
      const err = await failure(response);
      if (response.status === 400 && thinking && /thinking|thought/i.test(err.detail)) continue;
      throw err;
    }
    const answer = await response.json().catch(() => null);
    const parts = answer?.candidates?.[0]?.content?.parts;
    return (Array.isArray(parts) ? parts : [])
      .filter((p) => typeof p?.text === "string" && p.thought !== true)
      .map((p) => p.text)
      .join("")
      .trim();
  }
}

/**
 * Runs one turn, as api.js's runTurn does for Claude. `messages` already ends
 * with the user's message; the reply is appended to it in the page's own form
 * (a text block, and a "thought" block when a summary of the thinking came).
 * If the turn fails or is stopped, `messages` is left as it was.
 *
 * on.text(delta), on.thinking(delta), on.reset() when what was streamed is void.
 */
export async function runTurn({ key, base, model, effort, system, messages, showThinking, on, signal }) {
  const url = `${(base || DEFAULT_BASE).replace(/\/+$/, "")}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
  const contents = toContents(messages);
  if (!contents.length) throw new GeminiError("보낼 메시지가 없습니다.");
  let thinking = true;
  let tries = 0;
  for (;;) {
    const body = {
      systemInstruction: { parts: [{ text: String(system || "") }] },
      contents,
      generationConfig: {
        maxOutputTokens: MAX_TOKENS,
        ...(thinking ? { thinkingConfig: { thinkingLevel: LEVELS[effort] || "MEDIUM", ...(showThinking ? { includeThoughts: true } : {}) } } : {}),
      },
    };
    let response;
    try {
      response = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body), signal });
    } catch (err) {
      if (signal?.aborted) throw err;
      throw new GeminiError("Gemini에 연결하지 못했습니다. 네트워크를 확인해 주세요. 계속 이러면 브라우저에서 직접 부르는 것이 막힌 것일 수 있습니다.");
    }
    if (!response.ok) {
      const err = await failure(response);
      // A model that does not take this thinking setting: asked once more without it.
      if (response.status === 400 && thinking && /thinking|thought/i.test(err.detail)) {
        thinking = false;
        continue;
      }
      if ((response.status === 500 || response.status === 503) && tries++ < 2) {
        await pause(1500 * tries, signal);
        continue;
      }
      throw err;
    }

    let text = "";
    let thought = "";
    let finish = "";
    let blocked = "";
    let usage = null;
    let version = "";
    let failed = null;
    let unread = 0;
    try {
      unread = await readEvents(response, (chunk) => {
        if (chunk?.error) {
          failed = new GeminiError(`Gemini 오류: ${String(chunk.error.message || chunk.error.code || "내용 없음").slice(0, 300)}`);
          return;
        }
        if (typeof chunk?.promptFeedback?.blockReason === "string") blocked = chunk.promptFeedback.blockReason;
        if (chunk?.usageMetadata) usage = chunk.usageMetadata;
        if (typeof chunk?.modelVersion === "string") version = chunk.modelVersion;
        const candidate = chunk?.candidates?.[0];
        for (const part of Array.isArray(candidate?.content?.parts) ? candidate.content.parts : []) {
          if (typeof part?.text !== "string" || !part.text) continue;
          if (part.thought === true) {
            thought += part.text;
            on.thinking?.(part.text);
          } else {
            text += part.text;
            on.text?.(part.text);
          }
        }
        if (typeof candidate?.finishReason === "string") finish = candidate.finishReason;
      });
    } catch (err) {
      if (text || thought) on.reset?.();
      if (signal?.aborted) throw err;
      throw new GeminiError("답을 받는 중에 연결이 끊겼습니다. 다시 보내 주세요.");
    }
    const drop = (err) => {
      if (text || thought) on.reset?.();
      return err;
    };
    if (failed) throw drop(failed);
    const why = (reason) => `${STOPPED[reason] || reason}`;
    if (blocked && !text.trim()) throw drop(new GeminiError(`Gemini가 이 요청을 받지 않았습니다 (${why(blocked)}). 메시지를 바꿔서 다시 보내 주세요.`));
    // The stream ended with no word of why: it was cut off on the way.
    if (!finish) throw drop(new GeminiError("답을 받는 중에 연결이 끊겼습니다. 다시 보내 주세요."));
    if (!text.trim()) {
      if (finish === "MAX_TOKENS") throw drop(new GeminiError("답을 쓰기 전에 길이 한도에 닿았습니다. 생각 깊이를 낮추고 다시 보내 주세요."));
      if (finish !== "STOP") throw drop(new GeminiError(`Gemini가 답을 쓰지 않았습니다 (${why(finish)}). 메시지를 바꿔서 다시 보내 주세요.`));
      throw drop(new GeminiError("답이 비어 있습니다."));
    }
    let note = "";
    if (finish === "MAX_TOKENS") note = "답이 길이 한도에서 잘렸습니다.";
    else if (finish !== "STOP") note = `Gemini가 답을 도중에 멈췄습니다 (${why(finish)}).`;
    if (unread) note = `${note} 받는 중에 읽지 못한 조각이 있어 답의 일부가 빠졌을 수 있습니다.`.trim();

    const cached = count(usage?.cachedContentTokenCount);
    messages.push({ role: "assistant", content: [...(thought.trim() ? [{ type: "thought", text: thought }] : []), { type: "text", text }] });
    return {
      usage: { input: Math.max(0, count(usage?.promptTokenCount) - cached), output: count(usage?.candidatesTokenCount) + count(usage?.thoughtsTokenCount), cacheRead: cached, cacheWrite: 0 },
      note,
      model: (isGemini(version) ? version : model).slice(0, 80),
    };
  }
}
