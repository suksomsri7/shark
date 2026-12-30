// shops.ts — "ร้านไหนเปิด Lekha AI" สำหรับผู้เรียกนอกประตูโมเดล (ใบ W01) · อ่านอย่างเดียว
//
//   lekhaAiEnabledFor(ร้าน)  = อ่านสดทุกครั้ง — ทุกเส้นของ Lekha AI ใช้ตัวนี้ (ค่าใน /me มีไว้ซ่อนปุ่มเท่านั้น)
//   lekhaAiTenants(หลายร้าน) = สำหรับ `/api/mobile/me` แสดง/ซ่อนปุ่ม: อ่านทีละร้านด้วย tenantDb แบบ `getBrandingTokens` + แคชสั้นต่อร้าน
//   🔴 แคชอยู่เฉพาะในไฟล์นี้และเฉพาะตัวหลัง — ประตูโมเดลไม่ผ่านแคช เพื่อให้ "พักร้าน" มีผลทันที (ข้อสอบ LAI-1.7)
import { isTenantId, lekhaAiStateOf } from "./state";

/** ร้านนี้เปิด Lekha AI ไหม ณ ตอนนี้ — อ่านไม่ได้ = false ไม่โยน */
export async function lekhaAiEnabledFor(tenantId: string): Promise<boolean> {
  return (await lekhaAiStateOf(tenantId)).on;
}

const TTL_MS = 60_000;
const MAX_CACHED = 5_000;
const shown = new Map<string, { at: number; on: boolean }>();

async function shownFor(tenantId: string): Promise<boolean> {
  const hit = shown.get(tenantId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.on;
  const st = await lekhaAiStateOf(tenantId);
  // อ่านไม่ได้ก็จำว่าปิดช่วงสั้น ๆ — ฐานมีปัญหาจะไม่ถูกถามซ้ำทุกครั้งที่เปิดแอป
  if (shown.size >= MAX_CACHED) shown.clear();
  shown.set(tenantId, { at: Date.now(), on: st.on });
  return st.on;
}

/** ร้านที่เปิด Lekha AI ในรายการนี้ — ค่าเพี้ยน/อ่านไม่ได้ = ไม่อยู่ในชุด ไม่โยน (ช้าไม่เกิน 1 นาทีหลังเปิด/พัก) */
export async function lekhaAiTenants(tenantIds: readonly string[]): Promise<Set<string>> {
  const ids = [...new Set((Array.isArray(tenantIds) ? tenantIds : []).filter(isTenantId))];
  const on = await Promise.all(ids.map(shownFor));
  return new Set(ids.filter((_, i) => on[i]));
}

/** ล้างแคชของปุ่ม — ข้อสอบเท่านั้น */
export const resetLekhaAiTenantsCache = (): void => shown.clear();
