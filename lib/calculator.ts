import Decimal from "decimal.js";

const D = Decimal.clone({ precision: 40 });
type Value = { v: Decimal; pct?: boolean };
const TOKEN = /\d+(\.\d*)?(E-?\d+)?|\.\d+(E-?\d+)?|(sin|cos|tan|log|ln|√)\(|π|e|[+−×÷^%()]/g;
export type Angle = "deg" | "rad";

/** Evaluates with precedence, powers, functions, percent and implicit multiplication. */
export function evaluate(input: string, angle: Angle = "deg"): Decimal {
  const t: string[] = input.match(TOKEN) ?? [];
  let i = 0;
  const pi = D.acos(-1);

  const expr = (): Decimal => {
    let v = term().v;
    while (t[i] === "+" || t[i] === "−") {
      const plus = t[i++] === "+";
      const n = term();
      const amount = n.pct ? v.times(n.v) : n.v; // 200 + 10% = 220
      v = plus ? v.plus(amount) : v.minus(amount);
    }
    return v;
  };

  const term = (): Value => {
    let left = unary();
    while (i < t.length && !["+", "−", ")", "^", "%"].includes(t[i])) {
      const op = t[i] === "×" || t[i] === "÷" ? t[i++] : "×";
      const right = unary().v;
      left = { v: op === "÷" ? left.v.div(right) : left.v.times(right) };
    }
    return left;
  };

  const unary = (): Value => {
    if (t[i] === "−") {
      i++;
      const u = unary();
      return { ...u, v: u.v.neg() };
    }
    let x = primary();
    while (t[i] === "%") {
      i++;
      x = { v: x.v.div(100), pct: true };
    }
    if (t[i] === "^") {
      i++;
      return { v: x.v.pow(unary().v) };
    }
    return x;
  };

  const primary = (): Value => {
    const k = t[i++] ?? "";
    if (k === "π") return { v: pi };
    if (k === "e") return { v: D.exp(1) };
    if (k.endsWith("(")) {
      const x = expr();
      if (t[i] === ")") i++;
      return { v: apply(k.slice(0, -1), x) };
    }
    return { v: /^[\d.]/.test(k) ? new D(k) : new D(NaN) };
  };

  const apply = (name: string, x: Decimal): Decimal => {
    if (name === "") return x;
    if (name === "√") return x.sqrt();
    if (name === "ln") return x.ln();
    if (name === "log") return D.log10(x);
    const r = angle === "deg" ? x.times(pi).div(180) : x;
    const sin = r.sin().toDecimalPlaces(30);
    const cos = r.cos().toDecimalPlaces(30);
    if (name === "sin") return sin;
    if (name === "cos") return cos;
    return sin.div(cos);
  };

  const result = expr();
  return i >= t.length ? result : new D(NaN);
}

export const format = (d: Decimal): string =>
  d.toSignificantDigits(16).toString().replace("e+", "E").replace("e-", "E-").replace(/^-/, "−");

/** Converts pasted text to key tokens, or null if it contains anything unknown. */
export function parsePaste(text: string): string[] | null {
  const clean = text
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776))
    .replace(/[\s,٬]/g, "")
    .replace(/\*/g, "×").replace(/\//g, "÷").replace(/-/g, "−");
  const parts: string[] = clean.match(TOKEN) ?? [];
  if (!clean || parts.join("") !== clean) return null;
  return parts.flatMap((p) => (/^[\d.]/.test(p) ? [...p.replace("E−", "E-")] : [p]));
}

export type Editor = { tokens: string[]; caret: number };

export function insert({ tokens, caret }: Editor, key: string): Editor {
  const next = [...tokens];
  const prev = next[caret - 1] ?? "";
  let add = [key];
  if (/^[+×÷^]$|^−$/.test(key)) {
    if (/^[+−×÷^]$/.test(prev) && !(key === "−" && /[×÷^]/.test(prev))) {
      next.splice(--caret, 1);
    }
    if (key !== "−" && (caret === 0 || next[caret - 1].endsWith("("))) return { tokens, caret: tokens.length };
  }
  if (key === ".") {
    let j = caret - 1;
    while (j >= 0 && /\d/.test(next[j])) j--;
    if (next[j] === ".") return { tokens, caret };
    if (!/\d/.test(prev)) add = ["0", "."];
  }
  if (key === "()") {
    const before = next.slice(0, caret).join("");
    const open = before.split("(").length - before.split(")").length;
    add = [open > 0 && /[\d.)%πe]$/.test(before) ? ")" : "("];
  }
  next.splice(caret, 0, ...add);
  return { tokens: next, caret: caret + add.length };
}
