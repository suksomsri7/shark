"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/ErrorNotice.tsx — B7 ข้อความตามรหัส (ภาพ 26-ticket-shop-states #7 · ใบ §8.4.3)
//   คีย์ err.<CODE>[.<reason>] ใน ticket.json · ตัวเลขในข้อความมาจาก details ของผลบริการเท่านั้น
//   รหัสที่ไม่รู้จัก ⇒ ข้อความทั่วไป + รหัสดิบตัวเล็ก
// ─────────────────────────────────────────────────────────────
import { useLocale, useTranslations } from "next-intl";
import { dateTimeLabel, dayLabel, hm, lastDayOf, ymdOf, type Fail, useCal } from "./fmt";
import { Icon, Note } from "./ui";

const UPPER = /^[A-Z][A-Z_]*$/;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v ?? 0) || 0);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const rec = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export type ErrorCtx = {
  /** ชื่อประเภทตามรหัส (SOLD_OUT · QUOTA_BELOW_SOLD) */
  typeNames?: Record<string, string>;
  /** เวลาเริ่มที่ผู้ใช้พยายามตั้ง (SESSION_DUPLICATE เมื่อบริการไม่ส่ง details) */
  time?: string;
  /** SESSION_HAS_ORDERS จากการยกเลิกรอบ (ข้อความ "ยกเลิกไม่ได้") */
  variant?: "cancel";
};

