// Images made for a chat by an image model, with the user's own key for it,
// straight from the browser. A character's portrait can go along as the
// reference the new image is drawn from. Two makers are known; which one, and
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
};
/** The shapes an image can be asked in: what each maker calls it. */
export const SHAPES = {
  portrait: { name: "세로 (3:4)", gemini: "3:4", openai: "1024x1536" },
  square: { name: "정사각", gemini: "1:1", openai: "1024x1024" },
  landscape: { name: "가로 (16:9)", gemini: "16:9", openai: "1536x1024" },
};

export const providerOf = (settings) => (Object.hasOwn(PROVIDERS, settings.imageProvider) ? settings.imageProvider : "gemini");
// The chat's Gemini key serves for pictures too, but only where both go to the same address.
const sameGeminiHost = (settings) => String(settings.geminiBase || "").trim().replace(/\/+$/, "") === String(settings.imageBaseGemini || "").trim().replace(/\/+$/, "");
export const imageKey = (settings, provider = providerOf(settings)) =>
  (provider === "openai" ? settings.imageKeyOpenAI : settings.imageKeyGemini || (sameGeminiHost(settings) ? settings.geminiKey : "")) || "";
export const imageModel = (settings, provider = providerOf(settings)) =>
  String((provider === "openai" ? settings.imageModelOpenAI : settings.imageModelGemini) || PROVIDERS[provider].models[0].id).trim();
const baseOf = (settings, provider) => String((provider === "openai" ? settings.imageBaseOpenAI : settings.imageBaseGemini) || PROVIDERS[provider].base).replace(/\/+$/, "");

/** What went wrong, in words for the user. `refused` when the maker would not draw it. */
export class ImageError extends Error {
  constructor(message, { refused = false, status = 0 } = {}) {
    super(message);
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
  return provider === "openai" ? openai(settings, ask, signal) : gemini(settings, ask, signal);
}
