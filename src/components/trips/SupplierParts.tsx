"use client";
// TRIPS S1.1 b ▸ ชิ้นส่วนร่วมของจอผู้ให้บริการ + แผงต้นทุน: ข้อความผิดตามรหัส (ไทย/อังกฤษ · ไม่ใช้ข้อความดิบจากบริการ) · ตัวแปลงข้อความ ↔ จำนวนเต็ม (สตริงล้วน)
//   🔴 แปลง "12.34" ⇒ 1234 ด้วยสตริง (ไม่คูณทศนิยมลอย · ข้อพบ 9 ของ a2) · ยอดเงินจากบริการ จัดรูปเพื่อแสดงเท่านั้น (ไม่คิดเลขเงิน)
import { useTranslations } from "next-intl";
import type { SupplierListItem } from "@/lib/modules/supplier";
import { Icon, type VFail } from "./VesselParts";

/** r1 m6 (OQ281): ผู้ไม่มีสิทธิ์แก้ทะเบียนได้แค่คีย์เหล่านี้ — หน้า (_vm.ts) เป็นผู้ตัดก่อนส่งถึงเบราว์เซอร์ */
export type SupplierViewRow = Pick<SupplierListItem, "id" | "name" | "code" | "status" | "productCount">;

/** รหัสที่มีข้อความบนจอ (ทะเบียน · ต้นทุน · ผูกสินค้า) — อื่น ๆ (รวม throw ⇒ UNKNOWN) ใช้ข้อความกลาง */
export const SUPPLIER_UI_CODES = [
  "INVALID_INPUT", "NOT_FOUND", "FORBIDDEN", "UNIT_NOT_TRIPS", "CODE_TAKEN", "STATE_CONFLICT", "BUSY",
  "BAD_STATE", "SUPPLIER_ARCHIVED", "CURRENCY_MISMATCH", "COST_OVERLAP", "COST_ROWS_LIMIT", "COST_YEAR_RANGE",
  "PRODUCT_HAS_BOOKINGS", "SUPPLIER_HAS_COSTS",
  "COST_BAD_STATE", // r1 m5: BAD_STATE ของส่วนต้นทุน (จอแปลงรหัสเอง)
] as const;
export function useSupplierErrText() {
  const t = useTranslations("trips.suppliers.err");
  return (code: string) => {
    const k = (SUPPLIER_UI_CODES as readonly string[]).includes(code) ? code : "UNKNOWN";
    return { code: k, title: t(`${k}.title`), next: t(`${k}.next`) };
  };
}
export function SupplierErr({ fail, testid = "trips-supplier-error" }: { fail: VFail | null; testid?: string }) {
  const tx = useSupplierErrText();
  if (!fail) return null;
  const e = tx(fail.code);
  return (
    <div data-testid={testid} data-code={e.code} role="alert" className="flex min-w-0 items-start gap-2.5 rounded-xl border border-[color:var(--color-danger)] bg-[color:var(--color-surface)] px-4 py-3">
      <span className="mt-0.5 text-[color:var(--color-danger)]">
        <Icon name="warn" />
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <b className="text-sm font-bold text-[color:var(--color-danger)] [overflow-wrap:anywhere]">{e.title}</b>
        <span className="text-[13px] text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">{e.next}</span>
      </div>
    </div>
  );
}

/** "12.34" / "12.34%" / "100" ⇒ bp 1234 / 10000 (0–100 · ทศนิยม ≤ 2 · "%" ได้เฉพาะท้าย) · ผิดรูป (จุลภาค · ช่องว่างกลางตัวเลข) ⇒ null — สตริงล้วน */
export function pctTextToBp(text: string): number | null {
  const m = /^(\d{1,3})(?:\.(\d{1,2}))?\s*%?$/.exec(text.trim());
  if (!m) return null;
  const bp = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return bp <= 10_000 ? bp : null;
}
/** bp ⇒ "12.34" (ไม่มีศูนย์ท้าย: 2000 ⇒ "20" · 1250 ⇒ "12.5") */
export function bpToPctText(bp: number): string {
  const i = Math.floor(bp / 100), f = String(bp % 100).padStart(2, "0").replace(/0+$/, "");
  return f ? `${i}.${f}` : String(i);
}
/**
 * ข้อความยอด "1,234.50" ⇒ หน่วยย่อย 123450 (ทศนิยม ≤ 2) · ผิดรูป ⇒ null — สตริงล้วน
 * 🔴 r1 M1: ตรวจรูปก่อนตัดจุลภาค — จุลภาคได้เฉพาะคั่นหลักพันครบ ("12,34" "1,5" "0,123" = ผิดรูป) · ช่องว่างกลางตัวเลขและสัญลักษณ์สกุลเงินไม่รับ
 */
export function amountTextToMinor(text: string): number | null {
  const m = /^(\d{1,8}|[1-9]\d{0,2}(?:,\d{3})+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const whole = (m[1] ?? "").replace(/,/g, "");
  if (whole.length > 8) return null;
  const v = Number(whole) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(v) ? v : null;
}
/** หน่วยย่อย ⇒ ข้อความในช่อง ("389" · "1100.5" · "0.05") */
export function minorToAmountText(minor: number): string {
  const i = Math.floor(minor / 100), f = String(minor % 100).padStart(2, "0").replace(/0+$/, "");
  return f ? `${i}.${f}` : String(i);
}
const SYM: Record<string, string> = { THB: "฿", USD: "$", EUR: "€" };
/** แสดงยอดหน่วยย่อยตามสกุล (สตริงล้วน · ติดลบได้) — ยอดมาจากบริการ */
export function moneyText(minor: number, currency: string): string {
  const neg = minor < 0, a = Math.abs(minor);
  const i = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ","), f = String(a % 100).padStart(2, "0");
  return `${neg ? "-" : ""}${SYM[currency] ?? `${currency} `}${i}${f === "00" ? "" : `.${f}`}`;
}
