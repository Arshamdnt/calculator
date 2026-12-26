"use client";

import { useEffect, useRef, useState } from "react";
import { Angle, evaluate, format, insert, parsePaste } from "@/lib/calculator";
import { useStored } from "@/lib/useStored";
import History, { Entry } from "./History";

const KEYS = ["AC", "()", "%", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ".", "⌫", "="];
const SCIENCE = ["sin(", "cos(", "tan(", "^", "x²", "ln(", "log(", "√(", "π", "e"];
const MEMORY = ["MC", "MR", "M+", "M−"];
const KEYBOARD: Record<string, string> = { "*": "×", "/": "÷", "-": "−", Enter: "=", Backspace: "⌫", Escape: "AC", "(": "()", ")": "()" };
const THEMES = { auto: "خودکار", light: "روشن", dark: "تیره" };
type Theme = keyof typeof THEMES;

export default function Calculator() {
  const [state, setState] = useState({ tokens: [] as string[], caret: 0, done: false });
  const [message, setMessage] = useState("");
  const [science, setScience] = useState(false);
  const [angle, setAngle] = useState<Angle>("deg");
  const [theme, setTheme] = useStored<Theme>("calc-theme", "auto");
  const [sound, setSound] = useStored("calc-sound", true);
  const [memory, setMemory] = useStored("calc-memory", "0");
  const [history, setHistory] = useStored<Entry[]>("calc-history-v2", []);
  const audio = useRef<AudioContext | null>(null);
  const screen = useRef<HTMLDivElement>(null);
  const { tokens, caret, done } = state;
  const expression = tokens.join("");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    screen.current?.querySelector(".caret")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [state]);

  const load = (list: string[], isDone = false) => {
    setMessage("");
    setState({ tokens: list, caret: list.length, done: isDone });
  };

  function feedback() {
    if (!sound) return;
    navigator.vibrate?.(8);
    const ctx = (audio.current ??= new AudioContext());
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 520;
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.05);
  }

  function handle(key: string) {
    feedback();
    setMessage("");
    if (key === "AC") return load([]);
    if (key === "MC") return setMemory("0");
    if (key === "⌫") {
      if (done) return load([]);
      if (caret === 0) return;
      return setState({ tokens: tokens.filter((_, i) => i !== caret - 1), caret: caret - 1, done: false });
    }
    if (key === "=" || key === "M+" || key === "M−") {
      if (!expression) return;
      const value = evaluate(expression, angle);
      if (!value.isFinite()) return setMessage("این عبارت قابل محاسبه نیست. آن را اصلاح کنید.");
      if (key !== "=") {
        const base = evaluate(memory);
        setMemory(format(key === "M+" ? base.plus(value) : base.minus(value)));
        return setMessage("حافظه به‌روز شد.");
      }
      if (done) return;
      const result = format(value);
      setHistory([{ id: Date.now(), expression, result }, ...history].slice(0, 50));
      return load([...result], true);
    }

    let editor = { tokens, caret };
    const value = key === "MR" ? [...memory] : null;
    const startsValue = value !== null || /^[\d.πe]$|\($|^\(\)$/.test(key);
    if (done && startsValue) editor = { tokens: [], caret: 0 };
    // keep a negative result together before raising it to a power
    if (done && (key === "^" || key === "x²") && tokens[0] === "−") {
      editor = { tokens: ["(", ...tokens, ")"], caret: tokens.length + 2 };
    }
    if (editor.tokens.length > 90) return;
    if (value) {
      for (const k of ["(", ...value, ")"]) {
        editor.tokens = [...editor.tokens.slice(0, editor.caret), k, ...editor.tokens.slice(editor.caret)];
        editor.caret++;
      }
    } else if (key === "x²") editor = insert(insert(editor, "^"), "2");
    else editor = insert(editor, key);
    setState({ ...editor, done: false });
  }

  function paste(text: string) {
    const list = parsePaste(text);
    if (list) load(list);
    else setMessage("متن کلیپ‌بورد یک عبارت ریاضی نیست.");
  }

  async function clipboard(action: "copy" | "paste") {
    try {
      if (action === "paste") return paste(await navigator.clipboard.readText());
      await navigator.clipboard.writeText(expression || "0");
      setMessage("کپی شد.");
    } catch {
      setMessage("مرورگر اجازه دسترسی به کلیپ‌بورد نداد.");
    }
  }

  const move = (to: number) => setState({ tokens, caret: Math.max(0, Math.min(tokens.length, to)), done: false });

  useEffect(() => {
    const typing = (e: Event) => e.target instanceof HTMLInputElement;
    const onKey = (e: KeyboardEvent) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Enter" && e.target instanceof HTMLButtonElement) return;
      const moves: Record<string, number> = { ArrowLeft: caret - 1, ArrowRight: caret + 1, Home: 0, End: tokens.length };
      if (e.key in moves) {
        e.preventDefault();
        return move(moves[e.key]);
      }
      const key = KEYBOARD[e.key] ?? e.key;
      if (![...KEYS, "^", "e"].includes(key)) return;
      e.preventDefault();
      handle(key);
    };
    const onPaste = (e: ClipboardEvent) => {
      if (typing(e)) return;
      e.preventDefault();
      paste(e.clipboardData?.getData("text") ?? "");
    };
    const onCopy = (e: ClipboardEvent) => {
      if (typing(e) || window.getSelection()?.toString()) return;
      e.preventDefault();
      e.clipboardData?.setData("text", expression);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    window.addEventListener("copy", onCopy);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("copy", onCopy);
    };
  });

  // thousands separators are visual only
  const grouped = tokens.map((token, i) => {
    if (!/^\d$/.test(token)) return false;
    let start = i;
    while (start > 0 && /\d/.test(tokens[start - 1])) start--;
    if ([".", "E", "-"].includes(tokens[start - 1])) return false;
    let after = 0;
    while (/^\d$/.test(tokens[i + after + 1] ?? "")) after++;
    return after > 0 && after % 3 === 0;
  });

  const preview = !done && /[+−×÷^%(πe]/.test(expression) ? evaluate(expression, angle) : null;

  return (
    // clicks must not move focus, so Enter always calculates afterwards
    <main className="layout" onMouseDown={(e) => (e.target as HTMLElement).closest("button") && e.preventDefault()}>
      <section className="card calculator" aria-label="ماشین‌حساب">
        <nav className="bar">
          <button type="button" aria-pressed={science} onClick={() => setScience(!science)}>علمی</button>
          <button type="button" onClick={() => setTheme(theme === "auto" ? "light" : theme === "light" ? "dark" : "auto")}>تم: {THEMES[theme]}</button>
          <button type="button" aria-pressed={sound} onClick={() => setSound(!sound)}>صدا و لرزش</button>
        </nav>

        <div className="screen" dir="ltr">
          <small>{memory !== "0" && `M = ${memory}`}</small>
          <div ref={screen} className={`expression ${tokens.length > 11 ? "long" : ""}`} aria-label={expression || "0"}>
            {tokens.length === 0 && <span className="caret">0</span>}
            {tokens.map((token, i) => (
              <span key={i} className={[grouped[i] ? "sep" : "", caret === i && !done ? "caret" : "", caret === tokens.length && i === caret - 1 && !done ? "end" : ""].join(" ")}
                onClick={(e) => {
                  const box = e.currentTarget.getBoundingClientRect();
                  move(e.clientX > box.left + box.width / 2 ? i + 1 : i);
                }}>
                {token}
              </span>
            ))}
          </div>
          <p className="preview" aria-live="polite">
            {message ? <span dir="rtl">{message}</span> : preview?.isFinite() ? format(preview) : ""}
          </p>
        </div>

        <div className="bar tools">
          <button type="button" onClick={() => clipboard("copy")}>کپی</button>
          <button type="button" onClick={() => clipboard("paste")}>جای‌گذاری</button>
          <button type="button" aria-label="مکان‌نما به چپ" onClick={() => move(caret - 1)}>◀</button>
          <button type="button" aria-label="مکان‌نما به راست" onClick={() => move(caret + 1)}>▶</button>
        </div>
        <div className="keys memory" dir="ltr">
          {MEMORY.map((k) => <button key={k} type="button" onClick={() => handle(k)}>{k}</button>)}
        </div>
        <div className={`drawer ${science ? "open" : ""}`} inert={!science}>
          <div className="keys science" dir="ltr">
            {SCIENCE.map((k) => <button key={k} type="button" onClick={() => handle(k)}>{k.replace("(", "")}</button>)}
            <button type="button" className="angle" onClick={() => setAngle(angle === "deg" ? "rad" : "deg")}>
              زاویه: {angle === "deg" ? "درجه" : "رادیان"}
            </button>
          </div>
        </div>
        <div className="keys" dir="ltr">
          {KEYS.map((k) => (
            <button key={k} type="button" onClick={() => handle(k)}
              className={k === "=" ? "equals" : "÷×−+".includes(k) ? "operator" : ["AC", "()", "%", "⌫"].includes(k) ? "utility" : ""}>
              {k}
            </button>
          ))}
        </div>
      </section>
      <History items={history} onChange={setHistory} onPick={(r) => load([...r], true)} />
    </main>
  );
}
