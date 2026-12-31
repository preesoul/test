// Talks to the Claude API from the browser with the official SDK.

import Anthropic from "../vendor/anthropic-sdk.js?v=10a7bc3c2c";

export { Anthropic };

export const DEFAULT_MODEL = "claude-opus-5-6";
const MAX_TOKENS = 64000;
// Model calls in one turn, whatever the server answers.
const MAX_REQUESTS = 12;
// Models that reject output_config.effort.
export const NO_EFFORT = /^claude-(haiku-4-5|sonnet-4-5|opus-4-1|opus-4-0|sonnet-4-0|3)/;
// Models that take the server-side refusal fallback.
const FALLBACK_MODELS = /^claude-(fable-5-[12]|opus-5(-[56])?|sonnet-5-[56])$/;
const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export function makeClient({ apiKey, baseURL }) {
  // The key is the user's own, typed into this page and kept in this browser.
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true, ...(baseURL ? { baseURL } : {}) });
}

export async function listModels(client) {
  const out = [];
  for await (const m of client.models.list()) out.push({ id: m.id, name: m.display_name || m.id });
  return out;
}

const isThinking = (block) => block.type === "thinking" || block.type === "redacted_thinking";
const hasThinking = (messages) =>
  messages.some((m) => Array.isArray(m.content) && m.content.some(isThinking));

// A 400 that is about replayed thinking blocks, as opposed to any other 400.
// The API's own wording is read, not the SDK's message, which also carries the request path.
const aboutThinking = (err) => /thinking|signature|prefix/i.test(err.error?.error?.message ?? err.message ?? "");

/**
 * Drops every thinking block: the one-time recovery when the API rejects
 * replayed ones. Returns what to call to put them back if the turn still fails.
 */
function stripThinking(messages) {
  const before = messages.map((m) => m.content);
  for (const m of messages) {
    if (m.role === "assistant" && Array.isArray(m.content)) m.content = m.content.filter((b) => !isThinking(b));
  }
  return () => before.forEach((content, i) => messages[i] && (messages[i].content = content));
}

/**
 * What to send back of an assistant turn. When a refusal fallback took over
 * mid-turn, the refused model's thinking before the last `fallback` block is
 * not replayed. No tools are sent, so a tool request is never kept either.
 */
function replayable(content) {
  const cut = content.map((b) => b.type).lastIndexOf("fallback");
  return content.filter((b, i) => b.type !== "tool_use" && (i >= cut || !isThinking(b)));
}

// Number(): a count is drawn on the page, so it must be a number whatever the server sent.
const count = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0);
const addUsage = (sum, u) => {
  if (!u) return;
  sum.input += count(u.input_tokens);
  sum.output += count(u.output_tokens);
  sum.cacheRead += count(u.cache_read_input_tokens);
  sum.cacheWrite += count(u.cache_creation_input_tokens);
};

/** A model's name without the date or the alias at its end: claude-x-20260101 and claude-x-latest are claude-x. */
const plainModel = (id) => id.replace(/-(?:\d{8}|latest)$/, "");
/** Why a model refused, as far as the API says. */
function whyRefused(message) {
  const d = message.stop_details;
  const text = [d?.category, d?.explanation].filter((x) => typeof x === "string" && x.trim()).join(": ");
  return text ? text.replace(/\s+/g, " ").slice(0, 300) : "이유는 알려 주지 않음";
}

/**
 * Runs one turn. `messages` already ends with the user's message; the reply
 * is appended to it. If the turn fails or is stopped, `messages` is cut back
 * to where it started.
 *
 * on.text(delta), on.thinking(delta), on.reset() when what was streamed is void.
 */
