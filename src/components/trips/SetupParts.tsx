"use client";
// TRIPS T1.9b ▸ ชิ้นส่วนร่วมของตัวช่วยเปิดร้าน (ภาพ 14ข): ข้อความผิดพลาด · การ์ด "ลูกค้าจะเห็นแบบนี้" · รายการทำต่อ · กล่องสร้างไม่ครบ · แถบปุ่มล่าง
//   🔴 แสดงเฉพาะสิ่งที่บริการคืน (onboarding.ts) · ไม่มีข้อความไทยตายตัว · รหัสดิบไม่ขึ้นจอ (P8 ⇒ err.<รหัส> หรือ err.BUSY)
import type { ComponentProps, ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { SetupPreviewVM } from "@/lib/modules/trips/onboarding";
import type { SetupTodoItem } from "@/lib/modules/trips/onboarding-core";
import { formatBahtShort, ladderTiers, type LadderTier } from "./trips-shared";
import { BTN, BTN_PRIMARY, useYmd } from "./ProductsScreenParts";

export type SetupOut = { ok: boolean; code?: string; details?: Record<string, unknown> | unknown };
const rec = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
export const PART_ORDER = ["PRODUCT", "OPTION", "PRICE_ADULT", "PRICE_CHILD", "SCHEDULE", "MATERIALIZE"] as const;
export const DOT = "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs";

/** "8:00" / "0800" / "08.00" → "08:00" · อ่านไม่ได้ ⇒ null */
export const hhmmOf = (s: string): string | null => {
  const m = /^(\d{1,2})[:.]?(\d{2})$/.exec(s.trim());
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? `${m[1].padStart(2, "0")}:${m[2]}` : null;
};
/** X3: คำขอที่ไม่กลับภายใน ms ⇒ throw "NET" (จอบอกให้ลองใหม่ ไม่ค้างเทาเงียบ · token เดิมกันสร้างซ้ำ) */
export function withTimeout<T>(p: Promise<T>, ms = 30_000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const h = setTimeout(() => reject(new Error("NET")), ms);
    p.then(
      (v) => {
        clearTimeout(h);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(h);
        reject(e);
      },
    );
  });
}
/** X6: ช่องราคามีสกุลเงินนำหน้า (ภาพ 14ข "฿3,500" · en "THB") — ข้อความจาก setup.f.cur */
export function BahtInput(props: ComponentProps<"input">) {
  const t = useTranslations("trips");
  const cur = t("setup.f.cur");
  return (
    <span className="relative flex min-w-0 items-center">
      <span aria-hidden className="pointer-events-none absolute left-3 text-sm">
        {cur}
      </span>
      <input {...props} className={`${props.className ?? ""} ${cur.length > 1 ? "pl-12" : "pl-7"}`} />
    </span>
  );
}
/** X4: ข้อความผิดใต้ช่อง (คู่กับ aria-invalid + aria-describedby ของช่อง) */
export function FieldErr({ id, text }: { id: string; text: string | undefined }) {
  if (!text) return null;
  return (
    <span id={id} className="text-sm text-[color:var(--color-danger)]">
      {text}
    </span>
  );
}
/** วันนี้ของหน่วย (vm.today · เซิร์ฟเวอร์คิด — มติรอบ 8 V10 ไม่ใช้นาฬิกาเครื่อง) + n วัน (YYYY-MM-DD) */
export const ymdIn = (today: string, addDays: number): string => {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + addDays);
  return d.toISOString().slice(0, 10);
};

/** P8: ทุกรหัสของบริการตัวช่วย ⇒ setup.err.<รหัส> · รหัสอื่น (ของบริการเดิม) ⇒ setup.err.BUSY — ไม่แสดงรหัสดิบ · V11: ตรวจจากคีย์ข้อความ (ไม่ import onboarding-core ที่มี side effect) */
export function useSetupErrText(): (out: SetupOut) => string {
  const t = useTranslations("trips");
  return (out) => {
    const code = /^[A-Z_]+$/.test(String(out.code)) && t.has(`setup.err.${String(out.code)}`) ? String(out.code) : "BUSY";
    const d = rec(out.details);
    if (code === "STATE_CONFLICT" && d.reason === "HORIZON_OFF") return t("setup.err.horizonOff"); // Z2: เหตุถาวร ไม่มีปุ่มทำต่อ
    const stage = typeof d.stage === "string" && (PART_ORDER as readonly string[]).concat(["CONTACT", "PUBLISH", "BOOKING_SWITCH"]).includes(d.stage) ? t(`setup.part.${d.stage}`) : "";
    return t(`setup.err.${code}`, { min: typeof d.minPax === "number" ? d.minPax : "", stage });
  };
}

