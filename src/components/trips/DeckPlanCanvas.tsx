"use client";
// 🔴 touch-action: none ถาวรบนตัวเคบิน/พื้นที่/มุมปรับขนาด (เบราว์เซอร์ตัดสินตอนนิ้วแตะ — เปลี่ยนหลัง pointerdown ไม่ทัน ⇒ ลากแนวตั้งถูกยกเลิก) · ส่วนว่างของผืนวาดยังเลื่อนหน้าได้
// TRIPS L1.2 b2 ▸ ผืนวาดผังของดาดฟ้าหนึ่งชั้น (ภาพ 09 · 09b B10 · B8 ข้อผิดตรวจผัง) — ตาราง GRID ในรูปลำเรือ (ท้ายเรือซ้าย · หัวเรือขวา)
//   ลากย้าย/ลากมุมปรับขนาดแบบ snap ทีละช่อง (pointer events · ไม่ใช้ไลบรารี) · แป้นพิมพ์: ลูกศร = ย้าย · Shift+ลูกศร = ปรับขนาด · Delete = ลบ · Esc = เลิกเลือก
//   วางทับกล่องอื่น/นอกตาราง = เด้งกลับ (ขยายลงได้ทีละ 1 แถว) · อ่านอย่างเดียว = คลิกเพื่อดูรายละเอียดเท่านั้น
import { useEffect, useRef, useState, type KeyboardEvent, type MutableRefObject, type PointerEvent } from "react";
import { useTranslations } from "next-intl";
import { berthsOf, fits, type DCabin, type DDeck, type Doc, type Lay } from "./DeckPlanDoc";
import { useName } from "./VesselParts";

export type Sel = { kind: "cabin" | "area"; ref: string } | null;
export type CanvasMetrics = { el: HTMLElement; cellW: number; cellH: number; padL: number; padT: number; cols: number; rows: number };
export type TypeLite = { id: string; code: string; name: unknown; status: string };

const CELL_H = 80;
const PAD_L = 16;
const PAD_T = 14;
const MIN_CELL = 36;
const MAX_CELL = 96;

/** ref = uid ของแถว (คงที่ตลอดอายุ แม้ tempId → id หลังบันทึก) */
type Drag = { ref: string; kind: "cabin" | "area"; mode: "move" | "resize"; sx: number; sy: number; orig: Lay; cur: Lay; moved: boolean; pid: number };