/** หัวข้อ + ทางไปต่อ ของผลล้ม (ใช้ทั้งกล่องข้อความและข้อความใต้ช่อง) */
export function useErrorText() {
  const t = useTranslations("ticket");
  const tg = useTranslations("ticket.group");
  const locale = useLocale();
  const cal = useCal();
  return (f: Fail, c: ErrorCtx = {}): { title: string; hint: string; known: boolean; sub: string | null } => {
    const d = rec(f.details);
    const code = f.code;
    const subOf = (): string | null => {
      for (const x of [f.reason, d.reason]) if (typeof x === "string" && UPPER.test(x) && x !== code && t.has(`err.${code}.${x}.title`)) return x;
      return null;
    };
    if (!t.has(`err.${code}.title`)) return { title: t("err.generic.title"), hint: t("err.generic.hint"), known: false, sub: null };
    const sub = subOf();
    const base = sub ? `err.${code}.${sub}` : `err.${code}`;
    const typeName = (id: unknown) => (typeof id === "string" && c.typeNames?.[id]) || "";
    switch (code) {
      case "VALIDATION": {
        const when = str(d.startsAt) || str(d.endsAt);
        return { title: t(`${base}.title`, { n: num(d.n), when: when ? dateTimeLabel(when, cal) : "" }), hint: t(`${base}.hint`), known: true, sub };
      }
      case "SESSION_DUPLICATE": {
        const time = str(d.startsAt) ? hm(str(d.startsAt)) : c.time ?? "";
        return { title: time ? t("err.SESSION_DUPLICATE.title", { time }) : t("err.SESSION_DUPLICATE.titleNoTime"), hint: t("err.SESSION_DUPLICATE.hint"), known: true, sub };
      }
      case "SESSION_HAS_ORDERS": {
        if (c.variant === "cancel") return { title: t("err.SESSION_HAS_ORDERS.cancelTitle"), hint: t("err.SESSION_HAS_ORDERS.cancelHint"), known: true, sub };
        return { title: "sold" in d ? t("err.SESSION_HAS_ORDERS.title", { sold: num(d.sold) }) : t("err.SESSION_HAS_ORDERS.titleNoCount"), hint: t("err.SESSION_HAS_ORDERS.hint"), known: true, sub };
      }
      case "CAPACITY_BELOW_SOLD": {
        const v = { sold: num(d.sold), held: num(d.held), sum: num(d.sold) + num(d.held) + num(d.reserved) };
        return { title: t("err.CAPACITY_BELOW_SOLD.title", v), hint: t("err.CAPACITY_BELOW_SOLD.hint", v), known: true, sub };
      }
      case "QUOTA_BELOW_SOLD": {
        const rows = Array.isArray(d.rows) ? d.rows.map(rec) : [];
        const r = rows[0] ?? d;
        const name = typeName(r.ticketTypeId) || (typeof r.group === "string" && r.group ? tg(r.group) : "");
        const v = { name, sold: num(r.sold), held: num(r.held), sum: num(r.sold) + num(r.held) };
        const total = num(d.total) || rows.length;
        const more = total > 1 ? ` · ${t("err.QUOTA_BELOW_SOLD.more", { n: total - 1 })}` : "";
        return { title: t("err.QUOTA_BELOW_SOLD.title", v), hint: t("err.QUOTA_BELOW_SOLD.hint", v) + more, known: true, sub };
      }
      case "SOLD_OUT": {
        const name = typeName(d.ticketTypeId);
        return { title: name ? t("err.SOLD_OUT.title", { name }) : t("err.SOLD_OUT.titleNoName"), hint: t("err.SOLD_OUT.hint"), known: true, sub };
      }
      case "INSUFFICIENT_ALLOTMENT":
        return { title: d.group === null || d.group === undefined ? t("err.INSUFFICIENT_ALLOTMENT.titleCapacity", { left: num(d.left) }) : t("err.INSUFFICIENT_ALLOTMENT.title", { left: num(d.left) }), hint: t("err.INSUFFICIENT_ALLOTMENT.hint"), known: true, sub };
      case "SESSION_OVERLAP": {
        // K1.2 b1b ▸ details {startsAt, endsAt} ของช่วงที่ทับ (ปลายเปิด ⇒ วันสุดท้าย = endsAt − 1 ms)
        const a = str(d.startsAt), b = str(d.endsAt);
        return { title: a && b ? t("err.SESSION_OVERLAP.title", { from: dayLabel(ymdOf(a), cal), to: dayLabel(lastDayOf(b), cal) }) : t("err.SESSION_OVERLAP.titleNoDates"), hint: t("err.SESSION_OVERLAP.hint"), known: true, sub };
      }
      case "PAYMENT_UNCERTAIN":
        return { title: t("err.PAYMENT_UNCERTAIN.title", { orderNo: str(d.orderNo) }), hint: t("err.PAYMENT_UNCERTAIN.hint"), known: true, sub };
      case "PAYMENT_FAILED": {
        const kept = d.orderCancelled === false;
        if (sub) return { title: t(`${base}.title`), hint: t(kept ? `${base}.hintKept` : `${base}.hint`), known: true, sub };
        return { title: t(kept ? "err.PAYMENT_FAILED.titleKept" : "err.PAYMENT_FAILED.title", { reason: str(d.reason) || "ERROR" }), hint: t("err.PAYMENT_FAILED.hint"), known: true, sub };
      }
      default:
        return { title: t(`${base}.title`), hint: t(`${base}.hint`), known: true, sub };
    }
  };
}

/** กล่องข้อความผิดตามรหัส (กรอบแดง · หัวข้อ · ทางไปต่อ) */
export function ErrorNotice({ error, ctx, testId = "ticket-error" }: { error: Fail | null | undefined; ctx?: ErrorCtx; testId?: string }) {
  const t = useTranslations("ticket");
  const text = useErrorText();
  if (!error) return null;
  const e = text(error, ctx);
  return (
    <Note tone="danger" icon={<Icon.Warn />} testId={testId} code={error.code} title={e.title}>
      <span data-reason={e.sub ?? undefined}>
        <b className="font-semibold text-[color:var(--color-accent)]">{t("err.next")}</b> · {e.hint}
      </span>
      {!e.known && <span className="ml-2 font-mono text-[10px] text-[color:var(--color-muted)]">{error.code}</span>}
    </Note>
  );
}
export default ErrorNotice;
