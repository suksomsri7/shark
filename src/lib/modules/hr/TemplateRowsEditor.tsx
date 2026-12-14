"use client";
// HR VIS-5d ▸ Q8 row editor for the onboarding/offboarding checklist templates — writes the same "key | title | dueDays" text into the
//   original textarea (child, kept in lifecycle-ui.tsx) · action + parser unchanged · without JS the textarea stays visible and works as before ◂
import { useEffect, useRef, useState, type ReactNode } from "react";

type Row = { key: string; title: string; dueDays: number };
type Labels = { title: string; days: string; add: string; remove: string; up: string; down: string };
const ROWS_MAX = 20; // LIFE_RANGE.rows
const TITLE_MAX = 80; // LIFE_RANGE.titleMax
const DUE_MAX = 90; // LIFE_RANGE.dueDays.max
const btn = "btn btn-ghost min-h-[44px] min-w-[44px] px-2 text-sm";

const textOf = (rows: Row[]) => rows.filter((r) => r.title.trim()).map((r) => `${r.key} | ${r.title.replace(/\|/g, "/").trim()} | ${r.dueDays}`).join("\n");
const newKey = (rows: Row[]) => {
  let n = rows.length + 1;
  while (rows.some((r) => r.key === `item_${n}`)) n += 1;
  return `item_${n}`;
};

export function TemplateRowsEditor({ initial, labels, prefix, children }: { initial: Row[]; labels: Labels; prefix: string; children: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState<Row[]>(initial);
  const [js, setJs] = useState(false);
  useEffect(() => setJs(true), []);
  useEffect(() => {
    if (!js) return;
    const ta = wrap.current?.querySelector("textarea");
    if (ta) ta.value = textOf(rows);
  }, [rows, js]);
  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i: number, d: -1 | 1) =>
    setRows((rs) => {
      const j = i + d;
      if (j < 0 || j >= rs.length) return rs;
      const out = [...rs];
      [out[i], out[j]] = [out[j]!, out[i]!];
      return out;
    });
  return (
    <div className="@container flex flex-col gap-2">
      <div ref={wrap} className={js ? "hidden" : "flex flex-col gap-1"}>
        {children}
      </div>
      {js && (
        <>
          <div className="hidden gap-2 px-3 text-xs text-[color:var(--color-muted)] @lg:flex" aria-hidden="true">
            <span className="flex-1">{labels.title}</span>
            <span className="w-20 whitespace-nowrap">{labels.days}</span>{/* HR VIS-5e · A ◂ 5d-V3 หัวคอลัมน์บรรทัดเดียว */}
            <span className="w-[9.5rem]" />
          </div>
          <ul className="flex flex-col rounded-xl border border-[color:var(--color-line)] text-[color:var(--color-ink)]">
            {rows.map((r, i) => (
              <li key={r.key} className="flex flex-wrap items-center gap-2 border-t border-[color:var(--color-line)] px-3 py-2 first:border-t-0 @lg:flex-nowrap">
                <input
                  aria-label={labels.title}
                  value={r.title}
                  maxLength={TITLE_MAX}
                  onChange={(e) => set(i, { title: e.target.value })}
                  className="input min-h-[44px] min-w-0 flex-1 basis-full text-sm @lg:basis-32"
                  data-testid={`hr-set-tpl-${prefix}-title-${i}`}
                />
                <div className="flex w-full min-w-0 items-center gap-2 @lg:contents">{/* HR VIS-5e · A ◂ 5d-M1 จอแคบ: ช่องวัน + ป้าย + ปุ่ม อยู่แถวเดียวใต้หัวข้อ (2 แถวต่อรายการ) · จอกว้าง (@lg) = แถวเดียวเหมือนเดิม */}
                  <input
                    aria-label={labels.days}
                    type="number"
                    min={0}
                    max={DUE_MAX}
                    value={r.dueDays}
                    onChange={(e) => set(i, { dueDays: Math.max(0, Math.min(DUE_MAX, Math.trunc(Number(e.target.value) || 0))) })}
                    className="input min-h-[44px] w-20 shrink-0 text-sm" /* HR VIS-5e · A ◂ 5d-M1 */
                    data-testid={`hr-set-tpl-${prefix}-days-${i}`}
                  />
                <span className="min-w-0 flex-1 text-xs leading-tight text-[color:var(--color-muted)] @lg:hidden" aria-hidden="true">{labels.days}</span>{/* HR VIS-5e · A ◂ 5d-M1 ป้ายย่อได้ ไม่ดันปุ่มลงแถวใหม่ */}
                <span className="ml-auto flex shrink-0 justify-end gap-1 @lg:w-[9.5rem]">
                  {i > 0 && (
                    <button type="button" className={btn} aria-label={labels.up} title={labels.up} onClick={() => move(i, -1)} data-testid={`hr-set-tpl-${prefix}-up-${i}`}>
                      ↑
                    </button>
                  )}
                  {i < rows.length - 1 && (
                    <button type="button" className={btn} aria-label={labels.down} title={labels.down} onClick={() => move(i, 1)} data-testid={`hr-set-tpl-${prefix}-down-${i}`}>
                      ↓
                    </button>
                  )}
                  <button type="button" className={btn} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} data-testid={`hr-set-tpl-${prefix}-remove-${i}`}>
                    {labels.remove}
                  </button>
                </span>
                </div>{/* HR VIS-5e · A ◂ 5d-M1 */}
              </li>
            ))}
          </ul>
          {rows.length < ROWS_MAX && (
            <button type="button" className="btn btn-ghost min-h-[44px] self-start text-sm" onClick={() => setRows((rs) => [...rs, { key: newKey(rs), title: "", dueDays: 0 }])} data-testid={`hr-set-tpl-${prefix}-add`}>
              {labels.add}
            </button>
          )}
        </>
      )}
    </div>
  );
}