export default function DeckPlanCanvas({
  doc,
  deck,
  types,
  sel,
  editable,
  newRefs,
  badges,
  dropTarget,
  metrics,
  onSelect,
  onLayout,
  onDelete,
  keysOff = false,
}: {
  doc: Doc;
  deck: DDeck;
  types: Map<string, TypeLite>;
  sel: Sel;
  editable: boolean;
  newRefs: Set<string>;
  badges: Map<string, number[]>;
  dropTarget: { lay: Lay; ok: boolean } | null;
  metrics: MutableRefObject<CanvasMetrics | null>;
  onSelect: (s: Sel) => void;
  onLayout: (ref: string, kind: "cabin" | "area", l: Lay, how: "move" | "resize") => void;
  onDelete: (s: NonNullable<Sel>) => void;
  /** กล่องเผยแพร่เปิด ⇒ ไม่รับแป้นลัด */
  keysOff?: boolean;
}) {
  const t = useTranslations("trips.vessels.builder");
  const tv = useTranslations("trips.vessels");
  const nm = useName();
  const wrap = useRef<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(720);
  const [drag, setDrag] = useState<Drag | null>(null);
  const { cols, rows } = deck.canvas;

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver((es) => setWidth(Math.floor(es[0]?.contentRect.width ?? 720)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const bow = Math.max(48, Math.min(120, Math.round(rows * CELL_H * 0.3)));
  const cellW = Math.max(MIN_CELL, Math.min(MAX_CELL, Math.floor((width - PAD_L - bow - 12) / cols)));
  const gridW = cols * cellW;
  const hullH = rows * CELL_H;
  const totalW = PAD_L + gridW + bow + 12;
  const totalH = PAD_T + hullH + (editable ? CELL_H : 0) + 12;
  useEffect(() => {
    if (inner.current) metrics.current = { el: inner.current, cellW, cellH: CELL_H, padL: PAD_L, padT: PAD_T, cols, rows };
  });

  const box = (l: Lay) => ({ left: PAD_L + l.x * cellW + 3, top: PAD_T + l.y * CELL_H + 3, width: l.w * cellW - 6, height: l.h * CELL_H - 6 });
  /** uid → ref ปัจจุบัน (แถวใหม่ได้ id จริงระหว่างลากค้างได้) */
  const refOf = (uid: string, kind: "cabin" | "area") => (kind === "cabin" ? (doc.cabins.find((c) => c.uid === uid)?.ref ?? null) : uid);
  const down = (e: PointerEvent<HTMLElement>, uid: string, kind: "cabin" | "area", orig: Lay, mode: "move" | "resize") => {
    e.stopPropagation();
    const ref = refOf(uid, kind) ?? uid;
    if (!editable || e.button !== 0) {
      onSelect({ kind, ref });
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ ref: uid, kind, mode, sx: e.clientX, sy: e.clientY, orig, cur: orig, moved: false, pid: e.pointerId });
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    if (!drag || e.pointerId !== drag.pid) return;
    const dx = e.clientX - drag.sx;
    const dy = e.clientY - drag.sy;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    const o = drag.orig;
    let cur: Lay;
    if (drag.mode === "move") {
      const x = Math.min(Math.max(0, o.x + Math.round(dx / cellW)), Math.max(0, cols - o.w));
      const y = Math.min(Math.max(0, o.y + Math.round(dy / CELL_H)), Math.max(0, rows + 1 - o.h));
      cur = { ...o, x, y };
    } else {
      const w = Math.min(Math.max(1, o.w + Math.round(dx / cellW)), cols - o.x);
      const h = Math.min(Math.max(1, o.h + Math.round(dy / CELL_H)), rows + 1 - o.y);
      cur = { ...o, w, h };
    }
    setDrag({ ...drag, cur, moved: true });
  };
  const up = (e: PointerEvent<HTMLElement>) => {
    if (!drag || e.pointerId !== drag.pid) return;
    const d = drag;
    setDrag(null);
    const ref = refOf(d.ref, d.kind);
    if (!ref) return;
    if (!d.moved) {
      onSelect({ kind: d.kind, ref });
      return;
    }
    const same = d.cur.x === d.orig.x && d.cur.y === d.orig.y && d.cur.w === d.orig.w && d.cur.h === d.orig.h;
    if (!same && fits(doc, deck.ref, d.cur, ref)) onLayout(ref, d.kind, d.cur, d.mode);
    onSelect({ kind: d.kind, ref });
  };
  const key = (e: KeyboardEvent<HTMLElement>, ref: string, kind: "cabin" | "area", l: Lay) => {
    if (keysOff) return;
    if (e.key === "Escape") {
      onSelect(null);
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect({ kind, ref });
      return;
    }
    if (!editable) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      onDelete({ kind, ref });
      return;
    }
    const dir: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const v = dir[e.key];
    if (!v) return;
    e.preventDefault();
    const next = e.shiftKey ? { ...l, w: Math.max(1, l.w + v[0]), h: Math.max(1, l.h + v[1]) } : { ...l, x: l.x + v[0], y: l.y + v[1] };
    onSelect({ kind, ref });
    if (fits(doc, deck.ref, next, ref)) onLayout(ref, kind, next, e.shiftKey ? "resize" : "move");
  };

  const cabins = doc.cabins.filter((c) => c.deck === deck.ref);
  const dragOk = drag?.moved ? fits(doc, deck.ref, drag.cur, refOf(drag.ref, drag.kind) ?? drag.ref) : true;
  const cabinBody = (c: DCabin) => {
    const bs = berthsOf(doc, c.ref);
    const ty = types.get(c.cabinTypeId);
    const isNew = newRefs.has(c.ref);
    if (c.layout.w * cellW < 64) return <b className="block truncate text-[14px] leading-5">{c.code || "—"}</b>; // เคบินแคบ (1 ช่อง) ⇒ รหัสอย่างเดียว
    return (
      <>
        <b className="block truncate text-[15px] leading-5">{c.code || "—"}</b>
        <span className="block truncate text-[11px] leading-4 opacity-80">
          {ty ? nm(ty.name, ty.code) : tv("plan.unknownType")}
          {isNew ? ` · ${t("new")}` : ""}
        </span>
        <span className="block truncate text-[11px] leading-4 opacity-80">{bs.length ? `${t("berthsN", { n: bs.length })}${c.sellPerBerth ? ` · ${t("perBerthShort")}` : c.bedType === "DOUBLE" ? ` · ${tv("bed.DOUBLE")}` : ""}` : t("noBerths")}</span>
      </>
    );
  };

  return (
    <div ref={wrap} className="min-w-0 overflow-x-auto" onPointerDown={() => editable && onSelect(null)}>
      <div ref={inner} data-testid="trips-builder-canvas" data-deck={deck.ref} data-cols={cols} data-rows={rows} data-cell-w={cellW} className="relative select-none" style={{ width: totalW, height: totalH }}>
        {/* ลำเรือ: ตารางในตัวเรือ · หัวเรือโค้งด้านขวา */}
        <div
          aria-hidden="true"
          className="absolute border-[1.5px] border-[color:var(--color-ink)] bg-[color:var(--color-surface)]"
          style={{
            left: PAD_L - 8,
            top: PAD_T - 8,
            width: gridW + bow + 16,
            height: hullH + 16,
            borderRadius: `22px ${bow + 8}px ${bow + 8}px 22px / 22px 50% 50% 22px`,
            backgroundImage: editable ? "linear-gradient(to right, color-mix(in srgb, var(--color-line) 55%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--color-line) 55%, transparent) 1px, transparent 1px)" : undefined,
            backgroundSize: editable ? `${cellW}px ${CELL_H}px` : undefined,
            backgroundPosition: "8px 8px",
          }}
        />
        {editable ? (
          <div aria-hidden="true" className="absolute flex items-center justify-center rounded-lg border border-dashed border-[color:var(--color-line)] text-[12px] text-[color:var(--color-muted)]" style={{ left: PAD_L, top: PAD_T + hullH + 10, width: gridW, height: CELL_H - 16 }}>
            {t("dropBelow")}
          </div>
        ) : null}
        {deck.areas.map((a) => {
          const on = sel?.kind === "area" && sel.ref === a.key;
          const l = drag?.ref === a.key && drag.moved ? drag.cur : a.layout;
          return (
            <div
              key={a.key}
              role="button"
              tabIndex={0}
              data-testid="trips-builder-area"
              data-area={a.key}
              aria-pressed={on}
              aria-label={`${nm(a.label, a.key)} · ${t("notForSale")}`}
              onPointerDown={(e) => down(e, a.key, "area", a.layout, "move")}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={() => setDrag(null)}
              onKeyDown={(e) => key(e, a.key, "area", a.layout)}
              className={`absolute flex flex-col items-center justify-center overflow-hidden rounded-lg px-2 text-center text-[12px] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)] ${on ? "border-2 border-[color:var(--color-accent)] text-[color:var(--color-accent)]" : "border border-dashed border-[color:var(--color-line)] text-[color:var(--color-muted)]"} ${drag?.ref === a.key && drag.moved && !dragOk ? "border-[color:var(--color-danger)]" : ""} ${editable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"}`}
              style={{ ...box(l), backgroundImage: "repeating-linear-gradient(135deg, var(--color-surface-2) 0 6px, var(--color-surface) 6px 12px)", zIndex: drag?.ref === a.key ? 5 : 1, touchAction: editable ? "none" : undefined }}
            >
              <span className={`block max-w-full truncate ${on ? "font-bold" : ""}`}>{nm(a.label, a.key)}</span>
              <span className="block">{t("notForSale")}</span>
              {editable && on ? <Handle onDown={(e) => down(e, a.key, "area", a.layout, "resize")} onMove={move} onUp={up} label={t("resize")} /> : null}
            </div>
          );
        })}
        {cabins.map((c) => {
          const on = sel?.kind === "cabin" && sel.ref === c.ref;
          const isNew = newRefs.has(c.ref);
          const nums = badges.get(c.ref) ?? [];
          const bad = nums.length > 0;
          const dragging = drag?.ref === c.uid;
          const moving = dragging && !!drag?.moved;
          const l = moving && drag ? drag.cur : c.layout;
          const tone = bad
            ? "border-[1.5px] border-[color:var(--color-danger)] bg-[color:var(--color-surface)] text-[color:var(--color-danger)]"
            : isNew
              ? "border border-dashed border-[color:var(--color-accent)] bg-[color:var(--color-accent-soft)] text-[color:var(--color-accent)]"
              : "border border-[color:var(--color-ink)] bg-[color:var(--color-surface)] text-[color:var(--color-ink)]";
          return (
            <div
              key={c.uid}
              role="button"
              tabIndex={0}
              data-testid="trips-builder-cabin"
              data-cabin={c.code}
              data-ref={c.ref}
              data-x={c.layout.x}
              data-y={c.layout.y}
              data-w={c.layout.w}
              data-h={c.layout.h}
              data-new={isNew ? "1" : "0"}
              data-issues={nums.join(",")}
              aria-pressed={on}
              aria-label={c.code}
              onPointerDown={(e) => down(e, c.uid, "cabin", c.layout, "move")}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={() => setDrag(null)}
              onKeyDown={(e) => key(e, c.ref, "cabin", c.layout)}
              className={`absolute overflow-hidden rounded-lg px-2 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--color-accent)] ${tone} ${on ? "shadow-[0_0_0_2px_var(--color-accent)]" : ""} ${moving ? (dragOk ? "opacity-90 shadow-lg" : "shadow-[0_0_0_2px_var(--color-danger)]") : ""} ${editable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"}`}
              style={{ ...box(l), zIndex: dragging ? 6 : 2, touchAction: editable ? "none" : undefined }}
            >
              {cabinBody(c)}
              {nums.length ? (
                <span className="absolute right-1.5 top-1.5 flex gap-0.5">
                  {nums.slice(0, 3).map((n) => (
                    <span key={n} className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[color:var(--color-danger)] px-1 text-[11px] font-bold text-white">
                      {n}
                    </span>
                  ))}
                </span>
              ) : null}
              {editable && on ? <Handle onDown={(e) => down(e, c.uid, "cabin", c.layout, "resize")} onMove={move} onUp={up} label={t("resize")} /> : null}
            </div>
          );
        })}
        {dropTarget ? <div aria-hidden="true" className={`pointer-events-none absolute rounded-lg border-2 border-dashed ${dropTarget.ok ? "border-[color:var(--color-accent)] bg-[color:var(--color-accent-soft)]" : "border-[color:var(--color-danger)]"}`} style={{ ...box(dropTarget.lay), zIndex: 7 }} /> : null}
      </div>
    </div>
  );
}

function Handle({ onDown, onMove, onUp, label }: { onDown: (e: PointerEvent<HTMLElement>) => void; onMove: (e: PointerEvent<HTMLElement>) => void; onUp: (e: PointerEvent<HTMLElement>) => void; label: string }) {
  return (
    <span
      data-testid="trips-builder-resize"
      aria-label={label}
      title={label}
      onPointerDown={onDown}
      onPointerMove={(e) => {
        e.stopPropagation();
        onMove(e);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        onUp(e);
      }}
      className="absolute bottom-0 right-0 h-6 w-6 cursor-se-resize rounded-tl-md border-l-2 border-t-2 border-[color:var(--color-accent)] bg-[color:var(--color-surface)]"
      style={{ touchAction: "none" }}
    />
  );
}
