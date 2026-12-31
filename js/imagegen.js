// Images made for a chat by an image model, with the user's own key for it,
// straight from the browser. A character's portrait can go along as the
// reference the new image is drawn from. Three makers are known; which one, and
// which of its models, is the user's choice.

export const PROVIDERS = {
  gemini: {
    name: "Google Gemini (Nano Banana)",
    base: "https://generativelanguage.googleapis.com",
    keyHint: "AIza…",
    models: [
      { id: "gemini-nano-banana-3", name: "Nano Banana 3" },
      { id: "gemini-3-pro-image", name: "Nano Banana Pro" },
      { id: "gemini-nano-banana-2.1", name: "Nano Banana 2.1" },
      { id: "gemini-3.1-flash-image", name: "Nano Banana 2" },
    ],
  },
  openai: {
    name: "OpenAI (GPT Image)",
    base: "https://api.openai.com",
    keyHint: "sk-…",
    models: [
      { id: "gpt-image-2.6-sunburst", name: "GPT Image 2.6 Sunburst (세밀)" },
      { id: "gpt-image-2.6-flare", name: "GPT Image 2.6 Flare (빠름)" },
      { id: "gpt-image-2.5-sunburst", name: "GPT Image 2.5 Sunburst" },
    ],
  },
  // One key for many makers' models, paid from one balance. Prices as listed on 2026-12-31, for one drawing at the size asked for here.
  shuut: {
    name: "shuut (여러 모델)",
    base: "https://shuut.ai",
    keyHint: "shuut_sk_…",
    models: [
      { id: "alibaba/qwen-image-3.5", name: "Qwen Image 3.5 (2크레딧)" },
      { id: "meta/muse-image-2", name: "Muse Image 2 (2크레딧)" },
      { id: "bytedance/seedream-5.5", name: "Seedream 5.5 (3크레딧)" },
      { id: "krea/v3", name: "Krea 3 (3크레딧)" },
      { id: "bfl/flux-3.1-image", name: "FLUX 3.1 Image (4크레딧)" },
      { id: "google/nano-banana-3", name: "Nano Banana 3 (5크레딧)" },
      { id: "openai/gpt-image-2.6", name: "GPT Image 2.6 Sunburst (약 6크레딧)" },
      { id: "midjourney/v9", name: "Midjourney V9 (10크레딧)" },
      { id: "midjourney/niji-8", name: "Niji 8 애니메이션풍 (20크레딧)" },
      { id: "bytedance/seedream-5.5-uncensored", name: "Seedream 5.5 Uncensored 18+ (12크레딧, 구독 필요)" },
    ],
  },
};
/** The shapes an image can be asked in: what each maker calls it. */
export const SHAPES = {
  portrait: { name: "세로 (3:4)", gemini: "3:4", openai: "1024x1536", shuut: "3:4" },
  square: { name: "정사각", gemini: "1:1", openai: "1024x1024", shuut: "1:1" },
  landscape: { name: "가로 (16:9)", gemini: "16:9", openai: "1536x1024", shuut: "16:9" },
};

export const providerOf = (settings) => (Object.hasOwn(PROVIDERS, settings.imageProvider) ? settings.imageProvider : "gemini");
// The chat's Gemini key serves for pictures too, but only where both go to the same address.
const sameGeminiHost = (settings) => String(settings.geminiBase || "").trim().replace(/\/+$/, "") === String(settings.imageBaseGemini || "").trim().replace(/\/+$/, "");
export const imageKey = (settings, provider = providerOf(settings)) =>
  (provider === "openai" ? settings.imageKeyOpenAI : provider === "shuut" ? settings.imageKeyShuut : settings.imageKeyGemini || (sameGeminiHost(settings) ? settings.geminiKey : "")) || "";
export const imageModel = (settings, provider = providerOf(settings)) =>
  String((provider === "openai" ? settings.imageModelOpenAI : provider === "shuut" ? settings.imageModelShuut : settings.imageModelGemini) || PROVIDERS[provider].models[0].id).trim();
const baseOf = (settings, provider) => String((provider === "openai" ? settings.imageBaseOpenAI : provider === "shuut" ? settings.imageBaseShuut : settings.imageBaseGemini) || PROVIDERS[provider].base).replace(/\/+$/, "");

