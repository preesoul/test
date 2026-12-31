// What a character card says, without the machinery around it. Cards are written for RisuAI, and carry far more than
// a character: orders to the model (how long, in what format, what never to write), status windows and made-up web
// pages, slash commands, and little programs in {{double braces}}. Kept here are the world, the characters, the
// lorebook, and what the card says of its pictures. The card itself is stored as it came (js/charx.js): this is
// done anew each time it is read, so nothing of it is lost.
//
// All of it goes by the look of the text, and where it cannot tell it keeps.

// --- {{double braces}} ------------------------------------------------------------------

// Stands for a value only RisuAI would know while it runs. A part that hangs on one is kept.
const UNKNOWN = "\u0002";
const NONE = Object.freeze({});
const PICTURE_MACRO = /^\s*(?:img|image|asset|emotion|raw|path|inlay)::/i;
const yes = (x) => /^(?:1|true)$/i.test(String(x).trim());
const flag = (x) => (x ? "1" : "0");
const num = (x) => Number.parseFloat(x) || 0;
const key = (x) => String(x).toLowerCase().replace(/[\s_-]/g, "");

/** Where the braces opened at `at` close, or -1. */
function closing(text, at) {
  let deep = 0;
  for (let i = at; i < text.length - 1; i++) {
    if (text[i] === "{" && text[i + 1] === "{") deep++, i++;
    else if (text[i] === "}" && text[i + 1] === "}") {
      deep--, i++;
      if (!deep) return i + 1;
    }
  }
  return -1;
}
/** Parts of a macro, parted by :: outside any braces within it. */
function split(text) {
  const out = [""];
  let deep = 0;
  for (let i = 0; i < text.length; i++) {
    const two = text.slice(i, i + 2);
    if (two === "{{") deep++;
    else if (two === "}}") deep--;
    if (two === "::" && !deep) out.push(""), i++;
    else if (two === "{{" || two === "}}") (out[out.length - 1] += two), i++;
    else out[out.length - 1] += text[i];
  }
  return out;
}
/** The sums and comparisons of {{? …}}: one comparison of two sums, joined by && and ||. */
function reckon(text) {
  const sum = (x) => {
    const t = x.replace(/\s+/g, "").replace(/null/g, "0");
    if (!/^[\d.+\-*/%()]*$/.test(t) || !t) return null;
    let i = 0;
    const atom = () => {
      if (t[i] === "-") return i++, -atom();
      if (t[i] === "+") return i++, atom();
      if (t[i] === "(") {
        i++;
        const v = add();
        i++;
        return v;
      }
      const m = /^\d*\.?\d+|^\d+\.?/.exec(t.slice(i));
      if (!m) throw new Error("sum");
      i += m[0].length;
      return Number(m[0]);
    };
    const mul = () => {
      let v = atom();
      while ("*/%".includes(t[i] || " ")) {
        const op = t[i++];
        const w = atom();
        v = op === "*" ? v * w : op === "/" ? v / w : v % w;
      }
      return v;
    };
    const add = () => {
      let v = mul();
      while ("+-".includes(t[i] || " ")) v = t[i++] === "+" ? v + mul() : v - mul();
      return v;
    };
    try {
      const v = add();
      return i >= t.length && Number.isFinite(v) ? v : null;
    } catch {
      return null;
    }
  };
  const one = (x) => {
    const m = /^(.*?)(<=|>=|!=|==|=|<|>)(.*)$/s.exec(x);
    if (!m) return sum(x);
    const [a, b] = [sum(m[1]), sum(m[3])];
    if (a === null || b === null) return null;
    return Number({ "<": a < b, ">": a > b, "<=": a <= b, ">=": a >= b, "=": a === b, "==": a === b, "!=": a !== b }[m[2]]);
  };
  let any = 0;
  for (const side of text.split(/\|\|?/)) {
    const parts = side.split(/&&?/).map(one);
    if (parts.includes(null)) return UNKNOWN;
    const v = parts.length === 1 ? parts[0] : flag(parts.every(Boolean));
    if (Number(v)) return String(v);
    any = v;
  }
  return String(any);
}

