import { useState } from "react";

export type Entry = { id: number; expression: string; result: string; name?: string };
type Props = { items: Entry[]; onChange: (items: Entry[]) => void; onPick: (result: string) => void };

export default function History({ items, onChange, onPick }: Props) {
  const [query, setQuery] = useState("");
  const shown = items.filter((h) => `${h.name ?? ""} ${h.expression} ${h.result}`.includes(query.trim()));
  return (
    <aside className="card history" aria-label="تاریخچه">
      <header>
        <h2>تاریخچه</h2>
        {items.length > 0 && <button type="button" onClick={() => onChange([])}>پاک کردن همه</button>}
      </header>
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="جست‌وجو" aria-label="جست‌وجو در تاریخچه" />
      {shown.length === 0 && <p className="empty">{items.length ? "موردی پیدا نشد." : "محاسبه‌ها بعد از زدن = اینجا می‌آیند."}</p>}
      <ol>
        {shown.map((h) => (
          <li key={h.id}>
            <input
              value={h.name ?? ""}
              placeholder="نام‌گذاری"
              aria-label="نام محاسبه"
              onChange={(e) => onChange(items.map((x) => (x.id === h.id ? { ...x, name: e.target.value } : x)))}
            />
            <button type="button" dir="ltr" onClick={() => onPick(h.result)}>
              <span>{h.expression}</span>
              <strong>{h.result}</strong>
            </button>
          </li>
        ))}
      </ol>
    </aside>
  );
}