/** What went wrong, in words for the user. `refused` when the maker would not draw it. */
export class ImageError extends Error {
  constructor(message, { refused = false, status = 0, link = "" } = {}) {
    super(message);
    this.link = /^https:\/\//.test(link) ? link : ""; // somewhere for the user to go about it
    this.refused = refused;
    this.status = status;
  }
}

const KINDS = ["image/png", "image/jpeg", "image/webp"];
const said = (x) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, 300) : "");
const unreachable = (name) => new ImageError(`${name}에 연결하지 못했습니다. 네트워크를 확인해 주세요. 계속 이러면 이 서비스가 브라우저에서 직접 부르는 것을 막고 있을 수 있습니다.`);

async function problem(response, name) {
  const body = await response.json().catch(() => ({}));
  const error = body?.error ?? body;
  const text = said(error?.message) || said(body?.message);
  const code = said(error?.code) || said(error?.status);
  if (response.status === 401 || response.status === 403) return new ImageError(`${name} 키가 거부됐습니다. 설정에서 키와 권한을 확인해 주세요.${text ? ` (${text})` : ""}`, { status: response.status });
  if (response.status === 429) return new ImageError(`${name} 사용 한도에 걸렸습니다. 잠시 뒤에 다시 해 보거나 요금제를 확인해 주세요.${text ? ` (${text})` : ""}`, { status: 429 });
  if (/moderation|safety|policy|blocked|prohibited/i.test(`${code} ${text}`)) return new ImageError(`${name}가 이 그림을 그리지 않았습니다.${text ? ` (${text})` : ""}`, { refused: true, status: response.status });
  if (response.status === 404) return new ImageError(`${name}에 그런 모델이 없습니다. 설정에서 모델 이름을 확인해 주세요.${text ? ` (${text})` : ""}`, { status: 404 });
  return new ImageError(`${name} 오류 ${response.status}${text ? `: ${text}` : ""}`, { status: response.status });
}

const fromBase64 = (data, type) => {
  let raw;
  try {
    // Some answers carry the web-safe alphabet, or a "data:" head.
    raw = atob(String(data).replace(/^data:[^,]*,/, "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/"));
  } catch {
    throw new ImageError("받은 그림을 읽지 못했습니다. 다시 만들어 보세요.");
  }
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new Blob([bytes], { type: KINDS.includes(type) ? type : "image/png" });
};

async function gemini(settings, { prompt, reference, shape }, signal) {
  const name = "Gemini";
  const input = [{ type: "text", text: prompt }, ...(reference ? [{ type: "image", mime_type: reference.type, data: reference.data }] : [])];
  const body = JSON.stringify({ model: imageModel(settings, "gemini"), input, response_format: { type: "image", aspect_ratio: SHAPES[shape].gemini, image_size: "1K" } });
  const ask = (more) =>
    fetch(`${baseOf(settings, "gemini")}/v1beta/interactions`, { method: "POST", headers: { "x-goog-api-key": imageKey(settings, "gemini"), "content-type": "application/json", ...more }, body, signal });
  let response;
  try {
    response = await ask({ "api-revision": "2026-05-20" });
  } catch (err) {
    if (signal?.aborted) throw err;
    // A header a browser may not be let to send: asked again without it.
    response = await ask({}).catch((again) => {
      if (signal?.aborted) throw again;
      throw unreachable(name);
    });
  }
  if (!response.ok) throw await problem(response, name);
  const done = await response.json().catch(() => ({}));
  const blocks = [done?.output_image, ...(Array.isArray(done?.steps) ? done.steps : []).flatMap((step) => (Array.isArray(step?.content) ? step.content : []))].filter(Boolean);
  const image = blocks.find((b) => typeof b.data === "string" && b.data && (b.type === "image" || b === done.output_image));
  if (image) return fromBase64(image.data, image.mime_type);
  // No image came: what it said instead, which is usually why.
  const words = said(blocks.find((b) => b.type === "text" && b.text)?.text) || said(done?.output_text);
  throw new ImageError(`Gemini가 그림을 보내지 않았습니다. 내용 때문에 그리지 않았을 수 있습니다.${words ? ` (${words})` : ""}`, { refused: true });
}