/** The value of a {{macro}} that is not a block. Those that only do something on RisuAI's screen are nothing here. */
function macro(raw, env) {
  if (PICTURE_MACRO.test(raw)) return `{{${split(raw).map((x) => run(x, env)).join("::").trim()}}}`;
  if (/^\s*\/\//.test(raw) || /^\s*comment\s*:/i.test(raw)) return "";
  if (/^\s*\?/.test(raw)) {
    const said = run(raw.replace(/^\s*\?/, ""), env);
    return said.includes(UNKNOWN) ? UNKNOWN : reckon(said);
  }
  const [head, ...rest] = split(raw);
  const name = key(run(head, env));
  const args = rest.map((x) => run(x, env));
  if (["char", "bot"].includes(name)) return env.char;
  if (name === "user") return env.user;
  if (["br", "newline"].includes(name)) return "\n";
  if (["getvar", "tempvar", "gettempvar"].includes(name)) return Object.hasOwn(env.vars, args[0] ?? "") ? env.vars[args[0]] : UNKNOWN;
  // An option of the card's own is off until it is switched on, and here there is no switch.
  if (name === "getglobalvar") return /^toggle_/.test(args[0] || "") ? "0" : UNKNOWN;
  if (["chatindex", "lastmessageid", "lastmessageindex", "messageid", "role", "isfirstmsg", "isfirstmessage", "lastmessage", "lastcharmessage", "lastusermessage", "time", "date", "isotime", "isodate", "hour", "minute", "weekday", "screenwidth", "screenheight"].includes(name)) return UNKNOWN;
  // Of several, always the first: the setup reads the same on every turn.
  if (["random", "pick"].includes(name)) return args.length > 1 ? args[0] : (args[0] || "").split(",")[0].trim();
  const [a = "", b = ""] = args;
  const TESTS = {
    equal: () => flag(a === b),
    notequal: () => flag(a !== b),
    greater: () => flag(num(a) > num(b)),
    less: () => flag(num(a) < num(b)),
    greaterequal: () => flag(num(a) >= num(b)),
    lessequal: () => flag(num(a) <= num(b)),
    and: () => flag(yes(a) && yes(b)),
    or: () => flag(yes(a) || yes(b)),
    any: () => flag(args.some(yes)),
    all: () => flag(args.every(yes)),
    not: () => flag(!yes(a)),
    contains: () => flag(a.includes(b)),
    startswith: () => flag(a.startsWith(b)),
    endswith: () => flag(a.endsWith(b)),
    calc: () => reckon(a),
    trim: () => a.trim(),
    lower: () => a.toLowerCase(),
    upper: () => a.toUpperCase(),
    replace: () => a.split(b).join(args[2] ?? ""),
  };
  if (Object.hasOwn(TESTS, name)) return args.some((x) => x.includes(UNKNOWN)) ? UNKNOWN : TESTS[name]();
  return "";
}

/** Whether a block's condition holds: true, false, or null where only RisuAI could say. */
function holds(head, env) {
  const m = /^#\s*(if_pure|if|when)\b/i.exec(head);
  if (!m) return true;
  const rest = head.slice(m[0].length);
  if (m[1].toLowerCase() !== "when") {
    const said = run(rest.replace(/^\s*::/, ""), env);
    return said.includes(UNKNOWN) ? null : yes(said);
  }
  const args = (rest.trimStart().startsWith("::") ? split(rest.trimStart().slice(2)) : [rest]).map((x) => run(x, env).trim());
  while (["keep", "legacy"].includes(args[0]?.toLowerCase()) && args.length > 1) args.shift();
  const vars = (x) => (Object.hasOwn(env.vars, x) ? env.vars[x] : UNKNOWN);
  const three = (f) => (x) => (x.some((y) => y.includes(UNKNOWN)) ? null : f(...x));
  const OPS = {
    is: three((a, b) => a === b),
    isnot: three((a, b) => a !== b),
    ">": three((a, b) => num(a) > num(b)),
    "<": three((a, b) => num(a) < num(b)),
    ">=": three((a, b) => num(a) >= num(b)),
    "<=": three((a, b) => num(a) <= num(b)),
    and: three((a, b) => yes(a) && yes(b)),
    or: three((a, b) => yes(a) || yes(b)),
    vis: ([a, b]) => three((x, y) => x === y)([vars(a), b]),
    visnot: ([a, b]) => three((x, y) => x !== y)([vars(a), b]),
    tis: ([, b]) => b === "0",
    tisnot: ([, b]) => b !== "0",
  };
  if (args.length === 3 && Object.hasOwn(OPS, args[1].toLowerCase())) return OPS[args[1].toLowerCase()]([args[0], args[2]]);
  if (args.length === 2) {
    const op = args[0].toLowerCase();
    if (op === "not") return args[1].includes(UNKNOWN) ? null : !yes(args[1]);
    if (op === "toggle") return false;
    if (op === "var") return vars(args[1]).includes(UNKNOWN) ? null : yes(vars(args[1]));
  }
  if (args.length !== 1) return null;
  return args[0].includes(UNKNOWN) ? null : yes(args[0]);
}

function run(text, env, deep = 0) {
  if (!text.includes("{{") || deep > 20) return text;
  let out = "";
  let i = 0;
  while (i < text.length) {
    const at = text.indexOf("{{", i);
    if (at < 0) return out + text.slice(i);
    out += text.slice(i, at);
    const end = closing(text, at);
    if (end < 0) return out + text.slice(at).replace(/\{\{/g, "");
    const raw = text.slice(at + 2, end - 2);
    i = end;
    if (/^\s*[/:]/.test(raw) && !/^\s*\/\//.test(raw)) continue;
    if (!/^\s*#/.test(raw)) {
      out += macro(raw, env);
      continue;
    }
    // A block: to its own {{/…}}, with the {{:else}} that belongs to it.
    let level = 1;
    let other = -1;
    let after = -1;
    let j = end;
    let shut = -1;
    while (level) {
      const next = text.indexOf("{{", j);
      const stop = next < 0 ? -1 : closing(text, next);
      if (stop < 0) break;
      const inner = text.slice(next + 2, stop - 2).trim();
      if (inner.startsWith("#")) level++;
      else if (inner.startsWith("/") && !inner.startsWith("//")) level--;
      else if (level === 1 && other < 0 && /^:\s*else$/i.test(inner)) (other = next), (after = stop);
      if (!level) shut = next;
      j = stop;
    }
    if (shut < 0) continue;
    i = j;
    if (/^\s*#\s*(?:each|func|code)\b/i.test(raw)) continue;
    const held = holds(raw.trim(), env);
    if (held !== false) out += run(text.slice(end, other < 0 ? shut : other), env, deep + 1);
    else if (other >= 0) out += run(text.slice(after, shut), env, deep + 1);
  }
  return out;
}

/** A card's words with its braces worked out as RisuAI would when a chat begins. The tags that name pictures stay. */
export function plainWords(text, { char = "", user = "", vars = NONE } = {}) {
  const t = String(text || "").replace(/<char>|<bot>/gi, "{{char}}").replace(/<user>/gi, "{{user}}");
  return run(t, { char, user, vars: vars || NONE })
    .replace(/\u0002/g, "")
    .replace(/^[ \t]*@@\S[^\n]*(?:\n|$)/gm, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
/** What a text holds and does not show: branches whose condition is not met, comments, and lines for RisuAI alone. */
export function hiddenWords(text, env = {}) {
  const shown = new Set(plainWords(text, env).split("\n").map((x) => x.trim()));
  const lines = plainWords(allBranches(text), env).split("\n").map((x) => x.trim()).filter((x) => /\p{L}/u.test(x) && !shown.has(x) && ![...shown].some((y) => y.includes(x)));
  const asides = String(text || "").match(/\{\{\s*\/\/[^{}]*\}\}|^[ \t]*@@\S[^\n]*/gm) || [];
  return [lines.length && `(조건이 맞을 때만 나오는 글) ${lines.join("\n")}`, asides.length && `(RisuAI 전용 표시) ${asides.map((x) => x.trim()).join("\n")}`].filter(Boolean);
}
/** Every branch of a text, whatever its conditions say. */
export const everyWord = (text, env) => plainWords(allBranches(text), env);
const allBranches = (text) => String(text).replace(/\{\{\s*(?:#|\/(?!\/)|:)(?:[^{}]|\{\{[^{}]*(?:\{\{[^{}]*\}\}[^{}]*)*\}\})*\}\}/g, "");

// --- screens drawn in a message ------------------------------------------------------------

/** Tags some cards put a status window, a plan or a menu in: they go with all that is in them. */
const BOXES = "status|statuswindow|statusblock|statusbar|state|stats?|info|infobox|infoblock|hud|ui|panel|system|sys|think|thinking|thoughts?|analysis|plan|report|choices?|options?|menu|details|summary|style|script|svg|table|button|select|form|iframe|video|audio|twitter|tweet|sns|pictures|lore|상태창|상태|정보|속마음|선택지";
const BOX = new RegExp(`<(${BOXES})(?:\\s[^<>]*)?>[\\s\\S]*?</\\1\\s*>`, "gi");
const HTML = "a|abbr|article|aside|b|big|blockquote|body|br|button|center|code|dd|div|dl|dt|em|figure|figcaption|font|footer|h[1-6]|head|header|hr|html|i|input|label|li|link|main|mark|meta|nav|ol|p|pre|ruby|rp|rt|s|section|small|span|strike|strong|sub|sup|tbody|td|tfoot|th|thead|tr|u|ul|wbr";
const TAG = new RegExp(`</?(?:${HTML}|${BOXES})(?:\\s[^<>]*)?/?>`, "gi");
const PICTURES = /<img\b[^>]*>|\{\{\s*(?:img|image|asset|emotion|raw|path|inlay)::[^{}]+\}\}/gi;
const STATUS_WORD =
  "날짜|시간|시각|일시|장소|위치|현재 ?위치|날씨|계절|호감도|애정도|친밀도|신뢰도|흥분도|기분|감정|상태|복장|의상|옷차림|자세|속마음|속생각|생각|체력|마력|정신력|소지금|소지품|레벨|경험치|관계|행동|챕터|이벤트|추천|" +
  "date|time|day|location|place|weather|affection|affinity|favou?r(?:ability)?|trust|arousal|mood|emotion|status|state|condition|outfit|clothes|clothing|attire|pose|posture|position|inner thoughts?|hidden thinking|thoughts?|hp|mp|sp|stamina|money|gold|inventory|items?|level|lv|exp|relationship|chapter|event|today's event|recomm?e(?:n)?d";
const STATUS_LINE = new RegExp(`^[^\\p{L}\\p{N}\\n]*(?:[^\\s:：|]{1,20}(?:'s|의) )?(?:${STATUS_WORD})[^\\p{L}\\p{N}\\n:：]{0,8}[:：]`, "iu");
/** Whether a word before a colon is one of a status window's, and nobody's name. */
export const isStatusLabel = (label) => STATUS_LINE.test(`${label}:`);
const PIPED = /^[^|\n]*[:：][^|\n]*\|[^|\n]*[:：][^\n]*$/;

/** A message without its {{macros}}, but for those that name a picture. */
function withoutMacros(t) {
  let out = "";
  let i = 0;
  for (let at; (at = t.indexOf("{{", i)) >= 0; ) {
    const end = closing(t, at);
    if (end < 0) break;
    out += t.slice(i, at) + (PICTURE_MACRO.test(t.slice(at + 2, end)) ? t.slice(at, end) : "");
    i = end;
  }
  return out + t.slice(i);
}
/** Takes the outermost <div>s out whole, and leaves the pictures that were in them. */
function withoutDivs(t) {
  let out = "";
  let from = 0;
  let deep = 0;
  let began = 0;
  for (const m of t.matchAll(/<(\/?)(div|section|article|ul|ol|table)\b[^<>]*>/gi)) {
    if (!m[1]) {
      if (!deep++) (out += t.slice(from, m.index)), (began = m.index);
    } else if (deep && !--deep) {
      from = m.index + m[0].length;
      out += (t.slice(began, from).match(PICTURES) || []).map((x) => `\n${x}\n`).join("");
    }
  }
  // One that is never closed is not taken for a box.
  return out + (deep ? t.slice(began) : t.slice(from));
}
/** Runs of two and more lines of "place: …", "mood: …", and lines of such things side by side. */
function withoutStatus(t) {
  const lines = t.split("\n");
  const is = lines.map((x) => (PIPED.test(x) && x.split("|").some((y) => STATUS_LINE.test(y)) ? 2 : STATUS_LINE.test(x) ? 1 : x.trim() ? 0 : -1));
  const drop = new Set();
  for (let i = 0; i < lines.length; i++) {
    if (is[i] < 1) continue;
    let j = i;
    const run_ = [];
    while (j < lines.length && is[j] !== 0) {
      if (is[j] > 0) run_.push(j);
      j++;
    }
    if (run_.length > 1 || is[i] === 2) run_.forEach((x) => drop.add(x));
    i = j;
  }
  return drop.size ? lines.filter((_, i) => !drop.has(i)).join("\n") : t;
}
/**
 * A message without the screens a card draws in it: boxes of HTML, status windows, macros. Its words and the tags of its
 * pictures stay. `live` is for one still being written, whose last box may not be closed yet.
 */
export function scrub(text, live = false) {
  let t = String(text ?? "");
  if (/[<{]/.test(t)) {
    t = withoutMacros(t).replace(BOX, (m) => (m.match(PICTURES) || []).join("\n"));
    // The last tag may be half there, and the box it stands in not closed.
    if (live) t = t.replace(/<\/?[a-z][^<>\n]{0,300}$/i, (m) => (/^<i(?:m|mg\b|$)/i.test(m) ? m : "")).replace(new RegExp(`<(${BOXES}|div)(?:\\s[^<>]*)?>(?![\\s\\S]*</\\1)[\\s\\S]*$`, "i"), "");
    t = withoutDivs(t).replace(/<br\s*\/?>/gi, "\n").replace(TAG, "");
  }
  if (t.includes("```")) {
    t = t.replace(/```([^\n`]*)\n?([\s\S]*?)```/g, (m, _, body) => {
      const lines = body.split("\n").filter((x) => x.trim());
      return lines.filter((x) => STATUS_LINE.test(x) || x.includes("|") || /^[^:：]{1,24}[:：]/.test(x)).length >= lines.length / 2 ? "" : body;
    });
    if (live) t = t.replace(/```[^`]*$/, "");
  }
  t = withoutStatus(t);
  if (live && STATUS_LINE.test(t.slice(t.lastIndexOf("\n") + 1))) t = t.slice(0, t.lastIndexOf("\n") + 1);
  if (t === text) return t;
  t = t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
  // Where there was nothing but a screen, its words are better than an empty message.
  return t.trim() || live ? t : String(text).replace(BOX, (m) => m.replace(/<[^<>]*>/g, " ")).replace(TAG, " ").replace(/\{\{[^{}]*\}\}/g, "").trim();
}

// --- orders to the model, in the setup and the lorebook -------------------------------------

/** A line spoken to the model and not about the world: how to answer, in what form, what not to write. */
const ORDER = new RegExp(
  [
    // English
    "\\b(?:the|this|your|system) prompt\\b|\\b(?:these|above|following) prompts?\\b|\\bprompts? (?:should|must|below|above)\\b",
    "\\b(?:as|you are) an ai\\b|\\b(?:llm|large language model|ai model|ai assistant|jailbreak|uncensored|ooc|out[- ]of[- ]character)\\b",
    "\\b\\d+[ -]?tokens?\\b|\\btoken (?:limit|count|budget|length)",
    "\\b(?:your|each|every|all) (?:next |final |single )?(?:responses?|outputs?|repl(?:y|ies))\\b",
    "\\b(?:responses?|outputs?|repl(?:y|ies)) (?:should|must|that would|length|format|has to|have to)\\b",
    "(?:^|[.;:*\\-\\d)] ?)(?:always |never |do not |don't |must )+(?:output|print|generate|respond|reply|write|narrate|describe|use markdown)\\b",
    "\\brole-?play(?:ing)? (?:guidelines?|rules?|instructions?|as)\\b",
    "\\b(?:system|author'?s) (?:note|prompts?|instructions?)\\b",
    "\\b(?:do not|don't|never|avoid|refrain from) (?:writ|describ|control|decid|impersonat|narrat|assum|dictat|play|generat)\\w*\\b[^.\\n]{0,60}(?:\\buser\\b|@USER@)",
    "\\b(?:do not|don't|never|avoid|refrain from) (?:speak|act|talk|repl|respond)\\w* (?:as|for|on behalf of|in place of) (?:the )?(?:user\\b|@USER@)",
    "\\bnsfw (?:content )?(?:is |are )?(?:allowed|permitted|enabled|ok)\\b",
    "\\b(?:write|narrate|respond|reply) in (?:the )?(?:first|second|third|native|korean|japanese|english|markdown|character)\\b",
    "\\bshow,? don'?t tell\\b|\\bpurple prose\\b|\\b(?:avoid|no) (?:repetition|repetitive|repeating|clich)",
    "\\b(?:advance|progress|drive|move) the (?:plot|story|scene|narrative)\\b",
    // Korean
    "프롬프트|탈옥|마크다운|(?:너는|당신은) (?:AI|인공지능)|(?:AI|인공지능|언어 ?모델)(?:로서|는 (?:유저|사용자|반드시|항상|절대|다음))",
    "(?:매|모든|각|이번|한) ?(?:턴|답변|응답|출력)(?:은|는|을|를|의|에|마다|[ ,.]|$)",
    "(?:답변|응답|출력)(?:은|는|을|를|의|에|시|할| 시)? ?(?:때|마다|마지막|하단|상단|끝|맨|길이|분량|형식|양식|규칙|언어|직전)",
    "(?:항상|반드시|절대|무조건|꼭)[^.\\n]{0,40}(?:출력|서술|묘사)(?:하|한|할|해)",
    "(?:출력|표기|서술|묘사)(?:하십시오|하시오|하세요|하라|해라|할 것|한다\\.?$|하지 (?:마|말|않는다)|해야 한다|금지)",
    "(?:작성|답변|응답)(?:하십시오|하시오|하세요|하라|해라|할 것|하지 (?:마|말)|해야 한다|금지)",
    "(?:롤플레잉?|RP|역할극|시스템|출력|서술|문체) ?(?:규칙|지침|지시|양식|형식)",
    "(?:유저|사용자|@USER@)(?:의|를|을|가|는)? ?(?:대사|행동|말|생각|감정|심리)[^.\\n]{0,20}(?:(?:작성|서술|묘사|출력|조종|결정|사칭|생성)|대신 (?:쓰|하|말))|(?:유저|사용자|@USER@)(?:를|을)? ?사칭",
    "\\d{2,5} ?(?:자|단어|글자|토큰) ?(?:이상|이내|내외|안팎|분량|정도)",
  ].join("|"),
  "i",
);
/** Said of how far a scene may go. Whoever wrote the card decides that, and no line of it is left out as an order. */
const CONTENT =
  /\bs?nsfw\b|\bsfw\b|censor|\bexplicit|\bsex(?:ual(?:ly|ity)?|y)?\b|\berotic|\bsmut|\blewd|\bporn|\bkink|\bfetish|\bnud(?:e|ity)\b|\bgor[ey]\b|\bviolen|\bbrutal|\bprofan|\bswear|\bmature\b|\badult (?:content|themes?|scenes?)\b|\bintima(?:te|cy)|\bsensual|\banatom|\bgraphic(?:ally)?\b|\bfade[- ]to[- ]black\b|\bblood|\bvulgar|\btaboo|검열|성적|성행위|성관계|성 ?묘사|성인 ?(?:용|물|콘텐츠|묘사|장면)|야한|야하게|에로|19금|노골|수위|잔인|폭력|유혈|고어|욕설|비속어|신음|정사 ?(?:장면|씬)|섹스|베드 ?신|관능|음란|외설|살점|피(?:와|가|를) |금기|적나라/i;
/** Asks for something to be told fully, or in some manner: what the user of the card wants of the story, and no form of the answer. */
const DEPICT = /\b(?:describe|depict|portray)\b|\bin (?:full|great|vivid|rich) detail|\bvivid|묘사(?:하|할|한|해)|생생|상세|자세히|생략하지/i;
const FORMAL = /@USER@|\buser\b|유저|사용자|\b(?:first|second|third)[- ]person\b|인칭|\btokens?\b|\bwords\b|\bparagraphs?\b|\bsentences?\b|문단|문장|\d ?자|토큰|이모지|emoji/i;
/** Told of somebody or something in the story: a whole sentence with a subject of its own. */
const ABOUT =
  /^[\s\-*•·]*(?:(?:the |a |an )?[A-Z][\w'’-]*(?: [A-Z][\w'’-]*){0,3}|she|he|they|her|his|their|it)\b(?: [\w'’-]+){0,4}? (?:is|are|was|were|has|have|had|can|cannot|can't|will|never|always|often|likes?|loves?|hates?|\w{3,}s)\b[^\n]*$|^[\s\-*•·]*[^\n:：]*(?:[은는이가]|에게|에서) [^\n:：]*(?:다|요|음|임|함)[.!…]?\s*$|^[\s\-*•·]*[^\n:：]{1,40}(?:이다|하다|있다|없다|한다)[.!…]?\s*$/;
const ORDERS_HEAD =
  /\b(?:instructions?|guidelines?|system|prompt|output|response|format(?:ting)?|narration|narrative|writing|role-?play(?:ing)?|important|critical|core|general|absolute|mandatory) ?(?:rules?|style|format|instructions?|guidelines?|settings?|prompt|principles?)?\b|\b(?:instructions?|guidelines?|commands?|directives?)\b|\bUI\b|\bNSFW\b|출력|형식|양식|시스템|프롬프트|지침|지시|명령어|커맨드|인터페이스|선택지|상태 ?창|서술|문체|답변|응답|롤플레|역할극|유의 ?사항|주의 ?사항|규칙|금지 ?사항|\brules?\b/i;
/** Begins as an order does. */
const BIDS = /^[\s\-*•·\d.)]*(?:finish|begin|end|start|include|add|keep|use|make|write|always|never|each|every|do|don't|avoid|show|print|list|give|put|leave|close|open|follow|provide|offer|insert|place|mark|wrap|please|ensure|remember)\b/i;
/** Whether a line is a blank of a form: "Mood:", "[Time: HH:MM]", "❤️ 호감도 : 0/100". */
const isBlank = (line) => {
  const x = line.replace(/^[\s>*\-•]*\[?|\]?\s*$/g, "");
  const m = /^([^:：\n]{1,40})[:：]\s*(.*)$/.exec(x);
  if (!m || !/\p{L}/u.test(m[1])) return false;
  if (/\d\s*[-~/]\s*\d+/.test(m[1])) return true;
  const value = m[2].replace(/\{\{[^{}]*\}\}/g, "").trim();
  if (!/\p{L}/u.test(value)) return !FACT.test(line) || (!value && STATUS_LINE.test(x));
  return STATUS_LINE.test(x) && (/^[[(<{]/.test(value) || /^\s*\[/.test(line) || /^(?:HH|YYYY|MM|N{1,3}|X{1,3})\b|emoji|이모지|숫자|텍스트/i.test(value));
};
const OUTPUT = /\b(?:output|display|print|format|append|respond|reply|response|show (?:this|the|a)|at the (?:end|bottom|top|beginning|start) of)\b|출력|표시|형식|양식|포맷|하단|상단|마지막에|맨 끝|작성/i;
/** Something the program shows beside the story. */
const SCREEN =
  /\b(?:status|info(?:rmation)?|stats?|state|system|hud)[- ]?(?:window|bar|block|panel|box|interface|ui|screen|display|message)s?\b|\bstatus ?(?:format|output)\b|\b(?:chapter|character|scene) report\b|\bhidden thinking\b|\b(?:slash |chat |user |available )commands?\b|\b(?:html|css|json|javascript)\b|\b(?:choices?|options?) (?:list|menu)\b|상태 ?창|정보 ?창|스탯 ?창|시스템 ?창|알림 ?창|상태 ?(?:표시|출력|블록|바)|인터페이스|선택지|명령어|커맨드|(?:트위터|트윗|twitter|인스타그램|instagram|SNS|커뮤니티|게시판|게시글|댓글창|실시간 ?채팅|방송 ?채팅)[^\n]{0,40}(?:출력|형식|양식|포맷|format|output)/i;
/** A form to be filled in: [ date: … | place: … | … ], or a run of status lines with blanks in them. */
const FORM = /\[[^\]\n]*\|[^\]\n]*\|[^\]]*\]|^[^|\n]*[:：][^|\n]*\|[^|\n]*[:：][^|\n]*\|/m;
/** Said of what is to be shown: that it always is, or where, or in what form. */
const WHEN = /\b(?:always|must|every|each|output|format|append|at the (?:end|bottom|top|start|beginning))\b|출력|매 ?(?:턴|번)|마다|마지막에|끝에|하단|상단|반드시|항상|형식|양식|포맷/i;
const FACT =
  /^[\s\-*•·#>[(【]*(?:(?:full |real |first |last |nick|core |brief )?(?:name|age|gender|sex|race|species|birthday|nationality|hair|hairstyle|eyes?|face|height|weight|body|figure|dress|clothes|clothing|outfit|appearance|looks|personality|traits?|occupation|job|role|class|residence|home|background|backstory|likes?|dislikes?|hobby|hobbies|habits?|speech|speaking style|way of speaking|tone|relationships?|family|abilit(?:y|ies)|powers?|skills?|weapons?|weakness(?:es)?|goals?|fears?|secrets?|world|world ?view|setting|scenario|location|history|geography|factions?|culture|religion|politics|magic|이름|본명|별명|나이|연령|성별|종족|생일|국적|출신|신장|키|체중|몸무게|신체|체형|몸매|외모|외형|머리|눈|얼굴|복장|옷차림|의상|성격|기질|직업|직위|신분|소속|거주지|배경|과거|좋아하는|싫어하는|취미|습관|버릇|말투|어조|호칭|대사 ?예시|관계|가족|능력|특기|무기|약점|목표|두려움|비밀|세계관|세계|설정|지역|장소|도시|나라|국가|역사|지리|세력|문화|종교|정치|마법|종족)(?:[^:：\n]{0,24}))\**\s*[\])】]?\s*\**\s*[:：=(]/im;
const HEAD_MARK = /^\s*(?:(#{1,6})\s+\S|[-=_*]{3,}\s*$|\*\*[^*\n]{1,80}\*\*\s*:?\s*$|[[【<〈《][^\]】>〉》\n|:]{1,60}[\]】>〉》]\s*:?\s*$|[■▶◆●□◇※]\s*\S[^\n]{0,60}$)/;
const PICTURE_TALK = /<img\b|\{\{\s*(?:img|image|asset|emotion|raw)::|\b(?:image|picture|asset|emotion|expression|illustration) ?(?:tags?|names?|list|keywords?|commands?|output)\b|(?:이미지|그림|에셋|삽화|표정|감정|일러스트) ?(?:태그|이름|목록|리스트|출력|키워드|명령|코드|삽입)/i;

/** A text in sections: {level, head, body: paragraphs}. A code fence is never parted. */
function sections(text) {
  const out = [{ level: 7, head: "", paras: [[]] }];
  let fenced = false;
  for (const line of text.split("\n")) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const m = fenced ? null : HEAD_MARK.exec(line);
    if (m) {
      out.push({ level: m[1]?.length || 7, head: line, paras: [[]] });
      continue;
    }
    if (!fenced && !line.trim()) out.at(-1).paras.push([]);
    else out.at(-1).paras.at(-1).push(line);
  }
  for (const s of out) s.paras = s.paras.map((p) => p.join("\n")).filter((p) => p.trim());
  return out;
}

/**
 * A text of a card without its orders and screens. `heads` are how the blocks begin that the card draws screens from,
 * `names` the names of its pictures, `who` the names filled in for {{char}} and {{user}}. `orders` is for the fields cards
 * keep their orders in: there, what is neither about the world nor about the pictures goes. `only` limits the cutting to what
 * it answers true for. What goes is put into `gone`, for the user to see. Answers {text, cut: how many parts went}.
 * Of a paragraph that holds orders only those lines go: what it says of the people in it stays.
 */
export function cleanText(text, { heads = [], names = [], user = "", orders = false, only = null, gone = [], screen: aside = false } = {}) {
  let cut = 0;
  const flat = (x) => x.replace(/\s+/g, "");
  const forScreen = (x) => heads.some((h) => flat(x).includes(h));
  // The name put in for {{user}}, so that "never write what <that name> says" is still seen for what it is.
  const marked = (x) => (user?.length > 1 ? x.split(user).join("@USER@") : x);
  const content = (x) => CONTENT.test(x) || (DEPICT.test(x) && !FORMAL.test(marked(x)));
  const isOrder = (line) => ORDER.test(marked(line)) && !content(line);
  const picture = (x) => PICTURE_TALK.test(x) || names.filter((n) => x.includes(n)).length > 1;
  const mine = (x) => !only || only(x);
  const html = (x) => /<[a-z]+\s[^<>]*(?:style|class|onclick|risu-\w+)\s*=/i.test(x);
  const form = (x) => FORM.test(x) && OUTPUT.test(x) && !picture(x);
  const drop = (x) => (mine(x) ? (cut++, gone.push(x.trim()), "") : x);
  /** Whether a line among orders and screens says something of the story, or of how far a scene may go. */
  const worth = (x) =>
    !isBlank(x) && !/[|<>{}]/.test(x) && !SCREEN.test(x) && !isOrder(x) &&
    (content(x) || FACT.test(x) || (ABOUT.test(x) && !BIDS.test(x) && !OUTPUT.test(x) && !WHEN.test(x) && !/날짜|시간|이모지|\b(?:date|time|emoji)\b/i.test(x)));
  /** A line by its sentences: "She is shy. Never write for the user." is somebody's trait and an order. */
  const part = (line, keep) => {
    if (keep(line)) return line;
    const said = line.split(/(?<=[.!?。])\s+/);
    const good = said.length > 1 ? said.filter(worth) : [];
    if (!good.length) return drop(line);
    drop(said.filter((x) => !good.includes(x)).join(" "));
    return good.join(" ");
  };
  // A block for a screen goes whole, but for what in it is of the story itself.
  const dropAll = (para) => {
    if (!mine(para)) return para;
    const rows = para.split("\n");
    if (!rows.some((x) => worth(x) || x.split(/(?<=[.!?。])\s+/).some(worth))) return drop(para);
    const lost = [];
    const left = rows.map((x) => {
      const n = gone.length;
      const y = part(x, worth);
      lost.push(...gone.splice(n));
      return y;
    });
    if (lost.join("").trim()) gone.push(lost.filter(Boolean).join("\n"));
    return left.filter((x) => x.trim()).join("\n");
  };

  text = text.replace(/<(style|script|svg)\b[^<>]*>[\s\S]*?<\/\1\s*>/gi, drop);
  let under = 0; // The level of a heading whose screens are being left out.
  const kept = [];
  for (const s of sections(text)) {
    const body = s.paras.join("\n\n");
    const all = `${s.head}\n${body}`;
    if (s.level <= under) under = 0;
    const lines = body.split("\n").filter((x) => x.trim());
    const screen = aside || forScreen(body) || form(all) || (SCREEN.test(s.head) && !FACT.test(s.head)) || html(body);
    // A heading over a screen takes what stands under it along; one over nothing yet says nothing of it.
    if (screen && lines.length && s.level < 7 && !under) under = s.level;
    const ruled = !!s.head && ORDERS_HEAD.test(s.head) && !FACT.test(s.head) && !CONTENT.test(s.head) && lines.some(isOrder);
    const out = [];
    for (const para of s.paras) {
      const rows = para.split("\n").filter((x) => x.trim());
      const bad = rows.filter(isOrder).length;
      const fact = FACT.test(para.replace(TAG, "")) || (rows.length === 1 && FACT.test(s.head) && !bad);
      if (picture(para) && !forScreen(para) && !html(para.replace(PICTURES, ""))) out.push(para);
      else if (forScreen(para) || (html(para) && !fact) || (FORM.test(para) && (screen || OUTPUT.test(para)))) out.push(dropAll(para));
      else if (picture(s.head)) out.push(para);
      else if (screen || under) out.push(fact && !rows.some(isBlank) && !SCREEN.test(para) && bad < rows.length / 2 ? para : dropAll(para));
      else if (SCREEN.test(para) && WHEN.test(para) && !fact) out.push(dropAll(para));
      else if (orders && SCREEN.test(para) && !fact) out.push(dropAll(para));
      // A form in a fence of its own.
      else if (/^\s*```/.test(para) && rows.filter(isBlank).length > 1 && rows.filter(isBlank).length >= (rows.length - 2) / 2) out.push(dropAll(para));
      else if ((ruled && !picture(para)) || (orders && bad)) out.push(dropAll(para));
      // An order goes alone, and what stands beside it stays; the blanks of a form go with the order to fill them in.
      else if (bad || SCREEN.test(para)) out.push(para.split("\n").map((x) => part(x, (y) => FACT.test(y) && !isBlank(y) || picture(y) || !(isOrder(y) || (SCREEN.test(y) && WHEN.test(y)) || (bad && isBlank(y))))).filter((x, i, all) => x || !para.split("\n")[i]).join("\n"));
      else out.push(para);
    }
    const left = out.filter((x) => x.trim()).join("\n\n");
    // A heading with nothing left under it goes with what stood there, and one that held nothing stays for what follows.
    if (left || !body.trim()) kept.push({ ...s, empty: !left, left });
    else if (/\p{L}/u.test(s.head)) gone.push(s.head.trim());
  }
  // Headings over nothing: what they headed is gone.
  const tags = new Set();
  const untag = (x) => x.replace(TAG, (m) => (tags.add(m), ""));
  for (const s of kept) s.left = s.left && s.left.split("\n").map((x) => (PICTURE_TALK.test(x) ? x : untag(x))).join("\n");
  if (tags.size) gone.push(`(글은 두고 표시만 지운 태그) ${[...tags].join(" ")}`);
  const said = kept.filter((s, i) => {
    if (!s.empty || !cut) return true;
    if (!mine(s.head)) return true;
    const next = kept[i + 1];
    if (next && s.level < 7 && next.level > s.level) return true;
    if (/\p{L}/u.test(s.head)) gone.push(s.head.trim());
    return false;
  });
  return {
    text: said
      .map((s) => [s.head, s.left].filter((x) => x.trim()).join("\n"))
      .join("\n\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/^(?:\s*[-=_*]{3,}\s*(?:\n|$))+|(?:(?:^|\n)\s*[-=_*]{3,}\s*)+$/g, "")
      .trim(),
    cut,
  };
}

/** An entry of lore as it is kept, or null when there is nothing in it but orders and screens. */
export function cleanLore(entry, { heads = [], names = [], who = {}, vars = NONE, gone = [] }) {
  const keys = String(entry.keys || "").split(/[,&]+/).map((k) => k.trim()).filter(Boolean);
  // Called up by a command, and not by anything said in the story.
  if (keys.length && keys.every((k) => /^[/!.][\p{L}]/u.test(k)) && !CONTENT.test(entry.text)) return null;
  const env = { ...who, vars };
  const asked = { heads, names, user: who.user, gone };
  if (heads.some((h) => entry.text.replace(/\s+/g, "").includes(h)) && !FACT.test(entry.text)) return null;
  const whole = plainWords(entry.text, env);
  const words = whole || plainWords(allBranches(entry.text), env);
  // One named after a screen or a command keeps only what it says of the story.
  const aside = /^\s*(?:\/|!)[\p{L}]/u.test(entry.title || "") || (SCREEN.test(entry.title || "") && !FACT.test(words));
  const { text } = cleanText(words, { ...asked, orders: aside, screen: aside });
  if (!text || !/[\p{L}]/u.test(text)) return null;
  // One that says nothing at the start of a chat is kept switched off, for the user to see.
  return { ...entry, title: plainWords(entry.title, env), text, ...(whole ? {} : { off: true }) };
}

// --- who is in a card -------------------------------------------------------------------------

const NAME_LINE = /^[\s\-*•·#>[(【]*(?:이름|본명|성명|(?:full |character )?name)\**\s*[:：]\s*\**\s*([^\n|;]+)/i;
const PERSON = /^[\s\-*•·#>[(【]*(나이|연령|성별|성격|외모|외형|키|신장|직업|말투|체형|종족|age|gender|sex|personality|appearance|height|occupation|hair|eyes?|speech|race)\**(?:\s*\([^)\n]*\))?\s*[:：]/i;
const NOT_NAMES = /^(?:캐릭터|등장 ?인물|인물|주인공|주요 ?인물|프로필|기본 ?정보|정보|외모|성격|설정|개요|세계관|유저|사용자|npc|characters?|profiles?|basic info(?:rmation)?|info(?:rmation)?|overview|details?|user|appearance|personality|main|supporting)(?:\s*\d+)?$/i;
/** A name as a chat lists it, out of what a card writes there: "**이도현** (Lee Dohyun), 27" is "이도현". "" for what is no name. */
function nameIn(raw) {
  let t = String(raw).replace(/<[^>]*>/g, "").replace(/[(（[【].*$/s, "").replace(/[*_#"'“”`~<>\]】]/g, "").split(/[,，/|;:：]|\s[-–—]\s/)[0].trim();
  const own = /[가-힣]+(?:[ ·][가-힣]+){0,2}/.exec(t);
  if (own && /[A-Za-z]/.test(t)) t = own[0];
  return t && t.length <= 20 && t.split(/\s+/).length <= 3 && /^[\p{L}][\p{L}\p{N} .·'-]*$/u.test(t) && !NOT_NAMES.test(t) ? t : "";
}
/** Whether two names are one person's: "유즈키" and "사토 유즈키", "서윤" and "한서윤". */
export function sameName(a, b) {
  const [x, y] = [a, b].map((n) => n.normalize("NFC").toLowerCase().replace(/[\s·.]/g, ""));
  if (x === y) return true;
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  if (short.length < 2) return false;
  // Hangul names join their parts, others are matched by whole words.
  return /[가-힣]/.test(short) ? long.endsWith(short) || (/\s/.test(a.length > b.length ? a : b) && long.startsWith(short)) : (a.length > b.length ? a : b).toLowerCase().split(/[\s·.]+/).includes((a.length > b.length ? b : a).toLowerCase());
}
/** The people a card describes, by the profiles in its texts ([{title, text}]): those with a name line, or a heading over age, looks and the like. */
export function peopleIn(texts, user = "") {
  const found = [];
  const add = (raw) => {
    const name = nameIn(raw);
    if (!name || (user && sameName(name, user))) return;
    const at = found.findIndex((n) => sameName(n, name));
    if (at < 0) found.push(name);
    else if (name.length > found[at].length) found[at] = name;
  };
  for (const { title = "", text = "" } of texts) {
    let head = title;
    for (const s of sections(text)) {
      if (s.head && /[\p{L}]/u.test(s.head)) head = s.head;
      const lines = s.paras.join("\n").split("\n");
      const named = lines.map((x) => NAME_LINE.exec(x)?.[1]).filter(Boolean);
      for (const m of `${s.head}\n${lines.join("\n")}`.matchAll(/\bcharacter\s*\(\s*"([^"]+)"/gi)) named.push(m[1]);
      if (named.length) named.forEach(add);
      else if (new Set(lines.map((x) => PERSON.exec(x)?.[1].toLowerCase()).filter(Boolean)).size > 1) add(head.replace(/^\s*#+\s*/, "").replace(/^[\s\d.■▶◆●□◇※[【<〈《]+/, "").replace(/[\]】>〉》]+\s*:?\s*$/, ""));
    }
  }
  return found;
}