function tierRange(t: ReturnType<typeof useTranslations>, x: LadderTier): string {
  if (x.to === null) return t("settings.view.daysOrMore", { n: x.from });
  if (x.from === 0) return t("settings.view.lessThanDays", { n: x.to + 1 });
  if (x.from === x.to) return t("settings.view.exactDays", { n: x.from });
  return t("settings.view.dayRange", { from: x.from, to: x.to });
}
/** ขั้นบันไดคืนเงินเป็นช่อง (ภาพ 14ข "100% 30 วันขึ้นไป · 50% 15–29 วัน · 0% น้อยกว่า 15 วัน") */
export function LadderBoxes({ value }: { value: unknown }) {
  const t = useTranslations("trips");
  const tiers = ladderTiers(value);
  if (!tiers) return <span>—</span>;
  return (
    <ul className="grid min-w-0 grid-cols-3 gap-2">
      {tiers.map((x) => (
        <li key={`${x.from}-${x.pct}`} className="flex min-w-0 flex-col rounded-lg border border-[color:var(--color-line)] px-2 py-1.5">
          <span className="font-bold">{`${x.pct}%`}</span>
          <span className="text-sm text-[color:var(--color-ink-soft)]">{tierRange(t, x)}</span>
        </li>
      ))}
    </ul>
  );
}