async function openai(settings, { prompt, reference, shape }, signal) {
  const name = "OpenAI";
  const headers = { authorization: `Bearer ${imageKey(settings, "openai")}` };
  const fields = { model: imageModel(settings, "openai"), prompt, size: SHAPES[shape].openai };
  let request;
  if (reference) {
    // With a picture to draw from, it is an edit, and the picture goes as a file.
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    form.append("image[]", fromBase64(reference.data, reference.type), `reference.${reference.type.split("/")[1]}`);
    request = [`${baseOf(settings, "openai")}/v1/images/edits`, { method: "POST", headers, body: form, signal }];
  } else {
    request = [`${baseOf(settings, "openai")}/v1/images/generations`, { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(fields), signal }];
  }
  const response = await fetch(...request).catch((err) => {
    if (signal?.aborted) throw err;
    throw unreachable(name);
  });
  if (!response.ok) throw await problem(response, name);
  const done = await response.json().catch(() => ({}));
  const data = done?.data?.[0]?.b64_json;
  if (typeof data !== "string" || !data) throw new ImageError("OpenAI가 그림을 보내지 않았습니다.");
  return fromBase64(data, `image/${done.output_format === "jpeg" || done.output_format === "webp" ? done.output_format : "png"}`);
}

// --- shuut: a job is handed in, asked after until it is done, and its picture fetched ---

