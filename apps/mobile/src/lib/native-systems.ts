// native-systems — ระบบไหนมีจอ native ในแอปรุ่นนี้ และแตะไอคอนระบบแล้วไปไหน (B4/F3) · บริสุทธิ์ ไม่ import React/RN (ข้อสอบ scripts/qc-native-switch.mts NSW-7)
//
// ไปจอ native ต่อเมื่อครบ 2 ข้อ — ขาดข้อใด = WebView หน้าเดิม:
//   1) เซิร์ฟเวอร์เปิดให้ร้านนี้: แถวของ GET secretary/systems มี `native: true` (scripts/native-switch.mts ของทีมแพลตฟอร์ม · ปิดได้โดยไม่ต้องออกแอป)
//   2) แอปรุ่นนี้มีจอ: ชนิดระบบอยู่ใน NATIVE_SYSTEMS และ ready: true
//
// session ระบบ: จอหน้าแรกของระบบรวมเข้ามาแล้ว ⇒ เปลี่ยน ready เป็น true บรรทัดเดียว (NSW-7.3 แดงถ้าไม่มีไฟล์จอ)
//   จอรับ systemId จาก `useLocalSearchParams<{ sys?: string }>()` — ร้านหนึ่งมีได้หลายใบต่อชนิด
import type { NavSystemRow } from "@/src/api/secretary";

export type NativeSystem = { path: `/${string}`; ready: boolean };

export const NATIVE_SYSTEMS: Record<string, NativeSystem> = {
  KANBAN: { path: "/kanban", ready: true },
  CRM: { path: "/crm/n", ready: true }, // จอดีล (C3) · จอเดิม /crm · /crm/tasks · /crm/call-log · /crm/scan-card ไม่เกี่ยว
  MEMBER: { path: "/member", ready: true }, // ระบบสมาชิกเท่านั้น — POINT/REWARD/COUPON ยังเป็น WebView
};

const SYS_HREF = /^\/app\/sys\/([A-Za-z0-9_-]{1,64})$/;
/** หน้าย่อยใต้ระบบเดียวกัน เช่น "/settings" · ไม่มี "." ":" "?" (ออกนอกระบบ/นอกโดเมนไม่ได้) · เพี้ยน = หน้าหลักของระบบ */
const SYS_SUB = /^\/[A-Za-z0-9_\-/]{1,120}$/;

/** เส้นทางจอ native ของแถวนี้ · null = เปิดแบบ WebView */
export function nativeRoute(row: NavSystemRow | undefined, registry: Record<string, NativeSystem> = NATIVE_SYSTEMS): { pathname: string; params: { sys: string } } | null {
  if (row?.native !== true) return null;
  const screen = Object.prototype.hasOwnProperty.call(registry, row.code) ? registry[row.code] : undefined;
  const sys = SYS_HREF.exec(row.href)?.[1];
  return screen?.ready && sys ? { pathname: screen.path, params: { sys } } : null;
}

/** หน้าเว็บของระบบ (id เพี้ยน = หน้าหลักของร้าน) */
export function webSystemHref(systemId: string, sub?: string): string {
  const href = `/app/sys/${systemId}`;
  if (!SYS_HREF.test(href)) return "/app";
  return sub && SYS_SUB.test(sub) && !sub.includes("//") ? href + sub : href;
}

/** หน้า WebView "/" พร้อมคำสั่งเปิดพาธ (app/(app)/index.tsx OPEN_PATH_RE) · nonce ใหม่ทุกครั้ง = แตะซ้ำแล้วยังเปิดอีก */
export function webRoute(href: string, nonce: string): { pathname: "/"; params: { open: string; t: string } } {
  return { pathname: "/", params: { open: encodeURI(href), t: nonce } };
}

// ── อายุของรายการระบบในเครื่อง (store = components/secretary/navSystems.ts · อยู่ในหน่วยความจำเท่านั้น เปิดแอปใหม่ = โหลดใหม่) ──
export const NAV_STALE_MS = 5 * 60_000;

/** ต้องโหลดใหม่ไหม · strip = เพิ่งเข้าร้านนี้ (สลับร้าน/เปลี่ยนผู้ใช้) ค่า native ที่จำไว้เชื่อไม่ได้จนกว่าเซิร์ฟเวอร์ตอบ ⇒ ใช้ WebView ไปก่อน */
export function navLoadPlan(x: { key: string; current: string | null; /** เวลาที่โหลดสำเร็จล่าสุดของคีย์นี้ */ at: number | undefined; now: number }): { load: boolean; strip: boolean } {
  if (x.at === undefined) return { load: true, strip: false };
  if (x.key !== x.current) return { load: true, strip: true };
  return { load: x.now - x.at > NAV_STALE_MS, strip: false };
}

export function withoutNative(items: readonly NavSystemRow[]): NavSystemRow[] {
  return items.map(({ native: _native, ...row }) => row);
}