/** กล่องข้อความเส้นประ (ข้อมูล / เตือน) — ภาพ 14ข แถบ i / ! */
export function Notice({ testid, id, mark = "i", children }: { testid?: string; id?: string; mark?: "i" | "!"; children: ReactNode }) {
  return (
    <div data-testid={testid} id={id} role="note" className="flex min-w-0 items-start gap-2 rounded-xl border border-dashed border-[color:var(--color-ink-soft)] px-3 py-2 text-sm">
      <span aria-hidden className={`${DOT} border border-[color:var(--color-ink-soft)]`}>
        {mark}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** แถบปุ่มล่าง: จอเล็กติดขอบล่าง (ภาพ 14ข 390) · จอใหญ่อยู่ท้ายเนื้อหา */
export function SetupNav({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`sticky bottom-0 z-10 flex min-w-0 flex-wrap items-center justify-end gap-2 border-t border-[color:var(--color-line)] bg-[color:var(--color-surface)] py-3 lg:static lg:border-0 lg:bg-transparent lg:py-0 ${className}`}>
      {children}
    </div>
  );
}
export const NAV_BTN = `${BTN} flex-1 lg:flex-none`;
export const NAV_PRIMARY = `${BTN_PRIMARY} flex-[2] lg:flex-none`;

/** P9: การ์ด "ลูกค้าจะเห็นแบบนี้" = ตัวอย่างเท่านั้น (ไม่มีเลขจอง · ไม่มี QR จ่ายเงิน) · P4: ปิดรับประกอบจากค่าดิบ (R1) ตามภาษาจอ */
export function SetupPreviewCard({ preview }: { preview: SetupPreviewVM }) {
  const t = useTranslations("trips");
  const locale = useLocale();
  const ymd = useYmd();
  const c = preview.cutoff;
  const baht = (satang: number) => t("bookings.detail.baht", { amount: formatBahtShort(satang) }); // X6: ฿ นำหน้า (en "THB")
  const hm = c ? `${String(Math.floor(c.atMin / 60) % 24).padStart(2, "0")}:${String(c.atMin % 60).padStart(2, "0")}` : "";
  const cutoff = !c ? "—" : c.daysBefore === 0 ? t("setup.preview.cutoffSameDay", { hm }) : t("setup.preview.cutoff", { hm, days: c.daysBefore });
  const ladder = Array.isArray(preview.ladder) ? preview.ladder.map((s) => ({ fromDaysBefore: rec(s).daysBefore, refundPct: Number(rec(s).refundBp) / 100 })) : null;
  const row = (label: string, value: ReactNode, strong = false) => (
    <div className={`flex min-w-0 flex-wrap justify-between gap-x-3 ${strong ? "font-bold" : ""}`}>
      <span className="text-[color:var(--color-ink-soft)]">{label}</span>
      <span>{value}</span>
    </div>
  );
  return (
    <section data-testid="trips-setup-preview" className="flex min-w-0 flex-col gap-2 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] p-4 text-sm">
      <h3 className="text-base font-bold">{t("setup.preview.title")}</h3>
      <Notice>
        <strong>{t("setup.preview.note")}</strong>
      </Notice>
      {row(t("example.departure"), `${ymd(preview.departure.localDate)} · ${preview.departure.startHhmm}–${preview.departure.endHhmm}`)}
      <div className="flex flex-col gap-1 border-t border-[color:var(--color-line)] pt-2">
        {preview.lines.map((l, i) => (
          <div key={i}>{row(`${locale === "th" ? l.labelTh : (l.labelEn ?? (t.has(`pax.codes.${l.paxCode}`) ? t(`pax.codes.${l.paxCode}`) : l.paxCode))} ${l.qty} × ${baht(l.unitSatang)}`, baht(l.totalSatang))}</div>
        ))}
        {row(t("example.total"), baht(preview.totalSatang), true)}
      </div>
      <div className="flex flex-col gap-1 border-t border-[color:var(--color-line)] pt-2">
        {preview.holdMinutes !== null ? row(t("applied.keys.trips_sell_holdMinutes"), t("applied.view.minutes", { n: preview.holdMinutes })) : null}
        {row(t("applied.keys.trips_sell_cutoff"), cutoff)}
        <span className="text-[color:var(--color-ink-soft)]">{t("applied.keys.trips_cancel_ladder")}</span>
        <LadderBoxes value={ladder} />
        {preview.confirmMode === "SHOP_CONFIRMS" ? <p>{t("setup.preview.shopConfirms")}</p> : null}
      </div>
      <p className="text-sm text-[color:var(--color-muted)]">{t("setup.preview.real")}</p>
    </section>
  );
}

/** §1.5 รายการ "ทำต่อเมื่อพร้อม" — DONE ✓ จาง ไม่มีลิงก์ · TODO วงว่าง + › (ลิงก์) · SOON วงเส้นประ + ป้าย ไม่มีลิงก์ */
export function SetupTodoList({ items }: { items: SetupTodoItem[] }) {
  const t = useTranslations("trips");
  return (
    <section data-testid="trips-setup-todo" className="flex min-w-0 flex-col rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-5">
      <h2 className="pb-2 text-base font-bold">{t("setup.todo.title")}</h2>
      <ul className="flex flex-col">
        {items.map((it) => {
          const dot = it.state === "DONE" ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)]" : it.state === "SOON" ? "border border-dashed border-[color:var(--color-ink-soft)]" : "border border-[color:var(--color-ink-soft)]";
          const body = (
            <>
              <span aria-hidden className={`${DOT} ${dot}`}>
                {it.state === "DONE" ? "✓" : ""}
              </span>
              <span className={`min-w-0 flex-1 ${it.state === "DONE" ? "text-[color:var(--color-muted)]" : ""}`}>{t(`setup.todo.${it.key}`)}</span>
              {it.state === "SOON" ? <span className="rounded-md border border-[color:var(--color-line)] px-2 text-sm text-[color:var(--color-muted)]">{t("setup.todo.soon")}</span> : null}
              {it.state === "TODO" ? <span aria-hidden>›</span> : null}
            </>
          );
          const cls = "flex min-h-12 min-w-0 items-center gap-3 border-t border-[color:var(--color-line)] py-2 text-sm";
          return it.state === "TODO" && it.href ? (
            <li key={it.key}>
              <a data-testid={`trips-setup-todo-${it.key}`} data-state={it.state} href={it.href} className={cls}>
                {body}
              </a>
            </li>
          ) : (
            <li key={it.key} data-testid={`trips-setup-todo-${it.key}`} data-state={it.state} className={cls}>
              {body}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** ค: กล่องสร้างไม่ครบ (PART_FAILED) — สร้างแล้ว ✓ / ยังขาด ○ / เหตุจาก err.<cause> (P8) · ทำต่อ = เรียกซ้ำด้วย token เดิม */
export function SetupPartial({ out, withChild, fixHref, busy, onResume }: { out: SetupOut; withChild: boolean; fixHref: string | null; busy: boolean; onResume: () => void }) {
  const t = useTranslations("trips");
  const errText = useSetupErrText();
  const d = rec(out.details);
  const stages = PART_ORDER.filter((s) => s !== "PRICE_CHILD" || withChild);
  const at = Math.max(0, stages.indexOf(String(d.stage) as (typeof stages)[number]));
  return (
    <section data-testid="trips-setup-partial" data-stage={String(d.stage ?? "")} role="alert" className="flex min-w-0 flex-col gap-2 rounded-xl border-2 border-[color:var(--color-danger)] p-4 text-sm">
      <h3 className="font-bold text-[color:var(--color-danger)]">{t("setup.partial.title")}</h3>
      {/* X6: รายการรายชิ้นพร้อมไอคอน (✓ ทึบ = สร้างแล้ว · วงว่าง = ยังขาด) */}
      {([[stages.slice(0, at), "done"], [stages.slice(at), "missing"]] as const).map(([xs, k]) =>
        xs.length ? (
          <div key={k} className="flex flex-col gap-1">
            <span>{t(`setup.partial.${k}`, { list: "" }).trim()}</span>
            <ul className="flex flex-col gap-1">
              {xs.map((x) => (
                <li key={x} className="flex items-center gap-2">
                  <span aria-hidden className={`${DOT} ${k === "done" ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)]" : "border border-[color:var(--color-ink-soft)]"}`}>
                    {k === "done" ? "✓" : ""}
                  </span>
                  {t(`setup.part.${x}`)}
                </li>
              ))}
            </ul>
          </div>
        ) : null,
      )}
      <p className="text-[color:var(--color-ink-soft)]">{errText({ ok: false, code: String(d.cause ?? "") })}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" data-testid="trips-setup-resume" className={BTN_PRIMARY} disabled={busy} onClick={onResume}>
          {t("setup.resume")}
        </button>
        {fixHref ? (
          <a href={fixHref} className="text-sm underline">
            {t("setup.partial.fix")}
          </a>
        ) : null}
      </div>
    </section>
  );
}
