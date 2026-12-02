export const LANGUAGES: Record<string, string> = {
  af: "Afrikaans", sq: "Albanian", ar: "Arabic", hy: "Armenian", az: "Azerbaijani",
  bn: "Bengali", bg: "Bulgarian", ca: "Catalan", "zh-CN": "Chinese (Simplified)",
  "zh-TW": "Chinese (Traditional)", hr: "Croatian", cs: "Czech", da: "Danish",
  nl: "Dutch", et: "Estonian", tl: "Filipino", fi: "Finnish", fr: "French",
  ka: "Georgian", de: "German", el: "Greek", gu: "Gujarati", he: "Hebrew",
  hi: "Hindi", hu: "Hungarian", is: "Icelandic", id: "Indonesian", it: "Italian",
  ja: "Japanese", kn: "Kannada", kk: "Kazakh", ko: "Korean", lv: "Latvian",
  lt: "Lithuanian", ms: "Malay", ml: "Malayalam", mr: "Marathi", ne: "Nepali",
  no: "Norwegian", fa: "Persian", pl: "Polish", pt: "Portuguese", pa: "Punjabi",
  ro: "Romanian", ru: "Russian", sr: "Serbian", sk: "Slovak", sl: "Slovenian",
  es: "Spanish", sw: "Swahili", sv: "Swedish", ta: "Tamil", te: "Telugu",
  th: "Thai", tr: "Turkish", uk: "Ukrainian", ur: "Urdu", uz: "Uzbek",
  vi: "Vietnamese", cy: "Welsh", en: "English",
};

export function langName(code: string | null | undefined): string {
  if (!code) return "Unknown";
  if (LANGUAGES[code]) return LANGUAGES[code];
  const base = code.split("-")[0];
  if (LANGUAGES[base]) return LANGUAGES[base];
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

interface Result {
  text: string;
  detected: string | null;
}

async function viaGoogle(text: string, sl: string, signal: AbortSignal): Promise<Result> {
  const res = await fetch(
    `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=en&dt=t`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `q=${encodeURIComponent(text)}`,
      signal,
    },
  );
  if (!res.ok) throw new Error(`Translate service error (${res.status})`);
  const json = await res.json();
  const out = (json[0] as unknown[][]).map((s) => s[0] ?? "").join("");
  return { text: out, detected: typeof json[2] === "string" ? json[2] : null };
}

function chunk(text: string, max = 450): string[] {
  const pieces = text.match(/[^.!?。！？\n]+[.!?。！？]*\n*|\n+/g) ?? [text];
  const chunks: string[] = [];
  let cur = "";
  for (let p of pieces) {
    while (p.length > max) {
      if (cur) { chunks.push(cur); cur = ""; }
      chunks.push(p.slice(0, max));
      p = p.slice(max);
    }
    if ((cur + p).length > max) { chunks.push(cur); cur = p; } else cur += p;
  }
  if (cur) chunks.push(cur);
  return chunks;
}

async function viaMyMemory(text: string, sl: string, signal: AbortSignal): Promise<Result> {
  const pair = `${sl === "auto" ? "Autodetect" : sl}|en`;
  let detected: string | null = null;
  const out: string[] = [];
  for (const c of chunk(text)) {
    if (!c.trim()) { out.push(c); continue; }
    const lead = c.match(/^\s*/)![0];
    const trail = c.match(/\s*$/)![0];
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(c.trim())}&langpair=${encodeURIComponent(pair)}`,
      { signal },
    );
    if (!res.ok) throw new Error(`Fallback service error (${res.status})`);
    const json = await res.json();
    if (json.responseStatus && Number(json.responseStatus) !== 200) {
      throw new Error(json.responseDetails || "Translation failed");
    }
    detected ??= json.responseData?.detectedLanguage ?? null;
    out.push(lead + (json.responseData?.translatedText ?? c.trim()) + trail);
  }
  return { text: out.join(""), detected };
}

async function translatePlain(text: string, sl: string, signal: AbortSignal): Promise<Result> {
  try {
    return await viaGoogle(text, sl, signal);
  } catch (e) {
    if (signal.aborted) throw e;
    return await viaMyMemory(text, sl, signal);
  }
}

/** Translate text to English. Optionally leave ``` fenced code blocks untouched. */
export async function translateToEnglish(
  text: string,
  sl: string,
  keepCode: boolean,
  signal: AbortSignal,
): Promise<Result> {
  const parts = keepCode ? text.split(/(```[\s\S]*?```)/g) : [text];
  let detected: string | null = null;
  const out: string[] = [];
  for (const part of parts) {
    if (!part.trim() || (keepCode && part.startsWith("```"))) {
      out.push(part);
      continue;
    }
    const lead = part.match(/^\s*/)![0];
    const trail = part.match(/\s*$/)![0];
    const r = await translatePlain(part.trim(), sl, signal);
    detected ??= r.detected;
    out.push(lead + r.text + trail);
  }
  return { text: out.join(""), detected };
}