export async function runTurn({ client, model, effort, system, messages, fallbacks, showThinking, on, signal }) {
  const start = messages.length;
  const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  let restore = null;
  let retries = 0;
  let requests = 0;
  let note = "";
  const withFallback = fallbacks && FALLBACK_MODELS.test(model);

  try {
    for (;;) {
      const params = {
        model,
        max_tokens: MAX_TOKENS,
        system,
        // What another maker's model left in the chat for the page to show is not Claude's to read.
        // A message that held nothing else is left out whole: an empty one would be refused.
        messages: messages.flatMap((m) => {
          if (!Array.isArray(m.content) || !m.content.some((b) => b.type === "thought")) return [m];
          const content = m.content.filter((b) => b.type !== "thought");
          return content.length ? [{ ...m, content }] : [];
        }),
        cache_control: { type: "ephemeral" },
        ...(NO_EFFORT.test(model) ? {} : { output_config: { effort } }),
        // The model thinks either way; this only asks for a readable summary of it.
        ...(showThinking && !NO_EFFORT.test(model) ? { thinking: { type: "adaptive", display: "summarized" } } : {}),
        ...(withFallback ? { betas: [FALLBACK_BETA], fallbacks: "default" } : {}),
      };
      if (++requests > MAX_REQUESTS) throw new Error("응답이 끝나지 않아 멈췄습니다. 다시 보내 주세요.");
      const stream = client.beta.messages.stream(params, { signal });
      let streamed = "";
      stream.on("text", (delta) => {
        streamed += delta;
        on.text?.(delta);
      });
      stream.on("thinking", (delta) => on.thinking?.(delta));

      let message;
      try {
        message = await stream.finalMessage();
        retries = 0;
      } catch (err) {
        if (streamed) on.reset?.();
        if (signal?.aborted) throw err;
        if (err instanceof Anthropic.BadRequestError && !restore && aboutThinking(err) && hasThinking(messages)) {
          // Replayed thinking blocks the API no longer accepts for this history.
          restore = stripThinking(messages);
          continue;
        }
        // A stream that could not be parsed: ask again. API errors, dropped
        // connections included, have had the SDK's own retries.
        if (err instanceof Anthropic.APIError || retries++ >= 2) throw err;
        continue;
      }
      addUsage(usage, message.usage);

      const content = replayable(message.content);
      if (message.stop_reason === "pause_turn") {
        messages.push({ role: "assistant", content });
        continue;
      }
      if (message.stop_reason === "refusal") {
        const who = message.model || model;
        const why = whyRefused(message);
        // What was written before the refusal stays, and is said to be cut off there. Its thinking is not whole, and goes.
        const written = message.content.filter((b) => b.type === "text" && b.text.trim()).map((b) => ({ type: "text", text: b.text }));
        if (!written.length && streamed.trim()) written.push({ type: "text", text: streamed });
        // Written in the part of this answer before a pause: that is in the history already.
        const earlier = !written.length && messages.at(-1)?.role === "assistant" && messages.at(-1).content.some((b) => b.type === "text" && b.text.trim());
        if (!written.length && !earlier) throw new Error(`${who}이(가) 이 요청을 거절했습니다 (${why}). 한 글자도 쓰지 않았습니다. 메시지를 바꾸거나 다른 모델로 다시 보내 주세요.`);
        if (written.length) messages.push({ role: "assistant", content: written });
        return { usage, refused: true, model: message.model, note: `${who}이(가) 여기서 답을 거절했습니다 (${why}). 거절하기 전까지 쓴 글은 지우지 않고 남겼습니다. 다음 답도 거절되면 '되돌리기'로 이 답을 지우고 다시 보내 보세요.` };
      }
      if (message.stop_reason === "max_tokens") note = "답이 길이 한도에서 잘렸습니다.";
      if (!content.some((b) => b.type === "text" && b.text.trim())) {
        throw new Error(note || `답이 비어 있습니다 (${message.stop_reason}).`);
      }
      // Another model took over because the one picked refused: said, and not only seen from the name.
      if (withFallback && (message.content.some((b) => b.type === "fallback") || (message.model && plainModel(message.model) !== plainModel(model)))) {
        note = `${model}이(가) 이 답을 거절해서 ${message.model || "다른 모델"}이(가) 대신 썼습니다. ${note}`.trim();
      }
      messages.push({ role: "assistant", content });
      return { usage, note, model: message.model };
    }
  } catch (err) {
    messages.length = start;
    restore?.();
    throw err;
  }
}

/** One short answer to one question, not streamed. */
export async function askOnce({ client, model, system, content, signal }) {
  const message = await client.messages.create(
    { model, max_tokens: 8000, system, messages: [{ role: "user", content }], ...(NO_EFFORT.test(model) ? {} : { output_config: { effort: "low" } }) },
    { signal, maxRetries: 1 },
  );
  if (message.stop_reason === "refusal") throw new Error(`${message.model || model}이(가) 답을 거절했습니다 (${whyRefused(message)}).`);
  return message.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
}

/** A message for the user, in Korean, for whatever the API threw. */
export function explain(err) {
  if (err instanceof Anthropic.AuthenticationError) return "API 키가 거부됐습니다. 설정에서 키를 확인해 주세요.";
  if (err instanceof Anthropic.PermissionDeniedError) return "이 키로는 이 모델을 쓸 수 없습니다. 설정에서 다른 모델을 골라 주세요.";
  if (err instanceof Anthropic.NotFoundError) return "모델을 찾을 수 없습니다. 설정에서 모델 목록을 다시 불러와 주세요.";
  if (err instanceof Anthropic.RateLimitError) return "요청 한도에 걸렸습니다. 잠시 뒤에 다시 보내 주세요.";
  if (err instanceof Anthropic.BadRequestError) return `요청이 거절됐습니다: ${err.message}`;
  if (err instanceof Anthropic.APIConnectionError) return "API에 연결하지 못했습니다. 네트워크와 설정의 API 주소를 확인해 주세요.";
  if (err instanceof Anthropic.APIError) return `API 오류 ${err.status ?? ""}: ${err.message}`;
  return err?.message || String(err);
}
