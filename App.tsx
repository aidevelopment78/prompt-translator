import { useEffect, useMemo, useRef, useState } from "react";
import { LANGUAGES, langName, translateToEnglish } from "./lib/translate";

type SR = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: any) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

const SAMPLES = [
  "Escribe un resumen de este artículo en tres puntos clave, con un tono profesional.",
  "写一个 Python 函数，用来检查字符串是否是回文。",
  "Erkläre mir bitte Quantencomputing so, dass es ein Zehnjähriger versteht.",
  "एक छोटा सा व्यवसाय शुरू करने के लिए मुझे 5 विचार दीजिए।",
];

export default function App() {
  const [input, setInput] = useState("");
  const [source, setSource] = useState("auto");
  const [output, setOutput] = useState("");
  const [detected, setDetected] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [keepCode, setKeepCode] = useState(true);
  const [replyInMine, setReplyInMine] = useState(false);
  const [copied, setCopied] = useState(false);
  const [listening, setListening] = useState(false);
  const recRef = useRef<SR | null>(null);

  const speechSupported =
    typeof window !== "undefined" && ("SpeechRecognition" in window || "webkitSpeechRecognition" in window);

  // Debounced live translation
  useEffect(() => {
    if (!input.trim()) {
      setOutput("");
      setDetected(null);
      setError("");
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r = await translateToEnglish(input, source, keepCode, ctrl.signal);
        setOutput(r.text);
        setDetected(source === "auto" ? r.detected : source);
        setError("");
        setLoading(false);
      } catch (e) {
        if (ctrl.signal.aborted) return;
        setError(e instanceof Error ? e.message : "Translation failed. Check your connection.");
        setLoading(false);
      }
    }, 650);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [input, source, keepCode]);

  const isEnglish = detected?.toLowerCase().startsWith("en");

  const finalPrompt = useMemo(() => {
    if (!output) return "";
    if (replyInMine && detected && !isEnglish) {
      return `${output}\n\nPlease reply in ${langName(detected)}.`;
    }
    return output;
  }, [output, replyInMine, detected, isEnglish]);

  async function copy() {
    if (!finalPrompt) return;
    try {
      await navigator.clipboard.writeText(finalPrompt);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = finalPrompt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function toggleMic() {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Ctor) return;
    const rec: SR = new Ctor();
    rec.lang = source === "auto" ? navigator.language || "en-US" : source;
    rec.interimResults = false;
    rec.continuous = true;
    rec.onresult = (e: any) => {
      let txt = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) txt += e.results[i][0].transcript;
      }
      if (txt) setInput((prev) => (prev ? prev.replace(/\s*$/, " ") : "") + txt.trim());
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    rec.start();
    setListening(true);
  }

  const langOptions = Object.entries(LANGUAGES)
    .filter(([c]) => c !== "en")
    .sort((a, b) => a[1].localeCompare(b[1]));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.25),transparent_60%)]" />
      <div className="relative mx-auto max-w-6xl px-4 py-10">
        <header className="mb-8 text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Any language → English
          </div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">Prompt Translator</h1>
          <p className="mx-auto mt-3 max-w-xl text-slate-400">
            Write your AI prompt in your own language. Get a clean English version, ready to paste.
          </p>
        </header>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Input */}
          <section className="flex flex-col rounded-2xl border border-white/10 bg-slate-900/70 p-4 backdrop-blur">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-300">Your prompt</h2>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="rounded-lg border border-white/10 bg-slate-800 px-2 py-1.5 text-sm outline-none focus:border-indigo-400"
                aria-label="Source language"
              >
                <option value="auto">🌐 Detect language</option>
                {langOptions.map(([c, n]) => (
                  <option key={c} value={c}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Escribe aquí… 在这里写… Schreibe hier… اكتب هنا…"
              className="min-h-[260px] flex-1 resize-y rounded-xl border border-white/10 bg-slate-950/60 p-4 text-base leading-relaxed outline-none placeholder:text-slate-600 focus:border-indigo-400"
              spellCheck={false}
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                {speechSupported && (
                  <button
                    onClick={toggleMic}
                    className={`rounded-lg px-3 py-1.5 font-medium transition ${
                      listening
                        ? "animate-pulse bg-rose-500 text-white"
                        : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                    }`}
                  >
                    {listening ? "⏹ Stop" : "🎤 Speak"}
                  </button>
                )}
                <button
                  onClick={() => setInput("")}
                  disabled={!input}
                  className="rounded-lg bg-slate-800 px-3 py-1.5 font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-40"
                >
                  Clear
                </button>
              </div>
              <span>{input.length} characters</span>
            </div>
            <div className="mt-4 border-t border-white/5 pt-3">
              <p className="mb-2 text-xs text-slate-500">Try an example:</p>
              <div className="flex flex-wrap gap-2">
                {SAMPLES.map((s) => (
                  <button
                    key={s}
                    onClick={() => setInput(s)}
                    className="max-w-[16rem] truncate rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300 transition hover:border-indigo-400 hover:text-white"
                    title={s}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Output */}
          <section className="flex flex-col rounded-2xl border border-white/10 bg-slate-900/70 p-4 backdrop-blur">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-300">English prompt</h2>
              <div className="flex items-center gap-2 text-xs">
                {loading && (
                  <span className="flex items-center gap-1.5 text-indigo-300">
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-indigo-300 border-t-transparent" />
                    Translating…
                  </span>
                )}
                {!loading && detected && (
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 font-medium text-emerald-300">
                    {isEnglish ? "Already English" : `Detected: ${langName(detected)}`}
                  </span>
                )}
              </div>
            </div>

            <div
              className={`min-h-[260px] flex-1 whitespace-pre-wrap break-words rounded-xl border border-white/10 bg-slate-950/60 p-4 text-base leading-relaxed ${
                loading ? "opacity-60" : ""
              }`}
              aria-live="polite"
            >
              {error ? (
                <span className="text-rose-300">⚠ {error}</span>
              ) : finalPrompt ? (
                finalPrompt
              ) : (
                <span className="text-slate-600">Your English translation will appear here as you type.</span>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-1.5 text-xs text-slate-300">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={keepCode}
                    onChange={(e) => setKeepCode(e.target.checked)}
                    className="accent-indigo-500"
                  />
                  Keep ``` code blocks untouched
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={replyInMine}
                    onChange={(e) => setReplyInMine(e.target.checked)}
                    className="accent-indigo-500"
                  />
                  Ask the AI to reply in my language
                </label>
              </div>
              <button
                onClick={copy}
                disabled={!finalPrompt}
                className="rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/30 transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {copied ? "✓ Copied!" : "Copy English prompt"}
              </button>
            </div>
          </section>
        </div>

        <footer className="mt-8 text-center text-xs text-slate-500">
          Needs an internet connection. Your text is sent to a public translation service, so avoid pasting secrets.
        </footer>
      </div>
    </div>
  );
}