const SHUUT_CAP = 30; // credits (US$0.01 each): a job that would cost more is not begun
const SHUUT_WAIT = 8 * 60 * 1000;
const SHUUT_ANSWER = 60 * 1000; // for any one answer; asking after a job waits 20 seconds at most over there
/** Runs `work` with a signal that ends with the given one, or after `ms`. */
async function within(ms, signal, work) {
  const own = new AbortController();
  const stop = () => own.abort(signal.reason);
  if (signal?.aborted) stop();
  signal?.addEventListener("abort", stop, { once: true });
  const timer = setTimeout(() => own.abort(new Error("no answer in time")), ms);
  try {
    return await work(own.signal);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}
const pause = (ms, signal) =>
  new Promise((ok, no) => {
    if (signal?.aborted) return no(signal.reason);
    const end = () => (clearTimeout(timer), no(signal.reason));
    const timer = setTimeout(() => (signal?.removeEventListener("abort", end), ok()), ms);
    signal?.addEventListener("abort", end, { once: true });
  });

const SHUUT_SAYS = {
  uncensored_plan: "이 18+ 모델은 shuut 구독(Plus 이상)이 있어야 쓸 수 있습니다. 링크에서 요금제를 볼 수 있습니다. 이번 요청으로 빠진 크레딧은 없습니다.",
  insufficient_balance: "shuut 크레딧이 모자랍니다. shuut에서 충전한 뒤 다시 해 주세요. 이번 요청으로 빠진 크레딧은 없습니다.",
  media_consent_required: "기준 사진을 보내려면 shuut 사이트에서 미디어 올리기 동의를 한 번 해야 합니다. 링크에서 동의한 뒤 다시 해 주세요.",
  max_cost_exceeded: `이 모델은 한 번에 ${SHUUT_CAP}크레딧이 넘어서 만들지 않았습니다. 빠진 크레딧은 없습니다.`,
  model_retired: "shuut에서 없어진 모델입니다. 설정에서 다른 모델을 골라 주세요.",
  concurrency_limit: "shuut에서 동시에 만들 수 있는 수가 찼습니다. 앞의 그림이 끝난 뒤 다시 해 주세요.",
  upload_daily_cap: "shuut에 오늘 올릴 수 있는 사진 수를 다 썼습니다.",
  country_blocked: "이 지역에서는 shuut을 쓸 수 없다고 합니다.",
};
async function shuutProblem(response) {
  const body = await response.clone().json().catch(() => ({}));
  const code = said(body?.error?.code);
  const link = said(body?.error?.consent_url || body?.error?.pricing_url);
  const err = Object.hasOwn(SHUUT_SAYS, code) ? new ImageError(SHUUT_SAYS[code], { status: response.status, link }) : await problem(response, "shuut");
  err.code = code;
  return err;
}

// What each model takes, as shuut lists it (open to all, no key), and the pictures already handed in: for as long as the page is open.
const shuutModels = new Map();
const shuutFiles = new Map();

async function shuut(settings, { prompt, reference, shape }, signal) {
  const base = baseOf(settings, "shuut");
  const model = imageModel(settings, "shuut");
  const auth = { authorization: `Bearer ${imageKey(settings, "shuut")}` };
  // An answer is read to its end within the time given, so nothing here waits for ever.
  const call = (path, options = {}, stop = signal) =>
    within(SHUUT_ANSWER, stop, async (own) => {
      const response = await fetch(`${base}/v1${path}`, { ...options, signal: own });
      return new Response(await response.arrayBuffer(), { status: response.status, headers: response.headers });
    }).catch((err) => {
      if (stop?.aborted) throw err;
      throw unreachable("shuut");
    });
  const cancel = (id) => fetch(`${base}/v1/generations/${encodeURIComponent(id)}/cancel`, { method: "POST", headers: auth }).catch(() => {});
  const perhapsMade = (why) =>
    new ImageError(`${why} 그림은 이미 만들어지고 있을 수 있습니다. 다시 만들기 전에 shuut의 에셋 화면을 확인해 주세요. 크레딧이 두 번 빠질 수 있습니다.`, { link: "https://shuut.ai" });

  const known = `${base} ${model}`;
  if (!shuutModels.has(known)) {
    const response = await call(`/models/${model.split("/").map(encodeURIComponent).join("/")}`);
    if (!response.ok) throw await shuutProblem(response);
    shuutModels.set(known, await response.json().catch(() => ({})));
  }
  const about = shuutModels.get(known);
  const takes = about?.input_schema?.properties ?? {};
  if (about?.kind !== "image" || !takes.prompt) throw new ImageError("글로 그림을 그리는 모델이 아닙니다. 설정에서 다른 모델을 골라 주세요.");
  if (about.available === false) throw new ImageError("shuut에서 지금 쓸 수 없는 모델입니다. 설정에서 다른 모델을 골라 주세요.");

  const withPicture = reference && takes.images;
  const handIn = async () => {
    const mark = `${base} ${auth.authorization} ${reference.data}`;
    if (!shuutFiles.has(mark)) {
      const response = await call("/files", { method: "POST", headers: { ...auth, "content-type": reference.type }, body: fromBase64(reference.data, reference.type) });
      if (!response.ok) throw await shuutProblem(response);
      const id = (await response.json().catch(() => ({})))?.id;
      if (typeof id !== "string" || !id) throw new ImageError("shuut에 기준 사진을 올리지 못했습니다.");
      shuutFiles.set(mark, id);
    }
    return { id: shuutFiles.get(mark), forget: () => shuutFiles.delete(mark) };
  };

  // A model that takes no picture is not told of one.
  const words = withPicture || !reference ? prompt : prompt.replace(/^The attached picture shows[^\n]*\n+/, "");
  const sizes = takes.resolution?.enum;
  const input = {
    prompt: words.slice(0, takes.prompt.maxLength || 2000),
    ...(!takes.aspect_ratio?.enum || takes.aspect_ratio.enum.includes(SHAPES[shape].shuut) ? { aspect_ratio: SHAPES[shape].shuut } : {}),
    ...(sizes?.includes("1K") ? { resolution: "1K" } : {}),
    ...(takes.num_outputs?.default === 1 ? { num_outputs: 1 } : {}),
    // Drawn from the words as they are, not from a rewriting of them.
    ...(takes.enhance_prompt ? { enhance_prompt: false } : {}),
  };

  let job;
  for (let again = false; ; again = true) {
    const picture = withPicture ? await handIn() : null;
    const request = {
      method: "POST",
      // The same key on a second try: a request whose answer was lost is not paid for twice.
      headers: { ...auth, "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify({ model, input: picture ? { ...input, images: [picture.id] } : input, max_cost_credits: SHUUT_CAP }),
    };
    if (signal?.aborted) throw signal.reason;
    // Not broken off when the user stops: the answer names the job, which can then be called off.
    const asked = call("/generations", request, null).catch(async () => {
      await pause(1500);
      return call("/generations", request, null).catch(() => {
        throw perhapsMade("shuut의 답을 받지 못했습니다.");
      });
    });
    let onStop;
    const stopped = new Promise((_, no) => signal?.addEventListener("abort", (onStop = () => no(signal.reason)), { once: true }));
    const response = await Promise.race([asked, stopped])
      .catch((err) => {
        if (signal?.aborted) asked.then((late) => (late.ok ? late.json() : null)).then((late) => late?.id && cancel(late.id)).catch(() => {});
        throw err;
      })
      .finally(() => signal?.removeEventListener("abort", onStop));
    if (response.ok) {
      job = await response.json().catch(() => null);
      break;
    }
    const err = await shuutProblem(response);
    if (err.code !== "file_not_found" || again || !picture) throw err;
    picture.forget(); // deleted over there: handed in once more
  }
  if (typeof job?.id !== "string" || !job.id) throw perhapsMade("shuut의 답을 읽지 못했습니다.");

  const at = `/generations/${encodeURIComponent(job.id)}`;
  try {
    const until = Date.now() + SHUUT_WAIT;
    let missed = 0;
    while (!["completed", "failed", "canceled"].includes(job.status)) {
      if (Date.now() > until) throw perhapsMade("shuut에서 그림이 아직 끝나지 않았습니다.");
      if (job.unconfirmed) await pause(Math.min(60, Number(job.poll_after_seconds) || 10) * 1000, signal);
      const began = Date.now();
      const response = await call(`${at}?wait=20`, { headers: auth }).catch((err) => {
        if (signal?.aborted) throw err;
        if (++missed > 5) throw perhapsMade("shuut에 연결이 끊겨 그림이 됐는지 알 수 없습니다.");
        return null;
      });
      if (response?.ok) {
        missed = 0;
        job = (await response.json().catch(() => null)) || job;
      } else if (response) {
        if ((response.status < 500 && response.status !== 429) || ++missed > 5) throw perhapsMade(`그림이 됐는지 shuut에서 확인하지 못했습니다 (오류 ${response.status}).`);
        await pause(Math.min(30, Number(response.headers.get("retry-after")) || 3) * 1000, signal);
      }
      // An answer that did not wait: not asked again at once.
      if (Date.now() - began < 1000) await pause(1500, signal);
    }
  } catch (err) {
    // Stopped by the user: called off over there too, which gives the credits back if it had not begun.
    if (signal?.aborted) cancel(job.id);
    throw err;
  }
  if (job.status !== "completed") {
    const code = said(job.error?.code);
    const why = said(job.error?.message);
    const refused = /blocked/.test(code) || code === "upstream_rejected";
    throw new ImageError(`${refused ? "shuut이 이 그림을 그리지 않았습니다." : "shuut에서 그림을 만들지 못했습니다."} 크레딧은 돌려준다고 합니다.${why ? ` (${why})` : ""}`, { refused });
  }
  const made = (Array.isArray(job.outputs) ? job.outputs : []).find((o) => o?.type === "image" && typeof o.url === "string");
  if (!made) throw new ImageError("shuut이 그림을 보내지 않았습니다.");
  // The picture is paid for by now: where it cannot be read from here, the way to it is given.
  const lost = () => new ImageError("그림은 만들어졌지만 이 페이지로 가져오지 못했습니다. 링크에서 24시간 동안 볼 수 있고, shuut의 에셋 화면에도 있습니다.", { link: made.url });
  const bytes = await within(2 * SHUUT_ANSWER, signal, async (own) => {
    const file = await fetch(made.url, { signal: own });
    return file.ok ? file.blob() : null;
  }).catch((err) => {
    if (signal?.aborted) throw err;
    return null;
  });
  if (!bytes) throw lost();
  const type = [bytes.type, made.mime].find((t) => KINDS.includes(t));
  if (!type) throw lost();
  return new Blob([bytes], { type });
}

/**
 * One image for a prompt, as a Blob. `reference` is a picture to draw from,
 * {type, data: base64}, or nothing; `shape` one of SHAPES.
 */
export async function makeImage(settings, { prompt, reference = null, shape = "portrait" }, signal) {
  const provider = providerOf(settings);
  if (!imageKey(settings, provider)) throw new ImageError("설정에 이미지 생성 키를 넣어야 합니다.");
  const text = String(prompt ?? "").trim();
  if (!text) throw new ImageError("무엇을 그릴지 적어 주세요.");
  const ask = { prompt: text.slice(0, 8000), reference, shape: Object.hasOwn(SHAPES, shape) ? shape : "portrait" };
  return provider === "openai" ? openai(settings, ask, signal) : provider === "shuut" ? shuut(settings, ask, signal) : gemini(settings, ask, signal);
}
